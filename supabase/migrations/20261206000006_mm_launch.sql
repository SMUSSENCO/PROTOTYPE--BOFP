-- Launch of the market maker (run once, with the mm switched off):
-- 1) the mm buys shares from the generated holders, off the book, at the last price, up to 30 % of each club;
--    the coins it lacks for that and for its buy ladder are credited to it (journal: «Запуск маркетмейкера»);
-- 2) players' limit orders are added until every club has 200 buy and 200 sell orders from players
--    (sells from holders with free shares, buys from test accounts and holders), 0.2 – 8 % away from the mid price.

create or replace function mm.buyout() returns jsonb language plpgsql as $$
declare
  v_mm uuid := mm.account(); c record; h record;
  v_need int; v_free int; v_take int; v_cost bigint; v_total_cost bigint := 0; v_shares int := 0; v_credit bigint;
begin
  -- cost first, so the credit covers the whole buyout plus a buy ladder of the same value
  select sum(greatest(0, round(0.30 * q.held) - coalesce(mh.qty, 0)) * q.last::bigint * 100)
       + sum(round(0.30 * q.held) * 0.70 * q.last::bigint * 100)
    into v_cost
  from public.quotes q left join public.holdings mh on mh.account_id = v_mm and mh.instrument_id = q.instrument_id;
  v_credit := greatest(0, v_cost - (select available from public.wallets where account_id = v_mm));
  v_credit := ceil(v_credit / 1e10) * 1e10;  -- round up to 100 000 000 coins
  if v_credit > 0 then perform public._wallet(v_mm, v_credit, 0, 'credit', null, null, 'Запуск маркетмейкера: выкуп 30 % акций и сетка покупок'); end if;

  for c in select q.instrument_id as id, q.last, q.held, coalesce(mh.qty, 0) as have
           from public.quotes q left join public.holdings mh on mh.account_id = v_mm and mh.instrument_id = q.instrument_id loop
    v_need := greatest(0, round(0.30 * c.held) - c.have);
    select sum(hh.qty - hh.reserved) into v_free from public.holdings hh join public.accounts a on a.id = hh.account_id
      where a.kind = 'holder' and hh.instrument_id = c.id;
    v_need := least(v_need, coalesce(v_free, 0));
    continue when v_need = 0;
    insert into public.holdings (account_id, instrument_id) values (v_mm, c.id) on conflict do nothing;
    -- every holder sells the same share of its free shares; the rounding rest comes from the largest holders
    for h in select hh.account_id, hh.qty - hh.reserved as free, a.login from public.holdings hh join public.accounts a on a.id = hh.account_id
             where a.kind = 'holder' and hh.instrument_id = c.id and hh.qty > hh.reserved order by hh.qty - hh.reserved desc loop
      exit when v_need <= 0;
      v_take := least(h.free, v_need, greatest(1, ceil(h.free::numeric * (round(0.30 * c.held) - c.have) / v_free)));
      update public.holdings set qty = qty - v_take where account_id = h.account_id and instrument_id = c.id;
      update public.holdings set avg_cost = (avg_cost * qty + v_take::bigint * c.last * 100) / (qty + v_take), qty = qty + v_take
        where account_id = v_mm and instrument_id = c.id;
      perform public._wallet(v_mm, -(v_take::bigint * c.last * 100), 0, 'debit', null, null, format('Выкуп %s акц. у %s по %s', v_take, h.login, c.last));
      perform public._wallet(h.account_id, v_take::bigint * c.last * 100, 0, 'credit', null, null, format('Продажа %s акц. маркетмейкеру по %s', v_take, c.last));
      v_need := v_need - v_take; v_shares := v_shares + v_take; v_total_cost := v_total_cost + v_take::bigint * c.last * 100;
    end loop;
  end loop;
  delete from public.holdings where qty = 0 and reserved = 0;
  insert into mm.log (action, detail) values ('buyout', jsonb_build_object('shares', v_shares, 'coins', v_total_cost / 100, 'credited', v_credit / 100));
  return jsonb_build_object('shares', v_shares, 'coins', v_total_cost / 100, 'credited', v_credit / 100);
end $$;

-- players' orders for one club up to p_n per side; never crossing the current best prices, so no trade happens here
create or replace function mm.seed_book(p_club int, p_n int default 200) returns int language plpgsql as $$
declare
  v_mm uuid := mm.account(); v_mid numeric; v_bid int; v_ask int; v_have int; v_side text; n int := 0; i int;
  v_acc uuid; v_price int; v_qty int; v_off numeric;
begin
  select bid, ask, coalesce((bid + ask) / 2.0, last) into v_bid, v_ask, v_mid from public.quotes where instrument_id = p_club;
  perform setseed((p_club % 97) / 97.0);
  foreach v_side in array array['sell', 'buy'] loop
    select count(*) into v_have from public.orders where instrument_id = p_club and side = v_side and status in ('open', 'partial') and account_id <> v_mm;
    for i in 1 .. greatest(0, p_n - v_have) loop
      v_off := 0.002 + power(random(), 1.6) * 0.078;
      v_qty := 1 + floor(power(random(), 2.2) * 14);
      if v_side = 'sell' then
        v_price := greatest(coalesce(v_bid, 0) + 1, ceil(v_mid * (1 + v_off)));
        select hh.account_id into v_acc from public.holdings hh join public.accounts a on a.id = hh.account_id
          where hh.instrument_id = p_club and a.kind = 'holder' and hh.qty - hh.reserved >= v_qty order by random() limit 1;
      else
        v_price := least(coalesce(v_ask, 1e9)::int - 1, floor(v_mid * (1 - v_off)));
        select a.id into v_acc from public.accounts a join public.wallets w on w.account_id = a.id
          where a.kind in ('test', 'holder') and w.available > (v_price::bigint * v_qty * 101) order by random() limit 1;
      end if;
      continue when v_acc is null or v_price <= 0;
      perform public.place_order(p_club, v_side, 'limit', v_qty, v_price, v_acc);
      n := n + 1;
    end loop;
  end loop;
  return n;
end $$;
