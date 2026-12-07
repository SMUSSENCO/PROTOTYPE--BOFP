-- mm_ingest: PostgREST callers run with pg_safeupdate, which refuses an UPDATE without WHERE.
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
  update mm.config set recomputed_at = null where true; -- next worker run recomputes the fair prices
  insert into mm.log (action, detail) values ('ingest', jsonb_build_object('table_rows', n_t, 'eurocups', n_e, 'live', n_l));
  return jsonb_build_object('table_rows', n_t, 'eurocups', n_e, 'live', n_l);
end $$;
