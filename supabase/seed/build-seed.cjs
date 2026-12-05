/* Builds supabase/seed/seed.sql from supabase/data/market_snapshot.json.
   Accounts: owner, test-1 … test-30, «КУБЫШКА» (fees), mm (market maker), holders (other players).
   Holdings repeat the snapshot: shares held by players per stock, the owner's portfolio and reserve, top-3 shares.
   The order book repeats the snapshot levels and adds deeper levels above and below.
   Trade history is generated (is_seed = true, no money moved) so that the last price, the 24 h change,
   high, low and volume match the snapshot when the seed is applied.
   Login passwords are not here: see seed-auth (generated separately, never committed).
   Run: node supabase/seed/build-seed.cjs */
const fs = require('fs');
const path = require('path');
const snap = require('../data/market_snapshot.json');

let seed = 20261205;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = a => a[Math.floor(rnd() * a.length)];
const uuid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(rnd() * 16).toString(16));
const q = s => `'${String(s).replace(/'/g, "''")}'`;
const COIN = 100; // hundredths
const fee = (p, n) => Math.ceil(p * n / 2);

/* ---------- reference ---------- */
const LEAGUES = [['epl', 'EPL', 1], ['seriea', 'Serie A', 2], ['laliga', 'La Liga', 3], ['ligue1', 'Ligue 1', 4], ['bundesliga', 'Bundesliga', 5], ['por', 'Liga Portugal', 6]];
const WARN = new Set(['Lazio', 'Fiorentina', 'Tottenham Hotspur', 'Newcastle United']); // «Акции могут быть исключены» on the screenshots
// top-3 shareholders («Крупнейшие акционеры») from the screenshots, % of shares held by players
const TOP3 = { Barcelona: [2, 2, 1], 'Bayern Munich': [3, 2, 2], Chelsea: [2, 1, 1], Juventus: [2, 1, 1], Lazio: [2, 1, 1], 'S.L. Benfica': [3, 3, 3] };
// stocks the archive has no header for: values from the market list screenshots
const FILL = {
  'Newcastle United': { spreadPct: 2.77, chgPct: 0.6, held: 20000 },
  'Sporting CP': { spreadPct: 25.22, chgPct: 0, held: 10000 },
  Fiorentina: { chgPct: 0, held: 20000 },
};

/* ---------- accounts ---------- */
const accounts = [];
const acc = (login, name, kind) => { const a = { id: uuid(), login, name, kind }; accounts.push(a); return a; };
const owner = acc('owner', 'Smussenko', 'owner');
const tests = Array.from({ length: 30 }, (_, i) => acc(`test-${i + 1}`, `test-${i + 1}`, 'test'));
const kubyshka = acc('kubyshka', 'КУБЫШКА', 'treasury');
const mm = acc('mm', 'Маркетмейкер', 'market_maker');
const NAMED = [['Igor Bolshakov', 523], ['Виктор Бурейко', 502], ['Алёна Богданова', 502], ['Сергей Книга', 500], ['Елена Прекрасная', 500],
  ['Andriy Savonyuk', 496], ['Зоя Богданова', 495], ['Nursultan Nadir', 490], ['Александр Богданов', 488], ['Олег Дьяченко', 473]];
const FM = ['Алексей', 'Дмитрий', 'Тимур', 'Арман', 'Ерлан', 'Данияр', 'Максим', 'Никита', 'Виктор', 'Руслан', 'Азамат', 'Олжас', 'Кирилл', 'Егор', 'Нурлан', 'Михаил', 'Артём', 'Павел', 'Игорь', 'Денис', 'Марат', 'Сергей', 'Андрей', 'Олег'];
const FF = ['Анна', 'Мария', 'Айгерим', 'Дана', 'Ольга', 'Софья', 'Алия', 'Жанна', 'Камила', 'Ирина', 'Елена', 'Наталья'];
const LN = ['Ким', 'Ахметов', 'Смирнов', 'Нурланов', 'Беляев', 'Сейткали', 'Орлов', 'Жумабаев', 'Лисицын', 'Мукашев', 'Руденко', 'Есенов', 'Гарипов', 'Волков', 'Абенов', 'Кузнецов', 'Тулегенов', 'Попов', 'Морозов', 'Касымов', 'Фёдоров', 'Омаров', 'Соколов', 'Лебедев', 'Искаков', 'Козлов', 'Титов', 'Воронин', 'Петров', 'Захаров'];
const LAT = ['Alex Turner', 'Daniel Novak', 'Marco Rossi', 'Timur Akhmet', 'Arman Sadyk', 'Ivan Petrov', 'Mikhail Orlov', 'Sergey Lebedev', 'Dmitry Kim', 'Anton Volkov', 'Ruslan Abenov', 'Nikita Popov'];
const holders = NAMED.map(([n], i) => acc(`holder-${i + 1}`, n, 'holder'));
const used = new Set(NAMED.map(x => x[0]));
while (holders.length < 120) {
  const f = rnd() < 0.25, last = pick(LN);
  const n = rnd() < 0.12 ? pick(LAT) : `${pick(f ? FF : FM)} ${f && /(ов|ев|ин|ын)$/.test(last) ? last + 'а' : last}`;
  if (used.has(n)) continue;
  used.add(n);
  holders.push(acc(`holder-${holders.length + 1}`, n, 'holder'));
}

/* ---------- wallets (journal first, wallet = sum of the journal) ---------- */
const ledger = [];
const wallet = new Map(accounts.map(a => [a.id, { av: 0, lk: 0 }]));
const move = (a, av, lk, reason, comment, ref) => { const w = wallet.get(a.id); w.av += av; w.lk += lk; ledger.push({ a, av, lk, reason, comment, ref }); };
[owner, ...tests].forEach(a => move(a, 50e6 * COIN, 0, 'credit', 'Стартовый баланс: 50 000 000 коинов'));
move(mm, 1e9 * COIN, 0, 'credit', 'Стартовый баланс маркетмейкера: 1 000 000 000 коинов');
holders.forEach(a => move(a, 20e6 * COIN, 0, 'credit', 'Стартовый баланс держателя: 20 000 000 коинов'));

/* ---------- stocks: holdings, book, history ---------- */
const holdings = []; // {a, inst, qty, reserved, avg}
const orders = [];
const trades = [];
const clubs = snap.clubs.map((c, i) => ({ ...c, id: i + 1 }));
const now = Date.now();

for (const c of clubs) {
  const fill = FILL[c.name] || {};
  const last = c.last;
  if (c.bid == null) { c.ask = last; c.bid = Math.round(last / (1 + fill.spreadPct / 100)); }
  const held = c.held || fill.held;
  const chg = c.chg24 != null ? c.chg24 : Math.round(last * (fill.chgPct || 0) / (100 + (fill.chgPct || 0)));
  const vol = c.vol24 || ri(8, 30);
  const max24 = c.max24 || Math.max(last, c.ask);
  const min24 = c.min24 || Math.min(last, c.bid);

  /* holdings: owner, market maker, the top-3, then the rest of the players */
  const H = new Map();
  const give = (a, n) => H.set(a, (H.get(a) || 0) + n);
  give(owner, c.owner_qty);
  // the market maker keeps about 2% of the stock and never fewer than 50 shares
  const mmQty = Math.max(50, Math.round(held * 0.02));
  give(mm, mmQty);
  let pool = held - c.owner_qty - mmQty;
  if (c.name === 'Arsenal') NAMED.forEach(([n, qty], i) => { give(holders[i], qty); pool -= qty; });
  else {
    const top = (TOP3[c.name] || [2, 2, 2]).map(p => Math.round(held * (p + 0.2 + rnd() * 0.25) / 100));
    const tops = [...holders.slice(10)].sort(() => rnd() - 0.5).slice(0, 3);
    tops.forEach((a, i) => { give(a, top[i]); pool -= top[i]; });
  }
  const cap = Math.max(...[...H.entries()].filter(([a]) => a.kind === 'holder').map(([, n]) => n), Math.round(held * 0.015)) - 1;
  const rest = holders.filter(a => !H.has(a)).sort(() => rnd() - 0.5);
  let k = 0;
  while (pool > 0) {
    const a = rest[k % rest.length]; k++;
    const n = Math.min(pool, ri(Math.round(held * 0.002), Math.round(held * 0.012)), cap - (H.get(a) || 0));
    if (n > 0) { give(a, n); pool -= n; }
  }
  const avg = a => Math.round(last * (0.9 + rnd() * 0.15)) * COIN;
  const hrow = new Map();
  for (const [a, qty] of H) { const r = { a, inst: c.id, qty, reserved: 0, avg: avg(a) }; holdings.push(r); hrow.set(a, r); }

  /* order book: snapshot levels + deeper levels on both sides */
  const asks = c.asks.length ? c.asks.map(x => [...x]) : [[c.ask, ri(5, 40)], [c.ask + ri(1, 3), ri(5, 30)], [c.ask + ri(4, 9), ri(5, 30)]];
  const bids = c.bids.length ? c.bids.map(x => [...x]) : [[c.bid, ri(5, 40)], [c.bid - ri(1, 5), ri(5, 30)], [c.bid - ri(6, 15), ri(5, 30)]];
  let p = Math.max(...asks.map(x => x[0]));
  for (let i = 0; i < ri(5, 8); i++) { p += Math.max(1, Math.round(last * (0.001 + rnd() * 0.006))); asks.push([p, rnd() < 0.15 ? ri(50, 150) : ri(1, 40)]); }
  p = Math.min(...bids.map(x => x[0]));
  for (let i = 0; i < ri(5, 8); i++) { p -= Math.max(1, Math.round(last * (0.001 + rnd() * 0.006))); bids.push([p, rnd() < 0.15 ? ri(50, 150) : ri(1, 40)]); }

  // the owner's own orders seen in the book (a badge on the level) take those levels first
  const takeOwn = (list, own, side) => (own || []).forEach(([price, n]) => {
    const lv = list.find(x => x[0] === price); lv[1] -= n;
    if (side === 'sell') { orders.push({ a: owner, c, side, price, qty: n }); hrow.get(owner).reserved += n; }
    else { const lock = price * n * COIN + fee(price, n); orders.push({ a: owner, c, side, price, qty: n, locked: lock }); }
  });
  takeOwn(asks, c.owner_asks, 'sell'); takeOwn(bids, c.owner_bids, 'buy');
  // the rest of the owner's reserve («зарезервировано») sits on deeper ask levels as the owner's own sell orders
  let res = (c.owner_reserved || 0) - (c.owner_asks || []).reduce((t, x) => t + x[1], 0);
  const deep = asks.slice(c.asks.length || 3).sort((x, y) => x[0] - y[0]);
  for (let i = 0; res > 0; i++) {
    const n = i === deep.length - 1 || i >= 2 ? res : Math.max(1, Math.round(res * (0.3 + rnd() * 0.3)));
    const lv = deep[Math.min(i, deep.length - 1)];
    orders.push({ a: owner, c, side: 'sell', price: lv[0], qty: n }); hrow.get(owner).reserved += n; res -= n;
  }
  // other players' sells come from their free shares, buys from their coins
  for (const [price, qty] of asks) {
    let left = qty;
    if (!left) continue;
    while (left > 0) {
      const cand = [...hrow.values()].filter(r => r.a.kind === 'holder' && r.qty - r.reserved > 0).sort((x, y) => (y.qty - y.reserved) - (x.qty - x.reserved));
      const r = cand[ri(0, Math.min(5, cand.length - 1))];
      const n = Math.min(left, r.qty - r.reserved, left > 30 && rnd() < 0.5 ? Math.ceil(left / 2) : left);
      orders.push({ a: r.a, c, side: 'sell', price, qty: n }); r.reserved += n; left -= n;
    }
  }
  for (const [price, qty] of bids) {
    let left = qty;
    if (!left) continue;
    while (left > 0) {
      const a = rnd() < 0.2 ? mm : pick(holders);
      const n = left > 30 && rnd() < 0.5 ? Math.ceil(left / 2) : left;
      const lock = price * n * COIN + fee(price, n);
      if (wallet.get(a.id).av < lock) continue;
      const o = { a, c, side: 'buy', price, qty: n, locked: lock };
      orders.push(o); left -= n;
    }
  }

  /* history: 30 days before the 24 h window end at the price of 24 h ago; the window reproduces high, low, volume and the last price */
  const p0 = last - chg;
  const sellers = [...hrow.keys()], buyers = holders;
  const T = (ms, price, qty, hist) => trades.push({ c, price, qty, at: ms, buyer: pick(buyers), seller: pick(sellers), hist });
  let price = Math.round(p0 * (0.82 + rnd() * 0.3));
  c.histStart = price; c.p0 = p0;
  for (let d = 30; d >= 2; d--) {
    const n = ri(2, 7);
    for (let j = 0; j < n; j++) {
      price = Math.max(1, Math.round(price * (1 + (rnd() - 0.5) * 0.03) + (p0 - price) * (1 - d / 31) * 0.08));
      T(d * 864e5 + ri(0, 86e6), price, ri(1, 30), true);
    }
  }
  T(864e5 + ri(6e5, 3e6), p0, ri(1, 10)); // the price 24 h ago
  const nIn = Math.max(1, Math.min(vol, ri(4, 18)));
  const qtys = Array.from({ length: nIn }, () => 1);
  for (let left = vol - nIn; left > 0; left--) qtys[ri(0, nIn - 1)]++;
  const prices = qtys.map(() => ri(min24, max24));
  prices[0] = min24 === last && nIn > 1 ? max24 : min24;
  if (nIn > 2) prices[1] = max24;
  prices[nIn - 1] = last;
  const times = qtys.map(() => ri(10 * 6e4, 23.8 * 36e5)).sort((x, y) => y - x);
  times[nIn - 1] = ri(2, 8) * 6e4;
  qtys.forEach((n, i) => T(times[i], prices[i], n));
  Object.assign(c, { vol24: vol, chg24: chg, max24, min24, held });
}

/* ---------- order locks into the journal ---------- */
orders.forEach((o, i) => { o.id = i + 1; if (o.side === 'buy') move(o.a, -o.locked, o.locked, 'order_lock', 'Заявка на покупку (стартовый стакан)', o.id); });

/* ---------- SQL ---------- */
const L = [];
L.push('-- generated by supabase/seed/build-seed.cjs — do not edit by hand', 'begin;');
L.push(`insert into public.leagues (code, name, sort) values ${LEAGUES.map(([c, n, s]) => `(${q(c)}, ${q(n)}, ${s})`).join(', ')};`);
L.push(`insert into public.clubs (id, name, league, uefa_rank) values\n${clubs.map(c => `(${c.id}, ${q(c.name)}, ${q(c.league)}, ${c.uefa})`).join(',\n')};`);
L.push(`select setval('public.clubs_id_seq', ${clubs.length});`);
L.push(`insert into public.instruments (id, exclusion_warning) values ${clubs.map(c => `(${c.id}, ${WARN.has(c.name)})`).join(', ')};`);
L.push(`insert into public.market_config (key, value, note) values ('fee_rate', '0.005', 'Комиссия 0,5% с покупателя и с продавца, уходит на счёт КУБЫШКА'), ('price_step', '1', 'Шаг цены, коины'), ('money_unit', '100', 'Деньги хранятся в сотых коина'), ('mm_target_pct', '2', 'Маркетмейкер держит около 2% акций каждого клуба'), ('mm_min_shares', '50', 'Маркетмейкер не опускается ниже 50 акций'), ('exclusion_rule', '"no_eurocups"', 'Плашка «Акции могут быть исключены»: акции исчезнут, если клуб не попадёт в еврокубки');`);
// accounts are numbered; rows refer to the number. Lists travel as compact strings, parsed in SQL (keeps the file small).
const N = new Map(accounts.map((a, i) => [a.id, i + 1]));
const n = a => N.get(a.id);
L.push(`insert into public.accounts (login, display_name, kind) values\n${accounts.map(a => `(${q(a.login)}, ${q(a.name)}, ${q(a.kind)})`).join(',\n')};`);
L.push(`create table public._seed_id as select row_number() over (order by a.created_at, a.ctid)::int as n, a.id, a.login, a.kind from public.accounts a;`);
const rows = (list, f) => q(list.map(f).join(';'));
const parse = (str, cols) => `(select ${cols.map((c, k) => `split_part(x, ',', ${k + 1})${c[1]} as ${c[0]}`).join(', ')} from string_to_table(${str}, ';') x)`;
L.push(`insert into public.holdings (account_id, instrument_id, qty, reserved, avg_cost)
select i.id, v.inst, v.qty, v.res, v.avg * 100 from ${parse(rows(holdings, h => `${n(h.a)},${h.inst},${h.qty},${h.reserved},${h.avg / COIN}`), [['a', '::int'], ['inst', '::int'], ['qty', '::int'], ['res', '::int'], ['avg', '::bigint']])} v
join public._seed_id i on i.n = v.a;`);
L.push(`insert into public.orders (id, account_id, instrument_id, side, type, price, qty, locked, created_at)
select v.id, i.id, v.inst, case v.side when 'b' then 'buy' else 'sell' end, 'limit', v.price, v.qty,
  case v.side when 'b' then v.price::bigint * v.qty * 100 + ceil(v.price::numeric * v.qty / 2)::bigint else 0 end, now() - make_interval(secs => v.sec)
from ${parse(rows(orders, o => `${o.id},${n(o.a)},${o.c.id},${o.side[0]},${o.price},${o.qty},${Math.round(ri(6e4, 3 * 864e5) / 1000)}`), [['id', '::bigint'], ['a', '::int'], ['inst', '::int'], ['side', ''], ['price', '::int'], ['qty', '::int'], ['sec', '::int']])} v
join public._seed_id i on i.n = v.a;`);
L.push(`select setval('public.orders_id_seq', ${orders.length});`);
L.push(`insert into public.order_events (order_id, kind, qty, price, created_at) select id, 'placed', qty, price, created_at from public.orders;`);
// starting balances and order locks: journal first, wallets are its sums
L.push(`insert into public.ledger (account_id, delta_available, reason, comment)
select id, case kind when 'market_maker' then 100000000000 when 'holder' then 2000000000 when 'treasury' then 0 else 5000000000 end, 'credit',
  case kind when 'market_maker' then 'Стартовый баланс маркетмейкера: 1 000 000 000 коинов' when 'holder' then 'Стартовый баланс держателя: 20 000 000 коинов' else 'Стартовый баланс: 50 000 000 коинов' end
from public._seed_id where kind <> 'treasury';
insert into public.ledger (account_id, delta_available, delta_locked, reason, order_id, comment)
select account_id, -locked, locked, 'order_lock', id, 'Заявка на покупку (стартовый стакан)' from public.orders where side = 'buy';
insert into public.wallets (account_id, available, locked)
select a.id, coalesce(sum(l.delta_available), 0), coalesce(sum(l.delta_locked), 0) from public.accounts a left join public.ledger l on l.account_id = a.id group by a.id;`);
// last 24 h exactly as on the screenshots
const win = trades.filter(t => !t.hist);
L.push(`insert into public.trades (instrument_id, price, qty, buyer_id, seller_id, is_seed, created_at)
select v.inst, v.price, v.qty, b.id, s.id, true, now() - make_interval(secs => v.sec)
from ${parse(rows(win, t => `${t.c.id},${t.price},${t.qty},${n(t.buyer)},${n(t.seller)},${Math.round(t.at / 1000)}`), [['inst', '::int'], ['price', '::int'], ['qty', '::int'], ['bu', '::int'], ['se', '::int'], ['sec', '::int']])} v
join public._seed_id b on b.n = v.bu join public._seed_id s on s.n = v.se;`);
// 30 days of history before that: a random walk from the start price toward the price of 24 h ago (deterministic)
L.push(`do $$
declare r record; d int; j int; k int; p numeric; h uuid[]; nh int;
begin
  perform setseed(0.2026);
  select array_agg(id order by n) into h from public._seed_id where kind = 'holder'; nh := array_length(h, 1);
  for r in select * from ${parse(q(clubs.map(c => `${c.id},${c.histStart},${c.p0}`).join(';')), [['inst', '::int'], ['p_start', '::numeric'], ['p0', '::numeric']])} v loop
    p := r.p_start;
    for d in reverse 30..2 loop
      k := 2 + floor(random() * 6)::int;
      for j in 1..k loop
        p := greatest(1, round(p * (1 + (random() - 0.5) * 0.03) + (r.p0 - p) * (1 - d / 31.0) * 0.08));
        insert into public.trades (instrument_id, price, qty, buyer_id, seller_id, is_seed, created_at)
        values (r.inst, p::int, 1 + floor(random() * 30)::int, h[1 + floor(random() * nh)::int], h[1 + floor(random() * nh)::int], true,
          now() - make_interval(days => d) - make_interval(secs => floor(random() * 86000)::int));
      end loop;
    end loop;
  end loop;
end $$;`);
L.push('drop table public._seed_id;');
L.push('commit;');
fs.writeFileSync(path.join(__dirname, 'seed.sql'), L.join('\n\n') + '\n');
// expected header values, to compare with the quotes view after seeding
fs.writeFileSync(path.join(__dirname, 'expected.json'), JSON.stringify(clubs.map(c => ({ name: c.name, last: c.last, chg24: c.chg24, vol24: c.vol24, max24: c.max24, min24: c.min24, bid: c.bid, ask: c.ask, held: c.held, owner_qty: c.owner_qty, owner_reserved: c.owner_reserved || 0 })), null, 1));
console.log(`accounts ${accounts.length}, holdings ${holdings.length}, orders ${orders.length}, trades ${trades.length}, ledger ${ledger.length}`);
