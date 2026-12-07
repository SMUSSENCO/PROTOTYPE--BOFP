-- Market maker v2 (owner's decisions 2026-12-07):
--  * reference price (опорная) = club's base price on the start day × change of strength × change of eurocup chance × interest;
--    on the start day it equals the market price, so nothing jumps;
--  * eurocup chance never cuts the price below 30 % while the club can still qualify; with no chance left the price goes
--    to zero by the end of the season;
--  * interest (fans): demand, holders and watchlists of the last 7 days vs. all clubs, at most ±15 %, at most ±2 % a day;
--  * corridor ±30 % around the reference price: inside, players trade freely and the bot follows every trade;
--    towards the edges the bot puts more and more shares (sells above, buys below), the biggest at ±30 %. No server block;
--  * with no trades the bot's price drifts towards the reference price by at most 1 % an hour; goals move it at once.

alter table mm.config
  add column if not exists chance_floor numeric not null default 0.30,
  add column if not exists interest_cap numeric not null default 0.15,
  add column if not exists interest_step numeric not null default 0.02,
  add column if not exists glide_per_hour numeric not null default 0.01;
update mm.config set corridor = 0.30;

alter table mm.state
  add column if not exists base_price numeric, add column if not exists strength0 numeric, add column if not exists e0 numeric,
  add column if not exists calibrated_at timestamptz, add column if not exists interest numeric not null default 1,
  add column if not exists p_ref numeric, add column if not exists center numeric, add column if not exists center_at timestamptz,
  add column if not exists live_applied numeric not null default 0, add column if not exists games_left int;

-- players' server-side favourites (used for the interest factor)
create table if not exists public.watchlist (
  account_id uuid not null references public.accounts(id) on delete cascade,
  instrument_id int not null references public.instruments(id),
  created_at timestamptz not null default now(),
  primary key (account_id, instrument_id)
);
alter table public.watchlist enable row level security;
drop policy if exists own on public.watchlist;
create policy own on public.watchlist for all using (account_id = public.current_account()) with check (account_id = public.current_account());
grant select, insert, delete on public.watchlist to authenticated;

create table if not exists mm.holders_daily (club_id int not null, day date not null, holders int not null, primary key (club_id, day));

-- players no longer blocked by a price band (the bot's walls hold the corridor); order and holding limits stay
update public.market_config set value = '10', note = 'no price band for players (the market maker holds the ±30 % corridor)' where key = 'price_band';

/* ---------- reference prices ---------- */
create or replace function mm.recompute() returns void language plpgsql as $$
declare cfg mm.config; v_sref numeric;
begin
  select * into cfg from mm.config;
  insert into mm.state (club_id) select id from public.clubs on conflict do nothing;

  update mm.state s set strength = x.strength, chance = x.chance, games_left = x.gl, s_total = x.s_total, updated_at = now()
  from (
    select cl.id,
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

  -- chance multiplier: ≥ 30 % while still possible; with no chance left it fades to zero over the remaining matches
  update mm.state s set e_mult = case
      when s.chance is null then 1
      when s.chance > 0 then cfg.chance_floor + (1 - cfg.chance_floor) * least(1, s.chance / cfg.chance_full)
      else cfg.chance_floor * coalesce(s.games_left, 0)::numeric / l.games end
  from public.clubs c join mm.leagues l on l.code = c.league where c.id = s.club_id;

  update mm.state s set live = case when l.status = 'live' then greatest(-cfg.live_cap, least(cfg.live_cap, (l.goals_for - l.goals_against) * cfg.live_goal)) else 0 end
  from (select st.club_id, lv.status, lv.goals_for, lv.goals_against from mm.state st left join mm.live lv on lv.club_id = st.club_id) l where l.club_id = s.club_id;

  -- calibration: the first time a club is seen, its base price is the market price and today's strength and chance are «×1»
  update mm.state set base_price = mm.market_mid(club_id), strength0 = strength, e0 = e_mult, calibrated_at = now()
  where base_price is null;
  update mm.state set strength0 = strength, e0 = e_mult where strength0 is null and strength is not null;

  update mm.state set
    p_base = base_price * coalesce(strength / nullif(strength0, 0), 1) * coalesce(e_mult / nullif(e0, 0), 1),
    p_ref = base_price * coalesce(strength / nullif(strength0, 0), 1) * coalesce(e_mult / nullif(e0, 0), 1) * interest;
  update mm.state set p_fair = p_ref * (1 + live);

  update mm.state s set rank = r.rk, spread = case when r.rk <= cfg.top_n then cfg.spread_top
      else cfg.spread_second + (cfg.spread_last - cfg.spread_second) * (r.rk - cfg.top_n - 1) / greatest(1, r.total - cfg.top_n - 1) end
  from (select club_id, rank() over (order by p_ref desc nulls last) as rk, count(*) over () as total from mm.state) r where r.club_id = s.club_id;
  select coalesce(cfg.s_ref, avg(s_total)) into v_sref from mm.state;
  update mm.config set recomputed_at = now(), s_ref = coalesce(s_ref, v_sref);
end $$;

/* ---------- interest (fans), once a day ---------- */
create or replace function mm.update_interest() returns jsonb language plpgsql as $$
declare cfg mm.config; v_mm uuid := mm.account(); n int := 0;
begin
  select * into cfg from mm.config;
  insert into mm.holders_daily (club_id, day, holders)
  select h.instrument_id, current_date, count(*) from public.holdings h join public.accounts a on a.id = h.account_id
  where h.qty > 0 and a.kind in ('owner', 'test', 'holder') group by 1
  on conflict (club_id, day) do update set holders = excluded.holders;

  with sig as (
    select s.club_id, s.s_total,
      -- demand: players' market buys minus market sells, last 7 days, as a share of all shares (trades with the bot or between players; no self-trades)
      coalesce((select sum(case when t.taker_side = 'buy' then t.qty else -t.qty end) from public.trades t
                where t.instrument_id = s.club_id and not t.is_seed and t.created_at > now() - interval '7 days'
                  and t.buyer_id <> t.seller_id and (case when t.taker_side = 'buy' then t.buyer_id else t.seller_id end) <> v_mm), 0)::numeric / greatest(1, s.s_total) as demand,
      -- holders: change of the number of players holding the stock over 7 days
      coalesce((select (d.holders - o.holders)::numeric / greatest(1, o.holders) from mm.holders_daily d join mm.holders_daily o on o.club_id = d.club_id
                where d.club_id = s.club_id and d.day = current_date and o.day = (select min(day) from mm.holders_daily where club_id = s.club_id and day >= current_date - 7)), 0) as holders,
      (select count(*) from public.watchlist w where w.instrument_id = s.club_id)::numeric as watch
    from mm.state s
  ), z as (
    select club_id,
      (demand - avg(demand) over ()) / nullif(stddev_pop(demand) over (), 0) as zd,
      (holders - avg(holders) over ()) / nullif(stddev_pop(holders) over (), 0) as zh,
      (watch - avg(watch) over ()) / nullif(stddev_pop(watch) over (), 0) as zw
    from sig
  ), tgt as (
    select club_id, greatest(1 - cfg.interest_cap, least(1 + cfg.interest_cap,
      1 + 0.07 * tanh(coalesce(zd, 0) / 1.5) + 0.05 * tanh(coalesce(zh, 0) / 1.5) + 0.03 * tanh(coalesce(zw, 0) / 1.5))) as target
    from z
  )
  update mm.state s set interest = s.interest + greatest(-cfg.interest_step, least(cfg.interest_step, t.target - s.interest))
  from tgt t where t.club_id = s.club_id;
  get diagnostics n = row_count;
  update mm.config set recomputed_at = null;
  insert into mm.log (action, detail) values ('interest', (select jsonb_object_agg(c.name, round(s.interest, 3)) from mm.state s join public.clubs c on c.id = s.club_id));
  return jsonb_build_object('clubs', n);
end $$;

/* ---------- one stock: ladder around the market, walls towards the corridor edges ---------- */
create or replace function mm.requote(p_club int, p_reason text default 'tick', p_force boolean default false) returns void language plpgsql as $$
declare
  t0 timestamptz := clock_timestamp(); cfg mm.config; s mm.state; v_mm uuid := mm.account();
  v_q int; v_target int; v_qn numeric; v_mid numeric; v_lo numeric; v_hi numeric; v_half numeric; v_p0 numeric;
  v_old bigint[]; v_free int; v_ask_total int; v_bid_value numeric; v_avail numeric; v_clubs int;
  lv record; v_price int; v_qty int; v_placed int := 0; v_ask_vol jsonb := '[]'; v_bid_vol jsonb := '[]';
  v_ask_left int; v_bid_left int; v_ask_sum int := 0; v_bid_sum int := 0; v_l1a int; v_l1b int;
  v_center numeric; v_tr_price int; v_hours numeric; v_near_ask int; v_near_bid numeric; v_carry numeric; z record; v_zone numeric;
  v_ask_top int := 0; v_bid_bottom int := 2147483647;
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

  select array_agg(id) into v_old from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial');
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
    'cancelled', coalesce(array_length(v_old, 1), 0), 'placed', v_placed, 'asks', v_ask_vol, 'bids', v_bid_vol), extract(epoch from clock_timestamp() - t0) * 1000);
end $$;

/* ---------- admin screen gets the new numbers ---------- */
create or replace function public.mm_admin() returns jsonb language plpgsql stable security definer set search_path = public, mm as $$
begin
  if not public.mm_is_owner() then raise exception 'owner only'; end if;
  return jsonb_build_object(
    'config', (select to_jsonb(c) - 'ingest_token_hash' from mm.config c),
    'clubs', (select jsonb_agg(jsonb_build_object('id', s.club_id, 'name', cl.name, 'league', cl.league, 'rank', s.rank, 'spread', s.spread,
        'strength', s.strength, 'strength0', s.strength0, 'chance', s.chance, 'e', s.e_mult, 'e0', s.e0, 'live', s.live, 'interest', s.interest,
        'base', round(s.base_price), 'p_base', round(s.p_base), 'p_ref', round(s.p_ref), 'p_fair', round(s.p_fair), 'p_mid', round(s.p_mid, 1), 'center', round(s.center),
        'q', s.q, 'q_now', s.q_now, 'q_target', s.q_target, 's_total', s.s_total, 'quoted_at', s.quoted_at,
        'bid', q.bid, 'ask', q.ask, 'last', q.last,
        'ec_bonus', (select round(mm.ec_points(e.comp, e.pos) * l.weight, 3) from mm.eurocups e join mm.leagues l on l.code = cl.league where e.club_id = s.club_id),
        'table', (select jsonb_build_object('pos', t.pos, 'points', t.points, 'played', t.played, 'at', t.updated_at) from mm.league_table t join mm.club_names a on a.alias = mm.norm(t.team) and a.club_id = s.club_id where t.league = cl.league limit 1),
        'ec', (select jsonb_build_object('comp', e.comp, 'pos', e.pos) from mm.eurocups e where e.club_id = s.club_id)
      ) order by s.rank) from mm.state s join public.clubs cl on cl.id = s.club_id left join public.quotes q on q.instrument_id = s.club_id),
    'wallet', (select jsonb_build_object('available', available, 'locked', locked) from public.wallets where account_id = mm.account()),
    'log', (select jsonb_agg(x) from (select l.id, l.at, l.club_id, cl.name, l.action, l.detail, round(l.ms, 1) as ms from mm.log l left join public.clubs cl on cl.id = l.club_id order by l.id desc limit 80) x),
    'reaction', (select jsonb_build_object('avg_ms', round(avg(ms), 1), 'max_ms', round(max(ms), 1), 'n', count(*)) from mm.log where action = 'requote' and at > now() - interval '1 hour'),
    'feeds', (select jsonb_build_object('tables', (select max(updated_at) from mm.league_table), 'eurocups', (select max(updated_at) from mm.eurocups), 'live', (select max(updated_at) from mm.live)))
  );
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('mm-interest', '5 21 * * *', $c$select mm.update_interest()$c$);   -- 00:05 Moscow time
  end if;
end $$;
