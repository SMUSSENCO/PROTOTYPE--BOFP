/* «Активность» (owner 2026-12-15): Галеадор, Лесенка прогнозов, Футбольный куш, Викторина.
   Minimal style: thin lines, outlined icons, light outlined buttons, one accent colour (data colours only for
   matches / goals / assists). Every limited action counts down in yellow under its button.
   Coupons look like match tickets: the two clubs' logos on a gradient between their colours, the match in two lines.
   Футбольный куш: 5 points in the goal hide ×0 · ×0,4 · ×1,1 · ×1,25 · ×2 — on average a kick returns 95 % of the sum.
   Demo data for now. Uses globals from app.js: esc, toast, crest, meBar, A, BOFP_TEAMS; window.TN. */
(() => {
  const q = s => document.querySelector(s);
  const AA = n => `${A}activity/${n}`;
  const COIN = `<img class="ac-cur" width="16" height="16" src="${A}buffs/coin.webp" alt="монет">`;
  const ME_NAME = 'Юрий Смусенко', ME_AV = `${A}teams/t01.webp`;
  const pl = (n, a, b, c) => { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };
  const N = n => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');
  const K = k => String(+k.toFixed(2)).replace('.', ',');
  const left = ms => { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60, p = v => String(v).padStart(2, '0'); return `${d ? d + 'д ' : ''}${p(h)}:${p(m)}:${p(x)}`; };
  const leftS = ms => { const m = Math.max(0, Math.ceil(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60; return d ? `${d}д ${h}ч` : h ? `${h}ч ${mm}м` : `${mm}м`; };
  const rng = seed => { let a = hash(String(seed)); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const ini = n => esc(n.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?');
  const av = (n, img) => img ? `<img class="ac-av" src="${img}" alt="">` : `<span class="ac-av ini" style="--h:${hash(n) % 360}">${ini(n)}</span>`;
  const ICO = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
    field: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="5.5" width="18" height="13" rx="1.5"/><path d="M12 5.5v13"/><circle cx="12" cy="12" r="2.6"/><path d="M3 9.5h2.5v5H3M21 9.5h-2.5v5H21"/></svg>',
    ball: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="m12 7.6 3.1 2.3-1.2 3.7h-3.8l-1.2-3.7z"/><path d="M12 3.5v4.1M20.1 9.4l-5 .5M16.9 19.2l-3-5.6M7.1 19.2l3-5.6M3.9 9.4l5 .5"/></svg>',
    boot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M4 6h5.5v5l7.6 2.7A2.6 2.6 0 0 1 19 16.2V18H4z"/><path d="M4 15h15M7 18v1.6M11 18v1.6M15 18v1.6"/></svg>',
    ladder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 20h4v-4h4v-4h4V8h4V4"/></svg>',
    hist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.6"/><path d="M4 4v4.6h4.6M12 8v4.4l3 1.8"/></svg>',
    cup: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8.5 20h7"/></svg>',
    target: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></svg>',
    pump: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 16a8 8 0 1 1 15 0"/><path d="m12 13 4-4.5"/><circle cx="12" cy="13" r="1.2" fill="currentColor"/></svg>',
    path: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="6" cy="5" r="2.2"/><circle cx="18" cy="12" r="2.2"/><circle cx="6" cy="19" r="2.2"/><path d="M8 6l8 4.6M16 13.4 8 18"/></svg>',
    quiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.4M12 16.6v.1"/></svg>',
    shirt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M9 4h6l5 3-2 4-2-1v10H8V10l-2 1-2-4z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 3.5 19 6v5.5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1"/></svg>',
  };
  const NOW0 = Date.now(), H = 3600000, M = 60000;

  /* ---------- data: Галеадор ---------- */
  const MET = [['m', 'Матчи', 'матчей', ICO.field], ['g', 'Голы', 'голов', ICO.ball], ['a', 'Ассисты', 'ассистов', ICO.boot]];
  const SEASON = { m: { lvl: 2, v: 12, of: 50 }, g: { lvl: 2, v: 2, of: 10 }, a: { lvl: 4, v: 1, of: 5 } };
  // a tournament's levels: matches, goals, assists to reach; a passed level gives a penalty kick for its prize
  const GAL = [
    { id: 'b5', n: 'Green BIG 5', logo: `${A}green-big-5-logo.webp`, go: 'tn:big5:g5:table', lvl: 2, tot: { m: 85, g: 9, a: 15 },
      L: [{ m: 30, g: 5, a: 2 }, { m: 20, g: 5, a: 3 }, { m: 20, g: 5, a: 3 }, { m: 25, g: 6, a: 4 }, { m: 30, g: 8, a: 5 }], cur: { m: 20, g: 4, a: 3 }, prize: [1000, 1500, 2000, 3000, 5000] },
    { id: 'bcl', n: 'BofP Champions League', logo: `${A}bofp-champions-league-logo.webp`, go: 'tn:bofp:bcl:table', lvl: 1, pen: true, tot: { m: 12, g: 3, a: 2 },
      L: [{ m: 10, g: 3, a: 2 }, { m: 15, g: 4, a: 3 }, { m: 20, g: 5, a: 4 }, { m: 25, g: 6, a: 5 }], cur: { m: 10, g: 3, a: 2 }, prize: [1000, 2000, 3000, 5000] },
    { id: 'fan', n: 'Фан-клуб · Галатасарай', crest: 'Галатасарай', go: 'tn:real:tsl:auction', lvl: 2, tot: { m: 9, g: 1, a: 0 },
      L: [{ m: 4, g: 1, a: 0 }, { m: 5, g: 1, a: 1 }, { m: 8, g: 2, a: 1 }, { m: 10, g: 3, a: 2 }], cur: { m: 5, g: 0, a: 0 }, prize: [500, 1000, 1500, 2500] },
    { id: 'acl', n: 'Alliance Champions League', logo: `${A}alliance-champions-league-avatar.webp`, go: 'tn:bofp:acl:table', lvl: 3, tot: { m: 41, g: 6, a: 8 },
      L: [{ m: 10, g: 2, a: 2 }, { m: 15, g: 2, a: 3 }, { m: 20, g: 4, a: 4 }, { m: 25, g: 5, a: 5 }], cur: { m: 16, g: 2, a: 3 }, prize: [1000, 1500, 2500, 4000] },
  ];
  const lvlPct = t => { if (t.pen) return 100; const L = t.L[t.lvl - 1]; return Math.round(MET.reduce((s, [k]) => s + Math.min(1, L[k] ? t.cur[k] / L[k] : 1), 0) / 3 * 100); };

  /* ---------- data: Лесенка прогнозов ---------- */
  // state: 'new' — make a prediction before it burns; 'made' — waits for the match; 'live' — the match is on; 'up' — the coupon went up a level
  const COUPONS = [
    { id: 205, lvl: 10, sum: 18400, k: 1.85, home: 'Милан', away: 'Торино', state: 'up', note: 'Милан забьёт больше 2,5 гола', due: NOW0 + 23 * H + 15 * M },
    { id: 207, lvl: 1, sum: 1000, k: 1, home: 'Реал Мадрид', away: 'Севилья', state: 'new', due: NOW0 + 9 * H + 20 * M },
    { id: 206, lvl: 4, sum: 2600, k: 1.45, home: 'Бавария', away: 'Вольфсбург', state: 'live', sc: [2, 0], min: 67, note: 'Победа Баварии' },
    { id: 204, lvl: 2, sum: 1100, k: 1.2, home: 'Ливерпуль', away: 'Брентфорд', state: 'made', start: NOW0 + 4 * H + 30 * M, note: 'Победа Ливерпуля' },
  ];
  const HISTORY = [
    ['2026-12-12', 203, 1, 'Арсенал', 'Челси', 'lost', 1000], ['2026-12-12', 202, 3, 'Интер', 'Ювентус', 'lost', 1500],
    ['2026-12-11', 200, 3, 'Барселона', 'Жирона', 'lost', 1450], ['2026-12-09', 199, 3, 'ПСЖ', 'Монако', 'lost', 1600], ['2026-12-09', 201, 1, 'Наполи', 'Рома', 'lost', 1000],
    ['2026-12-07', 197, 4, 'Боруссия Дортмунд', 'Штутгарт', 'lost', 2100], ['2026-12-06', 198, 1, 'Аякс', 'ПСВ', 'lost', 1000],
    ['2026-12-04', 196, 3, 'Манчестер Сити', 'Тоттенхэм', 'lost', 1550], ['2026-12-04', 194, 3, 'Атлетико Мадрид', 'Бетис', 'lost', 1400],
    ['2026-12-02', 193, 6, 'Бенфика', 'Порту', 'won', 4300],
  ].map(([d, id, lvl, home, away, res, sum]) => ({ d, id, lvl, home, away, res, sum }));
  const PEN_CYCLE = 2 * H, PEN_DAY = 10;
  const LAD = { next: NOW0 + 1 * H + 55 * M, kicked: 1, gauge: null };

  // leaderboard: every week, by the coupon's level; only closed coupons count
  const LB_NAMES = [['Polina Solovyova', 'Belarus'], ['Кипарис', 'Огнестрелы'], ['Daniyar Omarov', '👑 777 👑'], ['Darth Plagueis', 'The Maw'], ['Гримо', 'Мушкетёры @ Co'], ['Джонни Рико', 'Звёздный десант'], ['кор', 'Огнестрелы'],
    ['Мира Ветрова', 'Жили-Были'], ['Арман Сейткали', 'TOMSK'], ['Дмитрий Орлов', 'TOMSK'], ['Ерлан Ахметов', 'Стратегический запас'], ['Катя Ли', 'Жили-Были'], ['Тимур Юсупов', 'Ұлы жүз'], ['Олег Миронов', 'TOMSK'],
    ['Alex Turner', 'Northern Lights'], ['Сергей Белов', 'Горячие Головы'], ['Анна Ким', 'Горячие Головы'], ['Marco Rossi', 'Curva Sud'], ['Лиза Орлова', 'Огнестрелы'], ['Нурлан Абаев', 'Ұлы жүз'],
    ['Igor Petrov', 'Belarus'], ['Виктор Цой', 'Кино'], ['Ruslan K', 'The Maw'], ['Дана Серикова', 'Ұлы жүз'], ['Paul Weber', 'Nordwind'], ['Ольга Никитина', 'Мушкетёры @ Co'], ['Самат Ергалиев', 'Стратегический запас'], [ME_NAME, 'Ұлы жүз']];
  const WEEKS = [['2026-12-14', '2026-12-21'], ['2026-12-07', '2026-12-14'], ['2026-11-30', '2026-12-07'], ['2026-11-23', '2026-11-30']];
  const dm = d => `${d.slice(8, 10)}.${d.slice(5, 7)}`;
  const week = i => { const r = rng('lbw' + i), rows = LB_NAMES.map(([n, t], k) => ({ n, t, me: n === ME_NAME, img: n === ME_NAME ? ME_AV : k % 3 === 0 ? `${A}teams/t${String(2 + k % 22).padStart(2, '0')}.webp` : null, r: r() }))
    .sort((a, b) => a.r - b.r).map((p, k) => ({ ...p, lvl: Math.max(2, 13 - Math.floor(k / 2.6) - (i && k > 3 ? 1 : 0)), c: 1 + (r() < 0.25 ? 1 : 0) }));
    const me = rows.find(p => p.me); if (me && i === 0) me.lvl = 10;
    return rows.sort((a, b) => b.lvl - a.lvl); };
  const ALLTIME = LB_NAMES.map(([n, t], k) => { const r = rng('lba' + n); const me = n === ME_NAME;
    return { n, t, me, img: me ? ME_AV : k % 3 === 0 ? `${A}teams/t${String(2 + k % 22).padStart(2, '0')}.webp` : null,
      max: me ? 10 : 7 + Math.floor(r() * 11), sum: me ? 126 : 40 + Math.floor(r() * 380), pct: me ? 63.4 : 47 + Math.round(r() * 360) / 10, cp: me ? 58 : 12 + Math.floor(r() * 120) }; });
  ALLTIME[0].max = 17; // Polina Solovyova holds the highest coupon level
  const LB_COLS = [['max', 'Макс.', 'Самый высокий уровень', 'уровень купона'], ['sum', 'Общий', 'Общий уровень', 'сумма пройденных уровней'], ['pct', '%', 'Точность', 'угаданных исходов'], ['cp', 'Куп.', 'Купоны', 'закрытых купонов']];

  /* ---------- data: Футбольный куш ---------- */
  // five points; on average a kick returns 95 % of the sum: (0 + 0,4 + 1,1 + 1,25 + 2) / 5 = 0,95
  const KUSH_X = [0, 0.4, 1.1, 1.25, 2];
  const KUSH_FREE = 1000;
  const KUSH = { free: true, stake: 1000, next: null };
  const endOfDay = () => { const d = new Date(); d.setHours(24, 0, 0, 0); return +d; };

  /* ---------- data: Викторина · угадай игрока ---------- */
  const QUIZ = { ans: ['гирасси', 'серу гирасси', 'guirassy', 'serhou guirassy'], name: 'Серу Гирасси', clubs: 9, apps: 348, goals: 162,
    path: [['2013–2014', 'Стад Лаваллуа 2', '', 0, 0], ['2014–2015', 'Лаваль', '', 4, 0], ['2015–2016', 'Лилль', 'Лилль', 9, 1], ['2016 · Аренда', 'Осер', 'Осер', 0, 0], ['2016–2019', 'Кёльн', 'fc-koln', 45, 9],
      ['2019 · Аренда', 'Амьен', '', 13, 3], ['2020–2022', 'Ренн', 'Ренн', 95, 40], ['2022–2024', 'Штутгарт', 'Штутгарт', 82, 62], ['2024–н. в.', 'Боруссия Дортмунд', 'Боруссия Дортмунд', 100, 47]],
    pool: ['Серу Гирасси', 'Виктор Осимхен', 'Александр Исак', 'Ромелу Лукаку', 'Душан Влахович', 'Жонатан Давид', 'Виктор Дьёкереш', 'Бенжамен Шешко', 'Лоис Опенда', 'Эмре Джан', 'Никлас Фюллькруг', 'Себастьен Аллер', 'Мусса Диаби', 'Ансу Фати', 'Артём Довбик', 'Тиджани Рейндерс', 'Мартин Терье', 'Эндрик'],
    tries: [], shown: 4, over: false, MAX: 6 };
  const QUIZ_CATS = [['path', 'Угадай игрока', 'По карьерному пути', ICO.path, true], ['rub', 'Вопросы по рубрикам', 'Скоро', ICO.quiz, false], ['shirt', 'Угадай клуб по форме', 'Скоро', ICO.shirt, false]];

  /* ---------- state ---------- */
  const S = { stack: [], lbw: 0, lbt: 'week', sort: 'max', ladTab: 'lad', pen: null };

  /* ---------- pieces ---------- */
  const srcOf = name => { const m = /src="([^"]+)"/.exec(crest(name)); return m ? m[1] : ''; };
  // three arcs around the logo: matches, goals, assists of the current level
  function rings(t, big) {
    const r = 44, C = 2 * Math.PI * r, seg = C / 3, gap = 9, L = t.L[t.lvl - 1];
    return `<svg class="ac-rg" viewBox="0 0 100 100" aria-hidden="true">${MET.map(([k], i) => { const p = t.pen ? 1 : Math.min(1, L[k] ? t.cur[k] / L[k] : 1), len = seg - gap;
      return `<circle cx="50" cy="50" r="${r}" class="tr" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-(i * seg) + C / 4 - gap / 2}"/><circle cx="50" cy="50" r="${r}" class="v k-${k}" stroke-dasharray="${len * p} ${C - len * p}" stroke-dashoffset="${-(i * seg) + C / 4 - gap / 2}"/>`; }).join('')}</svg>`;
  }
  const ring1 = (k, p) => { const r = 44, C = 2 * Math.PI * r; return `<svg class="ac-rg" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" class="tr"/><circle cx="50" cy="50" r="${r}" class="v k-${k}" stroke-dasharray="${C * p} ${C}" transform="rotate(-90 50 50)"/></svg>`; };
  const tLogo = t => t.logo ? `<img src="${t.logo}" alt="">` : crest(t.crest);
  const counts = t => { const L = t.L[t.lvl - 1]; return MET.map(([k]) => { const v = t.pen ? L[k] : t.cur[k], done = v >= L[k]; return `<span class="k-${k} ${done ? 'ok' : ''}">${done ? `${L[k]}${ICO.check}` : `${v}<i>/${L[k]}</i>`}</span>`; }).join(''); };

  // a coupon is a match ticket: both clubs' logos on a gradient between their colours, the match in two lines
  function ticket(c, compact) {
    const tm = c.state === 'live' ? `<span class="ac-tk-st live">${c.min}′${compact ? '' : ' · идёт'}</span>` : c.state === 'made' ? `<span class="ac-tk-st">${compact ? 'через' : 'Начнётся через'} <b class="num" data-fixs="${c.start}">${leftS(c.start - Date.now())}</b></span>`
      : `<span class="ac-tk-st due">${compact ? '' : 'Сгорит через '}<b class="num" data-fixs="${c.due}">${leftS(c.due - Date.now())}</b></span>`;
    const team = (n, i) => `<div class="ac-tk-r">${crest(n)}<span class="nm">${esc(n)}</span>${c.sc ? `<b class="num ${c.sc[i] < c.sc[1 - i] ? 'lose' : ''}">${c.sc[i]}</b>` : ''}</div>`;
    const act = c.state === 'new' ? ['Сделать прогноз', 'pred'] : c.state === 'up' ? ['Следующий прогноз', 'pred'] : null;
    const foot = compact ? `<div class="ac-tk-f"><span class="num">${N(c.sum)}${COIN}<i>× ${K(c.k)}</i></span></div>`
      : `<div class="ac-tk-f"><span class="num">${N(c.sum)}${COIN}<i>× ${K(c.k)}</i></span>${act ? `<span class="ac-ctaw"><button class="ac-cta acc" data-cpact="${c.id}">${act[0]}</button><span class="ac-tmr num" data-fix="${c.due}">${left(c.due - Date.now())}</span></span>`
        : `<span class="ac-tk-ok">${c.state === 'live' ? 'Матч идёт' : 'Прогноз сделан'}</span>`}</div>`;
    return `<div class="ac-tk ${compact ? 'sm' : ''}" data-cp="${c.id}">
      <div class="ac-tk-b" data-ca="${srcOf(c.home)}" data-cb="${srcOf(c.away)}" style="--fa:hsl(${hash(c.home) % 360} 45% 32%);--fb:hsl(${hash(c.away) % 360} 45% 32%)">
        <span class="ac-tk-lv">${compact ? `Ур. ${c.lvl}` : `#${c.id} · Уровень ${c.lvl}`}</span><span class="ac-tk-lg">${crest(c.home)}</span><span class="ac-tk-vs">VS</span><span class="ac-tk-lg">${crest(c.away)}</span>${tm}</div>
      <div class="ac-tk-in"><div class="ac-tk-m">${team(c.home, 0)}${team(c.away, 1)}</div>${c.note && !compact ? `<p class="ac-tk-note">${c.state === 'up' ? `<span class="ac-okc">${ICO.check}</span>` : ''}${esc(c.note)}</p>` : ''}${foot}</div></div>`;
  }
  // the gradient between the two clubs' colours: the mean of each logo's coloured pixels
  const COL = {};
  function logoColor(src) {
    if (!src) return Promise.resolve(null);
    return COL[src] || (COL[src] = new Promise(res => {
      const im = new Image();
      im.onload = () => { try {
        const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 32, 32);
        const d = x.getImageData(0, 0, 32, 32).data; let r = 0, g = 0, b = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 200) continue; const R = d[i], G = d[i + 1], B = d[i + 2], mx = Math.max(R, G, B), mn = Math.min(R, G, B), s = mx - mn;
          if (s < 30 && (mx > 215 || mx < 40)) continue; const k = s + 12; r += R * k; g += G * k; b += B * k; w += k; }
        res(w ? [r / w, g / w, b / w] : null); } catch (e) { res(null); } };
      im.onerror = () => res(null); im.src = src; }));
  }
  const dark = (c, f) => c.map(v => Math.round(v * f));
  function paintTickets(root) {
    root.querySelectorAll('.ac-tk-b[data-ca]:not([data-painted])').forEach(el => {
      el.dataset.painted = '1';
      Promise.all([logoColor(el.dataset.ca), logoColor(el.dataset.cb)]).then(([a, b]) => {
        if (a) el.style.setProperty('--fa', `rgb(${dark(a, 0.78)})`);
        if (b) el.style.setProperty('--fb', `rgb(${dark(b, 0.78)})`);
        if (a && b) el.style.setProperty('--fm', `rgb(${dark(a.map((v, i) => (v + b[i]) / 2), 0.6)})`);
      });
    });
  }

  /* ---------- the main screen ---------- */
  function mainHTML() {
    const pend = GAL.filter(t => t.pen).length;
    const season = MET.map(([k, n, , ic]) => { const s = SEASON[k]; return `<div class="ac-se k-${k}"><span class="ac-ri">${ring1(k, s.v / s.of)}<span class="ic">${ic}</span></span><b>${n}</b><small>Уровень ${s.lvl}</small><span class="num v"><em>${s.v}</em>/${s.of}</span></div>`; }).join('');
    const tours = GAL.map(t => `<button class="ac-gt ${t.pen ? 'pen' : ''}" data-gal="${t.id}"><span class="ac-ri big">${rings(t)}<span class="lg">${tLogo(t)}</span>${t.pen ? `<span class="ac-penb">${ICO.target}Пенальти</span>` : ''}</span><b>${esc(t.n)}</b><small>Уровень ${t.lvl}${t.pen ? ' пройден' : ''}</small><span class="ac-cn num">${counts(t)}</span></button>`).join('');
    const kfree = KUSH.free;
    return `<div class="ac-bar"><h1>Активность</h1>${meBar()}</div><div class="ac-sc" id="acScroll">
      <section class="ac-sec"><div class="ac-h2"><h2>Галеадор</h2>${pend ? `<span class="ac-pill">${ICO.target}${pend} ${pl(pend, 'пенальти', 'пенальти', 'пенальти')} ждёт удара</span>` : ''}</div>
        <h3 class="ac-h">Итог сезона</h3><div class="ac-season">${season}</div>
        <h3 class="ac-h">Ваши турниры</h3><div class="ac-gal">${tours}</div></section>
      <section class="ac-sec"><div class="ac-h2"><h2>Лесенка прогнозов</h2><button class="ac-more" data-open="ladder">Открыть ›</button></div>
        <div class="ac-swipe">${COUPONS.map(c => ticket(c, true)).join('')}</div>
        <div class="ac-ladrow"><button class="ac-lnk" data-open="ladder">${ICO.pump}Бесплатный пенальти · <b class="num" data-fixs="${LAD.next}">${leftS(LAD.next - Date.now())}</b></button><button class="ac-lnk" data-open="lb">${ICO.cup}Лидерборд</button></div></section>
      <section class="ac-sec"><div class="ac-h2"><h2>Футбольный куш</h2></div>
        <div class="ac-kush" style="background-image:linear-gradient(180deg,rgba(8,6,20,.1),rgba(8,6,20,.85) 72%),url('${AA('penalty-bg.webp')}')">
          <div class="ac-kx">${KUSH_X.slice().reverse().map(x => `<span class="num">×${K(x)}</span>`).join('')}</div>
          <div class="ac-kb"><div><b>${kfree ? 'Бесплатный удар сегодня' : 'Ваша ставка'}</b><small>${kfree ? `Сумма ${N(KUSH_FREE)}${COIN} · 5 точек в воротах` : `Следующий бесплатный через <span class="num" data-fixs="${KUSH.next}">${leftS(KUSH.next - Date.now())}</span>`}</small></div>
          ${kfree ? `<span class="ac-ctaw"><button class="ac-cta acc" data-kick="free">Бить бесплатно</button><span class="ac-tmr num" data-fix="${endOfDay()}">${left(endOfDay() - Date.now())}</span></span>` : ''}</div>
          ${kfree ? '' : `<div class="ac-stake"><div class="ac-chips">${[500, 1000, 5000, 10000].map(v => `<button class="ac-chip num" data-stake="${v}" aria-pressed="${KUSH.stake === v}">${N(v)}</button>`).join('')}</div>
            <label class="ac-in"><input id="acStake" inputmode="numeric" value="${KUSH.stake}" aria-label="Своя сумма">${COIN}</label><button class="ac-cta acc" data-kick="stake">Ударить за ${N(KUSH.stake)}</button></div>`}</div></section>
      <section class="ac-sec"><div class="ac-h2"><h2>Викторина</h2></div>
        <div class="ac-quiz">${QUIZ_CATS.map(([k, n, s, ic, on]) => `<button class="ac-qc ${on ? '' : 'off'}" data-quiz="${k}"><span class="ic">${ic}</span><b>${n}</b><small>${s}</small></button>`).join('')}</div></section></div>`;
  }

  /* ---------- Галеадор: one tournament's levels ---------- */
  function galHTML(id) {
    const t = GAL.find(x => x.id === id);
    const tot = MET.map(([k, , w]) => `<div class="k-${k}"><b class="num">${t.tot[k]}</b><small>${w}</small></div>`).join('');
    const lv = t.L.map((L, i) => { const n = i + 1, done = n < t.lvl || (n === t.lvl && t.pen), cur = n === t.lvl, lock = n > t.lvl + 1;
      if (done) return `<div class="ac-lv done ${cur && t.pen ? 'pen' : ''}"><div class="ac-lvh"><span class="ok">${ICO.check}</span><b>Уровень ${n}</b><span class="pz num">${N(t.prize[i])}${COIN}</span></div>
        <div class="ac-lvn num">${MET.map(([k, , w]) => `<span class="k-${k}"><em>${L[k]}</em> ${w}</span>`).join('')}</div>
        ${cur && t.pen ? `<div class="ac-lvp"><p>Уровень пройден — пробейте пенальти и умножьте приз</p><button class="ac-cta acc" data-galpen="${t.id}">${ICO.target}Пробить пенальти</button></div>` : ''}</div>`;
      const P = MET.map(([k, nm]) => { const v = cur ? t.cur[k] : 0, p = L[k] ? Math.min(1, v / L[k]) : 1, ok = cur && v >= L[k];
        return `<div class="ac-bar1 k-${k}"><span>${nm}</span><span class="num">${ok ? `${L[k]}${ICO.check}` : `<em>${v}</em>/${L[k]}`}</span><i><b style="width:${p * 100}%"></b></i></div>`; }).join('');
      return `<div class="ac-lv ${cur ? 'cur' : 'next'} ${lock ? 'lock' : ''}"><div class="ac-lvh"><b>Уровень ${n}</b>${cur ? `<span class="pc num">${lvlPct(t)}% завершено</span>` : lock ? `<span class="lk">${ICO.lock}</span>` : `<span class="pz num">${N(t.prize[i])}${COIN}</span>`}</div>${P}</div>`; }).join('');
    return `<div class="ac-bar sub"><button class="ac-ib" data-back aria-label="Назад">${ICO.back}</button><button class="ac-ttl" data-go="${t.go}" aria-label="Открыть турнир"><span class="lg">${tLogo(t)}</span><span><b>${esc(t.n)}</b><small>Уровень ${t.lvl}</small></span></button>${meBar()}</div>
      <div class="ac-sc"><div class="ac-tot"><p>Общая статистика</p><div>${tot}</div></div><div class="ac-lvs">${lv}</div>
      <button class="ac-more wide" data-go="${t.go}">Открыть турнир ›</button></div>`;
  }

  /* ---------- Лесенка ---------- */
  const gauge = () => LAD.gauge != null ? LAD.gauge : Math.max(0, Math.min(1, 1 - (LAD.next - Date.now()) / PEN_CYCLE));
  const pumpPrice = () => Math.max(1, Math.ceil((LAD.next - Date.now()) / M * 41 / 115));
  function gaugeSVG() {
    const g = gauge(), r = 64, C = Math.PI * r, a = Math.PI * (1 - g), kx = 80 + r * Math.cos(a), ky = 80 - r * Math.sin(a);
    return `<svg class="ac-gauge" viewBox="0 0 160 92" aria-hidden="true"><defs><linearGradient id="acG" x1="0" x2="1"><stop offset="0" stop-color="#FF5E4D"/><stop offset=".55" stop-color="#FFD23F"/><stop offset="1" stop-color="#5BD47A"/></linearGradient></defs>
      <path d="M16 80a64 64 0 0 1 128 0" class="tr"/><path d="M16 80a64 64 0 0 1 128 0" stroke="url(#acG)" class="v" stroke-dasharray="${C * g} ${C}"/><circle cx="${kx}" cy="${ky}" r="6" class="kn"/></svg>`;
  }
  const ballStyle = () => { const g = gauge(); return `--sx:${(1.18 - 0.18 * g).toFixed(3)};--sy:${(0.58 + 0.42 * g).toFixed(3)};--br:${(0.72 + 0.28 * g).toFixed(2)}`; };
  function ladHTML() {
    const full = gauge() >= 1, seg = `<div class="ac-seg" role="tablist">${[['lad', 'Лесенка'], ['lb', 'Лидерборд']].map(([k, l]) => `<button role="tab" data-ltab="${k}" aria-selected="${S.ladTab === k}">${l}</button>`).join('')}</div>`;
    const bar = `<div class="ac-bar sub"><button class="ac-ib" data-back aria-label="Назад">${ICO.back}</button>${seg}${meBar()}</div>`;
    if (S.ladTab === 'lb') return bar + `<div class="ac-sc" id="acLb">${lbHTML()}</div>`;
    return bar + `<div class="ac-sc"><div class="ac-lhero"><div><h2>Лесенка прогнозов</h2><p>Достигните самого высокого уровня и получите приз.</p></div><span class="ac-lic">${ICO.ladder}</span></div>
      <h3 class="ac-h">${full ? 'Мяч накачан — можно бить' : `Бесплатный пенальти через <b class="num" data-fixs="${LAD.next}">${leftS(LAD.next - Date.now())}</b>`}</h3>
      <div class="ac-pump"><div class="tx"><p>До ${PEN_DAY} пенальти за 24 часа.<br>Пробито пенальти: <b class="num">${LAD.kicked} из ${PEN_DAY}</b>.</p>
        ${full ? `<button class="ac-cta acc" data-ladkick>${ICO.target}Пробить пенальти</button>` : `<button class="ac-cta acc" data-pump>${ICO.pump}Накачать мяч за <b class="num">${pumpPrice()}</b>${COIN}</button>`}</div>
        <div class="ac-gw">${gaugeSVG()}<img class="ac-pball ${full ? 'full' : ''}" src="${AA('ball.webp')}" alt="" style="${ballStyle()}"></div></div>
      <div class="ac-h2 sm"><h3 class="ac-h">Активные купоны <i class="cnt num">${COUPONS.length}</i></h3><button class="ac-more" data-open="hist">${ICO.hist}История</button></div>
      <div class="ac-tks">${COUPONS.map(c => ticket(c, false)).join('')}</div></div>`;
  }
  function histHTML() {
    const days = [...new Set(HISTORY.map(h => h.d))];
    const row = h => `<div class="ac-tk hist ${h.res}"><div class="ac-tk-b" data-ca="${srcOf(h.home)}" data-cb="${srcOf(h.away)}" style="--fa:hsl(${hash(h.home) % 360} 45% 32%);--fb:hsl(${hash(h.away) % 360} 45% 32%)"><span class="ac-tk-lg">${crest(h.home)}</span><span class="ac-tk-lg">${crest(h.away)}</span></div>
      <div class="ac-tk-in"><div class="ac-hr"><span class="res">${h.res === 'won' ? 'Забран' : 'Проиграл'}</span><b class="num">#${h.id} · Ур. ${h.lvl}</b><span class="num sum">${h.res === 'won' ? '+' : ''}${N(h.sum)}${COIN}</span></div>
      <div class="ac-tk-m">${[h.home, h.away].map(n => `<div class="ac-tk-r">${crest(n)}<span class="nm">${esc(n)}</span></div>`).join('')}</div></div></div>`;
    return `<div class="ac-bar sub"><button class="ac-ib" data-back aria-label="Назад">${ICO.back}</button><span class="ac-ttl t"><b>История купонов</b></span>${meBar()}</div>
      <div class="ac-sc">${days.map(d => `<h3 class="ac-h num">${dm(d)}</h3><div class="ac-tks">${HISTORY.filter(h => h.d === d).map(row).join('')}</div>`).join('')}</div>`;
  }
  const WEEK_END = Date.parse('2026-12-21T00:00:00+02:00');
  function lbHTML() {
    const rows = week(S.lbw), groups = [...new Set(rows.map(r => r.lvl))];
    const rec = LB_COLS.slice(0, 3).map(([k, , n, s]) => { const b = [...ALLTIME].sort((x, y) => y[k] - x[k])[0];
      return `<button class="ac-rec" data-lbt="${k}"><small>${n}</small>${av(b.n, b.img)}<b>${esc(b.n)}</b><span class="num v">${k === 'pct' ? `${b[k].toFixed(1).replace('.', ',')}%` : b[k]}</span><small>${s}</small></button>`; }).join('');
    return `<div class="ac-wk">${WEEKS.map(([f, t], i) => `<button class="ac-chip" data-lbw="${i}" aria-pressed="${S.lbw === i}"><span class="num">${dm(f)}–${dm(t)}</span></button>`).join('')}</div>
      ${S.lbw === 0 ? `<p class="ac-cap"><b class="num">100 000</b>${COIN} будет распределено через <b class="num" data-fixs="${WEEK_END}">${leftS(WEEK_END - Date.now())}</b> среди купонов максимального уровня. В рейтинг берутся только закрытые купоны.</p>` : '<p class="ac-cap">Неделя завершена · приз распределён среди купонов максимального уровня.</p>'}
      <div class="ac-h2 sm"><h3 class="ac-h">Рекордсмены</h3><button class="ac-more" data-lbt="max">Сводная таблица ›</button></div><div class="ac-recs">${rec}</div>
      <div class="ac-lbh"><span>Игрок</span><span>Купоны</span></div>
      ${groups.map(l => { const g = rows.filter(r => r.lvl === l), n = g.reduce((s, r) => s + r.c, 0);
        return `<div class="ac-lg"><b>Уровень ${l}</b><span>${n} ${pl(n, 'купон', 'купона', 'купонов')}</span></div>${g.map(r => `<div class="ac-lr ${r.me ? 'me' : ''}" data-prof="${esc(r.n)}" role="button">${av(r.n, r.img)}<span class="who"><b>${esc(r.n)}${r.me ? ' <em>Вы</em>' : ''}</b><small>${esc(r.t)}</small></span><span class="num">${r.c}</span></div>`).join('')}`; }).join('')}`;
  }
  // one table for every record: tap a column to sort by it; your row pinned at the bottom, a tap scrolls to it
  function tableHTML() {
    const k = S.sort, rows = [...ALLTIME].sort((a, b) => b[k] - a[k] || b.max - a.max), mi = rows.findIndex(r => r.me);
    const cell = (r, c) => c === 'pct' ? `${r[c].toFixed(1).replace('.', ',')}%` : r[c];
    // your row sticks to the bottom while your place is further down; a tap scrolls to it
    const tr = (r, i) => `<tr class="${r.me ? 'me' : ''}" ${r.me ? 'id="acMe" data-pin' : ''}><td class="s p num">${i + 1}</td><td class="s n"><span class="pl">${av(r.n, r.img)}<span class="who"><b>${esc(r.n)}${r.me ? ' <em>Вы</em>' : ''}</b><small>${esc(r.t)}</small></span></span></td>${LB_COLS.map(([c]) => `<td class="num ${c === k ? 'on' : ''}">${cell(r, c)}</td>`).join('')}</tr>`;
    return `<div class="ac-bar sub"><button class="ac-ib" data-back aria-label="Назад">${ICO.back}</button><span class="ac-ttl t"><b>Сводная таблица</b><small>Лесенка прогнозов · за всё время</small></span>${meBar()}</div>
      <div class="ac-sc ac-tw" id="acTbl"><table class="ac-t"><thead><tr><th class="s p">#</th><th class="s n">Игрок</th>${LB_COLS.map(([c, l]) => `<th data-sort="${c}" class="${c === k ? 'on' : ''}">${l}${c === k ? ' ↓' : ''}</th>`).join('')}</tr></thead><tbody>${rows.map(tr).join('')}</tbody></table></div>
`;
  }

  /* ---------- Викторина · угадай игрока ---------- */
  function quizHTML() {
    const Z = QUIZ, won = Z.tries.some(t => t.ok), over = won || Z.over || Z.tries.length >= Z.MAX;
    const shown = over ? Z.path.length : Math.min(Z.path.length, Z.shown);
    const rows = Z.path.map(([y, n, c, ap, g], i) => { const open = i < shown, cr = c ? (/^[a-z-]+$/.test(c) ? `<img class="crest-img" src="${A}clubs/${c}.webp" alt="">` : crest(c)) : crest(n);
      return `<div class="ac-cp ${i % 2 ? 'r' : ''} ${open ? '' : 'hid'}"><span class="nd">${open ? cr : '?'}</span><div class="cd"><div><small>${open ? esc(y) : '••••'}</small><b>${open ? esc(n) : 'Откроется после попытки'}</b></div>${open ? `<span class="st num"><span>${ap}${ICO.shirt}</span><span>${g}${ICO.ball}</span></span>` : ''}</div></div>`; }).join('');
    const tries = Array.from({ length: Z.MAX }, (_, i) => { const t = Z.tries[i]; return t ? `<span class="ac-try ${t.ok ? 'ok' : t.skip ? 'sk' : 'no'}">${t.ok ? ICO.check : t.skip ? '' : ICO.x}${esc(t.skip ? 'Пропуск' : t.v)}</span>` : `<span class="ac-try e num">${i + 1}</span>`; }).join('');
    return `<div class="ac-bar sub"><button class="ac-ib" data-back aria-label="Назад">${ICO.back}</button><span class="ac-ttl t"><b>Карьерный путь</b><small>Викторина · угадай игрока</small></span>${meBar()}</div>
      <div class="ac-sc qz"><div class="ac-qh"><span class="ac-qav ${over ? 'open' : ''}">${over ? ini(Z.name) : '?'}</span><b>${over ? esc(Z.name) : 'Кто этот игрок?'}</b>${won ? '<span class="ac-pill ok">Угадали</span>' : over ? '<span class="ac-pill">Ответ</span>' : ''}</div>
      <div class="ac-qs"><div class="hd"><b>Клубная карьера</b><small>2013 — н. в.</small></div><div class="ac-qn"><span><small>Клубы</small><b class="num">${ICO.shield}${Z.clubs}</b></span><span><small>Выступления</small><b class="num">${ICO.shirt}${Z.apps}</b></span><span><small>Голы</small><b class="num">${ICO.ball}${Z.goals}</b></span></div></div>
      <div class="ac-path">${rows}</div></div>
      <div class="ac-qf"><div class="ac-tries">${tries}</div>
      ${over ? `<button class="ac-cta acc wide" data-qreset>Новый игрок</button>` : `<div class="ac-qin"><input id="acGuess" placeholder="Фамилия игрока" autocomplete="off" aria-label="Ваш ответ"><button class="ac-cta" data-qskip>Пропустить</button></div><div class="ac-sug" id="acSug"></div>
      <button class="ac-cta acc wide" data-qgo>Ответить</button>`}</div>`;
  }
  function guess(v) {
    const Z = QUIZ, s = v.trim().toLowerCase().replace(/ё/g, 'е'); if (!s) return;
    const ok = Z.ans.some(a => s === a || s.endsWith(' ' + a) || a.endsWith(' ' + s) && s.length > 4);
    Z.tries.push({ v: v.trim(), ok }); if (!ok) Z.shown++;
    if (ok) toast('Верно! Это Серу Гирасси');
    draw();
  }

  /* ---------- the penalty game: Футбольный куш, Лесенка, Галеадор ---------- */
  // five points in the goal (% of the picture); the multipliers are shuffled for every kick
  const SPOTS = [[29, 41.6], [71, 41.6], [50, 45], [29, 48.4], [71, 48.4]];
  const shuffle = a => { const r = new Uint32Array(a.length); crypto.getRandomValues(r); const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = r[i] % (i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  function openPen(mode, sum, extra) { S.pen = { mode, sum, start: sum, lvl: 1, busy: false, res: null, xs: null, pick: null, ...extra }; q('#acPen').hidden = false; drawPen(); }
  function penHTML() {
    const P = S.pen, x = P.res;
    const title = P.mode === 'kush' ? 'Футбольный куш' : 'Пенальти';
    const spot = (s, i) => { const v = P.xs ? P.xs[i] : null, d = v == null ? 0 : Math.round(P.prev * v - P.prev);
      return `<button class="ac-sp ${v == null ? '' : i === P.pick ? (v >= 1 ? 'win' : 'lose') : 'shown'}" data-spot="${i}" style="left:${s[0]}%;top:${s[1]}%" ${P.busy || P.sum <= 0 ? 'disabled' : ''} aria-label="Точка ${i + 1}">${v == null ? `<img src="${AA('ball.webp')}" alt="">` : `<span class="num">${d > 0 ? '+' : ''}${N(d)}</span>`}</button>`; };
    const msg = x == null ? ['Бейте по мячу и умножайте свой приз!', 'Выберите точку в воротах'] : P.sum <= 0 ? ['Вратарь взял…', 'Сумма сгорела'] : x >= 2 ? ['Идеальный удар!', 'Бейте ещё — или заберите приз'] : x >= 1 ? ['Гол!', 'Бейте ещё — или заберите приз'] : x > 0 ? ['Штанга…', 'Часть суммы сохранена · бейте ещё или заберите'] : ['Вратарь взял…', ''];
    return `<div class="ac-pen"><div class="ac-pst"><img class="bg" src="${AA('penalty-bg.webp')}" alt="">
      <div class="ac-pbar"><button class="ac-ib" data-penx aria-label="Назад">${ICO.back}</button><b>${title}</b>${meBar()}</div>
      <div class="ac-phd"><div><b>Ваша сумма <span class="num">${N(P.sum)}</span>${COIN}</b><small>Уровень <span class="num">${P.lvl}</span></small></div>${P.res != null && P.sum > 0 ? '<button class="ac-cta acc" data-take>Забрать приз</button>' : ''}</div>
      ${SPOTS.map(spot).join('')}
      <img class="ac-pk" id="acBall" src="${AA('ball.webp')}" alt="" style="left:50%;top:74%">
      <div class="ac-pmsg ${x == null ? '' : x >= 1 ? 'good' : 'bad'}"><b>${msg[0]}</b><small>${msg[1]}</small>
        ${P.sum <= 0 ? `<button class="ac-cta acc" data-penx>${P.mode === 'kush' ? 'Ещё попытка' : 'Закрыть'}</button>` : ''}
        ${P.mode === 'kush' && x == null && P.lvl === 1 ? `<span class="ac-odds">В воротах ${KUSH_X.length} точек: ${KUSH_X.slice().reverse().map(v => '×' + K(v)).join(' · ')}</span>` : ''}</div></div></div>`;
  }
  function drawPen() { q('#acPen').innerHTML = penHTML(); }
  function kick(i) {
    const P = S.pen; if (!P || P.busy || P.sum <= 0) return;
    if (P.res != null && P.xs) { P.xs = null; P.res = null; }
    P.busy = true; P.pick = i;
    const xs = shuffle(KUSH_X), ball = q('#acBall'), st = q('.ac-pst');
    const [tx, ty] = SPOTS[i], W = st.clientWidth, Hh = st.clientHeight, dx = (tx - 50) / 100 * W, dy = (ty - 74) / 100 * Hh;
    q('#acPen').querySelectorAll('.ac-sp').forEach(b => { b.disabled = true; });
    const fly = ball.animate([
      { transform: 'translate(-50%,-50%) scale(1) rotate(0)' },
      { transform: `translate(calc(-50% + ${dx * 0.45 - Math.sign(dx || 1) * 18}px),calc(-50% + ${dy * 0.62}px)) scale(.62) rotate(380deg)`, offset: 0.45 },
      { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.34) rotate(760deg)` }], { duration: 620, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' });
    fly.onfinish = () => {
      st.classList.add('net'); setTimeout(() => st.classList.remove('net'), 500);
      P.prev = P.sum; P.xs = xs; P.res = xs[i]; P.sum = Math.round(P.sum * xs[i]); P.busy = false; P.kicks = (P.kicks || 0) + 1; P.lvl = Math.max(1, P.kicks);
      if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) { /* no vibration */ }
      drawPen();
    };
  }
  function take() {
    const P = S.pen; if (!P) return;
    toast(`+${N(P.sum)} монет · ${P.mode === 'kush' ? 'Футбольный куш' : 'приз пенальти'}`);
    if (P.mode === 'gal') { const t = GAL.find(x => x.id === P.gal); if (t) { t.pen = false; t.lvl++; t.cur = { m: 0, g: 0, a: 0 }; } }
    closePen();
  }
  function closePen() {
    const P = S.pen; S.pen = null; q('#acPen').hidden = true; q('#acPen').innerHTML = '';
    if (P && P.mode === 'ladder' && P.res != null) { LAD.kicked = Math.min(PEN_DAY, LAD.kicked + 1); LAD.next = Date.now() + PEN_CYCLE; LAD.gauge = null; }
    draw(); badge();
  }

  /* ---------- shell ---------- */
  function draw() {
    const el = q('#act'); if (!el) return;
    const top = S.stack[S.stack.length - 1];
    const keep = (q('#act .ac-sc') || {}).scrollTop || 0;
    el.innerHTML = !top ? mainHTML() : top.k === 'gal' ? galHTML(top.id) : top.k === 'ladder' ? ladHTML() : top.k === 'hist' ? histHTML() : top.k === 'table' ? tableHTML() : top.k === 'quiz' ? quizHTML() : mainHTML();
    el.dataset.v = top ? top.k : 'main';
    const sc = q('#act .ac-sc'); if (sc && top && top.keep) sc.scrollTop = keep;
    paintTickets(el);
    if (top && top.k === 'table') pinMe();
  }
  function push(k, extra) { S.stack.push({ k, ...extra }); draw(); const sc = q('#act .ac-sc'); if (sc) sc.scrollTop = 0; }
  function back() { S.stack.pop(); draw(); }
  function pinMe() {}
  function badge() {
    const t = q('#tabbar [data-tab="activity"]'); if (!t) return;
    const fresh = GAL.some(x => x.pen) || KUSH.free;
    let d = t.querySelector('.ndot'); if (fresh && !d) { d = document.createElement('i'); d.className = 'ndot'; t.appendChild(d); } else if (!fresh && d) d.remove();
  }
  function go(to) {
    const [k, a, b, c] = to.split(':');
    if (k === 'tn' && window.TN) return TN.open(a === 'big5' ? { kind: 'big5', code: b, tab: c } : { kind: a, code: b, tab: c });
  }
  function show(on) {
    q('#act').hidden = !on;
    document.documentElement.classList.toggle('on-act', on);
    if (on) {
      S.stack = []; draw(); const sc = q('#act .ac-sc'); if (sc) sc.scrollTop = 0;
      setTimeout(() => { document.querySelectorAll('#tabbar .tab').forEach(b => b.toggleAttribute('aria-current', false)); q('#tabbar [data-tab="activity"]').setAttribute('aria-current', 'page'); }, 0);
    } else if (S.pen) closePen();
  }
  function kushStake() { const i = q('#acStake'), v = Math.round(+String(i ? i.value : KUSH.stake).replace(/\D/g, '')); return Math.max(100, Math.min(100000, v || 0)); }

  const wait = setInterval(() => {
    if (typeof esc !== 'function' || typeof meBar !== 'function' || typeof crest !== 'function' || !q('#tabbar [data-tab="activity"]')) return;
    clearInterval(wait);
    const el = document.createElement('section'); el.className = 'ac'; el.id = 'act'; el.hidden = true; el.setAttribute('aria-label', 'Активность');
    const pen = document.createElement('div'); pen.id = 'acPen'; pen.hidden = true;
    document.body.appendChild(el); document.body.appendChild(pen);
    q('#tabbar').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; show(b.dataset.tab === 'activity'); });
    el.addEventListener('click', e => {
      const t = e.target, c = s => t.closest(s);
      let x;
      if (c('[data-back]')) return back();
      if ((x = c('[data-go]'))) return go(x.dataset.go);
      if ((x = c('[data-gal]'))) return push('gal', { id: x.dataset.gal });
      if ((x = c('[data-galpen]'))) { const g = GAL.find(y => y.id === x.dataset.galpen); return openPen('gal', g.prize[g.lvl - 1], { gal: g.id }); }
      if ((x = c('[data-open]'))) { const k = x.dataset.open; if (k === 'lb') { S.ladTab = 'lb'; return push('ladder'); } if (k === 'ladder') { S.ladTab = 'lad'; return push('ladder'); } return push(k); }
      if ((x = c('[data-ltab]'))) { S.ladTab = x.dataset.ltab; return draw(); }
      if ((x = c('[data-lbw]'))) { S.lbw = +x.dataset.lbw; S.stack[S.stack.length - 1].keep = true; draw(); S.stack[S.stack.length - 1].keep = false; return; }
      if ((x = c('[data-lbt]'))) { S.sort = x.dataset.lbt; return push('table'); }
      if ((x = c('[data-sort]'))) { S.sort = x.dataset.sort; return draw(); }
      if (c('[data-pin]')) { const me = q('#acMe'), sc = q('#acTbl'); if (me && sc) sc.scrollTo({ top: me.offsetTop - sc.clientHeight / 2, behavior: 'smooth' }); return; }
      if ((x = c('[data-cpact]'))) return toast(`Купон #${x.dataset.cpact} — откроется выбор прогноза`);
      if ((x = c('[data-cp]'))) { S.ladTab = 'lad'; if (!S.stack.length) push('ladder'); return; }
      if (c('[data-pump]')) {
        const price = pumpPrice(), from = gauge(), t0 = performance.now();
        const step = now => { const p = Math.min(1, (now - t0) / 900); LAD.gauge = from + (1 - from) * (1 - Math.pow(1 - p, 3)); const w = q('#act .ac-gw'); if (w) { w.querySelector('.ac-gauge').outerHTML = gaugeSVG(); w.querySelector('.ac-pball').setAttribute('style', ballStyle()); }
          if (p < 1) requestAnimationFrame(step); else { LAD.gauge = 1; LAD.next = Date.now(); toast(`Мяч накачан · −${price} монет`); draw(); } };
        return requestAnimationFrame(step);
      }
      if (c('[data-ladkick]')) return openPen('ladder', 1000);
      if ((x = c('[data-kick]'))) {
        if (x.dataset.kick === 'free') { KUSH.free = false; KUSH.next = endOfDay(); badge(); return openPen('kush', KUSH_FREE); }
        KUSH.stake = kushStake(); return openPen('kush', KUSH.stake);
      }
      if ((x = c('[data-stake]'))) { KUSH.stake = +x.dataset.stake; const sc = q('#acScroll'), top = sc ? sc.scrollTop : 0; draw(); const n = q('#acScroll'); if (n) n.scrollTop = top; return; }
      if ((x = c('[data-quiz]'))) { if (x.classList.contains('off')) return toast('Рубрика появится позже'); return push('quiz'); }
      if (c('[data-qskip]')) { QUIZ.tries.push({ skip: true }); QUIZ.shown++; return draw(); }
      if (c('[data-qgo]')) return guess((q('#acGuess') || {}).value || '');
      if ((x = c('[data-sug]'))) return guess(x.dataset.sug);
      if (c('[data-qreset]')) { QUIZ.tries = []; QUIZ.shown = 4; QUIZ.over = false; return draw(); }
    });
    el.addEventListener('input', e => {
      if (e.target.id === 'acStake') { const v = kushStake(), b = q('[data-kick="stake"]'); if (b) b.textContent = `Ударить за ${N(v)}`; el.querySelectorAll('[data-stake]').forEach(k => k.setAttribute('aria-pressed', +k.dataset.stake === v)); }
      if (e.target.id === 'acGuess') { const s = e.target.value.trim().toLowerCase(), box = q('#acSug');
        box.innerHTML = s.length < 2 ? '' : QUIZ.pool.filter(n => n.toLowerCase().includes(s)).slice(0, 5).map(n => `<button data-sug="${esc(n)}">${esc(n)}</button>`).join(''); }
    });
    el.addEventListener('keydown', e => { if (e.target.id === 'acGuess' && e.key === 'Enter') guess(e.target.value); });
    pen.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-penx]')) return closePen();
      if (t.closest('[data-take]')) return take();
      const s = t.closest('[data-spot]'); if (s) return kick(+s.dataset.spot);
    });
    setInterval(() => {
      if (el.hidden) return; const n = Date.now();
      el.querySelectorAll('[data-fix]').forEach(c => { c.textContent = left(+c.dataset.fix - n); });
      el.querySelectorAll('[data-fixs]').forEach(c => { c.textContent = leftS(+c.dataset.fixs - n); });
      const top = S.stack[S.stack.length - 1];
      if (top && top.k === 'ladder' && S.ladTab === 'lad' && LAD.gauge == null) { const w = q('#act .ac-gw'), b = q('#act [data-pump] .num'); if (w) w.querySelector('.ac-gauge').outerHTML = gaugeSVG(); if (b) b.textContent = pumpPrice(); if (gauge() >= 1 && b) draw(); }
    }, 1000);
    badge();
    window.ACT = { show, S, draw, push, back, openPen, kick, KUSH, KUSH_X, GAL, QUIZ };
  }, 50);
})();
