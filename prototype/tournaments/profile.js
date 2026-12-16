/* Профиль игрока (owner 2026-12-15).
   A compact header: the framed avatar on the left; name, flag, PWR on a plate, alliance and team, friends and followers on
   the right; the account's date bottom right; a shelf of trophies along the bottom edge. Under it sticky tabs:
   Обзор · Матчи · Карьера · Статистика · Турниры · Трофеи. The calendar is the first thing in «Обзор».
   Your own profile: tokens and inventory, editing the frame, avatar and background, career management.
   Someone else's: no wallet, «В друзья» / «Подписаться» / «Сравнить PWR».
   Coins live in the header and the portfolio in its own tab, so the profile does not repeat them.
   Demo data for now. Uses globals from app.js: esc, toast, crest, meBar, ratingBadge, ratingColor, A, AVATAR, ME_IMG, ME; window.TN. */
(() => {
  const q = s => document.querySelector(s);
  const PA = n => `${A}profile/${n}`;
  const ME_NAME = 'Юрий Смусенко';
  const N = n => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');
  const pl = (n, a, b, c) => { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c; };
  const ini = n => esc(n.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?');
  const COIN = `<img class="pf-cur" width="16" height="16" src="${A}buffs/coin.webp" alt="монет">`;
  const FLAG_KZ = '<svg class="pf-flag" viewBox="0 0 30 20" role="img" aria-label="Казахстан"><rect width="30" height="20" rx="3" fill="#00AFCA"/><circle cx="15" cy="9.4" r="3.6" fill="#FEC50C"/><path d="M10.5 14.2q4.5 2 9 0" stroke="#FEC50C" stroke-width="1.2" fill="none"/></svg>';
  const ICO = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="4" y="5.5" width="16" height="14" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13l-3-3M20 16H7l3 3"/></svg>',
    leave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/></svg>',
    bolt: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M13 5.5 8 13h4l-1 5.5L16 11h-4z"/></svg>',
    ring: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M13 8.5 10.5 12.5h2.5l-1 3"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    add: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    cmp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M12 3 20.5 18H3.5z"/><path d="M12 9 15.5 15h-7z"/></svg>',
    ball: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="m12 7.6 3.1 2.3-1.2 3.7h-3.8l-1.2-3.7z"/></svg>',
    racket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><ellipse cx="14" cy="9" rx="5.5" ry="6" transform="rotate(35 14 9)"/><path d="m10 13.5-6 6.5"/><circle cx="6" cy="6" r="1.6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    subs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.6"/><path d="M2.8 19.5c.4-3.4 3-5.6 6.2-5.6 1.4 0 2.6.4 3.6 1.1"/><path d="M15.6 18.2v-2.6a2.9 2.9 0 0 1 5.8 0v2.6l1 1.3h-7.8z"/><path d="M17.6 21.2h1.8"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
  };

  /* ---------- the account ---------- */
  const FRAMES = [['stripe', 'Клубная'], ['gold', 'Золотая'], ['neon', 'Неон'], ['green', 'Альянс'], ['thin', 'Тонкая']];
  const BGS = [['jersey', 'Джерси', `url('${PA('bg-jersey.webp')}') center/cover`], ['night', 'Ночь', 'radial-gradient(120% 90% at 80% 0%,#3B2A78,#0D0B1C 70%)'],
    ['pitch', 'Газон', 'linear-gradient(160deg,#1F5B33,#0B1E12 75%)'], ['sun', 'Закат', 'linear-gradient(160deg,#8A3B12,#1A0D08 75%)']];
  const AVATARS = Array.from({ length: 12 }, (_, i) => `${A}teams/t${String(i + 1).padStart(2, '0')}.webp`);
  const LOOK = { frame: 'stripe', bg: 'jersey', av: `${A}teams/t01.webp` };
  try { Object.assign(LOOK, JSON.parse(localStorage.getItem('bofp-profile') || '{}')); } catch (e) { /* private mode */ }
  const saveLook = () => { try { localStorage.setItem('bofp-profile', JSON.stringify(LOOK)); } catch (e) { /* private mode */ } };

  // a player's profile: the owner's real account, or someone else's (same shape, no wallet)
  function person(name) {
    const me = !name || name === ME_NAME, h = hash(name || ME_NAME);
    if (me) return { me: true, name: ME_NAME, av: LOOK.av, frame: LOOK.frame, bg: LOOK.bg, pwr: 57, since: '04.11.18', friends: 18, subs: 18,
      alliance: ME.alliance, team: ME.team, fan: ME.fanClub, nat: 'Франция', atp: 493, pair: 'Ruslan Ramazanov', mixed: 'Мира Ветрова', tokens: [1914, 9], inv: 2 };
    return { me: false, name, av: `${A}teams/t${String(2 + h % 22).padStart(2, '0')}.webp`, frame: FRAMES[h % FRAMES.length][0], bg: BGS[h % BGS.length][0], pwr: 30 + h % 60,
      since: `${String(1 + h % 28).padStart(2, '0')}.${String(1 + h % 12).padStart(2, '0')}.${19 + h % 6}`, friends: 5 + h % 60, subs: 3 + h % 90,
      alliance: ['Eastern Green', 'Northern Blue', 'Southern Red', 'Western Yellow'][h % 4], team: 'Жили-Были', fan: ['Фенербахче', 'Бенфика', 'Аякс', 'Порту'][h % 4], nat: ['Испания', 'Италия', 'Германия'][h % 3],
      atp: 200 + h % 900, pair: ME_NAME, mixed: 'Тимур Юсупов', friend: name === 'Мира Ветрова' };
  }
  const plate = (v, big) => `<span class="pf-pwr num ${big ? 'big' : ''}"><i>PWR</i>${v}</span>`;
  const avImg = (src, alt = '') => `<img src="${src}" alt="${esc(alt)}">`;

  /* ---------- career: who the player plays for ---------- */
  const ROLES = P => [
    { k: 'all', n: 'Сборная альянса', v: P.alliance, pwr: 18, lock: true, sub: 'Назначается по альянсу',
      hist: [['01.09.24', `Вошёл в сборную альянса ${P.alliance}`]] },
    { k: 'team', n: 'Команда', v: P.team, pwr: 78, sub: 'Green BIG 5 · Лига 2', go: 'tn:big5:g5:table',
      hist: [['14.02.25', `TOMSK → ${P.team}`], ['03.03.22', 'Перешёл из свободных агентов в TOMSK']] },
    { k: 'fan', n: 'Фан-клуб', v: P.fan, pwr: 59, sub: 'Суперлига', go: 'tn:real:tur:auction', transfer: true,
      hist: [['02.01.26', `Утрехт → ${P.fan}`], ['17.08.25', 'Брест → Утрехт'], ['16.01.24', 'Перешёл в свободные агенты из Брест'], ['19.07.23', 'Перешёл из свободных агентов в Брест']] },
    { k: 'nat', n: 'Сборная', v: P.nat, pwr: 48, sub: 'Лига наций', transfer: true, hist: [['05.09.24', `Перешёл из свободных агентов в сборную ${P.nat}`]] },
    { k: 'atp', n: 'ATP', v: `№ ${P.atp}`, racket: true, sub: 'Индивидуальный рейтинг', hist: [['11.01.25', 'Вступил в федерацию ATP']] },
    { k: 'pair', n: 'ATP пара', v: P.pair, person: true, sub: 'Парный разряд', hist: [['20.03.25', `Пара с ${P.pair}`]] },
    { k: 'mix', n: 'Микст', v: P.mixed, person: true, sub: 'Смешанная пара', hist: [['02.06.25', `Пара с ${P.mixed}`]] },
  ];
  const roleLogo = r => r.racket ? `<span class="pf-rl ic">${ICO.racket}</span>` : r.person ? `<span class="pf-rl"><span class="pf-ini" style="--h:${hash(r.v) % 360}">${ini(r.v)}</span></span>` : `<span class="pf-rl">${crest(r.v)}</span>`;

  /* ---------- matches: the player's calendar across every role ---------- */
  // `my` — the player's side; g / a — their goals and assists; r — their rating (owner 2026-12-16: show what the player did)
  const B5L = `${A}green-big-5-logo.webp`, BCL = `${A}bofp-champions-league-logo.webp`;
  const MATCHES = [
    { s: 'live', min: "67'", comp: 'Суперлига · 16-й тур', crestOf: 'Галатасарай', home: 'Галатасарай', away: 'Фенербахче', sc: [1, 0], my: 0, g: 1 },
    { s: 'next', t: '21:00', d: '16.12', comp: 'Green BIG 5 · Лига 2 · 11-й тур', logo: B5L, home: 'Ұлы жүз', away: 'Жили-Были', my: 0, go: 'tn:big5:g5:cal' },
    { s: 'next', t: '21:45', d: '18.12', comp: 'BofP National teams · 3-й тур', crestOf: 'Франция', home: 'Франция', away: 'Бельгия', my: 0 },
    { s: 'next', t: '14:00', d: '19.12', comp: 'ATP · пары · 1/8', racket: true, home: 'Смусенко / Рамазанов', away: 'Ким / Ли', tennis: true, my: 0 },
    { s: 'done', d: '14.12', comp: 'Green BIG 5 · Лига 2 · 10-й тур', logo: B5L, home: 'Ұлы жүз', away: 'Жили-Были', sc: [2, 1], my: 0, g: 1, r: 8.1, go: 'tn:big5:g5:cal' },
    { s: 'done', d: '13.12', comp: 'Суперлига · 15-й тур', crestOf: 'Галатасарай', home: 'Бешикташ', away: 'Галатасарай', sc: [1, 3], my: 1, a: 1, r: 7.4 },
    { s: 'done', d: '11.12', comp: 'Микст · 1/4', racket: true, home: 'Смусенко / Ветрова', away: 'Орлов / Ли', sc: [2, 1], my: 0, r: 6.6, tennis: true },
    { s: 'done', d: '07.12', comp: 'BofP National teams · 2-й тур', crestOf: 'Франция', home: 'Италия', away: 'Франция', sc: [1, 1], my: 1, r: 5.5 },
    { s: 'done', d: '05.12', comp: 'Green BIG 5 · Лига 2 · 9-й тур', logo: B5L, home: 'Ұлы жүз', away: 'Огнестрелы', sc: [0, 2], my: 0, r: 4.6 },
    { s: 'done', d: '03.12', comp: 'BofP Champions League · 4-й квал. раунд', logo: BCL, home: 'TOMSK', away: 'Ұлы жүз', sc: [2, 3], my: 1, g: 2, a: 1, r: 9.2, go: 'tn:bofp:bcl:cal' },
  ];
  const tcr = (n, ten) => ten ? `<span class="crest pf-tn" style="--h:${hash(n) % 360}" aria-hidden="true">${ini(n.split(' / ')[0])}</span>` : crest(n);
  // someone else's calendar shows their clubs in place of yours
  const theirs = m => { const P = S.P; if (!P || P.me) return m; if (m.crestOf === ME.fanClub) m = { ...m, crestOf: P.fan }; const sw = { [ME.fanClub]: P.fan, 'Франция': P.nat, 'Смусенко / Рамазанов': `${P.name.split(' ')[1] || P.name} / Смусенко`, 'Смусенко / Ветрова': `Юсупов / ${P.name.split(' ')[1] || P.name}` };
    let h = sw[m.home] || m.home, a = sw[m.away] || m.away;
    if (h === a) { if (sw[m.home]) a = m.home; else h = m.away; }   // their club met yours: keep both sides distinct
    return { ...m, home: h, away: a }; };
  const EVI = { g: `<img class="pf-evi" width="14" height="14" src="${A}icons/goal.png" alt="Голы">`, a: `<img class="pf-evi" width="13" height="13" src="${A}icons/assist.png" alt="Ассисты">` };
  // a match as in FlashScore: date, the two teams in two lines, what the player did, the score, the result; a thin outline in the result's colour
  function match(m0) {
    const m = theirs(m0), my = m.my || 0;
    const res = m.s === 'done' ? (m.sc[my] > m.sc[1 - my] ? 'w' : m.sc[my] < m.sc[1 - my] ? 'l' : 'd') : m.s;
    const lost = k => m.s === 'done' && m.sc[k] < m.sc[1 - k];
    const time = m.s === 'live' ? `<span class="dt live num"><i></i>${m.min}</span>` : m.s === 'done' ? `<span class="dt num">${m.d}</span>` : `<span class="dt num">${m.d}<b>${esc(m.t)}</b></span>`;
    const team = (n, k) => `<div class="tm ${lost(k) ? 'lose' : ''} ${k === my ? 'mine' : ''}">${tcr(n, m.tennis)}<span class="nm">${esc(n)}</span></div>`;
    const did = `${m.g ? `<span class="ev">${EVI.g}${m.g > 1 ? `<i class="num">${m.g}</i>` : ''}</span>` : ''}${m.a ? `<span class="ev">${EVI.a}${m.a > 1 ? `<i class="num">${m.a}</i>` : ''}</span>` : ''}${m.r ? ratingBadge(m.r, true) : ''}`;
    const sc = m.sc ? `<div class="sc num">${m.sc.map((v, k) => `<span class="${lost(k) ? 'lose' : ''}">${v}</span>`).join('')}</div>` : '<div class="sc"></div>';
    const lg = m.logo ? `<img src="${m.logo}" alt="">` : m.racket ? ICO.racket : m.crestOf ? crest(m.crestOf) : '';
    return `<div class="pf-fx ${res}" ${m.go ? `data-go="${m.go}"` : 'data-go="toast:Экран матча появится позже"'}><div class="cp"><span class="lg">${lg}</span><span class="cn">${esc(m.comp)}</span></div>
      <div class="row">${time}<div class="tms">${team(m.home, 0)}${team(m.away, 1)}</div><div class="did">${did}</div>${sc}${res === 'w' || res === 'd' || res === 'l' ? `<span class="rs ${res}">${{ w: 'В', d: 'Н', l: 'П' }[res]}</span>` : '<span class="rs"></span>'}</div></div>`;
  }


  /* ---------- statistics ---------- */
  const STAT = {
    fb: { season: 'Сезон 25/26', axes: ['Результаты матчей', 'Голы', 'Тотал', 'Обе забьют', 'Фора', 'Ассисты'], v: [56, 22, 50, 38, 44, 30], avg: 44, wdl: [89, 90, 98],
      last: [6.6, 4.6, 9.8, 7.4, 5.6, 5.5, 5.6, 5.4, 4.6, 7.4, 2.5, 6.1], tot: [['Турниров', 42], ['Матчей', 277], ['Голов', 69], ['Ассистов', 31], ['Трофеев', 6]] },
    tn: { season: 'Сезон 2025', axes: ['Победы', 'Сеты', 'Геймы', 'Тай-брейки', 'Эйсы', 'Брейки'], v: [58, 47, 52, 40, 61, 49], avg: 51, wdl: [14, 0, 11],
      last: [6.2, 7.1, 5.0, 8.3, 6.6, 4.9, 7.0], tot: [['Турниров', 6], ['Матчей', 25], ['Побед', 14], ['Поражений', 11], ['Трофеев', 0]] },
  };
  function radar(axes, v, big) {
    const n = axes.length, R = 70, cx = 110, cy = 96, pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    const grid = [0.25, 0.5, 0.75, 1].map(f => `<polygon points="${axes.map((_, i) => pt(i, R * f).join(',')).join(' ')}" class="g"/>`).join('');
    const spokes = axes.map((_, i) => `<line x1="${cx}" y1="${cy}" x2="${pt(i, R)[0]}" y2="${pt(i, R)[1]}" class="g"/>`).join('');
    const poly = v.map((x, i) => pt(i, R * x / 100).join(',')).join(' ');
    const labels = big ? axes.map((a, i) => { const [x, y] = pt(i, R + 16); return `<text x="${x}" y="${y}" text-anchor="${Math.abs(x - cx) < 4 ? 'middle' : x > cx ? 'start' : 'end'}" dominant-baseline="middle">${esc(a)}</text>`; }).join('') : '';
    return `<svg class="pf-radar" viewBox="${big ? '-40 0 300 200' : '20 10 180 172'}" role="img" aria-label="Радар навыков: ${axes.map((a, i) => `${a} ${v[i]}`).join(', ')}">${grid}${spokes}<polygon points="${poly}" class="v"/>${v.map((x, i) => `<circle cx="${pt(i, R * x / 100)[0]}" cy="${pt(i, R * x / 100)[1]}" r="3.5" class="d"/>`).join('')}${labels}</svg>`;
  }
  const wdlBar = w => { const t = w[0] + w[1] + w[2] || 1, L = [['Победы', 'w'], ['Ничьи', 'd'], ['Поражения', 'l']];
    return `<div class="pf-wdl"><div class="bar">${w.map((x, i) => x ? `<i class="${L[i][1]}" style="flex:${x}"></i>` : '').join('')}</div><div class="pf-lg">${w.map((x, i) => `<span class="${L[i][1]}"><b class="num">${Math.round(x / t * 100)}%</b>${L[i][0]}<small class="num">${x} ${pl(x, 'матч', 'матча', 'матчей')}</small></span>`).join('')}</div></div>`; };

  /* ---------- tournaments the player played ---------- */
  const TOURS = [
    { season: '26/27', sport: 'fb', n: 'Green BIG 5 · Лига 2', s: 'Ұлы жүз', logo: `${A}green-big-5-logo.webp`, r: 5.8, g: [11, 1, 1], go: 'tn:big5:g5:table' },
    { season: '26/27', sport: 'fb', n: 'Суперлига · фан-клубы', s: 'Галатасарай', crest: 'Галатасарай', r: 6.1, g: [14, 2, 1], go: 'tn:real:tur:table' },
    { season: '26/27', sport: 'fb', n: 'BofP Champions League', s: 'Ұлы жүз', logo: `${A}bofp-champions-league-logo.webp`, r: 6.4, g: [6, 2, 0], go: 'tn:bofp:bcl:table' },
    { season: '26/27', sport: 'fb', n: 'Alliance Champions League', s: 'Eastern Green', logo: `${A}alliance-champions-league-avatar.webp`, r: 7.0, g: [8, 3, 2], go: 'tn:bofp:acl:table' },
    { season: '26/27', sport: 'fb', n: 'BofP Conference League', s: 'Индивидуальный', logo: `${A}bofp-conference-league-logo.webp`, g: [90, 13, null], go: 'tn:bofp:becl:table' },
    { season: '26/27', sport: 'fb', n: 'UEFA Nations League', s: 'Франция', crest: 'Франция', r: 2.8, g: [2, 0, 0] },
    { season: '26/27', sport: 'tn', n: 'ATP · пары', s: 'Ruslan Ramazanov', racket: true, g: [9, null, null] },
    { season: '25/26', sport: 'fb', n: 'BofP Europa League', s: 'Индивидуальный', logo: `${A}bofp-europa-league-logo.webp`, g: [108, 7, null], go: 'tn:bofp:bel:table' },
    { season: '25/26', sport: 'fb', n: 'Green BIG 5 · Лига 1', s: 'TOMSK', logo: `${A}green-big-5-logo.webp`, r: 6.9, g: [38, 9, 5] },
    { season: '25/26', sport: 'tn', n: 'Микст · Открытый кубок', s: 'Мира Ветрова', racket: true, g: [7, null, null] },
  ];

  /* ---------- trophies ---------- */
  // the owner's trophy art (assets/profile/trophies); `v` — how valuable: the most valuable stands in the middle of the shelf
  const T_TIER = { leg: ['Легенда · ур. 6', 6], gold: ['Золото · ур. 4', 4], sil: ['Серебро · ур. 3', 3] };
  const TROPHIES = [
    { n: 'BofP Champions League 05.25', t: 'leg', img: 'champions-league', d: '31.05.25', team: 'Ұлы жүз', fin: ['Ұлы жүз', 'TOMSK', 3, 2], go: 'tn:bofp:bcl:table' },
    { n: 'BofP World Cup 2022', t: 'leg', img: 'world-cup', d: '18.12.22', team: 'Франция', fin: ['Франция', 'Италия', 2, 1] },
    { n: 'Alliance Champions League 11.23', t: 'gold', img: 'alliance-champions-league', d: '26.11.23', team: 'TOMSK', fin: ['TOMSK', 'Горячие Головы', 6, 2], go: 'tn:bofp:acl:table' },
    { n: 'BofP Europa League 05.24', t: 'gold', img: 'europe-league', d: '22.05.24', team: 'Ұлы жүз', fin: ['Ұлы жүз', 'Огнестрелы', 1, 0], go: 'tn:bofp:bel:table' },
    { n: 'Wimbledon · микст', t: 'gold', img: 'wimbledon-wta', d: '13.07.25', team: 'Мира Ветрова', tennis: true, fin: ['Смусенко / Ветрова', 'Орлов / Ли', 2, 1] },
    { n: 'Roland Garros · пары', t: 'gold', img: 'atp-roland-garros', d: '07.06.25', team: 'Ruslan Ramazanov', tennis: true, fin: ['Смусенко / Рамазанов', 'Ким / Ли', 2, 0] },
    { n: 'BofP Conference League 05.23', t: 'gold', img: 'conference-league', d: '30.05.23', team: 'TOMSK', fin: ['TOMSK', 'Жили-Были', 2, 0], go: 'tn:bofp:becl:table' },
    { n: 'Alliance Europa League 03.24', t: 'sil', img: 'alliance-europe-league', d: '28.03.24', team: 'TOMSK', fin: ['TOMSK', 'Стратегический запас', 3, 1] },
    { n: 'ATP 1000 Rome · пары', t: 'sil', img: 'atp-1000-rome', d: '19.05.25', team: 'Ruslan Ramazanov', tennis: true, fin: ['Смусенко / Рамазанов', 'Орлов / Миронов', 2, 1] },
    { n: 'Alliance Conference League 09.22', t: 'sil', img: 'alliance-conference-league', d: '29.09.22', team: 'TOMSK', fin: ['TOMSK', 'Огнестрелы', 2, 1] },
    { n: 'ATP US Open · пары', t: 'sil', img: 'atp-us-open-trophy', d: '06.09.24', team: 'Ruslan Ramazanov', tennis: true, fin: ['Смусенко / Рамазанов', 'Ким / Юсупов', 2, 1] },
    { n: 'ATP Paris · пары', t: 'sil', img: 'atp-paris', d: '03.11.24', team: 'Ruslan Ramazanov', tennis: true, fin: ['Смусенко / Рамазанов', 'Ли / Белов', 2, 0] },
  ].map(x => ({ ...x, tier: T_TIER[x.t][0], v: T_TIER[x.t][1], legend: x.t === 'leg', silver: x.t === 'sil' }));
  const TIMG = t => PA(`trophies/${t.img}.webp`);
  // the shelf: the most valuable in the middle, then alternating right and left, smaller towards the edges
  const shelfOrder = () => { const by = TROPHIES.map((t, i) => ({ t, i })).sort((a, b) => b.t.v - a.t.v || b.t.d.split('.').reverse().join('').localeCompare(a.t.d.split('.').reverse().join(''))), out = [];
    by.forEach((x, k) => { if (k % 2) out.push(x); else out.unshift(x); }); return out.map(x => ({ ...x, top: x === by[0] })); };

  /* ---------- state ---------- */
  const TABS = [['ov', 'Обзор'], ['mt', 'Матчи'], ['car', 'Карьера'], ['st', 'Статистика'], ['tr', 'Турниры'], ['cup', 'Трофеи']];
  const S = { P: null, tab: 'ov', role: 'fan', sport: 'fb', tseason: 'all', tsport: 'all', stack: [], hall: 0 };

  // the career tiles sit right in the header: only the roles the player has; tennis shows the racket rating
  const tile = r => `<button class="pf-ct ${r.k}" data-role="${r.k}"><small>${r.n}</small>${roleLogo(r)}<b>${esc(r.racket ? 'ATP' : r.v)}</b>${r.pwr ? plate(r.pwr) : r.racket ? `<span class="pf-rk num">${ICO.racket}${r.v.replace('№ ', '')}</span>` : ''}</button>`;
  // header audit (owner 2026-12-16): PWR under the avatar; name, flag, followers and the date beside it; tokens and inventory next to
  // the balance in the top bar; then the career tiles and a lower shelf with smaller trophies, more of them in view
  function header(P) {
    return `<header class="pf-hero" style="--pf-bg:${(BGS.find(b => b[0] === P.bg) || BGS[0])[2]}">
      <div class="pf-id">
        <div class="pf-avw"><button class="pf-fr fr-${P.frame}" ${P.me ? 'data-edit' : ''} aria-label="${P.me ? 'Рамка, аватар и фон' : esc(P.name)}">${avImg(P.av)}${P.me ? `<span class="pf-ed">${ICO.edit}</span>` : ''}</button>
          <button class="pf-pwrb" data-radar aria-label="PWR ${P.pwr}: открыть радар">${plate(P.pwr, true)}</button></div>
        <div class="pf-who"><h1><span class="nm">${esc(P.name)}</span>${FLAG_KZ}</h1>
          <div class="pf-meta"><button class="pf-subs" data-soc="sub" aria-label="Подписчики: ${P.subs}">${ICO.subs}<b class="num">${N(P.subs)}</b></button><span class="pf-since num" aria-label="В игре с ${P.since}">${ICO.cal}${P.since}</span></div>
</div></div>
      ${P.me ? '' : `<div class="pf-acts"><button class="pf-cta acc" data-follow>${P.friend ? ICO.check : ICO.add}${P.friend ? 'В друзьях' : 'В друзья'}</button><button class="pf-cta" data-follow2>Подписаться</button><button class="pf-cta" data-radar>${ICO.cmp}Сравнить PWR</button></div>`}
      <div class="pf-ctr">${ROLES(P).filter(r => r.v).map(tile).join('')}</div>
      <div class="pf-shw"><button class="pf-shn num" data-tab2="cup">${TROPHIES.length} ${pl(TROPHIES.length, 'трофей', 'трофея', 'трофеев')}${ICO.right}</button>
        <div class="pf-shelf" id="pfShelf">${shelfOrder().map(({ t, i, top }) => `<button class="pf-tro ${t.t}" ${top ? 'data-top' : ''} data-hall="${i}" aria-label="${esc(t.n)}"><img src="${TIMG(t)}" alt="" draggable="false"></button>`).join('')}</div></div></header>`;
  }
  // your tokens and inventory live next to the coin balance in the profile's top bar
  const wallet = P => P && P.me ? `<span class="pf-tok"><button class="glass num" data-go="toast:Жетоны даются за результативные действия в игре" aria-label="Жетоны: ${P.tokens[0]} и ${P.tokens[1]}">${ICO.bolt}<b>${N(P.tokens[0])}</b><i></i>${ICO.ring}<b>${P.tokens[1]}</b></button><button class="glass num ib2" data-go="toast:Инвентарь — игровые усилители" aria-label="Инвентарь: ${P.inv}">${ICO.bag}<b>${P.inv}</b></button></span>` : '';



  function ovPane(P) {
    const live = MATCHES.filter(m => m.s === 'live'), next = MATCHES.filter(m => m.s === 'next').slice(0, 2), done = MATCHES.filter(m => m.s === 'done').slice(0, 4);
    const st = STAT.fb;
    return `<div class="pf-h2"><h2>Календарь</h2><button class="pf-more" data-tab2="mt">Все матчи ›</button></div>
      <div class="pf-list">${[...live, ...next].map(match).join('')}</div>
      <h3 class="pf-h">Последние</h3><div class="pf-list">${done.map(match).join('')}</div>
      <div class="pf-h2"><h2>Сезон</h2><button class="pf-more" data-tab2="st">Статистика ›</button></div>
      <div class="pf-sum"><div class="pf-rdw">${radar(st.axes, st.v)}<span class="pf-avg"><i>AVG</i>${st.avg}</span></div><div class="nums">${st.tot.slice(1, 4).map(([l, v]) => `<span><b class="num">${v}</b><small>${l}</small></span>`).join('')}</div></div>
      ${wdlBar(st.wdl)}
      <div class="pf-h2"><h2>Турниры</h2><button class="pf-more" data-tab2="tr">Все ›</button></div>
      <div class="pf-list">${TOURS.slice(0, 3).map(tourRow).join('')}</div>`;
  }
  function mtPane() {
    const g = [['live', 'Сейчас'], ['next', 'Предстоящие'], ['done', 'Завершённые']];
    return g.map(([k, l]) => { const ms = MATCHES.filter(m => m.s === k); return ms.length ? `<h3 class="pf-h">${l} <i class="cnt num">${ms.length}</i></h3><div class="pf-list">${ms.map(match).join('')}</div>` : ''; }).join('');
  }
  function carPane(P) {
    const roles = ROLES(P), r = roles.find(x => x.k === S.role) || roles[0];
    const actions = !P.me ? (r.transfer ? `<button class="pf-cta acc wide" data-go="toast:Профиль фан-клуба и трансфер появятся позже">${ICO.swap}Совершить трансфер</button>` : '')
      : r.lock ? '<p class="pf-cap">Вы не можете управлять сборной альянса.</p>'
      : `<div class="pf-row2"><button class="pf-cta acc" ${r.transfer ? 'data-transfer' : `data-go="toast:Смена: ${esc(r.n)}"`}>${ICO.swap}${r.transfer ? 'Трансфер' : 'Сменить'}</button><button class="pf-cta" data-go="toast:Покинуть: ${esc(r.n)} — потребуется подтверждение">${ICO.leave}Покинуть</button></div>`;
    return `<div class="pf-chips">${roles.map(x => `<button class="pf-chip" data-role="${x.k}" aria-pressed="${x.k === r.k}">${x.n}</button>`).join('')}</div>
      <button class="pf-cur-c" ${r.go ? `data-go="${r.go}"` : ''}>${roleLogo(r)}<span><small>${r.n}</small><b>${esc(r.v)}</b><i>${esc(r.sub)}</i></span>${r.pwr ? plate(r.pwr) : ''}</button>
      ${actions}
      <h3 class="pf-h">История трансферов</h3>
      <div class="pf-hist">${r.hist.map(([d, t]) => `<div class="pf-hi"><span class="pf-hd num">${d}</span><span class="pf-ht">${esc(t)}</span></div>`).join('')}</div>`;
  }
  function stPane() {
    const st = STAT[S.sport], mx = 10;
    return `<div class="pf-seg" role="tablist">${[['fb', 'Футбол', ICO.ball], ['tn', 'Теннис', ICO.racket]].map(([k, l, ic]) => `<button role="tab" data-sport="${k}" aria-selected="${S.sport === k}">${ic}${l}</button>`).join('')}</div>
      <p class="pf-cap">${st.season} · все турниры</p>
      <div class="pf-card"><div class="pf-h2 in"><h3>Радар навыков</h3><span class="pf-avg"><i>AVG</i>${st.avg}</span></div>${radar(st.axes, st.v, true)}</div>
      <div class="pf-card"><div class="pf-h2 in"><h3>Средний рейтинг</h3>${ratingBadge(st.last.reduce((a, b) => a + b, 0) / st.last.length)}</div><p class="pf-cap">Последние ${st.last.length} матчей</p>
        <div class="pf-bars">${st.last.map(v => `<span><i style="height:${v / mx * 100}%;background:${ratingColor(v)}"></i><b class="num">${v.toFixed(1).replace('.', ',')}</b></span>`).join('')}</div></div>
      <div class="pf-card"><h3>Результаты</h3>${wdlBar(st.wdl)}</div>
      <div class="pf-card"><h3>Общая статистика</h3><div class="pf-tot">${st.tot.map(([l, v]) => `<span><b class="num">${v}</b><small>${l}</small></span>`).join('')}</div></div>
      ${S.sport === 'fb' ? `<div class="pf-card"><h3>Больше всего голов за месяц в BIG 5 <small>Лига 1</small></h3>
        <div class="pf-rec"><span class="pl"><b class="num">2 338</b><small>место</small></span><span>Ваш лучший месяц: <b class="num">5</b> голов · <span class="num">10.23</span></span></div>
        <p class="pf-cap">Топ-3 за всё время</p>${[['Susi N.V. Harmaa', 14, '08.24'], ['MisterX', 12, '09.25'], ['Lesya Gorelova', 12, '05.26']].map(([n, g, d], i) => `<div class="pf-top"><span class="num">${i + 1}</span><b>${esc(n)}</b><span class="num">${g} голов · ${d}</span></div>`).join('')}</div>` : ''}`;
  }
  const tourRow = t => `<button class="pf-tr" ${t.go ? `data-go="${t.go}"` : 'data-go="toast:Архивный турнир откроется позже"'}><span class="pf-lg">${t.logo ? `<img src="${t.logo}" alt="">` : t.racket ? ICO.racket : crest(t.crest)}</span>
      <span class="tx"><b>${esc(t.n)}</b><small>${esc(t.s)}</small></span><span class="r">${t.r ? ratingBadge(t.r, true) : ''}</span>${t.g.map(v => `<span class="num c">${v == null ? '–' : v}</span>`).join('')}</button>`;
  function trPane() {
    const list = TOURS.filter(t => (S.tsport === 'all' || t.sport === S.tsport) && (S.tseason === 'all' || t.season === S.tseason));
    const seasons = [...new Set(list.map(t => t.season))];
    return `<div class="pf-chips">${[['all', 'Все'], ['fb', 'Футбол'], ['tn', 'Теннис']].map(([k, l]) => `<button class="pf-chip" data-tsport="${k}" aria-pressed="${S.tsport === k}">${l}</button>`).join('')}<span class="sep"></span>${[['all', 'Все сезоны'], ['26/27', '26/27'], ['25/26', '25/26']].map(([k, l]) => `<button class="pf-chip" data-tseason="${k}" aria-pressed="${S.tseason === k}">${l}</button>`).join('')}</div>
      ${seasons.map(s => `<div class="pf-trh"><b>Сезон ${s}</b><span>R</span><span>И</span><span>Г</span><span>А</span></div><div class="pf-list">${list.filter(t => t.season === s).map(tourRow).join('')}</div>`).join('') || '<p class="pf-cap">Турниров нет</p>'}`;
  }
  function cupPane() {
    const cell = t => `<button class="pf-cup ${t.legend ? 'leg' : t.silver ? 'sil' : ''}" data-hall="${TROPHIES.indexOf(t)}"><small>${esc(t.tier)}</small><img src="${TIMG(t)}" alt=""><b>${esc(t.n)}</b><span class="num">${t.d}</span><span class="tm">${t.tennis ? '' : crest(t.team)}${esc(t.team)}</span></button>`;
    return [['Футбольные трофеи', TROPHIES.filter(t => !t.tennis)], ['Теннисные трофеи', TROPHIES.filter(t => t.tennis)]].map(([h, l]) => l.length ? `<p class="pf-cap">${h} · ${l.length}</p><div class="pf-cups">${l.map(cell).join('')}</div>` : '').join('');
  }

  /* ---------- sub-screens: transfer → league → clubs ---------- */
  const LEAGUES = [['epl', 'Английская Премьер-лига', 19], ['laliga', 'Ла Лига', 20], ['seriea', 'Серия А', 20], ['bundesliga', 'Бундеслига', 18], ['ligue1', 'Лига 1', 18], ['ned', 'Эредивизи', 18], ['por', 'Лига Португалии', 18], ['tur', 'Суперлига', 18]];
  function transferHTML() {
    return `<div class="pf-bar sub"><button class="pf-ib" data-back aria-label="Назад">${ICO.back}</button><span class="pf-ttl"><b>Трансфер</b><small>Фан-клуб</small></span>${wallet(S.P)}${meBar()}</div>
      <div class="pf-sc"><p class="pf-cap">Сейчас играете как фанат</p><div class="pf-cur-c">${crest(ME.fanClub)}<span><small>Суперлига</small><b>${esc(ME.fanClub)}</b></span>${plate(59)}</div>
      <h3 class="pf-h">Выберите лигу</h3><div class="pf-list">${LEAGUES.map(([k, n, c]) => `<button class="pf-lr" data-league="${k}"><b>${esc(n)}</b><span class="num">${c}</span>${ICO.right}</button>`).join('')}</div></div>`;
  }
  function leagueHTML(code) {
    const L = LEAGUES.find(l => l[0] === code), comp = (REAL.competitions || {})[code] || {}, teams = [...new Set((Object.values(REAL.days || {}).flat()).filter(m => m.comp === code).flatMap(m => [m.home, m.away]))].slice(0, 20);
    const rows = teams.map(t => { const h = hash(t + 'fan'); return { t, price: 300000 + h % 11000000, n: 20 + h % 16, pwr: 30 + h % 60 }; }).sort((a, b) => b.price - a.price);
    return `<div class="pf-bar sub"><button class="pf-ib" data-back aria-label="Назад">${ICO.back}</button><span class="pf-ttl"><b>${esc(L ? L[1] : comp.name || '')}</b><small>Фан-клубы</small></span>${wallet(S.P)}${meBar()}</div>
      <div class="pf-sc"><div class="pf-clh"><span>Фан-клуб</span><span>PWR</span><span>Цена</span><span>Игроки</span></div><div class="pf-list">${rows.map(r => `<button class="pf-cl" data-go="toast:Профиль фан-клуба «${esc(r.t)}» — следующий этап">${crest(r.t)}<b>${esc(r.t)}</b>${plate(r.pwr)}<span class="num pr">${N(r.price)}${COIN}</span><span class="num">${r.n}</span></button>`).join('') || '<p class="pf-cap">Клубы появятся вместе с календарём лиги</p>'}</div></div>`;
  }

  /* ---------- sheets: PWR radar, the hall of fame, the editor ---------- */
  function sheet(html) { q('#pfSheet').innerHTML = `<span class="grab"></span>${html}`; q('#pfSheet').classList.add('show'); q('#pfScrim').classList.add('show'); }
  function closeSheet() { q('#pfSheet').classList.remove('show'); q('#pfScrim').classList.remove('show'); }
  function radarSheet() {
    const P = S.P, v = [48, 9, 77];
    sheet(`<h3 class="pf-st">PWR радар</h3>${radar(['Турниры · 48', 'Акции · 9', 'Навыки AVG · 77'], v, true)}<div class="pf-pwrbig">${plate(P.pwr)}<small>Сила игрока: турниры, акции и навыки</small></div>
      <p class="pf-cap">Сравнение игроков</p><div class="pf-row2"><span class="pf-cmp">${avImg(P.av)}${esc(P.me ? 'Вы' : P.name)}</span><button class="pf-cta" data-go="toast:Выбор игрока для сравнения появится позже">${ICO.add}Добавить игрока</button></div>`);
  }
  function hallSheet(i) {
    S.hall = i;
    sheet(`<h3 class="pf-st">Зал славы</h3><div class="pf-hall" id="pfHall">${TROPHIES.map((t, k) => `<div class="pf-hs ${t.legend ? 'leg' : t.silver ? 'sil' : ''}"><small>${esc(t.tier)}</small><img src="${TIMG(t)}" alt="${esc(t.n)}"><b>${esc(t.n)}</b><span class="tm">${t.tennis ? '' : crest(t.team)}${esc(t.team)} · <span class="num">${t.d}</span></span>
      <p class="pf-cap">Финальный матч</p><button class="pf-mc" data-go="${t.go || 'toast:Архивный турнир откроется позже'}"><div class="pf-mh"><span class="rl">Финал</span><span class="cp num">${t.d}</span></div><div class="m done pf-m"><span class="m-time dated num"><b>${t.d.slice(0, 5)}</b></span><div class="m-teams">${[0, 1].map(j => `<div class="m-team ${t.fin[2 + j] < t.fin[3 - j] ? 'lose' : ''}">${tcr(t.fin[j], t.tennis)}<span class="nm">${esc(t.fin[j])}</span></div>`).join('')}</div><div class="m-sc num done"><span class="${t.fin[2] < t.fin[3] ? 'lose' : ''}">${t.fin[2]}</span><span class="${t.fin[3] < t.fin[2] ? 'lose' : ''}">${t.fin[3]}</span></div></div></button></div>`).join('')}</div>
      <div class="pf-dots">${TROPHIES.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>`);
    const h = q('#pfHall'); h.scrollLeft = i * h.clientWidth;
    h.addEventListener('scroll', () => { const k = Math.round(h.scrollLeft / h.clientWidth); q('#pfSheet').querySelectorAll('.pf-dots i').forEach((d, j) => d.classList.toggle('on', j === k)); }, { passive: true });
  }
  function editSheet() {
    sheet(`<h3 class="pf-st">Внешний вид профиля</h3>
      <p class="pf-cap">Рамка</p><div class="pf-pick">${FRAMES.map(([k, l]) => `<button class="pf-fr sm fr-${k}" data-frame="${k}" aria-pressed="${LOOK.frame === k}" aria-label="${l}">${avImg(LOOK.av)}</button>`).join('')}</div>
      <p class="pf-cap">Аватар</p><div class="pf-pick pf-pav">${AVATARS.map(a => `<button data-av="${a}" aria-pressed="${LOOK.av === a}">${avImg(a)}</button>`).join('')}</div>
      <p class="pf-cap">Фон</p><div class="pf-pick pf-pbg">${BGS.map(([k, l, css]) => `<button data-bg="${k}" aria-pressed="${LOOK.bg === k}" style="background:${css}"><span>${l}</span></button>`).join('')}</div>`);
  }
  // your avatar is the same everywhere: the header of every screen follows the profile
  function setAvatar(src) {
    LOOK.av = src; saveLook();
    try { AVATAR = `<img src="${src}" alt="">`; ME_IMG = src; } catch (e) { /* older app.js */ }
    document.querySelectorAll('.avatar img, #profileBtn img').forEach(i => { i.src = src; });
  }

  /* ---------- shell ---------- */
  function draw(keep) {
    const el = q('#prof'), P = S.P; if (!el || !P) return;
    const top = S.stack[S.stack.length - 1];
    if (top) { el.innerHTML = top.k === 'transfer' ? transferHTML() : leagueHTML(top.code); return; }
    const sc = q('#pfScroll'), y = sc ? sc.scrollTop : 0;
    const body = { ov: ovPane, mt: mtPane, car: carPane, st: stPane, tr: trPane, cup: cupPane }[S.tab](P);
    el.innerHTML = `<div class="pf-bar"><button class="pf-ib" data-pfclose aria-label="Назад">${ICO.back}</button><span class="pf-mini">${avImg(P.av)}<b>${esc(P.name)}</b>${plate(P.pwr)}</span>${wallet(P)}${meBar()}</div>
      <div class="pf-scroll" id="pfScroll">${header(P)}<nav class="pf-tabs" role="tablist">${TABS.map(([k, l]) => `<button role="tab" data-tab2="${k}" aria-selected="${S.tab === k}">${l}</button>`).join('')}</nav><div class="pf-pane">${body}</div></div>`;
    const n = q('#pfScroll');
    if (keep) n.scrollTop = y;
    onScroll(); shelfInit(keep);
    const t = q('.pf-tabs [aria-selected="true"]'), nav = q('.pf-tabs'); if (t) nav.scrollLeft = t.offsetLeft - (nav.clientWidth - t.offsetWidth) / 2;   // sideways only
  }
  // coverflow: the trophy nearest the middle is the biggest; a swipe moves the shelf, a tap opens the hall of fame
  let shelfX = null;
  function shelfLayout() {
    const sh = q('#pfShelf'); if (!sh) return;
    const W = sh.clientWidth, c = sh.scrollLeft + W / 2, f = sh.firstElementChild, step = f ? f.offsetWidth + parseFloat(getComputedStyle(sh).columnGap || 0) : 120;
    sh.querySelectorAll('.pf-tro').forEach(b => { const k = Math.abs(b.offsetLeft + b.offsetWidth / 2 - c) / step;   // how many places from the middle
      b.style.setProperty('--s', Math.max(0.5, 1 - 0.13 * k).toFixed(3)); b.style.setProperty('--o', Math.max(0.45, 1 - 0.14 * k).toFixed(3)); });
  }
  function shelfInit(keep) {
    const sh = q('#pfShelf'); if (!sh) return;
    const mid = sh.querySelector('[data-top]') || sh.children[Math.floor(sh.children.length / 2)];
    sh.scrollLeft = keep && shelfX != null ? shelfX : mid.offsetLeft + mid.offsetWidth / 2 - sh.clientWidth / 2;
    shelfLayout();
    sh.addEventListener('scroll', () => { shelfX = sh.scrollLeft; requestAnimationFrame(shelfLayout); }, { passive: true });
    // a mouse can drag the shelf too; a drag is not a tap
    sh.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; DRAG.sh = sh; DRAG.x0 = e.clientX; DRAG.s0 = sh.scrollLeft; DRAG.moved = false; sh.classList.add('drag'); });
    sh.addEventListener('click', e => { if (DRAG.moved) { e.stopPropagation(); e.preventDefault(); DRAG.moved = false; } }, true);
  }
  const DRAG = { sh: null, x0: null, s0: 0, moved: false };
  window.addEventListener('pointermove', e => { const D = DRAG; if (D.x0 == null) return; const dx = e.clientX - D.x0; if (Math.abs(dx) > 4) D.moved = true; D.sh.scrollLeft = D.s0 - dx; });
  window.addEventListener('pointerup', () => { const D = DRAG, sh = D.sh; if (D.x0 == null || !sh) return; D.x0 = null; sh.classList.remove('drag');
    const W = sh.clientWidth, c = sh.scrollLeft + W / 2; let best = null, bd = 1e9; sh.querySelectorAll('.pf-tro').forEach(b => { const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - c); if (d < bd) { bd = d; best = b; } });
    if (best) sh.scrollTo({ left: best.offsetLeft + best.offsetWidth / 2 - W / 2, behavior: 'smooth' }); });
  function onScroll() { const sc = q('#pfScroll'), h = q('.pf-hero'); if (sc && h) q('#prof').classList.toggle('stuck', sc.scrollTop >= h.offsetHeight - 60); }
  function setTab(k) {
    S.tab = k; draw(true);
    const sc = q('#pfScroll'), h = q('.pf-hero'); if (sc && h && sc.scrollTop > h.offsetHeight - 52) { sc.scrollTop = h.offsetHeight - 52; onScroll(); }
  }
  function open(opts = {}) {
    S.P = person(opts.name); S.tab = opts.tab || 'ov'; shelfX = null; S.stack = []; S.role = 'fan';
    q('#prof').hidden = false; draw(); const sc = q('#pfScroll'); if (sc) sc.scrollTop = 0;
  }
  function close() { closeSheet(); const el = q('#prof'); if (el) { el.hidden = true; el.innerHTML = ''; } S.P = null; }
  function go(to) {
    const [k, a, b, c] = to.split(':');
    if (k === 'toast') return toast(to.slice(6));
    if (k === 'tn' && window.TN) { closeSheet(); return TN.open(a === 'big5' ? { kind: 'big5', code: b, tab: c } : { kind: a, code: b, tab: c }); }
  }

  const wait = setInterval(() => {
    if (typeof esc !== 'function' || typeof meBar !== 'function' || typeof ratingBadge !== 'function' || !q('#tabbar .tab')) return;
    clearInterval(wait);
    const el = document.createElement('section'); el.className = 'pf'; el.id = 'prof'; el.hidden = true; el.setAttribute('aria-label', 'Профиль игрока');
    const scrim = document.createElement('div'); scrim.className = 'pf-scrim'; scrim.id = 'pfScrim';
    const sh = document.createElement('div'); sh.className = 'pf-sheet'; sh.id = 'pfSheet'; sh.setAttribute('role', 'dialog');
    document.body.append(el, scrim, sh);
    if (LOOK.av !== `${A}teams/t01.webp`) setAvatar(LOOK.av);
    // every avatar of yours opens your profile; a player's name or avatar opens theirs
    document.addEventListener('click', e => {
      if (e.target.closest('#prof, #pfSheet')) return;
      const me = e.target.closest('#profileBtn, [data-meprof], [data-tprof]');
      if (me) { e.stopImmediatePropagation(); e.preventDefault(); return open(); }
      const other = e.target.closest('[data-prof]');
      if (other) { e.stopImmediatePropagation(); e.preventDefault(); return open({ name: other.dataset.prof }); }
    }, true);
    q('#tabbar').addEventListener('click', e => { if (e.target.closest('[data-tab]')) close(); });
    scrim.addEventListener('click', closeSheet);
    el.addEventListener('scroll', e => { if (e.target.id === 'pfScroll') onScroll(); }, true);
    el.addEventListener('click', e => {
      const t = e.target, c = s => t.closest(s); let x;
      if (c('[data-pfclose]')) return close();
      if (c('[data-back]')) { S.stack.pop(); return draw(); }
      if (c('[data-edit]')) return editSheet();
      if (c('[data-radar]')) return radarSheet();
      if ((x = c('[data-tab2]'))) return setTab(x.dataset.tab2);
      if ((x = c('[data-role]'))) { S.role = x.dataset.role; return setTab('car'); }
      if ((x = c('[data-sport]'))) { S.sport = x.dataset.sport; return draw(true); }
      if ((x = c('[data-tsport]'))) { S.tsport = x.dataset.tsport; return draw(true); }
      if ((x = c('[data-tseason]'))) { S.tseason = x.dataset.tseason; return draw(true); }
      if ((x = c('[data-hall]'))) return hallSheet(+x.dataset.hall);
      if (c('[data-transfer]')) { S.stack.push({ k: 'transfer' }); draw(); return; }
      if ((x = c('[data-league]'))) { S.stack.push({ k: 'league', code: x.dataset.league }); draw(); return; }
      if ((x = c('[data-soc]'))) return toast(x.dataset.soc === 'fr' ? 'Список друзей появится позже' : 'Список подписчиков появится позже');
      if (c('[data-follow]')) { S.P.friend = !S.P.friend; toast(S.P.friend ? 'Заявка в друзья отправлена' : 'Удалено из друзей'); return draw(true); }
      if (c('[data-follow2]')) return toast('Вы подписались');
      if ((x = c('[data-go]'))) return go(x.dataset.go);
    });
    sh.addEventListener('click', e => {
      const t = e.target, c = s => t.closest(s); let x;
      if ((x = c('[data-frame]'))) { LOOK.frame = x.dataset.frame; saveLook(); S.P = person(); draw(true); return editSheet(); }
      if ((x = c('[data-av]'))) { setAvatar(x.dataset.av); S.P = person(); draw(true); return editSheet(); }
      if ((x = c('[data-bg]'))) { LOOK.bg = x.dataset.bg; saveLook(); S.P = person(); draw(true); return editSheet(); }
      if ((x = c('[data-go]'))) return go(x.dataset.go);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && q('#pfSheet.show')) closeSheet(); });
    window.PROF = { open, close, S, setAvatar };
  }, 50);
})();
