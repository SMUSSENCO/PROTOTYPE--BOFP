-- Wake the worker once per burst of trades (the first trade that queues a stock), not once per trade.
delete from net.http_request_queue where url like '%/functions/v1/mm-kick';
create or replace function mm._on_trade() returns trigger language plpgsql security definer set search_path = public, mm as $$
declare v_new int;
begin
  begin
    if (select enabled from mm.config) then
      insert into mm.queue (club_id, reason) values (new.instrument_id, 'trade') on conflict (club_id) do nothing returning club_id into v_new;
      if v_new is not null and to_regproc('net.http_post') is not null
         and not exists (select 1 from net.http_request_queue where url like '%/functions/v1/mm-kick') then
        perform net.http_post(url := 'https://amlgbsztwdfilmcrqsoz.supabase.co/functions/v1/mm-kick', body := '{}'::jsonb, timeout_milliseconds := 2000);
      end if;
    end if;
  exception when others then null;
  end;
  return null;
end $$;
