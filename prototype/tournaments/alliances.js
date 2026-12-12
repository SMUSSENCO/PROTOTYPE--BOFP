/* Alliance rating («Рейтинг команд альянса»): opened from «Все турниры» → «Рейтинг альянсов».
   8 conferences on a compass (С, СВ, В, ЮВ, Ю, ЮЗ, З, СЗ) + «Все», 4 alliances each (Blue, Green, Yellow, Red).
   Tabs: Альянсы (as in the app), Рейтинг (teams with the chosen month and the two before it), Команды (no «Т» column).
   A tap on a team opens «Детализация очков». Demo data for now (owner's decision 2026-12-11).
   Uses globals from app.js: esc, toast. */
(() => {
  const q = s => document.querySelector(s);
  const fmt = (n, d = 1) => n == null ? '—' : Number(n).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmt3 = n => Number(n).toFixed(3);

  /* ---------- the world: conferences, alliances, months ---------- */
  // the compass, clockwise from the north; swipes go round it in this order
  const CONF = [
    { k: 'n', ru: 'Северная', short: 'С', en: 'Northern', c1: '#4FB3FF', c2: '#1C3D73' },
    { k: 'ne', ru: 'Северо-восточная', short: 'СВ', en: 'North-Eastern', c1: '#7FE0D2', c2: '#174B4A' },
    { k: 'e', ru: 'Восточная', short: 'В', en: 'Eastern', c1: '#E6C26B', c2: '#26305E' },
    { k: 'se', ru: 'Юго-восточная', short: 'ЮВ', en: 'South-Eastern', c1: '#F59E5B', c2: '#5A2A14' },
    { k: 's', ru: 'Южная', short: 'Ю', en: 'Southern', c1: '#FF7A6B', c2: '#5E1717' },
    { k: 'sw', ru: 'Юго-западная', short: 'ЮЗ', en: 'South-Western', c1: '#D58CFF', c2: '#3D1A5E' },
    { k: 'w', ru: 'Западная', short: 'З', en: 'Western', c1: '#F2C14E', c2: '#7A1D1D' },
    { k: 'nw', ru: 'Северо-западная', short: 'СЗ', en: 'North-Western', c1: '#9FD36B', c2: '#21451A' },
  ];
  const GRID = ['nw', 'n', 'ne', 'w', 'all', 'e', 'sw', 's', 'se'];   // the 3×3 rose
  const COLORS = [['Blue', '#5AA9FF'], ['Green', '#5BD07A'], ['Yellow', '#F5C451'], ['Red', '#F2545B']];
  const MONTHS = ["Dec'26", "Nov'26", "Oct'26", "Sep'26", "Aug'26", "May'26", "Apr'26", "Mar'26", "Feb'26", "Jan'26", "Dec'25", "Nov'25", "Oct'25"];
  const NEXT = "Jan'27";
  const TOURS = [['ACL', 'Alliance Champions League'], ['AEL', 'Alliance Europa League'], ['ACoL', 'Alliance Conference League'], ['CoR', 'Cup of Random']];

  // deterministic demo data (same numbers on every open)
  let seed = 20261211;
  const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const NAMES = ['RW Team', 'Galaxy Team', 'СССР', 'FC Legenda', 'Кровью и потом', 'Cher Ami', 'Greatest Gift', 'Космос', 'FC Desna', 'Kirishi Star', 'Сомали',
    'BEST LIFE', 'Сойма', 'КАКБЫНЕТАК', '47 Legion', '808', 'Anarbest', 'Без названия', 'Бабы всё могут', 'Северный ветер', 'Dynamo Fans', 'Red Wolves', 'Белые ночи',
    'Old School', 'Tiki-Taka', 'Пенальти', 'Golden Boot', 'Ultras 99', 'Офсайд', 'Night Owls', 'Казачья сотня', 'Барселонцы', 'Underdogs', 'Арсенал Тулы', 'Iron Lions',
    'Мастера прогноза', 'Lucky 13', 'Sputnik', 'Бархат', 'FC Vintage', 'Сборная двора', 'Penalty Kings', 'Volga Boys', 'Атланты', 'Blue Moon', 'Ракета', 'Hat-trick',
    'Мираж', 'Coyotes', 'Лунатики', 'Phoenix', 'Тайфун', 'Wild Card', 'Нефтяник', 'Vamos', 'Шахматисты', 'El Clasico', 'Полёт', 'Torpedo Fans', 'Каравелла'];
  let nameN = 0;
  const PRE = ['FC', 'Real', 'Dynamo', 'Sporting', 'Atletico', 'United', 'Red', 'Blue', 'Golden', 'Iron', 'Royal', 'Wild', 'Northern', 'Silver', 'Black', 'Crazy'];
  const SUF = ['Wolves', 'Stars', 'Lions', 'Eagles', 'Bears', 'Falcons', 'Sharks', 'Titans', 'Rockets', 'Pirates', 'Foxes', 'Knights', 'Ravens', 'Bulls', 'Hawks', 'Tigers', 'Vikings'];
  const used = new Set();
  // the app's own team names first, then distinct «prefix + animal» names
  const teamName = () => { let n = NAMES[nameN++]; while (!n || used.has(n)) n = `${pick(PRE)} ${pick(SUF)}`; used.add(n); return n; };
  const STAGES = { ACL: ['Группа', 'Группа', 'Группа', '1/8 финала', '1/4 финала', '1/2 финала', 'Финал'], AEL: ['Группа', 'Группа', 'Группа', '1/4 финала', '1/2 финала', 'Финал'],
    ACoL: ['Группа', 'Группа', 'Группа', '1/2 финала', 'Финал'], CoR: ['1 раунд', '2 раунд', '1/4 финала', '1/2 финала', 'Финал'] };

  const ALL = []; // alliances
  for (const cf of CONF) for (const [col, hex] of COLORS) {
    const al = { id: `${cf.k}-${col.toLowerCase()}`, conf: cf.k, name: `${cf.en} ${col}`, color: hex, col, teams: [], month: {}, auction: Math.floor(rnd() * 3) * (rnd() < 0.4 ? 1 : 0),
      reps: TOURS.map(([t]) => (t === 'ACoL' && rnd() < 0.15) ? null : 1 + Math.floor(rnd() * 2)), national: {} };
    const n = 7 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const t = { id: `${al.id}-${i}`, name: teamName(), img: `assets/teams/t${String(1 + Math.floor(rnd() * 53)).padStart(2, '0')}.webp`, al, tour: pick(['ACL', 'ACL', 'AEL', 'ACoL', 'CoR']), months: {} };
      for (const m of MONTHS) t.months[m] = rnd() < 0.3 ? null : genMonth(t, m);
      al.teams.push(t);
    }
    for (const m of MONTHS) {
      const played = al.teams.filter(t => t.months[m]);
      const sum = played.reduce((a, t) => a + t.months[m].pts, 0);
      al.national[m] = Math.round(rnd() * 4) / 2;
      al.month[m] = { rating: (played.length ? sum / al.teams.length : 0) + al.national[m], played: played.length, sum };
    }
    ALL.push(al);
  }
  // one month of a team: a few matches in its tournament, points per match, a bonus
  function genMonth(t, m) {
    const mi = MONTHS.indexOf(m), n = 2 + Math.floor(rnd() * 4), stages = STAGES[t.tour], matches = [];
    const year = m.endsWith("'25") ? 2025 : 2026, monthIx = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 }[m.slice(0, 3)];
    let day = 2 + Math.floor(rnd() * 5);
    for (let i = 0; i < n && i < stages.length; i++) {
      const stage = stages[i], ko = !/Группа|раунд/.test(stage), gf = Math.floor(rnd() * 4), ga = Math.floor(rnd() * 3);
      const extra = ko && gf === ga;            // a knock-out draw goes to extra time / penalties
      const win = extra ? rnd() < 0.5 : gf > ga, draw = !ko && gf === ga;
      const pts = draw ? 1 : win ? (ko ? 3 + i : 3) : (ko ? 1 : 0);
      matches.push({ date: new Date(Date.UTC(year, monthIx, day)), time: pick(['13:30', '16:00', '19:45', '22:00']), stage: stage === 'Группа' ? `Группа-${'ABCDEFGH'[Math.floor(rnd() * 8)]}${1 + Math.floor(rnd() * 4)}` : stage,
        opp: { name: pick(NAMES), img: `assets/teams/t${String(1 + Math.floor(rnd() * 53)).padStart(2, '0')}.webp` }, home: rnd() < 0.5, gf: extra ? (win ? 1 : 0) : gf, ga: extra ? (win ? 0 : 1) : ga, extra, win, draw, pts });
      day += 2 + Math.floor(rnd() * 5);
      if (!win && ko) break;                    // out of the cup
    }
    const mp = matches.reduce((a, x) => a + x.pts, 0), bonus = Math.round(rnd() * 8) / 2;
    return { matches, mp, bonus, pts: mp + bonus, w: matches.filter(x => x.win).length, d: matches.filter(x => x.draw).length, l: matches.filter(x => !x.win && !x.draw).length, tour: t.tour, mi };
  }

  /* ---------- state ---------- */
  const S = { conf: 'w', tab: 'alliances', month: MONTHS[0], al: 'all', team: null, tm: null, menu: false, rose: false, expand: {} };
  const months3 = () => MONTHS.slice(MONTHS.indexOf(S.month), MONTHS.indexOf(S.month) + 3);
  const confOf = k => CONF.find(c => c.k === k);
  const inConf = () => S.conf === 'all' ? ALL : ALL.filter(a => a.conf === S.conf);
  const ro = a => months3().reduce((s, m) => s + a.month[m].rating, 0);
  const teamTotal = t => months3().reduce((s, m) => s + (t.months[m] ? t.months[m].pts : 0), 0);
  const emblem = (k, cls = '') => {
    if (k === 'all') return `<span class="ar-emb all ${cls}" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/></svg></span>`;
    const c = confOf(k);
    return `<span class="ar-emb ${cls}" style="--c1:${c.c1};--c2:${c.c2}" aria-hidden="true">${c.short}</span>`;
  };
  // an alliance is shown by its conference letters in the alliance colour: «W» in blue = Western Blue
  const CODE = { n: 'N', ne: 'NE', e: 'E', se: 'SE', s: 'S', sw: 'SW', w: 'W', nw: 'NW' };
  const tag = a => `<b class="ar-tag" style="color:${a.color}" title="${esc(a.name)}">${CODE[a.conf]}</b>`;
  const dot = tag;
  // a team's avatar; with a team of ours, its alliance letters sit in the cut-off bottom-left corner
  const av = (t, badge = true) => `<span class="ar-avw"><img class="ar-av" src="${esc(t.img)}" alt="" loading="lazy">${badge && t.al ? `<b class="ar-badge" style="color:${t.al.color}">${CODE[t.al.conf]}</b>` : ''}</span>`;
  const confName = k => k === 'all' ? 'Все конференции' : `${confOf(k).ru} конференция`;

  /* ---------- screens ---------- */
  const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>';
  const CHEV = (up = false) => `<svg class="chv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${up ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'}"/></svg>`;
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>';

  function head(title, sub, menuBtn = true) {
    return `<div class="ar-bar"><button class="ib" data-arback aria-label="Назад">${BACK}</button>
      <button class="ar-ttl" ${menuBtn ? 'data-armenu' : 'disabled'}><b>${title}${menuBtn ? CHEV(S.menu) : ''}</b><small>${sub}</small></button>${meBar()}</div>`;
  }
  function monthMenu() {
    return `<div class="ar-menu" role="listbox" aria-label="Месяц">${MONTHS.map(m => `<button role="option" data-armonth="${m}" aria-selected="${m === S.month}">${m}${m === S.month ? CHECK : ''}</button>`).join('')}</div>`;
  }
  function confRow() {
    return `<div class="ar-conf"><button class="ar-cbtn" data-arrose aria-label="Выбрать конференцию">${emblem(S.conf)}<span>${confName(S.conf)}</span>${CHEV()}</button></div>`;
  }
  function tabs() {
    return `<div class="seg ar-tabs" role="tablist">${[['alliances', 'Альянсы'], ['rating', 'Рейтинг'], ['teams', 'Команды']].map(([k, l]) => `<button role="tab" data-artab="${k}" aria-selected="${S.tab === k}">${l}</button>`).join('')}</div>`;
  }
  // Альянсы: as in the app — РО and months on the left, «swipe left» for teams / auction / next month's representatives
  function alliancesTab() {
    const m3 = months3(), list = inConf().slice().sort((a, b) => ro(b) - ro(a));
    const rows = list.map((a, i) => `<tr data-aral="${a.id}"><td class="st n">${i + 1}</td><td class="st nm">${tag(a)}<span>${esc(a.name)}</span></td>
      <td class="st ro"><b>${fmt3(ro(a))}</b></td>${m3.map(m => `<td>${fmt3(a.month[m].rating)}</td>`).join('')}
      <td>${a.month[S.month].played}/${a.teams.length}</td><td>${a.auction}</td>${a.reps.map(r => `<td>${r ?? '-'}</td>`).join('')}</tr>`).join('');
    return `<p class="ar-hint">‹‹ Проведите влево для детализации</p><div class="ar-hs"><table class="ar-t al">
      <thead><tr class="grp"><th class="st" colspan="3"></th><th colspan="3">Детали рейтинга</th><th colspan="2"></th><th colspan="4">Представители, ${NEXT}</th></tr>
      <tr><th class="st n">#</th><th class="st nm">Название</th><th class="st ro">РО</th>${m3.map(m => `<th>${m}</th>`).join('')}<th title="Команд всего: играющих / всего">Ком.</th><th class="ic" title="Аукцион: прошли через аукцион">${I.gavel}</th>${TOURS.map(([t]) => `<th>${t}</th>`).join('')}</tr></thead>
      <tbody>${rows}</tbody></table></div>${legend()}`;
  }
  function legend() {
    const m3 = months3();
    return `<div class="ar-legend"><b>Как это работает</b><p>РО — рейтинговые очки: сумма рейтинга альянса за ${m3.join(', ')}</p>${m3.map(m => `<p>${m} — рейтинговые очки за ${m}</p>`).join('')}
      <p>Ком. — количество играющих участников / общее количество</p><p><span class="ar-gv">${I.gavel}</span> — участники, прошедшие через аукцион</p>${TOURS.map(([k, n]) => `<p>${k} — ${n}</p>`).join('')}
      <p>Рейтинг альянса за месяц = (сумма очков команд / количество команд) + очки Сборной альянса</p></div>`;
  }
  // Рейтинг: chips of the alliances, every team with the chosen month and the two before it
  function ratingTab() {
    const m3 = months3(), alls = inConf();
    const chips = S.conf === 'all'
      ? [['all', 'Все'], ...COLORS.map(([c, hex]) => [`col:${c}`, c, hex])]
      : [['all', 'Все'], ...alls.map(a => [a.id, a.name, a.color])];
    const sel = S.al === 'all' ? alls : S.al.startsWith('col:') ? alls.filter(a => a.col === S.al.slice(4)) : alls.filter(a => a.id === S.al);
    const ranked = alls.flatMap(a => a.teams).sort((a, b) => teamTotal(b) - teamTotal(a));
    const place = new Map(ranked.map((t, i) => [t.id, i + 1]));
    const teams = sel.flatMap(a => a.teams).sort((a, b) => teamTotal(b) - teamTotal(a));
    const rows = teams.map(t => `<tr data-arteam="${t.id}"><td class="st n">${place.get(t.id)}</td><td class="st nm">${av(t)}<span>${esc(t.name)}</span></td>
      <td class="o"><b>${fmt(teamTotal(t))}</b></td>${m3.map(m => `<td>${t.months[m] ? fmt(t.months[m].pts) : '-'}</td>`).join('')}</tr>`).join('');
    return `<div class="ar-chips">${chips.map(([k, l, hex]) => `<button class="ar-chip ${S.al === k ? 'on' : ''}" data-aral2="${k}">${hex ? (k.startsWith('col:') ? `<i class="ar-dot" style="background:${hex}"></i>` : tag(alls.find(a => a.id === k))) : ''}${esc(l)}</button>`).join('')}</div>
      <div class="ar-hs"><table class="ar-t rt"><thead><tr><th class="st n">#</th><th class="st nm">Название</th><th class="o">О</th>${m3.map(m => `<th>${m}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  // Команды: each alliance's teams in the chosen month (no «Т» column)
  function teamsTab() {
    const m = S.month;
    return inConf().slice().sort((a, b) => ro(b) - ro(a)).map(a => {
      const ts = a.teams.slice().sort((x, y) => (y.months[m] ? y.months[m].pts : -1) - (x.months[m] ? x.months[m].pts : -1));
      const sum = a.month[m].sum, open = S.expand[a.id];
      return `<div class="ar-grp"><div class="ar-gh" style="--c:${a.color}">${tag(a)}<b>${esc(a.name)}</b></div>
        <div class="ar-gs"><span>Команды</span><span>Очки: ${fmt(sum)}</span></div>
        <table class="ar-t tm"><thead><tr><th class="n">#</th><th class="nm">Название</th><th>М</th><th>О</th><th>В</th><th>Н</th><th>П</th></tr></thead><tbody>
        ${ts.map((t, i) => { const r = t.months[m]; return `<tr data-arteam="${t.id}"><td class="n">${i + 1}</td><td class="nm">${av(t)}<span>${esc(t.name)}</span></td>
          <td>${r ? r.matches.length : 0}</td><td><b>${r ? fmt(r.pts) : '0,0'}</b></td><td>${r ? r.w : 0}</td><td>${r ? r.d : 0}</td><td>${r ? r.l : 0}</td></tr>`; }).join('')}</tbody></table>
        <div class="ar-gf"><button class="ar-rbtn" data-arexp="${a.id}" aria-expanded="${!!open}">Рейтинг: ${fmt3(a.month[m].rating)} ${CHEV(open)}</button><b>Всего очков: ${fmt(sum)}</b></div>
        ${open ? `<div class="ar-formula"><b>Рейтинг альянса = (сумма очков команд / количество команд) + сумма очков Сборной альянса</b>
          <p>${fmt(sum)} / ${a.teams.length} + ${fmt(a.national[m])} = ${fmt3(a.month[m].rating)}</p>
          <p>Все очки, набранные командами альянса в Лиге чемпионов, Лиге Европы, Лиге конференций альянсов и турнире Cup of Random, складываются, и результат делится на количество команд альянса. К нему прибавляются очки, заработанные Сборной альянса.</p></div>` : ''}</div>`;
    }).join('');
  }
  // Детализация очков: one team, the three months, matches by tournament
  function teamScreen() {
    const t = findTeam(S.team), m3 = months3(), m = S.tm || m3.find(x => t.months[x]) || m3[0], r = t.months[m];
    const card = mm => `<button class="ar-mc ${mm === m ? 'on' : ''}" data-artm="${mm}"><b>${mm}</b><small>${t.months[mm] ? `${fmt(t.months[mm].pts)} очк.` : 'Не играл'}</small></button>`;
    const dd = d => d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '');
    const match = x => {
      const res = x.win ? 'w' : x.draw ? 'd' : 'l';
      const row = (nm, img, g, mine) => `<div class="row ${mine ? 'me' : ''}"><img class="ar-av sm" src="${esc(img)}" alt="" loading="lazy"><span>${esc(nm)}</span><b>${g}</b></div>`;
      const me = row(t.name, t.img, x.gf, true), op = row(x.opp.name, x.opp.img, x.ga, false);
      return `<div class="ar-match ${res}"><div class="mi"><div class="mh">${dd(x.date)}, ${x.time} · ${esc(x.stage)}${x.extra ? ' · доп. время' : ''}</div>${x.home ? me + op : op + me}</div>
        <div class="pts"><b>+${fmt(x.pts)}</b></div></div>`;
    };
    const tour = r ? TOURS.find(([k]) => k === r.tour) : null;
    return `${head('Детализация очков', esc(t.al.name), false)}<div class="ar-scroll">
      <div class="ar-th">${av(t)}<div><b>${esc(t.name)}</b><span class="tot">${tag(t.al)} ${esc(t.al.name)}</span></div></div>
      <div class="ar-sum"><b>${fmt(r ? r.pts : 0)}</b> очк. = ${fmt(r ? r.mp : 0)} за матчи + ${fmt(r ? r.bonus : 0)} бонус</div>
      <div class="ar-mcs">${m3.map(card).join('')}</div>
      ${r ? `<div class="ar-tour"><b>${tour[1]} ${m}</b><span>${fmt(r.mp)} PTS</span></div>${r.matches.map(match).join('')}<div class="ar-bonus"><span>Бонус за месяц</span><b>${fmt(r.bonus)} PTS</b></div>`
        : `<p class="ar-empty">В ${m} команда не играла</p>`}</div>`;
  }
  const findTeam = id => { for (const a of ALL) { const t = a.teams.find(x => x.id === id); if (t) return t; } return null; };

  function rose() {
    return `<div class="ar-rose-bg" data-arroseclose></div><div class="ar-rose" role="dialog" aria-label="Выбор конференции"><span class="grab"></span><b class="ar-rt">Конференция</b>
      <div class="ar-grid">${GRID.map(k => `<button data-arconf="${k}" aria-pressed="${S.conf === k}" class="${k === 'all' ? 'mid' : ''}">${emblem(k)}<span>${k === 'all' ? 'Все' : confOf(k).ru}</span></button>`).join('')}</div>
      <p class="rh">Можно листать конференции свайпом влево и вправо по экрану</p></div>`;
  }

  function render() {
    const el = q('#ar');
    if (S.team) { el.innerHTML = teamScreen(); q('#arRose').innerHTML = ''; return; }
    const body = S.tab === 'alliances' ? alliancesTab() : S.tab === 'rating' ? ratingTab() : teamsTab();
    el.innerHTML = head('Рейтинг команд альянса', S.month) + (S.menu ? monthMenu() : `<div class="ar-scroll">${confRow()}${tabs()}<div class="ar-body">${body}</div></div>`);
    // the compass sheet lives on the page itself, above every other bar
    q('#arRose').innerHTML = S.rose ? rose() : '';
  }
  const keep = fn => { const sc = q('#ar .ar-scroll'), top = sc ? sc.scrollTop : 0; fn(); const n = q('#ar .ar-scroll'); if (n) n.scrollTop = top; };

  function open() { S.team = null; S.menu = false; S.rose = false; render(); q('#ar').hidden = false; document.documentElement.classList.add('on-ar'); }
  function close() { S.rose = false; q('#arRose').innerHTML = ''; q('#ar').hidden = true; document.documentElement.classList.remove('on-ar'); }
  function stepConf(dir) {
    const order = CONF.map(c => c.k), i = order.indexOf(S.conf);
    S.conf = i < 0 ? (dir > 0 ? order[0] : order[order.length - 1]) : order[(i + dir + order.length) % order.length];
    S.al = 'all'; render();
    toast(confName(S.conf));
  }

  /* ---------- wiring ---------- */
  const wait = setInterval(() => {
    if (typeof esc !== 'function' || !document.body) return;
    clearInterval(wait);
    const el = document.createElement('section'); el.className = 'ar'; el.id = 'ar'; el.hidden = true; el.setAttribute('aria-label', 'Рейтинг альянсов');
    document.body.appendChild(el);
    const rz = document.createElement('div'); rz.id = 'arRose'; document.body.appendChild(rz);
    const onClick = e => {
      const b = e.target.closest('button, tr[data-arteam], tr[data-aral], [data-arroseclose]'); if (!b) return;
      const d = b.dataset;
      if (d.arback != null) { if (S.team) { S.team = null; S.tm = null; return render(); } if (S.menu) { S.menu = false; return render(); } return close(); }
      if (d.armenu != null) { S.menu = !S.menu; return render(); }
      if (d.armonth) { S.month = d.armonth; S.menu = false; return render(); }
      if (d.arrose != null) { S.rose = true; return keep(render); }
      if (d.arroseclose != null) { S.rose = false; return keep(render); }
      if (d.arconf) { S.conf = d.arconf; S.al = 'all'; S.rose = false; return keep(render); }
      if (d.artab) { S.tab = d.artab; return render(); }
      if (d.aral2) { S.al = d.aral2; return keep(render); }
      if (d.aral) { S.tab = 'rating'; S.al = d.aral; return render(); }            // an alliance → its teams with three months
      if (d.arteam) { S.team = d.arteam; S.tm = null; render(); q('#ar .ar-scroll').scrollTop = 0; return; }
      if (d.artm) { S.tm = d.artm; return keep(render); }
      if (d.arexp) { S.expand[d.arexp] = !S.expand[d.arexp]; return keep(render); }
    };
    el.addEventListener('click', onClick); rz.addEventListener('click', onClick);
    // swiped sideways, the names fold away: the coloured letters (or the avatar) and the numbers stay
    el.addEventListener('scroll', e => {
      const hs = e.target; if (!hs.classList || !hs.classList.contains('ar-hs')) return;
      const on = hs.scrollLeft > 4; if (hs.classList.contains('sc') === on) return;
      hs.classList.toggle('sc', on);
      const nm = hs.querySelector('thead .st.nm'), ro = hs.querySelectorAll('.st.ro');
      const n = hs.querySelector('thead .st.n'); if (nm && n && ro.length) { const left = n.offsetWidth + nm.offsetWidth; ro.forEach(c => { c.style.left = left + 'px'; }); }
    }, true);
    // swipe left / right on the screen goes round the compass (not inside the wide alliances table)
    let x0 = null, y0 = 0;
    el.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = (S.team || S.menu || S.rose || e.target.closest('.ar-hs, .ar-chips')) ? null : t.clientX; y0 = t.clientY; }, { passive: true });
    el.addEventListener('touchend', e => {
      if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) stepConf(dx < 0 ? 1 : -1);
    }, { passive: true });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) { if (S.rose) { S.rose = false; keep(render); } else if (S.team) { S.team = null; render(); } else close(); } });
    window.AR = { open, close, S, stepConf, data: ALL, CONF, GRID, MONTHS, COLORS, emblem, confName };
  }, 50);
})();
