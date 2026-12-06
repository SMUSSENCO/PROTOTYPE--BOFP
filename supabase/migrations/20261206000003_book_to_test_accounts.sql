-- The resting orders of the generated holders move to test-1 … test-30, round robin, so the test accounts
-- trade against each other. The market maker's and the owner's orders stay where they are.
--  * a buy order: the test account locks the money from its own balance, the holder gets its lock back;
--  * a sell order: the reserved shares move from the holder to the test account (still reserved, same average cost).
-- Every money move is written to the ledger; every order gets a 'reassigned' event.
alter table public.order_events drop constraint order_events_kind_check;
alter table public.order_events add constraint order_events_kind_check
  check (kind in ('placed', 'fill', 'cancelled', 'expired_rest', 'reassigned'));

do $$
declare
  o record;
  v_to uuid;
  v_login text;
  v_rem int;
  v_h public.holdings;
begin
  for o in
    select ord.*, row_number() over (order by ord.id) as rn, a.login as from_login
    from public.orders ord join public.accounts a on a.id = ord.account_id
    where ord.status in ('open', 'partial') and a.kind = 'holder'
    order by ord.id
  loop
    v_login := 'test-' || ((o.rn - 1) % 30 + 1);
    select id into v_to from public.accounts where login = v_login;
    v_rem := o.qty - o.filled;

    if o.side = 'buy' then
      perform public._wallet(o.account_id, o.locked, -o.locked, 'order_release', o.id, null, 'Заявка передана ' || v_login);
      perform public._wallet(v_to, -o.locked, o.locked, 'order_lock', o.id, null, 'Заявка получена от ' || o.from_login);
    else
      select * into v_h from public.holdings where account_id = o.account_id and instrument_id = o.instrument_id for update;
      update public.holdings set qty = qty - v_rem, reserved = reserved - v_rem
        where account_id = o.account_id and instrument_id = o.instrument_id;
      insert into public.holdings (account_id, instrument_id, qty, reserved, avg_cost)
        values (v_to, o.instrument_id, v_rem, v_rem, v_h.avg_cost)
        on conflict (account_id, instrument_id) do update set
          avg_cost = (holdings.avg_cost * holdings.qty + excluded.avg_cost * excluded.qty) / (holdings.qty + excluded.qty),
          qty = holdings.qty + excluded.qty, reserved = holdings.reserved + excluded.reserved;
    end if;

    update public.orders set account_id = v_to, updated_at = now() where id = o.id;
    insert into public.order_events (order_id, kind, qty, price) values (o.id, 'reassigned', v_rem, o.price);
  end loop;
end $$;

delete from public.holdings where qty = 0 and reserved = 0;
