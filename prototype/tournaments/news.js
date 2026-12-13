/* «Новости» (owner 2026-12-13): every visit should end with an action in the game.
   Stories on top: only important and urgent things, each with one bright button at the bottom.
   The feed below: what needs your action (pinned until done), your results, friends and the people you follow,
   your alliance and club, tips at the right moment, tournament and market news. Filters: Все · Для меня · Друзья · Альянс · Турниры.
   Demo data for now. Uses globals from app.js: esc, toast, crest, meBar, ME, A; window.TN, AR, PR. */
(() => {
  const q = s => document.querySelector(s);
  const TIMG = n => `${A}teams/t${String(n).padStart(2, '0')}.webp`;
  const LOGO = { ucl: null, acl: `${A}alliance-champions-league-avatar.webp`, bcl: `${A}bofp-champions-league-logo.webp`, g5: `${A}green-big-5-logo.webp` };
  const STORY_SEC = 6000;

  /* ---------- stories: urgent first; seen ones fade and move to the end ---------- */
  const STORIES = [
    { id: 'pred', kind: 'me', title: 'Прогноз', ring: 'urgent', img: LOGO.ucl, icon: '⚽', slides: [
      { h: 'Лига чемпионов', t: 'Галатасарай — Янг Бойз сегодня в 22:00. Прогноз ещё не сделан', big: '00:47', sub: 'до закрытия прогнозов' }],
      cta: ['Сделать прогноз', 'tn:real:ucl:cal'] },
    { id: 'auc', kind: 'me', title: 'Аукцион', ring: 'urgent', img: LOGO.g5, slides: [
      { h: 'Аукцион BIG 5 · Green West', t: 'Вашу ставку 230 купонов перебили', big: '235', sub: 'купонов — новая лучшая ставка' }],
      cta: ['Перебить ставку', 'tn:big5:g5:auction'] },
    { id: 'acl', kind: 'tour', title: 'Alliance CL', img: LOGO.acl, slides: [
      { h: 'Alliance Champions League', t: 'Квалификация идёт: Eastern Green играет 21.08 в 22:00' },
      { h: 'Ваш альянс в турнире', t: 'Победа выводит альянс в групповой этап' }],
      cta: ['Перейти в турнир', 'tn:bofp:acl:cal'] },
    { id: 'rnd', kind: 'tour', title: 'Random Cup', icon: '🎲', slides: [
      { h: 'Random Cup', t: 'Набор открыт: 16 мест, старт 24.08', big: '9/16', sub: 'мест занято' }],
      cta: ['Вступить в турнир', 'toast:Вы в Random Cup — ждём старта 24.08'] },
    { id: 'up', kind: 'me', title: 'Итоги', icon: '🏆', slides: [
      { h: 'Green BIG 5 · Лига 2', t: 'Вы поднялись на 5-е место после 10-го тура', big: '+3', sub: 'места за тур' }],
      cta: ['Открыть таблицу', 'tn:big5:g5:table'] },
    { id: 'al', kind: 'al', title: 'Альянс', icon: '🛡️', slides: [
      { h: 'Рейтинг альянсов', t: 'Eastern Green — 2-е место в Восточной конференции', big: '2', sub: 'место в конференции' }],
      cta: ['Открыть рейтинг', 'ar'] },
    { id: 'mkt', kind: 'tour', title: 'Рынок', icon: '📈', slides: [
      { h: 'Биржа акций', t: 'Галатасарай +12% за день после победы', big: '+12%', sub: 'цена акции' }],
      cta: ['Открыть биржу', 'wallet'] },
  ];

  /* ---------- the feed ---------- */
  const FRIENDS = [['Мира Ветрова', 7], ['Виктор Белых', 3], ['Шурочка Жадная', 12], ['Vano12', 21], ['Dulat Kaliyev', 33]];
  const FEED = [
    // needs your action: pinned on top until done
    { id: 'a1', f: 'me', pin: true, kind: 'act', icon: '⚽', title: 'Сделайте прогноз', text: 'Лига чемпионов · Галатасарай — Янг Бойз', timer: '00:47', cta: ['Прогноз', 'tn:real:ucl:cal'] },
    { id: 'a2', f: 'me', pin: true, kind: 'act', icon: '🔨', title: 'Вас перебили на аукционе', text: 'BIG 5 · Green West · Лига 1 — лучшая ставка 235', timer: '17 дн.', cta: ['Перебить', 'tn:big5:g5:auction'] },
    { id: 'a3', f: 'me', pin: true, kind: 'act', icon: '⚠️', title: 'Вы вне состава', text: 'Кубок Либертадорес · Стронгест — аукцион мест до 21:00', timer: '05:12', cta: ['В состав', 'toast:Откроется аукцион состава'] },
    // today
    { id: 'r1', f: 'me', day: 'Сегодня', kind: 'result', title: 'Итог тура', text: 'Green BIG 5 · Лига 2 · 10-й тур', match: ['Ұлы жүз', 'Жили-Были', [2, 1]], big: '+3', sub: '5-е место', cta: ['Таблица', 'tn:big5:g5:table'] },
    { id: 'f1', f: 'fr', day: 'Сегодня', kind: 'friend', who: FRIENDS[0], text: 'выиграла баттл у Vano12 со счётом 3:1', cta: ['Бросить вызов', 'toast:Вызов отправлен — ждём ответа'] },
    { id: 'g1', f: 'fr', day: 'Сегодня', kind: 'group', who: FRIENDS.slice(1, 6), text: '5 друзей сделали прогноз на Лигу чемпионов', cta: ['Сделать свой', 'tn:real:ucl:cal'] },
    { id: 'al1', f: 'al', day: 'Сегодня', kind: 'alliance', title: 'Сборная альянса', text: 'Мира Ветрова и ещё 2 игрока Eastern Green вошли в топ-11 рейтинга игроков', cta: ['Рейтинг игроков', 'pr'] },
    { id: 't1', f: 'me', day: 'Сегодня', kind: 'tip', title: 'Подсказка', text: 'Зелёный билет вместо места в рейтинге фан-клуба значит, что ставка игрока на идущем аукционе пока лучшая.' },
    // yesterday
    { id: 'n1', f: 'tour', day: 'Вчера', kind: 'news', img: LOGO.bcl, title: 'BofP Champions League', text: '4-й квалификационный раунд: 8 пар, ответные матчи 27–28.08', cta: ['Сетка', 'tn:bofp:bcl:table'] },
    { id: 'f2', f: 'fr', day: 'Вчера', kind: 'friend', who: FRIENDS[2], follow: true, text: 'купила место в Лиге 1 BIG 5 за 315 купонов', cta: ['Смотреть', 'tn:big5:g5:auction'] },
    { id: 'm1', f: 'tour', day: 'Вчера', kind: 'market', title: 'Биржа', text: 'Самый большой рост дня — Фенербахче +9,4%', cta: ['На биржу', 'wallet'] },
    { id: 'c1', f: 'tour', day: 'Вчера', kind: 'news', img: LOGO.acl, title: 'Чемпион июля', text: 'Alliance Champions League выиграли «Горячие Головы»', cta: ['Сводка', 'tn:bofp:acl:sum'] },
  ];
  const FILTERS = [['all', 'Все'], ['me', 'Для меня'], ['fr', 'Друзья'], ['al', 'Альянс'], ['tour', 'Турниры']];

  const S = { f: 'all', seen: new Set(), done: new Set(), tips: new Set(), story: null, slide: 0 };
  const load = () => { try { const v = JSON.parse(localStorage.getItem('bofp-news') || '{}'); (v.seen || []).forEach(x => S.seen.add(x)); (v.tips || []).forEach(x => S.tips.add(x)); } catch (e) { /* private mode */ } };
  const save = () => { try { localStorage.setItem('bofp-news', JSON.stringify({ seen: [...S.seen], tips: [...S.tips] })); } catch (e) { /* private mode */ } };

  const art = s => s.img ? `<img src="${esc(s.img)}" alt="">` : `<span class="nw-emo">${s.icon || '⚽'}</span>`;
  function storiesRow() {
    const list = [...STORIES.filter(s => !S.seen.has(s.id)), ...STORIES.filter(s => S.seen.has(s.id))];
    return `<div class="nw-stories" role="list">${list.map(s => `<button class="nw-st ${S.seen.has(s.id) ? 'seen' : ''} ${s.ring === 'urgent' ? 'urgent' : ''}" data-story="${s.id}" role="listitem"><span class="nw-ring"><span class="nw-in">${art(s)}</span></span><span class="nw-lb">${esc(s.title)}</span></button>`).join('')}</div>`;
  }
  const av = ([n, i]) => `<img class="nw-av" src="${TIMG(i)}" alt="" loading="lazy">`;
  const btn = c => c ? `<button class="nw-cta" data-go="${esc(c[1])}">${esc(c[0])}</button>` : '';
  // a match is two lines, scores on the right (project rule)
  const match = ([h, a, sc]) => `<div class="m done nw-m"><span class="m-time num"></span><div class="m-teams"><div class="m-team ${sc[0] < sc[1] ? 'lose' : ''}">${crest(h)}<span class="nm">${esc(h)}</span></div><div class="m-team ${sc[1] < sc[0] ? 'lose' : ''}">${crest(a)}<span class="nm">${esc(a)}</span></div></div><div class="m-sc num done"><span>${sc[0]}</span><span>${sc[1]}</span></div></div>`;
  function card(x) {
    if (x.kind === 'act') return `<div class="nw-c nw-act" data-id="${x.id}"><span class="nw-ic">${x.icon}</span><div class="nw-tx"><b>${esc(x.title)}</b><small>${esc(x.text)}</small></div><div class="nw-rt"><span class="nw-tm num">${esc(x.timer)}</span>${btn(x.cta)}</div></div>`;
    if (x.kind === 'result') return `<div class="nw-c" data-id="${x.id}" data-go="${esc(x.cta[1])}"><div class="nw-hd"><b>${esc(x.title)}</b><small>${esc(x.text)}</small></div>${match(x.match)}<div class="nw-ft"><span class="nw-big num">${esc(x.big)}</span><span>${esc(x.sub)}</span>${btn(x.cta)}</div></div>`;
    if (x.kind === 'friend') return `<div class="nw-c fr" data-id="${x.id}">${av(x.who)}<div class="nw-tx"><b>${esc(x.who[0])}</b>${x.follow ? '<span class="nw-fl">вы следите</span>' : ''}<small>${esc(x.text)}</small></div>${btn(x.cta)}</div>`;
    if (x.kind === 'group') return `<div class="nw-c fr" data-id="${x.id}"><span class="nw-stack">${x.who.slice(0, 3).map(av).join('')}</span><div class="nw-tx"><small>${esc(x.text)}</small></div>${btn(x.cta)}</div>`;
    if (x.kind === 'tip') return `<div class="nw-c tip" data-id="${x.id}"><span class="nw-ic">💡</span><div class="nw-tx"><b>${esc(x.title)}</b><small>${esc(x.text)}</small></div><button class="nw-ok" data-tip="${x.id}">Понятно</button></div>`;
    return `<div class="nw-c" data-id="${x.id}" data-go="${esc(x.cta[1])}"><div class="nw-row">${x.img ? `<img class="nw-lg" src="${esc(x.img)}" alt="">` : `<span class="nw-ic">${x.kind === 'market' ? '📈' : x.kind === 'alliance' ? '🛡️' : '📰'}</span>`}<div class="nw-tx"><b>${esc(x.title)}</b><small>${esc(x.text)}</small></div></div>${btn(x.cta)}</div>`;
  }
  function feed() {
    const shown = FEED.filter(x => (S.f === 'all' || x.f === S.f) && !S.done.has(x.id) && !(x.kind === 'tip' && S.tips.has(x.id)));
    const pins = shown.filter(x => x.pin), rest = shown.filter(x => !x.pin);
    const days = [...new Set(rest.map(x => x.day))];
    return (pins.length ? `<h3 class="nw-h">Нужно ваше действие <i class="cnt">${pins.length}</i></h3>${pins.map(card).join('')}` : '')
      + days.map(d => `<h3 class="nw-h">${d}</h3>${rest.filter(x => x.day === d).map(card).join('')}`).join('')
      + (shown.length ? '' : '<p class="nw-empty">Здесь пока пусто</p>');
  }
  function render() {
    const el = q('#news'); if (!el) return;
    const sc = q('#news .nw-sc'), top = sc ? sc.scrollTop : 0;
    el.innerHTML = `<div class="nw-bar"><h1>Новости</h1>${meBar()}</div>
      <div class="nw-sc">${storiesRow()}<div class="nw-chips">${FILTERS.map(([k, l]) => `<button class="chip2" data-nf="${k}" aria-selected="${S.f === k}">${l}</button>`).join('')}</div><div class="nw-feed">${feed()}</div></div>`;
    const n = q('#news .nw-sc'); if (n) n.scrollTop = top;
    badge();
  }
  // a dot on the tab while something for you is new
  function badge() {
    const t = q('#tabbar [data-tab="news"]'); if (!t) return;
    const fresh = STORIES.some(s => s.kind === 'me' && !S.seen.has(s.id)) || FEED.some(x => x.pin && !S.done.has(x.id));
    let d = t.querySelector('.ndot'); if (fresh && !d) { d = document.createElement('i'); d.className = 'ndot'; t.appendChild(d); } else if (!fresh && d) d.remove();
  }

  /* ---------- the story viewer: progress bars, tap right/left, swipe down to close, one button ---------- */
  let timer = null;
  function openStory(id) {
    S.story = STORIES.find(s => s.id === id); S.slide = 0; S.seen.add(id); save();
    q('#nwStory').hidden = false; drawStory();
  }
  function drawStory() {
    const s = S.story; if (!s) return;
    const sl = s.slides[S.slide];
    q('#nwStory').innerHTML = `<div class="nw-sv ${s.ring === 'urgent' ? 'urgent' : ''}"><div class="nw-bars">${s.slides.map((_, i) => `<i class="${i < S.slide ? 'nw-full' : i === S.slide ? 'nw-run' : ''}"><b style="animation-duration:${STORY_SEC}ms"></b></i>`).join('')}</div>
      <div class="nw-top"><span class="nw-lg">${art(s)}</span><b>${esc(s.title)}</b><button class="nw-x" data-sclose aria-label="Закрыть">✕</button></div>
      <div class="nw-body"><small>${esc(sl.h)}</small><p>${esc(sl.t)}</p>${sl.big ? `<div class="nw-big num">${esc(sl.big)}</div><span class="nw-sub">${esc(sl.sub || '')}</span>` : ''}</div>
      <span class="nw-tap nw-l" data-sprev></span><span class="nw-tap nw-r" data-snext></span>
      <button class="nw-scta" data-go="${esc(s.cta[1])}">${esc(s.cta[0])}</button></div>`;
    clearTimeout(timer); timer = setTimeout(next, STORY_SEC);
  }
  function next() {
    if (!S.story) return;
    if (S.slide < S.story.slides.length - 1) { S.slide++; return drawStory(); }
    const list = STORIES, i = list.indexOf(S.story), nx = list.slice(i + 1).find(s => !S.seen.has(s.id));
    if (nx) return openStory(nx.id);
    closeStory();
  }
  function prev() { if (S.slide > 0) { S.slide--; drawStory(); } }
  function closeStory() { clearTimeout(timer); S.story = null; const v = q('#nwStory'); v.hidden = true; v.innerHTML = ''; render(); }

  /* ---------- where a button leads ---------- */
  function go(to) {
    if (S.story) closeStory();
    const [k, a, b, c] = to.split(':');
    if (k === 'tn' && window.TN) return TN.open(a === 'big5' ? { kind: 'big5', code: b, tab: c } : { kind: a, code: b, tab: c });
    if (k === 'ar' && window.AR) return AR.open();
    if (k === 'pr' && window.PR) return PR.open();
    if (k === 'wallet') return q('#tabbar [data-tab="wallet"]').click();
    if (k === 'toast') return toast(to.slice(6));
  }

  function show(on) {
    q('#news').hidden = !on;
    document.documentElement.classList.toggle('on-news', on);
    if (on) {
      document.querySelectorAll('#tabbar .tab').forEach(b => b.toggleAttribute('aria-current', false));
      setTimeout(() => { document.querySelectorAll('#tabbar .tab').forEach(b => b.toggleAttribute('aria-current', false)); q('#tabbar [data-tab="news"]').setAttribute('aria-current', 'page'); }, 0);
      render(); q('#news .nw-sc').scrollTop = 0;
    } else if (S.story) closeStory();
  }

  const wait = setInterval(() => {
    if (typeof esc !== 'function' || typeof meBar !== 'function' || !q('#tabbar [data-tab="news"]')) return;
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
      const tip = t.closest('[data-tip]'); if (tip) { S.tips.add(tip.dataset.tip); save(); return render(); }
      const g = t.closest('[data-go]'); if (g) { const c = g.closest('.nw-c.nw-act'); if (c) { S.done.add(c.dataset.id); render(); } return go(g.dataset.go); }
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
    badge();
    window.NEWS = { show, openStory, closeStory, S, render };
  }, 50);
})();
