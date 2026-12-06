-- 1) Table access for the Data API. This project gives no default grants, so signed-in users could sign in
--    but not read their own wallet / holdings / orders (403). Row level security still limits every row to its owner.
grant usage on schema public to anon, authenticated;
grant select on public.leagues, public.clubs, public.instruments, public.market_config, public.trades to anon, authenticated;
grant select on public.accounts, public.wallets, public.ledger, public.holdings, public.orders, public.order_events to authenticated;

-- 2) Live updates: one small public row per change of the book (order placed, filled, cancelled).
--    Pages subscribe to it over the Realtime socket and re-read the market at once.
create table if not exists public.market_events (
  id bigserial primary key,
  instrument_id int not null,
  kind text not null,
  created_at timestamptz not null default now()
);
alter table public.market_events enable row level security;
create policy read_all on public.market_events for select using (true);
grant select on public.market_events to anon, authenticated;

create or replace function public._market_event() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.market_events (instrument_id, kind) values (new.instrument_id, tg_op || ':' || new.status);
  delete from public.market_events where id < currval('public.market_events_id_seq') - 2000;
  return null;
end $$;
revoke all on function public._market_event() from public, anon, authenticated;

drop trigger if exists market_event on public.orders;
create trigger market_event after insert or update of status, filled on public.orders
  for each row execute function public._market_event();

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.market_events;
  end if;
end $$;
