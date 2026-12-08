/* «Установить приложение»: the site becomes an app on the home screen.
   Android (Chrome): the button opens the system install dialog at once.
   iPhone (Safari) and in-app browsers (Telegram, Instagram…): the button shows the 2–3 steps to do it by hand.
   Opened as the installed app, nothing is shown. */
(() => {
  const ua = navigator.userAgent;
  const IOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const ANDROID = /Android/.test(ua);
  const INAPP = /Telegram|Instagram|FBAN|FBAV|Line\/|VKClient|; wv\)/.test(ua);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const KEY = 'bofp-install-hidden';
  let prompt = null;

  // the service worker lives at the site's root (two folders up from these files)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register(new URL('../../sw.js', document.baseURI), { scope: new URL('../../', document.baseURI).pathname }).catch(() => {});
  }
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; draw(); });
  addEventListener('appinstalled', () => { prompt = null; hideBar(); if (typeof toast === 'function') toast('Приложение установлено: ищите BofP на главном экране'); });

  // the bar is shown once only (first visit); afterwards «Установить приложение» is in the account sheet (long press on the avatar)
  const SEEN = 'bofp-install-seen';
  const hidden = () => { try { return !!localStorage.getItem(KEY) || !!localStorage.getItem(SEEN); } catch (e) { return false; } };
  const seen = () => { try { localStorage.setItem(SEEN, String(Date.now())); } catch (e) { /* private mode */ } };
  const canOffer = () => !standalone() && (prompt || IOS || ANDROID);

  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M12 7v7m-3-3 3 3 3-3"/></svg>';
  function bar() {
    let b = document.getElementById('installBar');
    if (!b) { b = document.createElement('div'); b.id = 'installBar'; b.className = 'inst-bar'; document.body.appendChild(b); }
    return b;
  }
  function draw() {
    if (!canOffer() || hidden()) return hideBar();
    const b = bar();
    b.innerHTML = `<span class="ic">${ICON}</span><span class="tx"><b>BofP на главный экран</b><small>Как приложение, без адресной строки</small></span>
      <button class="go" data-install>Установить</button><button class="x" data-install-hide aria-label="Скрыть">×</button>`;
    b.hidden = false; seen();
  }
  function hideBar() { const b = document.getElementById('installBar'); if (b) b.hidden = true; }

  // the steps for phones that cannot install from a button
  function steps() {
    const share = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11v9h12v-9"/></svg>';
    const list = IOS
      ? INAPP
        ? ['Откройте эту страницу в <b>Safari</b> (меню ⋯ → «Открыть в Safari»)', `Нажмите «Поделиться» ${share} внизу экрана`, 'Выберите <b>«На экран «Домой»»</b> и нажмите «Добавить»']
        : [`Нажмите «Поделиться» ${share} — внизу экрана в Safari (в Chrome — справа вверху)`, 'Прокрутите вниз и выберите <b>«На экран «Домой»»</b>', 'Нажмите <b>«Добавить»</b> — иконка BofP появится на экране']
      : INAPP
        ? ['Нажмите меню <b>⋮</b> вверху справа', 'Выберите <b>«Открыть в браузере»</b> (Chrome)', 'В Chrome нажмите <b>«Установить приложение»</b> на этой странице']
        : ['Нажмите меню Chrome <b>⋮</b> вверху справа', 'Выберите <b>«Установить приложение»</b> или «Добавить на главный экран»', 'Подтвердите — иконка BofP появится на экране'];
    let s = document.getElementById('installSheet');
    if (!s) { s = document.createElement('div'); s.id = 'installSheet'; s.className = 'inst-sheet'; document.body.appendChild(s); }
    s.innerHTML = `<div class="card" role="dialog" aria-label="Как установить приложение"><b class="inst-t">Установить BofP</b>
      <ol>${list.map(x => `<li>${x}</li>`).join('')}</ol><button class="ok" data-install-close>Понятно</button></div>`;
    s.hidden = false;
  }
  async function install() {
    if (prompt) { prompt.prompt(); const r = await prompt.userChoice.catch(() => null); prompt = null; if (r && r.outcome === 'accepted') hideBar(); return; }
    steps();
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-install]')) { e.preventDefault(); install(); }
    else if (e.target.closest('[data-install-hide]')) { try { localStorage.setItem(KEY, String(Date.now())); } catch (er) { /* private mode */ } hideBar(); }
    else if (e.target.closest('[data-install-close]') || e.target.id === 'installSheet') { const s = document.getElementById('installSheet'); if (s) s.hidden = true; }
  });
  // a row for the account sheet (shown there even after the bar was hidden)
  window.Install = { row: () => standalone() ? '' : `<button class="ac-inst" data-install>${ICON}<span>Установить приложение на главный экран</span></button>`, open: install, available: canOffer };
  setTimeout(draw, 1500);
})();
