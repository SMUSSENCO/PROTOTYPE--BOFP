-- BOFP stock market: accounts, coin wallets, holdings, limit / market orders, matching, trades, 0.5% fee to «КУБЫШКА».
-- Money is stored in hundredths of a coin (bigint), prices in whole coins (the price step is 1 coin), shares are whole.
-- Every change of money or shares goes through the functions below; clients only read their own rows.

create extension if not exists pgcrypto with schema extensions;

/* ---------- reference data ---------- */
create table public.leagues (
  code text primary key,
  name text not null,
  sort int not null default 0
);

create table public.clubs (
  id serial primary key,
  name text not null unique,            -- English name, as in the app
  league text not null references public.leagues(code),
  uefa_rank int,
  crest text                            -- asset slug for the prototype
);

-- one stock per club
create table public.instruments (
  id int primary key references public.clubs(id),
  status text not null default 'active' check (status in ('active', 'halted')),
  exclusion_warning boolean not null default false,  -- «Акции могут быть исключены»
  created_at timestamptz not null default now()
);

create table public.market_config (
  key text primary key,
  value jsonb not null,
  note text
);

/* ---------- accounts and money ---------- */
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  login text not null unique,           -- owner, test-1 … test-30, holder-…, mm, kubyshka
  display_name text not null,
  kind text not null check (kind in ('owner', 'test', 'holder', 'market_maker', 'treasury')),
  created_at timestamptz not null default now()
);

create table public.wallets (
  account_id uuid primary key references public.accounts(id),
  available bigint not null default 0 check (available >= 0),   -- hundredths of a coin
  locked bigint not null default 0 check (locked >= 0),         -- held for open buy orders
  updated_at timestamptz not null default now()
);

-- append-only money journal: the wallet is always the sum of its rows
create table public.ledger (
  id bigserial primary key,
  account_id uuid not null references public.accounts(id),
  delta_available bigint not null default 0,
  delta_locked bigint not null default 0,
  reason text not null check (reason in ('credit', 'debit', 'order_lock', 'order_release', 'trade_buy', 'trade_sell', 'fee', 'fee_income')),
  order_id bigint,
  trade_id bigint,
  comment text,
  created_at timestamptz not null default now()
);
create index on public.ledger (account_id, created_at desc);

create table public.holdings (
  account_id uuid not null references public.accounts(id),
  instrument_id int not null references public.instruments(id),
  qty int not null default 0 check (qty >= 0),
  reserved int not null default 0 check (reserved >= 0 and reserved <= qty),  -- in open sell orders
  avg_cost bigint not null default 0,                                         -- hundredths per share
  primary key (account_id, instrument_id)
);
create index on public.holdings (instrument_id, qty desc);

/* ---------- orders and trades ---------- */
create table public.orders (
  id bigserial primary key,
  account_id uuid not null references public.accounts(id),
  instrument_id int not null references public.instruments(id),
  side text not null check (side in ('buy', 'sell')),
  type text not null check (type in ('limit', 'market')),
  price int check (price > 0),          -- limit price, null for market orders
  qty int not null check (qty > 0),
  filled int not null default 0,
  status text not null default 'open' check (status in ('open', 'partial', 'filled', 'cancelled')),
  locked bigint not null default 0,     -- money still held for a buy order
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (type = 'market' or price is not null)
);
create index orders_book on public.orders (instrument_id, side, price, id) where status in ('open', 'partial');
create index on public.orders (account_id, created_at desc);

create table public.trades (
  id bigserial primary key,
  instrument_id int not null references public.instruments(id),
  price int not null,
  qty int not null check (qty > 0),
  buy_order_id bigint references public.orders(id),
  sell_order_id bigint references public.orders(id),
  buyer_id uuid references public.accounts(id),
  seller_id uuid references public.accounts(id),
  taker_side text check (taker_side in ('buy', 'sell')),
  fee_buyer bigint not null default 0,
  fee_seller bigint not null default 0,
  is_seed boolean not null default false,   -- generated history before launch, no money moved
  created_at timestamptz not null default now()
);
create index on public.trades (instrument_id, created_at desc);

create table public.order_events (
  id bigserial primary key,
  order_id bigint not null references public.orders(id),
  kind text not null check (kind in ('placed', 'fill', 'cancelled', 'expired_rest')),
  qty int,
  price int,
  trade_id bigint,
  created_at timestamptz not null default now()
);
create index on public.order_events (order_id);

/* ---------- helpers ---------- */
create or replace function public.fee_of(p_price int, p_qty int) returns bigint
language sql immutable as $$
  -- 0.5% of price × qty, in hundredths, rounded up: price*qty*100*0.005 = price*qty/2
  select ceil(p_price::numeric * p_qty / 2)::bigint
$$;

-- SQL editor, MCP or the service key: the owner's console
create or replace function public._is_admin() returns boolean
language sql stable as $$
  select coalesce(auth.role(), '') = 'service_role' or session_user in ('postgres', 'supabase_admin')
$$;

create or replace function public.current_account() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.accounts where auth_user_id = auth.uid()
$$;

create or replace function public.treasury_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.accounts where login = 'kubyshka'
$$;

create or replace function public._wallet(p_acc uuid, p_avail bigint, p_locked bigint, p_reason text, p_order bigint, p_trade bigint, p_comment text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_avail = 0 and p_locked = 0 then return; end if;
  insert into public.wallets (account_id) values (p_acc) on conflict do nothing;
  update public.wallets set available = available + p_avail, locked = locked + p_locked, updated_at = now() where account_id = p_acc;
  insert into public.ledger (account_id, delta_available, delta_locked, reason, order_id, trade_id, comment)
  values (p_acc, p_avail, p_locked, p_reason, p_order, p_trade, p_comment);
end $$;

-- one trade between an incoming (taker) order and a resting (maker) order, at the maker's price
create or replace function public._execute(p_taker public.orders, p_maker public.orders, p_qty int)
returns bigint language plpgsql security definer set search_path = public as $$
declare
  v_buy public.orders := case when p_taker.side = 'buy' then p_taker else p_maker end;
  v_sell public.orders := case when p_taker.side = 'sell' then p_taker else p_maker end;
  v_price int := p_maker.price;
  v_gross bigint := v_price::bigint * p_qty * 100;
  v_fee bigint := public.fee_of(v_price, p_qty);
  v_trade bigint;
  v_take bigint;
  v_h public.holdings;
begin
  insert into public.trades (instrument_id, price, qty, buy_order_id, sell_order_id, buyer_id, seller_id, taker_side, fee_buyer, fee_seller)
  values (p_taker.instrument_id, v_price, p_qty, v_buy.id, v_sell.id, v_buy.account_id, v_sell.account_id, p_taker.side, v_fee, v_fee)
  returning id into v_trade;

  -- buyer: a resting buy pays from its lock (a short rounding difference comes from available), a market buy pays from available
  if v_buy.type = 'limit' then
    select locked into v_take from public.orders where id = v_buy.id;
    v_take := least(v_take, v_gross + v_fee);
    update public.orders set locked = locked - v_take where id = v_buy.id;
    perform public._wallet(v_buy.account_id, -(v_gross + v_fee - v_take), -v_take, 'trade_buy', v_buy.id, v_trade);
  else
    perform public._wallet(v_buy.account_id, -(v_gross + v_fee), 0, 'trade_buy', v_buy.id, v_trade);
  end if;

  -- buyer gets the shares, average cost includes the fee
  insert into public.holdings (account_id, instrument_id) values (v_buy.account_id, v_buy.instrument_id) on conflict do nothing;
  select * into v_h from public.holdings where account_id = v_buy.account_id and instrument_id = v_buy.instrument_id for update;
  update public.holdings set qty = qty + p_qty,
    avg_cost = ((v_h.avg_cost * v_h.qty) + v_gross + v_fee) / (v_h.qty + p_qty)
  where account_id = v_buy.account_id and instrument_id = v_buy.instrument_id;

  -- seller gives the shares (a resting sell had them reserved) and gets the money minus the fee
  update public.holdings set qty = qty - p_qty, reserved = reserved - case when v_sell.type = 'limit' then p_qty else 0 end
  where account_id = v_sell.account_id and instrument_id = v_sell.instrument_id;
  perform public._wallet(v_sell.account_id, v_gross - v_fee, 0, 'trade_sell', v_sell.id, v_trade);

  -- both fees go to «КУБЫШКА»
  perform public._wallet(public.treasury_id(), 2 * v_fee, 0, 'fee_income', null, v_trade, 'Комиссия 0,5% × 2');

  update public.orders set filled = filled + p_qty, status = case when filled + p_qty = qty then 'filled' else 'partial' end, updated_at = now()
  where id in (v_buy.id, v_sell.id);
  insert into public.order_events (order_id, kind, qty, price, trade_id) values (v_buy.id, 'fill', p_qty, v_price, v_trade), (v_sell.id, 'fill', p_qty, v_price, v_trade);
  return v_trade;
end $$;

-- closing a buy order hands back whatever is still locked
create or replace function public._release(p_order bigint) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order for update;
  if o.side = 'buy' and o.locked > 0 then
    perform public._wallet(o.account_id, o.locked, -o.locked, 'order_release', o.id, null);
    update public.orders set locked = 0 where id = o.id;
  end if;
  if o.side = 'sell' and o.type = 'limit' and o.status in ('open', 'partial', 'cancelled') then
    update public.holdings set reserved = reserved - (o.qty - o.filled)
    where account_id = o.account_id and instrument_id = o.instrument_id;
  end if;
end $$;

/* ---------- public API ---------- */

-- place a buy or sell, limit or market. Self-trades are allowed. Limit orders stay until cancelled.
-- A market order fills what the book and the balance allow; the rest is dropped.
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
begin
  if v_acc is null then raise exception 'not signed in'; end if;
  if p_side not in ('buy', 'sell') or p_type not in ('limit', 'market') or p_qty is null or p_qty <= 0 then raise exception 'bad order'; end if;
  if p_type = 'limit' and (p_price is null or p_price <= 0) then raise exception 'limit order needs a price'; end if;
  perform 1 from public.instruments where id = p_instrument and status = 'active' for update;  -- one matcher per stock at a time
  if not found then raise exception 'stock is not trading'; end if;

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

  -- match against the other side: best price first, then the oldest order
  v_left := p_qty;
  for m in
    select * from public.orders
    where instrument_id = p_instrument and status in ('open', 'partial') and side <> p_side and id <> o.id
      and (p_type = 'market' or (p_side = 'buy' and price <= p_price) or (p_side = 'sell' and price >= p_price))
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

  -- a market order never rests: what the book or the balance could not fill is dropped (status cancelled, filled shows the part done)
  select * into o from public.orders where id = o.id;
  if p_type = 'market' and o.status <> 'filled' then
    update public.orders set status = 'cancelled', updated_at = now() where id = o.id;
    insert into public.order_events (order_id, kind, qty) values (o.id, 'expired_rest', v_left);
  end if;
  if o.side = 'buy' and o.type = 'limit' and o.status = 'filled' then perform public._release(o.id); end if;

  select * into o from public.orders where id = o.id;
  return jsonb_build_object('order_id', o.id, 'status', o.status, 'filled', o.filled, 'trades', v_trades);
end $$;

create or replace function public.cancel_orders(p_ids bigint[], p_account uuid default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_acc uuid := coalesce(case when public._is_admin() then p_account end, public.current_account());
  o public.orders; n int := 0;
begin
  for o in select * from public.orders where id = any(p_ids) and (account_id = v_acc or (public._is_admin() and p_account is null)) and status in ('open', 'partial') for update loop
    update public.orders set status = 'cancelled', updated_at = now() where id = o.id;
    perform public._release(o.id);
    insert into public.order_events (order_id, kind, qty) values (o.id, 'cancelled', o.qty - o.filled);
    n := n + 1;
  end loop;
  return n;
end $$;

-- coins in or out of an account by the owner's command (run from the SQL editor / service role only)
create or replace function public.admin_credit(p_login text, p_coins numeric, p_comment text)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_acc uuid; v_amount bigint := round(p_coins * 100);
begin
  if not public._is_admin() then raise exception 'admin only'; end if;
  select id into v_acc from public.accounts where login = p_login;
  if v_acc is null then raise exception 'no account %', p_login; end if;
  perform public._wallet(v_acc, v_amount, 0, case when v_amount >= 0 then 'credit' else 'debit' end, null, null, p_comment);
  return (select available from public.wallets where account_id = v_acc);
end $$;

/* ---------- read models ---------- */

-- aggregated book: price level, total shares, number of orders
create or replace view public.order_book with (security_invoker = false) as
select instrument_id, side, price, sum(qty - filled)::int as qty, count(*)::int as orders
from public.orders where status in ('open', 'partial') and type = 'limit'
group by instrument_id, side, price;

-- the stock header: last price, 24 h change / high / low / volume (shares), best buy and sell, spread (to the buy price, as in the app)
create or replace view public.quotes with (security_invoker = false) as
with b as (
  select instrument_id, max(price) filter (where side = 'buy') as bid, min(price) filter (where side = 'sell') as ask
  from public.order_book group by instrument_id
), d as (
  select instrument_id, sum(qty)::int as vol24, max(price) as high24, min(price) as low24, count(*)::int as trades24
  from public.trades where created_at > now() - interval '24 hours' group by instrument_id
)
select i.id as instrument_id, c.name, c.league, c.uefa_rank, i.status, i.exclusion_warning,
  l.price as last, p.price as price_24h_ago, l.price - p.price as change24,
  round((l.price - p.price) * 100.0 / nullif(p.price, 0), 2) as change24_pct,
  coalesce(d.vol24, 0) as vol24, d.high24, d.low24, coalesce(d.trades24, 0) as trades24,
  b.bid, b.ask, b.ask - b.bid as spread, round((b.ask - b.bid) * 100.0 / nullif(b.bid, 0), 2) as spread_pct,
  (select coalesce(sum(qty), 0) from public.holdings h where h.instrument_id = i.id)::int as held
from public.instruments i
join public.clubs c on c.id = i.id
left join b on b.instrument_id = i.id
left join d on d.instrument_id = i.id
left join lateral (select price from public.trades t where t.instrument_id = i.id order by created_at desc, id desc limit 1) l on true
left join lateral (select price from public.trades t where t.instrument_id = i.id and created_at <= now() - interval '24 hours' order by created_at desc, id desc limit 1) p on true;

-- top-10 shareholders of a stock, share of all shares held by players
create or replace view public.top_holders with (security_invoker = false) as
select * from (
  select h.instrument_id, a.display_name, h.qty,
    round(h.qty * 100.0 / sum(h.qty) over (partition by h.instrument_id), 1) as pct,
    row_number() over (partition by h.instrument_id order by h.qty desc, a.display_name) as pos
  from public.holdings h join public.accounts a on a.id = h.account_id
  where h.qty > 0 and a.kind <> 'treasury'
) x where pos <= 10;

-- OHLC candles for the chart
create or replace function public.candles(p_instrument int, p_bucket interval, p_from timestamptz default now() - interval '30 days')
returns table (t timestamptz, open int, high int, low int, close int, volume int, turnover bigint)
language sql stable security definer set search_path = public as $$
  select date_bin(p_bucket, created_at, timestamptz '2000-01-01'),
    (array_agg(price order by created_at, id))[1], max(price), min(price),
    (array_agg(price order by created_at desc, id desc))[1], sum(qty)::int, sum(price::bigint * qty)
  from public.trades where instrument_id = p_instrument and created_at >= p_from
  group by 1 order by 1
$$;

/* ---------- access: read reference data and the market, only your own money and orders ---------- */
alter table public.leagues enable row level security;
alter table public.clubs enable row level security;
alter table public.instruments enable row level security;
alter table public.market_config enable row level security;
alter table public.accounts enable row level security;
alter table public.wallets enable row level security;
alter table public.ledger enable row level security;
alter table public.holdings enable row level security;
alter table public.orders enable row level security;
alter table public.trades enable row level security;
alter table public.order_events enable row level security;

create policy read_all on public.leagues for select using (true);
create policy read_all on public.clubs for select using (true);
create policy read_all on public.instruments for select using (true);
create policy read_all on public.market_config for select using (true);
create policy read_all on public.trades for select using (true);
create policy own on public.accounts for select using (auth_user_id = auth.uid());
create policy own on public.wallets for select using (account_id = public.current_account());
create policy own on public.ledger for select using (account_id = public.current_account());
create policy own on public.holdings for select using (account_id = public.current_account());
create policy own on public.orders for select using (account_id = public.current_account());
create policy own on public.order_events for select using (order_id in (select id from public.orders where account_id = public.current_account()));

revoke all on function public._wallet, public._execute, public._release, public.admin_credit from public, anon, authenticated;
grant execute on function public.place_order, public.cancel_orders, public.candles to authenticated;
grant select on public.order_book, public.quotes, public.top_holders to anon, authenticated;
