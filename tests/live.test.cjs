// LIVE check against the real market server (Supabase). Two browser pages as two test accounts trade through the UI;
// every step measures how fast the OTHER page shows the change (socket → re-read → redraw).
// Run: npm run test:live   (needs network access to amlgbsztwdfilmcrqsoz.supabase.co and cdn.jsdelivr.net)
// It trades small amounts as test-21 / test-22 and cancels every order it placed.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.join(__dirname, '..', 'prototype', 'tournaments');
const CLUB = process.env.LIVE_CLUB || 'Barcelona';
const A = process.env.LIVE_A || 'test-21', B = process.env.LIVE_B || 'test-22';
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
const results = [], timings = [];
async function check(name, fn) { try { await fn(); results.push(['ok', name]); } catch (e) { results.push(['FAIL', name, e.message.split('\n')[0]]); } }

(async () => {
  const srv = await serve(), browser = await chromium.launch(), errors = [];
  async function open(login) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript(l => { try { localStorage.setItem('bofp-account', l); } catch (e) { /* */ } }, login);
    const page = await ctx.newPage(); page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(`${login}: ${e.message}`));
    page.on('dialog', d => d.accept());
    await page.goto(`http://localhost:${srv.address().port}/?notour`);
    await page.waitForFunction(() => window.Stocks);
    await page.click('#tabbar [data-tab="wallet"]');
    await page.waitForFunction(() => window.Stocks.status() === 'live', null, { timeout: 20000 });
    await page.evaluate(c => window.Stocks.openCard(c), CLUB);
    await page.click('#sxCard [data-dtab="book"]');
    await page.waitForSelector('#sxCard .sx-ob .obr');
    return page;
  }
  const book = p => p.evaluate(() => {
    const rd = r => ({ p: +r.dataset.p, s: +r.dataset.s, mine: r.classList.contains('mine') });
    const sp = document.querySelector('#sxCard .sx-ob .obm');
    return { asks: [...document.querySelectorAll('#sxCard .sx-ob .obr.a')].map(rd).reverse(), bids: [...document.querySelectorAll('#sxCard .sx-ob .obr.b')].map(rd), spread: sp ? +sp.textContent.split('·')[0].replace(/\D/g, '') : NaN };
  });
  // time until fn(book) is true on the page, polling the DOM every 20 ms
  const until = async (p, label, fn, limit = 8000) => {
    const t0 = Date.now();
    for (;;) {
      const b = await book(p);
      if (fn(b)) { const ms = Date.now() - t0; timings.push([label, ms]); return { b, ms }; }
      if (Date.now() - t0 > limit) throw new Error(`${label}: not seen after ${limit} ms`);
      await p.waitForTimeout(20);
    }
  };
  const trade = async (p, side, type, n, price) => {
    await p.click(`#sxCard [data-trade="${side}"]`);
    if (type === 'limit') await p.click('#sxTrade [data-ttype="limit"]');
    await p.fill('#sxTrade [data-tin="n"]', String(n));
    if (price != null) await p.fill('#sxTrade [data-tin="price"]', String(price));
    const t = Date.now();
    await p.click('#sxTrade [data-tgo]');
    await p.waitForFunction(() => !document.querySelector('#sxTrade').classList.contains('show'));
    await p.click('#sxCard [data-dtab="book"]').catch(() => {});
    return t;
  };

  const pa = await open(A), pb = await open(B);

  await check('both pages are on the live server with the socket connected («онлайн»)', async () => {
    for (const p of [pa, pb]) assert.match(await p.textContent('#stocks .sx-banner'), /Сервер · онлайн/);
  });

  await check('the book has buy and sell orders, and the spread shown = best ask − best bid', async () => {
    const b = await book(pa);
    assert.ok(b.asks.length > 0 && b.bids.length > 0, `asks ${b.asks.length}, bids ${b.bids.length}`);
    assert.equal(b.spread, b.asks[0].p - b.bids[0].p);
  });

  let buyPrice, sellPrice;
  await check(`${A} places a buy limit inside the spread → ${B} sees the new best bid and the new spread`, async () => {
    const b0 = await book(pa); assert.ok(b0.asks[0].p - b0.bids[0].p >= 2, `spread too tight to test: ${b0.bids[0].p}…${b0.asks[0].p}`);
    buyPrice = b0.bids[0].p + 1;
    await trade(pa, 'buy', 'limit', 2, buyPrice);
    const { b } = await until(pb, 'buy limit → other page', x => x.bids[0] && x.bids[0].p === buyPrice);
    assert.equal(b.spread, b.asks[0].p - buyPrice, 'spread follows the new best bid');
    const own = await until(pa, 'buy limit → own page', x => x.bids[0] && x.bids[0].p === buyPrice && x.bids[0].mine);
    assert.ok(own.b.bids[0].mine);
  });

  await check(`${A} places a sell limit inside the spread → ${B} sees the new best ask and the new spread`, async () => {
    const b0 = await book(pa); sellPrice = b0.asks[0].p - 1;
    if (sellPrice <= b0.bids[0].p) throw new Error('no room inside the spread');
    // sell needs shares: buy 2 at market first
    await trade(pa, 'buy', 'market', 2);
    await pa.waitForTimeout(800);
    const b1 = await book(pa); sellPrice = Math.max(b1.bids[0].p + 1, b1.asks[0].p - 1);
    await trade(pa, 'sell', 'limit', 2, sellPrice);
    const { b } = await until(pb, 'sell limit → other page', x => x.asks[0] && x.asks[0].p === sellPrice);
    assert.equal(b.spread, sellPrice - b.bids[0].p);
  });

  await check(`${B} buys 1 at market from the best ask → both pages show 1 share less there`, async () => {
    const b0 = await book(pb), top = b0.asks[0];
    await trade(pb, 'buy', 'market', 1);
    await until(pa, 'market buy → other page', x => { const l = x.asks.find(a => a.p === top.p); return top.s === 1 ? !l : l && l.s === top.s - 1; });
  });

  await check(`${B} sells 1 at market to the best bid → both pages show it`, async () => {
    const b0 = await book(pb), top = b0.bids[0];
    await trade(pb, 'sell', 'market', 1);
    await until(pa, 'market sell → other page', x => { const l = x.bids.find(a => a.p === top.p); return top.s === 1 ? !l : l && l.s === top.s - 1; });
  });

  await check(`${A} cancels its orders → ${B} sees them leave the book`, async () => {
    await pa.click('#sxCard [data-dtab="orders"]');
    const ids = await pa.$$eval('#sxCard .sx-ord.active', els => els.map(e => +e.dataset.ord));
    for (const id of ids) { await pa.evaluate(i => window.Stocks.openOrder(i), id); await pa.click('#sxOrder [data-ocancel]'); await pa.waitForTimeout(300); await pa.click('#sxOrder [data-oclose]'); }
    await until(pb, 'cancel → other page', x => !x.bids.some(l => l.p === buyPrice && l.s <= 2) && !x.asks.some(l => l.p === sellPrice && l.s <= 2));
  });

  await check('no script errors', async () => assert.deepEqual(errors, []));
  await browser.close(); srv.close();
  for (const [s, n, m] of results) console.log(`${s === 'ok' ? '✓' : '✗'} ${n}${m ? ` — ${m}` : ''}`);
  console.log('\nHow fast the change appears:'); for (const [l, ms] of timings) console.log(`  ${l}: ${ms} ms`);
  const bad = results.filter(r => r[0] !== 'ok').length;
  console.log(`\n${results.length - bad}/${results.length} live checks passed`);
  process.exit(bad ? 1 : 0);
})();
