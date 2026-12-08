-- Reference price by formula (owner's decision 2026-12-08), no longer «start price × changes»:
--   reference = 10 000 coins × UEFA × league × place × eurocups × chance
--   UEFA      = 0.85 + 0.30 × club's UEFA 5-year points / points of the leader (read every Friday)
--   league    = 0.70 + 0.30 × league weight (EPL 1.00 … Portugal 0.766)
--   place     = 1 ± 30 % (1st +30 %, last −30 %) × depth, depth = (matches played / half the season)², full from mid-season
--   eurocups  = playing now: UCL +15 %, UEL +8 %, UECL +4 %; the place in the league phase moves this bonus by up to ±50 % (over 8 matches)
--   chance    = chance of a eurocup place next season, trusted more as the season goes: 0 % → ×0.80, 50 % → ×1, 100 % → ×1.20
--   season start price (before round 1) = 10 000 × UEFA × league × eurocup participation
alter table mm.config
  add column if not exists base_coins numeric not null default 10000,
  add column if not exists pos_amp numeric not null default 0.30,
  add column if not exists ec_ucl numeric not null default 0.15,
  add column if not exists ec_uel numeric not null default 0.08,
  add column if not exists ec_uecl numeric not null default 0.04,
  add column if not exists chance_lo numeric not null default 0.80,
  add column if not exists chance_hi numeric not null default 1.20;
alter table mm.state
  add column if not exists k_uefa numeric, add column if not exists k_league numeric, add column if not exists k_pos numeric,
  add column if not exists k_ec numeric, add column if not exists k_ch numeric, add column if not exists depth numeric,
  add column if not exists p_season numeric, add column if not exists pos int, add column if not exists teams int;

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

  update mm.state s set live = case when l.status = 'live' then greatest(-cfg.live_cap, least(cfg.live_cap, (l.goals_for - l.goals_against) * cfg.live_goal)) else 0 end
  from (select st.club_id, lv.status, lv.goals_for, lv.goals_against from mm.state st left join mm.live lv on lv.club_id = st.club_id) l where l.club_id = s.club_id;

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
             * (1 + 0.5 * least(1, coalesce(e.played, 0) / 8.0) * (37 - 2 * least(36, greatest(1, coalesce(e.pos, 18))))::numeric / 35),
    p_season = cfg.base_coins * s.k_uefa * s.k_league
             * (1 + coalesce(case e.comp when 'ucl' then cfg.ec_ucl when 'uel' then cfg.ec_uel when 'uecl' then cfg.ec_uecl end, 0))
  from mm.state s2 left join mm.eurocups e on e.club_id = s2.club_id where s2.club_id = s.club_id;

  update mm.state set e_mult = k_ch, p_base = cfg.base_coins * k_uefa * k_league * k_pos * k_ec * k_ch;
  update mm.state set p_ref = p_base, p_fair = p_base * (1 + live);

  update mm.state s set rank = r.rk, spread = case when r.rk <= cfg.top_n then cfg.spread_top
      else cfg.spread_second + (cfg.spread_last - cfg.spread_second) * (r.rk - cfg.top_n - 1) / greatest(1, r.total - cfg.top_n - 1) end
  from (select club_id, rank() over (order by p_ref desc nulls last) as rk, count(*) over () as total from mm.state) r where r.club_id = s.club_id;
  select coalesce(cfg.s_ref, avg(s_total)) into v_sref from mm.state;
  update mm.config set recomputed_at = now(), s_ref = coalesce(s_ref, v_sref);
end $$;

select mm.recompute();

/* ---------- admin screen gets the new numbers ---------- */
create or replace function public.mm_admin() returns jsonb language plpgsql stable security definer set search_path = public, mm as $$
begin
  if not public.mm_is_owner() then raise exception 'owner only'; end if;
  return jsonb_build_object(
    'config', (select to_jsonb(c) - 'ingest_token_hash' from mm.config c),
    'clubs', (select jsonb_agg(jsonb_build_object('id', s.club_id, 'name', cl.name, 'league', cl.league, 'rank', s.rank, 'spread', s.spread,
        'strength', s.strength, 'strength0', s.strength0, 'chance', s.chance, 'e', s.e_mult, 'e0', s.e0, 'live', s.live, 'chance_adj', s.chance_adj, 'k_uefa', s.k_uefa, 'k_league', s.k_league, 'k_pos', s.k_pos, 'k_ec', s.k_ec, 'k_ch', s.k_ch, 'depth', s.depth, 'p_season', round(s.p_season), 'pos', s.pos, 'teams', s.teams, 'played', s.played, 'games', s.games, 'uefa', (select jsonb_build_object('pos', u.position, 'points', u.points) from mm.uefa_ranking u where u.club_id = s.club_id),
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
    'feeds', (select jsonb_build_object('tables', (select max(updated_at) from mm.league_table), 'eurocups', (select max(updated_at) from mm.eurocups), 'live', (select max(updated_at) from mm.live), 'uefa', (select uefa_at from mm.config)))
  );
end $$;

