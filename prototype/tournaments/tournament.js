/* Tournament screen («внутрянка турнира»): a hero with the logo, the selectors and the timeline,
   then sticky tabs — table, calendar, players, auction, summary. The hero scrolls away, the tabs stay.
   Uses globals from app.js: I, FLAGS, A, esc, hash, rng, toast, crest, TEAM_IMG, BOFP_TEAMS, TODAY, state, BIG5,
   BIG5_STAGES, BOFP, REAL, metaFor, pairUp, teamPool, pick, fakeScore, matchState, addDays, at, now, fmtLeft, ME,
   ALLIANCE_TEAMS, timelineHTML, AUCTION_LIST, NIGHT_MINE, AVATAR. */
(() => {
  const q = s => document.querySelector(s);
  const fmt = (n, d = 0) => Number(n).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtK = v => v >= 1e6 ? `${fmt(v / 1e6, 1)}М` : v >= 1e4 ? `${fmt(v / 1e3, v >= 1e5 ? 0 : 1)}К` : fmt(v);
  const plural = (n, one, few, many) => { const m = n % 10, h = n % 100; return m === 1 && h !== 11 ? one : m >= 2 && m <= 4 && (h < 12 || h > 14) ? few : many; };
  const COIN = `<img class="cn" src="${A}buffs/coin.webp" alt="коинов">`;
  // placeholder until the real art arrives: activity token
  const TKN = `<img class="tkn" src="${A}buffs/coupon.webp" alt="купонов">`; // the coupon (owner's art, 2026-12-12)
  const ICO = {
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v13M6 12l6 6 6-6"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
    caret: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 10 5 5 5-5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    boot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="M6 3h6v7l6.5 3.2A3 3 0 0 1 20 16v2H4V5a2 2 0 0 1 2-2z"/><path d="M4 18v2h16v-2M9 7h3M9 10h3"/></svg>',
    swipe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m11 7-5 5 5 5M18 7l-5 5 5 5"/></svg>',
  };

  /* ---------- calendar of months ---------- */
  const MN = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
  const MS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
  const CUR = TODAY.slice(0, 7);
  const mAdd = (m, n) => { let [y, mo] = m.split('-').map(Number); mo += n; while (mo < 1) { mo += 12; y--; } while (mo > 12) { mo -= 12; y++; } return `${y}-${String(mo).padStart(2, '0')}`; };
  const mName = m => `${MN[+m.slice(5) - 1]} ${m.slice(0, 4)}`;
  const mShort = m => `${MS[+m.slice(5) - 1]}'${m.slice(2, 4)}`;
  const mRange = (a, b) => { const out = []; for (let m = a; m <= b; m = mAdd(m, 1)) out.push(m); return out; };
  const SEASONS = { S2425: { n: 'Сезон 2024/25', months: mRange('2024-07', CUR) }, S2324: { n: 'Сезон 2023/24', months: mRange('2023-08', '2024-06') } };
  const HISTORY = Array.from({ length: 12 }, (_, i) => mAdd(CUR, -1 - i)); // finished months, newest first
  const periodName = p => SEASONS[p] ? SEASONS[p].n : mName(p);
  const monthsOf = p => SEASONS[p] ? SEASONS[p].months : [p];
  const dayLong = d => new Date(d + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short', timeZone: 'UTC' });
  const dm = d => `${d.slice(8, 10)}.${d.slice(5, 7)}`; // calendars: «27.08», short enough for one line
  const dayShort = d => new Date(d + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', timeZone: 'UTC' }).replace('.', '');

  /* ---------- BIG 5 structure ---------- */
  const COLORS = [['Red', 'Красный', '#E5484D'], ['Blue', 'Синий', '#3E7BFA'], ['Green', 'Зелёный', '#2FB46E'], ['Yellow', 'Жёлтый', '#F2C230']];
  const SIDES = [['West', 'Запад'], ['East', 'Восток']];
  const LIGAS = [1, 2, 3];
  const B5 = c => BIG5.find(b => b.color === c);
  const MINE5 = () => BIG5.find(b => b.mine);
  const colorRu = c => (COLORS.find(x => x[0] === c) || [, c])[1];
  const sideRu = s => (SIDES.find(x => x[0] === s) || [, s])[1];

  const CACHE = new Map();
  const memo = (key, fn) => { if (!CACHE.has(key)) CACHE.set(key, fn()); return CACHE.get(key); };
  const withDate = (list, date) => list.map(m => ({ ...m, date }));

  // one BIG 5 league for one month: 20 teams, 19 rounds, a round a day from the 12th (as on the tournaments screen)
  const b5League = (color, side, liga, month) => memo(`b5|${color}|${side}|${liga}|${month}`, () => {
    const b = B5(color), forced = b.mine && b.mine.side === side && b.mine.liga === liga ? b.mine.team : null;
    const teams = teamPool(`${b.code}${side}${liga}`, 20, forced);
    const rounds = Array.from({ length: 19 }, (_, i) => {
      const date = addDays(`${month}-12`, i), n = `Тур ${i + 1}`;
      return { n, date, month, matches: withDate(pairUp(teams, date + side + liga, b.times || ['15:00', '17:30', '20:00', '22:30'], `${b.code}${side[0]}${liga}`, n, forced), date) };
    });
    return { teams, rounds, mine: forced, color, side, liga };
  });
  const STAGE_OF = (stages, d) => (stages.find(s => d >= s.f && d <= s.t) || {}).n;
  const bofpLeague = code => code === 'acl' ? aclLeague() : memo(`bofp|${code}`, () => {
    const t = BOFP.find(x => x.code === code), mine = t.mine ? t.mine.team : null;
    const teams = t.pool === 'random' ? teamPool('rnd', 16, ME.team) : t.pool === 'alliance' ? ALLIANCE_TEAMS.slice(0, t.size) : pick(BOFP_TEAMS.map(x => x.name), t.code, t.size, mine);
    const rounds = t.days.map(d => { const n = (t.rounds && t.rounds[d]) || STAGE_OF(t.stages, d) || t.round || 'Плей-офф'; return { n, date: d, matches: withDate(pairUp(teams, d + t.code, ['19:45', '22:00'], t.code, n, mine), d) }; });
    const last = t.days[t.days.length - 1];
    for (const s of t.stages) if (s.f > last) rounds.push({ n: s.n, date: s.f, matches: [], note: s.auction ? 'Аукцион мест' : 'Пары сформируются автоматически' });
    return { teams, rounds, mine };
  });
  const LEAGUE_ROUNDS = { epl: 38, laliga: 38, seriea: 38, bundesliga: 34, ligue1: 34 };
  const realLeague = code => memo(`real|${code}`, () => {
    const c = REAL.competitions[code] || {}, by = new Map();
    for (const [d, list] of Object.entries(REAL.days)) for (const m of list) if (m.comp === code) { const k = m.round || 'Матчи'; if (!by.has(k)) by.set(k, []); by.get(k).push({ ...m, date: m.date || d }); }
    const teams = [...new Set([...by.values()].flat().flatMap(m => [m.home, m.away]))];
    let rounds = [...by.entries()].map(([n, ms]) => ({ n, date: ms.map(m => m.date).sort()[0], matches: ms.sort((a, b) => (a.date + a.kickoff).localeCompare(b.date + b.kickoff)) }));
    const num = n => +(/^Тур (\d+)$/.exec(n) || [])[1];
    const known = rounds.filter(r => num(r.n));
    const total = (c.season && c.season.rounds) || LEAGUE_ROUNDS[code];
    if (known.length && total) {
      const k0 = num(known[0].n), d0 = known[0].date, have = new Set(known.map(r => num(r.n)));
      for (let n = 1; n <= total; n++) if (!have.has(n)) { const date = addDays(d0, (n - k0) * 7); rounds.push({ n: `Тур ${n}`, date, matches: withDate(pairUp(teams, code + n, ['16:00', '18:30', '21:00'], code, `Тур ${n}`, null), date) }); }
    } else {
      const last = rounds.map(r => r.date).sort().pop() || TODAY;
      for (const s of metaFor(code).stages) if (s.f > last && !s.pause) rounds.push({ n: s.n, date: s.f, matches: [], note: 'Пары определятся после жеребьёвки' });
    }
    rounds.sort((a, b) => a.date.localeCompare(b.date));
    const au = AUCTION_LIST.find(a => a.comp === code);
    const mine = (au && au.team) || (teams.includes(ME.fanClub) ? ME.fanClub : null) || (NIGHT_MINE[code] && teams.includes(NIGHT_MINE[code]) ? NIGHT_MINE[code] : null);
    return { teams, rounds, mine };
  });

  /* ---------- results, table, players ---------- */
  const resOf = m => m.date < TODAY ? { s: 'done', score: m.score || fakeScore(m.id) } : matchState(m, m.date);
  const xg = (id, k, g) => Math.max(0.2, g * 0.8 + (hash(`${id}|xg${k}`) % 160) / 100 - 0.4);
  function standings(leagues) {
    const T = new Map(), row = n => { if (!T.has(n)) T.set(n, { n, mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, xg: 0, xga: 0, pts: 0, form: [] }); return T.get(n); };
    for (const L of leagues) {
      L.teams.forEach(row);
      for (const r of L.rounds) for (const m of r.matches) {
        const st = resOf(m); if (st.s !== 'done' || !st.score) continue;
        const [h, a] = st.score, H = row(m.home), W = row(m.away), xh = xg(m.id, 0, h), xa = xg(m.id, 1, a);
        H.mp++; W.mp++; H.gf += h; H.ga += a; W.gf += a; W.ga += h; H.xg += xh; H.xga += xa; W.xg += xa; W.xga += xh;
        if (h > a) { H.w++; W.l++; H.pts += 3; H.form.push('w'); W.form.push('l'); } else if (h < a) { W.w++; H.l++; W.pts += 3; H.form.push('l'); W.form.push('w'); } else { H.d++; W.d++; H.pts++; W.pts++; H.form.push('d'); W.form.push('d'); }
      }
    }
    return [...T.values()].sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || a.n.localeCompare(b.n));
  }
  const FN_M = ['Алексей', 'Дмитрий', 'Тимур', 'Арман', 'Ерлан', 'Данияр', 'Максим', 'Никита', 'Виктор', 'Руслан', 'Азамат', 'Олжас', 'Кирилл', 'Егор', 'Нурлан', 'Санжар', 'Михаил', 'Артём', 'Павел', 'Бекзат', 'Ильяс', 'Денис', 'Марат', 'Игорь'];
  const FN_F = ['Анна', 'Мария', 'Айгерим', 'Дана', 'Ольга', 'Софья', 'Алия', 'Жанна', 'Камила', 'Ирина'];
  const LN = ['Ким', 'Ахметов', 'Смирнов', 'Нурланов', 'Беляев', 'Сейткали', 'Орлов', 'Жумабаев', 'Лисицын', 'Мукашев', 'Руденко', 'Есенов', 'Гарипов', 'Волков', 'Абенов', 'Кузнецов',
    'Тулегенов', 'Попов', 'Сагинтаев', 'Морозов', 'Касымов', 'Фёдоров', 'Омаров', 'Соколов', 'Байжанов', 'Лебедев', 'Искаков', 'Козлов', 'Утепов', 'Титов', 'Игонин', 'Воронин', 'Боргин'];
  const ME_NAME = 'Юрий Смусенко';
  const roster = team => memo(`ros|${team}`, () => {
    const r = rng('roster' + team), out = team === ME.team ? [{ name: ME_NAME, team, base: 18000, me: true }] : [];
    while (out.length < 5) {
      const f = r() < 0.22, last = LN[Math.floor(r() * LN.length)];
      const name = `${(f ? FN_F : FN_M)[Math.floor(r() * (f ? FN_F : FN_M).length)]} ${f && /(ов|ев|ин)$/.test(last) ? last + 'а' : last}`;
      if (!out.some(p => p.name === name)) out.push({ name, team, base: 5000 + Math.floor(r() * 71) * 500 });
    }
    return out;
  });
  function players(leagues) {
    const P = new Map(), rec = p => { const k = `${p.name}|${p.team}`; if (!P.has(k)) P.set(k, { ...p, mp: 0, g: 0, a: 0, rs: 0, sal: 0 }); return P.get(k); };
    for (const L of leagues) {
      L.teams.forEach(t => roster(t).forEach(rec));
      for (const r of L.rounds) for (const m of r.matches) {
        const st = resOf(m); if (st.s !== 'done' || !st.score) continue;
        [m.home, m.away].forEach((team, k) => {
          const on = roster(team).filter(p => hash(`${m.id}|on|${p.name}`) % 100 < 86).map(rec);
          if (!on.length) return;
          const gl = new Map(), as = new Map();
          for (let i = 0; i < st.score[k]; i++) {
            const s = on[hash(`${m.id}|g${k}|${i}`) % on.length]; s.g++; gl.set(s, (gl.get(s) || 0) + 1);
            if (on.length > 1 && hash(`${m.id}|a${k}|${i}`) % 10 < 7) { const x = on.filter(p => p !== s)[hash(`${m.id}|ap${k}|${i}`) % (on.length - 1)]; x.a++; as.set(x, (as.get(x) || 0) + 1); }
          }
          const won = st.score[k] > st.score[1 - k], lost = st.score[k] < st.score[1 - k];
          for (const p of on) { p.mp++; p.sal += p.base; p.rs += Math.min(10, 6.1 + (won ? 0.45 : lost ? -0.35 : 0) + (hash(`${m.id}|r|${p.name}`) % 13) / 10 - 0.5 + 0.8 * (gl.get(p) || 0) + 0.45 * (as.get(p) || 0)); }
        });
      }
    }
    return [...P.values()].map(p => ({ ...p, ga: p.g + p.a, avg: p.mp ? p.rs / p.mp : 0 }));
  }

  /* ---------- state ---------- */
  const S = { kind: null, code: null, color: 'Green', side: 'West', liga: 2, period: CUR, tab: 'table', cal: 'all', rd: {}, pf: 'all', pteam: null, psort: { k: 'ga', d: -1 },
    more: new Set(), aucSub: 'rating', aucRound: 0, sheet: null };
  const isB5 = () => S.kind === 'big5';
  const aggregated = () => isB5() && (S.side === 'all' || S.color === 'all');
  const b5Sel = () => {
    const sides = S.side === 'all' ? SIDES.map(s => s[0]) : [S.side], colors = S.color === 'all' ? COLORS.map(c => c[0]) : [S.color];
    return sides.flatMap(side => colors.map(color => ({ side, color })));
  };
  // the leagues in view: one league (or its months for a season); first leagues of every alliance for the overall summary
  function leagues(period = S.period) {
    if (isB5()) {
      const liga = aggregated() ? 1 : S.liga;
      return b5Sel().flatMap(({ side, color }) => monthsOf(period).map(m => b5League(color, side, liga, m)));
    }
    if (isCup()) return [cupLeague(S.code)];
    return [S.kind === 'bofp' ? bofpLeague(S.code) : realLeague(S.code)];
  }
  const mineTeam = () => isB5() ? (aggregated() ? MINE5().mine.team : (leagues()[0] || {}).mine) : leagues()[0].mine;

  function desc() {
    if (isB5()) {
      const b = B5(S.color === 'all' ? MINE5().color : S.color);
      return { id: b.code, name: S.color === 'all' ? 'BIG 5' : `${b.color} BIG 5`, crumb: ['BofP Series', 'BIG 5'], logo: `${A}${b.img}-logo.webp`, bg: `${A}${b.img}-calendar.webp`, stages: BIG5_STAGES, mineTeam: b.mine ? b.mine.team : null, auctionName: 'Аукцион' };
    }
    if (S.kind === 'bofp') {
      const t = BOFP.find(x => x.code === S.code);
      const crumb = t.kind === 'BofP' ? ['Еврокубки', 'BofP Еврокубки'] : t.kind === 'Альянсы' ? ['Еврокубки', 'Альянс Еврокубки'] : ['BofP Series'];
      return { id: t.code, name: t.name, crumb, logo: t.icon, logoSvg: t.iconSvg, bg: t.bg, tint: t.bgTint, stages: t.stages, mineTeam: t.mine ? t.mine.team : null, auctionName: 'Аукцион' };
    }
    const c = REAL.competitions[S.code] || {}, meta = metaFor(S.code), cups = ['ucl', 'uel', 'uecl', 'usc'];
    const crumb = cups.includes(S.code) ? ['Еврокубки', 'УЕФА Еврокубки'] : S.code === 'lib' ? ['Конфедерации — сборные', 'CONMEBOL'] : ['Фан Клубы', c.country || ''];
    return { id: S.code, name: c.name || S.code, crumb, flag: c.flag, logoSvg: meta.icon, stages: meta.stages, mineTeam: realLeague(S.code).mine, auctionName: 'Рейтинг и аукцион' };
  }

  /* ---------- hero ---------- */
  function hero() {
    const d = desc(), b5 = isB5(), sum = S.tab === 'sum';
    const logo = d.logo ? `<img src="${esc(d.logo)}" alt="">` : d.flag && FLAGS[d.flag] ? `<span class="fl">${FLAGS[d.flag]}</span>` : (d.logoSvg || I.ball);
    const art = d.bg ? `<img src="${esc(d.bg)}" alt="">` : d.flag && FLAGS[d.flag] ? FLAGS[d.flag] : `<div style="background:${d.tint || 'linear-gradient(120deg,#1d2b4f,#3a2a5b)'}"></div>`;
    // the month (or season) under the name is the period picker itself: one line instead of a name, a caption and a button
    // month on the left, year on the right: each one is its own picker (owner 2026-12-12)
    const season = SEASONS[S.period], seasonal = !b5 && S.kind !== 'bofp';
    const mLabel = season ? 'Весь сезон' : MN[+S.period.slice(5) - 1], yLabel = season ? season.n.replace('Сезон ', '') : S.period.slice(0, 4);
    const sub = `<div class="tn-per2">${seasonal ? '' : `<button class="tn-per" data-dd="month" aria-haspopup="listbox">${mLabel}${ICO.caret}</button>`}<button class="tn-per" data-dd="year" aria-haspopup="listbox">${yLabel}${ICO.caret}</button></div>`;
    let sel = '';
    if (b5) {
      const mine = MINE5().mine;
      const sides = (sum ? [['all', 'Все']] : []).concat(SIDES);
      const colors = (sum ? [['all', 'Все', 'conic-gradient(#E5484D 0 25%,#3E7BFA 0 50%,#2FB46E 0 75%,#F2C230 0)']] : []).concat(COLORS);
      sel = `<div class="tn-sel">
        <div class="seg tn-side" role="tablist" aria-label="Конференция">${sides.map(([k, l]) => `<button role="tab" data-tside="${k}" aria-selected="${S.side === k}">${l}${mine.side === k ? '<i class="me-dot" aria-label="ваша конференция"></i>' : ''}</button>`).join('')}</div>
        <div class="tn-colors" role="radiogroup" aria-label="Цвет альянса">${colors.map(([k, l, c]) => `<button role="radio" data-tcolor="${k}" aria-checked="${S.color === k}" style="--c:${c}"><i></i>${l}${MINE5().color === k ? '<b class="me-dot"></b>' : ''}</button>`).join('')}</div>
        <div class="tn-dd">${aggregated() ? '<span class="dd off">Первые лиги</span>' : `<button class="dd" data-dd="liga" aria-haspopup="listbox">Лига ${S.liga}${ICO.caret}</button>`}</div></div>`;
    }
    // the timeline: a tap on a dot opens what happens there, with a way to the rules
    const tl = (b5 ? S.period === CUR : true) && d.stages ? `<div class="tn-tl">${timelineHTML({ id: 'tn-' + d.id, stages: d.stages, mineTeam: null, rules: true }, TODAY)}</div>` : '';
    return `<header class="tn-hero"><div class="tn-art" aria-hidden="true">${art}</div>
      <nav class="tn-crumb" aria-label="Раздел">${d.crumb.filter(Boolean).map(esc).join('<i>›</i>')}</nav>
      <div class="tn-id"><span class="tn-logo ${d.logo ? '' : 'svg'}">${logo}</span><div class="tx"><h1>${esc(d.name)}</h1>${sub}</div></div>
      ${sel}${tl}</header>`;
  }
  // individual tournaments (fan clubs, national teams, UEFA cups): rating and auction come right after the calendar (owner 2026-12-12)
  const TABS = () => {
    const t = [['table', S.code === 'acl' || isCup() ? 'Сетка' : 'Таблица'], ['cal', 'Календарь'], ['players', 'Игроки'], ['auction', desc().auctionName], ['sum', 'Сводка'], ['rules', 'Правила и рейтинг']];
    if (!isB5() && S.kind === 'real') t.splice(2, 0, t.splice(3, 1)[0]);
    return t;
  };

  /* ---------- Alliance Champions League: qualification → group stage → play-off, no draw ---------- */
  // the qualification auction sells 4 places; the same generator gives every monthly edition
  const aclAuction = month => memo(`aclauc|${month}`, () => {
    const names = BOFP_TEAMS.map(x => x.name).filter(n => n !== ME.alliance), r = rng('aclauc' + month);
    const bidders = pick(names, 'aclbid' + month, 8, null), date = `${month}-13`;
    const n = 26 + Math.floor(r() * 24), bids = [];
    let amount = 150 + Math.floor(r() * 10) * 5, mins = 10 * 60;
    for (let i = 0; i < n; i++) { amount += 5 + Math.floor(r() * 3) * 5; mins += 4 + Math.floor(r() * 30); bids.push({ team: bidders[Math.floor(r() * bidders.length)], amount, date, time: `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}` }); }
    bids.sort((a, b) => b.amount - a.amount);
    const seen = new Set(), win = [];
    for (const b of bids) if (!seen.has(b.team) && win.length < 4) { seen.add(b.team); win.push(b); }
    return { month, date, bids, win, beaten: bids.filter(b => !win.includes(b)) };
  });
  const AEL_LOGO = `${A}alliance-europe-league-avatar.webp`;
  const aclLeague = () => memo('acl', () => {
    const auc = aclAuction(CUR), names = BOFP_TEAMS.map(x => x.name).filter(n => n !== ME.alliance && !auc.win.some(w => w.team === n));
    const ph = new Set(), P = n => (ph.add(n), n);
    const info = {}; // where a team came from
    const direct = [...pick(names, 'acl-direct', 3, null), ME.alliance];
    ['Лига 1 · альянс №3', 'Лига 1 · альянс №5', '2-е место · альянс №1', 'Лига 1 · альянс №4'].forEach((t, i) => { info[direct[i]] = t; });
    auc.win.forEach(w => { info[w.team] = `аукцион · ${w.amount} купонов`; });
    const auction = new Set(auc.win.map(w => w.team));
    const mk = (id, home, away, date, kickoff, n) => ({ id, comp: 'acl', round: n, home, away, date, kickoff, bofp: true });
    // qualification: one match, the winner goes to the group stage, the loser to the Alliance EL group stage
    const qual = direct.map((d, i) => mk(`acl-q-${i}`, d, auc.win[i].team, i < 2 ? '2024-08-20' : '2024-08-21', ['19:45', '22:00'][i % 2], 'Квалификация'));
    const decided = m => { const st = resOf(m); if (st.s !== 'done') return null; const [h, a] = st.score; if (h !== a) return h > a ? 0 : 1; m.pens = hash(m.id + 'pen') % 2 ? [4, 3] : [3, 5]; return m.pens[0] > m.pens[1] ? 0 : 1; };
    qual.forEach(m => { m.win = decided(m); });
    const seeded = pick(names.filter(n => !direct.includes(n)), 'acl-seed', 4, null);
    ['Победитель Alliance CL', 'Победитель Alliance EL', 'Лига 1 · альянс №1', 'Лига 1 · альянс №2'].forEach((t, i) => { info[seeded[i]] = t; });
    const group = [...seeded, ...qual.map((m, i) => m.win == null ? P(`Победитель пары ${i + 1}`) : [m.home, m.away][m.win])];
    const gDates = ['2024-08-27', '2024-09-03', '2024-09-10'];
    const gRounds = gDates.map((d, k) => ({ n: `Тур ${k + 1}`, stage: 'Групповой этап', date: d, matches: pairUp(group, 'acl-g' + k, ['19:45', '22:00'], 'acl', `Тур ${k + 1}`, null).map(m => ({ ...m, date: d })) }));
    const place = i => P(`${i} место группы`), qfW = i => P(`Победитель 1/4 №${i}`), sfW = i => P(`Победитель 1/2 №${i}`);
    const qf = [[1, 8], [2, 7], [3, 6], [4, 5]].map(([a, b], i) => mk(`acl-qf-${i}`, place(a), place(b), '2024-09-24', ['19:45', '22:00'][i % 2], '1/4 финала'));
    const sf = [[1, 2], [3, 4]].map(([a, b], i) => mk(`acl-sf-${i}`, qfW(a), qfW(b), '2024-10-08', ['19:45', '22:00'][i], '1/2 финала'));
    const fin = [mk('acl-f', sfW(1), sfW(2), '2024-10-22', '22:00', 'Финал')];
    const rounds = [
      { n: 'Квалификация · день 1', stage: 'Квалификация', date: '2024-08-20', matches: qual.slice(0, 2) },
      { n: 'Квалификация · день 2', stage: 'Квалификация', date: '2024-08-21', matches: qual.slice(2) },
      ...gRounds,
      { n: '1/4 финала', stage: 'Плей-офф', date: '2024-09-24', matches: qf },
      { n: '1/2 финала', stage: 'Плей-офф', date: '2024-10-08', matches: sf },
      { n: 'Финал', stage: 'Плей-офф', date: '2024-10-22', matches: fin },
    ];
    return { teams: [...direct, ...auc.win.map(w => w.team), ...seeded], rounds, mine: ME.alliance, qual, group, gRounds, qf, sf, fin, ph, auction, info };
  });
  /* ---------- European cups (UEFA and BofP): qualification rounds 1–4, the league stage, 1/16 … final (owner 2026-12-12) ---------- */
  const CUPS = ['ucl', 'uel', 'uecl', 'bcl', 'bel', 'becl'];
  const isCup = () => !isB5() && CUPS.includes(S.code);
  const cupStages = code => (BOFP.find(x => x.code === code) || {}).stages || metaFor(code).stages;
  const cupLeague = code => memo(`cup|${code}`, () => {
    const st = cupStages(code), bofp = !!BOFP.find(x => x.code === code), ph = new Set(), P = n => (ph.add(n), n);
    const qualSt = st.filter(x => /^Квалификация, \d/.test(x.n)), mainSt = st.find(x => /Общий этап|Основной этап/.test(x.n));
    const poSt = st.filter(x => /^1\/16|^1\/8|^1\/4|^1\/2|^Финал/.test(x.n));
    const realNames = [...new Set(Object.values(REAL.days).flat().filter(m => ['epl', 'laliga', 'seriea', 'bundesliga', 'ligue1', 'tur', 'por', 'ned', 'bel'].includes(m.comp)).flatMap(m => [m.home, m.away]))];
    const mine = bofp ? ((BOFP.find(x => x.code === code).mine || {}).team || null) : realLeague(code).mine;
    const pool = bofp ? BOFP_TEAMS.map(x => x.name) : realNames;
    const used = new Set();
    const take = (n, seed, forced) => { const out = pick(pool.filter(t => !used.has(t) && t !== forced), seed, n - (forced ? 1 : 0), null); if (forced) out.splice(hash(seed) % (out.length + 1), 0, forced); out.forEach(t => used.add(t)); return out; };
    const mk = (id, home, away, date, kickoff, round) => ({ id, comp: code, round, home, away, date, kickoff, bofp });
    const leg = (a, b, i) => { const r = rng(`${code}${a}${b}`); return ['19:45', '22:00'][Math.floor(r() * 2) + (i & 0)]; };
    // a two-match pair: the aggregate decides, a level aggregate goes to penalties
    const decide = p => {
      if (p.legs.some(m => resOf(m).s !== 'done')) return null;
      const [s1, s2] = p.legs.map(m => resOf(m).score), a = s1[0] + s2[1], b = s1[1] + s2[0];
      if (a !== b) return a > b ? 0 : 1;
      p.pens = hash(p.legs[1].id + 'pen') % 2 ? [4, 3] : [3, 5]; return p.pens[0] > p.pens[1] ? 1 : 0;
    };
    // qualification: rounds 1–3 generated; round 4 is the real data for the UEFA Champions League
    const realQ4 = code === 'ucl' ? (() => {
      const l1 = [], l2 = [];
      for (const [d, ms] of Object.entries(REAL.days)) for (const m of ms) if (m.comp === 'ucl' && /[12]-й матч/.test(m.round || '')) (/2-й/.test(m.round) ? l2 : l1).push({ ...m, date: m.date || d });
      return l1.map((m, i) => { const r2 = l2.find(x => x.home === m.away && x.away === m.home) || mk(`ucl-q4b-${i}`, m.away, m.home, addDays(m.date, 7), m.kickoff, ''); return [m, r2]; });
    })() : null;
    const qual = qualSt.map((q, qi) => {
      const n = qi + 1, label = `Квалификация, ${n}-й раунд`;
      if (realQ4 && n === 4) { realQ4.flat().forEach(m => { used.add(m.home); used.add(m.away); m.round = label; }); return { n, label, st: q, pairs: realQ4.map(([a, b], i) => ({ i, a: a.home, b: a.away, legs: [a, b] })) }; }
      const cnt = n === 4 ? 8 : 6, forced = n === 4 && bofp ? mine : null, teams = take(cnt * 2, `${code}q${n}`, forced);
      const pairs = Array.from({ length: cnt }, (_, i) => {
        const a = teams[2 * i], b = teams[2 * i + 1], d1 = addDays(q.f, i % 2), d2 = addDays(q.f, 7 + (i % 2));
        let d1x = d1; if (forced && (a === forced || b === forced)) d1x = addDays(q.f, 1);
        return { i, a, b, legs: [mk(`${code}-q${n}-${i}a`, a, b, d1x, leg(a, b, 0), label), mk(`${code}-q${n}-${i}b`, b, a, addDays(d1x, 7), leg(b, a, 1), label)] };
      });
      return { n, label, st: q, pairs };
    });
    qual.forEach(r => r.pairs.forEach(p => { p.win = decide(p); }));
    // the league stage: winners of round 4 join the seeded clubs; 8 tours (no draw shown before it)
    const q4 = qual[qual.length - 1];
    const seeded = take(36 - q4.pairs.length, `${code}main`, null);
    const winners = q4.pairs.map((p, i) => p.win == null ? P(`Победитель пары ${i + 1}`) : [p.a, p.b][p.win]);
    const league = [...seeded, ...winners];
    const tours = mainSt ? Array.from({ length: 8 }, (_, k) => ({ n: `Тур ${k + 1}`, date: addDays(mainSt.f, Math.round(k * ((at(mainSt.t) - at(mainSt.f)) / 864e5) / 7)) })) : [];
    // play-off: places and winners as placeholders until they are known
    const place = i => P(`${i} место`), w = (r, i) => P(`Победитель ${r} №${i}`);
    const po = poSt.map(x => {
      const r = x.n.split(' ')[0];
      let pairs = [];
      if (r === '1/16') pairs = Array.from({ length: 8 }, (_, i) => [place(9 + i), place(24 - i)]);
      else if (r === '1/8') pairs = Array.from({ length: 8 }, (_, i) => [place(i + 1), w('1/16', 8 - i)]);
      else if (r === '1/4') pairs = Array.from({ length: 4 }, (_, i) => [w('1/8', 2 * i + 1), w('1/8', 2 * i + 2)]);
      else if (r === '1/2') pairs = Array.from({ length: 2 }, (_, i) => [w('1/4', 2 * i + 1), w('1/4', 2 * i + 2)]);
      else pairs = [[w('1/2', 1), w('1/2', 2)]];
      const fin = r === 'Финал';
      return { r, label: fin ? 'Финал' : `${r} финала`, st: x, pairs: pairs.map(([a, b], i) => ({ i, a, b, legs: fin ? [mk(`${code}-f`, a, b, x.f, '22:00', 'Финал')] : [mk(`${code}-${r}-${i}a`, a, b, x.f, '22:00', x.n), mk(`${code}-${r}-${i}b`, b, a, addDays(x.f, 7), '22:00', x.n)] })) };
    });
    const realTeams = [...new Set([...qual.flatMap(r => r.pairs.flatMap(p => [p.a, p.b])), ...seeded])];
    const rounds = qual.map(r => ({ n: r.label, date: r.st.f, matches: r.pairs.flatMap(p => p.legs) }));
    return { teams: realTeams, rounds, mine, qual, league, tours, po, ph, mainName: mainSt ? mainSt.n : 'Общий этап', mainSt };
  });
  const isPh = n => (S.code === 'acl' && aclLeague().ph.has(n)) || (isCup() && cupLeague(S.code).ph.has(n));
  const tcrest = n => isPh(n) ? `<span class="crest ph" aria-hidden="true">?</span>` : crest(n);
  const STAGES_ACL = [['qual', 'Квалификация', '2024-08-13', '2024-08-21'], ['group', 'Групповой этап', '2024-08-22', '2024-09-10'], ['po', 'Плей-офф', '2024-09-11', '2024-10-22']];
  const curStage = () => (STAGES_ACL.find(s => TODAY <= s[3]) || STAGES_ACL[2])[0];
  function pairCard(m, opts = {}) {
    const L = aclLeague(), st = resOf(m), me = mineTeam(), mine = m.home === me || m.away === me;
    const row = k => {
      const n = [m.home, m.away][k], lost = m.win != null && m.win !== k;
      const tags = `${L.auction.has(n) ? `<span class="tg-auc" title="Место куплено на аукционе">${I.gavel}</span>` : ''}${opts.qual && lost ? `<span class="tg-ael" title="Переходит в групповой этап Alliance Europa League"><img src="${AEL_LOGO}" alt="">${ICO.down}</span>` : ''}`;
      return `<div class="m-team ${lost ? 'lose' : ''} ${isPh(n) ? 'ph' : ''}">${tcrest(n)}<span class="nm">${esc(n)}</span>${tags}</div>`;
    };
    // left field as in the calendar: the minute while live, else the date (and the kick-off before the start)
    const time = st.s === 'live' ? `<span class="m-time live num"><i></i>${esc(st.min)}</span>`
      : `<span class="m-time dated num"><b>${dm(m.date)}</b>${st.s === 'done' ? (m.pens ? 'пен.' : '') : esc(m.kickoff)}</span>`;
    const sc = st.score, lostK = k => m.win != null && m.win !== k;
    const score = sc ? `<div class="m-sc num ${st.s}"><span class="${lostK(0) ? 'lose' : ''}">${sc[0]}</span><span class="${lostK(1) ? 'lose' : ''}">${sc[1]}</span>${m.pens ? `<span class="pen">${m.pens.join(':')}</span>` : ''}</div>` : '';
    return `<div class="m pr ${st.s} ${mine ? 'me' : ''}">${mine ? '<span class="ring" aria-hidden="true"></span>' : ''}${time}<div class="m-teams">${row(0)}${row(1)}</div>${score}</div>`;
  }
  function stagePane() {
    const L = aclLeague(), stg = S.stg || curStage(), cur = curStage();
    const chips = `<div class="tn-chips stg">${STAGES_ACL.map(([k, l]) => `<button class="chip2" data-stg="${k}" aria-selected="${stg === k}">${l}${k === cur ? '<i class="now" aria-label="идёт сейчас"></i>' : ''}</button>`).join('')}</div>`;
    if (stg === 'qual') return chips + `<div class="prs">${L.qual.map(m => pairCard(m, { qual: true })).join('')}</div>`
      + `<div class="tn-legend"><span><span class="tg-auc">${I.gavel}</span>место куплено на аукционе</span><span><span class="tg-ael"><img src="${AEL_LOGO}" alt="">${ICO.down}</span>переходит в групповой этап Alliance EL</span></div>`;
    const subs = stg === 'group' ? [] : [['qf', '1/4 финала'], ['sf', '1/2 финала'], ['f', 'Финал']];
    const sub = subs.some(s => s[0] === S.stgSub) ? S.stgSub : (subs[0] || [])[0];
    const subChips = `<div class="seg tn-sub sub${subs.length}" role="tablist">${subs.map(([k, l]) => `<button role="tab" data-stgsub="${k}" aria-selected="${sub === k}">${l}</button>`).join('')}</div>`;
    if (stg === 'group') {
      const rows = standings([{ teams: L.group, rounds: L.gRounds }]), me = mineTeam();
      return chips + `<div class="tb"><table><thead><tr><th class="s p">#</th><th class="s n">Команда</th><th>И</th><th>О</th><th>Мячи</th><th>В</th><th>Н</th><th>П</th></tr></thead><tbody>
        ${rows.map((r, i) => `<tr class="${r.n === me ? 'me' : ''} ${isPh(r.n) ? 'ph' : ''}"><td class="s p">${i + 1}</td><td class="s n"><span class="tm">${tcrest(r.n)}<b>${esc(r.n)}</b></span></td><td>${r.mp}</td><td class="pts">${r.pts}</td><td>${r.gf}-${r.ga}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td></tr>`).join('')}</tbody></table></div>`;
    }
    // a real knock-out: rounds swipe sideways, two pairs merge into the next round's one (as in the Battle of Predictions app)
    const card = m => `<div class="bk-card">${pairCard(m)}</div>`;
    return chips + bracketPager([
      { key: 'qf', label: '1/4 финала', groups: [[card(L.qf[0]), card(L.qf[1])], [card(L.qf[2]), card(L.qf[3])]] },
      { key: 'sf', label: '1/2 финала', groups: [[card(L.sf[0]), card(L.sf[1])]] },
      { key: 'f', label: 'Финал', items: [card(L.fin[0])] },
    ], sub);
  }
  // a two-match pair: two lines, the first match's score and the second's side by side
  function legsCard(p) {
    const me = mineTeam(), mine = p.a === me || p.b === me, sts = p.legs.map(resOf), live = sts.findIndex(x => x.s === 'live');
    const time = live >= 0 ? `<span class="m-time live num"><i></i>${esc(sts[live].min)}</span>`
      : `<span class="m-time dated num"><b>${dm(p.legs[0].date)}</b>${p.legs[1] ? dm(p.legs[1].date) : esc(p.legs[0].kickoff)}</span>`;
    const lost = k => p.win != null && p.win !== k;
    const row = k => { const n = [p.a, p.b][k]; return `<div class="m-team ${lost(k) ? 'lose' : ''} ${isPh(n) ? 'ph' : ''}">${tcrest(n)}<span class="nm">${esc(n)}</span></div>`; };
    const col = (m, x, li) => x.score ? `<div class="m-sc num ${x.s}"><span>${x.score[li ? 1 : 0]}</span><span>${x.score[li ? 0 : 1]}</span></div>` : '';
    return `<div class="m pr ${mine ? 'me' : ''} ${live >= 0 ? 'live' : ''}">${mine ? '<span class="ring" aria-hidden="true"></span>' : ''}${time}<div class="m-teams">${row(0)}${row(1)}</div>
      <div class="m-scs">${p.legs.map((m, li) => col(m, sts[li], li)).join('')}${p.pens ? `<span class="pen num">пен. ${p.pens.join(':')}</span>` : ''}</div></div>`;
  }
  const cupStage = L => { const q4 = L.qual[L.qual.length - 1]; return TODAY <= q4.st.t ? 'qual' : L.mainSt && TODAY <= L.mainSt.t ? 'main' : 'po'; };
  function cupPane() {
    const L = cupLeague(S.code), cur = cupStage(L), stg = S.stg || cur;
    const chips = `<div class="tn-chips stg">${[['qual', 'Квалификация'], ['main', L.mainName], ['po', 'Плей-офф']].map(([k, l]) => `<button class="chip2" data-stg="${k}" aria-selected="${stg === k}">${l}${k === cur ? '<i class="now" aria-label="идёт сейчас"></i>' : ''}</button>`).join('')}</div>`;
    if (stg === 'main') {
      const rows = standings([{ teams: L.league, rounds: [] }]), me = mineTeam();
      return chips + `<div class="tb"><table><thead><tr><th class="s p">#</th><th class="s n">Команда</th><th>И</th><th>О</th><th>Мячи</th><th>В</th><th>Н</th><th>П</th></tr></thead><tbody>
        ${rows.map((r, i) => `<tr class="${r.n === me ? 'me' : ''} ${isPh(r.n) ? 'ph' : ''}"><td class="s p">${i + 1}</td><td class="s n"><span class="tm">${tcrest(r.n)}<b>${esc(r.n)}</b></span></td><td>${r.mp}</td><td class="pts">${r.pts}</td><td>${r.gf}-${r.ga}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td></tr>`).join('')}</tbody></table></div>`;
    }
    const subs = stg === 'qual' ? L.qual.map(r => [String(r.n), `${r.n}-й раунд`, r]) : L.po.map(r => [r.r, r.r, r]);
    const curSub = stg === 'qual' ? String((L.qual.find(r => TODAY <= r.st.t) || L.qual[L.qual.length - 1]).n) : subs[0][0];
    const sub = subs.some(x => x[0] === S.stgSub) ? S.stgSub : curSub, R = subs.find(x => x[0] === sub)[2];
    const subChips = `<div class="tn-chips sub">${subs.map(([k, l]) => `<button class="chip2 sm" data-stgsub="${k}" aria-selected="${sub === k}">${l}</button>`).join('')}</div>`;
    if (stg === 'po') {
      const P = Object.fromEntries(L.po.map(r => [r.r, r])), card = p => `<div class="bk-card">${legsCard(p)}</div>`;
      const solo = n => `<div class="bk-card solo"><div class="m pr"><span class="m-time"></span><div class="m-teams"><div class="m-team ph">${tcrest(n)}<span class="nm">${esc(n)}</span></div></div></div></div>`;
      const pairs2 = r => { const ps = P[r].pairs, out = []; for (let i = 0; i < ps.length; i += 2) out.push([card(ps[i]), card(ps[i + 1])]); return out; };
      return chips + bracketPager([
        // 1/16: the winner of each pair meets a seeded club in 1/8 — pair + that club, in 1/8 order
        { key: '1/16', label: '1/16', groups: P['1/8'].pairs.map((p8, i) => [card(P['1/16'].pairs[7 - i]), solo(p8.a)]) },
        { key: '1/8', label: '1/8', groups: pairs2('1/8') },
        { key: '1/4', label: '1/4', groups: pairs2('1/4') },
        { key: '1/2', label: '1/2', groups: pairs2('1/2') },
        { key: 'Финал', label: 'Финал', items: [card(P['Финал'].pairs[0])] },
      ], sub);
    }
    return chips + subChips + `<div class="prs">${R.pairs.map(legsCard).join('')}</div>`;
  }
  /* ---------- the knock-out pager: rounds side by side, swiped; the next round stands where the arrows point and
     tightens at the end of the swipe (the mechanism of the Battle of Predictions app, clWireRoundsScroll / _clScrollLayout) ---------- */
  function bracketPager(rounds, cur) {
    const k0 = Math.max(0, rounds.findIndex(r => r.key === cur));
    const tabs = `<div class="tn-chips sub bk-tabs">${rounds.map((r, k) => `<button class="chip2 sm" data-bkgo="${k}" aria-selected="${k === k0}">${esc(r.label)}</button>`).join('')}</div>`;
    const slot = (x, k) => k ? `<div class="bk-slot">${x}</div>` : x;
    const page = (r, k) => `<div class="bk-page" data-key="${esc(r.key)}">${r.groups
      ? r.groups.map(g => `<div class="bk-g"><div class="bk-ms">${g.map(x => slot(x, k)).join('')}</div><span class="bk-line" aria-hidden="true"></span><button class="bk-arrow" data-bkgo="${k + 1}" aria-label="К следующему раунду">›</button></div>`).join('')
      : r.items.map(x => slot(x, k)).join('')}</div>`;
    return tabs + `<div class="bk-scroll" data-start="${k0}">${rounds.map(page).join('')}</div>`;
  }
  function bkInit() {
    const sc = q('#tn .bk-scroll'); if (!sc) return;
    const pages = [...sc.querySelectorAll('.bk-page')];
    // the brackets: from the middle of the first entry to the middle of the second
    pages.forEach(pg => pg.querySelectorAll('.bk-g').forEach(g => {
      const ms = g.querySelector('.bk-ms').children, line = g.querySelector('.bk-line'); if (ms.length < 2) return;
      const gb = g.getBoundingClientRect(), c = el => { const b = el.getBoundingClientRect(); return b.top + b.height / 2 - gb.top; };
      const y1 = c(ms[0]), y2 = c(ms[ms.length - 1]);
      line.style.top = y1 + 'px'; line.style.height = (y2 - y1) + 'px';
    }));
    // each slot of round k: its height in round k-1 (where the arrow points) and its own compact height
    pages.forEach((pg, k) => {
      if (!k) return;
      const prev = [...pages[k - 1].querySelectorAll('.bk-g')], slots = [...pg.querySelectorAll('.bk-slot')];
      slots.forEach((sl, i) => { sl.dataset.ah = prev[i] ? prev[i].offsetHeight : sl.offsetHeight; sl.dataset.ch = sl.firstElementChild.offsetHeight + 12; });
    });
    const layout = () => {
      const pos = sc.scrollLeft / (sc.clientWidth || 1);
      pages.forEach((pg, k) => {
        let p; if (pos >= k) p = 1; else { const raw = Math.max(0, 1 - (k - pos)), x = Math.min(1, Math.max(0, (raw - 0.35) / 0.65)); p = x * x * (3 - 2 * x); }
        pg.querySelectorAll('.bk-slot').forEach(sl => { const a = +sl.dataset.ah, ch = +sl.dataset.ch; sl.style.minHeight = (a + (ch - a) * p).toFixed(1) + 'px'; });
      });
      const idx = Math.round(pos);
      document.querySelectorAll('#tn .bk-tabs [data-bkgo]').forEach((t, i) => t.setAttribute('aria-selected', i === idx));
      if (pages[idx]) S.stgSub = pages[idx].dataset.key;
    };
    sc.scrollLeft = (+sc.dataset.start || 0) * sc.clientWidth;
    layout();
    let tick = false;
    sc.addEventListener('scroll', () => { if (tick) return; tick = true; requestAnimationFrame(() => { layout(); tick = false; }); }, { passive: true });
  }
  // the cup calendar: a block per qualification round (both matches), the league-stage tours, then each play-off round
  function cupCalPane() {
    const L = cupLeague(S.code), me = mineTeam();
    const blocks = [...L.qual.map(r => ({ k: `q${r.n}`, n: `${r.n}-й квал. раунд`, f: r.st.f, t: r.st.t, ms: r.pairs.flatMap(p => p.legs) })),
      ...L.tours.map((t, i) => ({ k: `t${i}`, n: `${L.mainName} · ${t.n}`, f: t.date, t: t.date, ms: [] })),
      ...L.po.map(r => ({ k: r.r, n: r.label, f: r.st.f, t: r.st.t, ms: r.pairs.flatMap(p => p.legs) }))];
    const curK = (blocks.find(b => TODAY <= b.t) || blocks[blocks.length - 1]).k;
    return blocks.map(b => {
      const key = `${S.code}|${b.k}`, can = b.ms.length > 0, open = can && (key in S.rd ? S.rd[key] : b.k === curK);
      const s = b.t < TODAY ? 'done' : b.f <= TODAY ? 'today' : 'next', tag = s === 'done' ? 'Завершён' : s === 'today' ? 'Идёт' : '';
      const head = `<span class="nm one"><b>${esc(b.n)}</b><small>· ${b.f === b.t ? dm(b.f) : `${dm(b.f)} — ${dm(b.t)}`}</small></span>${tag ? `<span class="tg ${s}">${tag}</span>` : ''}`;
      return `<section class="rd ${open ? 'open' : ''} ${s} ${can ? '' : 'flat'}" ${b.k === curK ? 'data-cur' : ''}>${can ? `<button class="rd-h" data-rd="${esc(key)}" aria-expanded="${open}">${head}${I.chevron}</button>` : `<div class="rd-h">${head}</div>`}
        ${open ? `<div class="rd-b">${byState(b.ms).map(m => matchHTML(m, me, true)).join('')}</div>` : ''}</section>`;
    }).join('');
  }
  function aclAuctionPane() {
    const a = aclAuction(CUR), prev = aclAuction(mAdd(CUR, -1)), days = Math.round((now() - at(a.date, '23:59')) / 864e5);
    const winners = A0 => `<div class="au-list">${A0.win.map(b => `<div class="bid win"><span class="who">${crest(b.team)}<b>${esc(b.team)}</b></span><span class="am num">${b.amount}${TKN}</span><span class="ok">${ICO.check}</span></div>`).join('')}</div>`;
    const card = (A0, label) => `<div class="au-card"><div class="lg"><span class="lg-l"><img src="${A}alliance-champions-league-avatar.webp" alt=""></span><span class="tx"><b>Alliance Champions League ${mShort(A0.month)}</b><small>${label}</small></span><button class="bids" data-bids="acl|${A0.month}">${A0.bids.length} ${plural(A0.bids.length, 'заявка', 'заявки', 'заявок')}${I.right}</button></div>${winners(A0).replace('class="au-list"', 'class="au-in"')}</div>`;
    const best = HISTORY.concat(CUR).map(aclAuction).flatMap(x => x.bids.map(b => ({ ...b, month: x.month }))).sort((x, y) => y.amount - x.amount)[0];
    return `<h3 class="tn-h first">Аукцион <small>завершился ${days} ${plural(days, 'день', 'дня', 'дней')} назад · турнир сформирован</small></h3>${card(a, 'Квалификация · 4 места')}
      <h3 class="tn-h">Победители аукциона прошлого сезона <small>${mName(prev.month)}</small></h3>${card(prev, 'Квалификация · 4 места')}
      <h3 class="tn-h">Статистика</h3><p class="tn-cap">Самая высокая заявка за всё время</p>
      <div class="au-rec"><span class="who">${crest(best.team)}<span><b>${esc(best.team)}</b><small>${mShort(best.month)}</small></span></span><span class="big num">${best.amount}</span>${TKN}</div>`;
  }

  /* ---------- table ---------- */
  const zone = i => i < 3 ? ` z${i + 1}` : '';
  function tablePane() {
    if (aggregated()) return '';
    if (S.code === 'acl') return stagePane();
    if (isCup()) return cupPane();
    const rows = standings(leagues()), me = mineTeam();
    const played = rows.some(r => r.mp);
    return `<p class="tn-swipe">${ICO.swipe}Листайте влево — победы, ничьи, поражения и xG</p>
      <div class="tb"><table><thead><tr><th class="s p">#</th><th class="s n">Команда</th><th>И</th><th>О</th><th>Мячи</th><th>В</th><th>Н</th><th>П</th><th>xG</th><th class="fm">Форма</th></tr></thead>
      <tbody>${rows.map((r, i) => `<tr class="${r.n === me ? 'me' : ''}"><td class="s p"><span class="pos${played ? zone(i) : ''}">${i + 1}</span></td><td class="s n"><span class="tm">${crest(r.n)}<b>${esc(r.n)}</b></span></td>
        <td>${r.mp}</td><td class="pts">${r.pts}</td><td>${r.gf}-${r.ga}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${fmt(r.xg, 1)}</td>
        <td class="fm"><span class="form">${r.form.slice(-5).map(f => `<i class="${f}">${{ w: 'В', d: 'Н', l: 'П' }[f]}</i>`).join('')}</span></td></tr>`).join('')}</tbody></table></div>`;
  }

  /* ---------- calendar ---------- */
  // a match is always two lines, home above away, scores on the right — as on the tournaments screen (owner's rule 2026-12-12)
  function matchHTML(m, me, dated) {
    const st = resOf(m), mine = m.home === me || m.away === me, sc = st.score;
    const time = st.s === 'live' ? `<span class="m-time live num"><i></i>${esc(st.min)}</span>`
      : st.s === 'done' ? `<span class="m-time dated num"><b>${dated ? dm(m.date) : ''}</b>${m.pens ? 'пен.' : ''}</span>`
      : dated ? `<span class="m-time dated num"><b>${dm(m.date)}</b>${esc(m.kickoff || '')}</span>` : `<span class="m-time num">${esc(m.kickoff || '')}</span>`;
    const lost = k => st.s === 'done' && sc && (sc[k] < sc[1 - k] || (sc[k] === sc[1 - k] && m.win != null && m.win !== k));
    const team = (n, k) => `<div class="m-team ${lost(k) ? 'lose' : ''}">${tcrest(n)}<span class="nm">${esc(n)}</span></div>`;
    const score = sc ? `<div class="m-sc num ${st.s}"><span class="${lost(0) ? 'lose' : ''}">${sc[0]}</span><span class="${lost(1) ? 'lose' : ''}">${sc[1]}</span>${m.pens ? `<span class="pen">${m.pens.join(':')}</span>` : ''}</div>` : '';
    return `<div class="m ${st.s} ${mine ? 'me' : ''}">${mine ? '<span class="ring" aria-hidden="true"></span>' : ''}${time}<div class="m-teams">${team(m.home, 0)}${team(m.away, 1)}</div>${score}</div>`;
  }
  // a round's matches: finished first, then live, then upcoming by kick-off; your match is never lifted to the top (owner 2026-12-12)
  const ORD = { done: 0, live: 1, sched: 2 };
  const byState = ms => ms.map((m, i) => ({ m, i, s: resOf(m).s })).sort((a, b) => (ORD[a.s] ?? 2) - (ORD[b.s] ?? 2) || (a.m.date + (a.m.kickoff || '')).localeCompare(b.m.date + (b.m.kickoff || '')) || a.i - b.i).map(x => x.m);
  // Alliance CL calendar: a block per stage, every match carries its date
  function aclCalPane() {
    const L = aclLeague(), me = mineTeam(), cur = curStage();
    const blocks = [['qual', 'Квалификация', L.qual], ['group', 'Групповой этап', L.gRounds.flatMap(r => r.matches)], ['qf', '1/4 финала', L.qf], ['sf', '1/2 финала', L.sf], ['f', 'Финал', L.fin]];
    return blocks.map(([k, n, ms]) => {
      const key = `acl|${k}`, open = key in S.rd ? S.rd[key] : k === cur, d0 = ms[0].date, d1 = ms[ms.length - 1].date;
      const s = d1 < TODAY ? 'done' : d0 <= TODAY ? 'today' : 'next', tag = s === 'done' ? 'Завершён' : s === 'today' ? 'Идёт' : '';
      return `<section class="rd ${open ? 'open' : ''} ${s}" ${k === cur ? 'data-cur' : ''}><button class="rd-h" data-rd="${key}" aria-expanded="${open}"><span class="nm one"><b>${n}</b><small>· ${d0 === d1 ? dm(d0) : `${dm(d0)} — ${dm(d1)}`}</small></span>${tag ? `<span class="tg ${s}">${tag}</span>` : ''}${I.chevron}</button>
        ${open ? `<div class="rd-b">${byState(ms).map(m => matchHTML(m, me, true)).join('')}</div>` : ''}</section>`;
    }).join('');
  }
  function calPane() {
    if (aggregated()) return '';
    if (S.code === 'acl') return aclCalPane();
    if (isCup()) return cupCalPane();
    const L = leagues(), me = mineTeam(), multi = L.length > 1;
    let rounds = L.flatMap(l => l.rounds.map(r => ({ ...r, n: multi ? `${mShort(l.rounds[0].month)} · ${r.n}` : r.n })));
    const cur = rounds.findIndex(r => r.date >= TODAY);
    const state0 = r => r.date < TODAY ? 'done' : r.date === TODAY ? 'today' : 'next';
    const list = rounds.map((r, i) => ({ r, i })).filter(({ r }) => S.cal === 'all' || (S.cal === 'next' ? r.date >= TODAY : S.cal === 'done' ? r.date <= TODAY && state0(r) !== 'next' : r.matches.some(m => m.home === me || m.away === me)));
    const chipsHTML = `<div class="tn-chips" role="tablist">${[['all', 'Все туры'], ['next', 'Предстоящие'], ['done', 'Результаты'], ...(me ? [['mine', 'Мои матчи']] : [])].map(([k, l]) => `<button class="chip2" data-cal="${k}" aria-selected="${S.cal === k}">${l}</button>`).join('')}</div>`;
    const body = list.map(({ r, i }) => {
      const key = `${S.code}|${S.period}|${i}`, open = key in S.rd ? S.rd[key] : (S.cal === 'mine' || i === (cur < 0 ? rounds.length - 1 : cur));
      const s = state0(r), mineM = me ? r.matches.find(m => m.home === me || m.away === me) : null;
      const ms = S.cal === 'mine' ? r.matches.filter(m => m === mineM) : byState(r.matches);
      const tag = s === 'done' ? 'Завершён' : s === 'today' ? 'Сегодня' : r.note ? esc(r.note) : '';
      const head = r.stage && (i === 0 || rounds[i - 1].stage !== r.stage) ? `<h3 class="tn-h stg-h">${esc(r.stage)}</h3>` : '';
      return head + `<section class="rd ${open ? 'open' : ''} ${s}" ${i === (cur < 0 ? rounds.length - 1 : cur) ? 'data-cur' : ''}><button class="rd-h" data-rd="${esc(key)}" aria-expanded="${open}"><span class="nm one"><b>${esc(r.n)}</b><small>· ${dm(r.date)}</small></span>${tag ? `<span class="tg ${s}">${tag}</span>` : ''}${I.chevron}</button>
        ${open ? `<div class="rd-b">${ms.length ? ms.map(m => matchHTML(m, me)).join('') : `<p class="tn-empty sm">${esc(r.note || 'Матчи появятся позже')}</p>`}</div>` : ''}</section>`;
    }).join('');
    return chipsHTML + (body || '<p class="tn-empty">Матчей нет</p>');
  }

  /* ---------- players ---------- */
  const PCOLS = [['mp', 'И'], ['g', 'Г'], ['a', 'П'], ['ga', 'Г+П'], ['avg', 'Оценка'], ['sal', 'Зарплата']];
  const pval = (p, k) => k === 'avg' ? ratingBadge(p.mp ? p.avg : 0, true) : k === 'base' || k === 'sal' ? fmtK(p[k]) : p[k];
  function playersTable(list, opts = {}) {
    const { cols = PCOLS, sortable = true, limit = 50, key = 'pl', pin = true } = opts;
    const shown = S.more.has(key) ? list : list.slice(0, limit);
    const meIdx = list.findIndex(p => p.me), mePinned = pin && meIdx >= shown.length;
    const head = cols.map(([k, l]) => sortable ? `<th><button data-psort="${k}" class="${S.psort.k === k ? 'on' : ''}">${S.psort.k === k ? (S.psort.d < 0 ? '↓' : '↑') : ''}${l}</button></th>` : `<th>${l}</th>`).join('');
    const row = (p, i, cls = '') => `<tr class="${p.me ? 'me' : ''} ${cls}"><td class="s p">${i + 1}</td><td class="s n"><span class="pl"><span class="av" style="--h:${hash(p.name) % 360}">${esc(p.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span><span class="who"><b>${esc(p.name)}${p.me ? ' <em>Вы</em>' : ''}</b><small>${TEAM_IMG[p.team] ? `<img src="${A}teams/${TEAM_IMG[p.team]}.webp" alt="">` : ''}${esc(p.team)}</small></span></span></td>${cols.map(([k]) => `<td class="${k === opts.hl ? 'pts' : ''}">${pval(p, k)}</td>`).join('')}</tr>`;
    return `<div class="tb pl"><table><thead><tr><th class="s p">#</th><th class="s n">Игрок</th>${head}</tr></thead><tbody>${shown.map((p, i) => row(p, i)).join('')}${mePinned ? row(list[meIdx], meIdx, 'pin') : ''}</tbody></table></div>
      ${list.length > limit ? opts.all ? `<button class="tn-more" data-pall="${opts.all}">Посмотреть всех · ${list.length}${I.right}</button>` : `<button class="tn-more" data-more="${key}">${S.more.has(key) ? 'Свернуть' : `Показать всех · ${list.length}`}${I.chevron}</button>` : ''}`;
  }
  const sortPlayers = (list, k, d) => [...list].sort((a, b) => (b[k] - a[k]) * -d || b.ga - a.ga || b.g - a.g || a.name.localeCompare(b.name));
  function playersPane() {
    if (aggregated()) return '';
    const me = mineTeam();
    let list = players(leagues());
    if (S.pf === 'mine' && me) list = list.filter(p => p.team === me);
    if (S.pf === 'team' && S.pteam) list = list.filter(p => p.team === S.pteam);
    list = sortPlayers(list, S.psort.k, S.psort.d);
    const chipsHTML = `<div class="tn-chips">${[['all', 'Все игроки'], ...(me ? [['mine', 'Моя команда']] : [])].map(([k, l]) => `<button class="chip2" data-pf="${k}" aria-selected="${S.pf === k}">${l}</button>`).join('')}
      <button class="chip2 dd2" data-dd="team" aria-selected="${S.pf === 'team'}">${S.pf === 'team' && S.pteam ? esc(S.pteam) : 'Команда'}${ICO.caret}</button></div>`;
    return chipsHTML + `<p class="tn-swipe">${ICO.swipe}Листайте влево — средняя оценка и зарплаты игроков</p>` + playersTable(list, { hl: S.psort.k });
  }

  /* ---------- auction: team slots (BofP Series, BofP and Alliance cups) ---------- */
  const MY_TOKENS = 129;
  const lastDay = m => addDays(`${mAdd(m, 1)}-01`, -1);
  // bidders come from the lower leagues of the same alliance; the price climbs by 5 tokens
  const slotAuction = (color, side, month) => memo(`auc|${color}|${side}|${month}`, () => {
    const r = rng(`auc${color}${side}${month}`), date = lastDay(month);
    const pool = [...b5League(color, side, 2, month).teams.map(n => [n, 2]), ...b5League(color, side, 3, month).teams.map(n => [n, 3])];
    const bidders = [];
    while (bidders.length < 3 + Math.floor(r() * 3)) { const x = pool.splice(Math.floor(r() * pool.length), 1)[0]; bidders.push(x); }
    const n = 18 + Math.floor(r() * 26), start = 40 + Math.floor(r() * 30) * 5, bids = [];
    let mins = 10 * 60 + Math.floor(r() * 120), prev = -1;
    for (let i = 0; i < n; i++) {
      let k = Math.floor(r() * bidders.length); if (k === prev) k = (k + 1) % bidders.length; prev = k;
      mins += 3 + Math.floor(r() * 25);
      bids.push({ team: bidders[k][0], liga: bidders[k][1], amount: start + i * 5, time: `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`, date });
    }
    bids.reverse();
    return { date, bids, win: bids[0], month };
  });
  const bidRow = (b, ok) => `<div class="bid ${ok ? 'win' : ''}"><span class="dt num">${dayShort(b.date)}</span><span class="who">${crest(b.team)}<b>${esc(b.team)}</b><small>· Лига ${b.liga}</small></span><span class="am num">${b.amount}${TKN}</span>${ok ? `<span class="ok">${ICO.check}</span>` : '<span class="ok"></span>'}</div>`;
  // BIG 5 auction: when the next one runs, last month's winner (unfolds to every bid), then the records
  const B5_MOST_COUPONS = 505; // the most coupons held by one team across all sides and alliances (owner's figure)
  function teamAuctionB5() {
    const color = S.color, side = S.side, month = SEASONS[S.period] ? CUR : S.period;
    const cur = month === CUR, a = slotAuction(color, side, month), prevA = cur ? slotAuction(color, side, mAdd(month, -1)) : a;
    const start = at(a.date, '00:00'), end = at(a.date, '23:59'), started = now() >= start;
    const when = d => new Date(d).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).replace(' в ', ', ');
    let body = '';
    if (cur) body += `<div class="au-when"><p>Аукцион начнётся <b>${when(start)}</b></p><p>Аукцион закончится <b>${when(end)}</b></p></div>
      ${started && end > now() ? `<p class="au-cd">Аукцион идёт · до конца <span class="left num" data-left="${end}">${fmtLeft(end - now())}</span></p>` : !started ? `<p class="au-cd">Аукцион начнётся через <span class="left num" data-left="${start}">${fmtLeft(start - now())}</span></p>` : ''}
      <div class="au-card"><div class="lg"><span class="lg-l"><img src="${A}${B5(color).img}-logo.webp" alt=""></span><b>BIG 5 · Лига 1</b><span class="nb">${started ? `${a.bids.length} ${plural(a.bids.length, 'ставка', 'ставки', 'ставок')}` : 'Нет заявок'}</span></div>${started ? bidRow(a.win, end < now()) : '<div class="au-free">Доступно</div>'}</div>`;
    const open = S.auOpen === prevA.month;
    body += `<h3 class="tn-h">${cur ? 'Победитель прошлого аукциона' : 'Победитель аукциона'} <small>${mName(prevA.month)}</small></h3>
      <div class="au-card ${open ? 'open' : ''}"><button class="au-win" data-auopen="${prevA.month}" aria-expanded="${open}">${bidRow(prevA.win, true)}<span class="cv">${I.chevron}</span></button>
        ${open ? `<div class="au-all"><p class="tn-cap">Все ставки · ${prevA.bids.length}</p>${prevA.bids.slice(1).map(x => bidRow(x, false)).join('')}</div>` : ''}
        <button class="bids au-n" data-bids="${color}|${side}|${prevA.month}">${prevA.bids.length} ${plural(prevA.bids.length, 'ставка', 'ставки', 'ставок')}${I.right}</button></div>`;
    // records: this alliance and side, then every alliance and side
    const here = HISTORY.map(m => slotAuction(color, side, m)).reduce((x, y) => y.win.amount > x.win.amount ? y : x);
    const all = COLORS.flatMap(([c]) => SIDES.flatMap(([sd]) => HISTORY.map(m => ({ c, sd, A0: slotAuction(c, sd, m) })))).reduce((x, y) => y.A0.win.amount > x.A0.win.amount ? y : x);
    const rich = b5League(COLORS[hash('coupons') % 4][0], SIDES[hash('coupons') % 2][0], 1, CUR).teams[hash('coupons') % 20];
    const rec = (team, note, amount) => `<div class="au-rec"><span class="who">${crest(team)}<span><b>${esc(team)}</b><small>${note}</small></span></span><span class="big num">${amount}</span>${TKN}</div>`;
    body += `<h3 class="tn-h">Самая крупная ставка <small>${colorRu(color)} · ${sideRu(side)}</small></h3>${rec(here.win.team, `Лига ${here.win.liga} · ${mShort(here.month)}`, here.win.amount)}
      <h3 class="tn-h">Самая крупная ставка <small>все альянсы и стороны света</small></h3>${rec(all.A0.win.team, `${colorRu(all.c)} · ${sideRu(all.sd)} · ${mShort(all.A0.month)}`, all.A0.win.amount)}
      <h3 class="tn-h">Больше всего купонов <small>все альянсы и стороны света</small></h3>${rec(rich, 'на счету команды', B5_MOST_COUPONS)}`;
    return body;
  }
  // BofP / Alliance cups: places in a stage are sold at an auction (stage flagged `auction`)
  function teamAuctionCup() {
    if (S.code === 'acl') return aclAuctionPane();
    const d = desc(), st = (d.stages || []).find(s => s.auction);
    if (!st) return `<div class="au-next"><span class="ic">${I.gavel}</span><div><b>Аукционов в турнире пока нет</b><small>Расписание аукционов появится вместе с календарём следующего этапа</small></div></div>`;
    const places = +((/(\d+)\s+мест/.exec(st.ms.join(' ')) || [])[1] || 4);
    const r = rng('cupauc' + d.id), teams = pick(BOFP_TEAMS.map(x => x.name), 'cupauc' + d.id, 12, ME.team);
    const bids = teams.map((t, i) => ({ team: t, liga: 1 + Math.floor(r() * 3), amount: 60 + Math.floor(r() * 50) * 5, date: st.f, time: '' })).sort((a, b) => b.amount - a.amount);
    const done = at(st.t, '23:59') < now();
    const head = `<h3 class="tn-h first">${esc(st.n)} <small>${places} ${plural(places, 'место', 'места', 'мест')}</small></h3>`;
    if (!done) return head + `<div class="au-next"><span class="ic">${I.gavel}</span><div><b>${dayLong(st.f)}</b><small>${esc(st.ms.join('. '))}</small></div><span class="left num" data-left="${at(st.f, '00:00')}">${fmtLeft(at(st.f, '00:00') - now())}</span></div>`;
    return head + `<h3 class="tn-h">Выигравшие ставки <i class="cnt">${places}</i></h3><div class="au-list">${bids.slice(0, places).map(b => bidRow(b, true)).join('')}</div>
      <h3 class="tn-h">Перебитые ставки <i class="cnt">${bids.length - places}</i></h3><div class="au-list">${bids.slice(places).map(b => bidRow(b, false)).join('')}</div>`;
  }

  /* ---------- rating & auction: individual tournaments (fan clubs, national teams, UEFA cups) ---------- */
  // every round the squad slots of a fan club are sold to its members; 5 winners make the line-up
  const SLOTS = 5;
  const squadAuction = (team, round) => memo(`sq|${team}|${round.n}`, () => {
    const r = rng(`sq${team}${round.n}`), people = Array.from({ length: 9 }, (_, i) => { const p = roster(team + ' фан-клуб')[i % 5]; return i < 5 ? p.name : `${FN_M[Math.floor(r() * FN_M.length)]} ${LN[Math.floor(r() * LN.length)]}`; });
    if (team === realLeague(S.code).mine && !people.includes(ME_NAME)) people[3] = ME_NAME;
    const bids = [];
    let t = 16 * 60 + Math.floor(r() * 60);
    for (let i = 0; i < 24 + Math.floor(r() * 8); i++) { t += Math.floor(r() * 5); bids.push({ who: people[Math.floor(r() * people.length)], amount: Math.round((20 + r() * 110) * 10) * 100, time: `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}` }); }
    bids.sort((a, b) => b.amount - a.amount);
    const seen = new Set(), win = [];
    for (const b of bids) if (!seen.has(b.who) && win.length < SLOTS) { seen.add(b.who); win.push(b); }
    return { win, beaten: bids.filter(b => !win.includes(b)), end: at(addDays(round.date, -1), '21:00') };
  });
  const ago = ms => { const h = Math.round(ms / 36e5); return h < 24 ? `${Math.max(1, h)} ${plural(Math.max(1, h), 'час', 'часа', 'часов')} назад` : `${Math.round(h / 24)} ${plural(Math.round(h / 24), 'день', 'дня', 'дней')} назад`; };
  // rating on the left, auction on the right; a yellow dot where something concerns you
  const RT_SQUAD = 11;
  const BID_ICO = '<svg class="bid-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" role="img" aria-label="Ставка на аукционе ещё актуальна"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5V14a2 2 0 0 0 0-4z"/><path d="m8.5 12 2.2 2.2 4.8-4.7"/></svg>';
  function fanTable(team, round) {
    const me = realLeague(S.code).mine, ppl = roster(team + ' фан-клуб').concat(roster(team + ' резерв')).map(p => ({ name: p.name, me: false }));
    if (me === team) ppl.splice(7, 0, { name: ME_NAME, me: true });
    // the green ticket: the player has a bid in this round's auction and it still stands (owner 2026-12-13)
    const a = squadAuction(team, round), open = a.end > now(), standing = new Set(open ? a.win.map(b => b.who) : []);
    return ppl.map(p => ({ ...p, pts: p.me ? 227 : 120 + hash(p.name + team + 'rt') % 320 })).sort((x, y) => y.pts - x.pts)
      .map((p, i) => ({ ...p, i, bid: standing.has(p.name) }));
  }
  function individualAuction() {
    const L = realLeague(S.code), me = L.mine;
    const near = L.rounds.filter(r => r.matches.length && r.date <= addDays(TODAY, 7)).slice(-6).reverse();
    const round = near.length ? near[Math.min(S.aucRound, near.length - 1)] : null, team = me || L.teams[0];
    const a = round ? squadAuction(team, round) : null, dotAuc = !!a && a.beaten.some(b => b.who === ME_NAME), dotRt = false;
    const sub = `<div class="seg tn-sub" role="tablist">${[['rating', 'Рейтинг', dotRt], ['auction', 'Аукцион', dotAuc]].map(([k, l, dot]) => `<button role="tab" data-asub="${k}" aria-selected="${S.aucSub === k}">${l}${dot ? '<i class="ydot" aria-label="есть новости для вас"></i>' : ''}</button>`).join('')}</div>`;
    if (!round) return sub + '<p class="tn-empty">Туров пока не было</p>';
    const chipsHTML = `<div class="tn-chips">${near.map((r, i) => `<button class="chip2" data-around="${i}" aria-selected="${i === Math.min(S.aucRound, near.length - 1)}">${esc(r.n)}</button>`).join('')}</div>`;
    if (S.aucSub === 'rating') {
      // the round's match of the club (as everywhere: two lines; a tap opens the match), then the club's rating
      const m = round.matches.find(x => x.home === team || x.away === team) || round.matches[0], c = REAL.competitions[S.code] || {};
      const card = `<button class="rt-match" data-tmatch="${esc(m.id || '')}"><span class="rt-mh"><span>${esc(c.name || '')}</span><span class="num">${dm(m.date)}, ${esc(m.kickoff || '')}</span></span>${matchHTML(m, team, false)}</button>`;
      const rows = fanTable(team, round);
      const row = p => `<div class="rtg-r ${p.me ? 'me' : ''} ${p.i < RT_SQUAD ? 'in' : ''}" data-rpts="${esc(p.name)}" role="button" tabindex="0" aria-label="Как заработаны очки: ${esc(p.name)}">
        <span class="p num">${p.bid ? BID_ICO : p.i + 1}</span><span class="who" data-rprof data-prof="${esc(p.name)}"><span class="av" style="--h:${hash(p.name) % 360}">${esc(p.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span><b>${esc(p.name)}${p.me ? ' <em>Вы</em>' : ''}</b></span><span class="pt num">${p.pts}</span></div>`;
      return sub + chipsHTML + card + `<div class="rtg-h"><span>#</span><span>Игрок</span><span>Очки</span></div><div class="rtg">${rows.map(row).join('')}</div>`;
    }
    const done = a.end < now();
    const all = L.teams.map(t => ({ t, b: squadAuction(t, round).win[0] })).sort((x, y) => y.b.amount - x.b.amount)[0];
    const row = (b, ok) => `<div class="bid ${ok ? 'win' : ''} ${b.who === ME_NAME ? 'me' : ''}"><span class="dt num">${b.time}</span><span class="who"><span class="av" style="--h:${hash(b.who) % 360}">${esc(b.who.split(' ').map(w => w[0]).join('').slice(0, 2))}</span><b>${esc(b.who)}</b></span><span class="am num">${fmtK(b.amount)}${COIN}</span>${ok ? `<span class="ok">${ICO.check}</span>` : '<span class="ok"></span>'}</div>`;
    return sub + chipsHTML + `<h3 class="tn-h">Аукцион <small>${done ? `завершён ${ago(now() - a.end)}` : `идёт · до конца ${fmtLeft(a.end - now())}`}</small></h3>
      <div class="au-top"><span class="who">${crest(team)}<span><b>${esc(a.win[0].who)}</b><small>${esc(team)} · крупнейшая ставка в ${me ? 'Вашей команде' : 'команде'}</small></span></span><span class="big num">${fmtK(a.win[0].amount)}</span>${COIN}</div>
      <h3 class="tn-h">Выигравшие ставки <i class="cnt">${a.win.length}</i></h3><div class="au-list">${a.win.map(b => row(b, true)).join('')}</div>
      <h3 class="tn-h">Перебитые ставки <i class="cnt">${a.beaten.length}</i></h3><div class="au-list">${a.beaten.map(b => row(b, false)).join('')}</div>
      <h3 class="tn-h">Самая крупная ставка турнира</h3>
      <div class="au-rec"><span class="who">${crest(all.t)}<span><b>${esc(all.b.who)}</b><small>${esc(all.t)} · ${esc(round.n)}</small></span></span><span class="big num">${fmtK(all.b.amount)}</span>${COIN}</div>`;
  }
  // how a player earned the points: by day, every match and coupon with its points
  function pointsScreen(name) {
    const L = realLeague(S.code), team = L.mine || L.teams[0], me = name === ME_NAME, total = me ? 227 : 120 + hash(name + team + 'rt') % 320;
    const pool = Object.entries(REAL.days).flatMap(([d, ms]) => ms.map(m => ({ ...m, date: m.date || d }))).filter(m => m.date <= TODAY);
    const days = Array.from({ length: 5 }, (_, k) => addDays(TODAY, -k));
    const pl = n => `${n} ${plural(n, 'очко', 'очка', 'очков')}`;
    const r = rng('pts' + name + S.code);
    const blocks = days.map(d => {
      const items = [];
      if (r() < 0.5) items.push({ kind: 'coupon', t: `${d} 15:42`, n: 200 + Math.floor(r() * 30), lvl: 1 + Math.floor(r() * 3), p: Math.floor(r() * 3) });
      const ms = pool.filter(m => m.date === d); for (let i = 0; i < Math.min(4, ms.length); i++) items.push({ kind: 'match', m: ms[(hash(name + d) + i) % ms.length], c: null, p: r() < 0.25 ? 1 + Math.floor(r() * 3) : 0 });
      return { d, items, sum: items.reduce((x, y) => x + y.p, 0) };
    }).filter(b => b.items.length);
    const dayLongN = d => new Date(d + 'T12:00:00Z').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    const item = x => x.kind === 'coupon'
      ? `<div class="pts-c"><div class="pts-ch"><span>Лесенка прогнозов</span><span class="num">${dm(x.t.slice(0, 10))}, ${x.t.slice(11)}</span></div><div class="pts-cb"><span class="tx"><b>Купон №${x.n}</b><small>Уровень ${x.lvl}</small></span><span class="pts-p num"><b>${x.p}</b><small>${plural(x.p, 'очко', 'очка', 'очков')}</small></span></div></div>`
      : `<button class="pts-c" data-tmatch="${esc(x.m.id || '')}"><div class="pts-ch"><span>${esc(x.c || (REAL.competitions[x.m.comp] || {}).name || '')}</span><span class="num">${dm(x.m.date)}, ${esc(x.m.kickoff || '')}</span></div><div class="pts-cb">${matchHTML(x.m, null, false)}<span class="pts-p num"><b>${x.p}</b><small>${plural(x.p, 'очко', 'очка', 'очков')}</small></span></div></button>`;
    q('#tnPts').innerHTML = `<div class="tn-bar"><button class="ib" data-ptsback aria-label="Назад">${ICO.back}</button><span class="ttl pts-t"><b>${esc(me ? 'Вы' : name)}</b><small>${esc(desc().name)}</small></span>${meBar()}</div>
      <div class="pts-sc"><div class="pts-all"><span>За всё время</span><b class="num">${pl(total)}</b></div>
      ${blocks.map(b => `<div class="pts-d"><b>${dayLongN(b.d)}</b><span>${pl(b.sum)}</span></div>${b.items.map(item).join('')}`).join('')}</div>`;
    q('#tnPts').hidden = false;
  }
  function fanRating() {
    const L = realLeague(S.code), me = L.mine, team = me || L.teams[0], ppl = roster(team + ' фан-клуб').concat(roster(team + ' резерв')).map(p => ({ ...p, me: false, pts: 0 }));
    if (me) ppl[6] = { name: ME_NAME, me: true };
    const list = ppl.map(p => ({ ...p, pts: 400 + hash(p.name + team + 'rt') % 900, mp: 4 + hash(p.name + 'mp') % 12 })).sort((a, b) => b.pts - a.pts);
    return `<p class="tn-cap">${me ? `Рейтинг фан-клуба «${esc(team)}»` : `Рейтинг фан-клуба «${esc(team)}» · Ваш фан-клуб в турнире не участвует`}. Первые ${SLOTS} — в составе на тур без аукциона</p>
      <div class="rt">${list.map((p, i) => `<div class="rt-r ${p.me ? 'me' : ''} ${i < SLOTS ? 'in' : ''}"><span class="p num">${i + 1}</span><span class="av" style="--h:${hash(p.name) % 360}">${esc(p.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span><b>${esc(p.name)}${p.me ? ' <em>Вы</em>' : ''}</b><span class="mp num">${p.mp} ${plural(p.mp, 'тур', 'тура', 'туров')}</span><span class="pt num">${fmt(p.pts)}</span></div>`).join('')}</div>`;
  }
  // (owner 2026-12-15) a running auction in its last 24 hours: an animated gavel and a countdown on the tab itself
  function aucLive() {
    const n = now();
    let start = -Infinity, end = null;
    try {
      if (isB5()) { const m = MINE5(), a = slotAuction(S.color === 'all' ? m.color : S.color, S.side === 'all' ? m.mine.side : S.side, CUR); start = at(a.date, '00:00'); end = at(a.date, '23:59'); }
      else if (S.kind === 'bofp') { if (S.code === 'acl') return null; const st = (desc().stages || []).find(x => x.auction); if (!st) return null; start = at(st.f, '00:00'); end = at(st.t, '23:59'); }
      else { const L = realLeague(S.code), r = L.rounds.find(x => x.matches.length && x.date > TODAY); if (!r) return null; end = squadAuction(L.mine || L.teams[0], r).end; }
    } catch (e) { return null; }
    return end && n >= start && end > n && end - n <= 864e5 ? end : null;
  }
  const aucBadge = () => { const e = aucLive(); return e ? `<span class="tn-aucd"><span class="gv">${I.gavel}</span><span class="num" data-left="${e}">${fmtLeft(e - now())}</span></span>` : ''; };
  function auctionPane() {
    if (isB5()) return teamAuctionB5();
    return S.kind === 'bofp' ? teamAuctionCup() : individualAuction();
  }

  /* ---------- rules & rating: every stage's rules live here, nowhere else ---------- */
  function rulesHTML(hl) {
    const d = desc(), st = d.stages || [], cur = st.findIndex(x => TODAY >= x.f && TODAY <= x.t);
    const dates = x => x.f === x.t ? dayLong(x.f) : `${dayShort(x.f)} — ${dayShort(x.t)}`;
    return `<div class="ru">${st.map((x, i) => `<section class="ru-st ${i === hl ? 'hl' : ''} ${i === cur ? 'cur' : ''}" data-ru="${i}">
      <div class="ru-h"><b>${esc(x.n)}</b>${i === cur ? '<span class="now">сейчас</span>' : ''}<small class="num">${dates(x)}</small></div>
      ${x.ms && x.ms.length ? `<ul>${x.ms.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</section>`).join('') || '<p class="tn-empty sm">Правила появятся вместе с календарём</p>'}</div>`;
  }
  // the alliance rating decides who gets the places; its top shows here and opens in full
  function allianceTop() {
    const ar = window.AR; if (!ar || !ar.data) return '';
    const m = ar.S && ar.S.month, key = m && ar.data[0].month[m] ? m : Object.keys(ar.data[0].month)[0];
    const list = [...ar.data].sort((a, b) => b.month[key].rating - a.month[key].rating).slice(0, 8);
    return `<p class="tn-cap">Рейтинг альянсов · ${esc(key)}</p><div class="au-list">${list.map((a, i) => `<div class="ru-al"><span class="p num">${i + 1}</span><b class="cd" style="color:${a.color}">${a.conf.toUpperCase()}</b><span class="nm">${esc(a.name)}</span><span class="pt num">${a.month[key].rating.toFixed(3)}</span></div>`).join('')}</div>
      <button class="tn-more" data-ropen>Весь рейтинг альянсов${I.right}</button>`;
  }
  function rulesPane() {
    const real = !isB5() && S.kind === 'real';
    return `<h3 class="tn-h first">Правила</h3>${rulesHTML(-1)}<h3 class="tn-h">Рейтинг</h3>${real ? fanRating() : allianceTop()}`;
  }
  function toRules(i) {
    delete state.stage['tn-' + desc().id];
    S.tab = 'rules'; render(true);
    const sc = q('#tnScroll'), el = q(`#tn .ru-st[data-ru="${i}"]`), tb = q('.tn-tabs');
    if (sc && el && tb) sc.scrollTop = sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - tb.offsetHeight - 10;
    if (el) { el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 1600); }
    SNAP.last = sc ? sc.scrollTop : 0;
  }
  function rulesSheet(i) {
    sheet(`<h3 class="sh-t">Правила · ${esc(desc().name)}</h3><div class="sh-sc">${rulesHTML(i)}</div>`, true);
    const el = q(`#tnSheet [data-ru="${i}"]`), sc = q('#tnSheet .sh-sc');
    if (el && sc) sc.scrollTop = Math.max(0, el.offsetTop - sc.offsetTop - 8);
  }

  /* ---------- summary ---------- */
  const champOf = L => standings([L])[0];
  function holder() {
    // a finished month (or season) crowns its leader; the current month shows the reigning champion
    if (isB5()) {
      const prev = S.period === CUR ? mAdd(CUR, -1) : S.period;
      return b5Sel().map(({ side, color }) => {
        const liga = aggregated() ? 1 : S.liga, ls = monthsOf(prev).map(m => b5League(color, side, liga, m));
        const top = standings(ls)[0], best = sortPlayers(players(monthsOf(S.period).map(m => b5League(color, side, liga, m))), 'ga', -1)[0];
        return { side, color, team: top.n, pts: top.pts, best, when: S.period === CUR ? `Чемпион · ${mName(prev)}` : SEASONS[S.period] ? (S.period === 'S2425' ? 'Лидер сезона' : 'Чемпион сезона') : `Чемпион · ${mName(prev)}` };
      });
    }
    const L = leagues(), teams = L[0].teams, ex = teams[hash(S.code + 'champ') % teams.length];
    return [{ team: ex, when: S.kind === 'bofp' ? `Действующий чемпион · ${mName(mAdd(CUR, -1))}` : 'Действующий чемпион · сезон 2023/24', best: sortPlayers(players(L), 'ga', -1)[0] }];
  }
  function board(title, k, list, cols, hl) {
    return `<section class="tn-board"><h3 class="tn-h">${title}</h3>${playersTable(sortPlayers(list, k, -1), { cols, sortable: false, limit: 5, key: 'b' + k, pin: false, hl, all: k })}</section>`;
  }
  function sumPane() {
    const hs = holder(), many = hs.length > 1;
    const top = `<div class="tn-tops ${many ? 'many' : ''}">${hs.map(h => `<div class="top-c">${h.color ? `<span class="al" style="--c:${COLORS.find(c => c[0] === h.color)[2]}">${colorRu(h.color)} · ${sideRu(h.side)}</span>` : ''}
        <div class="tc">${crest(h.team)}<span><small>${h.when}</small><b>${esc(h.team)}</b></span>${I.trophy}</div>
        ${h.best ? `<div class="tc pl"><span class="av" style="--h:${hash(h.best.name) % 360}">${esc(h.best.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span><span><small>Лучший игрок · гол+пас</small><b>${esc(h.best.name)}</b><em>${esc(h.best.team)}</em></span><span class="ga num">${h.best.ga}<small>${h.best.g}+${h.best.a}</small></span></div>` : ''}</div>`).join('')}</div>`;
    // champions of the finished months (BIG 5) or seasons, and the most decorated team
    let champs = '', titles = '';
    if (isB5()) {
      const sel = b5Sel(), liga = aggregated() ? 1 : S.liga;
      const rows = HISTORY.map(m => ({ m, list: sel.map(({ side, color }) => ({ side, color, team: champOf(b5League(color, side, liga, m)).n })) }));
      const count = new Map(); rows.forEach(r => r.list.forEach(x => count.set(x.team, (count.get(x.team) || 0) + 1)));
      const most = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, many ? 5 : 3);
      titles = `<div class="tn-titles">${most.map(([t, n], i) => `<div class="tt ${i ? '' : 'gold'}">${crest(t)}<b>${esc(t)}</b><span class="num">${n} ${plural(n, 'титул', 'титула', 'титулов')}</span></div>`).join('')}</div>`;
      champs = many ? [] : rows.map(r => [mName(r.m), r.list[0].team]);
    } else {
      // BofP cups are played every month, leagues once a season
      const teams = leagues()[0].teams.filter(t => !isPh(t)), periods = S.kind === 'bofp' ? HISTORY.map(mName) : ['2023/24', '2022/23', '2021/22', '2020/21', '2019/20', '2018/19'].map(s => `Сезон ${s}`);
      const rows = periods.map((s, i) => ({ s, team: teams[(hash(S.code + 'champ' + (i ? s : '')) % teams.length)] }));
      rows[0].team = hs[0].team;
      const count = new Map(); rows.forEach(r => count.set(r.team, (count.get(r.team) || 0) + 1));
      titles = `<div class="tn-titles">${[...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, n], i) => `<div class="tt ${i ? '' : 'gold'}">${crest(t)}<b>${esc(t)}</b><span class="num">${n} ${plural(n, 'титул', 'титула', 'титулов')}</span></div>`).join('')}</div>`;
      champs = rows.map(r => [r.s, r.team]);
    }
    const ps = players(leagues());
    const base = [['mp', 'И'], ['g', 'Г'], ['a', 'П'], ['ga', 'Г+П']];
    LAST_CHAMPS = champs;
    const champRow = ([p, t]) => `<div class="ch"><span class="m">${esc(p)}</span><span class="who">${crest(t)}<b>${esc(t)}</b></span>${I.trophy}</div>`;
    return top + `<h3 class="tn-h">Наибольшее число титулов</h3>${titles}`
      + (champs.length ? `<h3 class="tn-h">Все чемпионы</h3><div class="au-list">${champs.slice(0, 3).map(champRow).join('')}</div>${champs.length > 3 ? `<button class="tn-more" data-champs>Все чемпионы · ${champs.length}${I.right}</button>` : ''}` : '')
      + board('Лучшие бомбардиры', 'g', ps, base, 'g') + board('Лучшие ассистенты', 'a', ps, base, 'a') + board('Гол + пас', 'ga', ps, base, 'ga')
      + board('Лучшая средняя оценка', 'avg', ps.filter(p => p.mp >= 3), [['mp', 'И'], ['ga', 'Г+П'], ['avg', 'Оценка']], 'avg')
      + board('Наибольшие зарплаты', 'sal', ps, [['mp', 'И'], ['sal', 'Зарплата']], 'sal');
  }
  let LAST_CHAMPS = [];
  // full lists open in a sheet: champions, and players sortable by any column
  function champsSheet() {
    sheet(`<h3 class="sh-t">Все чемпионы</h3><div class="sh-sc"><div class="au-list">${LAST_CHAMPS.map(([p, t]) => `<div class="ch"><span class="m">${esc(p)}</span><span class="who">${crest(t)}<b>${esc(t)}</b></span>${I.trophy}</div>`).join('')}</div></div>`, true);
  }
  const ALL_TITLES = { g: 'Лучшие бомбардиры', a: 'Лучшие ассистенты', ga: 'Гол + пас', avg: 'Лучшая средняя оценка', sal: 'Наибольшие зарплаты' };
  function allSheet(k) {
    S.allK = k; if (!S.msort || S.msort.from !== k) S.msort = { k, d: -1, from: k };
    let ps = players(leagues()); if (k === 'avg') ps = ps.filter(p => p.mp >= 3);
    const cols = [['mp', 'И'], ['g', 'Г'], ['a', 'П'], ['ga', 'Г+П'], ['avg', 'Оценка'], ['sal', 'Зарплата']];
    const list = sortPlayers(ps, S.msort.k, S.msort.d);
    const head = cols.map(([c, l]) => `<th><button data-msort="${c}" class="${S.msort.k === c ? 'on' : ''}">${S.msort.k === c ? (S.msort.d < 0 ? '↓' : '↑') : ''}${l}</button></th>`).join('');
    const sc = q('#tnSheet .sh-sc'), top = sc ? sc.scrollTop : 0;
    sheet(`<h3 class="sh-t">Игроки турнира</h3><p class="tn-cap c">${list.length} ${plural(list.length, 'игрок', 'игрока', 'игроков')} · нажмите на столбец, чтобы отсортировать</p><div class="sh-sc"><div class="tb pl"><table><thead><tr><th class="s p">#</th><th class="s n">Игрок</th>${head}</tr></thead><tbody>
      ${list.map((p, i) => `<tr class="${p.me ? 'me' : ''}"><td class="s p">${i + 1}</td><td class="s n"><span class="pl"><span class="av" style="--h:${hash(p.name) % 360}">${esc(p.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span><span class="who"><b>${esc(p.name)}${p.me ? ' <em>Вы</em>' : ''}</b><small>${esc(p.team)}</small></span></span></td>${cols.map(([c]) => `<td class="${c === S.msort.k ? 'pts' : ''}">${pval(p, c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`, true);
    if (q('#tnSheet .sh-sc')) q('#tnSheet .sh-sc').scrollTop = top;
  }

  /* ---------- shell ---------- */
  function pane() {
    if (aggregated() && S.tab !== 'sum') { S.side = S.side === 'all' ? MINE5().mine.side : S.side; S.color = S.color === 'all' ? MINE5().color : S.color; }
    return { table: tablePane, cal: calPane, players: playersPane, auction: auctionPane, sum: sumPane, rules: rulesPane }[S.tab]();
  }
  function render(keep) {
    const root = q('#tn'), sc = q('#tnScroll'), heroH = sc ? q('.tn-hero').offsetHeight : 0, stuck = sc && sc.scrollTop >= heroH, top = sc ? sc.scrollTop : 0;
    const body = pane(), d = desc();
    const tokens = S.tab === 'auction' && (isB5() || S.kind === 'bofp') ? `<span class="balance glass num tk" aria-label="Купоны: ${MY_TOKENS}"><span>${MY_TOKENS}</span>${TKN}</span>` : '';
    root.innerHTML = `<div class="tn-bar"><button class="ib" data-tback aria-label="Назад">${ICO.back}</button><span class="ttl"><b>${esc(d.name)}</b></span>
      <span class="tn-bal">${tokens}<span class="balance glass num" aria-label="Баланс: 10 474 725 монет"><span>10,4 М</span><img src="${A}buffs/coin.webp" alt=""></span><button class="icon-btn avatar" data-tprof aria-label="Профиль">${AVATAR}</button></span></div>
      <div class="tn-scroll" id="tnScroll">${hero()}
        <nav class="tn-tabs" role="tablist">${TABS().map(([k, l]) => `<button role="tab" data-ttab="${k}" aria-selected="${S.tab === k}">${l}${k === 'auction' ? aucBadge() : ''}</button>`).join('')}</nav>
        <div class="tn-pane">${body}</div></div>`;
    const n = q('#tnScroll');
    if (keep) n.scrollTop = stuck ? Math.max(q('.tn-hero').offsetHeight, top) : top;
    SNAP.last = n.scrollTop; onScroll(); bkInit();
    const tabs = q('.tn-tabs [aria-selected="true"]'); if (tabs) tabs.scrollIntoView({ block: 'nearest', inline: 'center' });
    // a running auction's last day: its tab with the gavel and the countdown comes into view
    const au = q('.tn-tabs .tn-aucd'); if (au && S.tab !== 'auction' && !keep) { const nav = q('.tn-tabs'), bt = au.closest('button'); nav.scrollLeft = Math.max(0, bt.offsetLeft + bt.offsetWidth - nav.clientWidth + 16); }
  }
  const SNAP = { last: 0 }; // the last scroll position seen by the hero snap; a redraw resets it
  function onScroll() { const sc = q('#tnScroll'), h = q('.tn-hero'); if (sc && h) q('#tn').classList.toggle('stuck', sc.scrollTop > h.offsetHeight - 10); }

  /* ---------- sheets: dropdowns and bid history ---------- */
  function sheet(html, tall) { q('#tnSheet').classList.toggle('tall', !!tall); q('#tnSheet').innerHTML = `<span class="grab"></span>${html}`; q('#tnSheet').classList.add('show'); q('#tnScrim').classList.add('show'); }
  function closeSheet() { q('#tnSheet').classList.remove('show'); q('#tnScrim').classList.remove('show'); S.sheet = null; }
  function dropdown(kind) {
    S.sheet = kind;
    let items = [], title = '';
    if (kind === 'liga') { title = 'Лига'; const m = MINE5().mine; items = LIGAS.map(l => [l, `Лига ${l}`, S.color === MINE5().color && S.side === m.side && m.liga === l ? 'Ваша лига' : '']); }
    if (kind === 'period') { title = 'Период'; items = isB5() ? [[CUR, mName(CUR), 'Текущий месяц'], ...HISTORY.slice(0, 4).map(m => [m, mName(m), '']), ['S2425', SEASONS.S2425.n, 'Все месяцы сезона'], ['S2324', SEASONS.S2324.n, 'Архив']] : S.kind === 'bofp' ? [[CUR, mName(CUR), 'Текущий месяц'], ...HISTORY.slice(0, 4).map(m => [m, mName(m), 'Архив'])] : [['S2425', 'Сезон 2024/25', 'Текущий'], ['S2324', 'Сезон 2023/24', 'Архив']]; }
    if (kind === 'team') { title = 'Команда'; items = leagues()[0].teams.map(t => [t, t, t === mineTeam() ? 'Ваша команда' : '']); }
    const cur = kind === 'liga' ? S.liga : kind === 'period' ? S.period : S.pteam;
    sheet(`<h3 class="sh-t">${title}</h3><div class="sh-l" role="listbox">${items.map(([k, l, note]) => `<button role="option" data-opt="${esc(k)}" aria-selected="${String(k) === String(cur)}">${kind === 'team' ? crest(k) : ''}<span>${esc(l)}${note ? `<small>${note}</small>` : ''}</span>${String(k) === String(cur) ? ICO.check : ''}</button>`).join('')}</div>`);
  }
  const PER_MONTHS = () => [CUR, ...HISTORY];
  const perYear = () => +(SEASONS[S.period] ? CUR : S.period).slice(0, 4);
  // the month picker: the twelve months of the chosen year (BIG 5 also has whole seasons)
  function monthSheet() {
    S.sheet = 'month';
    const months = PER_MONTHS(), y = perYear();
    const grid = MS.map((l, k) => { const m = `${y}-${String(k + 1).padStart(2, '0')}`, ok = months.includes(m); return `<button data-opt="${m}" aria-selected="${S.period === m}" ${ok ? '' : 'disabled'}>${l}${m === CUR ? '<i class="now" aria-label="текущий месяц"></i>' : ''}</button>`; }).join('');
    const seasons = isB5() ? `<div class="pp-s">${['S2425', 'S2324'].map(k => `<button data-opt="${k}" aria-selected="${S.period === k}">${SEASONS[k].n}</button>`).join('')}</div>` : '';
    sheet(`<h3 class="sh-t">Месяц · ${y}</h3><div class="pp-m">${grid}</div>${seasons}`);
  }
  // the year picker: years (seasons for leagues); the month stays where it can
  function yearSheet() {
    S.sheet = 'year';
    const seasonal = !isB5() && S.kind !== 'bofp';
    const items = seasonal ? [['S2425', '2024/25', 'Текущий'], ['S2324', '2023/24', 'Архив']]
      : [...new Set(PER_MONTHS().map(m => m.slice(0, 4)))].sort().reverse().map(y => [y, y, +y === +CUR.slice(0, 4) ? 'Текущий' : '']);
    const cur = seasonal ? S.period : String(perYear());
    sheet(`<h3 class="sh-t">Год</h3><div class="sh-l" role="listbox">${items.map(([k, l, note]) => `<button role="option" data-opt="${k}" aria-selected="${k === cur}"><span>${l}${note ? `<small>${note}</small>` : ''}</span>${k === cur ? ICO.check : ''}</button>`).join('')}</div>`);
  }
  function bidsSheet(key) {
    if (key.startsWith('acl|')) {
      const a = aclAuction(key.slice(4)), row = (b, ok) => `<div class="bid ${ok ? 'win' : ''}"><span class="dt num">${b.time}</span><span class="who">${crest(b.team)}<b>${esc(b.team)}</b></span><span class="am num">${b.amount}${TKN}</span><span class="ok">${ok ? ICO.check : ''}</span></div>`;
      return sheet(`<h3 class="sh-t">Alliance Champions League ${mShort(a.month)} · аукцион</h3><div class="sh-sc">
        <h4 class="tn-h">Выигравшие заявки <i class="cnt">${a.win.length}</i></h4><div class="au-list">${a.win.map(b => row(b, true)).join('')}</div>
        <h4 class="tn-h">Перебитые заявки <i class="cnt">${a.beaten.length}</i></h4><div class="au-list">${a.beaten.map(b => row(b, false)).join('')}</div></div>`);
    }
    const [color, side, month] = key.split('|'), a = slotAuction(color, side, month);
    sheet(`<h3 class="sh-t">BIG 5 · Лига 1 · аукцион ${mShort(month)}</h3><div class="sh-sc">
      <h4 class="tn-h">Выигравшая ставка <i class="cnt">1</i></h4><div class="au-list">${bidRow(a.win, true)}</div>
      <h4 class="tn-h">Перебитые ставки <i class="cnt">${a.bids.length - 1}</i></h4><div class="au-list">${a.bids.slice(1).map(b => bidRow(b, false)).join('')}</div></div>`);
  }

  /* ---------- open / close ---------- */
  function show(on) {
    q('#tn').hidden = !on;
    document.documentElement.classList.toggle('on-tn', on);
    if (!on) { closeSheet(); q('#tnPts').hidden = true; }
  }
  function open(o) {
    Object.assign(S, { tab: o.tab || 'table', stg: null, stgSub: null, cal: 'all', pf: 'all', pteam: null, aucSub: 'rating', aucRound: 0, period: CUR, rd: {} });
    S.more.clear();
    if (o.kind === 'big5') {
      const b = BIG5.find(x => x.code === o.code) || MINE5(), m = b.mine;
      S.kind = 'big5'; S.code = 'big5'; S.color = b.color; S.side = o.side || (m ? m.side : 'West'); S.liga = o.liga || (m && m.side === S.side ? m.liga : 1);
    } else { S.kind = o.kind; S.code = o.code; S.period = o.kind === 'bofp' ? CUR : 'S2425'; } // BofP cups are monthly, leagues run a season
    delete state.stage['tn-' + desc().id];
    render(); q('#tnScroll').scrollTop = 0; SNAP.last = 0; show(true); onScroll();
    return true;
  }
  // a card from the tournaments screen
  function openCard(t, tab, extra = {}) {
    if (t.type === 'big5') return open({ kind: 'big5', code: t.id, side: extra.side || state.big5Side[t.id] || t.mineSide, liga: extra.liga, tab });
    if (t.type === 'bofp') return open({ kind: 'bofp', code: t.id, tab });
    if (t.type === 'real' && REAL.competitions[t.id]) return open({ kind: 'real', code: t.id, tab });
    return false;
  }
  // a catalog path: Green › West › BIG 5 · Лига 2, Фан Клубы › Англия › АПЛ …
  const LEAF = { 'АПЛ': 'epl', 'Ла Лига': 'laliga', 'Серия А': 'seriea', 'Бундеслига': 'bundesliga', 'Лига 1': 'ligue1', 'Суперлига': 'tur', 'Примейра': 'por', 'Про-лига': 'bel', 'Эредивизи': 'ned',
    'UEFA Champions League': 'ucl', 'UEFA Europa League': 'uel', 'UEFA Conference League': 'uecl', 'UEFA Super Cup': 'usc', 'Кубок Либертадорес': 'lib' };
  const BLEAF = { 'BofP Champions League': 'bcl', 'BofP Europa League': 'bel', 'BofP Conference League': 'becl', 'Alliance Champions League': 'acl', 'Alliance Europa League': 'ael', 'Alliance Conference League': 'acol', 'Random Cup': 'rnd' };
  function openPath(path) {
    const last = path[path.length - 1], b = BIG5.find(x => x.color === path[0]);
    if (b) { const lg = /Лига (\d)/.exec(last); if (!lg) return false; open({ kind: 'big5', code: b.code, side: path[1], liga: +lg[1] }); return true; }
    if (BLEAF[last]) { open({ kind: 'bofp', code: BLEAF[last] }); return true; }
    if (LEAF[last] && REAL.competitions[LEAF[last]]) { open({ kind: 'real', code: LEAF[last] }); return true; }
    return false;
  }

  function bind() {
    const root = q('#tn');
    root.addEventListener('scroll', onScroll, true);
    root.addEventListener('scroll', e => { const t = e.target; if (t.classList && t.classList.contains('tb')) t.classList.toggle('sc', t.scrollLeft > 4); }, true);
    root.addEventListener('click', e => {
      // a player's row (not the name or avatar) opens how the points were earned
      const rp = e.target.closest('[data-rpts]');
      if (rp) { if (e.target.closest('[data-rprof]')) return toast('Откроется профиль игрока'); return pointsScreen(rp.dataset.rpts); }
      const id = 'tn-' + desc().id;
      if (state.stage[id] != null && !e.target.closest('.tl')) { delete state.stage[id]; render(true); if (!e.target.closest('button')) return; }
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.tback != null) return show(false);
      if (d.tprof != null) return toast('Откроется профиль');
      if (d.ttab) {
        const was = S.tab; S.tab = d.ttab;
        if (d.ttab === 'cal' && was !== 'cal') { S.rd = {}; render(true); const sc = q('#tnScroll'), el = q('#tn .rd[data-cur]'), tb = q('.tn-tabs'); if (sc && el && tb) sc.scrollTop = Math.max(0, sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - tb.offsetHeight - 8); SNAP.last = sc.scrollTop; return; }
        render(true); return;
      }
      if (d.tside) { S.side = d.tside; S.pteam = null; return render(true); }
      if (d.tcolor) { S.color = d.tcolor; S.pteam = null; return render(true); }
      if (d.dd === 'month') return monthSheet();
      if (d.dd === 'year') return yearSheet();
      if (d.dd) return dropdown(d.dd);
      if (d.rules != null) return toRules(+d.rules);
      if (d.ropen != null) return window.AR && window.AR.open();
      if (d.stage != null) { const id = 'tn-' + desc().id, k = +d.stage; state.stage[id] = state.stage[id] === k ? undefined : k; return render(true); }
      if (d.go != null) { S.tab = 'auction'; return render(true); }
      if (d.stg) { S.stg = d.stg; S.stgSub = null; return render(true); }
      if (d.stgsub) { S.stgSub = d.stgsub; return render(true); }
      if (d.bkgo != null) { const sc = q('#tn .bk-scroll'); if (sc) sc.scrollTo({ left: +d.bkgo * sc.clientWidth, behavior: 'smooth' }); return; }
      if (d.cal) { S.cal = d.cal; S.rd = {}; return render(true); }
      if (d.rd) { const el = b.closest('.rd'); S.rd[d.rd] = !el.classList.contains('open'); return render(true); }
      if (d.pf) { S.pf = d.pf; return render(true); }
      if (d.psort) { const k = d.psort; S.psort = { k, d: S.psort.k === k ? -S.psort.d : -1 }; return render(true); }
      if (d.pall) return allSheet(d.pall);
      if (d.champs != null) return champsSheet();
      if (d.more) { S.more.has(d.more) ? S.more.delete(d.more) : S.more.add(d.more); return render(true); }
      if (d.asub) { S.aucSub = d.asub; return render(true); }
      if (d.around) { S.aucRound = +d.around; return render(true); }
      if (d.bids) return bidsSheet(d.bids);
      if (d.tmatch != null) return toast('Откроется экран матча');
      if (d.auopen) { S.auOpen = S.auOpen === d.auopen ? null : d.auopen; return render(true); }
    });
    q('#tnSheet').addEventListener('click', e => {
      const ms = e.target.closest('[data-msort]');
      if (ms) { const k = ms.dataset.msort; S.msort = { ...S.msort, k, d: S.msort.k === k ? -S.msort.d : -1 }; return allSheet(S.allK); }
      const o = e.target.closest('[data-opt]'); if (!o) return;
      const v = o.dataset.opt;
      if (S.sheet === 'liga') S.liga = +v;
      else if (S.sheet === 'month' || S.sheet === 'year') {
        let next = v;
        if (S.sheet === 'year' && /^\d{4}$/.test(v)) { const mm = SEASONS[S.period] ? CUR.slice(5) : S.period.slice(5), all = PER_MONTHS().filter(m => m.startsWith(v)); next = all.includes(`${v}-${mm}`) ? `${v}-${mm}` : all.sort().pop(); }
        if (!isB5() && next !== CUR && next !== 'S2425') { closeSheet(); toast(`${periodName(next)}: архив — заглушка`); return; }
        S.period = next;
      }
      else if (S.sheet === 'team') { S.pf = 'team'; S.pteam = v; }
      closeSheet(); render(true);
    });
    q('#tnScrim').addEventListener('click', closeSheet);
    q('#tnPts').addEventListener('click', e => {
      if (e.target.closest('[data-ptsback]')) { q('#tnPts').hidden = true; return; }
      if (e.target.closest('[data-tmatch]')) toast('Откроется экран матча');
    });
    // the hero never stops half-way: scrolled down a little, it folds away and the tabs reach the top; up, it opens again
    let dir = 0, touching = false, idle = null;
    const snap = () => {
      const sc = q('#tnScroll'), h = q('.tn-hero'); if (!sc || !h || touching) return;
      const top = sc.scrollTop, H = h.offsetHeight;
      if (top <= 0 || top >= H) return;
      sc.scrollTo({ top: dir < 0 ? 0 : H, behavior: 'smooth' });
    };
    root.addEventListener('touchstart', () => { touching = true; }, { passive: true });
    root.addEventListener('touchend', () => { touching = false; clearTimeout(idle); idle = setTimeout(snap, 160); }, { passive: true });
    root.addEventListener('scroll', e => {
      if (e.target.id !== 'tnScroll') return;
      const top = e.target.scrollTop; if (top !== SNAP.last) dir = top > SNAP.last ? 1 : -1; SNAP.last = top;
      clearTimeout(idle); idle = setTimeout(snap, 160);
    }, true);
    document.addEventListener('keydown', e => { if (e.key !== 'Escape' || q('#tn').hidden) return; if (!q('#tnPts').hidden) { q('#tnPts').hidden = true; return; } if (q('#tnSheet').classList.contains('show')) closeSheet(); else show(false); });
    // any footer tab leaves the tournament screen
    q('#tabbar').addEventListener('click', e => { if (e.target.closest('[data-tab]')) show(false); });
    setInterval(() => { if (q('#tn').hidden) return; document.querySelectorAll('#tn [data-left]').forEach(el => { el.textContent = fmtLeft(+el.dataset.left - now()); }); }, 1000);
  }

  // app.js and this file may load in any order on GitHub Pages
  const wait = setInterval(() => {
    if (typeof I === 'undefined' || typeof timelineHTML !== 'function' || !q('#tn') || !q('#tabbar .tab')) return;
    clearInterval(wait);
    bind();
    window.TN = { open, openCard, openPath, show, S, players: () => [...new Set(BIG5.flatMap(b => SIDES.flatMap(([s]) => LIGAS.flatMap(l => b5League(b.color, s, l, CUR).teams))))].flatMap(roster) };
  }, 50);
})();
