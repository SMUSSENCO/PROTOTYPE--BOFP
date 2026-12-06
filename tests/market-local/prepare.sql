-- Local copy of the market server for the automatic checks (never run on Supabase).
-- Mirrors what Supabase provides: auth.uid() from the request's JWT, the authenticator role,
-- and e-mail sign-ins for owner and test-1 … test-30.
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''), nullif(current_setting('request.jwt.claims', true), '')::json->>'sub')::uuid $$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), nullif(current_setting('request.jwt.claims', true), '')::json->>'role') $$;
do $$ begin create role authenticator login noinherit password 'local'; exception when duplicate_object then null; end $$;
grant anon, authenticated, service_role to authenticator;
grant usage on schema public, auth to anon, authenticated, service_role;
-- no blanket table grants: like the real project, table access comes only from the migrations
grant execute on function auth.uid(), auth.role() to anon, authenticated;
insert into auth.users (id, email)
  select gen_random_uuid(), login || '@bofp.test' from public.accounts a
  where (kind in ('owner', 'test')) and not exists (select 1 from auth.users u where u.email = a.login || '@bofp.test');
update public.accounts a set auth_user_id = u.id from auth.users u where u.email = a.login || '@bofp.test';
