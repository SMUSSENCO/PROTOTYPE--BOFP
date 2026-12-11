/* Market maker admin (owner only): on/off switch, every stock's fair and quoted price, inventory skew,
   league table input, the bot's journal and its reaction time. Data: public.mm_admin() / mm_admin_set() on the server.
   Uses globals from app.js: esc, toast, crest. */
(() => {
  const q = s => document.querySelector(s);
  const fmt = (n, d = 0) => n == null ? '—' : Number(n).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 2) => v == null ? '—' : `${fmt(v * 100, d)}%`;
  const time = t => t ? new Date(t).toLocaleTimeString('ru-RU', { timeZone: 'Europe/Nicosia' }) : '—';
  const ago = t => { if (!t) return 'нет данных'; const s = Math.round((Date.now() - Date.parse(t)) / 1000); return s < 90 ? `${s} с назад` : s < 5400 ? `${Math.round(s / 60)} мин назад` : `${Math.round(s / 3600)} ч назад`; };
  const LG = { epl: 'АПЛ', bundesliga: 'Бундеслига', laliga: 'Ла Лига', seriea: 'Серия А', ligue1: 'Лига 1', por: 'Португалия' };
  const EC = { ucl: 'ЛЧ', uel: 'ЛЕ', uecl: 'ЛК' };
  const STAGE = { league: 'общий этап', playoff: 'стыки плей-офф', r16: '1/8 финала', qf: '1/4 финала', sf: '1/2 финала', final: 'финал', winner: 'победитель' };
  const STAGE_K = { league: 0, playoff: 0, r16: 0.25, qf: 0.5, sf: 0.75, final: 1, winner: 1.5 };
  const ACT = { requote: 'Перестановка сетки', enabled: 'Бот включён', disabled: 'Бот выключен', stopped: 'Заявки бота сняты', buyout: 'Выкуп акций у держателей', ingest: 'Данные FlashScore', interest: 'Интерес болельщиков', error: 'Ошибка', later: 'Отложенные заявки', uefa: 'Рейтинг UEFA', restock: 'Докупка из стакана' };
  let D = null, timer = null, busy = false, tab = 'clubs', touched = 0;

  async function load() {
    // no redraw while the list is being scrolled (it would stop the finger); the next refresh catches up
    try { D = await window.Market.mmAdmin(); if (Date.now() - touched > 2500) draw(); }
    catch (e) { q('#sxBot').innerHTML = head() + `<p class="mb-err">Нет доступа: ${esc(window.Market.ru(e))}. Экран доступен только аккаунту owner.</p>`; }
  }
  const head = () => `<div class="sx-ch"><button class="ib" data-botclose aria-label="Назад"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg></button><span class="ttl">Маркетмейкер</span><span style="width:40px"></span></div>`;

  // the leagues' countries as small drawn flags (emoji flags differ from phone to phone; England has none on many)
  const FLAG = {
    epl: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#fff"/><rect x="12.5" width="5" height="20" fill="#CE1124"/><rect y="7.5" width="30" height="5" fill="#CE1124"/></svg>',
    laliga: '<svg viewBox="0 0 30 20"><rect width="30" height="20" fill="#AA151B"/><rect y="5" width="30" height="10" fill="#F1BF00"/></svg>',
    bundesliga: '<svg viewBox="0 0 30 20"><rect width="30" height="7" fill="#000"/><rect y="6.67" width="30" height="6.67" fill="#DD0000"/><rect y="13.33" width="30" height="6.67" fill="#FFCE00"/></svg>',
    seriea: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#009246"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#CE2B37"/></svg>',
    ligue1: '<svg viewBox="0 0 30 20"><rect width="10" height="20" fill="#002395"/><rect x="10" width="10" height="20" fill="#fff"/><rect x="20" width="10" height="20" fill="#ED2939"/></svg>',
    por: '<svg viewBox="0 0 30 20"><rect width="12" height="20" fill="#006600"/><rect x="12" width="18" height="20" fill="#FF0000"/><circle cx="12" cy="10" r="3.6" fill="#FFCC00"/></svg>',
  };
  const NO_EC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>';
  // every club in one table; any column sorts (tap its title again to turn the order), chips filter by league and eurocup
  let ov = { k: 'ref', dir: -1, lg: 'all', ec: 'all' };
  const OVCOLS = [['name', 'Клуб'], ['lg', 'Лига'], ['uefa', 'UEFA место'], ['ku', 'кф UEFA'], ['kl', 'кф лиги'], ['pos', 'Место'], ['kp', 'кф места'],
    ['ec', 'Еврокубок'], ['ke', 'кф еврокубков'], ['ch', 'Шанс'], ['kc', 'кф шанса'], ['season', 'Старт сезона'], ['tot', 'Общий кф'], ['ref', 'Опорная (формула)'], ['work', 'Рабочая опорная'], ['last', 'Последняя сделка'], ['dev', 'От рабочей']];
  function overview() {
    const base = +(D.config.base_coins || 10000);
    let rows = (D.clubs || []).map(x => {
      const last = x.last || x.p_mid, tot = (+x.k_uefa || 1) * (+x.k_league || 1) * (+x.k_pos || 1) * (+x.k_ec || 1) * (+x.k_ch || 1);
      return { x, name: x.name, lg: LG[x.league] || x.league, league: x.league, uefa: x.uefa ? x.uefa.pos : null, ku: +x.k_uefa, kl: +x.k_league,
        pos: x.pos, kp: +x.k_pos, ecv: x.ec ? x.ec.comp : 'none', ec: x.ec ? `${EC[x.ec.comp]} ${x.ec.pos}${x.ec.stage && x.ec.stage !== 'league' ? ' · ' + STAGE[x.ec.stage] : ''}` : '—',
        ecs: x.ec ? { ucl: 3, uel: 2, uecl: 1 }[x.ec.comp] * 100 - x.ec.pos : 0, ke: +x.k_ec, ch: x.chance_adj == null ? null : +x.chance_adj, kc: +x.k_ch,
        season: +x.p_season, tot, ref: +x.p_ref, work: +x.p_work || +x.p_ref, last, dev: (+x.p_work || +x.p_ref) ? last / (+x.p_work || +x.p_ref) - 1 : 0 };
    });
    if (ov.lg !== 'all') rows = rows.filter(r => r.league === ov.lg);
    if (ov.ec !== 'all') rows = rows.filter(r => r.ecv === ov.ec);
    const key = ov.k === 'ec' ? 'ecs' : ov.k;
    rows.sort((a, b) => { const va = a[key], vb = b[key]; if (va == null || Number.isNaN(va)) return 1; if (vb == null || Number.isNaN(vb)) return -1; return (typeof va === 'string' ? va.localeCompare(vb, 'ru') : va - vb) * ov.dir; });
    const chip = (attr, val, cur, label, name) => `<button class="chip ${cur === val ? 'on' : ''}${name ? ' ic' : ''}" data-${attr}="${val}"${name ? ` aria-label="${name}" title="${name}"` : ''}>${label}</button>`;
    const leagues = [...new Set((D.clubs || []).map(x => x.league))];
    const k3 = v => v == null || Number.isNaN(v) ? '—' : fmt(v, 3);
    const body = rows.map((r, i) => `<tr><td>${i + 1}. ${crest(r.name)}${esc(r.name)}</td><td>${r.lg}</td><td class="num">${r.uefa ?? '—'}</td><td class="num">${k3(r.ku)}</td><td class="num">${k3(r.kl)}</td>
      <td class="num">${r.pos ?? '—'}</td><td class="num">${k3(r.kp)}</td><td>${r.ec}</td><td class="num">${k3(r.ke)}</td><td class="num">${r.ch == null ? '—' : pct(r.ch, 0)}</td><td class="num">${k3(r.kc)}</td>
      <td class="num">${fmt(r.season)}</td><td class="num"><b>×${fmt(r.tot, 3)}</b></td><td class="num"><b>${fmt(r.ref)}</b></td><td class="num">${fmt(r.work)}</td><td class="num">${fmt(r.last)}</td>
      <td class="num ${r.dev > 0.005 ? 'up' : r.dev < -0.005 ? 'dn' : ''}">${r.dev > 0 ? '+' : ''}${fmt(r.dev * 100, 1)}%</td></tr>`).join('');
    return `<div class="mb-ov"><p class="t">Опорные цены всех клубов</p>
      <div class="f">${chip('ovlg', 'all', ov.lg, 'Все')}${leagues.map(l => chip('ovlg', l, ov.lg, FLAG[l] || LG[l] || l, LG[l] || l)).join('')}</div>
      <div class="f">${chip('ovec', 'all', ov.ec, 'Все')}${['ucl', 'uel', 'uecl'].map(c => chip('ovec', c, ov.ec, EC[c])).join('')}${chip('ovec', 'none', ov.ec, NO_EC, 'Без еврокубков')}</div>
      <div class="w"><table><thead><tr>${OVCOLS.map(([c, l]) => `<th data-ovsort="${c}" class="${ov.k === c ? 'on' : ''}">${l}${ov.k === c ? (ov.dir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead><tbody>${body || `<tr><td colspan="${OVCOLS.length}">Нет клубов</td></tr>`}</tbody></table></div>
      <small>Опорная = ${fmt(base)} × кф UEFA × кф лиги × кф места × кф еврокубков × кф шанса. Старт сезона — цена до первого тура: ${fmt(base)} × UEFA × лига × участие в еврокубках.
      Рабочая опорная — по ней бот держит цену; она идёт к формуле не быстрее 10% в день. Нажмите на заголовок, чтобы отсортировать; ещё раз — обратный порядок. От рабочей — насколько последняя сделка выше (+) или ниже (−) рабочей опорной.</small></div>`;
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
      const cor = +D.config.corridor || 0.3, ref = +x.p_ref || 0, work = +x.p_work || ref;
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
          ${row('База', fmt(+(D.config.base_coins || 10000)), 'одинаковая для всех клубов')}
          ${row('× UEFA', `×${fmt(+x.k_uefa, 3)}`, x.uefa ? `${x.uefa.pos} место в клубном рейтинге UEFA, ${fmt(+x.uefa.points, 2)} очк.; 0,85 + 0,30 × очки / очки лидера` : 'нет в рейтинге UEFA')}
          ${row('× лига', `×${fmt(+x.k_league, 3)}`, `${LG[x.league] || x.league}: 0,70 + 0,30 × вес лиги`)}
          ${row('× место', `×${fmt(+x.k_pos, 3)}`, x.pos ? `${x.pos} место из ${x.teams}; сыграно ${x.played} из ${x.games} матчей → глубина ${fmt(+x.depth, 2)} (1-е место +30%, последнее −30%, в полную силу с середины сезона)` : 'нет таблицы лиги')}
          ${row('× еврокубки', `×${fmt(+x.k_ec, 3)}`, x.ec ? `${EC[x.ec.comp]}: ${x.ec.pos} место общего этапа, стадия — ${STAGE[x.ec.stage || 'league']} (участие ${{ ucl: '+15%', uel: '+8%', uecl: '+4%' }[x.ec.comp]}; место двигает бонус до ±50%; плей-офф: 1/8 +25%, 1/4 +50%, 1/2 +75%, финал +100%, победа +150% от бонуса участия)` : 'в этом сезоне не играет в еврокубках')}
          ${row('× шанс на еврокубки', `×${fmt(+x.k_ch, 3)}`, chP == null ? 'нет таблицы лиги' : `шанс ${pct(x.chance_adj, 0)} (сыграно ${x.played} из ${x.games}; по одной таблице было бы ${chP}): 0% → ×0,80, 50% → ×1, 100% → ×1,20`)}
          ${row('= опорная по формуле', fmt(x.p_ref), `${fmt(+(D.config.base_coins || 10000))} × ${fmt(+x.k_uefa, 3)} × ${fmt(+x.k_league, 3)} × ${fmt(+x.k_pos, 3)} × ${fmt(+x.k_ec, 3)} × ${fmt(+x.k_ch, 3)}; старт сезона ${fmt(x.p_season)}`)}
          ${row('Рабочая опорная (по ней работает бот)', fmt(x.p_work), Math.abs((+x.p_work || 0) - (+x.p_ref || 0)) < 1 ? 'совпадает с формулой' : `идёт к формуле ${fmt(x.p_ref)} не быстрее 10% в день: сейчас ${fmt(x.p_work)} (${fmt((x.p_work / x.p_ref - 1) * 100, 1)}% от формулы)`)}
        </div>
        ${(() => {
          // the corridor around the working price with the last result; opened by N % to the side of the score
          const res = +x.res_adj || 0, band = +x.band || 0, side = +x.band_side || 0, base = work * (1 + res);
          const up = side > 0 ? band : 0, dn = side < 0 ? band : 0, live = (D.live_now || []).find(l => l.club_id === x.id && l.status === 'live');
          return `<p class="ch">Коридор от ${fmt(base * (1 - cor - dn))} (−${fmt((cor + dn) * 100)}%) до ${fmt(base * (1 + cor + up))} (+${fmt((cor + up) * 100)}%) вокруг ${fmt(base)}. Внутри игроки торгуют свободно.</p>`
            + (live ? `<p class="ch mb-live">Идёт матч: ${live.gf}:${live.ga}${live.opp ? ` — ${esc(live.opp)}` : ''}. Бот цену не двигает${band ? `, граница ${side > 0 ? 'вверх' : 'вниз'} раздвинута на ${fmt(band * 100)}%` : ''}.</p>`
              : x.res_text ? `<p class="ch">Последний матч ${esc(x.res_text)}: опорная ${res > 0 ? '+' : res < 0 ? '−' : '±'}${fmt(Math.abs(res) * 100)}%${band ? `, граница ${side > 0 ? 'вверх' : 'вниз'} +${fmt(band * 100)}%` : ''} — до следующего матча.</p>` : '');
        })()}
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
      const what = l.action === 'requote' ? `${why}<br>опорная ${fmt(d.p_ref)} · последняя сделка ${fmt(d.center ?? d.p_mid, 1)}${d.avg30 != null ? ` · средняя за 30 мин ${fmt(d.avg30)} · продаёт от ${fmt(d.sell_from)}, покупает от ${fmt(d.buy_from)}` : ''} · перекос q ${fmt(+d.q, 3)} · запас ${fmt(d.inventory)} из ${fmt(d.target)} ${orders}`
        : l.action === 'later' ? `<span class="ord"><b>Выставлено по таймеру:</b>${(d.placed || []).map(([side, p, n, k]) => chip([side, p, n]).replace('</i>', k === 'wall' ? ' · страховка</i>' : '</i>')).join('')}</span>`
        : l.action === 'restock' ? `запас ${fmt(d.had)} из нормы ${fmt(d.norm)} (меньше половины) → купил ${fmt(d.bought)} из ${fmt(d.wanted)} акц. не дороже ${fmt(d.max_price)}${d.bought < d.wanted ? '; остальное не продавали по такой цене' : ''}`
        : l.action === 'uefa' ? `обновлено мест: ${fmt(d.clubs)} (данные UEFA от ${esc(String(d.updated || '').slice(0, 10))})`
        : l.action === 'buyout' ? `${fmt(d.shares)} акц. за ${fmt(d.coins)} коинов, начислено ${fmt(d.credited)}`
        : l.action === 'ingest' ? `строк таблиц ${d.table_rows}, еврокубки ${d.eurocups}, лайв ${d.live}`
        : l.action === 'interest' ? 'обновлён множитель интереса (раз в сутки)' : l.action === 'error' ? esc(d.error || '') : l.action === 'stopped' ? `снято ${d.cancelled}` : esc(d.by || '');
      return `<div class="mb-log ${l.action}"><span class="num">${time(l.at)}</span><span><b>${ACT[l.action] || l.action}${l.name ? ` · ${esc(l.name)}` : ''}</b><small>${what}</small></span><span class="num">${l.ms != null ? `${fmt(l.ms, 0)} мс` : ''}</span></div>`;
    }).join('');
    const sc = q('#sxBot .sx-cb.mb'), top = sc ? sc.scrollTop : 0;
    (window.morphHTML || ((el, h) => { el.innerHTML = h; }))(q('#sxBot'), head() + `<div class="sx-cb mb">
      <div class="mb-top"><div><b>${c.enabled ? 'Работает' : 'Выключен'}</b><small>${c.enabled ? 'Ставит и переставляет заявки' : 'Заявок бота нет в стакане'}</small></div>
        <button class="mb-sw ${c.enabled ? 'on' : ''}" data-botsw role="switch" aria-checked="${c.enabled}" aria-label="Включить или выключить бота" ${busy ? 'disabled' : ''}><i></i></button></div>
      <div class="mb-kpi">
        <div><small>Реакция за час</small><b class="num">${r.n ? `${fmt(r.avg_ms, 0)} мс` : '—'}</b><small>макс. ${r.n ? `${fmt(r.max_ms, 0)} мс` : '—'} · ${fmt(r.n)} раз</small></div>
        <div><small>Коины бота</small><b class="num">${fmt((w.available || 0) / 100)}</b><small>в заявках ${fmt((w.locked || 0) / 100)}</small></div>
        <div><small>FlashScore</small><b>${ago(f.tables)}</b><small>еврокубки: ${ago(f.eurocups)}</small></div>
        <div><small>Рейтинг UEFA</small><b>${ago(f.uefa)}</b><small>каждую пятницу в 09:07 (Кипр)</small></div>
      </div>
      <details class="mb-note"><summary>Как работает бот: опорная цена, цена бота, запас</summary><p><b>Опорная цена</b> = ${fmt(+(c.base_coins || 10000))} коинов × кф UEFA × кф лиги × кф места × кф еврокубков × кф шанса; пересчитывается после каждого обновления таблиц. Бот держит цену вокруг <b>рабочей опорной</b>: она идёт к формуле не быстрее 10% в день, поэтому рынок не выбрасывает за коридор. <b>Цена бота</b> — середина его заявок: после каждой сделки игрока встаёт на её цену; без сделок стоит на месте, пока она в пределах ±${fmt((c.hold_band || 0.15) * 100)}% от опорной, а дальше очень медленно (${fmt((c.glide_per_hour || 0.005) * 100, 1)}% в час) возвращается к этой границе. Заявки бот ставит по очереди: ближняя сразу, следующие через 1–6 с, страховка на ±10 / 20 / 30% через 10 / 20 / 30 с. <b>Запас</b> — сколько акций у бота: норма ${fmt(c.target_share * 100)}%, максимум 3%.</p></details>
      <div class="seg mb-tabs" role="tablist">${[['clubs', 'Клубы'], ['log', 'Журнал']].map(([k, l]) => `<button role="tab" data-bottab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      ${tab === 'clubs' ? `${overview()}<div class="mb-list">${clubs}</div>`
        : `<div class="mb-list">${log || '<p class="sx-empty">Записей нет</p>'}</div>`}
    </div>`);
    const sc2 = q('#sxBot .sx-cb.mb'); if (sc2 && top) sc2.scrollTop = top;
  }

  function open() { q('#sxBot').classList.add('show'); q('#sxBot').setAttribute('aria-hidden', 'false'); q('#sxBot').innerHTML = head() + '<p class="sx-empty">Загрузка…</p>'; load(); clearInterval(timer); timer = setInterval(() => { if (!document.hidden) load(); }, 3000); }
  function close() { q('#sxBot').classList.remove('show'); q('#sxBot').setAttribute('aria-hidden', 'true'); clearInterval(timer); }

  const wait = setInterval(() => {
    if (!q('#sxBot') || !window.Market || typeof esc !== 'function') return;
    clearInterval(wait);
    q('#sxBot').addEventListener('click', async e => {
      if (e.target.closest('[data-botclose]')) return close();
      const so = e.target.closest('[data-ovsort]'); if (so) { const c = so.dataset.ovsort; ov = { ...ov, k: c, dir: ov.k === c ? -ov.dir : (c === 'name' || c === 'lg' ? 1 : -1) }; return draw(); }
      const fl = e.target.closest('[data-ovlg], [data-ovec]'); if (fl) { if (fl.dataset.ovlg) ov.lg = fl.dataset.ovlg; else ov.ec = fl.dataset.ovec; return draw(); }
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
    ['touchstart', 'touchmove', 'wheel'].forEach(ev => q('#sxBot').addEventListener(ev, () => { touched = Date.now(); }, { passive: true, capture: true }));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && q('#sxBot').classList.contains('show')) close(); });
    window.MMAdmin = { open, close };
  }, 50);
})();
