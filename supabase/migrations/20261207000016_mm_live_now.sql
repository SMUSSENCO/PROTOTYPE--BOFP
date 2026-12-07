-- During a match the goal difference moves the bot's price at once (not limited by the gradual corridor).
create or replace function mm.requote(p_club int, p_reason text default 'tick', p_force boolean default false) returns void language plpgsql as $$
declare
  t0 timestamptz := clock_timestamp(); cfg mm.config; s mm.state; v_mm uuid := mm.account();
  v_q int; v_target int; v_qn numeric; v_mid numeric; v_lo numeric; v_hi numeric; v_half numeric;
  v_old bigint[]; v_free int; v_ask_total int; v_bid_value numeric; v_avail numeric; v_clubs int;
  v_pv numeric; v_drop_s int := 0; v_drop_b int := 0; lv record; v_price int; v_qty int; v_placed int := 0; v_drop int;
  v_ask_vol jsonb := '[]'; v_bid_vol jsonb := '[]'; v_side text; v_mmv numeric; v_wall numeric;
  v_ask_left int; v_bid_left int; v_ask_sum int := 0; v_bid_sum int := 0; v_l1a int; v_l1b int;
begin
  select * into cfg from mm.config;
  if not cfg.enabled then return; end if;
  select * into s from mm.state where club_id = p_club;
  if s.p_fair is null then return; end if;
  if s.anchor_day is distinct from current_date or s.anchor is null then
    update mm.state set anchor = coalesce(s.p_mid, mm.market_mid(p_club), s.p_fair), anchor_day = current_date, anchor_at = now() where club_id = p_club;
    select * into s from mm.state where club_id = p_club;
  end if;
  select coalesce(qty, 0) into v_q from public.holdings where account_id = v_mm and instrument_id = p_club;
  v_q := coalesce(v_q, 0);
  v_target := greatest(1, round(cfg.target_share * s.s_total));
  v_qn := greatest(-1, least(1, (v_q - v_target)::numeric / v_target));
  -- the fair price is held inside today's corridor first; the inventory skew moves the price after that,
  -- so it still works when the fair price is far away (a full skew moves the price by gamma, ±2 %)
  -- the corridor opens gradually: ±corridor over 24 h from the anchor (±20 % a day ≈ ±0.8 % an hour), never a jump
  v_lo := s.anchor * (1 - cfg.corridor * least(1, extract(epoch from now() - coalesce(s.anchor_at, now())) / 86400));
  v_hi := s.anchor * (1 + cfg.corridor * least(1, extract(epoch from now() - coalesce(s.anchor_at, now())) / 86400));
  -- the match effect (±2 % a goal, at most ±8 %) acts at once, on top of the corridor; the table moves the price gradually
  v_mid := greatest(v_lo, least(v_hi, s.p_fair / (1 + coalesce(s.live, 0)))) * (1 + coalesce(s.live, 0))
           * (1 - cfg.gamma * v_qn * cfg.s_ref / greatest(1, s.s_total));

  -- keep the ladder while the price barely moved and both sides still hold at least half of what was placed
  select coalesce(sum(qty - filled) filter (where side = 'sell'), 0), coalesce(sum(qty - filled) filter (where side = 'buy'), 0)
    into v_ask_left, v_bid_left from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial');
  -- …and its inner orders (level 1, closest to the price) are still standing: once one is fully bought or sold,
  -- the ladder moves up at once so the spread stays at its target
  if not p_force and s.p_mid is not null and abs(v_mid - s.p_mid) < greatest(1, s.p_mid * cfg.deadband)
     and v_ask_left * 2 >= coalesce(s.ask_placed, 0) and v_bid_left * 2 >= coalesce(s.bid_placed, 0)
     and v_ask_left + v_bid_left > 0
     and (s.l1_ask is null or exists (select 1 from public.orders where account_id = v_mm and instrument_id = p_club and side = 'sell' and price = s.l1_ask and status in ('open', 'partial')))
     and (s.l1_bid is null or exists (select 1 from public.orders where account_id = v_mm and instrument_id = p_club and side = 'buy' and price = s.l1_bid and status in ('open', 'partial'))) then
    update mm.state set q = v_qn, q_now = v_q, q_target = v_target where club_id = p_club;
    return;
  end if;

  select array_agg(id) into v_old from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial');
  if v_old is not null then perform public.cancel_orders(v_old, v_mm); end if;
  select qty - reserved into v_free from public.holdings where account_id = v_mm and instrument_id = p_club;
  v_free := coalesce(v_free, 0);
  v_half := s.spread / 2;
  v_ask_total := floor(cfg.book_share * v_free);
  select (available + locked) / 100.0 into v_avail from public.wallets where account_id = v_mm;
  select count(*) into v_clubs from mm.state where p_fair is not null;
  -- buys: the value of the sell ladder (at least the value of the target stock), none at the 3 % cap or with no eurocup chance
  -- buys: as much as the sells are worth, but never past the 3 % cap
  v_bid_value := case when s.chance = 0 then 0
    else least(greatest(v_ask_total, floor(cfg.book_share * v_target)), greatest(0, floor(cfg.max_share * s.s_total) - v_q)) * v_mid end;
  v_bid_value := least(v_bid_value, coalesce(v_avail, 0) / greatest(1, v_clubs));

  for v_side in select unnest(array['sell', 'buy']) loop
    select coalesce(sum(o.qty - o.filled), 0) into v_pv from public.orders o
      where o.instrument_id = p_club and o.status in ('open', 'partial') and o.side = v_side and o.account_id <> v_mm and o.type = 'limit'
        and o.price between v_mid * (1 - cfg.depth_band) and v_mid * (1 + cfg.depth_band);
    v_mmv := case when v_side = 'sell' then v_ask_total else floor(v_bid_value / v_mid) end;
    v_drop := 0;
    for lv in select * from mm.ladder where level >= 8 order by level desc loop
      v_wall := v_mmv * lv.weight;
      exit when v_mmv - v_wall < cfg.depth_share * (v_mmv - v_wall + v_pv);
      v_mmv := v_mmv - v_wall; v_drop := lv.level;
    end loop;
    if v_side = 'sell' then v_drop_s := v_drop; else v_drop_b := v_drop; end if;
  end loop;

  for lv in select * from mm.ladder order by level loop
    if v_drop_s = 0 or lv.level < v_drop_s then
      v_price := ceil(v_mid * (1 + v_half + lv.offset_pct - 0.0005));
      v_qty := floor(v_ask_total * lv.weight);
      if v_qty > 0 then perform public.place_order(p_club, 'sell', 'limit', v_qty, greatest(1, v_price), v_mm); v_placed := v_placed + 1; v_ask_sum := v_ask_sum + v_qty;
        if lv.level = 1 then v_l1a := v_price; end if;
        v_ask_vol := v_ask_vol || jsonb_build_array(jsonb_build_array(v_price, v_qty)); end if;
    end if;
    if (v_drop_b = 0 or lv.level < v_drop_b) and v_bid_value > 0 then
      v_price := floor(v_mid * (1 - v_half - lv.offset_pct + 0.0005));
      v_qty := floor(v_bid_value * lv.weight / greatest(1, v_price));
      if v_qty > 0 and v_price > 0 then
        begin
          perform public.place_order(p_club, 'buy', 'limit', v_qty, v_price, v_mm); v_placed := v_placed + 1; v_bid_sum := v_bid_sum + v_qty;
          if lv.level = 1 then v_l1b := v_price; end if;
          v_bid_vol := v_bid_vol || jsonb_build_array(jsonb_build_array(v_price, v_qty));
        exception when others then
          insert into mm.log (club_id, action, detail) values (p_club, 'error', jsonb_build_object('error', 'buy level skipped: ' || sqlerrm, 'price', v_price, 'qty', v_qty));
        end;
      end if;
    end if;
  end loop;

  update mm.state set p_mid = v_mid, q = v_qn, q_now = v_q, q_target = v_target, quoted_at = now(), ask_placed = v_ask_sum, bid_placed = v_bid_sum, l1_ask = v_l1a, l1_bid = v_l1b where club_id = p_club;
  insert into mm.log (club_id, action, detail, ms) values (p_club, 'requote', jsonb_build_object(
    'reason', p_reason, 'p_fair', round(s.p_fair, 2), 'p_mid', round(v_mid, 2), 'q', round(v_qn, 3), 'inventory', v_q, 'target', v_target,
    'cancelled', coalesce(array_length(v_old, 1), 0), 'placed', v_placed, 'asks', v_ask_vol, 'bids', v_bid_vol,
    'walls_off_sell', v_drop_s, 'walls_off_buy', v_drop_b), extract(epoch from clock_timestamp() - t0) * 1000);
end $$;
