-- Market protection (owner's decision 2026-12-07):
--  * one order: at most 2 % of all shares of the club;
--  * one player: at most 5 % of all shares of the club (holdings + shares still being bought);
--  * daily price band ±20 % around the day's reference price (the last trade before today, else the last trade):
--    limit orders outside it are refused, market orders stop at it.
-- The market maker («mm») and the owner's console (SQL editor / service key) are not limited; the bot keeps its own 3 % cap.
insert into public.market_config (key, value, note) values
  ('order_max_share', '0.02', 'one order ≤ 2 % of the club''s shares'),
  ('holding_max_share', '0.05', 'one player ≤ 5 % of the club''s shares'),
  ('price_band', '0.20', 'daily band ± 20 % around the reference price')
on conflict (key) do update set value = excluded.value, note = excluded.note;
update mm.config set corridor = 0.20;

-- reference price of the day and the band around it
create or replace function public.price_band(p_instrument int) returns table (ref int, lo int, hi int)
language sql stable security definer set search_path = public as $$
  with r as (
    select coalesce(
      (select price from public.trades where instrument_id = p_instrument and created_at < date_trunc('day', now()) order by created_at desc, id desc limit 1),
      (select price from public.trades where instrument_id = p_instrument order by created_at desc, id desc limit 1)) as ref,
      (select (value #>> '{}')::numeric from public.market_config where key = 'price_band') as band)
  select ref, floor(ref * (1 - band))::int, ceil(ref * (1 + band))::int from r
$$;
grant execute on function public.price_band(int) to anon, authenticated;

create or replace function public.place_order(p_instrument int, p_side text, p_type text, p_qty int, p_price int default null, p_account uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_acc uuid := coalesce(case when public._is_admin() then p_account end, public.current_account());
  o public.orders;
  m public.orders;
  v_left int;
  v_q int;
  v_lock bigint;
  v_free int;
  v_avail bigint;
  v_trades int := 0;
  v_limited boolean;
  v_total int; v_max_order int; v_max_hold int; v_have int; b record;
begin
  if v_acc is null then raise exception 'not signed in'; end if;
  if p_side not in ('buy', 'sell') or p_type not in ('limit', 'market') or p_qty is null or p_qty <= 0 then raise exception 'bad order'; end if;
  if p_type = 'limit' and (p_price is null or p_price <= 0) then raise exception 'limit order needs a price'; end if;
  perform 1 from public.instruments where id = p_instrument and status = 'active' for update;
  if not found then raise exception 'stock is not trading'; end if;

  -- limits for players (not for the market maker and not for the owner's console)
  v_limited := not public._is_admin() and v_acc is distinct from (select id from public.accounts where login = 'mm');
  select * into b from public.price_band(p_instrument);
  if v_limited then
    select coalesce(sum(qty), 0) into v_total from public.holdings where instrument_id = p_instrument;
    v_max_order := greatest(1, floor(v_total * (select (value #>> '{}')::numeric from public.market_config where key = 'order_max_share')));
    if p_qty > v_max_order then raise exception 'order too large: max % shares', v_max_order; end if;
    if p_type = 'limit' and b.ref is not null and (p_price < b.lo or p_price > b.hi) then
      raise exception 'price outside band % - %', b.lo, b.hi;
    end if;
    if p_side = 'buy' then
      v_max_hold := floor(v_total * (select (value #>> '{}')::numeric from public.market_config where key = 'holding_max_share'));
      select coalesce((select qty from public.holdings where account_id = v_acc and instrument_id = p_instrument), 0)
           + coalesce((select sum(qty - filled) from public.orders where account_id = v_acc and instrument_id = p_instrument and side = 'buy' and status in ('open', 'partial')), 0)
        into v_have;
      if v_have + p_qty > v_max_hold then raise exception 'holding limit: max % shares, you have %', v_max_hold, v_have; end if;
    end if;
  end if;

  if p_side = 'sell' then
    select qty - reserved into v_free from public.holdings where account_id = v_acc and instrument_id = p_instrument for update;
    if coalesce(v_free, 0) < p_qty then raise exception 'not enough free shares'; end if;
  end if;

  insert into public.orders (account_id, instrument_id, side, type, price, qty)
  values (v_acc, p_instrument, p_side, p_type, case when p_type = 'limit' then p_price end, p_qty) returning * into o;
  insert into public.order_events (order_id, kind, qty, price) values (o.id, 'placed', p_qty, o.price);

  if p_side = 'buy' and p_type = 'limit' then
    v_lock := p_price::bigint * p_qty * 100 + public.fee_of(p_price, p_qty);
    select available into v_avail from public.wallets where account_id = v_acc for update;
    if coalesce(v_avail, 0) < v_lock then raise exception 'not enough coins'; end if;
    perform public._wallet(v_acc, -v_lock, v_lock, 'order_lock', o.id, null);
    update public.orders set locked = v_lock where id = o.id;
  elsif p_side = 'sell' and p_type = 'limit' then
    update public.holdings set reserved = reserved + p_qty where account_id = v_acc and instrument_id = p_instrument;
  end if;

  -- match: best price first, then the oldest order; a player's market order never trades outside the day's band
  v_left := p_qty;
  for m in
    select * from public.orders
    where instrument_id = p_instrument and status in ('open', 'partial') and side <> p_side and id <> o.id
      and (p_type = 'market' or (p_side = 'buy' and price <= p_price) or (p_side = 'sell' and price >= p_price))
      and (not v_limited or b.ref is null or p_type = 'limit' or price between b.lo and b.hi)
    order by case when p_side = 'buy' then price end asc, case when p_side = 'sell' then price end desc, id
    for update
  loop
    exit when v_left = 0;
    v_q := least(v_left, m.qty - m.filled);
    if p_side = 'buy' and p_type = 'market' then
      select available into v_avail from public.wallets where account_id = v_acc for update;
      v_q := least(v_q, floor(coalesce(v_avail, 0) / (m.price * 100.5))::int);
      while v_q > 0 and v_avail < m.price::bigint * v_q * 100 + public.fee_of(m.price, v_q) loop v_q := v_q - 1; end loop;
      exit when v_q <= 0;
    end if;
    select * into o from public.orders where id = o.id;
    perform public._execute(o, m, v_q);
    if m.side = 'buy' and m.qty - m.filled = v_q then perform public._release(m.id); end if;
    v_left := v_left - v_q;
    v_trades := v_trades + 1;
  end loop;

  select * into o from public.orders where id = o.id;
  if p_type = 'market' and o.status <> 'filled' then
    update public.orders set status = 'cancelled', updated_at = now() where id = o.id;
    insert into public.order_events (order_id, kind, qty) values (o.id, 'expired_rest', v_left);
  end if;
  if o.side = 'buy' and o.type = 'limit' and o.status = 'filled' then perform public._release(o.id); end if;

  select * into o from public.orders where id = o.id;
  return jsonb_build_object('order_id', o.id, 'status', o.status, 'filled', o.filled, 'trades', v_trades);
end $$;
revoke execute on function public.place_order(int, text, text, int, int, uuid) from public, anon;
grant execute on function public.place_order(int, text, text, int, int, uuid) to authenticated;
