-- 1) The bot answers every trade: no cap on how many stocks one worker run handles (was 200).
-- 2) It waits 0.5 s after a trade before re-quoting, so the bought volume first leaves the book, then new orders appear.
-- 3) The journal names the trade that caused each re-quote (price, shares, who bought and who sold).
alter table mm.queue add column if not exists trade_id bigint;
alter table mm.config add column if not exists delay_ms int not null default 500;

create or replace function mm._on_trade() returns trigger language plpgsql security definer set search_path = public, mm as $$
declare v_new int;
begin
  begin
    if not (select enabled from mm.config) then return null; end if;
    insert into mm.queue (club_id, reason, trade_id) values (new.instrument_id, 'trade', new.id)
      on conflict (club_id) do update set trade_id = excluded.trade_id, reason = 'trade'
      returning (xmax = 0)::int into v_new;
  exception when others then return null;
  end;
  -- wake the worker (separately: a failed call never undoes the queue entry, and never the trade)
  begin
    if v_new = 1 and to_regproc('net.http_post') is not null
       and not exists (select 1 from net.http_request_queue where url like '%/functions/v1/mm-kick') then
      perform net.http_post(url := 'https://amlgbsztwdfilmcrqsoz.supabase.co/functions/v1/mm-kick', body := '{}'::jsonb, timeout_milliseconds := 3000);
    end if;
  exception when others then null;
  end;
  return null;
end $$;

create or replace function mm.process(p_reason text default 'tick') returns int language plpgsql as $$
declare r record; n int := 0; cfg mm.config; v_ids bigint[]; t record;
begin
  if not pg_try_advisory_xact_lock(hashtext('mm.process')) then return 0; end if;
  select * into cfg from mm.config;
  if not cfg.enabled then
    delete from mm.queue;
    select array_agg(id) into v_ids from public.orders where account_id = mm.account() and status in ('open', 'partial');
    if v_ids is not null then perform public.cancel_orders(v_ids, mm.account());
      insert into mm.log (action, detail) values ('stopped', jsonb_build_object('cancelled', array_length(v_ids, 1))); end if;
    return 0;
  end if;
  if cfg.recomputed_at is null or cfg.recomputed_at < now() - interval '60 seconds' then
    perform mm.recompute();
    insert into mm.queue (club_id, reason) select club_id, 'fair' from mm.state on conflict do nothing;
  end if;
  loop
    -- next stock whose trade is at least delay_ms old (other reasons go at once)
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

-- the journal row of a re-quote gets the trade that caused it
create or replace function mm._log_trigger() returns trigger language plpgsql as $$
begin
  if new.action = 'requote' and coalesce(current_setting('mm.trigger', true), '') <> '' then
    new.detail := new.detail || jsonb_build_object('after', current_setting('mm.trigger', true)::jsonb);
  end if;
  return new;
end $$;
drop trigger if exists mm_log_trigger on mm.log;
create trigger mm_log_trigger before insert on mm.log for each row execute function mm._log_trigger();

-- the book shows which part of each price level is the market maker's (marked «M» in the app)
create or replace view public.order_book with (security_invoker = false) as
select o.instrument_id, o.side, o.price, sum(o.qty - o.filled)::int as qty, count(*)::int as orders,
  coalesce(sum(o.qty - o.filled) filter (where a.kind = 'market_maker'), 0)::int as mm_qty
from public.orders o join public.accounts a on a.id = o.account_id
where o.status in ('open', 'partial') and o.type = 'limit'
group by o.instrument_id, o.side, o.price;
grant select on public.order_book to anon, authenticated;
