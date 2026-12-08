-- UEFA club ranking, read every Friday from uefa.com (owner's decision 2026-12-08).
-- Friday 10:07 Moscow the server asks UEFA, at 10:12 it reads the answer: position and 5-year points of every club,
-- kept in mm.uefa_ranking and copied to public.clubs.uefa_rank. The bot's prices do not use it yet.
create table if not exists mm.uefa_ranking (
  club_id int primary key references public.clubs(id),
  position int not null, points numeric not null, season_year int not null, uefa_name text, fetched_at timestamptz not null default now()
);
alter table mm.config add column if not exists uefa_req bigint, add column if not exists uefa_at timestamptz;

-- names as uefa.com writes them
insert into mm.club_names (club_id, alias)
select c.id, mm.norm(v.alias) from (values
  ('Bayern Munich', 'Bayern München'), ('Paris Saint-Germain', 'Paris'), ('Inter Milan', 'Inter'), ('Manchester City', 'Man City'),
  ('Manchester United', 'Man Utd'), ('Borussia Dortmund', 'B. Dortmund'), ('Bayer Leverkusen', 'Leverkusen'), ('Atletico Madrid', 'Atleti'),
  ('FC Porto', 'Porto'), ('S.L. Benfica', 'Benfica'), ('Tottenham Hotspur', 'Tottenham'), ('Newcastle United', 'Newcastle'),
  ('Arsenal', 'Arsenal'), ('Real Madrid', 'Real Madrid'), ('Barcelona', 'Barcelona'), ('Liverpool', 'Liverpool'), ('Aston Villa', 'Aston Villa'),
  ('Roma', 'Roma'), ('Sporting CP', 'Sporting CP'), ('Fiorentina', 'Fiorentina'), ('Chelsea', 'Chelsea'), ('Atalanta', 'Atalanta'),
  ('Napoli', 'Napoli'), ('Milan', 'Milan'), ('Juventus', 'Juventus'), ('Lazio', 'Lazio'), ('Villarreal', 'Villarreal'), ('Crystal Palace', 'Crystal Palace')
) v(club, alias) join public.clubs c on c.name = v.club
where not exists (select 1 from mm.club_names n where n.club_id = c.id and n.alias = mm.norm(v.alias));

-- the season UEFA counts: the year the season ends (Dec 2026 → 2027)
create or replace function mm.uefa_season() returns int language sql stable as $$
  select (extract(year from now()) + case when extract(month from now()) >= 7 then 1 else 0 end)::int $$;

create or replace function mm.uefa_request() returns bigint language plpgsql as $$
declare v bigint;
begin
  v := net.http_get(format('https://comp.uefa.com/v2/coefficients?coefficientRange=OVERALL&coefficientType=MEN_CLUB&language=EN&page=1&pagesize=500&seasonYear=%s', mm.uefa_season()));
  update mm.config set uefa_req = v;
  return v;
end $$;

-- takes the UEFA answer (JSON) and stores the positions of our clubs
create or replace function mm.uefa_ingest_json(p jsonb) returns int language plpgsql as $$
declare n int;
begin
  insert into mm.uefa_ranking (club_id, position, points, season_year, uefa_name, fetched_at)
  select distinct on (a.club_id) a.club_id, (m->'overallRanking'->>'position')::int, (m->'overallRanking'->>'totalValue')::numeric,
         coalesce((m->'overallRanking'->>'targetSeasonYear')::int, mm.uefa_season()), m->'member'->>'displayName', now()
  from jsonb_array_elements(p->'data'->'members') m
  join mm.club_names a on a.alias = mm.norm(m->'member'->>'displayName')
  order by a.club_id, (m->'overallRanking'->>'position')::int
  on conflict (club_id) do update set position = excluded.position, points = excluded.points, season_year = excluded.season_year,
    uefa_name = excluded.uefa_name, fetched_at = excluded.fetched_at;
  get diagnostics n = row_count;
  update public.clubs c set uefa_rank = r.position from mm.uefa_ranking r where r.club_id = c.id;
  update mm.config set uefa_at = now();
  insert into mm.log (action, detail) values ('uefa', jsonb_build_object('clubs', n, 'updated', p->'data'->>'lastUpdateDate'));
  return n;
end $$;

create or replace function mm.uefa_read() returns int language plpgsql as $$
declare r record; cfg mm.config;
begin
  select * into cfg from mm.config;
  if cfg.uefa_req is null then return 0; end if;
  select status_code, content into r from net._http_response where id = cfg.uefa_req;
  if r.status_code is null then return 0; end if;
  if r.status_code <> 200 then
    insert into mm.log (action, detail) values ('error', jsonb_build_object('error', 'UEFA ranking: HTTP ' || r.status_code));
    return 0;
  end if;
  update mm.config set uefa_req = null;
  return mm.uefa_ingest_json(r.content::jsonb);
end $$;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('mm-uefa-get', '7 7 * * 5', $c$select mm.uefa_request()$c$);   -- Friday 10:07 Moscow
    perform cron.schedule('mm-uefa-read', '12 7 * * 5', $c$select mm.uefa_read()$c$);   -- Friday 10:12 Moscow
  end if;
end $$;

/* ---------- admin screen gets the new numbers ---------- */
create or replace function public.mm_admin() returns jsonb language plpgsql stable security definer set search_path = public, mm as $$
begin
  if not public.mm_is_owner() then raise exception 'owner only'; end if;
  return jsonb_build_object(
    'config', (select to_jsonb(c) - 'ingest_token_hash' from mm.config c),
    'clubs', (select jsonb_agg(jsonb_build_object('id', s.club_id, 'name', cl.name, 'league', cl.league, 'rank', s.rank, 'spread', s.spread,
        'strength', s.strength, 'strength0', s.strength0, 'chance', s.chance, 'e', s.e_mult, 'e0', s.e0, 'live', s.live, 'chance_adj', s.chance_adj, 'played', s.played, 'games', s.games, 'uefa', (select jsonb_build_object('pos', u.position, 'points', u.points) from mm.uefa_ranking u where u.club_id = s.club_id),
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

