#!/usr/bin/env node
// Scrapes current football standings from flashscore.com into data/flashscore/latest.json.
// Usage: npm run flashscore
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const BASE = 'https://www.flashscore.com/football/';
const LEAGUES = {
  epl: 'england/premier-league',
  bundesliga: 'germany/bundesliga',
  laliga: 'spain/laliga',
  seriea: 'italy/serie-a',
  ligue1: 'france/ligue-1',
  por: 'portugal/liga-portugal',
};
const EUROCUPS = {
  ucl: 'europe/champions-league',
  uel: 'europe/europa-league',
  uecl: 'europe/conference-league',
};
const OUT = path.join(__dirname, '..', '..', 'data', 'flashscore', 'latest.json');

async function readTable(page, slug) {
  const url = `${BASE}${slug}/standings/`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // Cookie banner (OneTrust) — accept if shown.
  const cookie = page.locator('#onetrust-accept-btn-handler');
  if (await cookie.isVisible({ timeout: 3000 }).catch(() => false)) {
    await cookie.click().catch(() => {});
  }
  await page.waitForSelector('.ui-table__row .tableCellParticipant__name', { timeout: 30000 });
  await page.waitForTimeout(500);
  const rows = await page.evaluate(() => {
    // Only the first table on the page (the overall standings).
    const table = document.querySelector('.ui-table');
    const toInt = (s) => {
      const n = parseInt(String(s || '').replace(/[^\d-]/g, ''), 10);
      return Number.isFinite(n) ? n : null;
    };
    return [...table.querySelectorAll('.ui-table__row')].map((r) => {
      const values = r.querySelectorAll('.table__cell--value');
      return {
        pos: toInt(r.querySelector('.tableCellRank')?.textContent),
        team: r.querySelector('.tableCellParticipant__name')?.textContent.trim(),
        played: toInt(values[0]?.textContent),
        points: toInt(r.querySelector('.table__cell--points')?.textContent),
      };
    });
  });
  for (const r of rows) {
    if (r.pos == null || !r.team || r.played == null || r.points == null) {
      throw new Error(`Incomplete row on ${url}: ${JSON.stringify(r)}`);
    }
  }
  return rows;
}

async function scrapeTables(browser) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 2000 } });
  const out = { fetched_at: new Date().toISOString(), leagues: {}, eurocups: [] };
  try {
    for (const [key, slug] of Object.entries(LEAGUES)) {
      const rows = await readTable(page, slug);
      out.leagues[key] = rows.map((r) => [r.pos, r.team, r.played, r.points]);
      console.log(`${key}: ${rows.length} rows`);
    }
    for (const [comp, slug] of Object.entries(EUROCUPS)) {
      const rows = await readTable(page, slug);
      for (const r of rows) out.eurocups.push({ team: r.team, comp, pos: r.pos, played: r.played, points: r.points });
      console.log(`${comp}: ${rows.length} rows`);
    }
  } finally {
    await page.close();
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n');
  console.log(`Wrote ${OUT} (fetched_at ${out.fetched_at})`);
  return out;
}

module.exports = { scrapeTables, LEAGUES, EUROCUPS };

if (require.main === module) {
  (async () => {
    const browser = await chromium.launch();
    try {
      await scrapeTables(browser);
    } finally {
      await browser.close();
    }
  })().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
