/* Pull to refresh: drag any screen's list down from its very top and let go.
   The screen that owns the list gets a «bofp:refresh» event and redraws itself. */
(() => {
  const LISTS = '.sx-pane, .sx-cb, .sx-scroll, .tn-scroll, .sr-res, .scroll';
  const NEED = 70, MAX = 110;
  const ico = document.createElement('div');
  ico.id = 'ptr'; ico.setAttribute('aria-hidden', 'true');
  ico.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v13M6.5 12.5 12 18l5.5-5.5"/></svg>';
  const spin = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 3a9 9 0 1 0 9 9"/></svg>';
  const arrow = ico.innerHTML;
  document.body.appendChild(ico);

  let el = null, y0 = 0, x0 = 0, dy = 0, busy = false, pulling = false;
  const set = (d, o) => { ico.style.transform = `translateY(${d - 60}px)`; ico.style.opacity = o; };
  const visible = n => n.offsetParent !== null && !n.closest('[hidden]');

  document.addEventListener('touchstart', e => {
    if (busy || e.touches.length !== 1) return;
    const n = e.target.closest(LISTS);
    // sheets and pop-ups over the screen keep their own gestures
    if (!n || !visible(n) || n.scrollTop > 0 || e.target.closest('.sx-sheet, .tn-sheet, [data-chart], input')) return;
    // a list inside the list that is not at its top scrolls up first, it does not refresh the screen
    for (let a = e.target; a && a !== n; a = a.parentElement) if (a.scrollTop > 0) return;
    el = n; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; pulling = false;
  }, { passive: true });

  document.addEventListener('touchmove', e => {
    if (!el) return;
    const t = e.touches[0], d = t.clientY - y0;
    if (!pulling) {
      if (d < 8 || Math.abs(t.clientX - x0) > d || el.scrollTop > 0) { if (d < 0 || Math.abs(t.clientX - x0) > 12) el = null; return; }
      pulling = true; ico.className = ''; ico.innerHTML = arrow;
    }
    e.preventDefault();
    dy = Math.min(MAX, (d - 8) * 0.55);
    set(dy, Math.min(1, dy / NEED));
    ico.classList.toggle('ready', dy >= NEED);
  }, { passive: false });

  const end = () => {
    if (!el) return;
    const target = el; el = null;
    if (!pulling) return;
    pulling = false;
    if (dy < NEED) { ico.className = 'back'; set(0, 0); return; }
    busy = true; ico.className = 'spin'; ico.innerHTML = spin; set(64, 1);
    const ev = new CustomEvent('bofp:refresh', { bubbles: true });
    target.dispatchEvent(ev);
    if (!ev.handled && typeof toast === 'function') toast('Экран обновлён');
    setTimeout(() => { ico.className = 'back'; set(0, 0); busy = false; }, 700);
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
})();

/* Bottom sheets follow the finger: drag down to close, drag up to open them to full height.
   A drag starts only when the touched list inside the sheet is at its top, so lists still scroll. */
(() => {
  const SHEETS = '.sx-sheet.show, .tn-sheet.show';
  const CLOSE = '[data-tclose], [data-oclose], [data-mclose], [data-qclose], [data-close]';
  let sh = null, y0 = 0, x0 = 0, dy = 0, drag = false;
  const scrolledInside = (t, root) => { for (let a = t; a && a !== root; a = a.parentElement) if (a.scrollTop > 0) return true; return root.scrollTop > 0; };
  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    const s = e.target.closest(SHEETS);
    if (!s || e.target.closest('input, textarea, [data-chart]') || scrolledInside(e.target, s)) return;
    sh = s; y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; drag = false;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!sh) return;
    const t = e.touches[0], d = t.clientY - y0;
    if (!drag) {
      if (Math.abs(t.clientX - x0) > Math.abs(d) && Math.abs(t.clientX - x0) > 10) { sh = null; return; }
      if (Math.abs(d) < 10) return;
      if (d > 0 && scrolledInside(e.target, sh)) { sh = null; return; }
      drag = true; sh.style.transition = 'none';
    }
    e.preventDefault();
    dy = d > 0 ? d - 10 : (d + 10) * 0.35;   // up feels heavier: the sheet only grows
    sh.style.transform = `translate(-50%, ${Math.max(dy, -60)}px)`;
  }, { passive: false });
  const end = () => {
    if (!sh) return;
    const s = sh; sh = null;
    s.style.transition = ''; s.style.transform = '';
    if (!drag) return;
    drag = false;
    if (dy > Math.min(140, s.offsetHeight * 0.28)) {
      const b = s.querySelector(CLOSE);
      if (b) b.click(); else s.classList.remove('show');
      s.classList.remove('tall');
    } else if (dy < -25) s.classList.add('tall');
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
  // a sheet opens at its own height again next time
  new MutationObserver(ms => ms.forEach(m => { const t = m.target; if (t.classList.contains('tall') && !t.classList.contains('show')) t.classList.remove('tall'); }))
    .observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
})();
