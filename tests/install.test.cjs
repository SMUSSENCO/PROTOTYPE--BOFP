// «Установить приложение»: the site served like GitHub Pages (repo root + loader) on an Android phone and an iPhone.
// Run: node tests/install.test.cjs
const { chromium, devices } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp' };
let passed = 0, failed = 0;
const check = async (name, fn) => { try { await fn(); passed++; console.log('✓ ' + name); } catch (e) { failed++; console.log('✗ ' + name + ' — ' + e.message.split('\n')[0]); } };

(async () => {
  const srv = http.createServer((req, rsp) => {
    let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/PROTOTYPE--BOFP/, ''); if (p === '/' || p === '') p = '/index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end(); }
    rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(rsp);
  }).listen(0);
  const base = `http://localhost:${srv.address().port}/PROTOTYPE--BOFP/`;
  const b = await chromium.launch();

  await check('the manifest is valid: name, standalone, start url, 192 and 512 icons that load', async () => {
    const c = await b.newContext(); const p = await c.newPage();
    await p.goto(base + '?notour&demo'); await p.waitForTimeout(800);
    const href = await p.$eval('link[rel=manifest]', l => l.href);
    assert.equal(href, base + 'manifest.webmanifest');
    const m = await (await p.request.get(href)).json();
    assert.equal(m.display, 'standalone'); assert.equal(m.short_name, 'BofP'); assert.equal(new URL(m.start_url, href).href, base);
    for (const s of ['192x192', '512x512']) {
      const ic = m.icons.find(i => i.sizes === s); assert.ok(ic, s);
      assert.equal((await p.request.get(new URL(ic.src, href).href)).status(), 200);
    }
    assert.equal((await p.request.get(await p.$eval('link[rel=apple-touch-icon]', l => l.href))).status(), 200, 'iPhone icon');
    await c.close();
  });

  await check('Android: the service worker runs; the bar offers «Установить» and the button opens the system dialog', async () => {
    const c = await b.newContext({ ...devices['Pixel 7'] }); const p = await c.newPage();
    await p.goto(base + '?notour&demo');
    await p.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true), null, { timeout: 8000 });
    assert.ok(await p.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), 'service worker registered');
    // Chrome fires «beforeinstallprompt» when the site is installable; here it is played with a stand-in
    await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
    await p.waitForSelector('#installBar:not([hidden])', { timeout: 4000 });
    assert.match(await p.textContent('#installBar'), /BofP на главный экран[\s\S]*Установить/);
    await p.click('#installBar [data-install]'); await p.waitForTimeout(200);
    assert.equal(await p.evaluate(() => window.__prompted), true, 'the system install dialog was asked for');
    assert.ok(await p.$eval('#installBar', e => e.hidden), 'installed: the bar goes away');
    await c.close();
  });

  await check('iPhone: the button shows the Safari steps «Поделиться → На экран «Домой» → Добавить»', async () => {
    const c = await b.newContext({ ...devices['iPhone 14'] }); const p = await c.newPage();
    await p.goto(base + '?notour&demo');
    await p.waitForSelector('#installBar:not([hidden])', { timeout: 5000 });
    await p.click('#installBar [data-install]');
    const t = await p.textContent('#installSheet');
    assert.match(t, /Поделиться[\s\S]*На экран «Домой»[\s\S]*Добавить/);
    await p.click('#installSheet [data-install-close]');
    assert.ok(await p.$eval('#installSheet', e => e.hidden));
    // the bar is offered once: the next visit does not show it; the account sheet keeps the button
    await p.reload(); await p.waitForTimeout(2200);
    assert.ok(!(await p.$('#installBar:not([hidden])')), 'not shown on the next visit');
    assert.match(await p.evaluate(() => window.Install.row()), /Установить приложение/, 'the account sheet still offers it');
    await c.close();
  });

  await check('Telegram on Android: the steps say to open the page in Chrome first', async () => {
    const d = devices['Pixel 7'];
    const c = await b.newContext({ ...d, userAgent: d.userAgent.replace(')', '; wv)') + ' Telegram-Android/11.0' }); const p = await c.newPage();
    await p.goto(base + '?notour&demo'); await p.waitForSelector('#installBar:not([hidden])', { timeout: 5000 });
    await p.click('#installBar [data-install]');
    assert.match(await p.textContent('#installSheet'), /Открыть в браузере[\s\S]*Установить приложение/);
    await c.close();
  });

  await check('opened as the installed app: nothing is offered', async () => {
    const c = await b.newContext({ ...devices['iPhone 14'] }); const p = await c.newPage();
    await p.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    await p.goto(base + '?notour&demo'); await p.waitForTimeout(2200);
    assert.ok(!(await p.$('#installBar:not([hidden])')));
    await c.close();
  });

  await b.close(); srv.close();
  console.log(`\n${passed}/${passed + failed} install checks passed`); process.exit(failed ? 1 : 0);
})();
