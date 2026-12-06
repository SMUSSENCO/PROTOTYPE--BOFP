-- Market maker, kept apart in its own schema «mm». It trades only as the account «mm» through the public
-- place_order / cancel_orders, like any player. Switch: mm.config.enabled (off → all its orders are cancelled).
-- Dropping the schema leaves the market and the players' data untouched (only the fee rule below stays).
--
-- Price model (see mm/README.md):
--   strength  I = W·(1 + 0.5·(N − P)/(N − 1)) + eurocup points·W
--   base      P_base = P_avg · I / I_avg
--   fair      P_fair = P_base · (1 + live) · E,   E = min(1, chance / chance_full)
--   skew      q = (Q − Q_target) / Q_target,  P_mid = P_fair · (1 − γ·q·S_ref/S), within anchor ± corridor (anchor moves daily)
--   ladder    10 levels each side around P_mid, spread by price rank (top 3: 0.10 % … last: 2.5 %)
-- Without a league table for a club its fair price is the market's own mid price (nothing jumps).

create schema if not exists mm;
revoke all on schema mm from public, anon, authenticated;

/* ---------- settings ---------- */
create table mm.config (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,
  gamma numeric not null default 0.02,          -- price shift at full inventory skew (2 %)
  s_ref numeric,                                -- reference share count (null → average of all clubs)
  corridor numeric not null default 0.10,       -- P_mid stays within anchor ± 10 %; the anchor moves once a day
  deadband numeric not null default 0.0002,     -- re-quote only when P_mid moved ≥ 0.02 % and ≥ 1 coin
  target_share numeric not null default 0.30,   -- neutral inventory: 30 % of the club's shares
  book_share numeric not null default 0.70,     -- 70 % of the inventory in the ladder, 30 % kept in reserve
  depth_share numeric not null default 0.30,    -- within ± depth_band the mm keeps ≥ 30 % of the side's volume
  depth_band numeric not null default 0.05,
  live_goal numeric not null default 0.02,      -- ± 2 % per goal difference during a match
  live_cap numeric not null default 0.08,       -- at most ± 8 %
  spread_top numeric not null default 0.001,    -- top_n clubs by price
  spread_second numeric not null default 0.0025,
  spread_last numeric not null default 0.025,
  top_n int not null default 3,
  chance_k numeric not null default 1.5,        -- chance = Φ((points − rival) / (k·√games left))
  chance_full numeric not null default 0.5,     -- chance ≥ 50 % → full price
  ec_scaled boolean not null default true,      -- eurocup points × league weight
  p_avg numeric,                                -- average price level kept by the model (set at install)
  ingest_token_hash text,                       -- sha256 of the FlashScore tool's token
  recomputed_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into mm.config (id) values (1);

create table mm.leagues (
  code text primary key references public.leagues(code),
  weight numeric not null,
  teams int not null,
  games int not null,      -- matches per club in the season
  ec_places int not null   -- league places that lead to a eurocup
);
insert into mm.leagues values
  ('epl', 1.00, 20, 38, 7), ('bundesliga', 0.58, 18, 34, 7), ('laliga', 0.51, 20, 38, 7),
  ('seriea', 0.37, 20, 38, 7), ('ligue1', 0.30, 18, 34, 6), ('por', 0.22, 18, 34, 5);

-- eurocup league phase (36 teams): points fall linearly from hi to lo inside each zone
create table mm.ec_zones (comp text not null, place_from int not null, place_to int not null, hi numeric not null, lo numeric not null, primary key (comp, place_from));
insert into mm.ec_zones values
  ('ucl', 1, 4, 1.80, 1.68), ('ucl', 5, 8, 1.62, 1.50), ('ucl', 9, 16, 1.14, 1.02), ('ucl', 17, 24, 0.96, 0.84), ('ucl', 25, 36, 0.54, 0.42),
  ('uel', 1, 4, 0.45, 0.40), ('uel', 5, 8, 0.38, 0.34), ('uel', 9, 16, 0.26, 0.22), ('uel', 17, 24, 0.20, 0.16), ('uel', 25, 36, 0.12, 0.08),
  ('uecl', 1, 4, 0.25, 0.22), ('uecl', 5, 8, 0.21, 0.18), ('uecl', 9, 16, 0.14, 0.12), ('uecl', 17, 24, 0.11, 0.09), ('uecl', 25, 36, 0.06, 0.04);

-- ladder: distance from P_mid (level 1 = half the spread) and the share of the side's volume
create table mm.ladder (level int primary key, offset_pct numeric not null, weight numeric not null);
insert into mm.ladder values
  (1, 0.0005, 0.05), (2, 0.0015, 0.075), (3, 0.0035, 0.075), (4, 0.005, 0.075), (5, 0.0083, 0.075),
  (6, 0.0117, 0.075), (7, 0.015, 0.075), (8, 0.02, 0.1667), (9, 0.035, 0.1667), (10, 0.05, 0.1666);

-- names of our clubs as they appear in tables (FlashScore and others)
create table mm.club_names (club_id int not null references public.clubs(id), alias text not null, primary key (alias));
insert into mm.club_names (club_id, alias)
select c.id, lower(a) from public.clubs c, unnest(case c.name
  when 'Arsenal' then array['Arsenal']
  when 'Aston Villa' then array['Aston Villa']
  when 'Atalanta' then array['Atalanta']
  when 'Atletico Madrid' then array['Atletico Madrid', 'Atl. Madrid', 'Atlético Madrid', 'Atletico']
  when 'Barcelona' then array['Barcelona', 'FC Barcelona']
  when 'Bayer Leverkusen' then array['Bayer Leverkusen', 'Leverkusen']
  when 'Bayern Munich' then array['Bayern Munich', 'Bayern', 'Bayern München', 'FC Bayern']
  when 'Borussia Dortmund' then array['Borussia Dortmund', 'Dortmund', 'B. Dortmund']
  when 'Chelsea' then array['Chelsea']
  when 'Crystal Palace' then array['Crystal Palace']
  when 'FC Porto' then array['FC Porto', 'Porto']
  when 'Fiorentina' then array['Fiorentina']
  when 'Inter Milan' then array['Inter Milan', 'Inter']
  when 'Juventus' then array['Juventus']
  when 'Lazio' then array['Lazio']
  when 'Liverpool' then array['Liverpool']
  when 'Manchester City' then array['Manchester City', 'Man City']
  when 'Manchester United' then array['Manchester United', 'Manchester Utd', 'Man Utd', 'Man United']
  when 'Milan' then array['Milan', 'AC Milan']
  when 'Napoli' then array['Napoli']
  when 'Newcastle United' then array['Newcastle United', 'Newcastle']
  when 'Paris Saint-Germain' then array['Paris Saint-Germain', 'PSG', 'Paris SG']
  when 'Real Madrid' then array['Real Madrid']
  when 'Roma' then array['Roma', 'AS Roma']
  when 'S.L. Benfica' then array['S.L. Benfica', 'Benfica', 'SL Benfica']
  when 'Sporting CP' then array['Sporting CP', 'Sporting', 'Sporting Lisbon']
  when 'Tottenham Hotspur' then array['Tottenham Hotspur', 'Tottenham']
  when 'Villarreal' then array['Villarreal']
  else array[c.name] end) a;

/* ---------- inputs from the FlashScore tool ---------- */
create table mm.league_table (league text not null references mm.leagues(code), pos int not null, team text not null, played int not null, points int not null,
  updated_at timestamptz not null default now(), primary key (league, pos));
create table mm.eurocups (club_id int primary key references public.clubs(id), comp text check (comp in ('ucl', 'uel', 'uecl')), pos int, played int, points int,
  updated_at timestamptz not null default now());
create table mm.live (club_id int primary key references public.clubs(id), goals_for int not null default 0, goals_against int not null default 0,
  status text not null default 'live' check (status in ('live', 'finished')), updated_at timestamptz not null default now());

/* ---------- state, queue, journal ---------- */
create table mm.state (
  club_id int primary key references public.clubs(id),
  s_total int, strength numeric, chance numeric, e_mult numeric, live numeric,
  p_base numeric, p_fair numeric, anchor numeric, anchor_day date, p_mid numeric,
  q numeric, q_now int, q_target int, spread numeric, rank int,
  quoted_at timestamptz, updated_at timestamptz not null default now()
);
create table mm.queue (club_id int primary key, queued_at timestamptz not null default now(), reason text);
create table mm.log (id bigserial primary key, at timestamptz not null default now(), club_id int, action text not null, detail jsonb, ms numeric);
create index on mm.log (at desc);

/* ---------- helpers ---------- */
create or replace function mm.account() returns uuid language sql stable as $$ select id from public.accounts where login = 'mm' $$;
-- logistic approximation of the normal distribution
create or replace function mm.phi(x numeric) returns numeric language sql immutable as $$ select 1 / (1 + exp(-1.702 * x)) $$;
create or replace function mm.ec_points(p_comp text, p_pos int) returns numeric language sql stable as $$
  select hi - (hi - lo) * (p_pos - place_from) / greatest(1, place_to - place_from)
  from mm.ec_zones where comp = p_comp and p_pos between place_from and place_to
$$;
create or replace function mm.norm(t text) returns text language sql immutable as $$ select lower(regexp_replace(trim(t), '\s+', ' ', 'g')) $$;

-- current market mid of a stock: (best bid + best ask) / 2, else the last trade
create or replace function mm.market_mid(p_club int) returns numeric language sql stable as $$
  select coalesce((q.bid + q.ask) / 2.0, q.last, q.bid, q.ask) from public.quotes q where q.instrument_id = p_club
$$;

/* ---------- fair prices for all clubs ---------- */
create or replace function mm.recompute() returns void language plpgsql as $$
declare c record; cfg mm.config; v_iavg numeric; v_sref numeric; n int;
begin
  select * into cfg from mm.config;
  insert into mm.state (club_id) select id from public.clubs on conflict do nothing;

  -- strength and chance per club from the league table (null when the club is not found there)
  update mm.state s set strength = x.strength, chance = x.chance, s_total = x.s_total, updated_at = now()
  from (
    select cl.id,
      (select coalesce(sum(qty), 0) from public.holdings h where h.instrument_id = cl.id)::int as s_total,
      case when t.pos is null then null else
        l.weight * (1 + 0.5 * (l.teams - t.pos)::numeric / (l.teams - 1))
        + coalesce(mm.ec_points(e.comp, e.pos), 0) * case when cfg.ec_scaled then l.weight else 1 end end as strength,
      case when t.pos is null then null
        else (select case
          when gl = 0 then case when t.pos <= l.ec_places then 1 else 0 end
          when t.pos > l.ec_places and t.points + 3 * gl < rival then 0      -- cannot reach the eurocup places any more
          else mm.phi((t.points - rival)::numeric / (cfg.chance_k * sqrt(gl::numeric))) end
          from (select greatest(0, l.games - t.played) as gl,
            (select points from mm.league_table r where r.league = l.code and r.pos = case when t.pos <= l.ec_places then l.ec_places + 1 else l.ec_places end) as rival) z)
      end as chance
    from public.clubs cl
    join mm.leagues l on l.code = cl.league
    left join lateral (select lt.* from mm.league_table lt join mm.club_names a on a.alias = mm.norm(lt.team) and a.club_id = cl.id where lt.league = cl.league limit 1) t on true
    left join mm.eurocups e on e.club_id = cl.id
  ) x where s.club_id = x.id;

  select avg(strength), count(*) into v_iavg, n from mm.state where strength is not null;
  select coalesce(cfg.s_ref, avg(s_total)) into v_sref from mm.state;

  for c in select s.*, l.status as live_status, l.goals_for, l.goals_against from mm.state s left join mm.live l on l.club_id = s.club_id loop
    update mm.state set
      e_mult = case when c.chance is null then 1 else least(1, c.chance / cfg.chance_full) end,
      live = case when c.live_status = 'live' then greatest(-cfg.live_cap, least(cfg.live_cap, (c.goals_for - c.goals_against) * cfg.live_goal)) else 0 end,
      p_base = case when c.strength is null or v_iavg is null then null else cfg.p_avg * c.strength / v_iavg end
    where club_id = c.club_id;
  end loop;
  -- no table yet for a club → its fair price is the market's own mid
  update mm.state set p_fair = coalesce(p_base, mm.market_mid(club_id)) * (1 + live) * e_mult;
  -- spread by price rank: top_n → spread_top, then linear from spread_second to spread_last
  update mm.state s set rank = r.rk, spread = case when r.rk <= cfg.top_n then cfg.spread_top
      else cfg.spread_second + (cfg.spread_last - cfg.spread_second) * (r.rk - cfg.top_n - 1) / greatest(1, r.total - cfg.top_n - 1) end
  from (select club_id, rank() over (order by p_fair desc nulls last) as rk, count(*) over () as total from mm.state) r where r.club_id = s.club_id;
  update mm.config set recomputed_at = now(), s_ref = coalesce(s_ref, v_sref);
end $$;

/* ---------- one stock: cancel the mm's orders and place a new ladder ---------- */
create or replace function mm.requote(p_club int, p_reason text default 'tick', p_force boolean default false) returns void language plpgsql as $$
declare
  t0 timestamptz := clock_timestamp(); cfg mm.config; s mm.state; v_mm uuid := mm.account();
  v_q int; v_target int; v_qn numeric; v_mid numeric; v_lo numeric; v_hi numeric; v_half numeric;
  v_old int[]; v_free int; v_ask_total int; v_bid_value numeric; v_avail numeric; v_clubs int;
  v_pv numeric; v_drop_s int := 0; v_drop_b int := 0; lv record; v_price int; v_qty int; v_placed int := 0; v_drop int;
  v_ask_vol jsonb := '[]'; v_bid_vol jsonb := '[]'; v_side text; v_mmv numeric; v_wall numeric;
begin
  select * into cfg from mm.config;
  if not cfg.enabled then return; end if;
  select * into s from mm.state where club_id = p_club;
  if s.p_fair is null then return; end if;

  -- daily anchor: the corridor follows the price at most corridor % per day
  if s.anchor_day is distinct from current_date or s.anchor is null then
    update mm.state set anchor = coalesce(s.p_mid, mm.market_mid(p_club), s.p_fair), anchor_day = current_date where club_id = p_club;
    select * into s from mm.state where club_id = p_club;
  end if;

  select coalesce(qty, 0) into v_q from public.holdings where account_id = v_mm and instrument_id = p_club;
  v_q := coalesce(v_q, 0);
  v_target := greatest(1, round(cfg.target_share * s.s_total));
  v_qn := greatest(-1, least(1, (v_q - v_target)::numeric / v_target));
  v_mid := s.p_fair * (1 - cfg.gamma * v_qn * cfg.s_ref / greatest(1, s.s_total));
  v_lo := s.anchor * (1 - cfg.corridor); v_hi := s.anchor * (1 + cfg.corridor);
  v_mid := greatest(v_lo, least(v_hi, v_mid));

  -- deadband: small move and the inner level still standing → leave the ladder as it is
  if not p_force and s.p_mid is not null and abs(v_mid - s.p_mid) < greatest(1, s.p_mid * cfg.deadband)
     and (select count(*) from public.orders where account_id = v_mm and instrument_id = p_club and status = 'open') > 0
     and not exists (select 1 from public.orders where account_id = v_mm and instrument_id = p_club and status = 'partial') then
    update mm.state set q = v_qn, q_now = v_q, q_target = v_target where club_id = p_club;
    return;
  end if;

  select array_agg(id) into v_old from public.orders where account_id = v_mm and instrument_id = p_club and status in ('open', 'partial');
  if v_old is not null then perform public.cancel_orders(v_old, v_mm); end if;

  select qty - reserved into v_free from public.holdings where account_id = v_mm and instrument_id = p_club;
  v_free := coalesce(v_free, 0);
  v_half := s.spread / 2;
  -- sells: 70 % of the inventory; none when the club cannot reach the eurocups … buys: the same value in coins
  v_ask_total := floor(cfg.book_share * v_free);
  -- coins for buys: an equal part of everything the mm has (its other buy orders included)
  select (available + locked) / 100.0 into v_avail from public.wallets where account_id = v_mm;
  select count(*) into v_clubs from mm.state where p_fair is not null;
  v_bid_value := case when s.chance = 0 then 0 else least(v_ask_total * v_mid, coalesce(v_avail, 0) / greatest(1, v_clubs)) end;

  -- depth rule: players' volume near the price lets the mm take its outer walls off (outermost first)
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
    -- sells above P_mid (rounded up), buys below (rounded down); the inner level sits at half the spread
    if v_drop_s = 0 or lv.level < v_drop_s then
      v_price := ceil(v_mid * (1 + v_half + lv.offset_pct - 0.0005));
      v_qty := floor(v_ask_total * lv.weight);
      if v_qty > 0 then perform public.place_order(p_club, 'sell', 'limit', v_qty, greatest(1, v_price), v_mm); v_placed := v_placed + 1;
        v_ask_vol := v_ask_vol || jsonb_build_array(jsonb_build_array(v_price, v_qty)); end if;
    end if;
    if (v_drop_b = 0 or lv.level < v_drop_b) and v_bid_value > 0 then
      v_price := floor(v_mid * (1 - v_half - lv.offset_pct + 0.0005));
      v_qty := floor(v_bid_value * lv.weight / greatest(1, v_price));
      if v_qty > 0 and v_price > 0 then
        begin
          perform public.place_order(p_club, 'buy', 'limit', v_qty, v_price, v_mm); v_placed := v_placed + 1;
          v_bid_vol := v_bid_vol || jsonb_build_array(jsonb_build_array(v_price, v_qty));
        exception when others then null;   -- out of coins: skip this level
        end;
      end if;
    end if;
  end loop;

  update mm.state set p_mid = v_mid, q = v_qn, q_now = v_q, q_target = v_target, quoted_at = now() where club_id = p_club;
  insert into mm.log (club_id, action, detail, ms) values (p_club, 'requote', jsonb_build_object(
    'reason', p_reason, 'p_fair', round(s.p_fair, 2), 'p_mid', round(v_mid, 2), 'q', round(v_qn, 3), 'inventory', v_q, 'target', v_target,
    'cancelled', coalesce(array_length(v_old, 1), 0), 'placed', v_placed, 'asks', v_ask_vol, 'bids', v_bid_vol,
    'walls_off_sell', v_drop_s, 'walls_off_buy', v_drop_b), extract(epoch from clock_timestamp() - t0) * 1000);
end $$;

/* ---------- worker: queued stocks first, fair prices every minute ---------- */
create or replace function mm.process(p_reason text default 'tick') returns int language plpgsql as $$
declare v_club int; n int := 0; rounds int := 0; cfg mm.config; v_ids bigint[];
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
    rounds := rounds + 1;
    exit when rounds > 200;
    delete from mm.queue where club_id = (select club_id from mm.queue order by queued_at limit 1) returning club_id into v_club;
    exit when v_club is null;
    begin
      perform mm.requote(v_club, p_reason);
    exception when others then
      insert into mm.log (club_id, action, detail) values (v_club, 'error', jsonb_build_object('error', sqlerrm));
    end;
    n := n + 1; v_club := null;
  end loop;
  return n;
end $$;

-- every trade puts its stock in the queue and wakes the worker at once (never breaks the trade itself)
create or replace function mm._on_trade() returns trigger language plpgsql security definer set search_path = public, mm as $$
begin
  begin
    if (select enabled from mm.config) then
      insert into mm.queue (club_id, reason) values (new.instrument_id, 'trade') on conflict (club_id) do update set queued_at = least(mm.queue.queued_at, excluded.queued_at);
      if to_regproc('net.http_post') is not null then
        perform net.http_post(url := 'https://amlgbsztwdfilmcrqsoz.supabase.co/functions/v1/mm-kick', body := '{}'::jsonb, timeout_milliseconds := 2000);
      end if;
    end if;
  exception when others then null;
  end;
  return null;
end $$;
create trigger mm_on_trade after insert on public.trades for each row when (not new.is_seed) execute function mm._on_trade();

/* ---------- fees: the market maker pays none and receives all players' fees ---------- */
create or replace function public._execute(p_taker public.orders, p_maker public.orders, p_qty int)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_buy public.orders := case when p_taker.side = 'buy' then p_taker else p_maker end;
  v_sell public.orders := case when p_taker.side = 'sell' then p_taker else p_maker end;
  v_price int := p_maker.price;
  v_gross bigint := v_price::bigint * p_qty * 100;
  v_mm uuid := (select id from public.accounts where login = 'mm');
  v_fee_b bigint := case when v_buy.account_id = v_mm then 0 else public.fee_of(v_price, p_qty) end;
  v_fee_s bigint := case when v_sell.account_id = v_mm then 0 else public.fee_of(v_price, p_qty) end;
  v_trade bigint;
  v_take bigint;
  v_h public.holdings;
begin
  insert into public.trades (instrument_id, price, qty, buy_order_id, sell_order_id, buyer_id, seller_id, taker_side, fee_buyer, fee_seller)
  values (p_taker.instrument_id, v_price, p_qty, v_buy.id, v_sell.id, v_buy.account_id, v_sell.account_id, p_taker.side, v_fee_b, v_fee_s)
  returning id into v_trade;

  if v_buy.type = 'limit' then
    select locked into v_take from public.orders where id = v_buy.id;
    v_take := least(v_take, v_gross + v_fee_b);
    update public.orders set locked = locked - v_take where id = v_buy.id;
    perform public._wallet(v_buy.account_id, -(v_gross + v_fee_b - v_take), -v_take, 'trade_buy', v_buy.id, v_trade);
  else
    perform public._wallet(v_buy.account_id, -(v_gross + v_fee_b), 0, 'trade_buy', v_buy.id, v_trade);
  end if;

  insert into public.holdings (account_id, instrument_id) values (v_buy.account_id, v_buy.instrument_id) on conflict do nothing;
  select * into v_h from public.holdings where account_id = v_buy.account_id and instrument_id = v_buy.instrument_id for update;
  update public.holdings set qty = qty + p_qty,
    avg_cost = ((v_h.avg_cost * v_h.qty) + v_gross + v_fee_b) / (v_h.qty + p_qty)
  where account_id = v_buy.account_id and instrument_id = v_buy.instrument_id;

  update public.holdings set qty = qty - p_qty, reserved = reserved - case when v_sell.type = 'limit' then p_qty else 0 end
  where account_id = v_sell.account_id and instrument_id = v_sell.instrument_id;
  perform public._wallet(v_sell.account_id, v_gross - v_fee_s, 0, 'trade_sell', v_sell.id, v_trade);

  -- the players' fees go to the market maker (before 2026-12-06: to «КУБЫШКА»)
  perform public._wallet(coalesce(v_mm, public.treasury_id()), v_fee_b + v_fee_s, 0, 'fee_income', null, v_trade, 'Комиссия 0,5% с игроков');

  update public.orders set filled = filled + p_qty, status = case when filled + p_qty = qty then 'filled' else 'partial' end, updated_at = now()
  where id in (v_buy.id, v_sell.id);
  insert into public.order_events (order_id, kind, qty, price, trade_id) values (v_buy.id, 'fill', p_qty, v_price, v_trade), (v_sell.id, 'fill', p_qty, v_price, v_trade);
  return v_trade;
end $$;
revoke all on function public._execute(public.orders, public.orders, int) from public, anon, authenticated;

/* ---------- API: owner's admin screen, the worker kick, the FlashScore tool ---------- */
create or replace function public.mm_is_owner() returns boolean language sql stable security definer set search_path = public as $$
  select public._is_admin() or exists (select 1 from public.accounts where auth_user_id = auth.uid() and kind = 'owner')
$$;

create or replace function public.mm_admin() returns jsonb language plpgsql stable security definer set search_path = public, mm as $$
begin
  if not public.mm_is_owner() then raise exception 'owner only'; end if;
  return jsonb_build_object(
    'config', (select to_jsonb(c) - 'ingest_token_hash' from mm.config c),
    'clubs', (select jsonb_agg(jsonb_build_object('id', s.club_id, 'name', cl.name, 'league', cl.league, 'rank', s.rank, 'spread', s.spread,
        'strength', s.strength, 'chance', s.chance, 'e', s.e_mult, 'live', s.live, 'p_base', round(s.p_base), 'p_fair', round(s.p_fair), 'p_mid', round(s.p_mid, 1),
        'anchor', round(s.anchor), 'q', s.q, 'q_now', s.q_now, 'q_target', s.q_target, 's_total', s.s_total, 'quoted_at', s.quoted_at,
        'bid', q.bid, 'ask', q.ask, 'last', q.last,
        'mm_orders', (select count(*) from public.orders o where o.account_id = mm.account() and o.instrument_id = s.club_id and o.status in ('open', 'partial')),
        'table', (select jsonb_build_object('pos', t.pos, 'points', t.points, 'played', t.played, 'at', t.updated_at) from mm.league_table t join mm.club_names a on a.alias = mm.norm(t.team) and a.club_id = s.club_id where t.league = cl.league limit 1),
        'ec', (select jsonb_build_object('comp', e.comp, 'pos', e.pos) from mm.eurocups e where e.club_id = s.club_id)
      ) order by s.rank) from mm.state s join public.clubs cl on cl.id = s.club_id left join public.quotes q on q.instrument_id = s.club_id),
    'wallet', (select jsonb_build_object('available', available, 'locked', locked) from public.wallets where account_id = mm.account()),
    'log', (select jsonb_agg(x) from (select l.id, l.at, l.club_id, cl.name, l.action, l.detail, round(l.ms, 1) as ms from mm.log l left join public.clubs cl on cl.id = l.club_id order by l.id desc limit 80) x),
    'reaction', (select jsonb_build_object('avg_ms', round(avg(ms), 1), 'max_ms', round(max(ms), 1), 'n', count(*)) from mm.log where action = 'requote' and at > now() - interval '1 hour'),
    'feeds', (select jsonb_build_object('tables', (select max(updated_at) from mm.league_table), 'eurocups', (select max(updated_at) from mm.eurocups), 'live', (select max(updated_at) from mm.live)))
  );
end $$;

-- the switch only sets the flag; the worker (database owner) cancels or places the mm's orders within a second
create or replace function public.mm_admin_set(p_enabled boolean) returns jsonb language plpgsql security definer set search_path = public, mm as $$
begin
  if not public.mm_is_owner() then raise exception 'owner only'; end if;
  update mm.config set enabled = p_enabled, recomputed_at = null, updated_at = now();
  if p_enabled then
    update mm.state set anchor = null;
    insert into mm.queue (club_id, reason) select club_id, 'enabled' from mm.state on conflict do nothing;
  else
    delete from mm.queue;
  end if;
  insert into mm.log (action, detail) values (case when p_enabled then 'enabled' else 'disabled' end,
    jsonb_build_object('by', coalesce((select login from public.accounts where auth_user_id = auth.uid()), session_user)));
  return jsonb_build_object('enabled', p_enabled);
end $$;

-- the Edge Function «mm-kick» calls this with the service key right after a trade
create or replace function public.mm_kick() returns int language sql security definer set search_path = public, mm as $$ select mm.process('trade') $$;

-- the FlashScore tool sends league tables, eurocup tables and live scores with its token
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
    insert into mm.eurocups (club_id, comp, pos, played, points, updated_at) values (v_club, r->>'comp', (r->>'pos')::int, (r->>'played')::int, (r->>'points')::int, now())
      on conflict (club_id) do update set comp = excluded.comp, pos = excluded.pos, played = excluded.played, points = excluded.points, updated_at = now();
    n_e := n_e + 1;
  end loop;
  if p_payload ? 'live' then
    for r in select * from jsonb_array_elements(p_payload->'live') loop
      select club_id into v_club from mm.club_names where alias = mm.norm(r->>'team');
      if v_club is null then continue; end if;
      insert into mm.live (club_id, goals_for, goals_against, status, updated_at) values (v_club, (r->>'gf')::int, (r->>'ga')::int, coalesce(r->>'status', 'live'), now())
        on conflict (club_id) do update set goals_for = excluded.goals_for, goals_against = excluded.goals_against, status = excluded.status, updated_at = now();
      n_l := n_l + 1;
    end loop;
    delete from mm.live where status = 'finished' and updated_at < now() - interval '3 hours';
  end if;
  update mm.config set recomputed_at = null;   -- next worker run recomputes the fair prices
  insert into mm.log (action, detail) values ('ingest', jsonb_build_object('table_rows', n_t, 'eurocups', n_e, 'live', n_l));
  return jsonb_build_object('table_rows', n_t, 'eurocups', n_e, 'live', n_l);
end $$;

revoke all on function public.mm_admin(), public.mm_admin_set(boolean), public.mm_kick(), public.mm_ingest(text, jsonb), public.mm_is_owner() from public, anon, authenticated;
grant execute on function public.mm_admin(), public.mm_admin_set(boolean), public.mm_is_owner() to authenticated;
grant execute on function public.mm_ingest(text, jsonb) to anon, authenticated;
grant execute on function public.mm_kick() to service_role;

-- price level kept by the model = today's average price
update mm.config set p_avg = (select avg(last) from public.quotes);
