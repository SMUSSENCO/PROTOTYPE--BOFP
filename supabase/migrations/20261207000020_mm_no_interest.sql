-- Owner's decision 2026-12-07: no «fans' interest» multiplier. Players' own orders move the price; the reference price is
-- start price × change of club strength × change of the eurocup chance, nothing else.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    execute $q$select cron.unschedule(jobid) from cron.job where jobname = 'mm-interest'$q$;
  end if;
end $$;
drop function if exists mm.update_interest();
update mm.state set interest = 1;
alter table mm.state alter column interest set default 1;
update mm.config set recomputed_at = null;   -- the worker recomputes the reference prices on its next tick
select mm.recompute();
