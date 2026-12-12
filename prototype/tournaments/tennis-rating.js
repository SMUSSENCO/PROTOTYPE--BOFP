/* Tennis rating («Теннисный рейтинг»): opened from «Все турниры» → Теннис.
   Two filter rows: the tour first (ATP · WTA · Микст), then what fits it
   (ATP/WTA: одиночный, парный, гонка, гонка пар; Микст: рейтинг, гонка). Your row stays pinned at the bottom.
   Demo data for now. Uses globals from app.js: esc, ME. */
(() => {
  const q = s => document.querySelector(s);
  const TOURS = [['atp', 'ATP'], ['wta', 'WTA'], ['mix', 'Микст']];
  const KINDS = { atp: [['single', 'Одиночный'], ['double', 'Парный'], ['race', 'Гонка'], ['race2', 'Гонка пар']],
    wta: [['single', 'Одиночный'], ['double', 'Парный'], ['race', 'Гонка'], ['race2', 'Гонка пар']], mix: [['rank', 'Рейтинг'], ['race', 'Гонка']] };
  const MEN = ['Mister Nobody', 'Anton Zaiats', 'Anar Zhauyrov', 'Коля Катревич', 'Rəhman Babayev', 'Dulat Kaliyev', 'Владимир Кузьмин', 'Damir Sattarov', 'Batu Khan',
    'Yarik Sviridenko', 'Керт Колдуэлл', 'William Erickson', 'Арман Сейткали', 'Олег Миронов', 'Bauyrzhan', 'Тимур Юсупов', 'Rustam B.', 'Игорь Пак', 'Павел Громов', 'Kairat 10',
    'Андрей Белов', 'Артём Зуев', 'Санжар Тлеуов', 'Максим Орлов', 'Данияр Касымов'];
  const WOMEN = ['Алия Нурланова', 'Катя Ли', 'Елена Ким', 'Асель Жумабаева', 'Света Ветер', 'Жанна Омарова', 'Ольга Сахно', 'Мира Ветрова', 'Шурочка Жадная', 'Мария Авелова',
    'Anna Volkova', 'Dana Serik', 'Ирина Лебедь', 'Madina K.', 'Sofia Grey', 'Айгерим Бекова', 'Полина Рябова', 'Lena Stone', 'Камила Ахметова', 'Вера Ткач'];
  const TEAMS = ['Anarbest', 'Пехбурти Юнайтед', 'Ukraine', 'ShmurnovTime', 'Kazakhstan', 'Peski.ru-2', '◆ FORTUNE ◆', 'Yeke Mongγol Ulus', 'миру-МИР', 'Vinetime', 'TOMSK'];
  const DOTS = ['#F5C451', '#F2545B', '#5BD07A', '#5AA9FF'];   // alliance colour of the player

  let seed = 1;
  const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
  const hashS = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h || 1; };
  const CACHE = new Map();
  function list(tour, kind) {
    const key = tour + kind; if (CACHE.has(key)) return CACHE.get(key);
    seed = hashS(key);
    const names = tour === 'atp' ? MEN : tour === 'wta' ? WOMEN : MEN.slice(0, 12).flatMap((m, i) => [`${m} / ${WOMEN[i]}`]);
    const pairs = kind === 'double' || kind === 'race2';
    const pool = pairs ? names.slice(0, 20).map((n, i) => `${n.split(' ')[0]} / ${names[(i + 7) % names.length].split(' ')[0]}`) : names;
    let pts = (kind.startsWith('race') ? 2600 : 6300) + Math.floor(rnd() * 300);
    const out = pool.map((name, i) => {
      const row = { name, team: TEAMS[Math.floor(rnd() * TEAMS.length)], t: 12 + Math.floor(rnd() * 7), pts, dot: DOTS[Math.floor(rnd() * 4)], img: rnd() < 0.75 ? `assets/teams/t${String(1 + Math.floor(rnd() * 53)).padStart(2, '0')}.webp` : null };
      pts = Math.max(40, Math.round(pts * (i < 2 ? 0.7 : 0.93 - rnd() * 0.04)));
      return row;
    });
    const me = { name: 'Вы', team: ME.team, t: 2, pts: 25, dot: DOTS[2], img: ME_IMG, me: true, rank: 493 };   // your own account, the same everywhere
    CACHE.set(key, { out, me }); return { out, me };
  }

  const S = { tour: 'atp', kind: 'single' };
  const BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>';
  const av = p => `<span class="tr-avw">${p.img ? `<img class="pr-av" src="${esc(p.img)}" alt="" loading="lazy">` : `<span class="pr-av ini" style="--h:${hashS(p.name || 'me') % 360}">${p.me ? 'Я' : esc(p.name.slice(0, 2))}</span>`}<i style="background:${p.dot}"></i></span>`;
  const row = (p, i) => `<div class="tr-r ${p.me ? 'me' : ''}" ${p.me ? 'data-trme role="button" tabindex="0" aria-label="Показать меня в рейтинге"' : ''}><span class="tr-p num">${p.me ? p.rank : i + 1}</span>${av(p)}<span class="tx"><b>${p.me ? 'Вы' : esc(p.name)}</b><small>${esc(p.team)}</small></span><span class="tr-t num">${p.t}</span><span class="tr-o num">${p.pts}</span></div>`;
  function render() {
    const el = q('#trn'), { out, me } = list(S.tour, S.kind);
    el.innerHTML = `<div class="ar-bar"><button class="ib" data-trback aria-label="Назад">${BACK}</button><span class="ar-ttl"><b>Теннисный рейтинг</b></span>${meBar()}</div>
      <div class="ar-scroll">
        <div class="tr-f"><div class="seg tr-tour" role="tablist" aria-label="Тур">${TOURS.map(([k, l]) => `<button role="tab" data-trtour="${k}" aria-selected="${S.tour === k}">${l}</button>`).join('')}</div>
          <div class="ar-chips tr-kind" role="tablist">${KINDS[S.tour].map(([k, l]) => `<button class="ar-chip ${S.kind === k ? 'on' : ''}" data-trkind="${k}" aria-selected="${S.kind === k}">${l}</button>`).join('')}</div></div>
        <p class="tr-upd">Рейтинг обновлён 07.12.26, 12:00</p>
        <div class="tr-h"><span class="tr-p">#</span><span class="tx">Игрок</span><span class="tr-t">Т</span><span class="tr-o">О</span></div>
        <div class="tr-list">${out.map(row).join('')}${row(me)}</div><div class="tr-end"></div></div>`;
  }
  function open() { render(); q('#trn').hidden = false; q('#trn .ar-scroll').scrollTop = 0; }
  function close() { q('#trn').hidden = true; }

  const wait = setInterval(() => {
    if (typeof esc !== 'function' || !document.body) return;
    clearInterval(wait);
    const el = document.createElement('section'); el.className = 'ar'; el.id = 'trn'; el.hidden = true; el.setAttribute('aria-label', 'Теннисный рейтинг');
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      if (e.target.closest('[data-trme]')) { const sc = q('#trn .ar-scroll'); sc.scrollTo({ top: sc.scrollHeight, behavior: 'smooth' }); return; }   // you: down to your place
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.trback != null) return close();
      if (d.trtour) { S.tour = d.trtour; S.kind = KINDS[S.tour][0][0]; return render(); }
      if (d.trkind) { S.kind = d.trkind; return render(); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.hidden) close(); });
    window.TR = { open, close, S };
  }, 50);
})();
