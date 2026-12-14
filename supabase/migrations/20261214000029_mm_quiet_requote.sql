-- Market maker, 2026-12-14 (owner): a small trade no longer moves the whole ladder.
-- 1. The centre moves by the traded volume against one inner level of the ladder (1 share of 200 → 1/200 of the way).
-- 2. The 30-minute average carries one level of the book at the bot's centre, so one dear share cannot drag the sell side.
-- 3. An order within ±0.5 % of its wanted price and 50–110 % of its quantity stays; only what was eaten is put back.
-- 5. A sell is never larger than the free shares (kept orders hold some): it is cut, not refused with an error.
-- 4. Staged placing (levels 1–6 s, walls 10–30 s) only for a first ladder or a big move (a whole level eaten or > 2 %).
-- the bot's shares not yet locked in its open sells
create or replace function mm.free_shares(p_club int) returns int language sql stable as $$
  select greatest(0, coalesce((select qty from public.holdings where account_id = mm.account() and instrument_id = p_club), 0)
    - coalesce((select sum(qty - filled) from public.orders where account_id = mm.account() and instrument_id = p_club and side = 'sell' and status in ('open', 'partial')), 0))::int
$$;

-- delayed orders: a sell is cut to the free shares (never an error for that)
create or replace function mm.place_due() returns int language plpgsql as $$
declare r record; v_mm uuid := mm.account(); n int := 0; v_done jsonb := '{}'; v_qty int;
begin
  for r in delete from mm.pending where due_at <= clock_timestamp() returning * loop
    begin
      v_qty := case when r.side = 'sell' then least(r.qty, mm.free_shares(r.club_id)) else r.qty end;
      continue when v_qty <= 0;
      perform public.place_order(r.club_id, r.side, 'limit', v_qty, r.price, v_mm);
      v_done := jsonb_set(v_done, array[r.club_id::text], coalesce(v_done -> r.club_id::text, '[]') || jsonb_build_array(jsonb_build_array(r.side, r.price, v_qty, r.kind)));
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
  v_q int; v_target int; v_qn numeric; v_mid numeric; v_vwap numeric; v_mid_a numeric; v_mid_b numeric; v_skew numeric; v_up numeric; v_dn numeric; v_lo numeric; v_hi numeric; v_half numeric; v_p0 numeric;
  v_ask_total int; v_bid_value numeric; v_avail numeric; v_clubs int;
  lv record; v_price int; v_qty int; v_ask_left int; v_bid_left int; v_l1a int; v_l1b int;
  v_center numeric; v_tr_price int; v_hours numeric; v_goal numeric; v_carry numeric; z record; v_zone numeric;
  v_ask_top int := 0; v_bid_bottom int := 2147483647;
  v_want jsonb := '[]'; w record; o record; v_keep bigint[] := '{}'; v_cancel bigint[] := '{}'; v_removed jsonb := '[]';
  v_now jsonb := '[]'; v_later jsonb := '[]'; v_kept int := 0; v_ask_sum int := 0; v_bid_sum int := 0; v_due timestamptz;
  v_tr_qty int; v_tr_avg numeric; v_lvl int; v_w numeric := 0; v_big boolean := false; v_used bigint[] := '{}'; v_match bigint; v_open int;
begin
  select * into cfg from mm.config;
  if not cfg.enabled then return; end if;
  select * into s from mm.state where club_id = p_club;
  if s.p_ref is null then return; end if;
  -- working reference price (moves to the formula ≤ 10 %/day) with the last match's result (+2 % win, −2 % loss, until the next match)
  v_p0 := coalesce(s.p_work, s.p_ref) * (1 + coalesce(s.live, 0));
  -- the corridor ±30 % opens by N % to the side of the score (during the match and until the next one)
  v_up := case when coalesce(s.band_side, 0) > 0 then coalesce(s.band, 0) else 0 end;
  v_dn := case when coalesce(s.band_side, 0) < 0 then coalesce(s.band, 0) else 0 end;
  v_lo := v_p0 * (1 - cfg.corridor - v_dn); v_hi := v_p0 * (1 + cfg.corridor + v_up);

  -- centre: the last trade started by a player since the previous re-quote
  -- (2026-12-14) the centre moves by the traded volume against one inner level of the ladder: one share at a level of 200
  -- moves it 1/200 of the way, a trade that eats a whole level moves it all the way. A tiny trade no longer shifts the ladder.
  select coalesce(qty, 0) into v_q from public.holdings where account_id = v_mm and instrument_id = p_club;
  v_q := coalesce(v_q, 0);
  v_lvl := greatest(1, floor(floor(cfg.book_share * v_q) * 0.40 * 0.075 / 0.5));
  if s.center_at is not null then
    select price into v_tr_price from public.trades
      where instrument_id = p_club and created_at > s.center_at and buyer_id is distinct from seller_id
        and (case when taker_side = 'buy' then buyer_id else seller_id end) <> v_mm
      order by id desc limit 1;
    select sum(qty), sum(price::numeric * qty) / nullif(sum(qty), 0) into v_tr_qty, v_tr_avg from public.trades
      where instrument_id = p_club and created_at > s.center_at and buyer_id is distinct from seller_id
        and (case when taker_side = 'buy' then buyer_id else seller_id end) <> v_mm;
  end if;
  if v_tr_price is not null and s.center is not null then
    v_w := least(1, v_tr_qty::numeric / v_lvl);
    v_center := s.center + (v_tr_avg - s.center) * v_w;
    v_big := v_w >= 1 or abs(v_center - s.center) > s.center * 0.02;
  elsif v_tr_price is not null then
    v_center := v_tr_price; v_big := true;
  elsif s.center is null then
    v_center := coalesce(mm.market_mid(p_club), v_p0);
  else
    -- no trades: stay put inside ±15 % of the reference price; outside, creep back to that line (0.5 %/h)
    v_hours := extract(epoch from now() - coalesce(s.center_at, now())) / 3600;
    v_goal := greatest(v_p0 * (1 - cfg.hold_band), least(v_p0 * (1 + cfg.hold_band), s.center));
    v_center := s.center + sign(v_goal - s.center) * least(abs(v_goal - s.center), s.center * cfg.glide_per_hour * v_hours);
  end if;
  if s.live <> s.live_applied then v_center := v_center * (1 + s.live) / (1 + s.live_applied); end if;
  v_center := greatest(v_lo, least(v_hi, v_center));

  v_target := greatest(1, round(cfg.target_share * s.s_total));
  v_qn := greatest(-1, least(1, (v_q - v_target)::numeric / v_target));
  -- protection against «pump and sell to the bot»: its SELLS follow the last trade at once, its BUYS stand on the
  -- volume-weighted price of the last 30 minutes (and the other way round when the price is pushed down).
  -- One account sweeping a thin book, or two accounts printing one dear share, moves the average very little.
  select (coalesce(sum(price::numeric * qty), 0) + v_center * v_lvl) / (coalesce(sum(qty), 0) + v_lvl) into v_vwap from public.trades
    where instrument_id = p_club and buyer_id is distinct from seller_id and created_at > now() - cfg.avg_window;
  v_vwap := greatest(v_lo, least(v_hi, coalesce(v_vwap, v_center)));
  v_skew := 1 - cfg.gamma * v_qn * cfg.s_ref / greatest(1, s.s_total);
  v_mid_a := greatest(v_lo, least(v_hi, greatest(v_center, v_vwap) * v_skew));   -- sells: never below the average
  v_mid_b := greatest(v_lo, least(v_hi, least(v_center, v_vwap) * v_skew));      -- buys: never above the average
  v_mid := greatest(v_lo, least(v_hi, v_center * v_skew));

  -- what is up or on its way (orders waiting for their second count as up)
  select coalesce(sum(qty - filled) filter (where side = 'sell'), 0), coalesce(sum(qty - filled) filter (where side = 'buy'), 0)
    into v_ask_left, v_bid_left from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial');
  v_ask_left := v_ask_left + coalesce((select sum(qty) from mm.pending where club_id = p_club and side = 'sell'), 0);
  v_bid_left := v_bid_left + coalesce((select sum(qty) from mm.pending where club_id = p_club and side = 'buy'), 0);
  if not p_force and s.p_mid is not null and not v_big and abs(v_mid - s.p_mid) < greatest(1, s.p_mid * cfg.deadband)
     and s.band = s.band_applied and s.band_side = s.band_side_applied   -- the corridor edge moved: the walls must move too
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
    v_price := ceil(v_mid_a * (1 + v_half + lv.offset_pct - 0.0005));
    v_qty := floor(v_ask_total * 0.40 * lv.weight / 0.5);
    if v_qty > 0 then v_want := v_want || jsonb_build_array(jsonb_build_array('sell', greatest(1, v_price), v_qty, lv.level - 1, 'near'));
      v_ask_top := greatest(v_ask_top, v_price); if lv.level = 1 then v_l1a := v_price; end if; end if;
    if v_bid_value > 0 then
      v_price := floor(v_mid_b * (1 - v_half - lv.offset_pct + 0.0005));
      v_qty := floor(v_bid_value * 0.40 * lv.weight / 0.5 / greatest(1, v_price));
      if v_qty > 0 and v_price > 0 then v_want := v_want || jsonb_build_array(jsonb_build_array('buy', v_price, v_qty, lv.level - 1, 'near'));
        v_bid_bottom := least(v_bid_bottom, v_price); if lv.level = 1 then v_l1b := v_price; end if; end if;
    end if;
  end loop;
  v_carry := 0;
  for z in select * from (values (0.10, 0.10, 10), (0.20, 0.20, 20), (cfg.corridor + v_up, 0.30, 30)) v(d, w, delay) order by d loop
    v_zone := z.w + v_carry; v_price := ceil(v_p0 * (1 + z.d));
    if v_price <= v_ask_top and z.delay < 30 then v_carry := v_zone; continue; end if;
    v_carry := 0; v_qty := floor(v_ask_total * v_zone);
    if v_qty > 0 then v_want := v_want || jsonb_build_array(jsonb_build_array('sell', greatest(v_price, v_ask_top + 1), v_qty, z.delay, 'wall')); end if;
  end loop;
  v_carry := 0;
  for z in select * from (values (0.10, 0.10, 10), (0.20, 0.20, 20), (cfg.corridor + v_dn, 0.30, 30)) v(d, w, delay) order by d loop
    exit when v_bid_value <= 0;
    v_zone := z.w + v_carry; v_price := floor(v_p0 * (1 - z.d));
    if v_price >= v_bid_bottom and z.delay < 30 then v_carry := v_zone; continue; end if;
    v_carry := 0; v_price := least(v_price, v_bid_bottom - 1);
    v_qty := floor(v_bid_value * v_zone / greatest(1, v_price));
    if v_qty > 0 and v_price > 0 then v_want := v_want || jsonb_build_array(jsonb_build_array('buy', v_price, v_qty, z.delay, 'wall')); end if;
  end loop;

  -- (2026-12-14) keep what is close enough: within ±0.5 % of the wanted price and 50–110 % of its quantity. The kept order
  -- stands for that level; only what was really eaten is put back.
  select count(*) into v_open from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial');
  for w in select ord, e->>0 as side, (e->>1)::int as price, (e->>2)::int as qty from jsonb_array_elements(v_want) with ordinality as x(e, ord) loop
    select o2.id into v_match from public.orders o2 where o2.account_id = v_mm and o2.instrument_id = p_club and o2.status in ('open', 'partial')
      and o2.side = w.side and not (o2.id = any (v_used)) and abs(o2.price - w.price) <= greatest(1, w.price * 0.005)
      and (o2.qty - o2.filled) between floor(w.qty * 0.5) and ceil(w.qty * 1.1)
      order by abs(o2.price - w.price), o2.id limit 1;
    if v_match is not null then
      v_used := v_used || v_match;
      v_want := jsonb_set(v_want, array[(w.ord - 1)::text, '5'], to_jsonb(v_match));
    end if;
  end loop;
  for o in select id, side, price, qty - filled as left from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial') order by price desc loop
    if o.id = any (v_used) then v_keep := v_keep || o.id; v_kept := v_kept + 1;
    else v_cancel := v_cancel || o.id; v_removed := v_removed || jsonb_build_array(jsonb_build_array(o.side, o.price, o.left)); end if;
  end loop;
  if array_length(v_cancel, 1) > 0 then perform public.cancel_orders(v_cancel, v_mm); end if;
  -- waiting orders that are no longer wanted go too
  delete from mm.pending p where p.club_id = p_club and not exists (
    select 1 from jsonb_array_elements(v_want) e where e->>0 = p.side and (e->>1)::int = p.price and e->>5 is null);

  for w in select e->>0 as side, (e->>1)::int as price, (e->>2)::int as qty, (e->>3)::int as delay, e->>4 as kind, e->>5 as kept from jsonb_array_elements(v_want) e loop
    if w.side = 'sell' then v_ask_sum := v_ask_sum + w.qty; else v_bid_sum := v_bid_sum + w.qty; end if;
    continue when w.kept is not null;
    -- staged placing (levels 1–6 s, walls 10–30 s) only for a first ladder or a big move; a small refill goes up at once
    if w.delay = 0 or not (v_big or v_open = 0) then
      begin
        if w.side = 'sell' then w.qty := least(w.qty, mm.free_shares(p_club)); end if;
        continue when w.qty <= 0;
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

  update mm.state set p_mid = v_mid, center = v_center, center_at = now(), live_applied = s.live, band_applied = s.band, band_side_applied = s.band_side, q = v_qn, q_now = v_q, q_target = v_target,
    quoted_at = now(), ask_placed = v_ask_sum, bid_placed = v_bid_sum, l1_ask = v_l1a, l1_bid = v_l1b where club_id = p_club;
  insert into mm.log (club_id, action, detail, ms) values (p_club, 'requote', jsonb_build_object(
    'reason', p_reason, 'p_ref', round(s.p_ref, 2), 'p_work', round(v_p0, 2), 'corridor', jsonb_build_array(round(v_lo), round(v_hi)), 'center', round(v_center, 2), 'avg30', round(v_vwap, 2), 'sell_from', round(v_mid_a, 2), 'buy_from', round(v_mid_b, 2), 'p_mid', round(v_mid, 2),
    'q', round(v_qn, 3), 'inventory', v_q, 'target', v_target,
    'cancelled', coalesce(array_length(v_cancel, 1), 0), 'removed', v_removed, 'kept', v_kept, 'trade_qty', v_tr_qty, 'moved', round(v_w, 3), 'big', v_big,
    'placed_now', v_now, 'later', v_later, 'placed', jsonb_array_length(v_now)), extract(epoch from clock_timestamp() - t0) * 1000);
end $$;
