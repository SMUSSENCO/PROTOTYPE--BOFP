#!/usr/bin/env node
// Live feed: flashscore.com -> market maker (Supabase RPC mm_ingest).
//
//  - every 15 minutes: scrape the 6 league tables + 3 eurocup league-phase tables and POST them;
//  - reads the day's fixtures (flashscore day feed) of the 9 competitions, keeps the matches of the 28 market clubs;
//  - from 5 minutes before kick-off until the final whistle: every 60 s POST the score for BOTH teams
//    (posted only once flashscore shows the match as live — no score is ever made up);
//  - at the final whistle: POST status "finished" once, then re-scrape and POST the tables.
//
// Usage: BOFP_INGEST_TOKEN=... npm run flashscore:feed
//        ... feed.cjs --test        one table POST + one live POST (a match on now, else the latest finished one), then exit
//        ... feed.cjs --until-done  exit once every tracked match of today (Moscow day) has finished
const { chromium } = require('playwright');
const { scrapeTables } = require('./scrape.cjs');

const RPC = 'https://amlgbsztwdfilmcrqsoz.supabase.co/rest/v1/rpc/mm_ingest';
// Public anon key (same as prototype/tournaments/market-api.js).
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFtbGdic3p0d2RmaWxtY3Jxc296Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0Nzk4NDksImV4cCI6MjExMjA1NTg0OX0.BeJWY9l2fr58Ly27QCg-nw-Z-rqaJYHsxXTlJB7390Y';
const TOKEN = process.env.BOFP_INGEST_TOKEN || '';

const FEED = 'https://global.flashscore.ninja/2/x/feed/';
const TABLES_EVERY = 15 * 60e3;
const FIXTURES_EVERY = 15 * 60e3;
const LIVE_EVERY = 60e3;
const PRE_KICKOFF = 5 * 60e3;

// Competition pages (flashscore league URL path, exact).
const COMPS = {
  '/football/england/premier-league/': 'Premier League',
  '/football/germany/bundesliga/': 'Bundesliga',
  '/football/spain/laliga/': 'LaLiga',
  '/football/italy/serie-a/': 'Serie A',
  '/football/france/ligue-1/': 'Ligue 1',
  '/football/portugal/liga-portugal/': 'Liga Portugal',
  '/football/europe/champions-league/': 'Champions League',
  '/football/europe/europa-league/': 'Europa League',
  '/football/europe/conference-league/': 'Conference League',
};

// The 28 market clubs: market name -> names used by flashscore.
const CLUBS = {
  'Arsenal': ['Arsenal'], 'Aston Villa': ['Aston Villa'], 'Atalanta': ['Atalanta'],
  'Atletico Madrid': ['Atl. Madrid', 'Atletico Madrid'], 'Barcelona': ['Barcelona'],
  'Bayer Leverkusen': ['Bayer Leverkusen', 'Leverkusen'], 'Bayern Munich': ['Bayern Munich', 'Bayern'],
  'Borussia Dortmund': ['Dortmund', 'Borussia Dortmund'], 'Chelsea': ['Chelsea'], 'Crystal Palace': ['Crystal Palace'],
  'FC Porto': ['FC Porto', 'Porto'], 'Fiorentina': ['Fiorentina'], 'Inter': ['Inter', 'Inter Milan'],
  'Juventus': ['Juventus'], 'Lazio': ['Lazio'], 'Liverpool': ['Liverpool'], 'Manchester City': ['Manchester City'],
  'Manchester United': ['Manchester Utd', 'Manchester United'], 'AC Milan': ['AC Milan'], 'Napoli': ['Napoli'],
  'Newcastle': ['Newcastle', 'Newcastle Utd'], 'PSG': ['PSG', 'Paris SG'], 'Real Madrid': ['Real Madrid'],
  'AS Roma': ['AS Roma', 'Roma'], 'Benfica': ['Benfica'], 'Sporting CP': ['Sporting CP', 'Sporting Lisbon'],
  'Tottenham': ['Tottenham'], 'Villarreal': ['Villarreal'],
};
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const CLUB_BY_NAME = new Map();
for (const [club, names] of Object.entries(CLUBS)) for (const n of [club, ...names]) CLUB_BY_NAME.set(norm(n), club);
const marketClub = (team) => CLUB_BY_NAME.get(norm(team)) || null;

// flashscore detailed status (AC) for a match that is over (AB = 3)
const FINISHED_AC = new Set(['3', '10', '11']); // full time, after extra time, after penalties

const ts = () => new Date().toISOString();
const log = (...a) => console.log(`[${ts()}]`, ...a);
const msk = (sec) => new Date(sec * 1000).toLocaleString('en-GB', { timeZone: 'Europe/Moscow', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const mskDay = (ms) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Europe/Moscow' });

async function post(payload, what) {
  const body = JSON.stringify({ p_token: TOKEN, p_payload: payload });
  try {
    const res = await fetch(RPC, {
      method: 'POST',
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body,
    });
    const text = await res.text();
    log(`POST ${what} -> HTTP ${res.status} ${text}`);
    return res.ok;
  } catch (e) {
    log(`POST ${what} -> FAILED ${e.message}`);
    return false;
  }
}

// ---- flashscore day feed --------------------------------------------------------------
function parseFeed(text) {
  const matches = [];
  let comp = null;
  for (const rec of text.split('¬~')) {
    const f = {};
    for (const kv of rec.split('¬')) {
      const i = kv.indexOf('÷');
      if (i > 0 && !(kv.slice(0, i) in f)) f[kv.slice(0, i)] = kv.slice(i + 1);
    }
    if ('ZA' in f) { comp = COMPS[f.ZL] || null; continue; }
    if (!('AA' in f) || !comp) continue;
    const home = f.AE, away = f.AF;
    if (!marketClub(home) && !marketClub(away)) continue;
    const num = (v) => (v == null || v === '' ? null : (Number.isFinite(+v) ? +v : null));
    matches.push({
      id: f.AA, comp, home, away, kickoff: +f.AD, ab: f.AB, ac: f.AC,
      hs: num(f.AG), as: num(f.AH),
    });
  }
  return matches;
}

class Flashscore {
  constructor(browser) { this.browser = browser; this.page = null; this.sign = 'SW9D1eZo'; }
  async open() {
    if (this.page) await this.page.close().catch(() => {});
    this.page = await this.browser.newPage();
    // no images / media: faster, and fewer blocked hosts
    await this.page.route('**/*', (r) => (['image', 'media', 'font'].includes(r.request().resourceType()) ? r.abort() : r.continue()));
    this.page.on('request', (r) => { const s = r.headers()['x-fsign']; if (s) this.sign = s; });
    await this.page.goto('https://www.flashscore.com/football/', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await this.page.waitForTimeout(3000);
  }
  async day(d) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (!this.page) await this.open();
        const r = await this.page.evaluate(async ({ url, sign }) => {
          const res = await fetch(url, { headers: { 'x-fsign': sign }, cache: 'no-store' });
          return { status: res.status, text: await res.text() };
        }, { url: `${FEED}f_1_${d}_0_en_1`, sign: this.sign });
        if (r.status !== 200 || !r.text.startsWith('SA÷')) throw new Error(`feed day ${d}: HTTP ${r.status}, ${r.text.length} bytes`);
        return parseFeed(r.text);
      } catch (e) {
        log(`flashscore feed error (${e.message}); reopening page`);
        await this.open().catch((e2) => log(`reopen failed: ${e2.message}`));
      }
    }
    throw new Error(`flashscore day feed ${d} unavailable`);
  }
}

function liveRows(m, status) {
  return [
    { team: m.home, gf: m.hs, ga: m.as, status, opp: m.away },   // the opponent: its place sets how much a result opens the corridor
    { team: m.away, gf: m.as, ga: m.hs, status, opp: m.home },
  ];
}
const describe = (m) => `${m.home} ${m.hs ?? '-'}:${m.as ?? '-'} ${m.away} (${m.comp}, ${msk(m.kickoff)} MSK, AB=${m.ab} AC=${m.ac})`;
const isLive = (m) => m.ab === '2' && m.hs != null && m.as != null;
const isFinished = (m) => m.ab === '3' && FINISHED_AC.has(m.ac) && m.hs != null && m.as != null;
const isOff = (m) => m.ab === '3' && !FINISHED_AC.has(m.ac); // postponed / cancelled / abandoned …

async function postTables(browser, why) {
  try {
    const t = await scrapeTables(browser);
    return await post({ leagues: t.leagues, eurocups: t.eurocups }, `tables (${why})`);
  } catch (e) {
    log(`table scrape FAILED: ${e.message}`);
    return false;
  }
}

async function testMode(browser, fs) {
  await postTables(browser, 'test');
  const all = [...(await fs.day(0)), ...(await fs.day(-1))];
  const live = all.filter(isLive);
  if (live.length) {
    for (const m of live) log('live now:', describe(m));
    await post({ live: live.flatMap((m) => liveRows(m, 'live')) }, `live test (${live.length} match(es) on now)`);
    return;
  }
  const done = all.filter(isFinished).sort((a, b) => b.kickoff - a.kickoff)[0];
  if (!done) { log('no live or finished match of the market clubs in the last two days'); return; }
  log('no match on now; latest finished:', describe(done));
  await post({ live: liveRows(done, 'finished') }, 'live test (latest finished match)');
}

async function main() {
  if (!TOKEN) { console.error('BOFP_INGEST_TOKEN is not set'); process.exit(2); }
  const args = new Set(process.argv.slice(2));
  const browser = await chromium.launch();
  const fs = new Flashscore(browser);
  if (args.has('--test')) {
    try { await testMode(browser, fs); } finally { await browser.close(); }
    return;
  }

  const matches = new Map(); // id -> match (+ state)
  const today = mskDay(Date.now());
  let nextTables = 0, nextFixtures = 0, nextLive = 0;

  const merge = (list) => {
    for (const m of list) {
      const old = matches.get(m.id);
      // a match already over when first seen (e.g. yesterday's) is not re-posted
      const stale = !old && (isFinished(m) || isOff(m)) && m.kickoff * 1000 < Date.now() - 3 * 3600e3;
      if (!old) log(stale ? 'already over, not posted:' : 'tracking:', describe(m));
      matches.set(m.id, Object.assign(old || { done: stale }, m));
    }
  };

  for (;;) {
    const now = Date.now();
    try {
      if (now >= nextFixtures) {
        nextFixtures = now + FIXTURES_EVERY;
        for (const d of [-1, 0, 1]) merge(await fs.day(d));
      }
      if (now >= nextTables) {
        nextTables = now + TABLES_EVERY;
        await postTables(browser, 'every 15 min');
      }
      if (now >= nextLive) {
        nextLive = now + LIVE_EVERY;
        const inWindow = [...matches.values()].filter((m) => !m.done && now >= m.kickoff * 1000 - PRE_KICKOFF);
        if (inWindow.length) {
          // the feed is per UTC day: read the day(s) the matches in the window belong to
          const utcDay = (ms) => Math.floor(ms / 864e5);
          const days = new Set(inWindow.map((m) => utcDay(m.kickoff * 1000) - utcDay(now)));
          for (const d of days) merge(await fs.day(d));
          const rows = [];
          const ended = [];
          for (const m of inWindow) {
            if (isLive(m)) rows.push(...liveRows(m, 'live'));
            else if (isFinished(m)) { rows.push(...liveRows(m, 'finished')); ended.push(m); }
            else if (isOff(m)) { m.done = true; log('not played (postponed/cancelled/abandoned), nothing posted:', describe(m)); }
            else log('waiting for kick-off:', describe(m));
          }
          if (rows.length) {
            const ok = await post({ live: rows }, `live: ${inWindow.filter((m) => isLive(m) || isFinished(m)).map(describe).join('; ')}`);
            if (ok) for (const m of ended) { m.done = true; log('finished:', describe(m)); }
            if (ok && ended.length) { await postTables(browser, 'after final whistle'); nextTables = Date.now() + TABLES_EVERY; }
          }
        }
        if (args.has('--until-done')) {
          const todays = [...matches.values()].filter((m) => mskDay(m.kickoff * 1000) === today);
          if (todays.length && todays.every((m) => m.done)) { log('all of today\'s tracked matches are over; exiting'); break; }
        }
      }
    } catch (e) {
      log(`loop error: ${e.stack || e.message}`);
    }
    await new Promise((r) => setTimeout(r, 10e3));
  }
  await browser.close();
}

main().catch((e) => { log(`fatal: ${e.stack || e.message}`); process.exit(1); });
