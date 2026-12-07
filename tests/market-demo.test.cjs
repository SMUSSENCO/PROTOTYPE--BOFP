// Demo engine checker (?demo, no server): places orders through the UI and checks the order book, the spread,
// your marked orders, cancelling, typed price/quantity and pull to refresh. Run: npm run test:market-demo
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.join(__dirname, '..', 'prototype', 'tournaments');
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
const num = s => +String(s).replace(/[^\d]/g, '');

(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(4000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`http://localhost:${srv.address().port}/?notour&demo`);
  await page.waitForFunction(() => window.Stocks);
  await page.click('#tabbar [data-tab="wallet"]');

  // the book as the screen shows it: asks (best first), bids (best first), spread line, your marks
  const book = () => page.evaluate(() => {
    const rd = r => ({ p: +r.dataset.p, s: +r.dataset.s, sum: +r.dataset.sum, mine: r.classList.contains('mine'), tag: (r.querySelector('em') || {}).textContent || '',
      shown: [...r.querySelectorAll('span')].map(e => e.firstChild ? e.firstChild.textContent.replace(/\D/g, '') : '') });
    const asks = [...document.querySelectorAll('#sxCard .sx-ob .obr.a')].map(rd).reverse();
    const bids = [...document.querySelectorAll('#sxCard .sx-ob .obr.b')].map(rd);
    return { asks, bids, spread: document.querySelector('#sxCard .sx-ob .obm').textContent };
  });
  const trade = async (side, type, n, price) => {
    await page.click(`#sxCard [data-trade="${side}"]`);
    if (type === 'limit') await page.click('#sxTrade [data-ttype="limit"]');
    await page.fill('#sxTrade [data-tin="n"]', String(n));
    if (price != null) await page.fill('#sxTrade [data-tin="price"]', String(price));
    await page.click('#sxTrade [data-tgo]');
    await page.waitForTimeout(100);
  };
  const tab = t => page.click(`#sxCard [data-dtab="${t}"]`);
  const CLUB = 'Барселона'; // you hold 388 shares of it

  await check('a stock opens on the order book tab', async () => {
    await page.evaluate(c => window.Stocks.openCard(c), CLUB);
    assert.equal(await page.getAttribute('#sxCard [data-dtab="book"]', 'aria-selected'), 'true');
    assert.ok(await page.isVisible('#sxCard .sx-ob'));
  });

  await check('trades tab: the list fills the lower part and scrolls with it (no small inner box), so scrolling up does not refresh', async () => {
    await tab('trades');
    const r = await page.evaluate(() => {
      const l = document.querySelector('#sxCard .sx-trades .trl'), pane = document.querySelector('#sxCardBody');
      return { inner: l.scrollHeight - l.clientHeight, paneScroll: pane.scrollHeight - pane.clientHeight, rows: l.children.length };
    });
    assert.equal(r.inner, 0, 'the trade list has no scroll of its own');
    assert.ok(r.rows >= 30 && r.paneScroll > 0, `rows ${r.rows}, pane scrolls ${r.paneScroll}`);
    await tab('book');
  });

  await check('market order: more than the book holds is cut to the book, and a big move of the price is warned about', async () => {
    await page.click('#sxCard [data-trade="sell"]'); await page.waitForTimeout(400);
    await page.fill('#sxTrade [data-tin="n"]', '999999');
    const n = +(await page.inputValue('#sxTrade [data-tin="n"]'));
    const foot = await page.textContent('#sxTFoot');
    assert.ok(n > 0 && n < 999999, `cut to ${n}`);
    assert.match(foot, /Столько продать нельзя/);
    assert.match(foot, /В стакане сейчас только \d+ акц\. на покупку/);
    await page.fill('#sxTrade [data-tin="n"]', String(n));
    if (/Внимание: цена сдвинется/.test(await page.textContent('#sxTFoot'))) assert.match(await page.textContent('#sxTFoot'), /средняя \d/);
    await page.click('#sxTrade [data-tclose]'); await page.waitForTimeout(450);
  });

  await check('a sheet follows the finger: dragged down it closes', async () => {
    await page.click('#sxCard [data-trade="buy"]'); await page.waitForTimeout(450);
    assert.ok(await page.evaluate(() => document.querySelector('#sxTrade').classList.contains('show')));
    await page.evaluate(() => {
      const el = document.querySelector('#sxTrade .sx-mh'), r = el.getBoundingClientRect();
      const t = y => new Touch({ identifier: 1, target: el, clientX: r.left + 60, clientY: y });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(r.top + 10)] }));
      for (let i = 1; i <= 12; i++) el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t(r.top + 10 + i * 25)] }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] }));
    });
    await page.waitForTimeout(450);
    assert.ok(!(await page.evaluate(() => document.querySelector('#sxTrade').classList.contains('show'))), 'the sheet closed');
  });

  await check('no paying with activity tokens in the trade sheet', async () => {
    await page.click('#sxCard [data-trade="buy"]');
    assert.equal(await page.locator('#sxTrade [data-pay]').count(), 0);
    assert.ok(!(await page.textContent('#sxTrade')).includes('Жетон'));
    await page.click('#sxTrade [data-tclose]');
  });

  await check('quantity and limit price can be typed; only digits are kept', async () => {
    await page.click('#sxCard [data-trade="sell"]');
    await page.click('#sxTrade [data-ttype="limit"]');
    await page.fill('#sxTrade [data-tin="price"]', '15a0 7');
    assert.equal(await page.inputValue('#sxTrade [data-tin="price"]'), '1507');
    await page.fill('#sxTrade [data-tin="n"]', '3');
    assert.ok((await page.textContent('#sxTrade [data-tgo]')).includes('3 акц.'));
    await page.click('#sxTrade [data-tp="1"]');
    assert.equal(await page.inputValue('#sxTrade [data-tin="price"]'), '1508', 'price step is 1 coin');
    await page.click('#sxTrade [data-tclose]');
  });

  await check('market sell of 1 share takes 1 from the best bid; the trade is listed', async () => {
    await tab('book'); const b0 = await book();
    await trade('sell', 'market', 1);
    await tab('book'); const b1 = await book();
    const was = b0.bids[0];
    const now = b1.bids.find(x => x.p === was.p);
    if (was.s === 1) assert.ok(!now, 'emptied level disappears'); else assert.equal(now.s, was.s - 1);
    await tab('trades');
    const first = await page.textContent('#sxCard .trr');
    assert.ok(first.includes(was.p.toLocaleString('ru-RU').replace(/\s/g, ' ')) || num(first).toString().endsWith(String(was.p)), first);
  });

  let ask0, bid0;
  await check('a sell limit inside the spread becomes the best ask, is marked, and the spread narrows', async () => {
    await tab('book'); const b0 = await book();
    ask0 = b0.asks[0].p; bid0 = b0.bids[0].p;
    assert.ok(ask0 - bid0 >= 2, `spread is wide enough to test (${bid0}…${ask0})`);
    const p = ask0 - 1;
    await trade('sell', 'limit', 2, p);
    await tab('book'); const b1 = await book();
    assert.equal(b1.asks[0].p, p); assert.equal(b1.asks[0].s, 2);
    assert.ok(b1.asks[0].mine && b1.asks[0].tag === '2', 'your order is tagged');
    assert.equal(num(b1.spread.split('·')[0]), p - bid0, b1.spread);
  });

  await check('a buy limit inside the spread becomes the best bid and narrows the spread again', async () => {
    const b0 = await book(); const p = b0.bids[0].p + 1;
    if (p >= b0.asks[0].p) return; // spread is already 1 coin
    await trade('buy', 'limit', 4, p);
    await tab('book'); const b1 = await book();
    assert.equal(b1.bids[0].p, p); assert.ok(b1.bids[0].mine);
    assert.equal(num(b1.spread.split('·')[0]), b1.asks[0].p - p);
  });

  await check('a crossing buy limit trades at once against the ask (self-trade allowed)', async () => {
    const b0 = await book(), a = b0.asks[0];
    await trade('buy', 'limit', 1, a.p);
    await tab('book'); const b1 = await book();
    const lv = b1.asks.find(x => x.p === a.p);
    if (a.s === 1) assert.ok(!lv); else assert.equal(lv.s, a.s - 1);
  });

  await check('your open orders are listed and can be cancelled; the book drops them and the spread widens back', async () => {
    await tab('orders');
    const ids = await page.$$eval('#sxCard .sx-ord', els => els.filter(e => e.classList.contains('active')).map(e => +e.dataset.ord));
    assert.ok(ids.length >= 1, 'open orders shown on the stock');
    for (const id of ids) {
      await page.evaluate(i => window.Stocks.openOrder(i), id);
      await page.click('#sxOrder [data-ocancel]');
      await page.click('#sxOrder [data-oclose]');
    }
    await tab('book'); const b = await book();
    assert.ok(!b.asks.concat(b.bids).some(x => x.mine), 'no marked levels after cancelling');
    assert.equal(b.asks[0].p, ask0); assert.equal(b.bids[0].p, bid0);
  });

  await check('a market buy bigger than the best ask walks to the next levels', async () => {
    const b0 = await book(), n = b0.asks[0].s + 1;
    await trade('buy', 'market', n);
    await tab('book'); const b1 = await book();
    assert.equal(b1.asks[0].p, b0.asks[1].p); assert.equal(b1.asks[0].s, b0.asks[1].s - 1);
  });

  await check('pull down from the top refreshes the screen', async () => {
    const pulled = page.evaluate(() => new Promise(res => {
      document.addEventListener('bofp:refresh', () => res(true), { once: true }); setTimeout(() => res(false), 2000);
    }));
    await page.evaluate(() => {
      const el = document.querySelector('#sxCardBody'); el.scrollTop = 0;
      const r = el.getBoundingClientRect(), x = r.left + 40, y = r.top + 20;
      const t = yy => new Touch({ identifier: 1, target: el, clientX: x, clientY: yy });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(y)] }));
      for (let i = 1; i <= 10; i++) el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t(y + i * 25)] }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [] }));
    });
    assert.ok(await pulled, 'refresh event fired');
    assert.ok((await page.textContent('body')).includes('Котировки обновлены'));
  });

  await check('book columns: Всего = price × volume, Сумма adds volumes up from the best price on each side', async () => {
    await tab('book'); const b = await book();
    for (const side of [b.asks, b.bids]) {
      let t = 0;
      for (const x of side) {
        t += x.s; assert.equal(x.sum, t, `running sum at ${x.p}`);
        assert.deepEqual(x.shown.map(Number), [x.p * x.s, x.p, x.s, x.sum], `cells at ${x.p}`);
      }
    }
    assert.deepEqual(await page.$$eval('#sxCard .sx-ob .obh span', e => e.map(x => x.textContent)), ['Всего', 'Цена', 'Объём', 'Сумма']);
  });

  await check('your order shows as a pill with your quantity next to the level volume and opens the order', async () => {
    const b0 = await book(); const p = b0.bids[0].p - 2;
    await trade('buy', 'limit', 3, p);
    await tab('book'); const lv = (await book()).bids.find(x => x.p === p);
    assert.ok(lv && lv.mine && lv.tag === '3', JSON.stringify(lv));
    await page.click(`#sxCard .obr.mine[data-p="${p}"] em`);
    assert.match(await page.textContent('#sxOrder'), /Покупка[\s\S]*3/);
    await page.click('#sxOrder [data-ocancel]'); await page.click('#sxOrder [data-oclose]');
  });

  await check('no script errors', async () => assert.deepEqual(errors, []));

  await browser.close(); srv.close();
  for (const [s, n, m] of results) console.log(`${s === 'ok' ? '✓' : '✗'} ${n}${m ? ` — ${m}` : ''}`);
  const bad = results.filter(r => r[0] !== 'ok').length;
  console.log(`\n${results.length - bad}/${results.length} market checks passed`);
  process.exit(bad ? 1 : 0);
})();
