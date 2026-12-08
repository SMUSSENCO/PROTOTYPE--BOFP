/* Test accounts: long press on any avatar opens the account switcher.
   The list mirrors the accounts seeded in the market database (supabase/seed): the owner's account and test-1 … test-30.
   Until the prototype is wired to Supabase the choice is kept on this device only.
   Uses globals from app.js: longPress, toast, esc, hash. */
(() => {
  const q = s => document.querySelector(s);
  const ACCOUNTS = [{ login: 'owner', name: 'Smussenko', note: 'Основной аккаунт' },
    ...Array.from({ length: 30 }, (_, i) => ({ login: `test-${i + 1}`, name: `test-${i + 1}`, note: 'Тестовый аккаунт' }))];
  const KEY = 'bofp-account';
  let cur = (() => { try { return localStorage.getItem(KEY) || 'owner'; } catch (e) { return 'owner'; } })();
  const av = a => `<span class="ac-av" style="--h:${hash(a.login) % 360}">${esc(a.login === 'owner' ? 'S' : a.login.replace('test-', ''))}</span>`;

  function open() {
    q('#acSheet').innerHTML = `<span class="grab"></span><h3 class="sh-t">Аккаунт</h3><p class="ac-cap">Тестовый режим: переключение без выхода</p>
      ${window.Install ? window.Install.row() : ''}
      <div class="ac-theme"><span>Тема</span><div class="seg" role="tablist">${[['dark', 'Тёмная'], ['light', 'Светлая']].map(([k, l]) => `<button role="tab" data-theme-set="${k}" aria-selected="${(document.documentElement.dataset.theme || 'dark') === k}">${l}</button>`).join('')}</div></div>
      <div class="sh-l" role="listbox">${ACCOUNTS.map(a => `<button role="option" data-acc="${a.login}" aria-selected="${a.login === cur}">${av(a)}<span>${esc(a.name)}<small>${a.note}</small></span>${a.login === cur ? '<i class="ac-on">Текущий</i>' : ''}</button>`).join('')}</div>`;
    q('#acSheet').classList.add('show'); q('#acScrim').classList.add('show');
  }
  function close() { q('#acSheet').classList.remove('show'); q('#acScrim').classList.remove('show'); }
  function pick(login) {
    cur = login;
    try { localStorage.setItem(KEY, login); } catch (e) { /* private mode */ }
    document.documentElement.dataset.account = login;
    close();
    toast(`Аккаунт: ${ACCOUNTS.find(a => a.login === login).name}`);
    window.dispatchEvent(new CustomEvent('bofp:account', { detail: login }));
  }

  const wait = setInterval(() => {
    if (typeof longPress !== 'function' || !q('#acSheet')) return;
    clearInterval(wait);
    document.documentElement.dataset.account = cur;
    longPress(document.body, '.avatar', open);
    q('#acSheet').addEventListener('click', e => {
      const t = e.target.closest('[data-theme-set]');
      if (t) {
        document.documentElement.dataset.theme = t.dataset.themeSet;
        try { localStorage.setItem('bofp-theme', t.dataset.themeSet); } catch (err) { /* private mode */ }
        q('#acSheet').querySelectorAll('[data-theme-set]').forEach(b => b.setAttribute('aria-selected', b === t));
        return;
      }
      const b = e.target.closest('[data-acc]'); if (b) pick(b.dataset.acc);
    });
    q('#acScrim').addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && q('#acSheet').classList.contains('show')) close(); });
    window.Account = { get: () => cur, list: ACCOUNTS, open };
  }, 50);
})();
