-- Restocking, owner's decision 2026-12-08: when the bot holds less than half its norm (1 % of the club), every 10 minutes
-- it buys from the book up to 5 % of its norm, only at prices no higher than its working reference price + 1 %.
-- It does not chase the price: what is not filled at once is cancelled. It stops at half the norm; above that the usual
-- skew (its prices slightly higher when it is short) keeps refilling.
alter table mm.config add column if not exists restock_every interval not null default interval '10 minutes',
  add column if not exists restock_share numeric not null default 0.05, add column if not exists restock_premium numeric not null default 0.01;
alter table mm.state add column if not exists restock_at timestamptz;

create or replace function mm.restock() returns int language plpgsql as $$
declare cfg mm.config; s record; v_mm uuid := mm.account(); v_q int; v_need int; v_px int; r jsonb; n int := 0;
begin
  select * into cfg from mm.config;
  if not cfg.enabled then return 0; end if;
  for s in select st.* from mm.state st where st.p_ref is not null and st.q_target > 0
      and (st.restock_at is null or st.restock_at <= now() - cfg.restock_every) loop
    select coalesce((select qty from public.holdings where account_id = v_mm and instrument_id = s.club_id), 0) into v_q;
    if v_q >= s.q_target / 2 then continue; end if;
    v_need := least(greatest(1, ceil(s.q_target * cfg.restock_share)), s.q_target / 2 - v_q);
    v_px := floor(coalesce(s.p_work, s.p_ref) * (1 + cfg.restock_premium));
    update mm.state set restock_at = now() where club_id = s.club_id;
    begin
      r := public.place_order(s.club_id, 'buy', 'limit', v_need, v_px, v_mm);
      -- the part that did not meet a seller at once is taken back: the bot does not chase the price
      if (r->>'status') in ('open', 'partial') then perform public.cancel_orders(array[(r->>'order_id')::bigint], v_mm); end if;
      insert into mm.log (club_id, action, detail) values (s.club_id, 'restock', jsonb_build_object(
        'wanted', v_need, 'bought', coalesce((r->>'filled')::int, 0), 'max_price', v_px, 'had', v_q, 'norm', s.q_target));
      n := n + 1;
    exception when others then
      insert into mm.log (club_id, action, detail) values (s.club_id, 'error', jsonb_build_object('error', 'restock: ' || sqlerrm));
    end;
  end loop;
  return n;
end $$;

-- the worker: delayed orders first, then the queue; switched off = nothing waits
create or replace function mm.process(p_reason text default 'tick') returns integer language plpgsql as $$
declare r record; n int := 0; cfg mm.config; v_ids bigint[]; t record;
begin
  if not pg_try_advisory_xact_lock(hashtext('mm.process')) then return 0; end if;
  select * into cfg from mm.config;
  if not cfg.enabled then
    delete from mm.queue; delete from mm.pending;
    select array_agg(id) into v_ids from public.orders where account_id = mm.account() and status in ('open', 'partial');
    if v_ids is not null then perform public.cancel_orders(v_ids, mm.account());
      insert into mm.log (action, detail) values ('stopped', jsonb_build_object('cancelled', array_length(v_ids, 1))); end if;
    return 0;
  end if;
  if cfg.recomputed_at is null or cfg.recomputed_at < now() - interval '60 seconds' then
    perform mm.recompute();
    insert into mm.queue (club_id, reason) select club_id, 'fair' from mm.state on conflict do nothing;
  end if;
  n := mm.place_due();
  perform mm.restock();
  loop
    delete from mm.queue where club_id = (
      select club_id from mm.queue
      where reason <> 'trade' or queued_at <= clock_timestamp() - make_interval(secs => cfg.delay_ms / 1000.0)
      order by queued_at limit 1 for update skip locked)
    returning * into r;
    exit when r.club_id is null;
    begin
      if r.trade_id is not null then
        select tr.price, tr.qty, tr.taker_side, (select login from public.accounts where id = tr.buyer_id) as buyer, (select login from public.accounts where id = tr.seller_id) as seller
          into t from public.trades tr where tr.id = r.trade_id;
        perform set_config('mm.trigger', jsonb_build_object('trade', r.trade_id, 'price', t.price, 'qty', t.qty, 'buyer', t.buyer, 'seller', t.seller, 'taker', t.taker_side)::text, true);
      else
        perform set_config('mm.trigger', '', true);
      end if;
      perform mm.requote(r.club_id, r.reason);
    exception when others then
      insert into mm.log (club_id, action, detail) values (r.club_id, 'error', jsonb_build_object('error', sqlerrm));
    end;
    n := n + 1; r := null;
  end loop;
  return n;
end $$;
