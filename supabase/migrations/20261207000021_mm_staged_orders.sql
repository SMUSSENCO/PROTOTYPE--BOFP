-- Market maker, owner's decisions 2026-12-07:
--  * orders go up one after another, not all at once: level 1 at once, the next levels 1…6 s later,
--    the protection at ±10 / 20 / 30 % of the reference price 10 / 20 / 30 s later (farther = later);
--  * a re-quote keeps the bot orders that are already right (same side and price, size within 20 %),
--    so the far protection is not pulled and put back after every trade;
--  * with no trades the price does not move while it is within ±15 % of the reference price;
--    outside that it creeps back towards the ±15 % line very slowly (0.5 % an hour).
alter table mm.config add column if not exists hold_band numeric not null default 0.15;
update mm.config set glide_per_hour = 0.005;

create table if not exists mm.pending (
  club_id int not null references public.clubs(id),
  side text not null, price int not null, qty int not null,
  due_at timestamptz not null, kind text not null,
  primary key (club_id, side, price)
);

-- puts up the bot orders whose time has come (called every second by mm.process)
create or replace function mm.place_due() returns int language plpgsql as $$
declare r record; v_mm uuid := mm.account(); n int := 0; v_done jsonb := '{}';
begin
  for r in delete from mm.pending where due_at <= clock_timestamp() returning * loop
    begin
      perform public.place_order(r.club_id, r.side, 'limit', r.qty, r.price, v_mm);
      v_done := jsonb_set(v_done, array[r.club_id::text], coalesce(v_done -> r.club_id::text, '[]') || jsonb_build_array(jsonb_build_array(r.side, r.price, r.qty, r.kind)));
      n := n + 1;
    exception when others then
      insert into mm.log (club_id, action, detail) values (r.club_id, 'error', jsonb_build_object('error', 'delayed order skipped: ' || sqlerrm));
    end;
  end loop;
  insert into mm.log (club_id, action, detail)
    select k::int, 'later', jsonb_build_object('placed', v) from jsonb_each(v_done) as e(k, v);
  return n;
end $$;

create or replace function mm.requote(p_club int, p_reason text default 'tick', p_force boolean default false) returns void language plpgsql as $$
declare
  t0 timestamptz := clock_timestamp(); cfg mm.config; s mm.state; v_mm uuid := mm.account();
  v_q int; v_target int; v_qn numeric; v_mid numeric; v_lo numeric; v_hi numeric; v_half numeric; v_p0 numeric;
  v_ask_total int; v_bid_value numeric; v_avail numeric; v_clubs int;
  lv record; v_price int; v_qty int; v_ask_left int; v_bid_left int; v_l1a int; v_l1b int;
  v_center numeric; v_tr_price int; v_hours numeric; v_goal numeric; v_carry numeric; z record; v_zone numeric;
  v_ask_top int := 0; v_bid_bottom int := 2147483647;
  v_want jsonb := '[]'; w record; o record; v_keep bigint[] := '{}'; v_cancel bigint[] := '{}'; v_removed jsonb := '[]';
  v_now jsonb := '[]'; v_later jsonb := '[]'; v_kept int := 0; v_ask_sum int := 0; v_bid_sum int := 0; v_due timestamptz;
begin
  select * into cfg from mm.config;
  if not cfg.enabled then return; end if;
  select * into s from mm.state where club_id = p_club;
  if s.p_ref is null then return; end if;
  v_p0 := s.p_ref;
  v_lo := v_p0 * (1 - cfg.corridor); v_hi := v_p0 * (1 + cfg.corridor);

  -- centre: the last trade started by a player since the previous re-quote
  if s.center_at is not null then
    select price into v_tr_price from public.trades
      where instrument_id = p_club and created_at > s.center_at and buyer_id is distinct from seller_id
        and (case when taker_side = 'buy' then buyer_id else seller_id end) <> v_mm
      order by id desc limit 1;
  end if;
  if v_tr_price is not null then
    v_center := v_tr_price;
  elsif s.center is null then
    v_center := coalesce(mm.market_mid(p_club), v_p0);
  else
    -- no trades: stay put inside ±15 % of the reference price; outside, creep back to that line (0.5 %/h)
    v_hours := extract(epoch from now() - coalesce(s.center_at, now())) / 3600;
    v_goal := greatest(v_p0 * (1 + s.live) * (1 - cfg.hold_band), least(v_p0 * (1 + s.live) * (1 + cfg.hold_band), s.center));
    v_center := s.center + sign(v_goal - s.center) * least(abs(v_goal - s.center), s.center * cfg.glide_per_hour * v_hours);
  end if;
  if s.live <> s.live_applied then v_center := v_center * (1 + s.live) / (1 + s.live_applied); end if;
  v_center := greatest(v_lo, least(v_hi, v_center));

  select coalesce(qty, 0) into v_q from public.holdings where account_id = v_mm and instrument_id = p_club;
  v_q := coalesce(v_q, 0);
  v_target := greatest(1, round(cfg.target_share * s.s_total));
  v_qn := greatest(-1, least(1, (v_q - v_target)::numeric / v_target));
  v_mid := greatest(v_lo, least(v_hi, v_center * (1 - cfg.gamma * v_qn * cfg.s_ref / greatest(1, s.s_total))));

  -- what is up or on its way (orders waiting for their second count as up)
  select coalesce(sum(qty - filled) filter (where side = 'sell'), 0), coalesce(sum(qty - filled) filter (where side = 'buy'), 0)
    into v_ask_left, v_bid_left from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial');
  v_ask_left := v_ask_left + coalesce((select sum(qty) from mm.pending where club_id = p_club and side = 'sell'), 0);
  v_bid_left := v_bid_left + coalesce((select sum(qty) from mm.pending where club_id = p_club and side = 'buy'), 0);
  if not p_force and s.p_mid is not null and v_tr_price is null and abs(v_mid - s.p_mid) < greatest(1, s.p_mid * cfg.deadband)
     and v_ask_left * 2 >= coalesce(s.ask_placed, 0) and v_bid_left * 2 >= coalesce(s.bid_placed, 0) and v_ask_left + v_bid_left > 0
     and (s.l1_ask is null or exists (select 1 from public.orders where account_id = v_mm and instrument_id = p_club and side = 'sell' and price = s.l1_ask and status in ('open', 'partial')))
     and (s.l1_bid is null or exists (select 1 from public.orders where account_id = v_mm and instrument_id = p_club and side = 'buy' and price = s.l1_bid and status in ('open', 'partial'))) then
    update mm.state set q = v_qn, q_now = v_q, q_target = v_target, center = v_center, center_at = now(), live_applied = s.live where club_id = p_club;
    return;
  end if;

  v_half := s.spread / 2;
  v_ask_total := floor(cfg.book_share * v_q);
  select (available + locked) / 100.0 into v_avail from public.wallets where account_id = v_mm;
  select count(*) into v_clubs from mm.state where p_ref is not null;
  v_bid_value := case when s.chance = 0 then 0
    else least(greatest(v_ask_total, floor(cfg.book_share * v_target)), greatest(0, floor(cfg.max_share * s.s_total) - v_q)) * v_mid end;
  v_bid_value := least(v_bid_value, coalesce(v_avail, 0) / greatest(1, v_clubs));

  -- the wanted ladder: [side, price, qty, delay s, kind]
  for lv in select * from mm.ladder where level <= 7 order by level loop
    v_price := ceil(v_mid * (1 + v_half + lv.offset_pct - 0.0005));
    v_qty := floor(v_ask_total * 0.40 * lv.weight / 0.5);
    if v_qty > 0 then v_want := v_want || jsonb_build_array(jsonb_build_array('sell', greatest(1, v_price), v_qty, lv.level - 1, 'near'));
      v_ask_top := greatest(v_ask_top, v_price); if lv.level = 1 then v_l1a := v_price; end if; end if;
    if v_bid_value > 0 then
      v_price := floor(v_mid * (1 - v_half - lv.offset_pct + 0.0005));
      v_qty := floor(v_bid_value * 0.40 * lv.weight / 0.5 / greatest(1, v_price));
      if v_qty > 0 and v_price > 0 then v_want := v_want || jsonb_build_array(jsonb_build_array('buy', v_price, v_qty, lv.level - 1, 'near'));
        v_bid_bottom := least(v_bid_bottom, v_price); if lv.level = 1 then v_l1b := v_price; end if; end if;
    end if;
  end loop;
  v_carry := 0;
  for z in select * from (values (0.10, 0.10, 10), (0.20, 0.20, 20), (0.30, 0.30, 30)) v(d, w, delay) order by d loop
    v_zone := z.w + v_carry; v_price := ceil(v_p0 * (1 + z.d));
    if v_price <= v_ask_top and z.d < 0.30 then v_carry := v_zone; continue; end if;
    v_carry := 0; v_qty := floor(v_ask_total * v_zone);
    if v_qty > 0 then v_want := v_want || jsonb_build_array(jsonb_build_array('sell', greatest(v_price, v_ask_top + 1), v_qty, z.delay, 'wall')); end if;
  end loop;
  v_carry := 0;
  for z in select * from (values (0.10, 0.10, 10), (0.20, 0.20, 20), (0.30, 0.30, 30)) v(d, w, delay) order by d loop
    exit when v_bid_value <= 0;
    v_zone := z.w + v_carry; v_price := floor(v_p0 * (1 - z.d));
    if v_price >= v_bid_bottom and z.d < 0.30 then v_carry := v_zone; continue; end if;
    v_carry := 0; v_price := least(v_price, v_bid_bottom - 1);
    v_qty := floor(v_bid_value * v_zone / greatest(1, v_price));
    if v_qty > 0 and v_price > 0 then v_want := v_want || jsonb_build_array(jsonb_build_array('buy', v_price, v_qty, z.delay, 'wall')); end if;
  end loop;

  -- keep what is already right, remove the rest
  for o in select id, side, price, qty - filled as left from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial') order by price desc loop
    if exists (select 1 from jsonb_array_elements(v_want) e where e->>0 = o.side and (e->>1)::int = o.price
                 and o.left between floor((e->>2)::int * 0.8) and ceil((e->>2)::int * 1.2)) then
      v_keep := v_keep || o.id; v_kept := v_kept + 1;
    else
      v_cancel := v_cancel || o.id; v_removed := v_removed || jsonb_build_array(jsonb_build_array(o.side, o.price, o.left));
    end if;
  end loop;
  if array_length(v_cancel, 1) > 0 then perform public.cancel_orders(v_cancel, v_mm); end if;
  -- waiting orders that are no longer wanted go too
  delete from mm.pending p where p.club_id = p_club and not exists (
    select 1 from jsonb_array_elements(v_want) e where e->>0 = p.side and (e->>1)::int = p.price);

  for w in select e->>0 as side, (e->>1)::int as price, (e->>2)::int as qty, (e->>3)::int as delay, e->>4 as kind from jsonb_array_elements(v_want) e loop
    if w.side = 'sell' then v_ask_sum := v_ask_sum + w.qty; else v_bid_sum := v_bid_sum + w.qty; end if;
    continue when exists (select 1 from public.orders where id = any (v_keep) and side = w.side and price = w.price);
    if w.delay = 0 then
      begin
        perform public.place_order(p_club, w.side, 'limit', w.qty, w.price, v_mm);
        v_now := v_now || jsonb_build_array(jsonb_build_array(w.side, w.price, w.qty));
      exception when others then
        insert into mm.log (club_id, action, detail) values (p_club, 'error', jsonb_build_object('error', w.side || ' level skipped: ' || sqlerrm));
      end;
    else
      -- an order already waiting keeps its time, so busy trading does not hold the protection back
      select due_at into v_due from mm.pending where club_id = p_club and side = w.side and price = w.price;
      insert into mm.pending (club_id, side, price, qty, due_at, kind)
        values (p_club, w.side, w.price, w.qty, coalesce(v_due, clock_timestamp() + make_interval(secs => w.delay)), w.kind)
        on conflict (club_id, side, price) do update set qty = excluded.qty;
      v_later := v_later || jsonb_build_array(jsonb_build_array(w.side, w.price, w.qty, ceil(extract(epoch from coalesce(v_due, clock_timestamp() + make_interval(secs => w.delay)) - clock_timestamp()))));
    end if;
  end loop;

  update mm.state set p_mid = v_mid, center = v_center, center_at = now(), live_applied = s.live, q = v_qn, q_now = v_q, q_target = v_target,
    quoted_at = now(), ask_placed = v_ask_sum, bid_placed = v_bid_sum, l1_ask = v_l1a, l1_bid = v_l1b where club_id = p_club;
  insert into mm.log (club_id, action, detail, ms) values (p_club, 'requote', jsonb_build_object(
    'reason', p_reason, 'p_ref', round(v_p0, 2), 'corridor', jsonb_build_array(round(v_lo), round(v_hi)), 'center', round(v_center, 2), 'p_mid', round(v_mid, 2),
    'q', round(v_qn, 3), 'inventory', v_q, 'target', v_target,
    'cancelled', coalesce(array_length(v_cancel, 1), 0), 'removed', v_removed, 'kept', v_kept,
    'placed_now', v_now, 'later', v_later, 'placed', jsonb_array_length(v_now)), extract(epoch from clock_timestamp() - t0) * 1000);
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
