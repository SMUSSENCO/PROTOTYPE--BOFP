/* Player rating («Рейтинг игроков альянсов», formerly «Рейтинг игроков / отбор в сборные альянсов»): opened from «Все турниры».
   An alliance is chosen by its conference (compass sheet) and colour; the month sits under the title.
   The table first shows the name and the totals; a swipe left opens the detail by tournament (И · Г · А), a swipe right folds it.
   «Коэффициент сложности турнира» weighs goals and assists by the tournament. The top 11 make the alliance squad.
   Demo data for now. Uses globals from app.js: esc, toast, ME; window.AR (alliances.js) for conferences and months. */
(() => {
  const q = s => document.querySelector(s);
  // short names keep the columns narrow (full names are in the description)
  const TOUR = [['tot', 'Общий'], ['b1', 'BIG 5 Л1'], ['atc', 'ATC'], ['acl', 'ACL'], ['ael', 'AEL'], ['acol', 'AECL'], ['cor', 'CoR'], ['b2', 'BIG 5 Л2'], ['b3', 'BIG 5 Л3'], ['b4', 'BIG 5 Л4']];
  const FULL = { b1: 'BIG 5 · Лига 1', atc: 'Alliance Teams Cup', acl: 'Alliance Champions League', ael: 'Alliance Europa League', acol: 'Alliance Conference League', cor: 'Cup of Random', b2: 'BIG 5 · Лига 2', b3: 'BIG 5 · Лига 3', b4: 'BIG 5 · Лига 4' };
  const kx = v => `×${String(v).replace('.', ',')}`;
  const K = { b1: 1.5, atc: 1.75, acl: 2, ael: 1.75, acol: 1.5, cor: 1.25, b2: 1.25, b3: 1, b4: 0.75 };   // tournament difficulty
  const SQUAD = 11;
  const NAMES = ['Виктор Белых', 'Шурочка Жадная', 'Мария Авелова', 'Zhas Zhauyrov', 'TerraAction', 'Мира Ветрова', 'Василь Козеріг', 'Vano12', 'Гинтарас Ясикявичус',
    'Никита Судьин', 'Владимир Минаев', 'Арман Сейткали', 'Dmitry K.', 'Алия Нурланова', 'Олег Миронов', 'Bauyrzhan', 'Ерлан Ахметов', 'Sergio Ramos 77', 'Тимур Юсупов',
    'Катя Ли', 'Максим Орлов', 'Rustam B.', 'Данияр Касымов', 'Елена Ким', 'Игорь Пак', 'NightFox', 'Асель Жумабаева', 'Павел Громов', 'Айдос Сериков', 'Mister Goal',
    'Руслан Абдуллаев', 'Света Ветер', 'Нурсултан Ибраев', 'Kairat 10', 'Андрей Белов', 'Жанна Омарова', 'Lucky Seven', 'Артём Зуев', 'Санжар Тлеуов', 'Ольга Сахно'];
  const TEAMS = ['Red n black', 'Galaxy Team', 'ER', 'Ширли-мырли', 'Чумацький Шлях', 'Кинограи', 'Сникерс', 'TOMSK', 'Anarbest', 'Космос', 'Сойма', 'FC Legenda'];

  let seed = 1;
  const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const hashS = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h || 1; };
  const ME_NAME = 'Юрий Смусенко';

  // one alliance, one month: ~40 players with their tournaments
  const CACHE = new Map();
  function squad(conf, col, month) {
    const key = `${conf}|${col}|${month}`; if (CACHE.has(key)) return CACHE.get(key);
    seed = hashS(key);
    const mk = (name, i) => {
      const liga = i < 12 ? 1 : 1 + Math.floor(rnd() * 4), st = {};
      const b = `b${liga}`; st[b] = { mp: 15 + Math.floor(rnd() * 5), g: Math.floor(rnd() * 8), a: Math.floor(rnd() * 5) };
      for (const t of ['atc', 'acl', 'ael', 'acol', 'cor']) if (rnd() < 0.28) st[t] = { mp: 3 + Math.floor(rnd() * 5), g: Math.floor(rnd() * 4), a: Math.floor(rnd() * 3) };
      return { name, liga, team: TEAMS[Math.floor(rnd() * TEAMS.length)], img: rnd() < 0.8 ? `assets/teams/t${String(1 + Math.floor(rnd() * 53)).padStart(2, '0')}.webp` : null, st, me: false };
    };
    const list = NAMES.map(mk);
    // you are in your own alliance only, with your avatar and your numbers (not a stub that changes)
    if (mine(conf, col)) list.push({ name: ME_NAME, liga: 1, team: ME.team, img: ME_IMG, me: true, st: { b1: { mp: 19, g: 2, a: 1 }, atc: { mp: 3, g: 0, a: 1 } } });
    CACHE.set(key, list); return list;
  }
  const CONF_OF = { Northern: 'n', 'North-Eastern': 'ne', Eastern: 'e', 'South-Eastern': 'se', Southern: 's', 'South-Western': 'sw', Western: 'w', 'North-Western': 'nw' };
  const MY = (() => { const p = ME.alliance.split(' '), col = p.pop(); return { conf: CONF_OF[p.join(' ')], col }; })();
  const mine = (conf, col) => conf === MY.conf && col === MY.col;
  const total = (p, k) => {
    const out = { mp: 0, g: 0, a: 0 };
    for (const [t, v] of Object.entries(p.st)) { const w = k ? K[t] : 1; out.mp += v.mp; out.g += v.g * w; out.a += v.a * w; }
    return out;
  };

  const S = { conf: MY.conf, col: MY.col, month: null, coef: false, det: false, menu: false, rose: false, info: false };
  const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>';
  const CHEV = (up = false) => `<svg class="chv" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${up ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'}"/></svg>`;
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>';
  const INFO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/></svg>';
  const num = (v, k) => k ? v.toFixed(2) : String(v);
  const avatar = p => p.img ? `<img class="pr-av" src="${esc(p.img)}" alt="" loading="lazy">` : `<span class="pr-av ini" style="--h:${hashS(p.name) % 360}">${esc(p.name.split(' ').map(w => w[0]).join('').slice(0, 2))}</span>`;

  function table() {
    const k = S.coef, list = squad(S.conf, S.col, S.month).map(p => ({ p, t: total(p, k) }))
      .sort((x, y) => y.t.g - x.t.g || y.t.a - x.t.a || x.t.mp - y.t.mp);
    const cols = S.det ? TOUR : TOUR.slice(0, 1);
    const cell = (p, t, key) => {
      const v = key === 'tot' ? t : p.st[key] ? { mp: p.st[key].mp, g: p.st[key].g * (k ? K[key] : 1), a: p.st[key].a * (k ? K[key] : 1) } : null;
      return v ? `<td class="g0">${v.mp}</td><td class="${k ? 'k' : ''}">${num(v.g, k)}</td><td class="${k ? 'k' : ''}">${num(v.a, k)}</td>` : '<td class="g0">–</td><td>–</td><td>–</td>';
    };
    const row = ({ p, t }, i, cls = '') => `<tr class="${i < SQUAD ? 'in' : ''} ${p.me ? 'me' : ''} ${cls}"><td class="st n">${i + 1}</td>
      <td class="st w"><span class="pr-who">${avatar(p)}<span class="tx"><b>${esc(p.name)}${p.me ? ' <em>Вы</em>' : ''}</b><small>Лига ${p.liga} · ${esc(p.team)}</small></span></span></td>${cols.map(([c]) => cell(p, t, c)).join('')}</tr>`;
    const meI = list.findIndex(x => x.p.me), me = list[meI];
    return `<p class="pr-hint">${S.det ? '››› Проведите вправо, чтобы свернуть' : '‹‹‹ Проведите влево для детализации'}</p>
      <div class="pr-hs ${S.det ? 'det' : ''}"><table class="pr-t"><thead><tr><th class="st n" rowspan="2">#</th><th class="st w" rowspan="2">${S.det ? '' : 'Название'}</th>${cols.map(([c, l]) => `<th class="grp" colspan="3" title="${esc(FULL[c] || l)}">${esc(l)}${k && K[c] ? ` <i class="kx">${kx(K[c])}</i>` : ''}</th>`).join('')}</tr>
        <tr>${cols.map(() => '<th class="g0">И</th><th>Г</th><th>А</th>').join('')}</tr></thead>
        <tbody>${list.map((x, i) => row(x, i)).join('')}</tbody></table></div>
      ${me ? `<button class="pr-pin" data-prme aria-label="Показать меня в таблице"><span class="n num">${meI + 1}</span>${avatar(me.p)}<span class="tx"><b>Вы</b><small>Лига ${me.p.liga} · ${esc(me.p.team)}</small></span>
        <span class="v num">${me.t.mp}</span><span class="v num ${k ? 'k' : ''}">${num(me.t.g, k)}</span><span class="v num ${k ? 'k' : ''}">${num(me.t.a, k)}</span></button>` : ''}<div class="tr-end"></div>`;
  }
  function confRow() {
    const ar = window.AR;
    return `<div class="pr-nav"><button class="ar-cbtn" data-prrose aria-label="Выбрать конференцию">${ar.emblem(S.conf)}<span>${ar.confName(S.conf)}</span>${CHEV()}</button>
      <div class="pr-cols" role="radiogroup" aria-label="Альянс">${ar.COLORS.map(([c, hex]) => `<button role="radio" data-prcol="${c}" aria-checked="${S.col === c}" style="--c:${hex}">${c}</button>`).join('')}</div></div>`;
  }
  function rose() {
    const ar = window.AR;
    return `<div class="ar-rose-bg" data-prclose></div><div class="ar-rose" role="dialog" aria-label="Выбор конференции"><span class="grab"></span><b class="ar-rt">Конференция</b>
      <div class="ar-grid">${ar.GRID.map(k => k === 'all' ? '<span></span>' : `<button data-prconf="${k}" aria-pressed="${S.conf === k}">${ar.emblem(k)}<span>${ar.CONF.find(c => c.k === k).ru}</span></button>`).join('')}</div></div>`;
  }
  function info() {
    return `<div class="ar-rose-bg" data-prclose></div><div class="ar-rose pr-info" role="dialog" aria-label="Описание"><span class="grab"></span><b class="ar-rt">Рейтинг игроков альянсов</b>
      <p>Рейтинг собирает голы (Г) и передачи (А) игроков альянса за месяц во всех турнирах. Первые ${SQUAD} — в составе сборной альянса (зелёная полоса слева).</p>
      <p>С «Коэффициентом сложности турнира» голы и передачи умножаются на коэффициент турнира:</p>
      <ul>${TOUR.slice(1).map(([t, l]) => `<li><span><b>${esc(l)}</b> — ${esc(FULL[t])}</span><b>${kx(K[t])}</b></li>`).join('')}</ul></div>`;
  }
  function render() {
    const el = q('#pr'), ar = window.AR; if (!ar) return;
    if (!S.month) S.month = ar.MONTHS[0];
    const head = `<div class="ar-bar"><button class="ib" data-prback aria-label="Назад">${BACK}</button>
      <button class="ar-ttl" data-prmenu><b>Рейтинг игроков альянсов${CHEV(S.menu)}</b><small>${S.month}</small></button>${meBar()}</div>`;
    const menu = `<div class="ar-menu" role="listbox" aria-label="Месяц">${ar.MONTHS.map(m => `<button role="option" data-prmonth="${m}" aria-selected="${m === S.month}">${m}${m === S.month ? CHECK : ''}</button>`).join('')}</div>`;
    el.innerHTML = head + (S.menu ? menu : `<div class="ar-scroll">${confRow()}
      <div class="pr-coef"><span>Коэффициент сложности турнира</span><button class="ib pr-i" data-prinfo aria-label="Описание">${INFO}</button><button class="pr-sw" role="switch" data-prcoef aria-checked="${S.coef}" aria-label="Коэффициент сложности турнира"><i></i></button></div>
      ${table()}</div>`);
    q('#prSheet').innerHTML = S.rose ? rose() : S.info ? info() : '';
  }
  const keep = fn => { const sc = q('#pr .ar-scroll'), top = sc ? sc.scrollTop : 0; fn(); const n = q('#pr .ar-scroll'); if (n) n.scrollTop = top; };
  function open() { S.menu = false; S.rose = false; S.info = false; S.det = false; render(); q('#pr').hidden = false; q('#pr .ar-scroll') && (q('#pr .ar-scroll').scrollTop = 0); }
  function close() { S.rose = S.info = false; q('#prSheet').innerHTML = ''; q('#pr').hidden = true; }
  // a tap on your pinned row brings the list to where you are (owner's rule)
  function toMe() {
    const sc = q('#pr .ar-scroll'), r = q('#pr tr.me'); if (!sc || !r) return;
    sc.scrollTo({ top: sc.scrollTop + r.getBoundingClientRect().top - sc.getBoundingClientRect().top - sc.clientHeight / 2 + r.offsetHeight / 2, behavior: 'smooth' });
    r.classList.remove('flash'); void r.offsetWidth; r.classList.add('flash');
  }
  const setDet = on => { if (S.det === on) return; S.det = on; keep(render); if (!on) return; const hs = q('#pr .pr-hs'); if (hs) hs.scrollLeft = 0; };

  const wait = setInterval(() => {
    if (typeof esc !== 'function' || !document.body || !window.AR) return;
    clearInterval(wait);
    const el = document.createElement('section'); el.className = 'ar'; el.id = 'pr'; el.hidden = true; el.setAttribute('aria-label', 'Рейтинг игроков альянсов');
    document.body.appendChild(el);
    const sh = document.createElement('div'); sh.id = 'prSheet'; document.body.appendChild(sh);
    const onClick = e => {
      const b = e.target.closest('button, [data-prclose]'); if (!b) return;
      const d = b.dataset;
      if (d.prback != null) { if (S.menu) { S.menu = false; return render(); } return close(); }
      if (d.prmenu != null) { S.menu = !S.menu; return render(); }
      if (d.prmonth) { S.month = d.prmonth; S.menu = false; return render(); }
      if (d.prinfo != null) { S.info = true; return keep(render); }
      if (d.prrose != null) { S.rose = true; return keep(render); }
      if (d.prclose != null) { S.rose = S.info = false; return keep(render); }
      if (d.prconf) { S.conf = d.prconf; S.rose = false; return keep(render); }
      if (d.prcol) { S.col = d.prcol; return keep(render); }
      if (d.prcoef != null) { S.coef = !S.coef; return keep(render); }
      if (d.prme != null) return toMe();
    };
    el.addEventListener('click', onClick); sh.addEventListener('click', onClick);
    // a swipe left on the table opens the detail; a swipe right at its left edge folds it back
    let x0 = null, y0 = 0, sl = 0;
    el.addEventListener('touchstart', e => { const hs = e.target.closest('.pr-hs'); x0 = hs ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; sl = hs ? hs.scrollLeft : 0; }, { passive: true });
    el.addEventListener('touchend', e => {
      if (x0 == null) return; const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      if (dx < 0 && !S.det) setDet(true); else if (dx > 0 && S.det && sl <= 2) setDet(false);
    }, { passive: true });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) { if (S.rose || S.info) { S.rose = S.info = false; keep(render); } else close(); } });
    window.PR = { open, close, S, setDet, render, toMe };
  }, 50);
})();
