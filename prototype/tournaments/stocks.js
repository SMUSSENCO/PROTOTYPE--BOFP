/* Stocks market (footer tab «Портфель»): Summary / Market / Portfolio, a club's stock card,
   the buy/sell sheet, the shareholders leaderboard and another player's trading profile.
   Uses globals from app.js: I, FLAGS, A, esc, hash, rng, toast, crest, TEAM_IMG, BOFP_TEAMS, TODAY. */
(() => {
  const q = s => document.querySelector(s);
  const fmt = (n, d = 0) => Number(n).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 1) => `${v > 0 ? '+' : ''}${fmt(v, d)}%`;
  const tone = v => v > 0 ? 'up' : v < 0 ? 'dn' : '';
  const FEE = 0.005;
  // the server's fee: 0.5 % of price × qty of every fill, rounded up to 0.01 coin
  const feeOf = (p, n) => Math.ceil(p * n / 2) / 100;

  /* ---------- icons ---------- */
  const ICO = {
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m4 16 6-6 4 4 6-7M15 7h5v5"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m4 8 6 6 4-4 6 7M15 17h5v-5"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 3.2 2.7 5.5 6 .9-4.35 4.25 1.03 6-5.38-2.83-5.38 2.83 1.03-6L3.3 9.6l6-.9z"/></svg>',
    starOn: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 3.2 2.7 5.5 6 .9-4.35 4.25 1.03 6-5.38-2.83-5.38 2.83 1.03-6L3.3 9.6l6-.9z"/></svg>',
    buy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>',
    sell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/></svg>',
    minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 12h12"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 6v12M6 12h12"/></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6"/><circle cx="17" cy="9" r="2.4"/><path d="M15.6 14.6c2.3.1 4 1.5 4.6 4"/></svg>',
    cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v3M8 20h8M9.5 17h5"/></svg>',
  };
  const COIN = () => `<img class="cn" src="${A}buffs/coin.webp" alt="">`;

  /* ---------- data ---------- */
  const LEAGUES = [['all', 'Все', null], ['epl', 'АПЛ', 'gb-eng'], ['seriea', 'Серия А', 'it'], ['laliga', 'Ла Лига', 'es'], ['ligue1', 'Лига 1', 'fr'],
    ['bundesliga', 'Бундеслига', 'de'], ['por', 'Португалия', 'pt']];
  // name, league, UEFA club ranking, price, 24h %, spread %, trades 24h, trades change %
  const RAW = [
    ['Реал Мадрид', 'laliga', 1, 14820, 0.4, 0.09, 312, 12.4], ['Арсенал', 'epl', 2, 12124, -0.2, 0.12, 205, -8.1], ['Бавария', 'bundesliga', 3, 13460, 0.8, 0.10, 288, 21.0],
    ['Ливерпуль', 'epl', 4, 11993, 1.1, 0.31, 274, 5.6], ['Интер', 'seriea', 5, 10870, -0.6, 0.44, 198, -12.3], ['Манчестер Сити', 'epl', 6, 7829, 45.0, 42.89, 380, 317.6],
    ['Барселона', 'laliga', 7, 12149, -0.1, 0.14, 244, 3.2], ['ПСЖ', 'ligue1', 8, 11320, 0.3, 0.52, 231, 9.9], ['Байер Леверкузен', 'bundesliga', 9, 9420, 1.6, 0.85, 176, 14.2],
    ['Боруссия Дортмунд', 'bundesliga', 10, 8710, -0.9, 0.73, 163, -5.5], ['Атлетико Мадрид', 'laliga', 11, 10505, 2.9, 2.23, 189, 33.0], ['Астон Вилла', 'epl', 12, 8449, 1.9, 1.92, 361, 447.0],
    ['Рома', 'seriea', 13, 6120, -1.2, 1.15, 97, -22.4], ['Тоттенхэм', 'epl', 14, 3168, 0.9, 2.49, 688, -74.4], ['Бенфика', 'por', 15, 6840, 0.5, 1.37, 121, 6.1],
    ['Порту', 'por', 16, 6215, -0.4, 1.62, 88, -14.0], ['Манчестер Юнайтед', 'epl', 17, 5605, 2.4, 1.05, 342, 51.7], ['Милан', 'seriea', 18, 8210, 0.2, 0.66, 154, 2.3],
    ['Челси', 'epl', 19, 5196, -1.9, 2.62, 488, -26.7], ['Наполи', 'seriea', 20, 7340, 1.3, 0.94, 132, 18.5], ['Ювентус', 'seriea', 21, 8030, -0.3, 0.58, 177, -3.9],
    ['Лацио', 'seriea', 22, 5476, 3.4, 1.88, 116, 64.2], ['Аталанта', 'seriea', 23, 5355, -1.4, 3.44, 616, 8.7], ['Спортинг', 'por', 24, 5992, 0.7, 1.21, 74, -9.8],
    ['Марсель', 'ligue1', 29, 5020, 0.1, 1.49, 58, -40.0], ['Лион', 'ligue1', 30, 4380, -0.5, 1.96, 33, -55.1],
    ['РБ Лейпциг', 'bundesliga', 33, 7120, 0.6, 0.97, 84, 4.4], ['Ньюкасл Юнайтед', 'epl', 34, 6640, 1.4, 1.33, 143, 27.9],
  ];
  const CLUBS = RAW.map(([n, lg, r, p, d, sp, tr, tc]) => ({ n, lg, r, p, d, sp, tr, tc }));
  const CLUB = Object.fromEntries(CLUBS.map(c => [c.n, c]));
  // the player's holdings: quantity and change against the average buy price
  const MINE = { 'Барселона': { q: 388, ch: 9.7 }, 'Челси': { q: 201, ch: 16.0 }, 'Астон Вилла': { q: 156, ch: 24.2 }, 'Ливерпуль': { q: 104, ch: 11.2 },
    'Лацио': { q: 20, ch: 291.2 }, 'Спортинг': { q: 19, ch: 3.4 }, 'Манчестер Юнайтед': { q: 4, ch: 35.4 } };
  let BALANCE = 10474725;
  const d0 = TODAY;
  const day = n => { const d = new Date(d0 + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const ORDERS = [
    { id: 75, side: 'sell', club: 'Барселона', price: 12400, done: 0, qty: 12, st: 'active', date: day(0) },
    { id: 74, side: 'buy', club: 'Спортинг', price: 5800, done: 19, qty: 80, st: 'active', date: day(-1) },
    { id: 71, side: 'sell', club: 'Манчестер Сити', price: 12090, done: 92, qty: 92, st: 'done', date: day(-1) },
    { id: 73, side: 'buy', club: 'Лацио', price: 4770, done: 0, qty: 100, st: 'active', date: day(-3) },
    { id: 72, side: 'buy', club: 'Лацио', price: 4770, done: 0, qty: 200, st: 'cancelled', date: day(-3) },
    { id: 70, side: 'buy', club: 'Челси', price: 5100, done: 201, qty: 201, st: 'done', date: day(-5) },
    { id: 69, side: 'sell', club: 'Арсенал', price: 12600, done: 0, qty: 30, st: 'cancelled', date: day(-6) },
    { id: 68, side: 'buy', club: 'Барселона', price: 11800, done: 120, qty: 120, st: 'done', date: day(-9) },
  ];
  // executed parts of an order: deterministic fills within the limit price
  const fills = o => {
    if (o.fills) return o.fills;
    if (!o.done) return [];
    const r = rng('fill' + o.id), out = [];
    let left = o.done, t = Date.parse(`${o.date}T09:40:00+03:00`);
    while (left > 0) {
      const n = Math.min(left, 1 + Math.floor(r() * Math.max(1, o.done / 2)));
      left -= n; t += (15 + Math.floor(r() * 120)) * 60000;
      out.push({ t, n, p: Math.round(o.price * (o.side === 'buy' ? 1 - r() * 0.006 : 1 + r() * 0.006)) });
    }
    return out;
  };
  const plural = (n, one, few, many) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 12 || h > 14) ? few : many; };
  const reserved = club => ORDERS.filter(o => o.club === club && o.side === 'sell' && o.st === 'active').reduce((s, o) => s + o.qty - o.done, 0);
  const DIV = {
    month: { t: 'Месячные дивиденды', sub: '4 недели', rows: [['Барселона', 0, 12, 21340, 'Ла Лига, места 1–4', 5.5], ['Астон Вилла', 0, 5, 5772, 'АПЛ, места 5–8', 4.4], ['Спортинг', 0, 1, 475, 'Португалия, места 1–2', 4.2], ['Манчестер Юнайтед', 0, 1, 96, 'АПЛ, места 9–12', 3.9]] },
    quarter: { t: 'Квартальные дивиденды', sub: '13 недель', rows: [['Барселона', 3, 36, 64020, 'Ла Лига, места 1–4', 5.5], ['Ливерпуль', 2, 20, 31180, 'АПЛ, места 1–4', 6.0], ['Челси', 1, 15, 13510, 'АПЛ, места 5–8', 4.4]] },
    year: { t: 'Годовые дивиденды', sub: 'Сезон 2024/25', rows: [['Барселона', 5, 120, 236420, 'Чемпион Ла Лиги', 12.0], ['Ливерпуль', 4, 80, 112440, 'Чемпион АПЛ', 10.0], ['Лацио', 0, 30, 8760, 'Серия А, места 1–4', 6.5]] },
  };
  let watch = new Set(['Реал Мадрид', 'Бавария']);

  /* ---------- generated market details (deterministic per club) ---------- */
  const NICKS = ['Smussenko', 'GoldenBoot', 'KaspianWolf', 'Tengri', 'Nomad_77', 'AltaiBear', 'Aruzhan', 'BigAsh', 'Dimash_K', 'Zhenis', 'Saryarka', 'IrtyshFox',
    'Kokshe', 'PamirHawk', 'Bayterek', 'SteppeKing', 'AlmatyRider', 'Turan', 'Khan_Tengri', 'Oxus', 'Burabay', 'EmbaStar', 'Silk_Road', 'Balkhash', 'Ishim',
    'Tobol', 'Zhetysu', 'Aral', 'Medeu', 'Shymbulak', 'Kazygurt', 'Akmola', 'Atyrau', 'Taraz', 'Orda', 'Kulager', 'Baiga', 'Tulpar', 'Sunkar', 'Berkut'];
  const holders = club => {
    if (STATUS !== 'demo') { const c = CLUB[club], list = (HOLD[club] || []).map(x => ({ nick: x.display_name, team: '', pct: +x.pct, qty: x.qty, ch: 0, pos: x.pos, val: x.qty * c.p })); return { total: c.held || 0, list }; }
    const c = CLUB[club], r = rng('holders' + club), total = Math.round(8000 + r() * 30000);
    const teams = (typeof BOFP_TEAMS !== 'undefined' && BOFP_TEAMS.length ? BOFP_TEAMS : [{ name: 'Томск' }]).map(t => t.name);
    let share = 6 + r() * 2;
    const list = Array.from({ length: 100 }, (_, i) => {
      const p = i === 0 ? share : (share = Math.max(0.04, share * (i < 3 ? 0.82 : 0.93 + r() * 0.04)));
      const nick = `${NICKS[(i * 7 + hash(club)) % NICKS.length]}${i > NICKS.length - 1 ? i : ''}`;
      return { nick, team: teams[(hash(club) + i * 5) % teams.length], pct: p, qty: Math.round(total * p / 100), ch: Math.round((r() * 60 - 18) * 10) / 10 };
    });
    list.sort((a, b) => b.pct - a.pct).forEach((h, i) => { h.pos = i + 1; h.val = h.qty * c.p; });
    return { total, list };
  };
  const playerBook = nick => {
    const r = rng('book' + nick), pool = [...CLUBS], out = {};
    const n = 4 + Math.floor(r() * 5);
    for (let i = 0; i < n; i++) { const c = pool.splice(Math.floor(r() * pool.length), 1)[0]; out[c.n] = { q: 5 + Math.floor(r() * 600), ch: Math.round((r() * 70 - 20) * 10) / 10 }; }
    return out;
  };
  /* ---------- demo order book: other players' levels + your open orders, changed by every trade ---------- */
  const BOOK = {}, TRADES = {};
  const book = c => {
    if (BOOK[c.n]) return BOOK[c.n];
    if (STATUS !== 'demo') return { ask: [], bid: [] };   // not read yet: nothing invented
    const half = Math.max(1, Math.round(c.p * c.sp / 100 / 2)), step = Math.max(1, Math.round(c.p * 0.0015)), r = rng('ob' + c.n);
    return (BOOK[c.n] = {
      ask: Array.from({ length: 12 }, (_, i) => ({ p: c.p + half + i * step, s: 1 + Math.floor(r() * 40) })),
      bid: Array.from({ length: 12 }, (_, i) => ({ p: c.p - half - i * step, s: 1 + Math.floor(r() * 40) })),
    });
  };
  const live = o => o.st === 'active' && o.qty > o.done;
  // one side of the book, best price first: {p, s (others), m (yours), ids}
  const levels = (c, side) => {
    const m = new Map();
    book(c)[side].forEach(x => m.set(x.p, { p: x.p, s: x.s, m: 0, mm: x.mm || 0, ids: [] }));
    ORDERS.filter(o => o.club === c.n && live(o) && (o.side === 'buy') === (side === 'bid')).forEach(o => {
      const l = m.get(o.price) || { p: o.price, s: 0, m: 0, mm: 0, ids: [] }; l.m += o.qty - o.done; l.ids.push(o.id); m.set(o.price, l);
    });
    return [...m.values()].filter(l => l.s + l.m > 0).sort((a, b) => side === 'ask' ? a.p - b.p : b.p - a.p);
  };
  const quotes = c => {
    if (STATUS !== 'demo' && !BOOK[c.n]) return { bid: c.bid || c.p - 1, ask: c.ask || c.p + 1, high: c.hi || c.p, low: c.lo || c.p, vol: c.vol24 || 0 };
    const a = levels(c, 'ask')[0], b = levels(c, 'bid')[0];
    const bid = b ? b.p : c.p - 1, ask = a ? a.p : c.p + 1;
    if (STATUS !== 'demo') return { bid, ask, high: c.hi || c.p, low: c.lo || c.p, vol: c.vol24 || 0 };
    return { bid, ask, high: Math.max(c.p, Math.round(c.p * (1 + Math.abs(c.d) / 200 + 0.002))), low: Math.min(c.p, Math.round(c.p * (1 - Math.abs(c.d) / 200 - 0.002))), vol: 20 + hash(c.n) % 160 };
  };
  // walk the opposite side up to n shares (and the limit price, if any); nothing is changed
  const sweep = (c, side, n, limit) => {
    const out = [];
    for (const l of levels(c, side === 'buy' ? 'ask' : 'bid')) {
      if (n <= 0 || (limit != null && (side === 'buy' ? l.p > limit : l.p < limit))) break;
      const k = Math.min(n, l.s + l.m); out.push({ p: l.p, n: k }); n -= k;
    }
    return { fills: out, left: n, sum: out.reduce((a, x) => a + x.p * x.n, 0) };
  };
  // take the shares out of the book: other players first, then your own resting orders (self-trade)
  const take = (c, side, fl) => {
    const opp = side === 'buy' ? 'ask' : 'bid', t = Date.now();
    fl.forEach(({ p, n }) => {
      (TRADES[c.n] || (TRADES[c.n] = [])).unshift({ t, s: n, p, up: p >= c.p });
      const lv = book(c)[opp].find(x => x.p === p);
      if (lv) { const k = Math.min(n, lv.s); lv.s -= k; n -= k; }
      ORDERS.filter(o => o.club === c.n && live(o) && o.price === p && (o.side === 'buy') === (opp === 'bid')).sort((a, b) => a.id - b.id).forEach(o => {
        if (n <= 0) return; const k = Math.min(n, o.qty - o.done); o.done += k; n -= k; settle(c, o.side, k, p);
        (o.fills || (o.fills = fills(o).slice())).push({ t, n: k, p }); if (o.done === o.qty) o.st = 'done';
      });
      c.p = p;
    });
    const qt = quotes(c); c.sp = Math.round((qt.ask - qt.bid) / qt.bid * 10000) / 100;
  };
  // your side of one fill: shares and coins, fee 0.5%
  const settle = (c, side, n, p) => {
    const h = MINE[c.n] || (MINE[c.n] = { q: 0, ch: 0 }), sum = n * p;
    if (side === 'buy') { h.q += n; BALANCE -= sum + feeOf(sum, 1); }
    else { h.q -= n; BALANCE += sum - feeOf(sum, 1); if (!h.q) delete MINE[c.n]; }
  };

  /* ---------- server mode: everything below comes from the market server (market-api.js) ----------
     The demo engine above runs only with ?demo in the address (automatic UI checks). */
  const DEMO = /[?&]demo\b/.test(location.search);
  let STATUS = DEMO ? 'demo' : 'loading', LIVE = false, ERRMSG = '', LOADING = null, AGAIN = false, LAST = 0;
  const HOLD = {}, CANDLES = {};
  if (!DEMO) { CLUBS.length = 0; Object.keys(CLUB).forEach(k => delete CLUB[k]); Object.keys(MINE).forEach(k => delete MINE[k]); ORDERS.length = 0; BALANCE = 0; watch = new Set(['Real Madrid', 'Bayern Munich']); }
  // dates as in Cyprus (the market's time zone)
  const mskDate = iso => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Nicosia' });
  const ST = { open: 'active', partial: 'active', filled: 'done', cancelled: 'cancelled' };

  function apply(snap) {
    Object.assign(CRESTS, Object.fromEntries(Object.entries(Market.CREST)));
    const list = snap.quotes.map(x => {
      // the stock's price is the price of its last trade (the middle of the book only before the first trade)
      const p = x.last || (x.bid && x.ask ? Math.round((x.bid + x.ask) / 2) : x.bid || x.ask || 0);
      return { id: x.instrument_id, n: x.name, lg: x.league, r: x.uefa_rank || 99, p, d: +x.change24_pct || 0, sp: +x.spread_pct || 0, tr: x.trades24 || 0, tc: 0,
        hi: x.high24 || p, lo: x.low24 || p, vol24: x.vol24 || 0, held: x.held || 0, warn: x.exclusion_warning, bid: x.bid, ask: x.ask };
    });
    const byId = Object.fromEntries(list.map(c => [c.id, c]));
    CLUBS.splice(0, CLUBS.length, ...list);
    Object.keys(CLUB).forEach(k => delete CLUB[k]); list.forEach(c => { CLUB[c.n] = c; });
    const fl = {};
    snap.fills.forEach(f => (fl[f.order_id] ||= []).push({ t: Date.parse(f.created_at), n: f.qty, p: f.price }));
    ORDERS.splice(0, ORDERS.length, ...snap.orders.filter(o => byId[o.instrument_id]).map(o => {
      const f = fl[o.id] || [], avg = f.length ? Math.round(f.reduce((a, x) => a + x.n * x.p, 0) / f.reduce((a, x) => a + x.n, 0)) : 0;
      return { id: o.id, side: o.side, type: o.type, club: byId[o.instrument_id].n, price: o.price || avg, done: o.filled, qty: o.qty, locked: o.locked != null ? o.locked / 100 : null, st: ST[o.status], date: mskDate(o.created_at), fills: f };
    }));
    // order books are read per stock when its card is open (loadClub); the lists use the server's best prices
    Object.keys(BOOK).forEach(k => { if (k !== S.club) delete BOOK[k]; });
    Object.keys(MINE).forEach(k => delete MINE[k]);
    snap.holdings.filter(h => h.qty > 0 && byId[h.instrument_id]).forEach(h => {
      const c = byId[h.instrument_id], avg = h.avg_cost / 100;
      MINE[c.n] = { q: h.qty, ch: avg ? Math.round((c.p - avg) / avg * 1000) / 10 : 0 };
    });
    BALANCE = snap.wallet.available / 100;
    ACC = snap.account;
    if (snap.watch) watch = new Set(snap.watch.map(id => byId[id] && byId[id].n).filter(Boolean));
  }
  let ACC = null, SOCKET = '';
  // one stock's trades and top-10 holders
  async function loadClub(name) {
    const c = CLUB[name]; if (!c) return;
    const [tr, ho, bk] = await Promise.all([Market.trades(c.id), Market.holders(c.id), Market.book(c.id)]);
    // the server book holds everyone's orders; your own part comes from your orders, the rest is "others"
    const mine = {};
    ORDERS.filter(o => o.club === name && o.st === 'active' && o.type !== 'market').forEach(o => { const k = `${o.side}|${o.price}`; mine[k] = (mine[k] || 0) + o.qty - o.done; });
    BOOK[name] = { ask: [], bid: [] };
    bk.forEach(b => { const s = b.qty - (mine[`${b.side}|${b.price}`] || 0); if (s > 0) BOOK[name][b.side === 'buy' ? 'bid' : 'ask'].push({ p: b.price, s, mm: b.mm_qty || 0 }); });
    TRADES[name] = tr.map((x, i) => ({ t: Date.parse(x.created_at), s: x.qty, p: x.price, up: i + 1 < tr.length ? x.price >= tr[i + 1].price : true }));
    HOLD[name] = ho;
  }
  const quiet = () => !S.trade && S.order == null && !S.sel && q('#sxMenu').hidden && !q('#sxModal').classList.contains('show') && !S.player;
  // read everything again; redraw unless a sheet is open (then only the data changes)
  function load(redraw = true) {
    if (DEMO) return Promise.resolve();
    // a change that comes while reading is not lost: one more read follows right after
    if (LOADING) { AGAIN = AGAIN || redraw || 'quiet'; return LOADING; }
    LOADING = (async () => {
      try {
        apply(await Market.snapshot()); Object.keys(CANDLES).forEach(k => delete CANDLES[k]);
        if (S.club) await loadClub(S.club);
        STATUS = 'live'; LIVE = true; ERRMSG = ''; LAST = Date.now();
      } catch (e) { STATUS = LIVE ? 'live' : 'error'; ERRMSG = Market.ru(e); if (LIVE) toast(`Нет связи с сервером: ${ERRMSG}`); }
      if (q('#stocks') && !q('#stocks').hidden && (redraw || quiet())) {
        keepScroll(render); if (S.club && CLUB[S.club]) keepScroll(detail, '#sxCard', '#sxCardBody');
        if (S.trade) tradeFoot();
      }
    })().finally(() => { LOADING = null; if (AGAIN) { const r = AGAIN === true; AGAIN = false; load(r); } });
    return LOADING;
  }
  function banner() {
    if (STATUS === 'demo') return '<p class="sx-banner demo">Демо-режим: сделки не уходят на сервер</p>';
    if (STATUS === 'loading') return '<p class="sx-banner">Загрузка с сервера биржи…</p>';
    if (STATUS === 'error') return `<p class="sx-banner err">Нет связи с сервером биржи: ${esc(ERRMSG)} <button data-retry>Повторить</button></p>`;
    return '';   // connected: no status line (only problems are shown)
  }
  async function submitLive() {
    const t = S.trade, c = CLUB[S.club], go = q('#sxTrade [data-tgo]');
    if (go) { go.disabled = true; go.classList.add('busy'); }
    try {
      const r = await Market.place(c.id, t.side, t.type, t.n, t.price);
      const verb = t.side === 'buy' ? 'Куплено' : 'Продано';
      toast(t.type === 'market'
        ? (r.filled === t.n ? `${verb} ${r.filled} акц. ${c.n}` : r.filled ? `${verb} ${r.filled} из ${t.n} акц.: больше встречных заявок нет` : 'Сделка не прошла: нет встречных заявок')
        : r.status === 'filled' ? `Заявка #${r.order_id} исполнена сразу: ${r.filled} акц.`
        : `Заявка #${r.order_id} на сервере, в стакане${r.filled ? `, сразу исполнено ${r.filled} акц.` : ''}`);
      closeTrade();
    } catch (e) { toast(`Сервер отклонил заявку: ${Market.ru(e)}`); if (go) { go.disabled = false; go.classList.remove('busy'); } return; }
    await load(true);
  }
  async function cancelLive(ids) {
    try {
      const n = await Market.cancel(ids);
      toast(n === 1 && ids.length === 1 ? `Заявка #${ids[0]} отменена` : `Отменено ${n} ${plural(n, 'заявка', 'заявки', 'заявок')}`);
    } catch (e) { toast(`Отмена не прошла: ${Market.ru(e)}`); }
    await load(true);
    if (S.order != null && q('#sxOrder').classList.contains('show')) orderSheet();
  }
  // chart from server candles: one point per interval, the line is the last trade of the interval
  function liveSeries(c) {
    const [n, step] = PERIODS[S.period], key = `${c.n}|${S.period}`, got = CANDLES[key];
    if (!got && LIVE) {
      CANDLES[key] = [];
      Market.candles(c.id, Math.round(step / 1000), Date.now() - n * step).then(rows => {
        CANDLES[key] = rows.map(r => ({ t: Date.parse(r.t), p: r.close, o: r.open, h: r.high, l: r.low, vol: r.volume }));
        if (S.club === c.n && S.dTab === 'chart') keepScroll(detail, '#sxCard', '#sxCardBody');
      }).catch(() => { delete CANDLES[key]; });
    }
    const pts = (got || []).slice();
    if (pts.length < 2) { const t = Date.now(); return [{ t: t - step, p: c.p, o: c.p, h: c.p, l: c.p, vol: 0 }, { t, p: c.p, o: c.p, h: c.p, l: c.p, vol: 0 }]; }
    return pts;
  }

  /* ---------- state ---------- */
  const S = { tab: 'portfolio', sum: 'most', sv: 'vol', sper: '24h', sdir: 'up', lg: 'all', mkt: 'stocks', side: 'all', st: 'all', pf: 'stocks', div: 'all',
    sort: { pf: { k: 'val', d: -1 }, mkt: { k: 'r', d: 1 }, lb: { k: 'pct', d: -1 }, other: { k: 'val', d: -1 } },
    open: new Set(), club: null, dTab: 'chart', period: '3m', dside: 'all', dst: 'all', trade: null, player: null, order: null, sel: null, selCtx: '', menu: null };

  /* ---------- small builders ---------- */
  const crestBox = c => `<span class="sx-crest">${crest(c.n)}<b class="num">${c.r}</b></span>`;
  const chips = (key, items, cur, cls = '') => `<div class="sx-chips ${cls}" role="tablist">${items.map(([k, l, extra]) => `<button class="sx-chip" data-${key}="${k}" aria-selected="${k === cur}">${l}${extra || ''}</button>`).join('')}</div>`;
  const leagueBar = () => `<div class="sx-lgs" role="tablist" aria-label="Лига">${LEAGUES.map(([k, l, f]) => `<button class="sx-lg" data-lg="${k}" aria-selected="${k === S.lg}"><span class="fl">${f ? FLAGS[f] : ICO.globe}</span>${l}</button>`).join('')}</div>`;
  const inLg = c => S.lg === 'all' || c.lg === S.lg;
  const sortHead = (key, cols) => `<div class="sx-th sx-${key}">${cols.map(([k, l, cls]) => k ? `<button class="${cls || ''} ${S.sort[key].k === k ? 'on' : ''}" data-sort="${key}:${k}">${l}<i>${S.sort[key].k === k ? (S.sort[key].d > 0 ? '↑' : '↓') : ''}</i></button>` : `<span class="${cls || ''}"></span>`).join('')}</div>`;
  const by = (key, get) => (a, b) => { const { k, d } = S.sort[key], x = get(a, k), y = get(b, k); return (typeof x === 'string' ? x.localeCompare(y, 'ru') : x - y) * d; };

  function clubRow(c, sub, attr = '', ch = c.d) {
    return `<button class="sx-row glass" data-club="${esc(c.n)}" ${attr}>${crestBox(c)}<span class="sx-nm"><b>${esc(c.n)}</b><small>${sub}</small></span>
      <span class="sx-sp num">${fmt(c.sp, 2)}%</span><span class="sx-pr num"><b>${fmt(c.p)}${COIN()}</b><small class="${tone(ch)}">${pct(ch)}</small></span></button>`;
  }
  // summary periods: shares in turnover and price change over the period (deterministic per club)
  const SPER = [['24h', '24 ч', 1, 'За 24 часа'], ['1w', 'Неделя', 7, 'За неделю'], ['1m', 'Месяц', 30, 'За месяц'], ['3m', '3 месяца', 90, 'За 3 месяца'], ['1y', 'Год', 365, 'За год']];
  const fmtShares = v => v >= 1e6 ? `${fmt(v / 1e6, 1)} млн` : v >= 1e4 ? `${fmt(v / 1e3, 0)} тыс.` : fmt(v);
  const perOf = () => SPER.find(x => x[0] === S.sper);
  const volOf = (c, p) => { const days = SPER.find(x => x[0] === p)[2]; return Math.round(c.tr * 3 * (p === '24h' ? 1 : days * (0.55 + rng('v' + c.n + p)() * 0.9))); };
  const volChg = (c, p) => p === '24h' ? c.tc : Math.round((rng('vc' + c.n + p)() - 0.45) * 120 * 10) / 10;
  const chgOf = (c, p) => p === '24h' ? c.d : Math.round((rng('c' + c.n + p)() - 0.42) * Math.sqrt(SPER.find(x => x[0] === p)[2]) * 7 * 10) / 10;

  /* ---------- tabs ---------- */
  function summary() {
    const p = S.sper, vol = S.sv === 'vol';
    const head = `<div class="seg sx-sub" role="tablist">${[['vol', 'Объём торгов'], ['chg', 'Динамика цены']].map(([k, l]) => `<button role="tab" data-sv="${k}" aria-selected="${S.sv === k}">${l}</button>`).join('')}</div>`
      + `<div class="sx-srow">${vol ? chips('sum', [['most', 'Больше'], ['least', 'Меньше']], S.sum, 'mini') : chips('sdir', [['up', `${ICO.up}Рост`], ['down', `${ICO.down}Падение`]], S.sdir, 'mini')}${chips('sper', SPER.map(([k, l]) => [k, l]), p, 'mini per')}</div>`;
    const list = CLUBS.filter(inLg).sort((a, b) => vol ? (volOf(b, p) - volOf(a, p)) * (S.sum === 'most' ? 1 : -1) : (chgOf(b, p) - chgOf(a, p)) * (S.sdir === 'up' ? 1 : -1)).slice(0, 12);
    const rows = list.map(c => vol ? clubRow(c, `${fmtShares(volOf(c, p))} акц. · <span class="${tone(volChg(c, p))}">${pct(volChg(c, p))}</span>`, '', chgOf(c, p))
      : clubRow(c, `${fmt(Math.round(c.p / (1 + chgOf(c, p) / 100)))} → ${fmt(c.p)}`, '', chgOf(c, p)));
    return head + leagueBar() + `<h3 class="sx-h">${perOf()[3]}</h3><div class="sx-list">${rows.join('')}</div>`;
  }
  function market() {
    const activeN = ORDERS.filter(o => o.st === 'active').length;
    let body = '';
    if (S.mkt === 'stocks') {
      const list = CLUBS.filter(inLg).sort(by('mkt', (c, k) => c[k]));
      body = leagueBar() + sortHead('mkt', [['r', 'Рейтинг УЕФА', 'l'], ['sp', 'Спред'], ['p', 'Цена']])
        + `<div class="sx-list">${list.map(c => clubRow(c, MINE[c.n] ? `В портфеле: ${fmt(MINE[c.n].q)}` : '—')).join('')}</div>`;
    } else if (S.mkt === 'watch') {
      const list = CLUBS.filter(c => watch.has(c.n));
      body = list.length ? `<div class="sx-list">${list.map(c => clubRow(c, MINE[c.n] ? `В портфеле: ${fmt(MINE[c.n].q)}` : '—')).join('')}</div>`
        : '<p class="sx-empty">Добавьте акции звёздочкой в карточке клуба — они появятся здесь.</p>';
    } else body = ordersHTML(ORDERS);
    return chips('mkt', [['stocks', 'Акции'], ['watch', 'Избранное'], ['orders', 'Заявки', activeN ? `<i class="badge num">${activeN}</i>` : '']], S.mkt) + body;
  }
  function ordersHTML(list, pre = '') {
    const activeN = list.filter(o => o.st === 'active').length;
    const f = list.filter(o => (S[pre + 'side'] === 'all' || o.side === S[pre + 'side']) && (S[pre + 'st'] === 'all' || o.st === S[pre + 'st']));
    const groups = {};
    for (const o of f) (groups[o.date] ||= []).push(o);
    const rows = Object.keys(groups).sort().reverse().map(d => `<h3 class="sx-h">${new Date(d + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}</h3>`
      + groups[d].map(o => {
        const c = CLUB[o.club], prog = Math.round(o.done / o.qty * 100);
        const pick = S.sel && S.selCtx === pre, can = o.st === 'active', on = pick && S.sel.has(o.id);
        const card = `<div class="sx-ord glass ${o.side} ${o.st}" data-ord="${o.id}" role="button" tabindex="0"><div class="o1"><span class="oi">${o.side === 'buy' ? ICO.buy : ICO.sell}</span><span>${o.type === 'market' ? 'Рыночная' : 'Лимитная'} заявка <em class="num">#${o.id}</em></span><span class="od">${o.st === 'cancelled' ? 'Отменена' : o.st === 'done' ? 'Исполнена' : 'Активна'}</span></div>
          <div class="o2"><span class="oclub" data-oclub="${esc(c.n)}" role="link">${crest(c.n)}<b>${esc(c.n)}</b></span><span class="num">${o.type === 'market' ? (o.price ? `≈ ${fmt(o.price)}` : 'по рынку') : `${o.side === 'buy' ? 'до' : 'от'} ${fmt(o.price)}`}${o.price ? COIN() : ''}</span><span class="oq num"><b>${o.done}</b> / ${o.qty}</span></div>
          <div class="ob"><i style="width:${prog}%"></i>${o.st === 'done' ? `<span class="ok">${ICO.check}</span>` : ''}</div></div>`;
        return pick ? `<div class="sx-pick${on ? ' on' : ''}${can ? '' : ' dis'}" data-ord="${o.id}"><span class="ck${can ? '' : ' dis'}">${on ? ICO.check : ''}</span>${card}</div>` : card;
      }).join('')).join('');
    return `<div class="sx-chips2">${chips(pre + 'side', [['all', 'Все'], ['buy', 'Покупка'], ['sell', 'Продажа']], S[pre + 'side'], 'mini')}<span class="sep"></span>
      ${chips(pre + 'st', [['all', 'Все'], ['active', 'Активные', activeN ? `<i class="badge num">${activeN}</i>` : ''], ['done', 'Исполненные'], ['cancelled', 'Отменённые']], S[pre + 'st'], 'mini')}</div>`
      + (rows || '<p class="sx-empty">Заявок нет</p>');
  }
  function bookTable(book, key) {
    const items = Object.entries(book).map(([n, h]) => ({ c: CLUB[n], q: h.q, ch: h.ch, val: h.q * CLUB[n].p, n }));
    items.sort(by(key, (x, k) => k === 'n' ? x.n : k === 'p' ? x.c.p : x[k]));
    const tq = items.reduce((s, x) => s + x.q, 0), tv = items.reduce((s, x) => s + x.val, 0);
    const tch = items.reduce((s, x) => s + x.ch * x.val, 0) / Math.max(1, tv);
    return sortHead(key, [['n', 'Клуб', 'l'], ['q', 'Кол.'], ['p', 'Цена'], ['val', 'Стоим.'], ['ch', 'Изм.']])
      + `<div class="sx-tbl">${items.map(x => `<button class="sx-tr" data-club="${esc(x.n)}"><span class="l">${crest(x.n)}<b>${esc(x.n)}</b></span><span class="num">${fmt(x.q)}</span><span class="num">${fmt(x.c.p)}</span><span class="num">${fmt(x.val)}</span><span class="num ${tone(x.ch)}">${pct(x.ch)}</span></button>`).join('')}
      <div class="sx-tr tot"><span class="l"><b>${items.length} клубов</b></span><span class="num">${fmt(tq)}</span><span></span><span class="num">${fmt(tv)}</span><span class="num ${tone(tch)}">${pct(tch)}</span></div></div>`;
  }
  function divBlock(key) {
    const d = DIV[key], total = d.rows.reduce((s, r) => s + r[3], 0);
    return `<section class="sx-div glass"><div class="dh"><div><b>${d.t}</b><small>${d.sub}</small></div><div class="dv"><b class="num">0${COIN()}</b><small>из ${fmt(total)} возможных</small></div></div>
      <div class="dth"><span>Клуб</span><span>Сделки</span><span>Кол-во</span><span>Дивиденды</span></div>
      ${d.rows.map(([n, done, need, sum, cond, rate]) => { const k = `${key}:${n}`, op = S.open.has(k); return `<button class="dtr" data-dopen="${esc(k)}" aria-expanded="${op}"><span class="l" data-club="${esc(n)}" role="link">${crest(n)}<b>${esc(n)}</b></span><span class="pill num"><i style="width:${Math.round(done / need * 100)}%"></i><em>${done}/${need}</em></span><span class="num">${fmt(MINE[n] ? MINE[n].q : 0)}</span><span class="num">${fmt(sum)}${ICO.chev}</span></button>
        ${op ? `<div class="dcond"><span>${esc(cond)}</span><span class="num">${fmt(rate, 1)}%</span><span class="num">${fmt(sum)}</span></div>` : ''}`; }).join('')}
      <div class="dtot"><span>${d.rows.length} клуба</span><span class="num">${fmt(d.rows.reduce((s, r) => s + (MINE[r[0]] ? MINE[r[0]].q : 0), 0))}</span><span class="num">${fmt(total)}</span></div></section>`;
  }
  function portfolio(book = MINE, key = 'pf') {
    if (S.pf === 'stocks' || key === 'other') return (key === 'pf' ? chips('pf', [['stocks', 'Акции'], ['div', 'Дивиденды']], S.pf) : '') + bookTable(book, key);
    const blocks = { month: divBlock('month'), quarter: divBlock('quarter'), year: divBlock('year') };
    return chips('pf', [['stocks', 'Акции'], ['div', 'Дивиденды']], S.pf)
      + chips('div', [['all', 'Все'], ['month', 'Месяц'], ['quarter', 'Квартал'], ['year', 'Год']], S.div, 'mini')
      + (S.div === 'all' ? Object.values(blocks).join('') : blocks[S.div]);
  }

  /* ---------- shell ---------- */
  /* ---------- smooth redraw: patch the page instead of rebuilding it (nothing blinks, images stay, scroll stays) ---------- */
  function morphKids(a, b) {
    const an = [...a.childNodes], bn = [...b.childNodes];
    for (let i = 0; i < bn.length; i++) {
      const x = an[i], y = bn[i];
      if (!x) { a.appendChild(y); continue; }
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && (x.id || '') !== (y.id || ''))) { a.replaceChild(y, x); continue; }
      if (x.nodeType === 3 || x.nodeType === 8) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      if (x.nodeType !== 1) continue;
      for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
      for (const at of [...y.attributes]) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
      if (x.tagName === 'INPUT' || x.tagName === 'TEXTAREA') { if (document.activeElement !== x && x.value !== y.value) x.value = y.value; continue; }
      morphKids(x, y);
    }
    for (let i = an.length - 1; i >= bn.length; i--) if (an[i].parentNode === a) a.removeChild(an[i]);
  }
  function morph(el, html) {
    if (!el) return;
    if (!el.firstChild) { el.innerHTML = html; return; }
    const t = document.createElement(el.tagName); t.innerHTML = html; morphKids(el, t);
  }
  window.morphHTML = morph;

  function render() {
    const el = q('#stocks');
    const body = S.tab === 'summary' ? summary() : S.tab === 'market' ? market() : portfolio();
    morph(el, `<div class="sx-top"><div class="sx-hd"><h1>Биржа акций</h1><div class="grp">${ACC && ACC.login === 'owner' ? '<button class="sx-botbtn" data-bot aria-label="Маркетмейкер">Бот</button>' : ''}<div class="balance glass num"><span>${fmt(BALANCE)}</span>${COIN()}</div><button class="icon-btn avatar" data-profile aria-label="Профиль">${AVATAR}</button></div></div>
      <div class="seg sx-seg" role="tablist">${[['summary', 'Сводка'], ['market', 'Рынок'], ['portfolio', 'Портфель']].map(([k, l]) => `<button role="tab" data-tab2="${k}" aria-selected="${k === S.tab}">${l}</button>`).join('')}</div></div>
      ${banner()}<div class="sx-scroll" id="sxScroll">${body}</div>`);
  }
  // re-rendering must not jump: keep the vertical position and every horizontal filter strip where it was
  const STRIPS = '.sx-chips,.sx-lgs,.sx-chips2';
  const keepScroll = (fn, root = '#stocks', sc = '#sxScroll') => {
    const box = q(sc), top = box ? box.scrollTop : 0, xs = [...document.querySelectorAll(`${root} :is(${STRIPS})`)].map(e => e.scrollLeft);
    // in the book the spread line is the anchor: it keeps its place on the screen whatever appears above it
    const sp0 = sc === '#sxCardBody' && box && q('#sxCard .sx-ob .obm'), off = sp0 ? sp0.getBoundingClientRect().top - box.getBoundingClientRect().top : null;
    fn();
    const n = q(sc); if (n) n.scrollTop = top;
    const sp1 = off != null && n && q('#sxCard .sx-ob .obm');
    if (sp1 && !S.center) n.scrollTop += sp1.getBoundingClientRect().top - n.getBoundingClientRect().top - off;
    if (S.center && sc === '#sxCardBody') centerBook();
    document.querySelectorAll(`${root} :is(${STRIPS})`).forEach((e, i) => { if (xs[i] != null) e.scrollLeft = xs[i]; });
  };

  /* ---------- stock card ---------- */
  /* full chart: price grid on the right, dates below, tap or drag to read any point */
  const PERIODS = { live: [40, 3 * 60e3], '1d': [48, 30 * 60e3], '1w': [56, 3 * 3600e3], '1m': [30, 864e5], '3m': [60, 1.5 * 864e5], '6m': [60, 3 * 864e5], '1y': [52, 7 * 864e5] };
  let SERIES = null;
  function series(c) {
    if (STATUS !== 'demo') return liveSeries(c);
    const [n, step] = PERIODS[S.period], r = rng(c.n + S.period), end = Date.parse(`${TODAY}T21:10:00+03:00`);
    const vol = { live: 0.002, '1d': 0.004, '1w': 0.009, '1m': 0.018, '3m': 0.03, '6m': 0.04, '1y': 0.05 }[S.period];
    const v = [c.p];
    for (let i = 1; i < n; i++) v.unshift(v[0] * (1 + (r() - 0.5) * vol * 2));
    // each point is one interval: open = first trade, close (the line) = last trade, high / low, volume
    return v.map((p, i) => {
      const c = Math.round(p), o = Math.round(i ? v[i - 1] : p * (1 + (r() - 0.5) * vol));
      return { t: end - (n - 1 - i) * step, p: c, o, h: Math.round(Math.max(o, c) * (1 + r() * vol * 0.5)), l: Math.round(Math.min(o, c) * (1 - r() * vol * 0.5)), vol: 1 + Math.floor(r() * 40) };
    });
  }
  const tLabel = (t, long) => new Date(t).toLocaleString('ru-RU', S.period === 'live' || S.period === '1d'
    ? { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia', ...(long ? { day: 'numeric', month: 'short' } : {}) }
    : S.period === '1y' && !long ? { month: 'short', year: 'numeric', timeZone: 'Europe/Nicosia' }
    : { day: 'numeric', month: 'short', timeZone: 'Europe/Nicosia', ...(long ? { weekday: 'short', ...(S.period === '6m' || S.period === '1y' ? { year: 'numeric' } : {}) } : {}) }).replace(' г.', '');
  const fmtBig = v => v >= 1e6 ? `${fmt(v / 1e6, 1)} М` : v >= 1e3 ? `${fmt(v / 1e3, 0)} к` : fmt(v);
  function chartSVG(c) {
    const pts = SERIES = series(c), n = pts.length;
    const lo = Math.min(...pts.map(x => x.p)), hi = Math.max(...pts.map(x => x.p));
    // round grid steps: 4 price lines that wrap the range
    const raw = (hi - lo) / 3 || 1, mag = 10 ** Math.floor(Math.log10(raw)), stepP = [1, 2, 2.5, 5, 10].map(k => k * mag).find(k => k >= raw);
    const g0 = Math.floor(lo / stepP) * stepP, grid = [0, 1, 2, 3, 4].map(i => g0 + i * stepP).filter(v => v <= hi + stepP);
    const min = grid[0], max = grid[grid.length - 1], H = 100;
    const y = v => (1 - (v - min) / Math.max(1, max - min)) * H;
    const line = pts.map((x, i) => `${i ? 'L' : 'M'}${(i / (n - 1) * 100).toFixed(2)} ${y(x.p).toFixed(2)}`).join('');
    const up = pts[n - 1].p >= pts[0].p, vmax = Math.max(...pts.map(x => x.vol));
    const ticks = [0.12, 0.5, 0.88].map(f => Math.round(f * (n - 1)));
    return `<div class="sx-cw ${up ? 'up' : 'dn'}" data-chart>
        <div class="plot"><svg viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true">
          ${grid.map(v => `<line class="gl" x1="0" x2="100" y1="${y(v)}" y2="${y(v)}"/>`).join('')}
          <path class="ar" d="${line}L100 ${H}L0 ${H}Z"/><path class="ln" d="${line}"/></svg>
          ${grid.map(v => `<span class="gy num" style="top:${y(v)}%">${fmt(v)}</span>`).join('')}
          ${ticks.map(i => `<span class="gx" style="left:${i / (n - 1) * 100}%"></span>`).join('')}
          <span class="cx" hidden></span><span class="cd" hidden></span><span class="ct" hidden></span></div>
        <div class="vols"><span class="vl">Объём</span><span class="vy num">${fmt(vmax)}</span><span class="vy0 num">0</span>${pts.map((x, i) => `<i class="${i && x.p < pts[i - 1].p ? 'r' : 'g'}" style="height:${x.vol / vmax * 100}%"></i>`).join('')}</div>
        <div class="dates num">${ticks.map(i => `<span style="left:${i / (n - 1) * 100}%">${tLabel(pts[i].t)}</span>`).join('')}</div>
      </div><div class="sx-vsum num"><span>Объём за период <b>${fmt(pts.reduce((a, x) => a + x.vol, 0))} акц.</b></span><span>Оборот <b>${fmtBig(pts.reduce((a, x) => a + x.vol * x.p, 0))}</b>${COIN()}</span></div>
      <p class="sx-hintc">Линия — цена закрытия интервала (последняя сделка). Нажмите или проведите по графику: открытие, закрытие, максимум, минимум и объём</p>`;
  }
  function pointAt(wrap, clientX) {
    const plot = wrap.querySelector('.plot'), r = plot.getBoundingClientRect(), n = SERIES.length;
    const i = Math.max(0, Math.min(n - 1, Math.round((clientX - r.left) / r.width * (n - 1)))), x = SERIES[i];
    const ys = [...plot.querySelectorAll('.gy')].map(e => [+e.textContent.replace(/\s/g, ''), parseFloat(e.style.top)]);
    const [vTop, pTop] = ys[ys.length - 1], [vBot, pBot] = ys[0];
    const top = pBot + (x.p - vBot) / (vTop - vBot || 1) * (pTop - pBot), left = i / (n - 1) * 100;
    const [cx, cd, ct] = ['.cx', '.cd', '.ct'].map(s2 => plot.querySelector(s2));
    cx.hidden = cd.hidden = ct.hidden = false;
    cx.style.left = cd.style.left = `${left}%`; cd.style.top = `${top}%`;
    ct.innerHTML = `<div class="ctd">${tLabel(x.t, true)}</div><div class="ohlc num">${[['Откр.', fmt(x.o)], ['Закр.', fmt(x.p)], ['Макс.', fmt(x.h)], ['Мин.', fmt(x.l)], ['Объём', `${fmt(x.vol)} акц.`]].map(([l, v]) => `<span><small>${l}</small><b>${v}</b></span>`).join('')}</div><div class="v num">Оборот ${fmtBig(x.vol * x.p)}${COIN()}</div>`;
    ct.classList.toggle('low', top < 55);
    wrap.querySelectorAll('.vols i').forEach((b, k) => b.classList.toggle('on', k === i));
  }
  // columns: Всего (coins at the level), Цена, Объём (shares at the level, your part tagged), Сумма (shares
  // added up from the best price outwards: how many you must buy or sell to move the price to this level)
  function bookHTML(c) {
    const qt = quotes(c), cum = side => { let t = 0; return levels(c, side).map(x => ({ ...x, v: x.s + x.m, sum: (t += x.s + x.m) })); };
    const asks = cum('ask').reverse(), bids = cum('bid');
    const mx = Math.max(1, ...asks.map(x => x.sum), ...bids.map(x => x.sum));
    const row = (x, cls) => `<div class="obr ${cls}${x.m ? ' mine' : ''}" data-p="${x.p}" data-s="${x.v}" data-sum="${x.sum}"${x.m ? ` data-ord="${x.ids[0]}"` : ''}><i style="width:${x.sum / mx * 100}%"></i>`
      + `<span class="num ot">${fmt(x.p * x.v)}</span><span class="num op">${x.mm ? '<b class="mmk" title="Заявка маркетмейкера">M</b>' : ''}${fmt(x.p)}</span>`
      + `<span class="num ov">${fmt(x.v)}${x.m ? `<em class="num" title="Ваши заявки на этой цене">${fmt(x.m)}${ICO.chevR}</em>` : ''}</span><span class="num os">${fmt(x.sum)}</span></div>`;
    return `<div class="sx-ob"><div class="obh"><span class="ot">Всего</span><span class="op">Цена</span><span class="ov">Объём</span><span class="os">Сумма</span></div>${asks.map(x => row(x, 'a')).join('')}<div class="obm num">Спред ${fmt(qt.ask - qt.bid)}${COIN()} · ${fmt((qt.ask - qt.bid) / qt.bid * 100, 2)}%</div>${bids.map(x => row(x, 'b')).join('')}</div>`;
  }
  function tradesHTML(c) {
    const r = rng('tr' + c.n); let t = Date.parse(`${TODAY}T21:10:00+03:00`), prev = c.p;
    const gen = Array.from({ length: 40 }, () => { t -= (1 + Math.floor(r() * 12)) * 60000; const p = Math.round(prev * (1 + (r() - 0.5) * 0.004)); const up = p >= prev; prev = p; return { t, s: 1 + Math.floor(r() * 4), p, up }; });
    const rows = STATUS !== 'demo' ? (TRADES[c.n] || []) : [...(TRADES[c.n] || []), ...gen];
    if (!rows.length) return `<p class="sx-empty">${TRADES[c.n] ? 'Сделок пока нет' : 'Загрузка сделок…'}</p>`;
    return `<div class="sx-trades"><div class="trh"><span>Время</span><span>Объём</span><span>Цена</span></div><div class="trl">${rows.map(x => `<div class="trr"><span class="num">${new Date(x.t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' })}</span><span class="num">${x.s}</span><span class="num ${x.up ? 'up' : 'dn'}">${fmt(x.p)}</span></div>`).join('')}</div></div>`;
  }
  function detail() {
    const c = CLUB[S.club]; if (!c) return;
    const qt = quotes(c), h = holders(c.n), mine = MINE[c.n] ? MINE[c.n].q : 0, res = reserved(c.n);
    const tabs = [['chart', 'График'], ['book', 'Стакан'], ['trades', 'Сделки'], ['orders', 'Заявки']];
    const mineOrders = ORDERS.filter(o => o.club === c.n);
    let pane = '';
    if (S.dTab === 'chart') pane = `<div class="sx-per">${chips('period', [['live', 'Live'], ['1d', '1 день'], ['1w', 'Неделя'], ['1m', 'Месяц'], ['3m', '3 месяца'], ['6m', '6 месяцев'], ['1y', 'Год']], S.period, 'mini')}</div>${chartSVG(c)}`;
    else if (S.dTab === 'book') pane = bookHTML(c);
    else if (S.dTab === 'trades') pane = tradesHTML(c);
    else pane = ordersHTML(mineOrders, 'd');
    morph(q('#sxCard'), `<div class="sx-ch"><button class="ib" data-cclose aria-label="Назад">${ICO.back}</button><span class="ttl">${crest(c.n)}${esc(c.n)}</span>
        <button class="ib star ${watch.has(c.n) ? 'on' : ''}" data-watch aria-label="${watch.has(c.n) ? 'Убрать из избранного' : 'В избранное'}">${watch.has(c.n) ? ICO.starOn : ICO.star}</button></div>
      ${tasksHTML(c)}
      <div class="sx-cb fixed">
        <div class="sx-price"><div class="big num">${fmt(c.p)}<small>,00</small>${COIN()}</div><div class="kv"><span>Объём</span><b class="num">${qt.vol}</b></div><div class="kv"><span>24 ч</span><b class="num ${tone(c.d)}">${pct(c.d, 2)}</b></div></div>
        <div class="sx-q4">${[['Макс.', qt.high], ['Мин.', qt.low], ['Покупка', qt.bid, 'up'], ['Продажа', qt.ask, 'dn']].map(([l, v, t]) => `<div><span>${l}</span><b class="num ${t || ''}">${fmt(v)}</b></div>`).join('')}</div>
        <div class="sx-own compact">
          <span><small>Ваши акции</small><b class="num">${fmt(mine)}</b></span><span><small>В резерве</small><b class="num">${fmt(res)}</b></span>
          <span><small>У игроков</small><b class="num">${fmt(h.total)}</b></span><button class="more" data-lb aria-label="Акционеры">Топ-3 ›</button></div>
        <div class="seg sx-dt" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-dtab="${k}" aria-selected="${k === S.dTab}">${l}${k === 'orders' && mineOrders.some(o => o.st === 'active') ? `<i class="badge num">${mineOrders.filter(o => o.st === 'active').length}</i>` : ''}</button>`).join('')}</div>
      </div>
      <div class="sx-pane ${S.dTab}" id="sxCardBody">${pane}</div>
      <div class="sx-cta"><button class="b buy" data-trade="buy">${ICO.buy}Купить</button><button class="b sell" data-trade="sell">${ICO.sell}Продать</button></div>`);
  }
  // the whole book scrolls inside its pane; it opens with the spread in the middle
  function centerBook() {
    const c = CLUB[S.club], sp = c && S.dTab === 'book' && S.center && q('#sxCard .sx-ob .obm');
    if (!sp || !(levels(c, 'ask').length || levels(c, 'bid').length)) return;
    const pane = q('#sxCardBody'); pane.scrollTop = sp.offsetTop - pane.offsetTop - pane.clientHeight / 2 + sp.offsetHeight / 2; S.center = false;
  }
  // unfinished dividend tasks for a stock in the portfolio: trades still to make per period
  const DIV_N = { month: 'Месяц', quarter: 'Квартал', year: 'Год' };
  function tasksHTML(c) {
    if (!MINE[c.n]) return '';
    const t = Object.entries(DIV).map(([k, d]) => { const r = d.rows.find(x => x[0] === c.n); return r && r[1] < r[2] ? { n: DIV_N[k], done: r[1], need: r[2] } : null; }).filter(Boolean);
    if (!t.length) return '';
    return `<div class="sx-tasks" aria-label="Невыполненные задания на дивиденды"><span class="lb">${ICO.cup}Задания</span>${t.map(x => `<span class="tk"><i style="--p:${Math.round(x.done / x.need * 100)}%"></i>${x.n}<b class="num">${x.done}/${x.need}</b></span>`).join('')}<small>сделок</small></div>`;
  }
  function openCard(name) {
    if (!CLUB[name]) return toast('Нет такой акции на бирже');
    S.club = name; S.dTab = 'book'; S.center = true; detail(); centerBook();
    if (STATUS !== 'demo') loadClub(name).then(() => { if (S.club === name) keepScroll(detail, '#sxCard', '#sxCardBody'); }).catch(() => {}); q('#sxCard').classList.add('show'); q('#sxCard').setAttribute('aria-hidden', 'false'); }
  function closeCard() { if (S.sel && S.selCtx === 'd') { S.sel = null; selUI(); } q('#sxCard').classList.remove('show'); q('#sxCard').setAttribute('aria-hidden', 'true'); S.club = null; }

  /* ---------- shareholders leaderboard + player profile ---------- */
  function leaderboard() {
    const c = CLUB[S.club], h = holders(c.n);
    const list = [...h.list].sort(by('lb', (x, k) => x[k]));
    q('#sxModal').innerHTML = `<div class="sx-mh"><span class="ttl">${crest(c.n)}Акционеры · ${esc(c.n)}</span><button class="ib" data-mclose aria-label="Закрыть">${ICO.close}</button></div>
      <p class="sx-msub">${STATUS === 'demo' ? 'Топ-100 игроков' : 'Топ-10 акционеров'} · всего у игроков ${fmt(h.total)} акций</p>
      ${sortHead('lb', [['pos', '#', 'c'], ['nick', 'Игрок', 'l'], ['pct', '%'], ['qty', 'Акц.'], ['val', 'Сумма'], ['ch', 'Изм.']])}
      <div class="sx-lbl">${list.map(x => `<button class="lbr" data-player="${esc(x.nick)}" data-team="${esc(x.team)}"><span class="num pos">${x.pos}</span><span class="l"><span class="av" style="--h:${hash(x.nick) % 360}">${esc(x.nick.slice(0, 2).toUpperCase())}</span><span class="who"><b>${esc(x.nick)}</b><small>${TEAM_IMG[x.team] ? `<img src="${A}teams/${TEAM_IMG[x.team]}.webp" alt="">` : ''}${esc(x.team)}</small></span></span><span class="num">${fmt(x.pct, 2)}</span><span class="num">${fmt(x.qty)}</span><span class="num">${x.val >= 1e6 ? `${fmt(x.val / 1e6, 1)} М` : `${fmt(x.val / 1e3, 0)} к`}</span><span class="num ${tone(x.ch)}">${pct(x.ch)}</span></button>`).join('')}</div>`;
  }
  function openModal() { leaderboard(); q('#sxModal').classList.add('show'); q('#sxScrim').classList.add('show'); }
  function closeModal() { q('#sxModal').classList.remove('show'); q('#sxScrim').classList.remove('show'); }
  function profile() {
    const p = S.player, book = playerBook(p.nick);
    q('#sxPlayer').innerHTML = `<div class="sx-pbar"><span class="av" style="--h:${hash(p.nick) % 360}">${esc(p.nick.slice(0, 2).toUpperCase())}</span><span class="who"><small>Торговый профиль игрока</small><b>${esc(p.nick)} · ${esc(p.team)}</b></span><button class="ib" data-pclose aria-label="Закрыть и вернуться в свой портфель">${ICO.close}</button></div>
      <div class="sx-scroll">${portfolio(book, 'other')}</div>`;
  }
  function openPlayer(nick, team) { S.player = { nick, team }; profile(); q('#sxPlayer').classList.add('show'); }
  function closePlayer() { q('#sxPlayer').classList.remove('show'); S.player = null; }

  /* ---------- buy / sell sheet ---------- */
  // the server's player limits, checked while typing: one order ≤ 2 % of the club's shares; one player holds ≤ 3 %
  // (shares held + open buy orders); a sale needs free shares
  const ORDER_MAX = 0.02, HOLD_MAX = 0.03;
  function allowance(c, side) {
    const owned = MINE[c.n] ? MINE[c.n].q - reserved(c.n) : 0;
    if (!c.held) return side === 'sell' ? { max: Math.max(0, owned), why: 'free' } : { max: Infinity };
    const maxOrder = Math.max(1, Math.floor(c.held * ORDER_MAX)), maxHold = Math.floor(c.held * HOLD_MAX);
    if (side === 'sell') return owned < maxOrder ? { max: Math.max(0, owned), why: 'free' } : { max: maxOrder, why: 'order', maxOrder };
    const have = (MINE[c.n] ? MINE[c.n].q : 0) + ORDERS.filter(o => o.club === c.n && o.side === 'buy' && o.st === 'active' && o.type !== 'market').reduce((a, o) => a + o.qty - o.done, 0);
    const room = Math.max(0, maxHold - have);
    return room < maxOrder ? { max: room, why: 'hold', maxHold, have } : { max: maxOrder, why: 'order', maxOrder };
  }
  const limitText = (a, side) => a.why === 'order' ? `За одну заявку — не больше ${fmt(a.maxOrder)} акц. (2% всех акций клуба)`
    : a.why === 'hold' ? (a.max ? `Можно купить ещё не больше ${fmt(a.max)} акц.: у Вас ${fmt(a.have)} с заявками, а держать можно до ${fmt(a.maxHold)} (3% клуба)` : `Купить больше нельзя: у Вас уже ${fmt(a.have)} акц. с заявками, это предел 3% клуба (${fmt(a.maxHold)})`)
    : a.why === 'depth' ? (a.max ? `В стакане сейчас только ${fmt(a.max)} акц. ${side === 'buy' ? 'на продажу' : 'на покупку'}` : `В стакане сейчас нет заявок ${side === 'buy' ? 'на продажу' : 'на покупку'}`)
    : a.why === 'free' ? (a.max ? `Свободных акций для продажи: ${fmt(a.max)}` : 'Свободных акций для продажи нет') : '';
  // keeps the quantity inside the limits; returns true when it had to cut it
  function clampQty() {
    const t = S.trade, c = CLUB[S.club]; let a = allowance(c, t.side);
    // a market order can take only what is in the book now
    if (t.type === 'market') { const d = 1e9 - sweep(c, t.side, 1e9, null).left;
      if (d < a.max) a = { max: d, why: 'depth' }; }
    t.lim = a; t.cut = false;
    if (t.n > a.max) { t.n = a.max; t.cut = true; }
    return t.cut;
  }

  // what the order would cost now: a market order walks the book, a limit order rests at its price
  function preview() {
    const t = S.trade, c = CLUB[S.club], owned = MINE[c.n] ? MINE[c.n].q - reserved(c.n) : 0;
    const sw = sweep(c, t.side, t.n, t.type === 'limit' ? t.price : null);
    const gross = t.type === 'limit' ? sw.sum + sw.left * t.price : sw.sum;
    const fee = sw.fills.reduce((a, x) => a + feeOf(x.p, x.n), 0) + (t.type === 'limit' && sw.left ? feeOf(t.price, sw.left) : 0);
    const sum = t.side === 'buy' ? gross + fee : gross - fee;
    const short = t.type === 'market' && sw.left > 0;
    const cant = !t.n || (t.type === 'limit' && !t.price) || (t.side === 'sell' ? t.n > owned : sum > BALANCE) || short;
    const why = !t.n && t.lim && t.lim.max === 0 ? limitText(t.lim, t.side) : !t.n ? 'Укажите количество' : t.type === 'limit' && !t.price ? 'Укажите цену' : short ? `В стакане только ${fmt(t.n - sw.left)} акц.` : t.side === 'sell' && t.n > owned ? 'Недостаточно свободных акций' : sum > BALANCE ? 'Недостаточно коинов' : '';
    // how far a market order moves the price: last level it reaches vs the best price now
    const best = sw.fills.length ? sw.fills[0].p : 0, last = sw.fills.length ? sw.fills[sw.fills.length - 1].p : 0, got = t.n - sw.left;
    const move = best ? (last - best) / best : 0;
    const impact = t.type === 'market' && got && Math.abs(move) >= 0.02
      ? `Внимание: цена сдвинется на ${move > 0 ? '+' : ''}${(move * 100).toFixed(1).replace('.', ',')}% — с ${fmt(best)} до ${fmt(last)}, средняя ${fmt(Math.round(sw.sum / got))}.` : '';
    const now = t.type === 'limit' && sw.fills.length ? ` Сразу исполнится ${fmt(t.n - sw.left)} акц., остальное встанет в стакан.` : '';
    return { sum, gross, fee, cant, why, now, impact };
  }
  function tradeFoot() {
    const t = S.trade, p = preview();
    const lim = t.lim && t.lim.max !== Infinity && t.lim.max > 0 && (t.cut || t.lim.why !== 'depth') ? `<br><span class="${t.cut ? 'dn' : ''}" data-tlim>${t.cut ? `Столько ${t.side === 'buy' ? 'купить' : 'продать'} нельзя. ` : ''}${limitText(t.lim, t.side)}${t.cut ? ` — поставили ${fmt(t.n)}.` : ''}</span>` : '';
    const feeLine = p.gross ? `Сумма ${fmt(p.gross, 2)} ${t.side === 'buy' ? '+' : '−'} комиссия 0,5% ${fmt(p.fee, 2)} = <b data-tsum>${fmt(p.sum, 2)}</b> ${t.side === 'buy' ? 'к оплате' : 'Вы получите'}.` : 'Комиссия 0,5% от суммы сделки.';
    q('#sxTFoot').innerHTML = `<p class="sx-note">${feeLine}${p.now}${lim}${p.impact ? `<br><b class="dn" data-timpact>${p.impact}</b>` : ''}${p.why ? `<br><b class="dn">${p.why}</b>` : ''}</p>
      <button class="sx-go ${t.side}" data-tgo ${p.cant ? 'disabled' : ''}><span>${fmt(t.n)} акц.</span><b>${t.side === 'buy' ? 'Купить' : 'Продать'}</b><span class="num">${fmt(p.sum, 2)}${COIN()}</span></button>`;
  }
  function tradeSheet() {
    if (S.trade && S.trade.n) clampQty();
    const t = S.trade, c = CLUB[S.club], qt = quotes(c), owned = MINE[c.n] ? MINE[c.n].q - reserved(c.n) : 0;
    q('#sxTrade').innerHTML = `<div class="sx-mh"><span class="ttl">${crest(c.n)}${esc(c.n)}</span><button class="ib" data-tclose aria-label="Закрыть">${ICO.close}</button></div>
      <div class="sx-q4">${[['Макс.', qt.high], ['Мин.', qt.low], ['Покупка', qt.bid, 'up'], ['Продажа', qt.ask, 'dn']].map(([l, v, tn]) => `<div><span>${l}</span><b class="num ${tn || ''}">${fmt(v)}</b></div>`).join('')}</div>
      <div class="sx-hold num"><span>Всего<b>${fmt(MINE[c.n] ? MINE[c.n].q : 0)}</b></span><span>В резерве<b>${fmt(reserved(c.n))}</b></span><span>Свободно<b class="${owned > 0 ? 'up' : ''}">${fmt(Math.max(0, owned))}</b></span></div>
      ${reserved(c.n) ? `<p class="sx-resv">${fmt(reserved(c.n))} ${plural(reserved(c.n), 'акция', 'акции', 'акций')} в резерве: стоят в Ваших заявках на продажу. Чтобы продать их иначе, отмените заявку. <button data-tres>Мои заявки</button></p>` : ''}
      <span class="sx-lab">Тип сделки</span>
      <div class="sx-side"><button class="buy" data-tside="buy" aria-pressed="${t.side === 'buy'}">${ICO.buy}Купить</button><button class="sell" data-tside="sell" aria-pressed="${t.side === 'sell'}">${ICO.sell}Продать</button></div>
      <span class="sx-lab">Тип заявки</span>
      <div class="seg sx-type">${[['market', 'По рынку'], ['limit', 'Лимитная']].map(([k, l]) => `<button data-ttype="${k}" aria-selected="${t.type === k}">${l}</button>`).join('')}</div>
      <span class="sx-lab">Детали заявки</span>
      <div class="sx-step"><span>Количество</span><button class="sb" data-tn="-1" aria-label="Меньше">${ICO.minus}</button><input class="num" data-tin="n" inputmode="numeric" enterkeyhint="done" autocomplete="off" aria-label="Количество акций" value="${t.n || ''}"><button class="sb" data-tn="1" aria-label="Больше">${ICO.plus}</button></div>
      ${t.type === 'limit' ? `<div class="sx-step"><span>Цена за акцию</span><button class="sb" data-tp="-1" aria-label="Дешевле">${ICO.minus}</button><input class="num" data-tin="price" inputmode="numeric" enterkeyhint="done" autocomplete="off" aria-label="Цена за акцию в коинах" value="${t.price || ''}"><button class="sb" data-tp="1" aria-label="Дороже">${ICO.plus}</button></div>` : ''}
      <div id="sxTFoot"></div>`;
    tradeFoot();
  }
  function openTrade(side) { const qt = quotes(CLUB[S.club]); S.trade = { side, type: 'market', n: 1, price: side === 'buy' ? qt.bid : qt.ask }; tradeSheet(); q('#sxTrade').classList.add('show'); q('#sxScrim').classList.add('show'); }
  function closeTrade() { q('#sxTrade').classList.remove('show'); q('#sxScrim').classList.remove('show'); S.trade = null; }
  function submit() {
    if (STATUS !== 'demo') return submitLive();
    const t = S.trade, c = CLUB[S.club];
    const sw = sweep(c, t.side, t.n, t.type === 'limit' ? t.price : null), got = t.n - sw.left;
    // the part that meets the book trades now, at the book's prices
    if (got) { take(c, t.side, sw.fills); sw.fills.forEach(x => settle(c, t.side, x.n, x.p)); }
    if (t.type === 'limit' && sw.left) {
      const id = Math.max(...ORDERS.map(o => o.id)) + 1;
      ORDERS.unshift({ id, side: t.side, club: c.n, price: t.price, done: got, qty: t.n, st: 'active', date: TODAY, fills: sw.fills.map(x => ({ t: Date.now(), n: x.n, p: x.p })) });
      toast(`Заявка #${id}: ${t.side === 'buy' ? 'покупка' : 'продажа'} ${t.n} акц. по ${fmt(t.price)}${got ? `, сразу исполнено ${got}` : ''}. Она в стакане`);
    } else toast(`${t.side === 'buy' ? 'Куплено' : 'Продано'} ${got} акц. ${c.n} на ${fmt(sw.sum)} коинов + комиссия ${fmt(sw.fills.reduce((a, x) => a + feeOf(x.p, x.n), 0), 2)}`);
    closeTrade(); detail(); keepScroll(render);
  }

  /* ---------- order: details sheet, long-press menu, multi-select cancel ---------- */
  const refresh = () => { keepScroll(render); if (S.club) keepScroll(detail, '#sxCard', '#sxCardBody'); };
  const longDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  function orderSheet() {
    const o = ORDERS.find(x => x.id === S.order), c = CLUB[o.club], fl = fills(o);
    const tq = fl.reduce((a, x) => a + x.n, 0), tv = fl.reduce((a, x) => a + x.n * x.p, 0), left = o.qty - o.done;
    const st = { active: 'Активна', done: 'Исполнена', cancelled: 'Отменена' }[o.st];
    const lock = o.st !== 'active' ? (o.st === 'cancelled' ? `Заявка отменена. ${o.side === 'buy' ? 'Заблокированные коины возвращены на баланс' : 'Зарезервированные акции возвращены в портфель'}.` : 'Заявка исполнена полностью.')
      : o.side === 'buy' ? `<b>${fmt(o.locked != null ? o.locked : left * o.price + feeOf(o.price, left), 2)}</b>${COIN()} заблокировано на Вашем балансе для этой заявки (цена × количество + комиссия 0,5%). При отмене они вернутся на баланс.`
      : `<b>${fmt(left)}</b> ${plural(left, 'акция зарезервирована', 'акции зарезервированы', 'акций зарезервировано')} для этой заявки. При отмене они вернутся в портфель.`;
    q('#sxOrder').innerHTML = `<div class="sx-mh"><span class="ttl num">#${o.id}<small style="margin-left:auto;font-size:13px;font-weight:600;color:var(--text-3)">${longDate(o.date)}</small></span><button class="ib" data-oclose aria-label="Закрыть">${ICO.close}</button></div>
      <div class="sx-osb"><div class="sx-os ${o.st}">
        <div class="oh ${o.side}"><span class="oi">${o.side === 'buy' ? ICO.buy : ICO.sell}</span><span><b>${o.side === 'buy' ? 'Покупка' : 'Продажа'}</b>, ${o.type === 'market' ? 'рыночная' : 'лимитная'} заявка</span><span class="st ${o.st}">${st}</span></div>
        <div class="o2"><span class="oclub" data-oclub="${esc(c.n)}" role="link">${crest(c.n)}<b>${esc(c.n)}</b></span><span class="num">${o.type === 'market' ? (o.price ? `≈ ${fmt(o.price)}` : 'по рынку') : `${o.side === 'buy' ? 'до' : 'от'} ${fmt(o.price)}`}${o.price ? COIN() : ''}</span><span class="oq num"><b>${o.done}</b> / ${o.qty}</span></div>
        <div class="ob"><i style="width:${Math.round(o.done / o.qty * 100)}%"></i></div>
        <div class="ft"><div class="fr fh"><span>Дата</span><span>Объём</span><span>Цена за акцию</span></div>
          ${fl.length ? fl.map(x => `<div class="fr num"><span>${new Date(x.t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Nicosia' })}</span><span>${x.n}</span><span>${fmt(x.p)}</span></div>`).join('') : '<p class="fe">Сделок пока нет</p>'}
          <div class="fr tot num"><span>Итого</span><span>${tq}</span><span>${tq ? `${fmt(tv)}` : '—'}</span></div></div>
        <div class="sx-info"><p>Со всех сделок по заявке взимается комиссия 0,5%${tq ? `: <b>${fmt(fl.reduce((a, x) => a + feeOf(x.p, x.n), 0), 2)}</b>${COIN()}` : ''}.</p><p>${lock}</p></div>
      </div></div>
      ${o.st === 'active' ? '<button class="sx-ocancel" data-ocancel>Отменить заявку</button>' : ''}`;
  }
  function openOrder(id) { S.order = +id; orderSheet(); q('#sxOrder').classList.add('show'); q('#sxScrim').classList.add('show'); }
  function closeOrder() { if (S.order == null) return; q('#sxOrder').classList.remove('show'); q('#sxScrim').classList.remove('show'); S.order = null; }
  function cancelOrders(ids) {
    if (STATUS !== 'demo') return cancelLive(ids);
    ids.forEach(id => { const o = ORDERS.find(x => x.id === id); if (o && o.st === 'active') o.st = 'cancelled'; });
    toast(ids.length === 1 ? `Заявка #${ids[0]} отменена` : `Отменено ${ids.length} ${plural(ids.length, 'заявка', 'заявки', 'заявок')}`);
  }
  function selUI() {
    const on = !!S.sel, n = on ? S.sel.size : 0;
    document.documentElement.classList.toggle('sx-selecting', on);
    q('#sxSel').hidden = q('#sxSelGo').hidden = !on;
    if (!on) return;
    q('#sxSel').innerHTML = `<button data-selx>Отмена</button><b>${n} ${plural(n, 'заявка выбрана', 'заявки выбраны', 'заявок выбрано')}</b><span></span>`;
    q('#sxSelGo').innerHTML = `<button data-selgo ${n ? '' : 'disabled'}>Отменить ${n ? `${n} ${plural(n, 'заявку', 'заявки', 'заявок')}` : 'заявки'}</button>`;
  }
  function startSelect(ctx, id) { S.sel = new Set(id != null && ORDERS.find(o => o.id === id).st === 'active' ? [id] : []); S.selCtx = ctx; selUI(); refresh(); }
  function endSelect() { if (!S.sel) return; S.sel = null; selUI(); refresh(); }
  function toggleSel(id) {
    const o = ORDERS.find(x => x.id === id);
    if (!o || o.st !== 'active') return toast('Отменить можно только активную заявку');
    S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id); selUI(); refresh();
  }
  function closeMenu() { q('#sxMenu').hidden = true; document.querySelectorAll('.sx-ord.held').forEach(e => e.classList.remove('held')); }
  function openMenu(el) {
    if (S.sel) return;
    const id = +el.dataset.ord, o = ORDERS.find(x => x.id === id), r = el.getBoundingClientRect();
    S.menu = { id, ctx: el.closest('#sxCard') ? 'd' : '' };
    el.classList.add('held');
    const m = q('#sxMenu');
    m.innerHTML = `<div class="mb" role="menu">${o.st === 'active' ? `<button class="x" role="menuitem" data-mcan>${ICO.close}Отменить заявку</button>` : `<button role="menuitem" data-mopen>${ICO.chev}Открыть заявку</button>`}${o.st === 'active' ? `<button role="menuitem" data-msel>${ICO.check}Выбрать несколько</button>` : ''}</div>`;
    m.hidden = false;
    const mb = m.firstElementChild, h = mb.offsetHeight, w = mb.offsetWidth;
    const top = r.bottom - 14 + h > innerHeight - 12 ? Math.max(12, r.top - h + 14) : r.bottom - 14;
    mb.style.top = `${top}px`; mb.style.left = `${Math.min(innerWidth - w - 12, r.left + 40)}px`;
  }
  // a tap on an order opens it, or ticks it while selecting several
  function orderTap(e) {
    const oc = !S.sel && e.target.closest('[data-oclub]');
    if (oc) { openCard(oc.dataset.oclub); return true; }
    const el = e.target.closest('[data-ord]'); if (!el) return false;
    if (S.sel) toggleSel(+el.dataset.ord); else openOrder(el.dataset.ord);
    return true;
  }

  /* ---------- show / hide with the footer ---------- */
  function show(on) {
    q('#stocks').hidden = !on;
    document.documentElement.classList.toggle('on-stocks', on);
    document.querySelectorAll('#tabbar .tab').forEach(b => b.toggleAttribute('aria-current', false));
    const cur = q(`#tabbar [data-tab="${on ? 'wallet' : 'cups'}"]`);
    if (cur) cur.setAttribute('aria-current', 'page');
    if (on) { render(); load(true); } else { closeMenu(); S.sel = null; selUI(); closeOrder(); closeCard(); closeModal(); closeTrade(); closePlayer(); }
  }

  function bind() {
    q('#tabbar').addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (!b) return;
      // the portfolio tab always starts at its first screen
      if (b.dataset.tab === 'wallet') { S.tab = 'portfolio'; closeCard(); closeOrder(); closeTrade(); closePlayer(); closeModal(); show(true); const sc = q('#sxScroll'); if (sc) sc.scrollTop = 0; }
      else if (b.dataset.tab === 'cups' || b.dataset.tab === 'news' || b.dataset.tab === 'activity') show(false);
    });
    const root = q('#stocks');
    root.addEventListener('click', e => {
      if (orderTap(e)) return;
      if (e.target.closest('[data-bot]')) return window.MMAdmin && window.MMAdmin.open();
      if (e.target.closest('[data-retry]')) { STATUS = 'loading'; render(); return load(true); }
      if (e.target.closest('[data-profile]')) return toast('Откроется профиль');
      const t = e.target.closest('[data-tab2],[data-sum],[data-sv],[data-sper],[data-sdir],[data-lg],[data-mkt],[data-side],[data-st],[data-pf],[data-div],[data-sort],[data-dopen],[data-club]');
      if (!t) return;
      const d = t.dataset;
      if (d.club) return openCard(d.club);
      if (d.sort) { const [k, col] = d.sort.split(':'), s = S.sort[k]; s.d = s.k === col ? -s.d : (col === 'nick' || col === 'n' || col === 'r' || col === 'pos' ? 1 : -1); s.k = col; return keepScroll(render); }
      if (d.dopen) { S.open.has(d.dopen) ? S.open.delete(d.dopen) : S.open.add(d.dopen); return keepScroll(render); }
      if (d.tab2) { S.tab = d.tab2; return render(); }
      if (d.sv) { S.sv = d.sv; const top = q('#sxScroll').scrollTop; render(); q('#sxScroll').scrollTop = top; return; } // a new strip starts from the left
      for (const k of ['sum', 'sv', 'sper', 'sdir', 'lg', 'mkt', 'side', 'st', 'pf', 'div']) if (d[k] != null) { S[k] = d[k]; return keepScroll(render); }
    });
    const card = q('#sxCard');
    let dragging = false;
    card.addEventListener('pointerdown', e => { const w = e.target.closest('[data-chart]'); if (!w) return; dragging = true; pointAt(w, e.clientX); });
    card.addEventListener('pointermove', e => { const w = e.target.closest('[data-chart]'); if (w && (dragging || e.pointerType === 'mouse')) pointAt(w, e.clientX); });
    window.addEventListener('pointerup', () => { dragging = false; });
    q('#sxCard').addEventListener('click', e => {
      if (orderTap(e)) return;
      const t = e.target.closest('button'); if (!t) return;
      const d = t.dataset;
      if (d.cclose != null) return closeCard();
      if (d.watch != null) {
        watch.has(S.club) ? watch.delete(S.club) : watch.add(S.club);
        if (!DEMO && CLUB[S.club]) Market.watchSet(CLUB[S.club].id, watch.has(S.club)).catch(err => toast(`Избранное не сохранилось: ${Market.ru(err)}`));
        toast(watch.has(S.club) ? 'Добавлено в избранное' : 'Убрано из избранного'); detail(); return keepScroll(render); }
      if (d.lb != null) return openModal();
      if (d.trade) return openTrade(d.trade);
      const body = q('#sxCardBody'), top = body.scrollTop;
      if (d.dtab) { S.dTab = d.dtab; S.center = true; }
      else if (d.period) S.period = d.period;
      else if (d.dside) S.dside = d.dside;
      else if (d.dst) S.dst = d.dst;
      else return;
      keepScroll(detail, '#sxCard', '#sxCardBody');
    });
    q('#sxModal').addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.mclose != null) return closeModal();
      if (t.dataset.sort) { const [k, col] = t.dataset.sort.split(':'), s = S.sort[k]; s.d = s.k === col ? -s.d : (col === 'nick' || col === 'pos' ? 1 : -1); s.k = col; const lb = q('.sx-lbl'), top = lb ? lb.scrollTop : 0; leaderboard(); q('.sx-lbl').scrollTop = top; return; }
      if (t.dataset.player) { if (STATUS !== 'demo') return toast('Профили игроков появятся позже'); openPlayer(t.dataset.player, t.dataset.team); }
    });
    q('#sxPlayer').addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      // closing the other player's profile goes straight back to your own portfolio
      if (t.dataset.pclose != null) { closePlayer(); closeModal(); closeCard(); S.tab = 'portfolio'; S.pf = 'stocks'; return render(); }
      if (t.dataset.sort) { const [k, col] = t.dataset.sort.split(':'), s = S.sort[k]; s.d = s.k === col ? -s.d : (col === 'n' ? 1 : -1); s.k = col; return profile(); }
      if (t.dataset.club) toast(`Акции ${t.dataset.club} в портфеле игрока ${S.player.nick}`);
    });
    q('#sxTrade').addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t || t.disabled) return;
      const d = t.dataset, tr = S.trade;
      if (d.tclose != null) return closeTrade();
      if (d.tres != null) { closeTrade(); S.dTab = 'orders'; S.dst = 'active'; return keepScroll(detail, '#sxCard', '#sxCardBody'); }
      if (d.tgo != null) return submit();
      if (d.tside) { tr.side = d.tside; const qt = quotes(CLUB[S.club]); tr.price = tr.side === 'buy' ? qt.bid : qt.ask; }
      else if (d.ttype) tr.type = d.ttype;
      else if (d.tn) tr.n = Math.max(1, tr.n + +d.tn);
      else if (d.tp) tr.price = Math.max(1, tr.price + +d.tp);
      else return;
      tradeSheet();
    });
    // typed quantity and price: whole numbers only; only the total and the button redraw, so the keyboard stays open
    q('#sxTrade').addEventListener('input', e => {
      const f = e.target.closest('[data-tin]'); if (!f || !S.trade) return;
      const digits = f.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9);
      if (f.value !== digits) f.value = digits;
      S.trade[f.dataset.tin] = +digits || 0;
      if (f.dataset.tin === 'n') { const was = S.trade.n; clampQty(); if (S.trade.n !== was) f.value = String(S.trade.n || ''); }
      tradeFoot();
    });
    q('#sxTrade').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-tin]')) e.target.blur(); });
    q('#sxScrim').addEventListener('click', () => { closeTrade(); closeModal(); closeOrder(); });
    q('#sxOrder').addEventListener('click', e => {
      const oc = e.target.closest('[data-oclub]'); if (oc) { closeOrder(); return openCard(oc.dataset.oclub); }
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.oclose != null) return closeOrder();
      if (t.dataset.ocancel != null) { const id = S.order; cancelOrders([id]); orderSheet(); refresh(); }
    });
    // pull to refresh on the market screens: redraw from the current book (live data will be re-read here)
    document.addEventListener('bofp:refresh', e => {
      if (!e.target.closest('#stocks, #sxCard')) return;
      e.handled = true;
      if (STATUS === 'demo') { refresh(); return toast('Котировки обновлены'); }
      load(true).then(() => toast(STATUS === 'live' ? 'Обновлено с сервера' : 'Нет связи с сервером'));
    });
    longPress(root, '.sx-ord', openMenu);
    longPress(card, '.sx-ord', openMenu);
    q('#sxMenu').addEventListener('click', e => {
      const t = e.target.closest('button'), { id, ctx } = S.menu || {};
      closeMenu(); if (!t) return;
      if (t.dataset.mcan != null) { cancelOrders([id]); refresh(); }
      else if (t.dataset.mopen != null) openOrder(id);
      else if (t.dataset.msel != null) startSelect(ctx, id);
    });
    q('#sxSel').addEventListener('click', e => { if (e.target.closest('[data-selx]')) endSelect(); });
    q('#sxSelGo').addEventListener('click', e => {
      if (!e.target.closest('[data-selgo]') || !S.sel.size) return;
      const ids = [...S.sel]; S.sel = null; cancelOrders(ids); selUI(); refresh();
    });
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape' || q('#stocks').hidden) return;
      if (!q('#sxMenu').hidden) closeMenu(); else if (S.order != null) closeOrder(); else if (S.sel) endSelect(); else if (S.trade) closeTrade(); else if (q('#sxModal').classList.contains('show')) closeModal(); else if (S.player) closePlayer(); else if (S.club) closeCard();
    });
  }

  // app.js and this file may load in any order on GitHub Pages
  const wait = setInterval(() => {
    if (typeof I === 'undefined' || typeof crest !== 'function' || !document.querySelector('#tabbar .tab') || !q('#stocks') || (!DEMO && !window.Market)) return;
    clearInterval(wait);
    bind();
    // the market lives on the server: read it now, every 5 seconds while the screen is open, and after switching accounts
    if (STATUS !== 'demo') {
      // the socket brings every change of the book at once; polling every 15 s is only the safety net
      let soon = null;
      const kick = () => { clearTimeout(soon); soon = setTimeout(() => { if (!q('#stocks').hidden) load(false); }, 250); };
      Market.signIn().catch(() => {}).finally(() => Market.live(kick, st => { SOCKET = st; }));
      setInterval(() => { if (!q('#stocks').hidden && document.visibilityState === 'visible' && (SOCKET !== 'SUBSCRIBED' || Date.now() - LAST > 15000)) load(false); }, 5000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !q('#stocks').hidden) load(false); });
      window.addEventListener('bofp:account', () => { (LOADING || Promise.resolve()).then(() => load(true)); });
    }
    window.Stocks = { show, openCard, openOrder, S, load, status: () => STATUS, socket: () => SOCKET, account: () => ACC && ACC.login };
  }, 50);
})();
