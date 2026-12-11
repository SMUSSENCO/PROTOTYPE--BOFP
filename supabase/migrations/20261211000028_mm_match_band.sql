-- Matches (owner's decisions 2026-12-11):
--  * during a match the bot does NOT move the price itself. It opens the corridor (±30 % of the reference price) to the side
--    of the score by N = 2 % × goal difference × opponent factor, at most 8 % (so up to +38 % / −38 %); players move the price;
--    opponent factor by the opponent's place in its league: win over 1–4 ×1.5, 5–10 ×1, 11+ ×0.5; loss to 1–4 ×0.5, 5–10 ×1, 11+ ×1.5;
--  * at the final whistle the result stays until the club's next match: the reference price +2 % for a win, −2 % for a loss
--    (0 for a draw), and the opened edge stays too; if players do not move the price, the bot moves its own prices by those 2 %;
--  * the next match replaces it.
alter table mm.live add column if not exists opp text;
alter table mm.state add column if not exists band numeric not null default 0, add column if not exists band_side int not null default 0,
  add column if not exists res_adj numeric not null default 0, add column if not exists band_applied numeric not null default 0, add column if not exists band_side_applied int not null default 0, add column if not exists res_at timestamptz, add column if not exists res_text text;
alter table mm.config add column if not exists goal_step numeric not null default 0.02, add column if not exists band_cap numeric not null default 0.08,
  add column if not exists res_step numeric not null default 0.02;

-- how strong the opponent is: its place in its league (market clubs through their own table row)
create or replace function mm.opp_factor(p_opp text, p_win boolean) returns numeric language sql stable as $$
  select coalesce((select case when t.pos <= 4 then case when p_win then 1.5 else 0.5 end
                               when t.pos <= 10 then 1.0
                               else case when p_win then 0.5 else 1.5 end end
    from mm.league_table t
    where mm.norm(t.team) = mm.norm(p_opp)
       or t.team in (select lt.team from mm.league_table lt join mm.club_names a on a.alias = mm.norm(lt.team)
                     where a.club_id = (select club_id from mm.club_names where alias = mm.norm(p_opp)))
    order by t.pos limit 1), 1.0) $$;

create or replace function mm.recompute() returns void language plpgsql as $$
declare cfg mm.config; v_sref numeric; v_top numeric;
begin
  select * into cfg from mm.config;
  insert into mm.state (club_id) select id from public.clubs on conflict do nothing;
  select max(points) into v_top from mm.uefa_ranking;

  -- table data: place, matches, chance of a eurocup place (normal approximation of the points gap)
  update mm.state s set strength = x.strength, chance = x.chance, games_left = x.gl, s_total = x.s_total, pos = x.pos, teams = x.teams,
      games = x.games, played = x.played, updated_at = now()
  from (
    select cl.id, l.teams, l.games, t.pos, t.played,
      (select coalesce(sum(qty), 0) from public.holdings h where h.instrument_id = cl.id)::int as s_total,
      case when t.pos is null then null else
        l.weight * (1 + 0.5 * (l.teams - t.pos)::numeric / (l.teams - 1))
        + coalesce(mm.ec_points(e.comp, e.pos), 0) * case when cfg.ec_scaled then l.weight else 1 end end as strength,
      case when t.pos is null then null else greatest(0, l.games - t.played) end as gl,
      case when t.pos is null then null
        else (select case
          when gl = 0 then case when t.pos <= l.ec_places then 1 else 0 end
          when t.pos > l.ec_places and t.points + 3 * gl < rival then 0
          else mm.phi((t.points - rival)::numeric / (cfg.chance_k * sqrt(gl::numeric))) end
          from (select greatest(0, l.games - t.played) as gl,
            (select points from mm.league_table r where r.league = l.code and r.pos = case when t.pos <= l.ec_places then l.ec_places + 1 else l.ec_places end) as rival) z)
      end as chance
    from public.clubs cl
    join mm.leagues l on l.code = cl.league
    left join lateral (select lt.* from mm.league_table lt join mm.club_names a on a.alias = mm.norm(lt.team) and a.club_id = cl.id where lt.league = cl.league limit 1) t on true
    left join mm.eurocups e on e.club_id = cl.id
  ) x where s.club_id = x.id;

  -- matches: during the game the bot does not move the price, it opens the corridor to the side of the score by
  -- N = 2 % × goal difference × opponent factor (≤ 8 %); at the final whistle the result (+2 % / −2 %) and N stay until the next match
  update mm.state s set band = least(cfg.band_cap, cfg.goal_step * abs(l.goals_for - l.goals_against) * mm.opp_factor(l.opp, l.goals_for > l.goals_against)),
      band_side = sign(l.goals_for - l.goals_against)
  from mm.live l where l.club_id = s.club_id and l.status = 'live';
  update mm.state s set res_adj = cfg.res_step * sign(l.goals_for - l.goals_against),
      band = least(cfg.band_cap, cfg.goal_step * abs(l.goals_for - l.goals_against) * mm.opp_factor(l.opp, l.goals_for > l.goals_against)),
      band_side = sign(l.goals_for - l.goals_against), res_at = l.updated_at,
      res_text = l.goals_for || ':' || l.goals_against || coalesce(' — ' || l.opp, '')
  from mm.live l where l.club_id = s.club_id and l.status = 'finished' and (s.res_at is null or s.res_at < l.updated_at);
  update mm.state set live = coalesce(res_adj, 0);

  -- the coefficients
  update mm.state s set
    chance_adj = case when s.chance is null then null else 0.5 + (s.chance - 0.5) * coalesce(s.played, 0)::numeric / greatest(1, s.games) end,
    depth = power(least(1, coalesce(s.played, 0)::numeric / greatest(1, s.games / 2.0)), 2),
    k_uefa = 0.85 + 0.30 * coalesce((select u.points from mm.uefa_ranking u where u.club_id = s.club_id), 0) / greatest(1, coalesce(v_top, 1)),
    k_league = 0.70 + 0.30 * l.weight
  from public.clubs c join mm.leagues l on l.code = c.league where c.id = s.club_id;
  update mm.state s set
    k_pos = case when s.pos is null then 1 else 1 + cfg.pos_amp * s.depth * (s.teams + 1 - 2 * s.pos)::numeric / greatest(1, s.teams - 1) end,
    k_ch = case when s.chance_adj is null then 1
      when s.chance_adj < 0.5 then cfg.chance_lo + (1 - cfg.chance_lo) * s.chance_adj / 0.5
      else 1 + (cfg.chance_hi - 1) * (s.chance_adj - 0.5) / 0.5 end,
    k_ec = 1 + coalesce(case e.comp when 'ucl' then cfg.ec_ucl when 'uel' then cfg.ec_uel when 'uecl' then cfg.ec_uecl end, 0)
             * (1 + 0.5 * least(1, coalesce(e.played, 0) / 8.0) * (37 - 2 * least(36, greatest(1, coalesce(e.pos, 18))))::numeric / 35
                + coalesce((cfg.ec_stage ->> coalesce(e.stage, 'league'))::numeric, 0)),
    p_season = cfg.base_coins * s.k_uefa * s.k_league
             * (1 + coalesce(case e.comp when 'ucl' then cfg.ec_ucl when 'uel' then cfg.ec_uel when 'uecl' then cfg.ec_uecl end, 0))
  from mm.state s2 left join mm.eurocups e on e.club_id = s2.club_id where s2.club_id = s.club_id;

  update mm.state set e_mult = k_ch, p_base = cfg.base_coins * k_uefa * k_league * k_pos * k_ec * k_ch;
  update mm.state set p_ref = p_base, p_fair = p_base * (1 + live);
  -- the working reference price follows the formula by at most work_per_day (10 %) a day
  update mm.state s set p_work = case when s.p_work is null then coalesce(
        (select t.price from public.trades t where t.instrument_id = s.club_id order by t.created_at desc, t.id desc limit 1), s.p_ref)
      else s.p_work + sign(s.p_ref - s.p_work) * least(abs(s.p_ref - s.p_work),
        s.p_work * cfg.work_per_day * extract(epoch from now() - coalesce(s.work_at, now())) / 86400) end,
    work_at = now()
  where s.p_ref is not null;

  update mm.state s set rank = r.rk, spread = case when r.rk <= cfg.top_n then cfg.spread_top
      else cfg.spread_second + (cfg.spread_last - cfg.spread_second) * (r.rk - cfg.top_n - 1) / greatest(1, r.total - cfg.top_n - 1) end
  from (select club_id, rank() over (order by p_ref desc nulls last) as rk, count(*) over () as total from mm.state) r where r.club_id = s.club_id;
  select coalesce(cfg.s_ref, avg(s_total)) into v_sref from mm.state;
  update mm.config set recomputed_at = now(), s_ref = coalesce(s_ref, v_sref);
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
    v_goal := greatest(v_p0 * (1 - cfg.hold_band), least(v_p0 * (1 + cfg.hold_band), s.center));
    v_center := s.center + sign(v_goal - s.center) * least(abs(v_goal - s.center), s.center * cfg.glide_per_hour * v_hours);
  end if;
  if s.live <> s.live_applied then v_center := v_center * (1 + s.live) / (1 + s.live_applied); end if;
  v_center := greatest(v_lo, least(v_hi, v_center));

  select coalesce(qty, 0) into v_q from public.holdings where account_id = v_mm and instrument_id = p_club;
  v_q := coalesce(v_q, 0);
  v_target := greatest(1, round(cfg.target_share * s.s_total));
  v_qn := greatest(-1, least(1, (v_q - v_target)::numeric / v_target));
  -- protection against «pump and sell to the bot»: its SELLS follow the last trade at once, its BUYS stand on the
  -- volume-weighted price of the last 30 minutes (and the other way round when the price is pushed down).
  -- One account sweeping a thin book, or two accounts printing one dear share, moves the average very little.
  select sum(price::numeric * qty) / nullif(sum(qty), 0) into v_vwap from public.trades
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
  if not p_force and s.p_mid is not null and v_tr_price is null and abs(v_mid - s.p_mid) < greatest(1, s.p_mid * cfg.deadband)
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

  update mm.state set p_mid = v_mid, center = v_center, center_at = now(), live_applied = s.live, band_applied = s.band, band_side_applied = s.band_side, q = v_qn, q_now = v_q, q_target = v_target,
    quoted_at = now(), ask_placed = v_ask_sum, bid_placed = v_bid_sum, l1_ask = v_l1a, l1_bid = v_l1b where club_id = p_club;
  insert into mm.log (club_id, action, detail, ms) values (p_club, 'requote', jsonb_build_object(
    'reason', p_reason, 'p_ref', round(s.p_ref, 2), 'p_work', round(v_p0, 2), 'corridor', jsonb_build_array(round(v_lo), round(v_hi)), 'center', round(v_center, 2), 'avg30', round(v_vwap, 2), 'sell_from', round(v_mid_a, 2), 'buy_from', round(v_mid_b, 2), 'p_mid', round(v_mid, 2),
    'q', round(v_qn, 3), 'inventory', v_q, 'target', v_target,
    'cancelled', coalesce(array_length(v_cancel, 1), 0), 'removed', v_removed, 'kept', v_kept,
    'placed_now', v_now, 'later', v_later, 'placed', jsonb_array_length(v_now)), extract(epoch from clock_timestamp() - t0) * 1000);
end $$;



create or replace function public.mm_ingest(p_token text, p_payload jsonb) returns jsonb language plpgsql security definer set search_path = public, mm, extensions as $$
declare v_l text; r jsonb; n_t int := 0; n_e int := 0; n_l int := 0; v_club int;
begin
  if (select ingest_token_hash from mm.config) is distinct from encode(extensions.digest(p_token, 'sha256'), 'hex') then raise exception 'bad token'; end if;
  for v_l in select jsonb_object_keys(coalesce(p_payload->'leagues', '{}')) loop
    if not exists (select 1 from mm.leagues where code = v_l) then continue; end if;
    delete from mm.league_table where league = v_l;
    for r in select * from jsonb_array_elements(p_payload->'leagues'->v_l) loop
      insert into mm.league_table (league, pos, team, played, points) values (v_l, (r->>0)::int, r->>1, (r->>2)::int, (r->>3)::int) on conflict do nothing;
      n_t := n_t + 1;
    end loop;
  end loop;
  for r in select * from jsonb_array_elements(coalesce(p_payload->'eurocups', '[]')) loop
    select club_id into v_club from mm.club_names where alias = mm.norm(r->>'team');
    if v_club is null then continue; end if;
    insert into mm.eurocups (club_id, comp, pos, played, points, stage, updated_at)
      values (v_club, r->>'comp', (r->>'pos')::int, (r->>'played')::int, (r->>'points')::int, coalesce(r->>'stage', 'league'), now())
      on conflict (club_id) do update set comp = excluded.comp, pos = excluded.pos, played = excluded.played, points = excluded.points,
        stage = coalesce(r->>'stage', mm.eurocups.stage), updated_at = now();
    n_e := n_e + 1;
  end loop;
  if p_payload ? 'live' then
    for r in select * from jsonb_array_elements(p_payload->'live') loop
      select club_id into v_club from mm.club_names where alias = mm.norm(r->>'team');
      if v_club is null then continue; end if;
      insert into mm.live (club_id, goals_for, goals_against, status, opp, updated_at) values (v_club, (r->>'gf')::int, (r->>'ga')::int, coalesce(r->>'status', 'live'), r->>'opp', now())
        on conflict (club_id) do update set goals_for = excluded.goals_for, goals_against = excluded.goals_against, status = excluded.status,
          opp = coalesce(excluded.opp, mm.live.opp), updated_at = now();
      n_l := n_l + 1;
    end loop;
    delete from mm.live where status = 'finished' and updated_at < now() - interval '3 hours';
  end if;
  update mm.config set recomputed_at = null where true; -- next worker run recomputes the fair prices
  insert into mm.log (action, detail) values ('ingest', jsonb_build_object('table_rows', n_t, 'eurocups', n_e, 'live', n_l));
  return jsonb_build_object('table_rows', n_t, 'eurocups', n_e, 'live', n_l);
end $$;


/* ---------- admin screen gets the new numbers ---------- */
create or replace function public.mm_admin() returns jsonb language plpgsql stable security definer set search_path = public, mm as $$
begin
  if not public.mm_is_owner() then raise exception 'owner only'; end if;
  return jsonb_build_object(
    'config', (select to_jsonb(c) - 'ingest_token_hash' from mm.config c),
    'clubs', (select jsonb_agg(jsonb_build_object('id', s.club_id, 'name', cl.name, 'league', cl.league, 'rank', s.rank, 'spread', s.spread,
        'strength', s.strength, 'strength0', s.strength0, 'chance', s.chance, 'e', s.e_mult, 'e0', s.e0, 'live', s.live, 'chance_adj', s.chance_adj, 'p_work', round(s.p_work), 'res_adj', s.res_adj, 'band', s.band, 'band_side', s.band_side, 'res_text', s.res_text, 'res_at', s.res_at, 'k_uefa', s.k_uefa, 'k_league', s.k_league, 'k_pos', s.k_pos, 'k_ec', s.k_ec, 'k_ch', s.k_ch, 'depth', s.depth, 'p_season', round(s.p_season), 'pos', s.pos, 'teams', s.teams, 'played', s.played, 'games', s.games, 'uefa', (select jsonb_build_object('pos', u.position, 'points', u.points) from mm.uefa_ranking u where u.club_id = s.club_id),
        'base', round(s.base_price), 'p_base', round(s.p_base), 'p_ref', round(s.p_ref), 'p_fair', round(s.p_fair), 'p_mid', round(s.p_mid, 1), 'center', round(s.center),
        'q', s.q, 'q_now', s.q_now, 'q_target', s.q_target, 's_total', s.s_total, 'quoted_at', s.quoted_at,
        'bid', q.bid, 'ask', q.ask, 'last', q.last,
        'ec_bonus', (select round(mm.ec_points(e.comp, e.pos) * l.weight, 3) from mm.eurocups e join mm.leagues l on l.code = cl.league where e.club_id = s.club_id),
        'table', (select jsonb_build_object('pos', t.pos, 'points', t.points, 'played', t.played, 'at', t.updated_at) from mm.league_table t join mm.club_names a on a.alias = mm.norm(t.team) and a.club_id = s.club_id where t.league = cl.league limit 1),
        'ec', (select jsonb_build_object('comp', e.comp, 'pos', e.pos, 'stage', e.stage) from mm.eurocups e where e.club_id = s.club_id)
      ) order by s.rank) from mm.state s join public.clubs cl on cl.id = s.club_id left join public.quotes q on q.instrument_id = s.club_id),
    'wallet', (select jsonb_build_object('available', available, 'locked', locked) from public.wallets where account_id = mm.account()),
    'log', (select jsonb_agg(x) from (select l.id, l.at, l.club_id, cl.name, l.action, l.detail, round(l.ms, 1) as ms from mm.log l left join public.clubs cl on cl.id = l.club_id order by l.id desc limit 80) x),
    'reaction', (select jsonb_build_object('avg_ms', round(avg(ms), 1), 'max_ms', round(max(ms), 1), 'n', count(*)) from mm.log where action = 'requote' and at > now() - interval '1 hour'),
    'live_now', (select jsonb_agg(jsonb_build_object('club_id', l.club_id, 'gf', l.goals_for, 'ga', l.goals_against, 'opp', l.opp, 'status', l.status)) from mm.live l),
    'feeds', (select jsonb_build_object('tables', (select max(updated_at) from mm.league_table), 'eurocups', (select max(updated_at) from mm.eurocups), 'live', (select max(updated_at) from mm.live), 'uefa', (select uefa_at from mm.config)))
  );
end $$;


-- start: every club's working price is today's market price
update mm.state set p_work = null, work_at = null;
select mm.recompute();

update mm.state set live = 0, live_applied = 0;
select mm.recompute();
