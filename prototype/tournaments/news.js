/* «Новости» (owner 2026-12-13): every visit should end with an action in the game.
   Minimal: thin lines, outlined icons, light buttons; one accent colour.
   Stories: round, no captions; posters made in Magnific (assets/stories/*.webp) with live content on top
   (today's schedule, the alliance rating after the European cups, …) and one button at the bottom.
   Feed: «Нужно действие» first, then «Сегодня». Ratings sit on coloured plates as in Score Clash (ratingBadge).
   Demo data for now. Uses globals from app.js: esc, toast, crest, meBar, ratingBadge, ME, A, REAL, TODAY; window.TN, AR, PR. */
(() => {
  const q = s => document.querySelector(s);
  const P = n => `${A}stories/${n}.webp`;
  const COIN = `<img class="nw-cur" width="16" height="16" src="${A}buffs/coin.webp" alt="монет">`, CPN = `<img class="nw-cur" width="16" height="16" src="${A}buffs/coupon.webp" alt="купонов">`;
  const ICO = {
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M7 7l10 10M17 7 7 17"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    ticket: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h15A1.5 1.5 0 0 1 21 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16.5V14a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/></svg>',
    ladder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4 20h4v-4h4v-4h4V8h4V4"/></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M5 21V4M5 4h11l-2 4 2 4H5"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16M6 15l4-4 3 3 5-6"/></svg>',
    ball: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="8.5"/><path d="m12 7.5 3.2 2.3-1.2 3.7h-4l-1.2-3.7z"/></svg>',
    boot: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M5 5h5v6l7 3a2 2 0 0 1 1.5 2V18H5z"/></svg>',
  };
  const STORY_SEC = 7000;

  /* ---------- stories ---------- */
  const todayMatches = () => (REAL.days[TODAY] || []).map(m => ({ ...m, c: (REAL.competitions[m.comp] || {}).name || '' })).sort((a, b) => (a.kickoff || '').localeCompare(b.kickoff || '')).slice(0, 6);
  const allianceTop = () => {
    const ar = window.AR; if (!ar || !ar.data) return [];
    const k = Object.keys(ar.data[0].month)[0];
    return [...ar.data].sort((a, b) => b.month[k].rating - a.month[k].rating).slice(0, 8).map(a => ({ a, r: a.month[k].rating }));
  };
  const STORIES = [
    { id: 'sched', poster: 'sched', pos: '50% 78%', label: 'Сегодня', cta: ['Все матчи дня', 'cups'], body: () => `<small>Расписание на сегодня</small>
      <div class="nw-sl">${todayMatches().map(m => `<div class="nw-slr"><span class="nw-sl-t num">${esc(m.kickoff || '')}</span><span class="nw-sl-tm"><span>${crest(m.home)}${esc(m.home)}</span><span>${crest(m.away)}${esc(m.away)}</span></span><span class="nw-sl-c">${esc(m.c)}</span></div>`).join('') || '<p>Матчей сегодня нет</p>'}</div>` },
    { id: 'table', poster: 'table', pos: '50% 6%', label: 'Итоги', cta: ['Рейтинг альянсов', 'ar'], body: () => `<small>Еврокубки завершены</small><h2>Рейтинг альянсов</h2>
      <div class="nw-tbl">${allianceTop().map((x, i) => `<div class="nw-tr ${i < 3 ? 'nw-top3' : ''}"><span class="nw-tr-p num">${i + 1}</span><b class="nw-tr-cd" style="color:${x.a.color}">${x.a.conf.toUpperCase()}</b><span class="nw-tr-nm">${esc(x.a.name)}</span><span class="nw-tr-v num">${x.r.toFixed(3)}</span></div>`).join('')}</div>` },
    { id: 'pred', poster: 'pred', pos: '82% 86%', urgent: true, cta: ['Сделать прогноз', 'tn:real:ucl:cal'], body: () => `<small>Лига чемпионов · сегодня 22:00</small><h2>Прогноз ещё не сделан</h2>
      <div class="nw-vs"><span>${crest('Галатасарай')}Галатасарай</span><span>${crest('Янг Бойз')}Янг Бойз</span></div><div class="nw-big num">00:47</div><span class="nw-sub">до закрытия прогнозов</span>` },
    { id: 'auc', poster: 'auction', pos: '80% 82%', urgent: true, cta: ['Перебить заявку', 'tn:bofp:acl:auction'], body: () => `<small>Alliance Champions League</small><h2>Ваша заявка перебита</h2>
      <p>«Горячие Головы» перебили вашу заявку</p><div class="nw-big num">205 ${CPN}</div>` },
    { id: 'jack', poster: 'jackpot', pos: '50% 92%', cta: ['Играть', 'toast:SUPEREXPRESS V/355 — откроется игра'], body: () => `<small>SUPEREXPRESS V/355 открыт</small><h2>Джекпот</h2><div class="nw-big nw-big-l num">30 500 000 ${COIN}</div>` },
    { id: 'lad', poster: 'ladder', pos: '86% 40%', cta: ['Открыть купон', 'toast:Откроется купон лесенки'], body: () => `<small>Лесенка прогнозов</small><h2>Купон достиг 10-го уровня</h2>
      <p class="nw-ok">${ICO.check}AC Milan забьёт больше 2,5 гола</p>` },
  ];

  /* ---------- the feed ---------- */
  const NOW0 = Date.now(), FIX = NOW0 + ((3 * 24 + 23) * 60 + 56) * 60000;   // the squad is fixed in 3 d 23:56
  const left = ms => { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return `${d ? d + 'д ' : ''}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`; };
  // (2026-12-15) every limited action counts down in yellow; where a tournament is named, its logo opens it
  const H = 3600000, DUE = { squad: NOW0 + 5 * H + 12 * 60000, bid: NOW0 + 2 * H + 40 * 60000, jack: NOW0 + 30 * H, lad: NOW0 + 23 * H + 15 * 60000 };
  const ACT_DEF = () => [
    { id: 'squad', f: 'me', ic: `<button class="nw-ic club" data-go="tn:real:epl:auction" aria-label="Открыть АПЛ">${crest('Ливерпуль')}<i class="bad x">${ICO.x}</i></button>`, t: 'Liverpool · вы вне состава', s: 'Фан-клуб · АПЛ · аукцион мест', cta: ['В состав', 'tn:real:epl:auction'] },
    { id: 'bid', f: 'me', ic: `<button class="nw-ic club" data-go="tn:bofp:acl:table" aria-label="Открыть Alliance Champions League"><img src="${A}alliance-champions-league-avatar.webp" alt=""></button>`, t: 'Ваша заявка перебита', s: `«Горячие Головы» перебили вашу заявку · 205 ${CPN}`, cta: ['Перебить', 'tn:bofp:acl:auction'] },
    { id: 'jack', f: 'me', ic: `<span class="nw-ic">${ICO.ticket}</span>`, t: 'SUPEREXPRESS V/355 открыт', s: `Джекпот 30 500 000 ${COIN}`, cta: ['Играть', 'toast:SUPEREXPRESS V/355 — откроется игра'] },
    { id: 'lad', f: 'me', ic: `<span class="nw-ic">${ICO.ladder}<i class="bad ok">${ICO.check}</i></span>`, t: 'Лесенка · купон достиг 10-го уровня', s: `<span class="nw-okc">${ICO.check}</span>AC Milan забьёт больше 2,5 гола`, cta: ['Открыть', 'toast:Откроется купон лесенки'] },
  ];
  // today: a match with its goals, assists and ratings; a friend's 100th goal; your place in the alliance squad; dividends
  // our tournaments, our teams, our players: the scorer and, when there was one, the assistant; no minutes (owner 2026-12-13)
  const EV = { g: `<img class="nw-evi" width="15" height="15" src="${A}icons/goal.png" alt="Гол">`, a: `<img class="nw-evi" width="13" height="13" src="${A}icons/assist.png" alt="Передача">` };
  const MATCHES = [
    { comp: 'BofP Champions League · 4-й квал. раунд', logo: `${A}bofp-champions-league-logo.webp`, go: 'tn:bofp:bcl:table', home: 'TOMSK', away: 'Стратегический запас', sc: [3, 1],
      ev: [{ side: 0, g: 'Дмитрий Орлов', a: 'Арман Сейткали', r: 8.4 }, { side: 0, g: 'Арман Сейткали', a: 'Олег Миронов', r: 7.9 }, { side: 1, g: 'Ерлан Ахметов', r: 7.1 }, { side: 0, g: 'Олег Миронов', r: 7.6 }] },
    { comp: 'Green BIG 5 · Лига 2 · 10-й тур', logo: `${A}green-big-5-logo.webp`, go: 'tn:big5:g5:table', home: 'Ұлы жүз', away: 'Жили-Были', sc: [2, 1],
      ev: [{ side: 0, g: 'Юрий Смусенко', a: 'Тимур Юсупов', r: 8.1 }, { side: 1, g: 'Мира Ветрова', a: 'Катя Ли', r: 7.3 }, { side: 0, g: 'Тимур Юсупов', r: 7.5 }] },
  ];
  const evRow = (e, side) => { const me = e.g === 'Юрий Смусенко' ? ' <em>Вы</em>' : '';
    const who = `<span class="who"><b>${side ? '' : EV.g}<span class="nw-t">${esc(e.g)}</span>${me}${side ? EV.g : ''}</b>${e.a ? `<small>${side ? '' : EV.a}<span class="nw-t">${esc(e.a)}</span>${side ? EV.a : ''}</small>` : ''}</span>`;
    return `<div class="nw-evr ${side ? 'r' : 'l'}">${side ? who + ratingBadge(e.r, true) : ratingBadge(e.r, true) + who}</div>`; };
  const matchCard = M => `<div class="nw-match" data-go="toast:Экран матча появится позже">
      <button class="nw-mh" data-go="${M.go}" aria-label="Открыть турнир"><img class="nw-tl" src="${M.logo}" alt=""><span class="nw-mc">${esc(M.comp)}</span><span class="nw-ms">Завершён</span><span class="nw-arw">›</span></button>
      <div class="m done nw-m"><span class="m-time"></span><div class="m-teams"><div class="m-team ${M.sc[0] < M.sc[1] ? 'lose' : ''}">${crest(M.home)}<span class="nm">${esc(M.home)}</span></div><div class="m-team ${M.sc[1] < M.sc[0] ? 'lose' : ''}">${crest(M.away)}<span class="nm">${esc(M.away)}</span></div></div>
      <div class="m-sc num done"><span class="${M.sc[0] < M.sc[1] ? 'lose' : ''}">${M.sc[0]}</span><span class="${M.sc[1] < M.sc[0] ? 'lose' : ''}">${M.sc[1]}</span></div></div>
      <div class="nw-ev2"><div class="col">${M.ev.filter(e => !e.side).map(e => evRow(e, 0)).join('')}</div><div class="col">${M.ev.filter(e => e.side).map(e => evRow(e, 1)).join('')}</div></div></div>`;
  const TODAY_FEED = [
    { id: 'match1', f: 'tour', html: () => matchCard(MATCHES[0]) },
    { id: 'match2', f: 'me', html: () => matchCard(MATCHES[1]) },
    { id: 'goal', f: 'fr', html: () => `<div class="nw-row" data-prof="Мира Ветрова"><img class="nw-av" src="${A}teams/t07.webp" alt=""><div class="nw-tx"><b>Ваш друг Мира Ветрова</b><small>забила свой 100-й гол</small></div><span class="nw-hundred num">100</span></div>` },
    { id: 'sq', f: 'al', html: () => `<div class="nw-row" data-go="pr"><span class="nw-ic">${ICO.flag}</span><div class="nw-tx"><b>Сборная альянса</b><small>Ваша позиция <b class="num">24</b> · до фиксации <span class="num nw-cd" data-fix="${FIX}">${left(FIX - Date.now())}</span></small></div><button class="nw-cta" data-go="pr">Рейтинг</button></div>` },
    { id: 'div', f: 'me', html: () => `<div class="nw-row" data-go="wallet"><span class="nw-ic">${ICO.chart}</span><div class="nw-tx"><b>Акции</b><small>У вас есть незавершённые задания для получения дивидендов</small></div><button class="nw-cta" data-go="wallet">Задания</button></div>` },
  ];
  const FILTERS = [['all', 'Все'], ['me', 'Для меня'], ['fr', 'Друзья'], ['al', 'Альянс'], ['tour', 'Турниры']];

  const S = { f: 'all', seen: new Set(), done: new Set(), story: null, slide: 0 };
  const load = () => { try { const v = JSON.parse(localStorage.getItem('bofp-news') || '{}'); (v.seen || []).forEach(x => S.seen.add(x)); } catch (e) { /* private mode */ } };
  const save = () => { try { localStorage.setItem('bofp-news', JSON.stringify({ seen: [...S.seen] })); } catch (e) { /* private mode */ } };

  function storiesRow() {
    const list = [...STORIES.filter(s => !S.seen.has(s.id)), ...STORIES.filter(s => S.seen.has(s.id))];
    return `<div class="nw-stories" role="list">${list.map(s => `<button class="nw-st ${S.seen.has(s.id) ? 'seen' : ''} ${s.urgent ? 'urgent' : ''}" data-story="${s.id}" role="listitem" aria-label="История"><span class="nw-ring"><span class="nw-in" style="background-image:url('${P(s.poster)}');background-position:${s.pos}"></span></span></button>`).join('')}</div>`;
  }
  const btn = c => `<button class="nw-cta" data-go="${esc(c[1])}">${esc(c[0])}</button>`;
  function feed() {
    const acts = ACT_DEF().filter(x => (S.f === 'all' || x.f === S.f) && !S.done.has(x.id));
    const today = TODAY_FEED.filter(x => S.f === 'all' || x.f === S.f);
    return (acts.length ? `<h3 class="nw-h">Нужно действие <i class="cnt num">${acts.length}</i></h3><div class="nw-list">${acts.map(x => `<div class="nw-row nw-act" data-id="${x.id}">${x.ic}<div class="nw-tx"><b>${esc(x.t)}</b><small>${x.s}</small></div><span class="nw-ctaw">${btn(x.cta)}<span class="nw-tmr num" data-fix="${DUE[x.id]}">${left(DUE[x.id] - Date.now())}</span></span></div>`).join('')}</div>` : '')
      + (today.length ? `<h3 class="nw-h">Сегодня</h3><div class="nw-list">${today.map(x => `<div class="nw-item" data-id="${x.id}">${x.html()}</div>`).join('')}</div>` : '')
      + (acts.length || today.length ? '' : '<p class="nw-empty">Здесь пока пусто</p>');
  }
  function render() {
    const el = q('#news'); if (!el) return;
    const sc = q('#news .nw-sc'), top = sc ? sc.scrollTop : 0;
    el.innerHTML = `<div class="nw-bar"><h1>Новости</h1>${meBar()}</div>
      <div class="nw-sc">${storiesRow()}<div class="nw-chips">${FILTERS.map(([k, l]) => `<button class="nw-chip" data-nf="${k}" aria-selected="${S.f === k}">${l}</button>`).join('')}</div><div class="nw-feed">${feed()}</div></div>`;
    const n = q('#news .nw-sc'); if (n) n.scrollTop = top;
    badge();
  }
  function badge() {
    const t = q('#tabbar [data-tab="news"]'); if (!t) return;
    const fresh = STORIES.some(s => s.urgent && !S.seen.has(s.id)) || ACT_DEF().some(x => !S.done.has(x.id));
    let d = t.querySelector('.ndot'); if (fresh && !d) { d = document.createElement('i'); d.className = 'ndot'; t.appendChild(d); } else if (!fresh && d) d.remove();
  }

  /* ---------- the story viewer ---------- */
  let timer = null;
  function openStory(id) { S.story = STORIES.find(s => s.id === id); S.slide = 0; S.seen.add(id); save(); q('#nwStory').hidden = false; drawStory(); }
  function drawStory() {
    const s = S.story; if (!s) return;
    const i = STORIES.indexOf(s);
    q('#nwStory').innerHTML = `<div class="nw-sv ${s.urgent ? 'urgent' : ''}" style="background-image:linear-gradient(180deg,rgba(0,0,0,.55),rgba(0,0,0,.05) 30%,rgba(0,0,0,.05) 60%,rgba(0,0,0,.75)),url('${P(s.poster)}')">
      <div class="nw-bars">${STORIES.map((_, k) => `<i class="${k < i ? 'nw-full' : k === i ? 'nw-run' : ''}"><b style="animation-duration:${STORY_SEC}ms"></b></i>`).join('')}</div>
      <div class="nw-top"><button class="nw-x" data-sclose aria-label="Закрыть">${ICO.x}</button></div>
      <div class="nw-body">${s.body()}</div>
      <span class="nw-tap nw-l" data-sprev></span><span class="nw-tap nw-r" data-snext></span>
      <button class="nw-scta" data-go="${esc(s.cta[1])}">${esc(s.cta[0])}</button></div>`;
    clearTimeout(timer); timer = setTimeout(next, STORY_SEC);
  }
  function next() { const i = STORIES.indexOf(S.story); if (i < STORIES.length - 1) return openStory(STORIES[i + 1].id); closeStory(); }
  function prev() { const i = STORIES.indexOf(S.story); if (i > 0) openStory(STORIES[i - 1].id); }
  function closeStory() { clearTimeout(timer); S.story = null; const v = q('#nwStory'); v.hidden = true; v.innerHTML = ''; render(); }

  function go(to) {
    if (S.story) closeStory();
    const [k, a, b, c] = to.split(':');
    if (k === 'tn' && window.TN) return TN.open(a === 'big5' ? { kind: 'big5', code: b, tab: c } : { kind: a, code: b, tab: c });
    if (k === 'ar' && window.AR) return AR.open();
    if (k === 'pr' && window.PR) return PR.open();
    if (k === 'wallet' || k === 'cups') return q(`#tabbar [data-tab="${k}"]`).click();
    if (k === 'toast') return toast(to.slice(6));
  }
  function show(on) {
    q('#news').hidden = !on;
    document.documentElement.classList.toggle('on-news', on);
    if (on) {
      render(); q('#news .nw-sc').scrollTop = 0;
      setTimeout(() => { document.querySelectorAll('#tabbar .tab').forEach(b => b.toggleAttribute('aria-current', false)); q('#tabbar [data-tab="news"]').setAttribute('aria-current', 'page'); }, 0);
    } else if (S.story) closeStory();
  }

  const wait = setInterval(() => {
    if (typeof esc !== 'function' || typeof meBar !== 'function' || typeof ratingBadge !== 'function' || !q('#tabbar [data-tab="news"]')) return;
    clearInterval(wait);
    load();
    const el = document.createElement('section'); el.className = 'nw'; el.id = 'news'; el.hidden = true; el.setAttribute('aria-label', 'Новости');
    const sv = document.createElement('div'); sv.id = 'nwStory'; sv.hidden = true;
    document.body.appendChild(el); document.body.appendChild(sv);
    q('#tabbar').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; show(b.dataset.tab === 'news'); });
    el.addEventListener('click', e => {
      const t = e.target;
      const st = t.closest('[data-story]'); if (st) return openStory(st.dataset.story);
      const f = t.closest('[data-nf]'); if (f) { S.f = f.dataset.nf; return render(); }
      const g = t.closest('[data-go]'); if (g) { const c = g.classList.contains('nw-cta') && g.closest('.nw-act'); if (c) { S.done.add(c.dataset.id); render(); } return go(g.dataset.go); }
    });
    sv.addEventListener('click', e => {
      const t = e.target;
      if (t.closest('[data-sclose]')) return closeStory();
      const g = t.closest('[data-go]'); if (g) return go(g.dataset.go);
      if (t.closest('[data-snext]')) return next();
      if (t.closest('[data-sprev]')) return prev();
    });
    let y0 = null;
    sv.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
    sv.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 90) closeStory(); y0 = null; }, { passive: true });
    document.addEventListener('keydown', e => { if (!S.story) return; if (e.key === 'Escape') closeStory(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev(); });
    setInterval(() => { if (el.hidden) return; el.querySelectorAll('[data-fix]').forEach(c => { c.textContent = left(+c.dataset.fix - Date.now()); }); }, 1000);
    badge();
    window.NEWS = { show, openStory, closeStory, S, render };
  }, 50);
})();
