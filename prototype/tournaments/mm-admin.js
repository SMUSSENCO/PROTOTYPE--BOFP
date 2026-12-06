/* Market maker admin (owner only): on/off switch, every stock's fair and quoted price, inventory skew,
   league table input, the bot's journal and its reaction time. Data: public.mm_admin() / mm_admin_set() on the server.
   Uses globals from app.js: esc, toast, crest. */
(() => {
  const q = s => document.querySelector(s);
  const fmt = (n, d = 0) => n == null ? '—' : Number(n).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 2) => v == null ? '—' : `${fmt(v * 100, d)}%`;
  const time = t => t ? new Date(t).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Moscow' }) : '—';
  const ago = t => { if (!t) return 'нет данных'; const s = Math.round((Date.now() - Date.parse(t)) / 1000); return s < 90 ? `${s} с назад` : s < 5400 ? `${Math.round(s / 60)} мин назад` : `${Math.round(s / 3600)} ч назад`; };
  const LG = { epl: 'АПЛ', bundesliga: 'Бундеслига', laliga: 'Ла Лига', seriea: 'Серия А', ligue1: 'Лига 1', por: 'Португалия' };
  const EC = { ucl: 'ЛЧ', uel: 'ЛЕ', uecl: 'ЛК' };
  const ACT = { requote: 'Перестановка сетки', enabled: 'Бот включён', disabled: 'Бот выключен', stopped: 'Заявки бота сняты', buyout: 'Выкуп акций у держателей', ingest: 'Данные FlashScore', error: 'Ошибка' };
  let D = null, timer = null, busy = false, tab = 'clubs';

  async function load() {
    try { D = await window.Market.mmAdmin(); draw(); }
    catch (e) { q('#sxBot').innerHTML = head() + `<p class="mb-err">Нет доступа: ${esc(window.Market.ru(e))}. Экран доступен только аккаунту owner.</p>`; }
  }
  const head = () => `<div class="sx-ch"><button class="ib" data-botclose aria-label="Назад"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg></button><span class="ttl">Маркетмейкер</span><span style="width:40px"></span></div>`;

  function draw() {
    const c = D.config, r = D.reaction || {}, w = D.wallet || {}, f = D.feeds || {};
    const clubs = (D.clubs || []).map(x => {
      const qv = +x.q || 0, qw = Math.min(50, Math.abs(qv) * 50);
      return `<div class="mb-row"><span class="nm">${crest(x.name)}<b>${esc(x.name)}</b><small>${LG[x.league] || x.league} · #${x.rank} · спред ${pct(x.spread)}</small></span>
        <span class="num">${fmt(x.p_fair)}<small>${x.p_base ? `база ${fmt(x.p_base)}` : 'цена рынка'}</small></span>
        <span class="num">${fmt(x.p_mid)}<small>${fmt(x.bid)} / ${fmt(x.ask)}</small></span>
        <span class="num"><i class="qbar"><i class="${qv < 0 ? 'neg' : 'pos'}" style="width:${qw}%;${qv < 0 ? `right:50%` : `left:50%`}"></i></i>${fmt(qv, 2)}<small>${fmt(x.q_now)} / ${fmt(x.q_target)}</small></span>
        <span class="num">${x.table ? `${x.table.pos} м · ${x.table.points} о` : '—'}<small>${x.chance == null ? 'нет таблицы' : `шанс ${pct(x.chance, 0)}`}${x.ec ? ` · ${EC[x.ec.comp]} ${x.ec.pos}` : ''}</small></span></div>`;
    }).join('');
    const log = (D.log || []).map(l => {
      const d = l.detail || {};
      const why = d.after ? `после сделки: ${esc(d.after.buyer)} купил у ${esc(d.after.seller)} ${fmt(d.after.qty)} акц. по ${fmt(d.after.price)}`
        : { fair: 'пересчёт цены по таблицам (раз в минуту)', enabled: 'бот включён', anchor: 'новый дневной коридор', fix: 'обновление правил бота', tick: 'плановая проверка' }[d.reason] || esc(d.reason || '');
      const lv = (arr, cls, lab) => (arr || []).map(([p, n]) => `<i class="${cls}">${lab} ${fmt(n)} × ${fmt(p)}</i>`).join('');
      const what = l.action === 'requote' ? `${why}<br>центр ${fmt(d.p_mid, 1)} · перекос q ${fmt(+d.q, 3)} · запас ${fmt(d.inventory)} из ${fmt(d.target)} · снято ${d.cancelled}, выставлено ${d.placed}<span class="ord">${lv(d.asks, 's', 'продажа')}${lv(d.bids, 'b', 'покупка')}</span>`
        : l.action === 'buyout' ? `${fmt(d.shares)} акц. за ${fmt(d.coins)} коинов, начислено ${fmt(d.credited)}`
        : l.action === 'ingest' ? `строк таблиц ${d.table_rows}, еврокубки ${d.eurocups}, лайв ${d.live}`
        : l.action === 'error' ? esc(d.error || '') : l.action === 'stopped' ? `снято ${d.cancelled}` : esc(d.by || '');
      return `<div class="mb-log ${l.action}"><span class="num">${time(l.at)}</span><span><b>${ACT[l.action] || l.action}${l.name ? ` · ${esc(l.name)}` : ''}</b><small>${what}</small></span><span class="num">${l.ms != null ? `${fmt(l.ms, 0)} мс` : ''}</span></div>`;
    }).join('');
    q('#sxBot').innerHTML = head() + `<div class="sx-cb mb">
      <div class="mb-top"><div><b>${c.enabled ? 'Работает' : 'Выключен'}</b><small>${c.enabled ? 'Ставит и переставляет заявки' : 'Заявок бота нет в стакане'}</small></div>
        <button class="mb-sw ${c.enabled ? 'on' : ''}" data-botsw role="switch" aria-checked="${c.enabled}" aria-label="Включить или выключить бота" ${busy ? 'disabled' : ''}><i></i></button></div>
      <div class="mb-kpi">
        <div><small>Реакция за час</small><b class="num">${r.n ? `${fmt(r.avg_ms, 0)} мс` : '—'}</b><small>макс. ${r.n ? `${fmt(r.max_ms, 0)} мс` : '—'} · ${fmt(r.n)} раз</small></div>
        <div><small>Коины бота</small><b class="num">${fmt((w.available || 0) / 100)}</b><small>в заявках ${fmt((w.locked || 0) / 100)}</small></div>
        <div><small>FlashScore</small><b>${ago(f.tables)}</b><small>еврокубки: ${ago(f.eurocups)}</small></div>
      </div>
      <p class="mb-note">Цена: P_fair = средняя цена × сила / средняя сила × шанс на еврокубки (без таблицы — цена рынка). P_mid сдвигается от перекоса запаса q, не дальше ±${fmt(c.corridor * 100)}% в сутки. Запас: ${fmt(c.target_share * 100)}% акций, в сетке ${fmt(c.book_share * 100)}%.</p>
      <div class="seg mb-tabs" role="tablist">${[['clubs', 'Клубы'], ['log', 'Журнал']].map(([k, l]) => `<button role="tab" data-bottab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      ${tab === 'clubs' ? `<div class="mb-th"><span>Клуб</span><span>P_fair</span><span>P_mid<small>покупка / продажа</small></span><span>Перекос q<small>запас / цель</small></span><span>Таблица</span></div><div class="mb-list">${clubs}</div>`
        : `<div class="mb-list">${log || '<p class="sx-empty">Записей нет</p>'}</div>`}
    </div>`;
  }

  function open() { q('#sxBot').classList.add('show'); q('#sxBot').setAttribute('aria-hidden', 'false'); q('#sxBot').innerHTML = head() + '<p class="sx-empty">Загрузка…</p>'; load(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 3000); }
  function close() { q('#sxBot').classList.remove('show'); q('#sxBot').setAttribute('aria-hidden', 'true'); clearInterval(timer); }

  const wait = setInterval(() => {
    if (!q('#sxBot') || !window.Market || typeof esc !== 'function') return;
    clearInterval(wait);
    q('#sxBot').addEventListener('click', async e => {
      if (e.target.closest('[data-botclose]')) return close();
      const t = e.target.closest('[data-bottab]'); if (t) { tab = t.dataset.bottab; return draw(); }
      if (e.target.closest('[data-botsw]') && D && !busy) {
        const on = !D.config.enabled;
        if (!on && !confirm('Выключить маркетмейкера? Все его заявки будут сняты со стакана.')) return;
        busy = true; draw();
        try { await window.Market.mmSet(on); toast(on ? 'Маркетмейкер включается: сетка встанет за секунду' : 'Маркетмейкер выключен, заявки снимаются'); }
        catch (err) { toast(`Не получилось: ${window.Market.ru(err)}`); }
        busy = false; setTimeout(load, 1500);
      }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && q('#sxBot').classList.contains('show')) close(); });
    window.MMAdmin = { open, close };
  }, 50);
})();
