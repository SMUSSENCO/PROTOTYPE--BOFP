-- Eurocup chance, owner's decisions 2026-12-08:
--  * the table probability is trusted more as the season goes: early on it is pulled towards 50 %,
--    at the last round it is the table itself:   chance used = 50 % + (table chance − 50 %) × (matches played / matches in season);
--  * below 50 % the multiplier goes down to 0.30 as before; above 50 % it now goes UP, to +20 % at a sure place
--    (a club that will play in Europe next season is worth more to hold);
--  * the switch does not jump prices: every club keeps today's ratio to its start value.
alter table mm.config add column if not exists ec_bonus_max numeric not null default 0.20;
alter table mm.state add column if not exists chance_adj numeric, add column if not exists played int, add column if not exists games int;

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

  -- season progress and the chance the bot uses
  update mm.state s set games = l.games, played = case when s.games_left is null then null else l.games - s.games_left end,
    chance_adj = case when s.chance is null then null else 0.5 + (s.chance - 0.5) * (l.games - coalesce(s.games_left, l.games))::numeric / l.games end
  from public.clubs c join mm.leagues l on l.code = c.league where c.id = s.club_id;
  -- multiplier: 0.30 … 1 below 50 %, 1 … 1.20 above; with no chance left at all it fades to zero by the last round
  update mm.state s set e_mult = case
      when s.chance is null then 1
      when s.chance = 0 then cfg.chance_floor * coalesce(s.games_left, 0)::numeric / l.games
      when s.chance_adj < 0.5 then cfg.chance_floor + (1 - cfg.chance_floor) * s.chance_adj / 0.5
      else 1 + cfg.ec_bonus_max * (s.chance_adj - 0.5) / 0.5 end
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

-- keep today's prices: the new multiplier gets a new start value with the same ratio as before
do $$ declare old_ratio jsonb; begin
  select jsonb_object_agg(club_id, case when e0 > 0 then e_mult / e0 else 1 end) into old_ratio from mm.state;
  perform mm.recompute();
  update mm.state s set e0 = case when coalesce((old_ratio ->> s.club_id::text)::numeric, 1) > 0
      then s.e_mult / (old_ratio ->> s.club_id::text)::numeric else s.e_mult end;
  perform mm.recompute();
end $$;

/* ---------- admin screen gets the new numbers ---------- */
create or replace function public.mm_admin() returns jsonb language plpgsql stable security definer set search_path = public, mm as $$
begin
  if not public.mm_is_owner() then raise exception 'owner only'; end if;
  return jsonb_build_object(
    'config', (select to_jsonb(c) - 'ingest_token_hash' from mm.config c),
    'clubs', (select jsonb_agg(jsonb_build_object('id', s.club_id, 'name', cl.name, 'league', cl.league, 'rank', s.rank, 'spread', s.spread,
        'strength', s.strength, 'strength0', s.strength0, 'chance', s.chance, 'e', s.e_mult, 'e0', s.e0, 'live', s.live, 'chance_adj', s.chance_adj, 'played', s.played, 'games', s.games,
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

