/* Connection to the market server (Supabase project «bulaosman-arch's Project», amlgbsztwdfilmcrqsoz).
   Every order and every trade happens on the server: the page only sends requests and shows what the server returns.
   Test sign-in: owner and test-1 … test-30 (<login>@bofp.test); the account is picked by a long press on the avatar. */
(() => {
  const URL = 'https://amlgbsztwdfilmcrqsoz.supabase.co';
  // the public (anon) key: reads the market and lets the sign-in through; trading still needs a signed-in account
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFtbGdic3p0d2RmaWxtY3Jxc296Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0Nzk4NDksImV4cCI6MjExMjA1NTg0OX0.BeJWY9l2fr58Ly27QCg-nw-Z-rqaJYHsxXTlJB7390Y';
  const TEST_PASSWORD = 'bofp-be7a56b5'; // test accounts only
  // club name in the database → crest file in assets/clubs
  const CREST = { 'Arsenal': 'arsenal', 'Aston Villa': 'aston-villa', 'Atalanta': 'atalanta', 'Atletico Madrid': 'atletico-de-madrid', 'Barcelona': 'fc-barcelona',
    'Bayer Leverkusen': 'bayer-04-leverkusen', 'Bayern Munich': 'fc-bayern-munchen', 'Borussia Dortmund': 'borussia-dortmund', 'Chelsea': 'chelsea',
    'Crystal Palace': 'crystal-palace', 'FC Porto': 'fc-porto', 'Fiorentina': 'fiorentina', 'Inter Milan': 'inter', 'Juventus': 'juventus', 'Lazio': 'lazio',
    'Liverpool': 'liverpool', 'Manchester City': 'manchester-city', 'Manchester United': 'manchester-united', 'Milan': 'milan', 'Napoli': 'napoli',
    'Newcastle United': 'newcastle-united', 'Paris Saint-Germain': 'paris-saint-germain', 'Real Madrid': 'real-madrid', 'Roma': 'roma',
    'S.L. Benfica': 'sl-benfica', 'Sporting CP': 'sporting-cp', 'Tottenham Hotspur': 'tottenham-hotspur', 'Villarreal': 'villarreal-cf' };
  const ERR = { 'not enough coins': 'Недостаточно коинов', 'not enough free shares': 'Недостаточно свободных акций', 'stock is not trading': 'Торги по акции остановлены',
    'not signed in': 'Нет входа в аккаунт', 'bad order': 'Неверная заявка', 'limit order needs a price': 'Укажите цену', 'owner only': 'только для аккаунта owner' };
  const fmtN = n => Number(n).toLocaleString('ru-RU');
  const ru = e => {
    const m = (e && e.message) || String(e); let x;
    if ((x = m.match(/^order too large: max (\d+)/))) return `За одну заявку можно не больше ${fmtN(x[1])} акций (2% всех акций клуба)`;
    if ((x = m.match(/^price outside band (\d+) - (\d+)/))) return `Цена вне дневного коридора: от ${fmtN(x[1])} до ${fmtN(x[2])}`;
    if ((x = m.match(/^holding limit: max (\d+) shares, you have (\d+)/))) return `Одному игроку можно держать не больше ${fmtN(x[1])} акций клуба (3%), у Вас с заявками уже ${fmtN(x[2])}`;
    return ERR[m] || m;
  };
  const ok = r => { if (r.error) throw r.error; return r.data; };

  let db = null, who = null, signing = null;
  function client() {
    if (db) return db;
    if (!window.supabase || !window.supabase.createClient) throw new Error('Нет связи с сервером биржи');
    db = window.supabase.createClient(URL, KEY, { auth: { persistSession: true, storageKey: 'bofp-market-auth', autoRefreshToken: true } });
    return db;
  }
  // signed in as the account chosen in the switcher (owner by default)
  function signIn(login) {
    login = login || (window.Account ? window.Account.get() : 'owner');
    if (who === login) return Promise.resolve(login);
    if (signing && signing.login === login) return signing.p;
    const p = (async () => {
      const c = client(), email = `${login}@bofp.test`;
      const { data } = await c.auth.getSession();
      if (!(data.session && data.session.user.email === email)) {
        if (data.session) await c.auth.signOut();
        ok(await c.auth.signInWithPassword({ email, password: TEST_PASSWORD }));
      }
      const { data: d2 } = await c.auth.getSession(); if (d2.session) c.realtime.setAuth(d2.session.access_token);
      who = login; return login;
    })();
    signing = { login, p: p.finally(() => { signing = null; }) };
    return signing.p;
  }

  // everything the market screens show, in one go
  async function snapshot() {
    await signIn();
    const c = client();
    const [quotes, acc, wallet, holdings, orders] = await Promise.all([
      c.from('quotes').select('*').order('instrument_id'),
      c.from('accounts').select('id,login,display_name').maybeSingle(),
      c.from('wallets').select('available,locked').maybeSingle(),
      c.from('holdings').select('instrument_id,qty,reserved,avg_cost'),
      c.from('orders').select('id,instrument_id,side,type,price,qty,filled,status,locked,created_at').order('id', { ascending: false }).limit(500),
    ].map(p => p.then(ok)));
    // watchlist on the server (it also feeds the bot's «interest» signal); an older server without the table gives an empty list
    const wl = await c.from('watchlist').select('instrument_id').then(r => r.error ? [] : r.data);
    const ids = orders.filter(o => o.filled > 0).map(o => o.id);
    const fills = ids.length ? ok(await c.from('order_events').select('order_id,qty,price,created_at').eq('kind', 'fill').in('order_id', ids).order('id')) : [];
    return { quotes, watch: wl.map(w => w.instrument_id), account: acc, wallet: wallet || { available: 0, locked: 0 }, holdings, orders, fills };
  }
  // one stock's book, 200 best levels per side (the server returns at most 1000 rows per request)
  const book = async id => {
    const [a, b] = await Promise.all([
      client().from('order_book').select('side,price,qty,mm_qty').eq('instrument_id', id).eq('side', 'sell').order('price', { ascending: true }).limit(200),
      client().from('order_book').select('side,price,qty,mm_qty').eq('instrument_id', id).eq('side', 'buy').order('price', { ascending: false }).limit(200),
    ].map(p => p.then(ok)));
    return a.concat(b);
  };
  const trades = id => client().from('trades').select('id,price,qty,taker_side,created_at').eq('instrument_id', id).order('id', { ascending: false }).limit(200).then(ok);
  const holders = id => client().from('top_holders').select('display_name,qty,pct,pos').eq('instrument_id', id).order('pos').then(ok);
  const candles = (id, bucketSec, fromMs) => client().rpc('candles', { p_instrument: id, p_bucket: `${bucketSec} seconds`, p_from: new Date(fromMs).toISOString() }).then(ok);
  async function place(id, side, type, qty, price) {
    await signIn();
    return ok(await client().rpc('place_order', { p_instrument: id, p_side: side, p_type: type, p_qty: qty, p_price: type === 'limit' ? price : null }));
  }
  async function cancel(ids) { await signIn(); return ok(await client().rpc('cancel_orders', { p_ids: ids })); }

  // live socket: the server pushes a row into market_events on every placed / filled / cancelled order
  let chan = null;
  function live(onChange, onState) {
    try {
      const c = client();
      if (chan) c.removeChannel(chan);
      chan = c.channel('market')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'market_events' }, p => onChange(p.new))
        .subscribe(st => onState && onState(st));
    } catch (e) { onState && onState('ERROR'); }
  }
  async function watchSet(id, on) {
    await signIn(); const c = client();
    if (!on) return ok(await c.from('watchlist').delete().eq('instrument_id', id));
    const { data } = await c.from('accounts').select('id').maybeSingle();
    return ok(await c.from('watchlist').upsert({ account_id: data.id, instrument_id: id }, { onConflict: 'account_id,instrument_id', ignoreDuplicates: true }));
  }
  // owner only: the market maker's admin screen
  async function mmAdmin() { await signIn(); return ok(await client().rpc('mm_admin')); }
  async function mmSet(on) { await signIn(); return ok(await client().rpc('mm_admin_set', { p_enabled: on })); }
  window.Market = { URL, CREST, signIn, snapshot, book, trades, holders, candles, place, cancel, live, watchSet, mmAdmin, mmSet, ru, who: () => who };
})();
