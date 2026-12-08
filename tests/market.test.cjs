// Server market checker. The page talks to a local copy of the market server (same database, same API),
// orders are placed through the UI as test accounts, and every result is checked in the database itself.
// Run: npm run test:market  (needs the local server, see tests/market-local/server.cjs)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const market = require('./market-local/server.cjs');

const ROOT = path.join(__dirname, '..', 'prototype', 'tournaments');
const SUPA = 'https://amlgbsztwdfilmcrqsoz.supabase.co';
const CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
const UMD = process.env.SUPABASE_UMD || require.resolve('@supabase/supabase-js/dist/umd/supabase.js', { paths: [process.env.SUPABASE_JS_DIR || __dirname] });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
const wrap = b => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>${b}</body></html>`;
const serve = () => new Promise(res => {
  const srv = http.createServer((req, rsp) => {
    let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { rsp.writeHead(404); return rsp.end(); }
    let body = fs.readFileSync(f); if (p === '/index.html') body = wrap(body.toString());
    rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); rsp.end(body);
  }).listen(0, () => res(srv));
});

const results = [];
async function check(name, fn) {
  try { await fn(); results.push(['ok', name]); } catch (e) { results.push(['FAIL', name, e.message.split('\n')[0]]); }
}

(async () => {
  const srv = await serve(), api = await market.start({ copy: true }), sql = api.sql;
  const browser = await chromium.launch();
  const errors = [];
  const CLUB = 'Real Madrid';
  const inst = +sql(`select id from clubs where name = '${CLUB}'`);
  const acc = login => sql(`select id from accounts where login = '${login}'`);
  const wallet = login => sql(`select available || '|' || locked from wallets where account_id = '${acc(login)}'`).split('|').map(Number);
  const held = login => { const r = sql(`select qty || '|' || reserved from holdings where account_id = '${acc(login)}' and instrument_id = ${inst}`); return r ? r.split('|').map(Number) : [0, 0]; };
  const bookDb = side => sql(`select price || ':' || qty from order_book where instrument_id = ${inst} and side = '${side}' order by price ${side === 'buy' ? 'desc' : 'asc'} limit 200`).split('\n').filter(Boolean).map(x => x.split(':').map(Number));
  const tradesDb = () => +sql(`select count(*) from trades`);
  const lastTrade = () => +sql('select coalesce(max(id), 0) from trades');

  // one browser page per test account; the account is the one picked in the switcher
  async function open(login) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    await ctx.addInitScript(l => { try { localStorage.setItem('bofp-account', l); } catch (e) { /* */ } }, login);
    await ctx.route(`${SUPA}/**`, async route => {
      const r = route.request(), url = r.url().replace(SUPA, api.url);
      const resp = await fetch(url, { method: r.method(), headers: r.headers(), body: ['GET', 'HEAD'].includes(r.method()) ? undefined : r.postDataBuffer() });
      await route.fulfill({ status: resp.status, headers: Object.fromEntries(resp.headers), body: Buffer.from(await resp.arrayBuffer()) });
    });
    await ctx.route(CDN, route => route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(UMD) }));
    const page = await ctx.newPage(); page.setDefaultTimeout(8000);
    page.on('pageerror', e => errors.push(`${login}: ${e.message}`));
    page.on('dialog', d => d.accept());
    await page.goto(`http://localhost:${srv.address().port}/?notour`);
    await page.waitForFunction(() => window.Stocks);
    await page.click('#tabbar [data-tab="wallet"]');
    await page.waitForFunction(() => window.Stocks.status() === 'live');
    return page;
  }
  const book = page => page.evaluate(() => {
    const rd = r => ({ p: +r.dataset.p, s: +r.dataset.s, mine: r.classList.contains('mine'), tag: (r.querySelector('em') || {}).textContent || '' });
    return { asks: [...document.querySelectorAll('#sxCard .sx-ob .obr.a')].map(rd).reverse(), bids: [...document.querySelectorAll('#sxCard .sx-ob .obr.b')].map(rd), spread: document.querySelector('#sxCard .sx-ob .obm').textContent };
  });
  const card = async page => { await page.evaluate(c => window.Stocks.openCard(c), CLUB); await page.click('#sxCard [data-dtab="book"]'); await page.waitForSelector('#sxCard .sx-ob'); };
  const trade = async (page, side, type, n, price) => {
    await page.click(`#sxCard [data-trade="${side}"]`);
    if (type === 'limit') await page.click('#sxTrade [data-ttype="limit"]');
    await page.fill('#sxTrade [data-tin="n"]', String(n));
    if (price != null) await page.fill('#sxTrade [data-tin="price"]', String(price));
    await page.click('#sxTrade [data-tgo]');
    await page.waitForFunction(() => !document.querySelector('#sxTrade').classList.contains('show'));
    await page.waitForTimeout(300);
  };
  const tab = (page, t) => page.click(`#sxCard [data-dtab="${t}"]`);

  const MONEY = sql('select sum(available + locked) from wallets');
  const p1 = await open('test-1');
  let w0, ask0, bid0;

  await check('the market comes from the server: 28 stocks, English names, balance of test-1', async () => {
    assert.equal(await p1.evaluate(() => window.Stocks.account()), 'test-1');
    assert.equal(await p1.locator('#stocks .sx-banner').count(), 0, 'no status line when connected');
    await p1.click('[data-tab2="market"]'); await p1.click('[data-mkt="stocks"]');
    assert.equal(await p1.locator('#stocks .sx-row').count(), 28);
    assert.ok(await p1.locator('#stocks .sx-row[data-club="Real Madrid"]').count());
    w0 = wallet('test-1');
    assert.equal(+(await p1.textContent('#stocks .balance span')).replace(/\D/g, ''), Math.round(w0[0] / 100), 'balance in whole coins');
  });

  await check('the order book on screen is the server book; test-1\'s own orders are tagged', async () => {
    await card(p1);
    const b = await book(p1), a = bookDb('sell'), d = bookDb('buy');
    assert.deepEqual(b.asks.map(x => [x.p, x.s]), a); assert.deepEqual(b.bids.map(x => [x.p, x.s]), d);
    // test-1's orders at prices shown in the book are tagged, and only those
    const shown = b.asks.concat(b.bids).map(x => x.p);
    const mine = sql(`select distinct price from orders where account_id = '${acc('test-1')}' and instrument_id = ${inst} and status in ('open','partial') and type = 'limit'`).split('\n').filter(Boolean).map(Number).filter(p => shown.includes(p)).sort();
    assert.deepEqual(b.asks.concat(b.bids).filter(x => x.mine).map(x => x.p).sort(), mine);
    ask0 = a[0][0]; bid0 = d[0][0];
  });

  await check('market buy of 2 shares: the server records the trade, takes the ask, pays coins + 0.5%, and it survives a reload', async () => {
    const t0 = tradesDb(), id0 = lastTrade(), [q0] = held('test-1'), a0 = bookDb('sell')[0];
    await trade(p1, 'buy', 'market', 2);
    assert.equal(tradesDb(), t0 + (a0[1] >= 2 ? 1 : 2), 'trade rows on the server');
    assert.equal(held('test-1')[0], q0 + 2, 'shares on the server');
    const cost = sql(`select sum(price * qty * 100 + fee_buyer) from trades where id > ${id0} and buyer_id = '${acc('test-1')}'`);
    assert.equal(wallet('test-1')[0], w0[0] - +cost, 'coins on the server');
    assert.equal(+sql(`select coalesce(sum(delta_available), 0) from ledger where reason = 'fee_income' and trade_id > ${id0} and account_id = '${acc('mm')}'`), +sql(`select sum(fee_buyer + fee_seller) from trades where id > ${id0}`), 'all fees go to the market maker');
    await p1.reload(); await p1.waitForFunction(() => window.Stocks); await p1.click('#tabbar [data-tab="wallet"]'); await p1.waitForFunction(() => window.Stocks.status() === 'live');
    await card(p1); await tab(p1, 'trades');
    assert.equal(+(await p1.locator('#sxCard .trr').first().locator('span').nth(1).textContent()), a0[1] >= 2 ? 2 : a0[1], 'the trade is listed after reload');
  });

  await check('market sell of 1 share takes 1 from the best bid on the server', async () => {
    await tab(p1, 'book'); const d0 = bookDb('buy')[0];
    await trade(p1, 'sell', 'market', 1);
    const now = bookDb('buy').find(x => x[0] === d0[0]);
    if (d0[1] === 1) assert.ok(!now); else assert.equal(now[1], d0[1] - 1);
    await tab(p1, 'book'); const b = await book(p1);
    assert.deepEqual(b.bids.map(x => [x.p, x.s]), bookDb('buy'), 'screen follows the server');
  });

  let sellId;
  await check('sell limit inside the spread: open on the server for test-1, best ask, tagged, spread narrows', async () => {
    const a = bookDb('sell')[0][0], d = bookDb('buy')[0][0];
    assert.ok(a - d >= 2, `spread ${d}…${a}`);
    await trade(p1, 'sell', 'limit', 1, a - 1);
    sellId = +sql(`select id from orders where account_id = '${acc('test-1')}' and status = 'open' and price = ${a - 1} order by id desc limit 1`);
    assert.ok(sellId, 'order on the server');
    assert.deepEqual(held('test-1').slice(1), [1 + +sql(`select coalesce(sum(qty - filled),0) - 1 from orders where account_id = '${acc('test-1')}' and instrument_id = ${inst} and side = 'sell' and status in ('open','partial')`)], 'share reserved');
    await tab(p1, 'book'); const b = await book(p1);
    assert.equal(b.asks[0].p, a - 1); assert.ok(b.asks[0].mine && b.asks[0].tag === '1');
    const sp = +(b.spread.split('·')[0]).replace(/\D/g, '');
    assert.equal(sp, a - 1 - d);
  });

  const p2 = await open('test-2');
  await check('test-2 sees test-1\'s order in the book (not tagged) and buys it: a trade between the two accounts', async () => {
    await card(p2); const b = await book(p2);
    const lv = b.asks[0]; assert.ok(lv && !lv.mine, 'not tagged for test-2');
    const [q1] = held('test-1');
    await trade(p2, 'buy', 'market', 1);
    assert.equal(sql(`select status from orders where id = ${sellId}`), 'filled');
    assert.equal(held('test-1')[0], q1 - 1);
    assert.equal(sql(`select (select login from accounts where id = buyer_id) || '>' || (select login from accounts where id = seller_id) from trades where sell_order_id = ${sellId}`), 'test-2>test-1');
  });

  await check('buy limit by test-2 is locked on the server; cancelling through the UI releases it', async () => {
    const d = bookDb('buy')[0][0], [a0, l0] = wallet('test-2');
    await trade(p2, 'buy', 'limit', 3, d + 1);
    const id = +sql(`select id from orders where account_id = '${acc('test-2')}' and status = 'open' and price = ${d + 1}`);
    const lock = (d + 1) * 3 * 100 + Math.ceil((d + 1) * 3 / 2);
    assert.deepEqual(wallet('test-2'), [a0 - lock, l0 + lock]);
    await p1.evaluate(() => window.Stocks.load(true)); await tab(p1, 'book');
    assert.equal((await book(p1)).bids[0].p, d + 1, 'test-1 sees the new best bid after refresh');
    await tab(p2, 'orders');
    await p2.click(`#sxCard .sx-ord[data-ord="${id}"]`); await p2.click('#sxOrder [data-ocancel]');
    await p2.waitForTimeout(400); await p2.click('#sxOrder [data-oclose]');
    assert.equal(sql(`select status from orders where id = ${id}`), 'cancelled');
    assert.deepEqual(wallet('test-2'), [a0, l0]);
  });

  await check('fee: the amount the sheet says you pay is exactly what the server takes (price × qty + 0.5 % of every fill); the price shown is the last trade', async () => {
    await card(p1);
    const [a0] = wallet('test-1');
    await p1.click('#sxCard [data-trade="buy"]'); await p1.click('#sxTrade [data-ttype="market"]');
    await p1.fill('#sxTrade [data-tin="n"]', '3');
    const shown = Math.round(parseFloat((await p1.textContent('#sxTFoot [data-tsum]')).replace(/\s/g, '').replace(',', '.')) * 100);
    assert.match(await p1.textContent('#sxTFoot'), /Сумма [\d\s]+,\d\d \+ комиссия 0,5% [\d\s]+,\d\d =/);
    await p1.click('#sxTrade [data-tgo]'); await p1.waitForTimeout(1200);
    const [a1] = wallet('test-1');
    assert.equal(a0 - a1, shown, `sheet ${shown} vs server ${a0 - a1} (hundredths)`);
    const last = +sql(`select last from quotes where instrument_id = ${inst}`);
    const big = +(await p1.textContent('#sxCard .big')).replace(/[^\d]/g, '').slice(0, String(last).length);
    assert.equal(big, last, 'the big price is the last trade');
  });

  await check('a refresh patches the screen (nothing is rebuilt) and the yellow spread line keeps its place when orders appear above it', async () => {
    await card(p1);
    await p1.$eval('#sxCardBody', e => { e.scrollTop = Math.max(0, e.scrollTop - 120); });
    const before = await p1.evaluate(() => { window.__ob = document.querySelector('#sxCard .sx-ob'); const sp = document.querySelector('#sxCard .sx-ob .obm'); return sp.getBoundingClientRect().top; });
    assert.match(await p1.$eval('#sxCard .sx-ob .obm', e => getComputedStyle(e).backgroundColor), /255, 212, 59/, 'the spread line is yellow');
    const ask = +sql(`select min(price) from order_book where instrument_id = ${inst} and side = 'sell'`);
    for (const k of [3, 5, 8]) sql(`select place_order(${inst}, 'sell', 'limit', 1, ${ask + k}, '${acc('owner')}')`);   // three new price levels above the spread
    await p1.evaluate(() => window.Stocks.load(true)); await p1.waitForTimeout(700);
    const after = await p1.evaluate(() => document.querySelector('#sxCard .sx-ob .obm').getBoundingClientRect().top);
    assert.ok(Math.abs(after - before) <= 2, `spread line moved ${before} → ${after}`);
    assert.ok(await p1.evaluate(() => window.__ob.isConnected), 'the book element was patched, not replaced');
    sql(`select public.cancel_orders(array_agg(id), '${acc('owner')}') from orders where account_id = '${acc('owner')}' and instrument_id = ${inst} and status = 'open' and qty = 1`);
  });

  await check('pull to refresh reads new orders from the server', async () => {
    sql(`select place_order(${inst}, 'buy', 'limit', 7, ${bookDb('buy')[0][0]}, '${acc('test-5')}')`); // another account, straight on the server
    await p1.evaluate(() => {
      const el = document.querySelector('#sxCardBody'); el.scrollTop = 0;
      const r = el.getBoundingClientRect(), x = r.left + 40, y = r.top + 20, t = yy => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(y)] }));
      for (let i = 1; i <= 10; i++) el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t(y + i * 25)] }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] }));
    });
    await p1.waitForTimeout(800); await tab(p1, 'book');
    assert.deepEqual((await book(p1)).bids.map(x => [x.p, x.s]), bookDb('buy'));
  });

  await check('the server rejects what the account cannot pay or deliver, and the page says why', async () => {
    const t0 = tradesDb();
    await p2.click('#sxCard [data-trade="sell"]'); await p2.click('#sxTrade [data-ttype="limit"]');
    const free = held('test-2')[0] - held('test-2')[1], S = +sql(`select held from quotes where instrument_id = ${inst}`);
    await p2.fill('#sxTrade [data-tin="n"]', String(free + 1));
    assert.equal(await p2.inputValue('#sxTrade [data-tin="n"]'), String(Math.min(free, Math.floor(S * 0.02))), 'more than the free shares is cut to the free shares');
    assert.match(await p2.textContent('#sxTFoot'), /Столько продать нельзя/);
    await p2.click('#sxTrade [data-tclose]');
    let err = ''; try { sql(`select place_order(${inst}, 'buy', 'limit', 100000, 99999, '${acc('test-3')}')`); } catch (e) { err = e.message; }
    assert.match(err, /not enough coins/); assert.equal(tradesDb(), t0);
  });

  // ---------- market maker (the server's 1-second job is played here by mm.process()) ----------
  const tick = () => sql(`select mm.process('test')`);
  const mmOrders = (club = null) => +sql(`select count(*) from orders where account_id = '${acc('mm')}' and status in ('open','partial')${club ? ` and instrument_id = ${club}` : ''}`);
  const po = await open('owner');
  await check('owner switches the market maker on from the admin screen; it quotes all 28 stocks', async () => {
    assert.ok(await po.isVisible('#stocks [data-bot]'), 'the Бот button is there for the owner');
    assert.equal(await p1.locator('#stocks [data-bot]').count(), 0, 'and not for test accounts');
    await po.click('#stocks [data-bot]'); await po.waitForSelector('#sxBot [data-botsw]');
    if (sql('select enabled from mm.config') !== 't') { await po.click('#sxBot [data-botsw]'); await po.waitForTimeout(500); }
    assert.equal(sql('select enabled from mm.config'), 't');
    tick();
    assert.equal(+sql(`select count(distinct instrument_id) from orders where account_id = '${acc('mm')}' and status = 'open'`), 28);
    await po.waitForTimeout(3300);
    assert.equal(await po.locator('#sxBot .mb-club').count(), 28, 'admin lists every stock as a card');
    assert.match(await po.textContent('#sxBot .mb-top'), /Работает/);
  });

  await check('the bot\'s orders are marked «M» in the book', async () => {
    await po.click('#sxBot [data-botclose]');
    await po.evaluate(c => window.Stocks.openCard(c), CLUB); await po.click('#sxCard [data-dtab="book"]');
    await po.evaluate(() => window.Stocks.load(true)); await po.waitForTimeout(300);
    const marked = await po.$$eval('#sxCard .obr', rs => rs.filter(r => r.querySelector('.mmk')).map(r => +r.dataset.p));
    const mmPrices = sql(`select distinct price from orders where account_id = '${acc('mm')}' and instrument_id = ${inst} and status = 'open'`).split('\n').map(Number);
    assert.ok(marked.length > 0 && marked.every(p => mmPrices.includes(p)), `marked ${marked} vs bot ${mmPrices}`);
    await po.click('#sxCard [data-cclose]'); await po.click('#stocks [data-bot]'); await po.waitForSelector('#sxBot [data-botsw]');
  });

  await check('top-3 stocks: the bot quotes a 0.10 % spread (± 1 coin) around P_mid', async () => {
    const r = sql(`select s.p_mid || '|' || (select min(price) from orders o where o.account_id = '${acc('mm')}' and o.instrument_id = s.club_id and side = 'sell' and status = 'open') || '|' || (select max(price) from orders o where o.account_id = '${acc('mm')}' and o.instrument_id = s.club_id and side = 'buy' and status = 'open') from mm.state s where rank = 1`).split('|').map(Number);
    const [mid, ask, bid] = r;
    assert.ok(Math.abs((ask - bid) - mid * 0.001) <= 2, `ask ${ask} bid ${bid} mid ${mid}`);
  });

  await check('bot orders go up one after another: level 1 at once, the next levels 1–6 s later, the protection at 10 / 20 / 30 s', async () => {
    const open = () => +sql(`select count(*) from orders where account_id = '${acc('mm')}' and instrument_id = ${inst} and status in ('open','partial')`);
    sql(`select public.cancel_orders(array_agg(id), '${acc('mm')}') from orders where account_id = '${acc('mm')}' and instrument_id = ${inst} and status in ('open','partial')`);
    sql(`delete from mm.pending where club_id = ${inst}`);
    sql(`select mm.requote(${inst}, 'test', true)`);
    assert.equal(open(), 2, 'only the best buy and sell go up at once');
    const near = sql(`select string_agg(distinct round(extract(epoch from due_at - now()))::text, ',' order by round(extract(epoch from due_at - now()))::text) from mm.pending where club_id = ${inst} and kind = 'near'`).split(',').map(Number).sort((a, b) => a - b);
    const wall = sql(`select string_agg(distinct round(extract(epoch from due_at - now()))::text, ',') from mm.pending where club_id = ${inst} and kind = 'wall'`).split(',').map(Number).sort((a, b) => a - b);
    assert.deepEqual(near, [1, 2, 3, 4, 5, 6]); assert.deepEqual(wall, [10, 20, 30]);
    const waiting = +sql(`select count(*) from mm.pending where club_id = ${inst}`);
    sql(`update mm.pending set due_at = now() - interval '1 second' where club_id = ${inst}`); tick();
    assert.equal(open(), 2 + waiting, 'when their time comes the rest go up');
    assert.equal(+sql(`select count(*) from mm.pending where club_id = ${inst}`), 0);
  });

  await check('a player buys from the bot: within one tick it re-quotes, P_mid goes up, and the bot paid no fee', async () => {
    const m0 = +sql(`select p_mid from mm.state where club_id = ${inst}`), id0 = lastTrade();
    const askMM = +sql(`select min(price) from orders where account_id = '${acc('mm')}' and instrument_id = ${inst} and side = 'sell' and status = 'open'`);
    const below = +sql(`select coalesce(sum(qty - filled), 0) from orders where instrument_id = ${inst} and side = 'sell' and status in ('open','partial') and price <= ${askMM} and account_id <> '${acc('mm')}'`);
    sql(`select place_order(${inst}, 'buy', 'market', ${below + 120}, null, '${acc('test-9')}')`);
    assert.equal(sql(`select count(*) from mm.queue where club_id = ${inst}`), '1', 'the trade queued the stock');
    tick();
    assert.equal(sql(`select count(*) from mm.queue where club_id = ${inst}`), '1', 'the bot waits 0.5 s before answering');
    await p1.waitForTimeout(600); tick();
    const m1 = +sql(`select p_mid from mm.state where club_id = ${inst}`);
    assert.ok(m1 > m0, `P_mid ${m0} → ${m1}`);
    assert.equal(sql(`select detail->>'reason' from mm.log where club_id = ${inst} order by id desc limit 1`), 'trade');
    assert.equal(sql(`select detail->'after'->>'buyer' from mm.log where club_id = ${inst} order by id desc limit 1`), 'test-9', 'the journal names the trade');
    assert.equal(sql(`select count(*) from trades where id > ${id0} and ((seller_id = '${acc('mm')}' and fee_seller <> 0) or (buyer_id = '${acc('mm')}' and fee_buyer <> 0))`), '0');
  });

  await check('reference price table: sorts by any column both ways and filters by league and eurocup', async () => {
    const col = async i => po.$$eval('#sxBot .mb-ov tbody tr', (rs, i) => rs.filter(r => r.children.length > 1).map(r => r.children[i].textContent.trim()), i);
    const num = v => +v.replace(/[^\d,−-]/g, '').replace(',', '.').replace('−', '-');
    await po.click('#sxBot .mb-ov [data-ovsort="ref"]');                 // the table starts by «Опорная» ↓, so this turns it ↑
    let v = (await col(13)).map(num); assert.deepEqual(v, [...v].sort((a, b) => a - b), 'ascending');
    await po.click('#sxBot .mb-ov [data-ovsort="ref"]');
    v = (await col(13)).map(num); assert.deepEqual(v, [...v].sort((a, b) => b - a), 'descending');
    await po.click('#sxBot .mb-ov [data-ovlg="epl"]');
    assert.ok((await col(1)).every(x => x === 'АПЛ'), 'only Premier League');
    await po.click('#sxBot .mb-ov [data-ovec="ucl"]');
    assert.ok((await col(7)).every(x => x.startsWith('ЛЧ')), 'only Champions League clubs');
    await po.click('#sxBot .mb-ov [data-ovlg="all"]'); await po.click('#sxBot .mb-ov [data-ovec="all"]');
    await po.$eval('#sxBot .mb-note', e => e.scrollIntoView()); await po.screenshot({ path: path.join(__dirname, '__screenshots__', 'mm-overview.png') });
    assert.equal(await po.$eval('#sxBot details.mb-note', e => e.open), false, 'the explanation starts folded');
    assert.equal((await col(0)).length, 28);
  });

  await check('journal: each re-quote shows the removed and the placed bot orders; the 3-second refresh keeps the scroll', async () => {
    await po.click('#sxBot [data-bottab="log"]'); await po.waitForTimeout(3300);
    const txt = await po.textContent('#sxBot .mb-list');
    assert.match(txt, /Снято:/); assert.match(txt, /Выставлено сразу:/); assert.match(txt, /Выставит позже:[\s\S]*через \d+ с/);
    assert.ok(await po.locator('#sxBot .mb-log .ord.del i').count() > 0, 'removed orders are listed one by one');
    const sc = '#sxBot .sx-cb.mb';
    await po.$eval(sc, e => { e.scrollTop = 600; }); await po.waitForTimeout(6600);   // at least one full redraw happens in between (none while scrolling)
    const top = await po.$eval(sc, e => e.scrollTop);
    assert.ok(top > 500, `scroll kept after refresh: ${top}`);
    await po.click('#sxBot [data-bottab="clubs"]');
  });

  await check('owner switches it off: every bot order leaves the book', async () => {
    await po.click('#sxBot [data-botsw]'); await po.waitForTimeout(500);
    assert.equal(sql('select enabled from mm.config'), 'f');
    tick();
    assert.equal(mmOrders(), 0);
  });

  await check('player limits while typing: more than allowed is cut to the allowed amount with a note (2 % per order, 3 % per player); a far price is not blocked', async () => {
    const S = +sql(`select held from quotes where instrument_id = ${inst}`), max = Math.floor(S * 0.02), hold = Math.floor(S * 0.03);
    const have = +sql(`select coalesce((select qty from holdings h join accounts a on a.id = h.account_id where a.login = 'test-2' and h.instrument_id = ${inst}), 0)
      + coalesce((select sum(qty - filled) from orders o join accounts a on a.id = o.account_id where a.login = 'test-2' and o.instrument_id = ${inst} and side = 'buy' and status in ('open','partial')), 0)`);
    const allowed = Math.min(max, Math.max(0, hold - have));
    const ref = Math.round(+sql(`select coalesce(p_ref, 0) from mm.state where club_id = ${inst}`) || +sql(`select coalesce(bid, last) from quotes where instrument_id = ${inst}`));
    const t0 = tradesDb(), o0 = +sql('select count(*) from orders');
    await p2.click('#sxCard [data-trade="buy"]'); await p2.click('#sxTrade [data-ttype="limit"]');
    await p2.fill('#sxTrade [data-tin="price"]', String(Math.round(ref * 0.9)));
    await p2.fill('#sxTrade [data-tin="n"]', String(max + 50));
    assert.equal(await p2.inputValue('#sxTrade [data-tin="n"]'), String(allowed), 'the field is cut to what may be bought');
    assert.match(await p2.textContent('#sxTFoot'), /Столько купить нельзя/);
    assert.match(await p2.textContent('#sxTFoot'), allowed === max ? /2% всех акций клуба/ : /3% клуба/);
    await p2.fill('#sxTrade [data-tin="n"]', '1');
    assert.doesNotMatch(await p2.textContent('#sxTFoot'), /Столько купить нельзя/);
    assert.equal(tradesDb(), t0); assert.equal(+sql('select count(*) from orders'), o0, 'nothing was sent');
    // 40 % below the reference price: outside the bot's ±30 % corridor, still accepted (no server price block)
    const far = Math.round(ref * 0.6);
    await p2.fill('#sxTrade [data-tin="n"]', '1'); await p2.fill('#sxTrade [data-tin="price"]', String(far));
    await p2.click('#sxTrade [data-tgo]'); await p2.waitForTimeout(800);
    assert.equal(+sql(`select count(*) from orders o join accounts a on a.id = o.account_id where a.login = 'test-2' and o.instrument_id = ${inst} and o.price = ${far} and o.status = 'open'`), 1, 'far order is open on the server');
    sql(`select public.cancel_orders(array_agg(o.id), (select id from accounts where login = 'test-2')) from orders o join accounts a on a.id = o.account_id where a.login = 'test-2' and o.instrument_id = ${inst} and o.price = ${far} and o.status = 'open'`);
    if (await p2.$('#sxTrade.show [data-tclose]')) await p2.click('#sxTrade [data-tclose]');
  });

  await check('the star saves the stock to the server watchlist and removes it', async () => {
    const n = () => +sql(`select count(*) from watchlist w join accounts a on a.id = w.account_id where a.login = 'test-2' and w.instrument_id = ${inst}`);
    const was = n();
    await p2.click('#sxCard [data-watch]'); await p2.waitForTimeout(600);
    assert.equal(n(), was ? 0 : 1);
    await p2.click('#sxCard [data-watch]'); await p2.waitForTimeout(600);
    assert.equal(n(), was);
  });

  await check('server books balance: wallets = ledger, reserved = open sells, locked = open buys, money and shares conserved', async () => {
    assert.equal(sql(`select count(*) from wallets w where (select coalesce(sum(delta_available),0) from ledger l where l.account_id=w.account_id)<>w.available or (select coalesce(sum(delta_locked),0) from ledger l where l.account_id=w.account_id)<>w.locked`), '0');
    assert.equal(sql(`select count(*) from holdings h where reserved <> coalesce((select sum(qty-filled) from orders o where o.account_id=h.account_id and o.instrument_id=h.instrument_id and o.side='sell' and o.type='limit' and o.status in ('open','partial')),0)`), '0');
    assert.equal(sql(`select count(*) from wallets where locked <> coalesce((select sum(locked) from orders o where o.account_id=wallets.account_id and status in ('open','partial')),0)`), '0');
    assert.equal(sql('select sum(available + locked) from wallets'), MONEY);
    assert.equal(sql('select sum(qty) from holdings'), '558309');
  });

  await check('no script errors', async () => assert.deepEqual(errors, []));

  await browser.close(); srv.close(); await api.stop();
  for (const [s, n, m] of results) console.log(`${s === 'ok' ? '✓' : '✗'} ${n}${m ? ` — ${m}` : ''}`);
  const bad = results.filter(r => r[0] !== 'ok').length;
  console.log(`\n${results.length - bad}/${results.length} server market checks passed`);
  process.exit(bad ? 1 : 0);
})();
