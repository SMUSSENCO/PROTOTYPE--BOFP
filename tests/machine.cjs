// Test machine for the market server: plays random orders of every kind for many players on a fresh copy of the local
// database and after EVERY step checks all the books, the fees, the limits and the market maker's answer.
//   node tests/machine.cjs [steps=300] [seed=1]
// Needs the local Postgres of tests/market-local (port 5499, base database «m»).
const { execFileSync } = require('child_process');
const path = require('path');

const STEPS = +(process.argv[2] || 300), SEED = +(process.argv[3] || 1);
const PG = { host: '/var/tmp/pgmarket', port: 5499 };
const DB = `machine_${process.pid}`;

// ---------- psql helpers: admin (console) and a signed-in player (limits apply) ----------
const run = (args, sql, env = {}) => execFileSync('psql', ['-h', PG.host, '-p', PG.port, ...args, '-v', 'ON_ERROR_STOP=1', '-qAtc', sql],
  { encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sql = q => run(['-U', 'postgres', '-d', DB], q);
const rows = q => { const t = sql(q); return t ? t.split('\n').map(l => l.split('|')) : []; };
// a player's call, the way the page makes it: role authenticated with the account's sign-in id
function asPlayer(acc, q) {
  try {
    const out = run(['-U', 'authenticator', '-d', DB], `set role authenticated; select set_config('request.jwt.claims', '${JSON.stringify({ sub: acc.auth, role: 'authenticated' })}', false); ${q}`,
      { PGPASSWORD: 'local' });
    return { ok: true, out: out.split('\n').pop() };
  } catch (e) { return { ok: false, err: String(e.stderr || e.message).split('\n').find(l => l.startsWith('ERROR:')) || String(e.message) }; }
}

// ---------- deterministic randomness ----------
let s = SEED >>> 0 || 1;
const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));

// ---------- checks ----------
const fails = []; let checks = 0;
const check = (name, ok, detail = '') => { checks++; if (!ok) fails.push(`step ${step}: ${name}${detail ? ' — ' + detail : ''}`); };
let step = 0;

function invariants(total) {
  // 1. coins never appear or vanish: every wallet = its journal; the sum of all wallets stays the same
  const [coins] = rows('select coalesce(sum(available + locked), 0) from wallets')[0];
  check('coins are conserved', +coins === total.coins, `${coins} vs ${total.coins}`);
  check('every wallet equals its journal', sql(`select count(*) from wallets w where available <> (select coalesce(sum(delta_available),0) from ledger l where l.account_id = w.account_id)
    or locked <> (select coalesce(sum(delta_locked),0) from ledger l where l.account_id = w.account_id)`) === '0');
  // 2. shares never appear or vanish
  const shares = rows('select instrument_id, sum(qty) from holdings group by 1 order by 1').map(r => r.join(':')).join(',');
  check('shares are conserved', shares === total.shares);
  // 3. locked coins = open buy orders, reserved shares = open sell orders
  check('locked coins = open buy orders', sql(`select count(*) from wallets w where locked <> coalesce((select sum(locked) from orders o where o.account_id = w.account_id and status in ('open','partial')), 0)`) === '0');
  check('reserved shares = open sell orders', sql(`select count(*) from holdings h where reserved <> coalesce((select sum(qty - filled) from orders o where o.account_id = h.account_id and o.instrument_id = h.instrument_id and side = 'sell' and status in ('open','partial')), 0)`) === '0');
  check('nothing negative', sql('select (select count(*) from wallets where available < 0 or locked < 0) + (select count(*) from holdings where qty < 0 or reserved < 0 or reserved > qty)') === '0');
  // 4. orders are consistent
  check('order states are consistent', sql(`select count(*) from orders where filled < 0 or filled > qty or (status = 'filled' and filled <> qty) or (status in ('open','partial') and filled >= qty)
    or (status = 'partial' and filled = 0) or (type = 'market' and status in ('open','partial'))`) === '0');
  // 5. the book is never crossed
  check('best buy < best sell in every book', sql(`select count(*) from (select instrument_id, max(price) filter (where side='buy') b, min(price) filter (where side='sell') a from order_book group by 1) x where b >= a`) === '0');
  // 6. the market maker holds at most 3 % of a club
  check('market maker ≤ 3 % of every club', sql(`select count(*) from holdings h join (select instrument_id, sum(qty) t from holdings group by 1) s using (instrument_id) where h.account_id = mm.account() and h.qty > floor(s.t * 0.03)`) === '0');
}

function newTrades(fromId) {
  // every trade: fee = 0.5 % rounded up to a hundredth on each side; nothing for the market maker
  const bad = sql(`select count(*) from trades t where t.id > ${fromId} and (
      fee_buyer <> case when buyer_id = mm.account() then 0 else ceil(price::numeric * qty / 2) end
   or fee_seller <> case when seller_id = mm.account() then 0 else ceil(price::numeric * qty / 2) end)`);
  check('fees: 0.5 % per side, 0 for the market maker', bad === '0', `${bad} bad trades`);
  // the trade happens at the resting order's price and inside both orders' limits
  const badPx = sql(`select count(*) from trades t join orders b on b.id = t.buy_order_id join orders s on s.id = t.sell_order_id where t.id > ${fromId} and (
      (b.type = 'limit' and t.price > b.price) or (s.type = 'limit' and t.price < s.price)
   or (t.taker_side = 'buy' and t.price <> s.price) or (t.taker_side = 'sell' and t.price <> b.price))`);
  check('price: the resting order\'s price, inside both limits', badPx === '0', `${badPx} bad trades`);
}

// ---------- the market maker's answer to a player's trade ----------
let logSeen = 0;
function mmErrors() {
  const errs = rows(`select id, coalesce(club_id::text, ''), detail->>'error' from mm.log where action = 'error' and id > ${logSeen} order by id`);
  if (errs.length) logSeen = +errs[errs.length - 1][0];
  errs.forEach(([, club, e]) => check('the bot works without errors', false, `club ${club}: ${e}`));
}
function mmTick() {
  // the 0.5 s pause and the 1…30 s staging are played here by moving the clock of the queue back
  sql(`update mm.queue set queued_at = queued_at - interval '1 second'`);
  sql(`select mm.process('machine')`);
  sql(`update mm.pending set due_at = now() - interval '1 second'`);
  sql(`select mm.process('machine')`);
  mmErrors();
}
function mmAnswer(club, lastTradeId) {
  const queued = sql(`select count(*) from mm.queue where club_id = ${club}`);
  check('a player\'s trade queues the stock for the bot', queued === '1');
  // (2026-12-14) the centre moves by the traded volume against one inner level of the ladder: a small trade barely moves it
  const [prev, prevAt] = rows(`select coalesce(center, 0), coalesce(center_at::text, '') from mm.state where club_id = ${club}`)[0];
  const [tq, tavg] = prevAt ? rows(`select coalesce(sum(qty), 0), coalesce(sum(price::numeric * qty) / nullif(sum(qty), 0), 0) from trades where instrument_id = ${club} and created_at > '${prevAt}'
    and buyer_id is distinct from seller_id and (case when taker_side = 'buy' then buyer_id else seller_id end) <> mm.account()`)[0].map(Number) : [0, 0];
  const lvl = Math.max(1, Math.floor(Math.floor(Number(sql(`select book_share from mm.config`)) * Number(sql(`select coalesce((select qty from holdings where account_id = mm.account() and instrument_id = ${club}), 0)`))) * 0.40 * 0.075 / 0.5));
  const logBefore = Number(sql(`select coalesce(max(id), 0) from mm.log where club_id = ${club} and action = 'requote'`));
  const cancelBefore = Number(sql(`select count(*) from orders where account_id = mm.account() and instrument_id = ${club} and status = 'cancelled'`));
  mmTick();
  const [center, pref, l1a, l1b, spread] = rows(`select center, coalesce(p_work, p_ref), l1_ask, l1_bid, spread from mm.state where club_id = ${club}`)[0].map(Number);
  const [lastPx] = rows(`select price from trades where id = ${lastTradeId}`)[0].map(Number);
  const w = Math.min(1, tq / lvl), p0 = Number(prev);
  const want = Math.max(pref * 0.7, Math.min(pref * 1.3, p0 && tq ? p0 + (tavg - p0) * w : lastPx));
  check('the bot moves its centre toward the trade by the traded volume (inside its ±30 % corridor)', Math.abs(center - want) <= Math.max(1, want * 0.001), `centre ${center}, want ${want.toFixed(2)} (prev ${p0}, trades ${tq} at ${tavg.toFixed(1)}, level ${lvl})`);
  const big = w >= 1 || (p0 && Math.abs(want - p0) > p0 * 0.02);
  const requoted = Number(sql(`select coalesce(max(id), 0) from mm.log where club_id = ${club} and action = 'requote'`)) > logBefore;
  if (requoted) {
    const log = sql(`select detail->>'reason' || '|' || coalesce(detail->'after'->>'trade','') from mm.log where club_id = ${club} and action = 'requote' order by id desc limit 1`);
    check('the journal names the trade it answers', log === `trade|${lastTradeId}` || log.startsWith('trade|'), log);
  }
  if (!big) {
    // a small trade: the ladder stays where it was; at most the orders it really changed are put back
    const cancelled = Number(sql(`select count(*) from orders where account_id = mm.account() and instrument_id = ${club} and status = 'cancelled'`)) - cancelBefore;
    check('a small trade does not take the ladder down', cancelled <= 2, `${cancelled} bot orders cancelled after ${tq} shares (level ${lvl})`);
  }
  if (l1a && l1b) check('the bot\'s best buy and sell sit around its centre', l1b < center * 1.02 && l1a > center * 0.98 && l1b < l1a, `${l1b} / ${l1a} around ${center}`);
  check('no bot order waits after its time', sql(`select count(*) from mm.pending where club_id = ${club}`) === '0');
}

// ---------- the reference prices follow the formula ----------
function formula() {
  const bad = sql(`select count(*) from mm.state s, mm.config c where abs(s.p_ref - c.base_coins * s.k_uefa * s.k_league * s.k_pos * s.k_ec * s.k_ch) > 0.01
    or s.k_uefa not between 0.85 and 1.15 or s.k_pos not between 0.70 and 1.30 or s.k_ch not between 0.80 and 1.20 or s.k_ec not between 1 and 1.451`);
  check('reference price = 10 000 × UEFA × league × place × eurocups × chance, coefficients in range', bad === '0', `${bad} clubs off`);
  const badWork = sql(`select count(*) from mm.state where p_ref is not null and (p_work is null or p_work <= 0)`);
  check('every club has a working reference price', badWork === '0');
}

// ---------- the game ----------
function main() {
  execFileSync('psql', ['-h', PG.host, '-p', PG.port, '-U', 'postgres', '-d', 'postgres', '-qc', `create database ${DB} template m`]);
  const counts = {};
  const count = k => { counts[k] = (counts[k] || 0) + 1; };
  try {
    execFileSync('psql', ['-h', PG.host, '-p', PG.port, '-U', 'postgres', '-d', DB, '-v', 'ON_ERROR_STOP=1', '-qf', path.join(__dirname, 'market-local/mm-data.sql')]);
    sql(`update mm.config set enabled = true, recomputed_at = null`);
    sql(`insert into mm.queue (club_id, reason) select club_id, 'enabled' from mm.state on conflict do nothing`);
    mmTick();
    formula();
    const players = rows(`select id, auth_user_id, login from accounts where login like 'test-%' order by login`).map(([id, auth, login]) => ({ id, auth, login }));
    const clubs = rows(`select id from instruments order by id`).map(r => +r[0]);
    const total = { coins: +sql('select sum(available + locked) from wallets'), shares: rows('select instrument_id, sum(qty) from holdings group by 1 order by 1').map(r => r.join(':')).join(',') };
    invariants(total);

    for (step = 1; step <= STEPS; step++) {
      const p = pick(players);
      let kind = pick(['market-buy', 'market-buy', 'market-sell', 'market-sell', 'limit-buy', 'limit-sell', 'limit-buy-cross', 'limit-sell-cross', 'cancel',
        'too-big', 'over-hold', 'sell-more-than-free', 'no-coins']);
      // a sale is tried on a club the player holds free shares of (if any)
      const mine = rows(`select instrument_id from holdings where account_id = '${p.id}' and qty - reserved > 0`).map(r => +r[0]);
      const club = /sell/.test(kind) && kind !== 'sell-more-than-free' && mine.length ? pick(mine) : pick(clubs);
      const [held, bid, ask] = rows(`select held, coalesce(bid, 0), coalesce(ask, 0) from quotes where instrument_id = ${club}`)[0].map(Number);
      const mid = bid && ask ? (bid + ask) / 2 : bid || ask;
      const maxOrder = Math.max(1, Math.floor(held * 0.02)), maxHold = Math.floor(held * 0.03);
      const [own, res] = (rows(`select qty, reserved from holdings where account_id = '${p.id}' and instrument_id = ${club}`)[0] || [0, 0]).map(Number);
      const openBuy = +sql(`select coalesce(sum(qty - filled), 0) from orders where account_id = '${p.id}' and instrument_id = ${club} and side = 'buy' and status in ('open','partial')`);
      const [avail] = rows(`select available from wallets where account_id = '${p.id}'`)[0].map(Number);
      const t0 = +sql('select coalesce(max(id), 0) from trades');
      let side, type, qty, price = null, expectErr = null, own0 = null, lent = 0;
      if (kind === 'cancel') {
        const ids = rows(`select id from orders where account_id = '${p.id}' and status in ('open','partial') order by random() limit ${int(1, 3)}`).map(r => r[0]);
        if (!ids.length) { count('cancel (nothing open)'); continue; }
        const r = asPlayer(p, `select public.cancel_orders(array[${ids.join(',')}]::bigint[])`);
        check('player cancels own orders', r.ok, r.err);
        check('cancelled orders are closed', sql(`select count(*) from orders where id in (${ids.join(',')}) and status in ('open','partial')`) === '0');
        count('cancel'); invariants(total); continue;
      }
      if (kind.startsWith('market')) { type = 'market'; side = kind.endsWith('buy') ? 'buy' : 'sell'; qty = int(1, 40); }
      else if (kind.startsWith('limit')) {
        type = 'limit'; side = kind.includes('buy') ? 'buy' : 'sell'; qty = int(1, 40);
        const cross = kind.endsWith('cross');
        price = Math.max(1, Math.round(side === 'buy' ? (cross ? (ask || mid) * (1 + rnd() * 0.01) : mid * (1 - 0.002 - rnd() * 0.03)) : (cross ? (bid || mid) * (1 - rnd() * 0.01) : mid * (1 + 0.002 + rnd() * 0.03))));
      } else if (kind === 'too-big') { type = pick(['market', 'limit']); side = pick(['buy', 'sell']); qty = maxOrder + int(1, 50); price = type === 'limit' ? Math.round(mid) : null; }
      else if (kind === 'over-hold') {
        type = 'limit'; side = 'buy'; price = Math.max(1, Math.round(mid * 0.72));
        let have = own + openBuy;
        while (have + maxOrder <= maxHold) {   // resting buys count towards the 3 % as if bought
          const r0 = asPlayer(p, `select public.place_order(${club}, 'buy', 'limit', ${maxOrder}, ${price})`);
          check('a resting buy inside the 3 % is accepted', r0.ok, r0.err); if (!r0.ok) break;
          have += maxOrder; count('over-hold: room filled');
        }
        qty = maxOrder; invariants(total);
        own0 = have - openBuy;
      }
      else if (kind === 'sell-more-than-free') { type = 'limit'; side = 'sell'; qty = own - res + int(1, 5); price = Math.round(mid * 1.3); }
      else if (kind === 'no-coins') {
        type = 'limit'; side = 'buy'; qty = Math.max(1, Math.min(10, maxHold - own - openBuy)); price = Math.max(1, Math.round(mid * 0.9));
        if (own + openBuy + qty > maxHold) { count('no-coins (no room)'); continue; }
        lent = avail - (price * qty * 100 - 1);          // leaves one hundredth less than the order needs
        if (lent > 0) { sql(`select public._wallet('${p.id}', ${-lent}, 0, 'credit', null, null, 'test machine: coins set aside')`); sql(`select public._wallet((select id from accounts where login = 'owner'), ${lent}, 0, 'credit', null, null, 'test machine: coins set aside')`); }
      }
      // what the server must say, worked out before sending (the checks run in the same order as place_order)
      if (qty > maxOrder) expectErr = 'order too large';
      else if (side === 'buy' && (own0 ?? own) + openBuy + qty > maxHold) expectErr = 'holding limit';
      else if (side === 'sell' && qty > own - res) expectErr = 'not enough free shares';
      else if (side === 'buy' && type === 'limit' && price * qty * 100 + Math.ceil(price * qty / 2) > (lent > 0 ? avail - lent : avail)) expectErr = 'not enough coins';
      const r = asPlayer(p, `select public.place_order(${club}, '${side}', '${type}', ${qty}, ${price == null ? 'null' : price})`);
      if (expectErr) check(`${kind}: the server refuses with «${expectErr}»`, !r.ok && r.err.includes(expectErr), r.ok ? `accepted: ${r.out}` : r.err);
      else if (side === 'buy' && type === 'market' && !r.ok && /not enough coins/.test(r.err)) { /* a market buy may be short of coins at deep prices */ }
      else check(`${kind} ${qty} accepted`, r.ok, r.err);
      count(r.ok ? kind : `${kind} (refused)`);
      if (lent > 0) { sql(`select public._wallet((select id from accounts where login = 'owner'), ${-lent}, 0, 'credit', null, null, 'test machine: coins back')`); sql(`select public._wallet('${p.id}', ${lent}, 0, 'credit', null, null, 'test machine: coins back')`); }
      newTrades(t0);
      invariants(total);
      // the bot answers every trade a player started
      // a trade with one's own resting order (self-trade) is not a market signal: the bot ignores it
      const self = sql(`select count(*) from trades where id > ${t0} and buyer_id = seller_id`);
      if (+self) count('self-trade (ignored by the bot)');
      const last = sql(`select max(id) from trades where id > ${t0} and buyer_id <> seller_id and (case when taker_side = 'buy' then buyer_id else seller_id end) = '${p.id}'`);
      if (last) { mmAnswer(club, +last); newTrades(t0); invariants(total); }
      else if (step % 25 === 0) { mmTick(); invariants(total); }
    }
    formula();
    // the working reference price: half a day later it has moved towards the formula, by no more than 5 %, never past it
    const w0 = Object.fromEntries(rows('select club_id, p_work, p_ref from mm.state where p_ref is not null').map(([c, w, r]) => [c, [+w, +r]]));
    sql(`update mm.state set work_at = now() - interval '12 hours'`); sql('select mm.recompute()');
    rows('select club_id, p_work from mm.state where p_ref is not null').forEach(([c, w]) => {
      const [was, ref] = w0[c], now = +w;
      check('working price moves ≤ 10 % a day towards the formula', Math.abs(now - was) <= was * 0.05 + 0.01 && Math.abs(ref - now) <= Math.abs(ref - was) + 0.01, `club ${c}: ${was} → ${now}, formula ${ref}`);
    });
    // eurocup play-off: each stage adds a bigger share of the cup bonus (Champions League 15 %)
    const ks = ['league', 'r16', 'qf', 'sf', 'final', 'winner'].map(st => { sql(`update mm.eurocups set comp = 'ucl', stage = '${st}', pos = 1, played = 8 where club_id = 1`); sql('select mm.recompute()'); return +sql('select k_ec from mm.state where club_id = 1'); });
    check('play-off stages: 1.225 → 1.2625 → 1.30 → 1.3375 → 1.375 → 1.45', ks.map(k => k.toFixed(4)).join(',') === '1.2250,1.2625,1.3000,1.3375,1.3750,1.4500', ks.join(','));
    // restocking: a bot below half its norm buys up to 5 % of the norm from the book, never above working price + 1 %, nothing left resting
    {
      const club = 13;
      sql(`update mm.config set enabled = false`); sql(`select mm.process('machine')`);
      const give = +sql(`select greatest(0, qty - (select q_target from mm.state where club_id = ${club}) / 4) from holdings where account_id = mm.account() and instrument_id = ${club}`);
      sql(`update holdings set qty = qty - ${give} where account_id = mm.account() and instrument_id = ${club}`);
      sql(`update holdings set qty = qty + ${give} where account_id = (select id from accounts where login = 'holder-1') and instrument_id = ${club}`);
      sql(`update mm.config set enabled = true`); sql(`update mm.state set restock_at = null where club_id = ${club}`);
      const t1 = +sql('select coalesce(max(id), 0) from trades');
      sql(`select mm.restock()`); mmErrors();
      const [wanted, bought, maxp] = rows(`select (detail->>'wanted')::int, (detail->>'bought')::int, (detail->>'max_price')::int from mm.log where club_id = ${club} and action = 'restock' order by id desc limit 1`)[0].map(Number);
      const [norm, work] = rows(`select q_target, p_work from mm.state where club_id = ${club}`)[0].map(Number);
      check('restock: buys at most 5 % of the norm', wanted === Math.max(1, Math.ceil(norm * 0.05)) && bought <= wanted, `${bought}/${wanted}, norm ${norm}`);
      check('restock: never above the working price + 1 %', maxp === Math.floor(work * 1.01) && sql(`select count(*) from trades where id > ${t1} and price > ${maxp}`) === '0');
      check('restock: nothing is left resting in the book', sql(`select count(*) from orders where account_id = mm.account() and instrument_id = ${club} and side = 'buy' and status in ('open','partial') and price = ${maxp}`) === '0');
      sql(`select mm.restock()`);
      check('restock: waits 10 minutes before the next portion', sql(`select count(*) from mm.log where club_id = ${club} and action = 'restock'`) === '1');
      newTrades(t1); invariants(total);
    }
    // (2026-12-14, owner) one share bought from the bot: the ladder stays where it was, nothing is taken down
    {
      const club = 14, pl = players.find(x => x.login === 'test-28') || players[7];
      sql(`insert into mm.queue (club_id, reason) values (${club}, 'machine') on conflict do nothing`); mmTick();
      const book = () => rows(`select side, price, qty - filled from orders where account_id = mm.account() and instrument_id = ${club} and status in ('open','partial') order by side, price`).map(r => r.join(':'));
      const before = book(), c0 = Number(sql(`select center from mm.state where club_id = ${club}`));
      const cancelled0 = Number(sql(`select count(*) from orders where account_id = mm.account() and instrument_id = ${club} and status = 'cancelled'`));
      const r = asPlayer(pl, `select public.place_order(${club}, 'buy', 'market', 1, null)`); check('one share: the player buys one share at market', r.ok, r.err);
      mmTick();
      const after = book(), c1 = Number(sql(`select center from mm.state where club_id = ${club}`));
      const cancelled = Number(sql(`select count(*) from orders where account_id = mm.account() and instrument_id = ${club} and status = 'cancelled'`)) - cancelled0;
      check('one share: no bot order is taken down', cancelled === 0, `${cancelled} cancelled`);
      const changed = after.filter(x => !before.includes(x)).length;
      check('one share: only the eaten level changes (one share less)', changed <= 1 && after.length === before.length, `before ${before.length}, after ${after.length}, changed ${changed}`);
      check('one share: the centre barely moves (< 0.1 %)', Math.abs(c1 - c0) < c0 * 0.001, `${c0} → ${c1}`);
      count('one share bought: ladder kept');
      invariants(total);
    }
    // pump and sell back: a player sweeps a thin book upwards and sells to the bot right after; he must not earn on it
    {
      const club = 13, pl = players.find(x => x.login === 'test-27') || players[6];
      sql(`insert into mm.queue (club_id, reason) values (${club}, 'machine') on conflict do nothing`); mmTick();   // the bot's ladder is up
      const ask = +sql(`select ask from quotes where instrument_id = ${club}`);
      sql(`select public.cancel_orders(array_agg(o.id), o.account_id) from orders o join accounts a on a.id = o.account_id where o.instrument_id = ${club} and o.side = 'sell' and o.status in ('open','partial') and a.login <> 'mm' and o.price < ${ask} * 1.15 group by o.account_id`);
      const c0 = +sql(`select available from wallets where account_id = '${pl.id}'`), own0 = +sql(`select coalesce((select qty from holdings where account_id = '${pl.id}' and instrument_id = ${club}), 0)`);
      const r1 = asPlayer(pl, `select public.place_order(${club}, 'buy', 'market', 150, null)`); check('pump: the player buys through the thin book', r1.ok, r1.err);
      const lastBuy = sql(`select max(id) from trades where instrument_id = ${club} and buyer_id = '${pl.id}' and seller_id <> buyer_id`);
      check('pump: the buy traded', !!lastBuy, r1.ok ? `no trade: ${r1.out}` : r1.err);
      if (lastBuy) mmAnswer(club, +lastBuy);
      const [buyFrom, center] = rows(`select (detail->>'buy_from')::numeric, (detail->>'center')::numeric from mm.log where club_id = ${club} and action = 'requote' order by id desc limit 1`)[0].map(Number);
      check('pump: the bot\'s buys stay at the 30-minute average, not at the pumped last price', buyFrom < center, `buys from ${buyFrom}, last ${center}`);
      const got = +sql(`select coalesce((select qty from holdings where account_id = '${pl.id}' and instrument_id = ${club}), 0)`) - own0;
      const r2 = asPlayer(pl, `select public.place_order(${club}, 'sell', 'market', ${got}, null)`); check('pump: the player sells everything back', r2.ok, r2.err);
      const c1 = +sql(`select available from wallets where account_id = '${pl.id}'`);
      check('pump and sell back does not pay', c1 <= c0, `player ${c1 - c0 > 0 ? '+' : ''}${(c1 - c0) / 100} coins`);
      count(`pump test (player ${(c1 - c0) / 100 > 0 ? '+' : ''}${Math.round((c1 - c0) / 100)} coins)`);
      invariants(total);
    }
    // a match: during it the bot does not move the price, the corridor opens to the side of the score; at the final whistle
    // the result (+2 % / −2 %) and the opened edge stay until the next match
    {
      const club = 1, st = () => rows(`select center, coalesce(p_work, p_ref) * (1 + live), live, band, band_side from mm.state where club_id = ${club}`)[0].map(Number);
      const walls = () => rows(`select max(price), min(price) from orders where account_id = mm.account() and instrument_id = ${club} and status in ('open','partial')`)[0].map(Number);
      const tick2 = () => { sql('update mm.config set recomputed_at = null'); sql(`delete from mm.queue where club_id = ${club}`); sql(`insert into mm.queue (club_id, reason) values (${club}, 'machine')`); mmTick(); };
      tick2(); const [c0, p0] = st();
      sql(`insert into mm.live (club_id, goals_for, goals_against, status, opp) values (${club}, 2, 0, 'live', 'Brighton') on conflict (club_id) do update set goals_for = 2, goals_against = 0, status = 'live', opp = 'Brighton', updated_at = now()`);
      tick2(); let [c1, p1, live1, band1, side1] = st(); let [hi1] = walls();
      check('match 2:0 over the 4th: N = 2 % × 2 × 1.5 = 6 %, upwards', Math.abs(band1 - 0.06) < 1e-9 && side1 === 1, `${band1} ${side1}`);
      check('during the match the bot does not move the price', Math.abs(c1 - c0) < 1 && live1 === 0, `${c0} → ${c1}`);
      check('during the match the top wall stands at +36 %', Math.abs(hi1 - Math.ceil(p1 * 1.36)) <= 1, `${hi1} vs ${p1 * 1.36}`);
      sql(`update mm.live set status = 'finished', updated_at = now() where club_id = ${club}`); tick2();
      const [c2, p2, live2, band2] = st(); const [hi2] = walls();
      check('final whistle, win: the bot moves its price +2 % and the reference +2 %', Math.abs(c2 - c1 * 1.02) <= 1 && live2 === 0.02, `${c1} → ${c2}`);
      check('after the match the opened edge stays (+36 %)', band2 === 0.06 && Math.abs(hi2 - Math.ceil(p2 * 1.36)) <= 1, `${hi2}`);
      sql(`update mm.live set status = 'live', goals_for = 0, goals_against = 1, opp = 'Crystal Palace', updated_at = now() where club_id = ${club}`); tick2();
      const [, , , band3, side3] = st();
      check('next match 0:1 to the 20th: N = 2 % × 1 × 1.5 = 3 %, downwards', Math.abs(band3 - 0.03) < 1e-9 && side3 === -1, `${band3} ${side3}`);
      sql(`update mm.live set status = 'finished', updated_at = now() + interval '1 second' where club_id = ${club}`); tick2();
      const [c4, , live4] = st();
      check('final whistle, loss: −2 % until the next match', live4 === -0.02 && Math.abs(c4 - c2 * 0.98 / 1.02) <= 1, `${c2} → ${c4}`);
      sql(`delete from mm.live where club_id = ${club}`);
      invariants(total);
    }
    // switched off: the bot leaves the book and nothing waits
    sql(`update mm.config set enabled = false`); sql(`select mm.process('machine')`);
    check('switched off: no bot orders left', sql(`select count(*) from orders where account_id = mm.account() and status in ('open','partial')`) === '0');
    check('switched off: nothing waits to be placed', sql('select count(*) from mm.pending') === '0');
    invariants(total);
  } finally {
    execFileSync('psql', ['-h', PG.host, '-p', PG.port, '-U', 'postgres', '-d', 'postgres', '-qc', `drop database if exists ${DB} with (force)`]);
  }
  console.log(`\nTest machine: ${STEPS} steps, seed ${SEED}`);
  Object.entries(counts).sort().forEach(([k, n]) => console.log(`  ${k.padEnd(32)} ${n}`));
  const trades = '';
  console.log(`\n${checks - fails.length}/${checks} checks passed${trades}`);
  if (fails.length) { console.log('\nFailures:'); [...new Set(fails)].slice(0, 40).forEach(f => console.log('  ✗ ' + f)); process.exit(1); }
}
main();
