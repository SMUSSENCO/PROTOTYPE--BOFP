// Visual + behaviour checks for prototype/tournaments. Run: npm test
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const ROOT = path.join(__dirname, '..', 'prototype', 'tournaments');
const SHOTS = path.join(__dirname, '__screenshots__');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
// same wrapper the artifact host adds around the page
const wrap = body => `<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"></head><body>${body}</body></html>`;

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const f = path.join(ROOT, p);
      if (!f.startsWith(ROOT) || !fs.existsSync(f)) { rsp.writeHead(404); return rsp.end(); }
      let body = fs.readFileSync(f);
      if (p === '/index.html') body = wrap(body.toString());
      rsp.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
      rsp.end(body);
    }).listen(0, () => res(srv));
  });
}

const results = [];
async function check(name, fn) {
  try { await fn(); results.push(['ok', name]); } catch (e) { results.push(['FAIL', name, e.message.trim().split('\n').slice(0, 6).join(' ¶ ')]); }
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = await serve();
  const url = `http://localhost:${srv.address().port}/`;
  const browser = await chromium.launch();

  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    const tag = `${vp.width}`;
    const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 2, reducedMotion: 'reduce', ignoreHTTPSErrors: true, colorScheme: 'dark' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    // only our own files count; third-party font hosts can be unreachable in sandboxes
    page.on('console', m => m.type() === 'error' && (m.location().url || '').startsWith(url) && errors.push(m.text()));
    page.on('requestfailed', r => r.url().startsWith(url) && errors.push(`${r.url()} ${r.failure().errorText}`));
    page.on('response', r => r.url().startsWith(url) && r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
    await page.goto(url + '?notour&demo');
    await page.waitForSelector('.t');
    await page.evaluate(() => document.fonts.ready);
    const box = sel => page.locator(sel).first().boundingBox();
    const ACCENT = 'rgb(255, 210, 63)';
    const day = async d => { await page.locator(`.day[data-day="${d}"]`).click(); await page.waitForTimeout(150); };

    await check(`[${tag}] no console errors or missing files`, async () => assert.deepEqual(errors, [], errors.join(' | ')));

    await check(`[${tag}] page never scrolls sideways`, async () => {
      const o = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth, document.querySelector('.scroll').scrollWidth, document.querySelector('.scroll').clientWidth]);
      assert.ok(o[0] <= o[1] && o[2] <= o[3], JSON.stringify(o));
    });

    await check(`[${tag}] header: catalog + search left, balance with coin + profile right, no title`, async () => {
      const c = await box('#catalogBtn'), s = await box('#searchBtn'), b = await box('.balance'), p = await box('#profileBtn');
      assert.ok(c.x < 24 && s.x > c.x && s.x < vp.width / 2, 'left group');
      assert.ok(Math.abs(p.x + p.width - (vp.width - 16)) < 2 && b.x + b.width < p.x, 'right group');
      assert.equal(await page.locator('.header h1').count(), 0, 'screen title must be gone');
      assert.match(await page.locator('.balance img').getAttribute('src'), /coin\.webp$/);
    });

    await check(`[${tag}] tab bar: portfolio instead of profile, no badges`, async () => {
      const labels = await page.locator('.tab').evaluateAll(t => t.map(x => x.getAttribute('aria-label')));
      assert.deepEqual(labels, ['Активность', 'Новости', 'Турниры', 'Портфель', 'Меню']);
      assert.equal(await page.locator('.tabbar .bd').count(), 0);
    });

    await check(`[${tag}] calendar: glass tile under the day, slides on select`, async () => {
      assert.equal(await page.locator('.day').count(), 15);
      const pad = await box('#pad'), t = await box('.day.today');
      assert.ok(Math.abs(pad.x - t.x) < 1);
      assert.ok(Math.abs(t.x + t.width / 2 - vp.width / 2) < 4, 'today not centred');
      await day('2024-08-22'); await page.waitForTimeout(450);
      assert.ok(Math.abs((await box('#pad')).x - (await box('.day[data-day="2024-08-22"]')).x) < 1, 'pad did not follow');
      await day('2024-08-21'); await page.waitForTimeout(450);
    });

    await check(`[${tag}] frames: thin glowing line, game icon + count on top, gavel (+count) below`, async () => {
      const sw = await page.locator('.frame .base').first().evaluate(e => parseFloat(getComputedStyle(e).strokeWidth));
      assert.ok(sw <= 1.8, `stroke ${sw}`);
      assert.match(await page.locator('.frame').first().evaluate(e => getComputedStyle(e).animationName), /breathe|none/);
      assert.equal(await page.locator('.day[data-day="2024-08-24"] .top-b svg').count(), 1, 'game icon missing');
      const d26 = page.locator('.day[data-day="2024-08-26"]');
      assert.equal(await d26.locator('.frame').count(), 1, 'auction day must be framed');
      assert.equal(await d26.locator('.bot-b svg').count(), 1, 'gavel missing');
      assert.equal((await d26.locator('.bot-b').innerText()).trim(), '', 'single auction shows no number');
      assert.equal(await page.locator('.day.alert .runner').count(), 1);
      assert.equal(await page.locator('.day.past .frame').count(), 0);
    });

    await check(`[${tag}] sport chips filter the list`, async () => {
      const tennis = page.locator('[data-sport="tennis"]');
      assert.ok(await page.locator('.t[data-id^="atp-"], .t[data-id^="wta-"]').count() > 0, 'no tennis events');
      assert.ok(await page.locator('.t[data-id="atp-us-open-2024"] .t-tr .new').count() === 1, 'new tennis event without the NEW badge');
      assert.equal(await page.locator('.t[data-id="atp-cincinnati-2024"] .new').count(), 0, 'old event marked NEW');
      await tennis.click();
      assert.equal(await tennis.getAttribute('aria-pressed'), 'false');
      assert.equal(await page.locator('.t[data-id^="atp-"], .t[data-id^="wta-"]').count(), 0, 'tennis still listed');
      await page.locator('[data-sport="foot"]').click();
      assert.match(await page.locator('.empty').innerText(), /вид спорта/);
      await page.locator('[data-sport="foot"]').click(); await tennis.click();
      const b = await box('[data-sport="foot"]');
      assert.ok(b.height <= 36 && b.height >= 30, `chip ${b.height}`);
      assert.equal((await page.locator('#sports').innerText()).trim(), '', 'chips must be icons only');
    });

    await check(`[${tag}] card row: one-line title, centred pastel chip, count + red live box without slash`, async () => {
      for (const el of await page.locator('.t-title').all()) { const b = await el.boundingBox(); if (b) assert.ok(b.height < 22, 'title wraps'); }
      const ucl = page.locator('.t[data-id="ucl"]');
      const head = await ucl.locator('.t-head').boundingBox(), a = await ucl.locator('.t-act .act').boundingBox();
      assert.ok(Math.abs(a.y + a.height / 2 - (head.y + head.height / 2)) < 2);
      const txt = await ucl.locator('.t-act .act').innerText();
      assert.match(txt, /Прогноз[\s\S]*\d{2}:\d{2}:\d{2}/i); assert.doesNotMatch(txt, /\+/);
      assert.match(await ucl.locator('.act.predict').evaluate(e => getComputedStyle(e).backgroundImage), /gradient/, 'button is not raised');
      assert.match(await page.locator('.balance').innerText(), /10,4 М/);
      const rail = (await ucl.locator('.t-rail .cnt-wrap').innerText()).replace(/\s/g, '');
      assert.match(rail, /^\d+\d$/); assert.doesNotMatch(rail, /\//);
      assert.ok((await ucl.locator('.t-rail').boundingBox()).width <= 54.5);
      for (const r of await page.locator('.t:not(.alarm) .t-rail').all()) { const b = await r.boundingBox(); if (b) assert.ok(Math.abs(b.x + 54 - vp.width) < 1.5, 'rail misaligned'); }
    });

    await check(`[${tag}] domestic leagues show a square flag as their icon`, async () => {
      await day('2024-08-17');
      const f = page.locator('.t[data-id="epl"] .t-icon .flag-sq');
      assert.equal(await f.count(), 1);
      const b = await f.boundingBox();
      assert.ok(Math.abs(b.width - b.height) < 1, 'flag is not square');
      assert.equal(await page.locator('.t[data-id="ucl"] .flag-sq').count(), 0, 'UEFA cups keep their own icon');
      await day('2024-08-21');
    });

    await check(`[${tag}] every open prediction still has time left`, async () => {
      for (const t of await page.locator('.act.predict .tm').allInnerTexts()) assert.notEqual(t.trim(), '00:00:00');
    });

    await check(`[${tag}] missed pick today: chip + yellow card next to my team`, async () => {
      const bcl = page.locator('.t[data-id="bcl"]');
      assert.doesNotMatch(await page.locator('#list').innerText(), /Пропуск/);
      assert.equal(await bcl.locator('.t-act .act').count(), 0);
      assert.match(await page.locator('.t[data-id="g5"] .act.picked').innerText(), /Прогноз сделан/);
      assert.equal(await bcl.locator('.t-head img[src*="card-"]').count(), 0, 'cards belong inside the expanded tournament only');
      await bcl.locator('[data-rail]').click(); await page.waitForTimeout(450);
      const me = bcl.locator('.m.me');
      assert.equal(await me.locator('img[src$="card-yellow.webp"]').count(), 1);
      const buffRows = await bcl.locator('.m-team .bf:not(.card)').evaluateAll(b => b.map(x => x.closest('.m').classList.contains('live')));
      assert.ok(buffRows.length > 0, 'no buffs in live BofP matches');
      assert.ok(buffRows.every(Boolean), 'buffs outside live matches');
      assert.equal(await bcl.locator('.m.done .m-time').first().innerText().catch(() => ''), '', 'finished match must show nothing');
      assert.equal(await bcl.locator('.sw').count(), 0, 'BofP card must not have the switch');
      assert.ok(await bcl.locator('.crest-img.team').count() > 5, 'BofP team avatars missing');
      await bcl.locator('[data-rail]').click(); await page.waitForTimeout(400);
    });

    await check(`[${tag}] real tournament: switch row, moving timeline, time column instead of star`, async () => {
      const ucl = page.locator('.t[data-id="ucl"]');
      await ucl.locator('[data-rail]').click(); await page.waitForTimeout(450);
      assert.equal(await ucl.locator('.m-star').count(), 0, 'star must be gone');
      const live = ucl.locator('.m.live').first();
      assert.match(await live.locator('.m-time').innerText(), /\d+'|Пер\./);
      assert.equal(await live.locator('.m-sc').evaluate(e => getComputedStyle(e).color), 'rgb(255, 94, 77)');
      assert.match(await ucl.locator('.m.sched .m-time').first().innerText(), /^\d{2}:\d{2}$/);
      const fill = await ucl.locator('.tl-fill').boundingBox(), nodes = await ucl.locator('.tl-node').evaluateAll(n => n.map(x => x.getBoundingClientRect().x + 15));
      const cx = fill.x + fill.width;
      assert.ok(cx > nodes[3] - 1 && cx < nodes[4], `the line must stop inside the 4th qualifying round: ${cx} (${nodes[3]}..${nodes[4]})`);
      assert.equal(await ucl.locator('.tl-here').count(), 0, 'no separate "now" dot');
      assert.equal(await ucl.locator('.tl-node.cur').count(), 1, 'exactly one current-stage dot');
      assert.match(await ucl.locator('.tl-fill').evaluate(e => getComputedStyle(e).animationName), /tlgrow|none/);
      assert.equal(await ucl.locator('.m.me .ring').count(), 1);
      const mask = await ucl.locator('.m.me .ring').evaluate(e => getComputedStyle(e).webkitMaskImage || getComputedStyle(e).maskImage);
      assert.match(mask, /linear-gradient/, 'outline does not fade to the right');
      await ucl.locator('.sw').click();
      assert.match(await page.locator('.t[data-id="ucl"] .sw-note').innerText(), /Результаты игроков BofP/);
      assert.equal(await page.locator('.t[data-id="ucl"] .tl-fill').evaluate(e => getComputedStyle(e).animationName), 'none', 'switch must not replay the timeline');
      const liveOnly = await page.locator('.t[data-id="ucl"] .m-team .bf:not(.card)').evaluateAll(b => b.every(x => x.closest('.m').classList.contains('live')));
      assert.ok(liveOnly, 'buffs outside live matches');
      await page.screenshot({ path: path.join(SHOTS, `${tag}-expanded.png`) });
      await page.locator('.t[data-id="ucl"] .sw').click();
      await page.locator('.t[data-id="ucl"] [data-rail]').click(); await page.waitForTimeout(400);
    });

    await check(`[${tag}] night block at the bottom; hint above the tab bar scrolls to it`, async () => {
      assert.ok(await page.locator('[data-fold="night"]').count(), 'night block missing');
      assert.equal(await page.locator('.t[data-id="n5"]').count(), 0, 'Night BIG 5 must be gone');
      assert.equal(await page.locator('[data-fold="night"] + .cards .t[data-id="lib"]').count(), 1, 'night cup missing');
      const hint = page.locator('#hintDn');
      await page.locator('.scroll').evaluate(n => { n.style.scrollBehavior = 'auto'; n.scrollTop = 0; });
      await page.waitForTimeout(200);
      assert.ok(await hint.evaluate(e => e.classList.contains('show')), 'hint not shown');
      assert.ok(await hint.locator('svg').count() >= 2, 'hint icons missing');
      const hb = await box('#hintDn .key'), tb = await box('.tabbar'), mound = await box('#hintDn');
      assert.ok(hb.y + hb.height <= tb.y + 2, 'hint key must sit above the tab bar');
      assert.ok(mound.y + mound.height > tb.y, 'the mound must melt into the tab bar');
      assert.ok(Math.abs(hb.x + hb.width / 2 - vp.width / 2) < 2, 'hint not centred');
      await page.screenshot({ path: path.join(SHOTS, `${tag}-today.png`) });
      await hint.click(); await page.waitForTimeout(900);
      const first = page.locator('.t[data-action]').last();
      const fb = await first.boundingBox();
      assert.ok(fb.y < vp.height - 100 && fb.y > 0, `did not scroll to the action: ${await first.getAttribute('data-id')} y=${fb.y}`);
      await page.locator('.scroll').evaluate(n => { n.scrollTop = 0; n.style.scrollBehavior = ''; });
    });

    await check(`[${tag}] auction: only my match, dated a day after the auction, "Вне состава"`, async () => {
      const lib = page.locator('[data-fold="night"] + .cards .t[data-id="lib"]');
      await lib.locator('[data-rail]').click(); await page.waitForTimeout(450);
      assert.equal(await lib.locator('.m').count(), 1, 'auction card must show only my match');
      assert.match(await lib.locator('.m.me .m-time').innerText(), /23\.08\s*01:00/);
      assert.match(await lib.locator('.me-cta').innerText(), /вне состава/i);
      assert.doesNotMatch(await lib.innerText(), /Попасть|Фан-клуб не выставил/);
      await lib.locator('[data-rail]').click(); await page.waitForTimeout(400);
    });

    await check(`[${tag}] squad actions carry a gavel; BofP Series never has lineup states`, async () => {
      await day('2024-08-26');
      const sq = page.locator('.t[data-id="ucl"] .act.squad');
      assert.equal(await sq.count(), 1);
      assert.equal(await sq.locator('svg').count(), 1, 'gavel missing on the button');
      assert.equal(await page.locator('.t.series .act.squad, .t.series .act.in').count(), 0);
      await page.screenshot({ path: path.join(SHOTS, `${tag}-alert-day.png`) });
    });

    await check(`[${tag}] BIG 5: West, my league first and open, white headings`, async () => {
      await day('2024-08-24');
      const card = page.locator('.t[data-id="g5"]');
      assert.match(await card.locator('.t-meta').innerText(), /^Wst · L2 · Pls \d+$/);
      await card.locator('[data-rail]').click(); await page.waitForTimeout(450);
      assert.equal(await card.locator('.seg [aria-selected="true"]').innerText(), 'West');
      assert.equal(await card.locator('.lg.open').count(), 1);
      assert.match(await card.locator('.lg-h .nm').first().innerText(), /Лига 2/);
      assert.notEqual(await card.locator('.lg-h .nm').first().evaluate(e => getComputedStyle(e).color), ACCENT);
      assert.match(await card.locator('.lg.open .m').first().getAttribute('class'), /\bme\b/);
      await page.screenshot({ path: path.join(SHOTS, `${tag}-big5.png`) });
    });

    await check(`[${tag}] past day: final scores, tennis sets, no chips`, async () => {
      await day('2024-08-17');
      assert.equal(await page.locator('.t .t-act .act').count(), 0);
      for (const n of await page.locator('.t-rail .cnt-wrap').allInnerTexts()) assert.ok(parseInt(n) > 0, 'empty tournament listed');
      const ten = page.locator('.t[data-id^="atp-"], .t[data-id^="wta-"]').first();
      if (await ten.count()) {
        await ten.locator('[data-rail]').click(); await page.waitForTimeout(450);
        assert.ok(await ten.locator('.m-sc .set').count() >= 4, 'no set scores');
        assert.doesNotMatch(await ten.locator('.m-team .nm').first().innerText(), / \/ /, 'tennis sides are real players');
        const id = await ten.getAttribute('data-id');
        const realNames = await ten.locator('.m-team .nm').allInnerTexts();
        await ten.locator('.sw').click();
        const t2 = page.locator(`.t[data-id="${id}"]`);
        assert.match(await t2.locator('.sw-note').innerText(), /игроков BofP/);
        assert.equal(await t2.locator('.m-sc .set').count(), 0, 'BofP mode shows points, not sets');
        const bofpNames = await t2.locator('.m-team .nm').allInnerTexts();
        assert.ok(bofpNames.every(n => !realNames.includes(n)), 'the switch must swap real players for BofP players');
        for (const v of await t2.locator('.m-sc span').allInnerTexts()) assert.ok(+v >= 0 && +v <= 100, `points out of range: ${v}`);
      }
      const epl = page.locator('.t[data-id="epl"]');
      if (await epl.count()) {
        await epl.locator('[data-rail]').click(); await page.waitForTimeout(450);
        assert.equal(await epl.locator('.sw').getAttribute('aria-checked'), 'true', 'national league must start on BofP');
        assert.equal(await epl.locator('.tl-node.pause').count(), 4, 'Sep, Oct, Nov and March international breaks');
        await epl.locator('.tl-node.final').click();
        assert.match(await page.locator('.t[data-id="epl"] .tl-card').innerText(), /Завершение чемпионата[\s\S]*выдача наград/);
      }
      await page.screenshot({ path: path.join(SHOTS, `${tag}-past.png`) });
      await day('2024-08-21');
    });

    await check(`[${tag}] catalog drawer slides in with football/tennis trees`, async () => {
      await page.locator('#catalogBtn').click(); await page.waitForTimeout(500);
      const d = await box('#drawer');
      assert.ok(d.x >= -1 && d.x < 2, `drawer x=${d.x}`);
      const txt = await page.locator('#drawer').innerText();
      assert.match(txt, /Рейтинг альянсов[\s\S]*Рейтинг игроков[\s\S]*BofP Series/i);
      assert.match(txt, /Сборные Альянсов[\s\S]*BofP Еврокубки[\s\S]*Альянс Еврокубки[\s\S]*УЕФА Еврокубки/);
      assert.match(txt, /Фан Клубы\s[\s\S]*Конфедерации — сборные/i);
      const body = page.locator('#drawer .dr-body');
      const bfp = page.locator('#drawer [data-dnode]', { hasText: 'BofP Еврокубки' });
      await bfp.click();
      assert.match(await bfp.locator('xpath=following-sibling::div[1]').innerText(), /BofP Champions League[\s\S]*BofP Super Cup/);
      const green = page.locator('#drawer [data-dnode]', { hasText: /^Green$/ });
      await green.click();
      const gk = green.locator('xpath=following-sibling::div[1]');
      assert.match(await gk.innerText(), /West[\s\S]*East/);
      assert.doesNotMatch(await page.locator('#drawer').innerText(), /Night BIG 5/);
      await gk.locator('[data-dnode]').first().click();
      assert.match(await gk.innerText(), /BIG 5 Cup/);
      await body.evaluate(n => (n.scrollTop = n.scrollHeight));
      const fifa = page.locator('#drawer [data-dnode]', { hasText: 'UEFA' }).last();
      const before = await body.evaluate(n => n.scrollTop);
      await fifa.click();
      assert.ok(Math.abs(await body.evaluate(n => n.scrollTop) - before) < 2, 'catalog jumped when a row was expanded');
      const nl = page.locator('#drawer [data-dnode]', { hasText: 'Лига наций УЕФА' });
      await nl.click();
      await page.locator('#drawer [data-dnode]', { hasText: 'Лига A' }).first().click();
      assert.match(await page.locator('#drawer').innerText(), /Группа A1/);
      await page.locator('#drawer [data-drsport="tennis"]').click();
      assert.match(await page.locator('#drawer').innerText(), /Теннисный рейтинг[\s\S]*ATP Masters 1000[\s\S]*WTA 125/i);
      assert.doesNotMatch(await page.locator('#drawer').innerText(), /Рейтинг альянсов/i);
      assert.doesNotMatch(await page.locator('#drawer').innerText(), /ITF/);
      await page.locator('#drawer [data-dnode]', { hasText: 'ATP Masters 1000' }).click();
      assert.match(await page.locator('#drawer').innerText(), /Индиан-Уэллс\s*04\.03-15\.03[\s\S]*Цинциннати\s*13\.08-23\.08/);
      await page.locator('#drawer [data-dnode]', { hasText: 'ATP Challenger' }).click();
      await page.locator('#drawer [data-dnode]', { hasText: 'Challenger 175' }).click();
      assert.match(await page.locator('#drawer').innerText(), /Challenger 175[\s\S]*\d{2}\.\d{2}-\d{2}\.\d{2}/);
      await page.screenshot({ path: path.join(SHOTS, `${tag}-drawer.png`) });
      await page.keyboard.press('Escape'); await page.waitForTimeout(450);
      assert.ok((await box('#drawer')).x < -100, 'drawer did not close');
    });

    await check(`[${tag}] dark theme only for now`, async () => {
      await page.locator('[data-tab="menu"]').click();
      assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
      assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(10, 10, 8)');
    });

    await check(`[${tag}] user tournaments: bottom block, folded, create button first, no backgrounds`, async () => {
      const h = page.locator('[data-fold="custom"]');
      assert.equal(await h.getAttribute('aria-expanded'), 'false');
      const last = await page.locator('.section-h').last().getAttribute('data-fold');
      assert.equal(last, 'custom', 'custom block must be the last one');
      await h.click();
      const box1 = h.locator('xpath=following-sibling::div[1]');
      assert.match(await box1.locator('> *').first().innerText(), /Создать/);
      const card = box1.locator('.t').first();
      assert.equal(await card.locator('.t-art').count(), 0);
      await card.locator('[data-rail]').click(); await page.waitForTimeout(400);
      assert.equal(await card.locator('.sw').count(), 0);
      assert.ok(await card.locator('.m').count() > 0);
      await h.click();
    });

    await check(`[${tag}] timelines: auction node in BofP CL and at the end of BIG 5`, async () => {
      const bcl = page.locator('.t[data-id="bcl"]');
      await bcl.locator('[data-rail]').click(); await page.waitForTimeout(400);
      assert.equal(await bcl.locator('.tl-node.auction').count(), 1);
      await bcl.locator('[data-rail]').click(); await page.waitForTimeout(400);
      const g5 = page.locator('.t[data-id="g5"]');
      await g5.locator('[data-rail]').click(); await page.waitForTimeout(400);
      assert.equal(await g5.locator('.tl-node.auction').count(), 1);
      assert.match(await g5.locator('.tl-dates .auc').innerText(), /31\.08/);
      assert.match(await g5.locator('.more').first().innerText(), /Показать все \d+/);
      const n0 = await g5.locator('.lg.open .m').count();
      await g5.locator('.more').first().click();
      assert.ok(await page.locator('.t[data-id="g5"] .lg.open .m').count() > n0, 'show-all did not expand');
      await page.locator('.t[data-id="g5"] .more').first().click();
      assert.equal(await page.locator('.t[data-id="g5"] .lg.open .m').count(), n0);
      await page.locator('.t[data-id="g5"] [data-rail]').click(); await page.waitForTimeout(400);
    });

    await check(`[${tag}] opening a card folds its chip; the big button says "Сделать прогноз"; Alliance CL follows its rules`, async () => {
      const acl = page.locator('.t[data-id="acl"]');
      await acl.locator('[data-rail]').click(); await page.waitForTimeout(600);
      assert.ok(await acl.locator('.m-team .crest-img.team').count() > 0, 'Alliance CL must use BofP team avatars');
      const w = await acl.locator('.t-act').evaluate(e => e.getBoundingClientRect().width);
      assert.ok(w < 2, `chip still visible (${w}px)`);
      assert.match(await acl.locator('.me-cta .act').textContent(), /Сделать прогноз/);
      assert.equal(await acl.locator('.tl-node.auction').count(), 1, 'qualification auction missing on the timeline');
      await acl.locator('.tl-node.auction').scrollIntoViewIfNeeded();
      await page.locator('.scroll').evaluate(n => (n.scrollTop += 0));
      await acl.locator('.tl-node.auction').click();
      assert.match(await page.locator('.t[data-id="acl"] .tl-card').innerText(), /аукцион/i);
      await page.locator('.t[data-id="acl"] [data-rail]').click(); await page.waitForTimeout(500);
      assert.ok(await page.locator('.t[data-id="acl"] .t-act').evaluate(e => e.getBoundingClientRect().width) > 60, 'chip must come back when folded');
      const series = await page.locator('[data-fold="series"] + .cards > .t').evaluateAll(t => t.map(x => x.dataset.action || ''));
      const firstPlain = series.findIndex(a => !a);
      assert.ok(series.slice(firstPlain).every(a => !a), 'tournaments waiting for a pick must be on top');
    });

    await check(`[${tag}] night block is also on the next day; it names the auction`, async () => {
      assert.match(await page.locator('[data-fold="night"]').innerText(), /аукцион/i);
      for (const d of ['2024-08-22', '2024-08-20']) { await day(d); assert.equal(await page.locator('[data-fold="night"]').count(), 0, `night block on ${d}`); }
      await day('2024-08-21');
    });

    await check(`[${tag}] join buttons: user tournaments 1 000, tennis priced by level on future days`, async () => {
      const h = page.locator('[data-fold="custom"]');
      if (await h.getAttribute('aria-expanded') === 'false') await h.click();
      const box1 = h.locator('xpath=following-sibling::div[1]');
      assert.ok(await box1.isVisible(), 'custom block did not open');
      assert.equal(await h.locator('.n').innerText(), '10');
      assert.equal(await box1.locator('.t').count(), 5, 'first five only');
      assert.match(await page.locator('[data-fold="custom"] + .cards .act.join').first().textContent(), /Вступить[\s\S]*1\s000/);
      await box1.locator('[data-page]').click();
      assert.equal(await page.locator('[data-fold="custom"] + .cards .t').count(), 10);
      await page.locator('[data-fold="custom"] + .cards [data-page]').click();
      if (await page.locator('[data-fold="custom"]').getAttribute('aria-expanded') === 'true') await page.locator('[data-fold="custom"]').click();
      await day('2024-08-22');
      const t = page.locator('.t[data-id^="atp-"]').first();
      assert.match(await t.locator('.act.join').textContent(), /Вступить[\s\S]*\d+к/);
      assert.equal(await page.locator('.t[data-id^="wta-"] .act.join').count(), 0, 'WTA cannot be joined');
      await day('2024-08-21');
    });

    await check(`[${tag}] calendar animation only today; past days have no night block; selected day glows`, async () => {
      assert.equal(await page.locator('.day.alert').getAttribute('data-day'), '2024-08-21');
      assert.equal(await page.locator('#pad').evaluate(e => getComputedStyle(e).outlineStyle), 'none', 'tile must be plain glass');
      await day('2024-08-20');
      assert.equal(await page.locator('[data-fold="night"]').count(), 0);
      await day('2024-08-21');
    });

    await check(`[${tag}] favourites: long press moves a card to the top block and back; catalog too`, async () => {
      const hold = async loc => { await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(750); await page.mouse.up(); await page.waitForTimeout(250); };
      await hold(page.locator('.t[data-id="g5"] .t-main'));
      assert.equal(await page.locator('.section-h').first().getAttribute('data-fold'), 'fav', 'favourites must open the list');
      assert.equal(await page.locator('[data-fold="fav"] + .cards .t[data-id="g5"]').count(), 1);
      assert.equal(await page.locator('[data-fold="series"] + .cards .t[data-id="g5"]').count(), 0, 'favourite must leave its block');
      assert.equal(await page.locator('.t[data-id="g5"]').evaluate(e => e.classList.contains('open')), false, 'long press must not open the card');
      await page.screenshot({ path: path.join(SHOTS, `${tag}-favourites.png`) });
      await hold(page.locator('.t[data-id="ucl"] .t-main'));
      assert.deepEqual((await page.locator('[data-fold="fav"] + .cards .t').evaluateAll(a => a.map(x => x.dataset.id))).sort(), ['g5', 'ucl'], 'several favourites must stay together');
      await hold(page.locator('.t[data-id="ucl"] .t-main'));
      await hold(page.locator('.t[data-id="g5"] .t-main'));
      assert.equal(await page.locator('[data-fold="fav"]').count(), 0);
      await page.locator('#catalogBtn').click(); await page.waitForTimeout(450);
      assert.notEqual(await page.locator('#drawer .rk svg').first().evaluate(e => getComputedStyle(e).color), ACCENT, 'ratings must not be yellow');
      await page.locator('#drawer [data-drsport="foot"]').click();
      await hold(page.locator('#drawer .node', { hasText: 'Random Cup' }));
      assert.match(await page.locator('#drawer .fav-band + .fav-node').innerText(), /Random Cup/);
      await hold(page.locator('#drawer .fav-node'));
      assert.equal(await page.locator('#drawer .fav-band').count(), 0);
      await page.locator('#drawer [data-qopen]').click();
      await page.locator('#drQ').fill('цинц');
      const hits = await page.locator('#drHits .node .nm').allInnerTexts();
      assert.ok(hits.length >= 2 && hits.every(h => /Цинциннати/.test(h)), `search results: ${hits}`);
      assert.match(await page.locator('#drHits').innerText(), /ATP Masters 1000[\s\S]*WTA 1000/i);
      await page.locator('#drQ').fill('zzz');
      assert.match(await page.locator('#drHits').innerText(), /Ничего не найдено/);
      await page.locator('[data-qclose]').click();
      assert.equal(await page.locator('#drawer h2').innerText(), 'Все турниры');
      await page.keyboard.press('Escape'); await page.waitForTimeout(450);
      // the header magnifier opens the global search: categories, recent picks, results
      await page.locator('#searchBtn').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#srch').isVisible(), true);
      assert.deepEqual(await page.locator('.sr-cats button').allInnerTexts(), ['Все', 'Турниры', 'Игроки', 'Команды', 'Фан Клубы', 'Нац. сборные', 'Сборные альянсов']);
      assert.match(await page.locator('#srRes').innerText(), /Недавние[\s\S]*Очистить[\s\S]*Alliance Champions League/);
      await page.locator('#srQ').fill('Премьер');
      await page.locator('[data-scat="nat"]').click();
      assert.match(await page.locator('#srRes').innerText(), /Ничего не найдено/);
      await page.locator('[data-scat="tour"]').click(); await page.locator('#srQ').fill('АПЛ');
      await page.locator('#srRes [data-pick]').first().click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#tn').isVisible(), true, 'a tournament from the search opens its screen');
      assert.match(await page.locator('.tn-hero h1').innerText(), /Премьер-лига/);
      await page.locator('[data-tback]').click();
      assert.equal(await page.locator('#tn').isVisible() || await page.locator('#srch').isVisible(), false);
    });

    await check(`[${tag}] tournament screen: hero, sticky tabs, table, calendar, players, auction, summary`, async () => {
      await page.locator('.t[data-id="g5"] [data-screen]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#tn').isVisible(), true, 'the card logo opens the tournament screen');
      assert.match(await page.locator('.tn-crumb').innerText(), /BofP Series[\s\S]*BIG 5/i);
      assert.deepEqual(await page.locator('.tn-tabs button').allInnerTexts(), ['ТАБЛИЦА', 'КАЛЕНДАРЬ', 'ИГРОКИ', 'АУКЦИОН', 'СВОДКА', 'ПРАВИЛА И РЕЙТИНГ']);
      // one line under the name: the month is the period picker; coins sit by the avatar
      assert.equal(await page.locator('.tn-hero .tn-dd [data-dd="period"]').count(), 0, 'no separate period button');
      assert.deepEqual(await page.locator('.tn-hero .tn-per').allInnerTexts(), ['Август', '2024'], 'month left, year right');
      assert.match(await page.locator('.tn-bar .balance').innerText(), /10,4 М/);
      assert.equal(await page.locator('.tn-bar .balance.tk').count(), 0, 'no tokens outside the auction');
      assert.equal(await page.locator('.tn-hero .tl-card').count(), 0, 'the stage card is folded until a dot is tapped');
      await page.locator('.tn-hero .tl-node').nth(1).evaluate(e => e.click()); await page.waitForTimeout(150);
      assert.equal(await page.locator('.tn-hero .tl-card [data-rules]').count(), 1, 'a dot opens the stage with a way to the rules');
      // a tap outside the timeline folds the card; «Правила турнира» goes to the rules tab, to that stage
      await page.locator('.tn-hero h1').click(); await page.waitForTimeout(150);
      assert.equal(await page.locator('.tn-hero .tl-card').count(), 0, 'a tap outside folds the stage card');
      await page.locator('.tn-hero .tl-node').nth(1).evaluate(e => e.click()); await page.waitForTimeout(150);
      await page.locator('.tn-hero [data-rules]').evaluate(e => e.click()); await page.waitForTimeout(300);
      assert.equal(await page.locator('.tn-tabs [aria-selected="true"]').innerText(), 'ПРАВИЛА И РЕЙТИНГ', 'no modal: the rules tab');
      assert.equal(await page.locator('#tn .ru-st.hl').count(), 1, 'the tapped stage is marked in the rules');
      await page.locator('[data-ttab="table"]').click();
      await page.locator('.tn-hero [data-dd="month"]').click(); await page.waitForTimeout(400);
      assert.equal(await page.locator('#tnSheet .pp-m button').count(), 12, 'twelve months of the year');
      assert.equal(await page.locator('#tnSheet .pp-m [aria-selected="true"]').innerText(), 'Авг');
      await page.locator('#tnSheet [data-opt="2024-07"]').click(); await page.waitForTimeout(300);
      assert.match(await page.locator('.tn-hero [data-dd="month"]').innerText(), /Июль/);
      await page.locator('.tn-hero [data-dd="year"]').click(); await page.waitForTimeout(400);
      await page.locator('#tnSheet [data-opt="2023"]').click(); await page.waitForTimeout(300);
      assert.deepEqual(await page.locator('.tn-hero .tn-per').allInnerTexts(), ['Декабрь', '2023'], 'another year keeps the month where it can, else its latest');
      await page.locator('.tn-hero [data-dd="year"]').click(); await page.waitForTimeout(400);
      await page.locator('#tnSheet [data-opt="2024"]').click(); await page.waitForTimeout(300);
      await page.locator('.tn-hero [data-dd="month"]').click(); await page.waitForTimeout(400);
      await page.locator('#tnSheet [data-opt="2024-08"]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('.tn-side [aria-selected="true"]').innerText(), 'Запад', 'the series navigation as before');
      assert.equal(await page.locator('.tn-colors button').count(), 4);
      assert.doesNotMatch(await page.locator('.tb thead').innerText(), /xGA/, 'no xGA');
      const heads = await page.locator('.tb thead th').allInnerTexts();
      assert.ok(heads.indexOf('О') < heads.indexOf('Мячи'), 'points before goals: ' + heads.join(' '));
      assert.equal(await page.locator('.tn-tb, .tb tbody tr').count(), 20, '20 teams in a league');
      assert.equal(await page.locator('.tb tr.me').count(), 1, 'your team is marked');
      assert.ok(await page.locator('.tn-hero .tl').count(), 'the timeline is in the hero');
      // the hero scrolls away, the tabs stick under the bar
      await page.locator('#tnScroll').evaluate(e => (e.scrollTop = 900));
      const bar = await box('.tn-bar'), tabs = await box('.tn-tabs');
      assert.ok(Math.abs(tabs.y - (bar.y + bar.height)) < 3, `tabs stick: ${tabs.y} vs ${bar.y + bar.height}`);
      // the table swipes sideways to wins, draws, losses and xG
      assert.match(await page.locator('.tb thead').innerText(), /В[\s\S]*Н[\s\S]*П[\s\S]*xG/);
      await page.locator('[data-tcolor="Red"]').evaluate(e => e.click());
      assert.match(await page.locator('.tn-hero h1').innerText(), /Red BIG 5/);
      await page.locator('[data-dd="liga"]').evaluate(e => e.click()); await page.waitForTimeout(400);
      await page.locator('#tnSheet [data-opt="1"]').click(); await page.waitForTimeout(400);
      assert.match(await page.locator('.tn-hero [data-dd="liga"]').innerText(), /Лига 1/);
      await page.locator('[data-tcolor="Green"]').evaluate(e => e.click()); await page.locator('[data-dd="liga"]').evaluate(e => e.click()); await page.waitForTimeout(400);
      await page.locator('#tnSheet [data-opt="2"]').click(); await page.waitForTimeout(400);
      await page.locator('[data-ttab="cal"]').click();
      assert.ok(await page.locator('.rd').count() === 19, '19 rounds in the month');
      assert.match(await page.locator('.rd.open .rd-h').innerText(), /Тур 10[\s\S]*Сегодня/);
      assert.equal(await page.locator('.rd.open').getAttribute('data-cur'), '', 'the current round is the open one');
      const rb = await box('.rd.open'), tb2 = await box('.tn-tabs');
      assert.ok(Math.abs(rb.y - (tb2.y + tb2.height)) < 20, `the calendar lands on the current round: ${rb.y} vs ${tb2.y + tb2.height}`);
      assert.doesNotMatch(await page.locator('.tn-pane').innerText(), /Скоро/, 'no «Скоро»');
      const ln = await page.locator('.rd-h .nm').first().evaluate(e => { const b = e.querySelector('b').getBoundingClientRect(), s = e.querySelector('small').getBoundingClientRect(); return Math.abs(b.top - s.top) < 8; });
      assert.ok(ln, 'round and date on one line');
      await page.locator('.rd-h').first().click();
      assert.ok(await page.locator('.rd.open').count() === 2, 'rounds fold and unfold');
      // every match is two lines: home above away, the score on the right
      const two = await page.locator('.rd.open .rd-b .m').evaluateAll(ms => ms.map(m => { const t = m.querySelectorAll('.m-team'); return t.length === 2 && t[0].getBoundingClientRect().bottom <= t[1].getBoundingClientRect().top + 1; }));
      assert.ok(two.length && two.every(Boolean), 'calendar matches are two lines');
      await page.locator('[data-ttab="players"]').click();
      assert.match(await page.locator('.tb thead').innerText(), /Г\+П[\s\S]*Оценка[\s\S]*Зарплата/);
      await page.locator('[data-pf="mine"]').click();
      assert.equal(await page.locator('.tb tbody tr').count(), 5);
      assert.match(await page.locator('.tb tbody').innerText(), /Юрий Смусенко\s*Вы/);
      await page.locator('[data-ttab="auction"]').click();
      assert.match(await page.locator('.tn-pane').innerText(), /Аукцион начнётся[\s\S]*Аукцион закончится[\s\S]*Победитель прошлого аукциона[\s\S]*Самая крупная ставка[\s\S]*Самая крупная ставка[\s\S]*все альянсы[\s\S]*Больше всего купонов[\s\S]*505/);
      assert.ok(await page.locator('.tn-pane img.tkn[src*="coupon"]').count() > 0, 'the coupon icon');
      await page.locator('[data-auopen]').click();
      assert.ok(await page.locator('.au-all .bid').count() > 5, 'the winner unfolds to every bid');
      assert.equal(await page.locator('.tn-pane .au-h').count(), 0, 'no duplicate auction header');
      assert.match(await page.locator('.tn-bar .balance.tk').innerText(), /129/, 'tokens by the coins on the auction');
      await page.locator('.tn-pane [data-bids]').first().click(); await page.waitForTimeout(400);
      assert.match(await page.locator('#tnSheet').innerText(), /Выигравшая ставка[\s\S]*Перебитые ставки/);
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      await page.locator('[data-ttab="sum"]').click();
      await page.locator('[data-tside="all"]').evaluate(e => e.click()); await page.locator('[data-tcolor="all"]').evaluate(e => e.click());
      assert.equal(await page.locator('.tn-tops .top-c').count(), 8, '8 champions and 8 best players in the overall summary');
      assert.match(await page.locator('.tn-pane').innerText(), /Наибольшее число титулов[\s\S]*Лучшие бомбардиры[\s\S]*Лучшие ассистенты[\s\S]*Гол \+ пас[\s\S]*средняя оценка[\s\S]*зарплаты/i);
      await page.locator('[data-ttab="table"]').click();
      assert.notEqual(await page.locator('.tn-side [aria-selected="true"]').innerText(), 'Все', 'the overall view is for the summary only');
      // Alliance CL: stages instead of one table, auction places marked, losers drop to the Alliance EL
      await page.evaluate(() => TN.open({ kind: 'bofp', code: 'acl' })); await page.waitForTimeout(200);
      assert.deepEqual(await page.locator('.tn-chips.stg button').allInnerTexts(), ['Квалификация', 'Групповой этап', 'Плей-офф']);
      assert.equal(await page.locator('.prs .pr').count(), 4, '4 qualification pairs');
      assert.equal(await page.locator('.tn-pane .tn-cap').count(), 0, 'no rules under the stages');
      const ph = await page.locator('.prs .pr').evaluateAll(xs => xs.map(x => x.getBoundingClientRect().height));
      assert.ok(ph.every(h => h < 80), 'bracket pairs are the size of calendar matches: ' + ph.join(','));
      assert.equal(await page.locator('.prs .tg-auc').count(), 4, '4 places bought at the auction');
      assert.ok(await page.locator('.prs .tg-ael').count() >= 2, 'losers of finished pairs go to the Alliance EL');
      await page.locator('[data-stg="group"]').click();
      assert.equal(await page.locator('.tn-sub').count(), 0, 'the group stage is one table, no rounds');
      assert.equal(await page.locator('.tb tbody tr').count(), 8);
      await page.locator('[data-stg="po"]').click();
      assert.deepEqual(await page.locator('.bk-tabs button').allInnerTexts(), ['1/4 финала', '1/2 финала', 'Финал']);
      // the knock-out swipes: halfway to 1/2, its pair stands where the 1/4 arrow points; at the end it tightens
      const pg = page.locator('.bk-scroll');
      await pg.evaluate(e => { e.style.scrollSnapType = 'none'; e.scrollLeft = e.clientWidth * 0.5; }); await page.waitForTimeout(150);
      const wide = await page.locator('.bk-page').nth(1).locator('.bk-slot').first().evaluate(e => e.offsetHeight);
      await pg.evaluate(e => { e.scrollLeft = e.clientWidth; }); await page.waitForTimeout(150);
      const tight = await page.locator('.bk-page').nth(1).locator('.bk-slot').first().evaluate(e => e.offsetHeight);
      assert.ok(wide > tight + 30, `the next round tightens at the end of the swipe: ${wide} → ${tight}`);
      assert.equal(await page.locator('.bk-tabs [aria-selected="true"]').innerText(), '1/2 финала', 'the round chips follow the swipe');
      await pg.evaluate(e => { e.scrollLeft = 0; e.style.scrollSnapType = ''; });
      assert.doesNotMatch(await page.locator('.tn-pane').innerText(), /один матч|автоматически/i, 'no captions in the play-off');
      await page.locator('[data-ttab="cal"]').click();
      assert.doesNotMatch(await page.locator('.tn-pane').innerText(), /жеребь|день 1/i, 'no draw, no day labels');
      assert.equal(await page.locator('.tn-pane [data-cal]').count(), 0, 'no filters in this calendar');
      assert.deepEqual(await page.locator('.rd-h .nm b').allInnerTexts(), ['Квалификация', 'Групповой этап', '1/4 финала', '1/2 финала', 'Финал']);
      for (const t of await page.locator('.rd-h .nm small').allInnerTexts()) assert.match(t, /^· \d\d\.\d\d( — \d\d\.\d\d)?$/, 'dates as 27.08: ' + t);
      await page.locator('[data-ttab="sum"]').click();
      assert.match(await page.locator('.tn-pane').innerText(), /Действующий чемпион · Июль 2024[\s\S]*Наибольшее число титулов[\s\S]*Все чемпионы · 12[\s\S]*Наибольшие зарплаты/);
      assert.doesNotMatch(await page.locator('.tn-pane').innerText(), /за 6 сезонов|ЗП\/матч/);
      await page.locator('[data-pall="sal"]').click(); await page.waitForTimeout(400);
      assert.ok(await page.locator('#tnSheet tbody tr').count() > 20, 'the full list opens in a sheet');
      await page.locator('#tnSheet [data-msort="g"]').click();
      const gs = (await page.locator('#tnSheet tbody tr td:nth-child(4)').allInnerTexts()).map(Number);
      assert.deepEqual(gs, [...gs].sort((a, b) => b - a), 'sorted by goals');
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      await page.locator('[data-ttab="auction"]').click();
      assert.match(await page.locator('.tn-pane').innerText(), /завершился[\s\S]*заявок[\s\S]*Победители аукциона прошлого сезона[\s\S]*Статистика[\s\S]*Самая высокая заявка/);
      assert.doesNotMatch(await page.locator('.tn-pane').innerText(), /Аукцион Alliance Champions League/, 'the duplicate line is gone');
      await page.locator('[data-ttab="rules"]').click();
      assert.match(await page.locator('.tn-pane').innerText(), /Правила[\s\S]*Квалификация[\s\S]*Один матч[\s\S]*Рейтинг[\s\S]*Рейтинг альянсов/);
      assert.equal(await page.locator('.tn-pane .ru-al').count(), 8);
      // the hero never stops half-way
      await page.locator('#tnScroll').evaluate(e => e.scrollTo(0, 0)); await page.waitForTimeout(400);
      await page.locator('#tnScroll').evaluate(e => e.scrollTo(0, 60)); await page.waitForTimeout(900);
      const hh = await page.locator('.tn-hero').evaluate(e => e.offsetHeight), st0 = await page.locator('#tnScroll').evaluate(e => e.scrollTop);
      assert.ok(Math.abs(st0 - hh) < 3, `scrolled a little down, the hero folds away: ${st0} vs ${hh}`);
      await page.locator('#tnScroll').evaluate((e, y) => e.scrollTo(0, y), hh - 60); await page.waitForTimeout(900);
      assert.equal(await page.locator('#tnScroll').evaluate(e => e.scrollTop), 0, 'scrolled a little up, the hero opens again');
      await page.evaluate(() => TN.open({ kind: 'real', code: 'tur', tab: 'auction' })); await page.waitForTimeout(200);
      assert.deepEqual((await page.locator('.tn-tabs button').allInnerTexts()).slice(0, 3).map(t => t.split('\n')[0].trim()), ['ТАБЛИЦА', 'КАЛЕНДАРЬ', 'РЕЙТИНГ И АУКЦИОН'], 'rating and auction right after the calendar (the last day of an auction adds its countdown)');
      assert.deepEqual(await page.locator('.tn-sub button').allInnerTexts().then(x => x.map(t => t.trim())), ['Рейтинг', 'Аукцион'], 'rating on the left, auction on the right');
      assert.equal(await page.locator('.rt-match .m .m-team').count(), 2, 'the round match in two lines');
      assert.equal(await page.locator('.rtg-r.me').count(), 1);
      assert.ok(await page.locator('.rtg-r .bid-ico').count() > 0, 'a green ticket where a bid in the running auction still stands');
      await page.locator('.rtg-r .pt').first().click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#tnPts').isVisible(), true, 'a row opens how the points were earned');
      assert.match(await page.locator('#tnPts').innerText(), /За всё время/);
      assert.ok(await page.locator('#tnPts .me-bar .balance').count(), 'your coins and avatar there too');
      await page.locator('#tnPts [data-ptsback]').click();
      await page.locator('[data-asub="auction"]').click();
      assert.match(await page.locator('.tn-pane').innerText(), /Выигравшие ставки[\s\S]*Перебитые ставки[\s\S]*Самая крупная ставка турнира/);
      await page.locator('[data-tback]').click();
    });

    await check(`[${tag}] stocks: portfolio tab, sorting, dividends, stock card, leaderboard, player profile, trade sheet`, async () => {
      await page.locator('[data-tab="wallet"]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#stocks').isVisible(), true, 'the portfolio tab opens the stocks market');
      const names = () => page.locator('#stocks .sx-tbl .sx-tr:not(.tot) .l b').allInnerTexts();
      assert.equal((await names())[0], 'Барселона', 'portfolio sorted by value by default');
      await page.locator('[data-sort="pf:q"]').click();
      const qs = await page.locator('#stocks .sx-tbl .sx-tr:not(.tot) span:nth-child(2)').allInnerTexts();
      const nums = qs.map(x => +x.replace(/\s/g, ''));
      assert.deepEqual(nums, [...nums].sort((a, b) => b - a), 'sort by quantity');
      await page.locator('[data-sort="pf:q"]').click();
      const up = (await page.locator('#stocks .sx-tbl .sx-tr:not(.tot) span:nth-child(2)').allInnerTexts()).map(x => +x.replace(/\s/g, ''));
      assert.deepEqual(up, [...up].sort((a, b) => a - b), 'second click reverses');
      await page.locator('[data-pf="div"]').click();
      assert.doesNotMatch(await page.locator('#stocks').innerText(), /Чемпионские/i, 'championship dividends are gone');
      await page.locator('#stocks .dtr .l[data-club="Барселона"]').first().click(); await page.waitForTimeout(450);
      assert.equal(await page.locator('#sxCard.show').count(), 1, 'a stock in the dividends opens its card');
      await page.locator('#sxCard [data-cclose]').click(); await page.waitForTimeout(400);
      await page.locator('[data-tab2="summary"]').click();
      assert.deepEqual(await page.locator('#stocks .sx-sub button').allInnerTexts(), ['Объём торгов', 'Динамика цены']);
      await page.locator('[data-sv="chg"]').click(); await page.locator('[data-sper="1m"]').evaluate(e => e.click());
      const chg = (await page.locator('#stocks .sx-pr small').allInnerTexts()).map(x => parseFloat(x.replace(',', '.').replace(/[^\d.+-]/g, '')));
      assert.deepEqual(chg, [...chg].sort((a, b) => b - a), 'biggest rise first');
      await page.locator('[data-tab2="market"]').click();
      assert.match(await page.locator('#stocks .sx-th').innerText(), /Рейтинг УЕФА/i);
      await page.locator('[data-mkt="orders"]').click();
      await page.locator('#stocks .sx-chips2').evaluate(e => (e.scrollLeft = 200));
      const x0 = await page.locator('#stocks .sx-chips2').evaluate(e => e.scrollLeft);
      await page.locator('#stocks [data-st="cancelled"]').evaluate(e => e.click());
      assert.equal(await page.locator('#stocks .sx-chips2').evaluate(e => e.scrollLeft), x0, 'filters stay where they were');
      await page.locator('[data-st="all"]').click(); await page.locator('[data-mkt="stocks"]').click();
      await page.locator('[data-lg="epl"]').click();
      assert.ok(await page.locator('#stocks .sx-row[data-club="Арсенал"]').count() && !(await page.locator('#stocks .sx-row[data-club="Барселона"]').count()), 'league filter');
      await page.locator('[data-mkt="orders"]').click();
      assert.match(await page.locator('#stocks [data-st="active"]').innerText(), /\d/, 'active filter shows a counter');
      await page.locator('#stocks [data-oclub="Спортинг"]').first().click(); await page.waitForTimeout(450);
      assert.match(await page.locator('#sxCard .sx-ch').innerText(), /Спортинг/, 'the club name in an order opens its stock');
      await page.locator('#sxCard [data-cclose]').click(); await page.waitForTimeout(400);
      const gray = await page.locator('#stocks .sx-ord.cancelled .o2').first().evaluate(e => getComputedStyle(e).filter);
      assert.match(gray, /grayscale/, 'cancelled orders are black and white');
      assert.doesNotMatch(await page.locator('#stocks .sx-ord.cancelled .oi').first().evaluate(e => getComputedStyle(e).filter), /grayscale/, 'icon keeps colour');
      await page.locator('[data-tab2="portfolio"]').click(); await page.locator('[data-pf="stocks"]').click();
      await page.locator('#stocks [data-club="Барселона"]').click(); await page.waitForTimeout(450);
      assert.match(await page.locator('#sxCard .sx-own').innerText(), /Ваши акции[\s\S]*388[\s\S]*В резерве[\s\S]*12[\s\S]*У игроков[\s\S]*Топ-3/i);
      assert.match(await page.locator('#sxCard .sx-q4').innerText(), /Макс[\s\S]*Мин[\s\S]*Покупка[\s\S]*Продажа/, 'clear quote labels');
      assert.match(await page.locator('#sxCard .sx-tasks').innerText(), /Задания[\s\S]*Месяц\s*0\/12[\s\S]*Квартал\s*3\/36/, 'unfinished dividend tasks under the name');
      assert.equal(await page.locator('#sxCard [data-dtab="book"]').getAttribute('aria-selected'), 'true', 'a stock opens on the order book');
      await page.locator('#sxCard [data-dtab="chart"]').click();
      { await page.locator('#sxCard .sx-cw .plot').evaluate(e => e.scrollIntoView({ block: 'center' })); const plot = await page.locator('#sxCard .sx-cw .plot').boundingBox();
        assert.ok(await page.locator('#sxCard .sx-cw .gy').count() >= 3 && await page.locator('#sxCard .sx-cw .dates span').count() === 3, 'price lines and dates');
        await page.mouse.click(plot.x + plot.width * 0.4, plot.y + plot.height / 2);
        assert.match(await page.locator('#sxCard .sx-cw .ct').innerText(), /\d[\s\S]*([а-я]{3}\.?|\d{2}:\d{2})/, 'tapping the chart shows price and date');
        assert.match(await page.locator('#sxCard .sx-cw .ct').innerText(), /Откр[\s\S]*Закр[\s\S]*Макс[\s\S]*Мин[\s\S]*Объём\s+\d+ акц/, 'tooltip shows OHLC and the traded volume');
        await page.locator('#sxCard [data-period="1y"]').evaluate(e => e.click());
        assert.match(await page.locator('#sxCard .sx-cw .dates').innerText(), /20\d\d/, 'the year chart labels months with the year');
        assert.ok(await page.locator('#sxCard [data-period="6m"]').count(), 'six months period');
        assert.match(await page.locator('#sxCard .sx-vsum').innerText(), /Объём за период[\s\S]*Оборот/); }
      await page.locator('#sxCard [data-lb]').click(); await page.waitForTimeout(450);
      assert.equal(await page.locator('#sxModal .lbr').count(), 100, 'top-100 leaderboard');
      await page.locator('#sxModal [data-sort="lb:qty"]').click();
      await page.locator('#sxModal .lbr').first().click(); await page.waitForTimeout(450);
      assert.match(await page.locator('#sxPlayer .sx-pbar').innerText(), /Торговый профиль игрока/i);
      await page.locator('#sxPlayer [data-pclose]').click(); await page.waitForTimeout(450);
      assert.equal(await page.locator('#sxPlayer.show').count() + await page.locator('#sxModal.show').count() + await page.locator('#sxCard.show').count(), 0, 'closing returns to my portfolio');
      await page.locator('#stocks [data-club="Барселона"]').click(); await page.waitForTimeout(450);
      await page.locator('#sxCard [data-trade="buy"]').click(); await page.waitForTimeout(450);
      const green = await page.locator('#sxTrade .sx-go').evaluate(e => getComputedStyle(e).backgroundImage);
      assert.match(green, /70, 227, 160/, 'buy is green');
      assert.equal(await page.locator('#sxTrade [data-pay]').count(), 0, 'no paying with tokens');
      await page.locator('#sxTrade [data-tside="sell"]').click();
      assert.match(await page.locator('#sxTrade .sx-go').evaluate(e => getComputedStyle(e).backgroundImage), /255, 122, 107/, 'sell is red');
      await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      // orders: tap opens the order, long press offers cancel / select several
      await page.locator('[data-tab2="market"]').click(); await page.locator('[data-mkt="orders"]').click();
      await page.locator('#stocks .sx-ord[data-ord="74"]').click(); await page.waitForTimeout(450);
      assert.match(await page.locator('#sxOrder').innerText(), /#74[\s\S]*Покупка[\s\S]*Дата[\s\S]*Объём[\s\S]*Цена за акцию[\s\S]*Итого\s+19[\s\S]*0,5%[\s\S]*заблокировано/, 'order details: fills, total, commission, blocked coins');
      await page.locator('#sxOrder [data-oclose]').click(); await page.waitForTimeout(400);
      const hold = async id => { const b = await page.locator(`#stocks .sx-ord[data-ord="${id}"]`).boundingBox(); await page.mouse.move(b.x + 40, b.y + 20); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); await page.waitForTimeout(150); };
      await hold(75);
      assert.equal(await page.locator('#sxMenu').isVisible(), true, 'long press opens the menu');
      await page.locator('#sxMenu [data-msel]').click();
      assert.match(await page.locator('#sxSel').innerText(), /1 заявка выбрана/);
      assert.match(await page.locator('#sxSel [data-selx]').evaluate(e => getComputedStyle(e).backgroundColor), /255, 212, 59/, '«Отмена» stands out: yellow with black text');
      await page.locator('#stocks .sx-pick[data-ord="73"]').click();
      assert.match(await page.locator('#sxSel').innerText(), /2 заявки выбраны/);
      assert.match(await page.locator('#sxSelGo').innerText(), /Отменить 2 заявки/);
      await page.locator('#sxSelGo [data-selgo]').click();
      assert.equal(await page.locator('#stocks .sx-ord.cancelled[data-ord="75"]').count() + await page.locator('#stocks .sx-ord.cancelled[data-ord="73"]').count(), 2, 'both orders cancelled');
      assert.equal(await page.locator('#sxSel').isVisible(), false);
      // a finished order cannot be picked for cancelling: its long-press menu does not offer «select several»
      await page.locator('#stocks [data-st="done"]').click(); await page.waitForTimeout(200);
      const done = await page.locator('#stocks .sx-ord.done[data-ord]').first().getAttribute('data-ord');
      await hold(+done);
      assert.equal(await page.locator('#sxMenu').isVisible(), true, 'the menu opens'); assert.equal(await page.locator('#sxMenu [data-msel]').count(), 0, 'no «Выбрать несколько» on a finished order');
      await page.mouse.click(5, 5); await page.waitForTimeout(200);
      await page.locator('[data-tab="cups"]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#stocks').isVisible(), false);
    });

    await check(`[${tag}] news: round stories with posters and one action, «Нужно действие», «Сегодня» with ratings on plates`, async () => {
      await page.evaluate(() => { try { localStorage.removeItem('bofp-news'); } catch (e) {} });
      await page.locator('[data-tab="news"]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#news').isVisible(), true, 'the news tab opens its screen');
      assert.equal(await page.locator('[data-tab="news"]').getAttribute('aria-current'), 'page');
      assert.ok(await page.locator('#news .me-bar .balance').count(), 'coins and avatar top right');
      const st = page.locator('#news .nw-st').first();
      assert.equal(await st.innerText(), '', 'stories have no captions');
      const sb = await st.locator('.nw-ring').boundingBox();
      assert.ok(Math.abs(sb.width - sb.height) < 1 && await st.locator('.nw-ring').evaluate(e => getComputedStyle(e).borderRadius) === '50%', 'stories are round');
      assert.match(await st.locator('.nw-in').evaluate(e => e.style.backgroundImage), /stories\/.+\.webp/, 'a poster in each story');
      assert.equal(await page.locator('#news .nw-act').count(), 4, 'four things need your action');
      assert.match(await page.locator('#news .nw-act').first().innerText(), /Liverpool[\s\S]*вне состава/);
      assert.ok(await page.locator('#news .nw-act .bad.x').count(), 'a cross by the club logo');
      assert.match(await page.locator('#news .nw-act').nth(2).innerText(), /SUPEREXPRESS V\/355[\s\S]*30 500 000[\s\S]*Играть/);
      assert.equal(await page.locator('#news .nw-match').count(), 2, 'two of our matches today');
      assert.equal(await page.locator('#news .nw-m .m-team').count(), 4, 'each match in two lines');
      assert.match(await page.locator('#news .nw-match').first().innerText(), /TOMSK[\s\S]*Стратегический запас/, 'our teams, our tournament');
      assert.equal(await page.locator('#news .nw-m .rt-badge').count(), 0, "no team's average rating");
      assert.doesNotMatch(await page.locator('#news .nw-ev2').first().innerText(), /\d+'/, 'no goal minutes');
      const cols = page.locator('#news .nw-match').first().locator('.nw-ev2 .col');
      assert.equal(await cols.nth(0).locator('.nw-evr').count(), 3, 'home scorers on the left');
      assert.equal(await cols.nth(1).locator('.nw-evr').count(), 1, 'away scorers on the right');
      assert.equal(await page.locator('#news .nw-act .nw-tmr').count(), 4, 'every limited action counts down');
      assert.match(await page.locator('#news .nw-tmr').first().innerText(), /^\d{2}:\d{2}:\d{2}$/);
      assert.ok(await page.locator('#news .nw-tmr').first().evaluate(e => getComputedStyle(e).color === getComputedStyle(document.querySelector('.nw-act .nw-cta')).color), 'the countdown is yellow, like the action');
      await page.locator('#news .nw-mh').first().click(); await page.waitForTimeout(300);
      assert.match(await page.locator('.tn-hero h1').innerText(), /BofP Champions League/, 'the tournament logo opens the tournament');
      await page.locator('#tn [data-tback]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#news .nw-match').first().locator('.nw-evi[alt="Передача"]').count(), 2, '3 goals of TOMSK, 2 assists');
      assert.ok(await page.locator('#news .nw-ev2 .rt-badge').count() >= 3, 'scorers with ratings on plates');
      assert.match(await page.locator('#news .nw-feed').innerText(), /100-й гол[\s\S]*Ваша позиция 24[\s\S]*до фиксации[\s\S]*дивидендов/);
      await page.locator('#news [data-story="sched"]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#nwStory').isVisible(), true, 'a story opens');
      assert.match(await page.locator('#nwStory').innerText(), /Расписание на сегодня/i);
      assert.ok(await page.locator('#nwStory .nw-slr').count() > 0, "today's matches on the poster");
      await page.locator('#nwStory .nw-r').click(); await page.waitForTimeout(150);
      assert.match(await page.locator('#nwStory').innerText(), /Рейтинг альянсов/i, 'a tap on the right goes to the next story');
      assert.equal(await page.locator('#nwStory .nw-tr').count(), 8, 'the alliance table after the European cups');
      await page.locator('#nwStory .nw-scta').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#ar').isVisible(), true, 'the button leads to the alliance rating');
      await page.locator('#ar [data-arback]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#news .nw-st').last().getAttribute('data-story'), 'table', 'seen stories move to the end');
      await page.locator('#news [data-nf="fr"]').click();
      assert.equal(await page.locator('#news .nw-act').count(), 0, 'filters: friends only');
      await page.locator('#news [data-nf="all"]').click();
      await page.locator('[data-tab="cups"]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#news').isVisible(), false, 'another tab leaves the news');
    });

    await check(`[${tag}] activity: Галеадор, ladder tickets, leaderboard and the summary table, Футбольный куш at 95 %, the quiz; the auction tab counts down its last day`, async () => {
      await page.locator('[data-tab="activity"]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#act').isVisible(), true, 'the activity tab opens its screen');
      assert.ok(await page.locator('#act .me-bar .balance').count(), 'coins and avatar top right');
      assert.equal(await page.locator('#act .ac-se').count(), 3, 'the season: matches, goals, assists');
      assert.ok(await page.locator('#act .ac-gt.pen').count() >= 1, 'a passed level waits for its penalty');
      const x = await page.evaluate(() => ACT.KUSH_X); assert.equal(x.length, 5, 'five points in the goal');
      assert.ok(Math.abs(x.reduce((a, b) => a + b, 0) / 5 - 0.95) < 1e-9, 'a kick returns 95 % on average');
      assert.ok(await page.locator('#act .ac-kush .ac-tmr').count(), 'the free kick counts down under its button');
      await page.locator('#act [data-gal="bcl"]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#act .ac-lv').count(), 4, 'every level of the tournament');
      await page.locator('#act [data-galpen]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#acPen').isVisible(), true, 'the penalty game opens');
      assert.equal(await page.locator('#acPen .ac-sp').count(), 5);
      await page.locator('#acPen .ac-sp').nth(2).click(); await page.waitForTimeout(900);
      assert.equal(await page.locator('#acPen .ac-sp.win, #acPen .ac-sp.lose').count(), 1, 'the kicked point shows its result');
      assert.equal(await page.locator('#acPen .ac-sp.shown').count(), 4, 'the other points open too');
      await page.locator('#acPen [data-penx]').first().click(); await page.waitForTimeout(200);
      await page.locator('#act [data-back]').click();
      await page.locator('#act .ac-more[data-open="ladder"]').click(); await page.waitForTimeout(300);
      assert.ok(await page.locator('#act .ac-tk').count() >= 4, 'active coupons as tickets');
      assert.equal(await page.locator('#act .ac-tk').first().locator('.ac-tk-r').count(), 2, 'the match in two lines');
      assert.ok(await page.locator('#act .ac-tk .ac-tmr').count() >= 1, 'a coupon that burns counts down under its button');
      await page.locator('#act [data-open="hist"]').click(); await page.waitForTimeout(200);
      assert.match(await page.locator('#act .ac-sc').innerText(), /12\.12[\s\S]*Проиграл/, 'history by short dates');
      await page.locator('#act [data-back]').click(); await page.locator('#act [data-ltab="lb"]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#act .ac-rec').count(), 3, 'record holders: level, total level, accuracy');
      await page.locator('#act .ac-rec[data-lbt="pct"]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#act .ac-t th.on').getAttribute('data-sort'), 'pct', 'the summary table sorted by the tapped record');
      assert.equal(await page.locator('#act tr.me').count(), 1, 'your row in the table');
      await page.locator('#act [data-back]').click(); await page.locator('#act [data-back]').click();
      await page.locator('#act [data-quiz="path"]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#act .ac-cp').count(), 9, 'the career path');
      await page.locator('#acGuess').fill('гирасси'); await page.locator('#act [data-qgo]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#act .ac-try.ok').count(), 1, 'the right answer is accepted');
      await page.locator('[data-tab="activity"]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#act .ac-se').count(), 3, 'the tab goes back to its start');
      await page.locator('[data-tab="cups"]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#act').isVisible(), false, 'another tab leaves the activity');
      await page.evaluate(() => TN.open({ kind: 'real', code: 'bundesliga', tab: 'table' })); await page.waitForTimeout(300);
      assert.match(await page.locator('#tn [data-ttab="auction"] .tn-aucd').innerText(), /^\d{2}:\d{2}:\d{2}$/, 'the auction tab: a gavel and a countdown in its last 24 hours');
      await page.locator('#tn [data-tback]').click(); await page.waitForTimeout(200);
    });

    await check(`[${tag}] profile: the avatar opens it; compact header with PWR, date and the trophy shelf; tabs; calendar first; career with transfers; someone else's profile without the wallet`, async () => {
      await page.locator('#profileBtn').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#prof').isVisible(), true, 'the avatar opens your profile');
      assert.ok(await page.locator('#prof .me-bar .balance').count(), 'coins and avatar top right');
      assert.match(await page.locator('.pf-hero h1').innerText(), /Юрий Смусенко/);
      assert.match(await page.locator('.pf-hero .pf-pwr.big').innerText(), /PWR\s*57/i);
      assert.match(await page.locator('.pf-since').innerText(), /^\d{2}\.\d{2}\.\d{2}$/, 'the account date, short');
      assert.ok(await page.locator('.pf-shelf .pf-tro').count() >= 10, 'the trophy shelf in the header, swiped sideways');
      assert.ok(await page.locator('.pf-tro[data-top]').evaluate(e => +getComputedStyle(e).getPropertyValue('--s') > 0.95), 'the most valuable trophy stands in the middle, biggest');
      assert.ok(await page.locator('.pf-subs').count() && !(await page.locator('.pf-hero').innerText()).match(/друз/i), 'followers only, with their icon');
      assert.deepEqual(await page.locator('.pf-tabs button').allInnerTexts(), ['ОБЗОР', 'МАТЧИ', 'КАРЬЕРА', 'СТАТИСТИКА', 'ТУРНИРЫ', 'ТРОФЕИ']);
      assert.equal((await page.locator('.pf-pane h2').first().innerText()).trim(), 'Календарь', 'the calendar comes first');
      assert.equal(await page.locator('.pf-pane .pf-fx').first().locator('.tm').count(), 2, 'matches in two lines');
      assert.ok(await page.locator('.pf-pane .pf-fx.w .rs').count() && await page.locator('.pf-pane .pf-fx .pf-evi').count(), 'the result and what the player did, as in FlashScore');
      assert.ok(await page.locator('.pf-hero .pf-ct').count() >= 5, 'the career tiles in the header');
      assert.equal(await page.locator('.pf-avw .pf-pwr').count(), 1, 'PWR under the avatar');
      assert.equal(await page.locator('#prof .pf-bar .pf-tok button').count(), 2, 'your tokens and inventory next to the balance');
      await page.locator('.pf-tabs [data-tab2="car"]').click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('.pf-chips .pf-chip').count(), 7, 'seven roles in the career');
      await page.locator('[data-transfer]').click(); await page.waitForTimeout(200);
      await page.locator('[data-league="epl"]').click(); await page.waitForTimeout(200);
      assert.ok(await page.locator('.pf-cl').count() >= 10, 'fan clubs with PWR, price and players');
      await page.locator('#prof [data-back]').click(); await page.locator('#prof [data-back]').click(); await page.waitForTimeout(200);
      await page.locator('.pf-tabs [data-tab2="cup"]').click(); await page.locator('.pf-cup[data-hall="0"]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#pfSheet .pf-hs').first().locator('.m-team').count(), 2, 'the hall of fame shows the final in two lines');
      await page.locator('#pfScrim').click({ position: { x: 10, y: 10 } }); await page.waitForTimeout(300);
      await page.locator('[data-tab="cups"]').click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#prof').isVisible(), false, 'a tab closes the profile');
      await page.locator('[data-tab="news"]').click(); await page.waitForTimeout(300);
      await page.locator('#news [data-prof="Мира Ветрова"]').click(); await page.waitForTimeout(300);
      assert.match(await page.locator('.pf-hero h1').innerText(), /Мира Ветрова/, "a friend's profile");
      assert.equal(await page.locator('#prof .pf-tok').count(), 0, "no wallet in someone else's profile");
      assert.ok(await page.locator('.pf-acts [data-follow]').count(), 'add to friends');
      await page.locator('[data-tab="cups"]').click(); await page.waitForTimeout(300);
    });

    await check(`[${tag}] player rating and tennis rating: from «Все турниры»; detail by a swipe, the coefficient, two filter rows`, async () => {
      await page.locator('#catalogBtn').click(); await page.waitForTimeout(400);
      await page.locator('#drawer [data-rank]', { hasText: 'Рейтинг игроков' }).click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#pr').isVisible(), true, 'the player rating opens');
      assert.match(await page.locator('#pr .ar-ttl').innerText(), /Рейтинг игроков/);
      assert.match(await page.locator('#pr .ar-cbtn').innerText(), /Восточная конференция/, 'your alliance first');
      assert.equal(await page.locator('#pr .pr-t thead .grp').count(), 1, 'folded: the name and the totals');
      assert.equal(await page.locator('#pr tbody tr.in').count(), 11, 'the top 11 make the squad');
      assert.match(await page.locator('#pr .pr-pin').innerText(), /Вы/, 'your row is pinned');
      await page.evaluate(() => PR.setDet(true)); await page.waitForTimeout(150);
      assert.equal(await page.locator('#pr .pr-t thead .grp').count(), 10, 'the detail: every tournament');
      assert.equal(await page.locator('#pr .pr-who .tx').first().isVisible(), false, 'the names fold away in the detail');
      await page.evaluate(() => PR.setDet(false));
      await page.locator('#pr [data-prcoef]').click();
      assert.match(await page.locator('#pr tbody td.k').first().innerText(), /^\d+\.\d\d$/, 'weighted goals with decimals');
      await page.locator('#pr [data-prcol="Red"]').click();
      assert.equal(await page.locator('#pr [data-prcol="Red"]').getAttribute('aria-checked'), 'true');
      await page.locator('#pr [data-prback]').click();
      await page.evaluate(() => TR.open()); await page.waitForTimeout(200);
      assert.deepEqual(await page.locator('#trn .tr-tour button').allInnerTexts(), ['ATP', 'WTA', 'Микст']);
      assert.deepEqual(await page.locator('#trn .tr-kind button').allInnerTexts(), ['Одиночный', 'Парный', 'Гонка', 'Гонка пар']);
      await page.locator('#trn [data-trtour="mix"]').click();
      assert.deepEqual(await page.locator('#trn .tr-kind button').allInnerTexts(), ['Рейтинг', 'Гонка'], 'the second row follows the first');
      assert.match(await page.locator('#trn .tr-r.me').innerText(), /493/);
      await page.locator('#trn [data-trback]').click();
    });

    await check(`[${tag}] alliance rating: from «Все турниры», compass of 8 conferences + «Все», 3 months from the chosen one, team details, no «Т»`, async () => {
      await page.locator('#catalogBtn').click(); await page.waitForTimeout(400);
      await page.locator('#drawer [data-rank]', { hasText: 'Рейтинг альянсов' }).click(); await page.waitForTimeout(300);
      assert.equal(await page.locator('#ar').isVisible(), true, 'the screen opens');
      assert.match(await page.locator('#ar .ar-cbtn').innerText(), /Западная конференция/);
      assert.equal(await page.locator('#ar .ar-t.al tbody tr').count(), 4, 'four alliances of the conference');
      // the compass: 8 sides + «Все» in the middle
      await page.locator('#ar [data-arrose]').click();
      assert.equal(await page.locator('#arRose [data-arconf]').count(), 9);
      assert.equal(await page.locator('#arRose .ar-grid button').nth(4).getAttribute('data-arconf'), 'all', '«Все» in the centre');
      await page.locator('#arRose [data-arconf="all"]').click();
      assert.match(await page.locator('#ar .ar-cbtn').innerText(), /Все конференции/);
      assert.equal(await page.locator('#ar .ar-t.al tbody tr').count(), 32, 'all 32 alliances');
      // rating: always the chosen month and the two before it
      await page.locator('#ar [data-artab="rating"]').click();
      const heads = async () => (await page.locator('#ar .ar-t.rt thead th').allInnerTexts()).map(x => x.trim());
      assert.deepEqual((await heads()).slice(2), ['О', "Dec'26", "Nov'26", "Oct'26"]);
      await page.locator('#ar [data-armenu]').click(); await page.locator('#ar [data-armonth="Nov\'26"]').click();
      assert.deepEqual((await heads()).slice(2), ['О', "Nov'26", "Oct'26", "Sep'26"], 'Nov chosen → Nov, Oct, Sep');
      // an alliance of a conference: its teams with the three months
      await page.locator('#ar [data-arrose]').click(); await page.locator('#arRose [data-arconf="e"]').click();
      assert.equal(await page.locator('#ar .ar-chip').count(), 5, '«Все» + 4 alliances');
      await page.locator('#ar .ar-chip').nth(1).click();
      assert.ok(await page.locator('#ar .ar-t.rt tbody tr').count() >= 7);
      assert.equal(await page.locator('#ar .ar-hs .ar-t.rt').count(), 1, 'the rating table scrolls sideways inside its own box');
      assert.equal(await page.locator('#ar .ar-dot.sm').count(), 0, 'no colour dots after names: letters on the avatars');
      // a swipe goes round the compass: Восточная → Юго-восточная
      await page.evaluate(() => { const el = document.querySelector('#ar .ar-conf'), r = el.getBoundingClientRect(), t = x => new Touch({ identifier: 1, target: el, clientX: x, clientY: r.top + 10 });
        el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(300)] })); el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [t(150)] })); });
      assert.match(await page.locator('#ar .ar-cbtn').innerText(), /Юго-восточная/);
      // teams: no «Т» column
      await page.locator('#ar [data-artab="teams"]').click();
      const th = (await page.locator('#ar .ar-t.tm').first().locator('th').allInnerTexts()).map(x => x.trim());
      assert.deepEqual(th, ['#', 'Название', 'М', 'О', 'В', 'Н', 'П']);
      // a team → «Детализация очков» with the three months
      await page.locator('#ar .ar-t.tm tbody tr').first().click();
      assert.match(await page.locator('#ar .ar-ttl').innerText(), /Детализация очков/);
      assert.equal(await page.locator('#ar .ar-mc').count(), 3);
      assert.match(await page.locator('#ar .ar-sum').innerText(), /очк\. = [\d,]+ за матчи \+ [\d,]+ бонус/);
      assert.ok(await page.locator('#ar .ar-th .ar-badge').count() === 1, 'the alliance letters sit on the avatar');
      await page.locator('#ar [data-arback]').click(); await page.locator('#ar [data-arback]').click();
      assert.equal(await page.locator('#ar').isVisible(), false, 'back closes the screen');
    });

    await check(`[${tag}] touch targets ≥ 44px`, async () => {
      for (const sel of ['#catalogBtn', '#searchBtn', '#profileBtn', '.day', '.t-rail', '.t-icon', '.tab', '.section-h']) {
        const b = await box(sel);
        assert.ok(b.width >= 44 && b.height >= 44, `${sel} ${b.width}x${b.height}`);
      }
    });

    await page.close();
  }

  // the guided tour, walked end to end like a first-time visitor
  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    const tag = `${vp.width}`;
    const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 2, reducedMotion: 'reduce', ignoreHTTPSErrors: true, colorScheme: 'dark' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url + '?tour');
    await check(`[${tag}] tour: 16 steps, «Далее» everywhere, yellow only for the action`, async () => {
      const tip = page.locator('.tour-tip');
      await tip.waitFor();
      const step = async n => { await page.waitForFunction(n => document.querySelector('.tour-n')?.textContent.includes(`${n} из`), n, { timeout: 8000 }); await page.waitForTimeout(700); };
      const next = async () => page.locator('.tour-next').click();
      const onScreen = async n => {
        await page.screenshot({ path: path.join(SHOTS, `${tag}-tour-${String(n).padStart(2, '0')}.png`) });
        const b = await tip.boundingBox();
        assert.ok(b.y >= 0 && b.y + b.height <= vp.height, `step ${n}: tip off screen (${b.y})`);
        assert.equal(await page.locator('.tour-next').count(), 1, `step ${n}: «Далее» missing`);
        const col = await page.evaluate(() => [getComputedStyle(document.querySelector('.tour-n')).color, getComputedStyle(document.querySelector('.tour-tx')).color]);
        assert.ok(col.every(c => c !== ACCENT_TXT), `step ${n}: only the action may be yellow`);
      };
      const ACCENT_TXT = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent-text').trim() === '#FFD23F' ? 'rgb(255, 210, 63)' : '');
      const hold = async loc => { await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(750); await page.mouse.up(); };
      await step(1); await onScreen(1);
      assert.match(await page.locator('.tour-tx .tour-act').textContent(), /Нажмите/);
      await page.locator('#searchBtn').click({ force: true });
      assert.match(await page.locator('.tour-n').textContent(), /1 из 16/, 'a tap outside the spotlight must be ignored');
      await page.locator('#catalogBtn').click();
      await step(2); await onScreen(2); await next();
      await step(3); await onScreen(3);
      await next();
      assert.ok(await page.locator('.tour.tipoff').count(), '«Далее» on the free step hides the tip');
      await page.locator('#drawer [data-drsport="tennis"]').click();
      await page.locator('#drawer [data-dnode]', { hasText: 'ATP 500' }).click();
      assert.match(await page.locator('#drawer').innerText(), /Роттердам/, 'free play must let the catalog work');
      await page.locator('#drawer [data-drsport="foot"]').click();
      await page.locator('#drawer [data-close]').click();
      await step(4); await onScreen(4);
      await page.locator('.tour-back').click();
      await step(3);
      assert.ok(await page.locator('#drawer.show').count(), 'back must reopen the catalog');
      await page.locator('#drawer [data-close]').click();
      await step(4); await next();
      await step(5); await onScreen(5);
      assert.match(await page.locator('.tour-tx').textContent(), /Число матчей[\s\S]*заглушка[\s\S]*Разверните турнир/);
      await page.locator('.t[data-id="ucl"] [data-rail]').click();
      await step(6); await onScreen(6);
      const real = await page.locator('.t[data-id="ucl"] .m-sc').allInnerTexts();
      await page.locator('.t[data-id="ucl"] .sw').click();
      await step(7); await onScreen(7);
      { const t = await tip.boundingBox(), m = await page.locator('.t[data-id="ucl"] .matches').boundingBox();
        assert.ok(t.y + t.height <= m.y + 2, 'the tip must not cover the matches on step 7'); }
      assert.notDeepEqual(await page.locator('.t[data-id="ucl"] .m-sc').allInnerTexts(), real, 'scores must change with the switch');
      await page.locator('.t[data-id="ucl"] .sw').click();
      assert.deepEqual(await page.locator('.t[data-id="ucl"] .m-sc').allInnerTexts(), real, 'the switch must stay playable on step 7');
      await page.locator('.t[data-id="ucl"] .sw').click();
      await next();
      await step(8);
      await page.locator('.t[data-id="ucl"] .tl-node').nth(2).click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.t[data-id="ucl"] .tl-card').count(), 1, 'milestones must open their notes during the tour');
      await onScreen(8);
      const sc = await page.locator('#scroll').evaluate(n => n.scrollTop);
      await page.mouse.wheel(0, 600); await page.waitForTimeout(300);
      assert.equal(await page.locator('#scroll').evaluate(n => n.scrollTop), sc, 'the screen must not scroll during a spotlight step');
      await next();
      await step(9); await onScreen(9);
      assert.match(await page.locator('.tour-act').textContent(), /Зажмите карточку турнира и добавьте свой первый турнир/);
      await hold(page.locator('.t[data-id="ucl"] .t-main'));
      await step(10); await onScreen(10);
      assert.equal(await page.locator('[data-fold="fav"] + .cards .t[data-id="ucl"]').count(), 1, 'the long press must add to favourites');
      assert.match(await page.locator('.tour-tx').textContent(), /Избранные[\s\S]*так же/);
      await next();
      await step(11); await onScreen(11);
      await page.locator('.t[data-id="g5"] [data-rail]').click();
      await step(12); await onScreen(12);
      assert.match(await page.locator('.tour-tx').textContent(), /также отмечены/);
      await page.locator('.tour-back').click();
      await step(11);
      assert.equal(await page.locator('.t[data-id="g5"].open').count(), 1, 'a card the visitor opened must stay open');
      await next();
      await step(12);
      await next();
      await step(13); await onScreen(13);
      await page.locator('.t[data-id="g5"] .lg-h').nth(1).click();
      assert.ok(await page.locator('.t[data-id="g5"] .lg.open').count(), 'leagues must open during the free step');
      assert.match(await page.locator('.tour-n').textContent(), /13 из/);
      await next();
      await step(14); await onScreen(14);
      assert.equal(await page.locator('.t[data-id="g5"].open').count(), 0, '«Далее» must fold BIG 5');
      await page.locator('#hintDn').click();
      await step(15); await onScreen(15); await next();
      await step(16); await onScreen(16);
      assert.match(await page.locator('.tour-tx').textContent(), /Здесь теперь — портфель акций/);
      await page.locator('.tour-next', { hasText: 'Готово' }).click();
      await page.waitForTimeout(300);
      assert.equal(await page.locator('.tour').count(), 0, 'tour did not close');
      await hold(page.locator('.t[data-id="ucl"] .t-main'));
      await page.waitForTimeout(300);
      assert.equal(await page.locator('[data-fold="real"] + .cards .t[data-id="ucl"]').count(), 1, 'a removed favourite must return to its block');
      assert.deepEqual(errors, [], errors.join(' | '));
    });
    await page.close();
  }

  {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await page.goto(url + '?tour');
    await check('[390] tour can be skipped at any step', async () => {
      await page.locator('.tour-skip').click();
      await page.waitForTimeout(200);
      assert.equal(await page.locator('.tour').count(), 0);
      await page.locator('.t[data-id="ucl"] [data-rail]').click();
      await page.waitForTimeout(300);
      assert.ok(await page.locator('.t[data-id="ucl"].open').count(), 'the screen must work after skipping');
    });
    await page.close();
  }

  await browser.close();
  srv.close();
  for (const r of results) console.log(r[0] === 'ok' ? '  ✓' : '  ✗', r[1], r[2] ? `— ${r[2]}` : '');
  const failed = results.filter(r => r[0] !== 'ok').length;
  console.log(`\n${results.length - failed}/${results.length} passed. Screenshots: tests/__screenshots__/`);
  process.exit(failed ? 1 : 0);
})();
