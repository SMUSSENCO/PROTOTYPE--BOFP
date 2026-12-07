-- journal: every re-quote also lists the bot orders it removed (side, price, shares left), not only the count
create or replace function mm.requote(p_club int, p_reason text default 'tick', p_force boolean default false) returns void language plpgsql as $$
declare
  t0 timestamptz := clock_timestamp(); cfg mm.config; s mm.state; v_mm uuid := mm.account();
  v_q int; v_target int; v_qn numeric; v_mid numeric; v_lo numeric; v_hi numeric; v_half numeric; v_p0 numeric;
  v_old bigint[]; v_free int; v_ask_total int; v_bid_value numeric; v_avail numeric; v_clubs int;
  lv record; v_price int; v_qty int; v_placed int := 0; v_ask_vol jsonb := '[]'; v_bid_vol jsonb := '[]';
  v_ask_left int; v_bid_left int; v_ask_sum int := 0; v_bid_sum int := 0; v_l1a int; v_l1b int;
  v_center numeric; v_tr_price int; v_hours numeric; v_near_ask int; v_near_bid numeric; v_carry numeric; z record; v_zone numeric;
  v_ask_top int := 0; v_bid_bottom int := 2147483647; v_removed jsonb := '[]';
begin
  select * into cfg from mm.config;
  if not cfg.enabled then return; end if;
  select * into s from mm.state where club_id = p_club;
  if s.p_ref is null then return; end if;
  v_p0 := s.p_ref;
  v_lo := v_p0 * (1 - cfg.corridor); v_hi := v_p0 * (1 + cfg.corridor);

  -- centre: the last trade since the previous re-quote; else drift towards the reference price (≤ 1 %/h); goals act at once
  -- only trades started by players count (the bot's own fills while placing its ladder do not move its centre)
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
    v_hours := extract(epoch from now() - coalesce(s.center_at, now())) / 3600;
    v_center := s.center + sign(v_p0 * (1 + s.live) - s.center) * least(abs(v_p0 * (1 + s.live) - s.center), s.center * cfg.glide_per_hour * v_hours);
  end if;
  if s.live <> s.live_applied then v_center := v_center * (1 + s.live) / (1 + s.live_applied); end if;
  v_center := greatest(v_lo, least(v_hi, v_center));

  select coalesce(qty, 0) into v_q from public.holdings where account_id = v_mm and instrument_id = p_club;
  v_q := coalesce(v_q, 0);
  v_target := greatest(1, round(cfg.target_share * s.s_total));
  v_qn := greatest(-1, least(1, (v_q - v_target)::numeric / v_target));
  v_mid := greatest(v_lo, least(v_hi, v_center * (1 - cfg.gamma * v_qn * cfg.s_ref / greatest(1, s.s_total))));

  select coalesce(sum(qty - filled) filter (where side = 'sell'), 0), coalesce(sum(qty - filled) filter (where side = 'buy'), 0)
    into v_ask_left, v_bid_left from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial');
  if not p_force and s.p_mid is not null and v_tr_price is null and abs(v_mid - s.p_mid) < greatest(1, s.p_mid * cfg.deadband)
     and v_ask_left * 2 >= coalesce(s.ask_placed, 0) and v_bid_left * 2 >= coalesce(s.bid_placed, 0) and v_ask_left + v_bid_left > 0
     and (s.l1_ask is null or exists (select 1 from public.orders where account_id = v_mm and instrument_id = p_club and side = 'sell' and price = s.l1_ask and status in ('open', 'partial')))
     and (s.l1_bid is null or exists (select 1 from public.orders where account_id = v_mm and instrument_id = p_club and side = 'buy' and price = s.l1_bid and status in ('open', 'partial'))) then
    update mm.state set q = v_qn, q_now = v_q, q_target = v_target, center = v_center, center_at = now(), live_applied = s.live where club_id = p_club;
    return;
  end if;

  select array_agg(id), coalesce(jsonb_agg(jsonb_build_array(side, price, qty - filled) order by price desc), '[]')
    into v_old, v_removed from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial');
  if v_old is not null then perform public.cancel_orders(v_old, v_mm); end if;
  select qty - reserved into v_free from public.holdings where account_id = v_mm and instrument_id = p_club;
  v_free := coalesce(v_free, 0);
  v_half := s.spread / 2;
  v_ask_total := floor(cfg.book_share * v_free);
  select (available + locked) / 100.0 into v_avail from public.wallets where account_id = v_mm;
  select count(*) into v_clubs from mm.state where p_ref is not null;
  v_bid_value := case when s.chance = 0 then 0
    else least(greatest(v_ask_total, floor(cfg.book_share * v_target)), greatest(0, floor(cfg.max_share * s.s_total) - v_q)) * v_mid end;
  v_bid_value := least(v_bid_value, coalesce(v_avail, 0) / greatest(1, v_clubs));

  -- near the price: 40 % of the volume on 7 levels (level 1 at half the spread)
  for lv in select * from mm.ladder where level <= 7 order by level loop
    v_price := ceil(v_mid * (1 + v_half + lv.offset_pct - 0.0005));
    v_qty := floor(v_ask_total * 0.40 * lv.weight / 0.5);
    if v_qty > 0 then perform public.place_order(p_club, 'sell', 'limit', v_qty, greatest(1, v_price), v_mm); v_placed := v_placed + 1; v_ask_sum := v_ask_sum + v_qty;
      v_ask_top := greatest(v_ask_top, v_price); if lv.level = 1 then v_l1a := v_price; end if;
      v_ask_vol := v_ask_vol || jsonb_build_array(jsonb_build_array(v_price, v_qty)); end if;
    if v_bid_value > 0 then
      v_price := floor(v_mid * (1 - v_half - lv.offset_pct + 0.0005));
      v_qty := floor(v_bid_value * 0.40 * lv.weight / 0.5 / greatest(1, v_price));
      if v_qty > 0 and v_price > 0 then
        begin
          perform public.place_order(p_club, 'buy', 'limit', v_qty, v_price, v_mm); v_placed := v_placed + 1; v_bid_sum := v_bid_sum + v_qty;
          v_bid_bottom := least(v_bid_bottom, v_price); if lv.level = 1 then v_l1b := v_price; end if;
          v_bid_vol := v_bid_vol || jsonb_build_array(jsonb_build_array(v_price, v_qty));
        exception when others then
          insert into mm.log (club_id, action, detail) values (p_club, 'error', jsonb_build_object('error', 'buy level skipped: ' || sqlerrm));
        end;
      end if;
    end if;
  end loop;

  -- protection: 60 % of the volume at +10 / +20 / +30 % above the reference price (sells) and −10 / −20 / −30 % below (buys),
  -- growing towards the edge (10 / 20 / 30 %); a zone the price has already passed hands its volume to the next one
  v_carry := 0;
  for z in select * from (values (0.10, 0.10), (0.20, 0.20), (0.30, 0.30)) v(d, w) order by d loop
    v_zone := z.w + v_carry;
    v_price := ceil(v_p0 * (1 + z.d));
    if v_price <= v_ask_top and z.d < 0.30 then v_carry := v_zone; continue; end if;
    v_carry := 0;
    v_qty := floor(v_ask_total * v_zone);
    if v_qty > 0 then perform public.place_order(p_club, 'sell', 'limit', v_qty, greatest(v_price, v_ask_top + 1), v_mm); v_placed := v_placed + 1; v_ask_sum := v_ask_sum + v_qty;
      v_ask_vol := v_ask_vol || jsonb_build_array(jsonb_build_array(greatest(v_price, v_ask_top + 1), v_qty)); end if;
  end loop;
  v_carry := 0;
  for z in select * from (values (0.10, 0.10), (0.20, 0.20), (0.30, 0.30)) v(d, w) order by d loop
    exit when v_bid_value <= 0;
    v_zone := z.w + v_carry;
    v_price := floor(v_p0 * (1 - z.d));
    if v_price >= v_bid_bottom and z.d < 0.30 then v_carry := v_zone; continue; end if;
    v_carry := 0;
    v_price := least(v_price, v_bid_bottom - 1);
    v_qty := floor(v_bid_value * v_zone / greatest(1, v_price));
    if v_qty > 0 and v_price > 0 then
      begin
        perform public.place_order(p_club, 'buy', 'limit', v_qty, v_price, v_mm); v_placed := v_placed + 1; v_bid_sum := v_bid_sum + v_qty;
        v_bid_vol := v_bid_vol || jsonb_build_array(jsonb_build_array(v_price, v_qty));
      exception when others then
        insert into mm.log (club_id, action, detail) values (p_club, 'error', jsonb_build_object('error', 'buy wall skipped: ' || sqlerrm));
      end;
    end if;
  end loop;

  update mm.state set p_mid = v_mid, center = v_center, center_at = now(), live_applied = s.live, q = v_qn, q_now = v_q, q_target = v_target,
    quoted_at = now(), ask_placed = v_ask_sum, bid_placed = v_bid_sum, l1_ask = v_l1a, l1_bid = v_l1b where club_id = p_club;
  insert into mm.log (club_id, action, detail, ms) values (p_club, 'requote', jsonb_build_object(
    'reason', p_reason, 'p_ref', round(v_p0, 2), 'corridor', jsonb_build_array(round(v_lo), round(v_hi)), 'center', round(v_center, 2), 'p_mid', round(v_mid, 2),
    'q', round(v_qn, 3), 'inventory', v_q, 'target', v_target,
    'cancelled', coalesce(array_length(v_old, 1), 0), 'removed', v_removed, 'placed', v_placed, 'asks', v_ask_vol, 'bids', v_bid_vol), extract(epoch from clock_timestamp() - t0) * 1000);
end $$;
