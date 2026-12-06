-- The market maker's worker: every second (safety net) plus the Edge Function «mm-kick» called by the trade trigger.
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.schedule('mm-tick', '1 seconds', $$select mm.process('tick')$$);
-- launch on the server (2026-12-06): select mm.buyout(); select sum(mm.seed_book(id)) from clubs; select public.mm_admin_set(true);
