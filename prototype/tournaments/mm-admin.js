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
  const ACT = { requote: 'Перестановка сетки', enabled: 'Бот включён', disabled: 'Бот выключен', stopped: 'Заявки бота сняты', buyout: 'Выкуп акций у держателей', ingest: 'Данные FlashScore', interest: 'Интерес болельщиков', error: 'Ошибка', later: 'Отложенные заявки' };
  let D = null, timer = null, busy = false, tab = 'clubs', touched = 0;

  async function load() {
    // no redraw while the list is being scrolled (it would stop the finger); the next refresh catches up
    try { D = await window.Market.mmAdmin(); if (Date.now() - touched > 2500) draw(); }
    catch (e) { q('#sxBot').innerHTML = head() + `<p class="mb-err">Нет доступа: ${esc(window.Market.ru(e))}. Экран доступен только аккаунту owner.</p>`; }
  }
  const head = () => `<div class="sx-ch"><button class="ib" data-botclose aria-label="Назад"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg></button><span class="ttl">Маркетмейкер</span><span style="width:40px"></span></div>`;

  // every club in one table: what the reference price is made of and where the bot's price is now
  function overview() {
    const k = (v, v0) => v == null || !v0 ? 1 : v / v0;
    const rows = (D.clubs || []).map(x => {
      const lg = x.strength == null ? null : x.strength - (+x.ec_bonus || 0), kS = k(x.strength, x.strength0), kE = k(x.e, x.e0), tot = kS * kE;
      const last = x.last || x.p_mid, dev = x.p_ref ? last / x.p_ref - 1 : 0;
      return `<tr><td>${crest(x.name)}${esc(x.name)}</td><td class="num">${lg == null ? '—' : fmt(lg, 2)}</td><td class="num">${x.ec_bonus ? fmt(+x.ec_bonus, 2) : '—'}</td>
        <td class="num">${x.chance == null ? '—' : pct(x.chance, 1)}</td><td class="num">${x.played != null ? `${x.played}/${x.games}` : '—'}</td><td class="num">${x.chance_adj == null ? '—' : pct(x.chance_adj, 1)}</td>
        <td class="num">${x.e == null ? '—' : fmt(+x.e, 3)}</td><td class="num">${fmt(x.base)}</td><td class="num">×${fmt(kS, 3)}</td><td class="num">×${fmt(kE, 3)}</td>
        <td class="num"><b>×${fmt(tot, 3)}</b></td><td class="num"><b>${fmt(x.p_ref)}</b></td><td class="num ${dev > 0.005 ? 'up' : dev < -0.005 ? 'dn' : ''}">${fmt(last)} (${dev > 0 ? '+' : ''}${fmt(dev * 100, 1)}%)</td></tr>`;
    }).join('');
    return `<div class="mb-ov"><p class="t">Опорные цены всех клубов</p><div class="w"><table>
      <thead><tr><th>Клуб</th><th>Лига</th><th>Еврокубки</th><th>Шанс по таблице</th><th>Сыграно</th><th>Шанс с учётом сезона</th><th>Множ. шанса</th><th>Старт</th><th>× сила</th><th>× шанс</th><th>Общий кф</th><th>Опорная</th><th>Последняя сделка</th></tr></thead><tbody>${rows}</tbody></table></div>
      <small>Опорная = Старт × общий кф; общий кф = (сила сейчас / сила на старте) × (множитель шанса сейчас / на старте). Сила = место в лиге × вес лиги + очки за место в еврокубке.
      Шанс с учётом сезона = 50% + (шанс по таблице − 50%) × доля сыгранных матчей. Множитель шанса: ниже 50% — от 0,30 до 1; выше 50% — от 1 до 1,20 (+20% за верное место в еврокубках).</small></div>`;
  }
  function draw() {
    const c = D.config, r = D.reaction || {}, w = D.wallet || {}, f = D.feeds || {};
    // one card per stock, every number with a plain label
    const clubs = (D.clubs || []).map(x => {
      const qv = +x.q || 0, qw = Math.min(50, Math.abs(qv) * 50);
      const shift = x.center ? x.p_mid / x.center - 1 : 0;
      const inv = qv > 0.05 ? `акций больше нормы → бот ставит свои цены на ${pct(-shift, 1)} ниже, чтобы у него чаще покупали`
        : qv < -0.05 ? `акций меньше нормы → бот ставит свои цены на ${pct(shift, 1)} выше, чтобы ему чаще продавали` : 'в норме, цены не сдвигает';
      // chance is a probability: 99.6 % is shown as «99,6 %», never as a flat 100 %
      const chP = x.chance == null ? null : x.chance >= 0.995 && x.chance < 1 ? '> 99,5%' : x.chance > 0 && x.chance < 0.005 ? '< 0,5%' : pct(x.chance, x.chance > 0.99 || x.chance < 0.01 ? 1 : 0);
      const k = (v, v0) => v == null || !v0 ? 1 : v / v0;
      const kS = k(x.strength, x.strength0), kE = k(x.e, x.e0);
      const sLeague = x.strength == null ? null : x.strength - (+x.ec_bonus || 0);
      const cor = +D.config.corridor || 0.3, ref = +x.p_ref || 0;
      const row = (name, val, note) => `<div class="fx"><span>${name}</span><b class="num">${val}</b><small>${note}</small></div>`;
      return `<div class="mb-club">
        <div class="h">${crest(x.name)}<b>${esc(x.name)}</b><small>${LG[x.league] || x.league} · #${x.rank} по цене · спред ${pct(x.spread)}</small></div>
        <div class="g">
          <span><small>Опорная цена</small><b class="num">${fmt(x.p_ref)}</b><small>${x.live ? `с голами ${fmt(x.p_fair)}` : 'куда бот ведёт цену'}</small></span>
          <span><small>Цена бота сейчас</small><b class="num">${fmt(x.p_mid)}</b><small>середина его заявок</small></span>
          <span><small>Таблица</small><b class="num">${x.table ? `${x.table.pos} место · ${x.table.points} очк.` : '—'}</b><small>${x.ec ? `${EC[x.ec.comp]}: ${x.ec.pos} место` : 'нет в еврокубках'}</small></span>
        </div>
        <div class="mb-fx">
          <p class="t">Как получилась опорная цена</p>
          ${row('Цена на старте', fmt(x.base), 'середина стакана в момент запуска бота')}
          ${row('× сила клуба', `×${fmt(kS, 3)}`, x.strength == null ? 'нет таблицы лиги' : `сила сейчас ${fmt(x.strength, 3)}${sLeague != null ? ` = место в лиге ${fmt(sLeague, 3)}${x.ec_bonus ? ` + еврокубки ${fmt(x.ec_bonus, 3)}` : ''}` : ''}; на старте была ${fmt(x.strength0, 3)}${kS === 1 ? ' → не изменилась' : ''}`)}
          ${row('× шанс на еврокубки', `×${fmt(kE, 3)}`, chP == null ? 'нет таблицы лиги' : `по таблице ${chP}; сыграно ${x.played} из ${x.games} матчей → с учётом сезона ${pct(x.chance_adj, 1)} → множитель ${fmt(x.e, 3)} (от 0,30 до 1,20); на старте был ${fmt(x.e0, 3)}${Math.abs(kE - 1) < 0.0005 ? ' → не изменился' : ''}`)}
          ${row('= опорная цена', fmt(x.p_ref), `${fmt(x.base)} × ${fmt(kS, 3)} × ${fmt(kE, 3)}`)}
        </div>
        <p class="ch">Коридор ±${fmt(cor * 100)}% от опорной: ${fmt(ref * (1 - cor))} – ${fmt(ref * (1 + cor))}. Внутри игроки торгуют свободно.</p>
        <div class="inv"><span>Запас бота: <b class="num">${fmt(x.q_now)}</b> акц., норма ${fmt(x.q_target)} (2%), максимум ${fmt(Math.floor(x.s_total * 0.03))} (3%)</span>
          <i class="qbar"><i class="${qv < 0 ? 'neg' : 'pos'}" style="width:${qw}%;${qv < 0 ? 'right:50%' : 'left:50%'}"></i></i><small>${inv}</small></div></div>`;
    }).join('');
    const log = (D.log || []).map(l => {
      const d = l.detail || {};
      const why = d.after ? `после сделки: ${esc(d.after.buyer)} купил у ${esc(d.after.seller)} ${fmt(d.after.qty)} акц. по ${fmt(d.after.price)}`
        : { trade: 'после сделки игрока', fair: 'пересчёт опорной цены по таблицам', enabled: 'бот включён', anchor: 'новый дневной коридор', fix: 'обновление правил бота', tick: 'плановая проверка' }[d.reason] || esc(d.reason || '');
      // which bot orders this re-quote removed and which it put up; an order removed and put back the same is «без изменений»
      const chip = ([side, p, n]) => `<i class="${side === 'sell' ? 's' : 'b'}">${side === 'sell' ? 'продажа' : 'покупка'} ${fmt(n)} × ${fmt(p)}</i>`;
      const key = ([side, p, n]) => `${side}|${p}|${n}`;
      const put = (d.asks || []).map(([p, n]) => ['sell', p, n]).concat((d.bids || []).map(([p, n]) => ['buy', p, n]));
      const rem = d.removed || null, left = {};
      (rem || []).forEach(o => { left[key(o)] = (left[key(o)] || 0) + 1; });
      const added = put.filter(o => { if (left[key(o)]) { left[key(o)]--; return false; } return true; });
      const gone = (rem || []).filter(o => { if (left[key(o)] > 0) { left[key(o)]--; return true; } return false; });
      const same = put.length - added.length;
      const chipL = ([side, p, n, sec]) => `<i class="${side === 'sell' ? 's' : 'b'}">${side === 'sell' ? 'продажа' : 'покупка'} ${fmt(n)} × ${fmt(p)} · через ${fmt(sec)} с</i>`;
      const orders = d.placed_now ? (rem && rem.length ? `<span class="ord del"><b>Снято:</b>${rem.map(chip).join('')}</span>` : '<span class="ord"><b>Снято:</b> ничего</span>')
          + (d.placed_now.length ? `<span class="ord"><b>Выставлено сразу:</b>${d.placed_now.map(chip).join('')}</span>` : '')
          + ((d.later || []).length ? `<span class="ord"><b>Выставит позже:</b>${d.later.map(chipL).join('')}</span>` : '')
          + (d.kept ? `<span class="ord"><b>Оставлено как было:</b> ${fmt(d.kept)} заявок</span>` : '')
        : rem == null
        ? `<span class="ord"><b>Выставлено:</b>${put.map(chip).join('')}</span>`
        : `${gone.length ? `<span class="ord del"><b>Снято:</b>${gone.map(chip).join('')}</span>` : '<span class="ord"><b>Снято:</b> ничего</span>'}`
          + `${added.length ? `<span class="ord"><b>Выставлено:</b>${added.map(chip).join('')}</span>` : '<span class="ord"><b>Выставлено:</b> ничего нового</span>'}`
          + (same ? `<span class="ord"><b>Без изменений:</b> ${same} заявок</span>` : '');
      const what = l.action === 'requote' ? `${why}<br>опорная ${fmt(d.p_ref)} · центр ${fmt(d.center ?? d.p_mid, 1)} · перекос q ${fmt(+d.q, 3)} · запас ${fmt(d.inventory)} из ${fmt(d.target)} ${orders}`
        : l.action === 'later' ? `<span class="ord"><b>Выставлено по таймеру:</b>${(d.placed || []).map(([side, p, n, k]) => chip([side, p, n]).replace('</i>', k === 'wall' ? ' · страховка</i>' : '</i>')).join('')}</span>`
        : l.action === 'buyout' ? `${fmt(d.shares)} акц. за ${fmt(d.coins)} коинов, начислено ${fmt(d.credited)}`
        : l.action === 'ingest' ? `строк таблиц ${d.table_rows}, еврокубки ${d.eurocups}, лайв ${d.live}`
        : l.action === 'interest' ? 'обновлён множитель интереса (раз в сутки)' : l.action === 'error' ? esc(d.error || '') : l.action === 'stopped' ? `снято ${d.cancelled}` : esc(d.by || '');
      return `<div class="mb-log ${l.action}"><span class="num">${time(l.at)}</span><span><b>${ACT[l.action] || l.action}${l.name ? ` · ${esc(l.name)}` : ''}</b><small>${what}</small></span><span class="num">${l.ms != null ? `${fmt(l.ms, 0)} мс` : ''}</span></div>`;
    }).join('');
    const sc = q('#sxBot .sx-cb.mb'), top = sc ? sc.scrollTop : 0;
    q('#sxBot').innerHTML = head() + `<div class="sx-cb mb">
      <div class="mb-top"><div><b>${c.enabled ? 'Работает' : 'Выключен'}</b><small>${c.enabled ? 'Ставит и переставляет заявки' : 'Заявок бота нет в стакане'}</small></div>
        <button class="mb-sw ${c.enabled ? 'on' : ''}" data-botsw role="switch" aria-checked="${c.enabled}" aria-label="Включить или выключить бота" ${busy ? 'disabled' : ''}><i></i></button></div>
      <div class="mb-kpi">
        <div><small>Реакция за час</small><b class="num">${r.n ? `${fmt(r.avg_ms, 0)} мс` : '—'}</b><small>макс. ${r.n ? `${fmt(r.max_ms, 0)} мс` : '—'} · ${fmt(r.n)} раз</small></div>
        <div><small>Коины бота</small><b class="num">${fmt((w.available || 0) / 100)}</b><small>в заявках ${fmt((w.locked || 0) / 100)}</small></div>
        <div><small>FlashScore</small><b>${ago(f.tables)}</b><small>еврокубки: ${ago(f.eurocups)}</small></div>
      </div>
      <p class="mb-note"><b>Опорная цена</b> = цена рынка на старте × во сколько раз изменилась сила клуба × во сколько раз изменился множитель шанса на еврокубки (от 0,30 до 1,20; чем больше сыграно матчей, тем сильнее он действует). <b>Цена бота</b> — середина его заявок: после каждой сделки игрока встаёт на её цену; без сделок стоит на месте, пока она в пределах ±${fmt((c.hold_band || 0.15) * 100)}% от опорной, а дальше очень медленно (${fmt((c.glide_per_hour || 0.005) * 100, 1)}% в час) возвращается к этой границе. Заявки бот ставит по очереди: ближняя сразу, следующие через 1–6 с, страховка на ±10 / 20 / 30% через 10 / 20 / 30 с. <b>Запас</b> — сколько акций у бота: норма ${fmt(c.target_share * 100)}%, максимум 3%.</p>
      <div class="seg mb-tabs" role="tablist">${[['clubs', 'Клубы'], ['log', 'Журнал']].map(([k, l]) => `<button role="tab" data-bottab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      ${tab === 'clubs' ? `${overview()}<div class="mb-list">${clubs}</div>`
        : `<div class="mb-list">${log || '<p class="sx-empty">Записей нет</p>'}</div>`}
    </div>`;
    const sc2 = q('#sxBot .sx-cb.mb'); if (sc2 && top) sc2.scrollTop = top;
  }

  function open() { q('#sxBot').classList.add('show'); q('#sxBot').setAttribute('aria-hidden', 'false'); q('#sxBot').innerHTML = head() + '<p class="sx-empty">Загрузка…</p>'; load(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 3000); }
  function close() { q('#sxBot').classList.remove('show'); q('#sxBot').setAttribute('aria-hidden', 'true'); clearInterval(timer); }

  const wait = setInterval(() => {
    if (!q('#sxBot') || !window.Market || typeof esc !== 'function') return;
    clearInterval(wait);
    q('#sxBot').addEventListener('click', async e => {
      if (e.target.closest('[data-botclose]')) return close();
      const t = e.target.closest('[data-bottab]'); if (t) { tab = t.dataset.bottab; const sc = q('#sxBot .sx-cb.mb'); if (sc) sc.scrollTop = 0; return draw(); }
      if (e.target.closest('[data-botsw]') && D && !busy) {
        const on = !D.config.enabled;
        if (!on && !confirm('Выключить маркетмейкера? Все его заявки будут сняты со стакана.')) return;
        busy = true; draw();
        try { await window.Market.mmSet(on); toast(on ? 'Маркетмейкер включается: сетка встанет за секунду' : 'Маркетмейкер выключен, заявки снимаются'); }
        catch (err) { toast(`Не получилось: ${window.Market.ru(err)}`); }
        busy = false; setTimeout(load, 1500);
      }
    });
    ['scroll', 'touchmove', 'wheel'].forEach(ev => q('#sxBot').addEventListener(ev, () => { touched = Date.now(); }, { passive: true, capture: true }));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && q('#sxBot').classList.contains('show')) close(); });
    window.MMAdmin = { open, close };
  }, 50);
})();
