# Market database

Supabase project **«bulaosman-arch's Project»** (`amlgbsztwdfilmcrqsoz`, organization «акция», eu-central-1).
API: `https://amlgbsztwdfilmcrqsoz.supabase.co`. This is the market only — never the game database
(«SMUSSENCO's Project», `nfdtyubdnksqeoxkkysk`).

Applied 2026-12-05: both migrations, the seed (all 28 headers checked against the screenshots), 31 sign-ins.

- `migrations/20261205000001_market.sql` — schema, matching engine, read views, access rules.
- `data/market_snapshot.json` — 28 stocks from the 2026-12-05 13:48 snapshot (book levels, header values).
- `seed/build-seed.cjs` → `seed/seed.sql` — accounts, wallets, holdings, order book, 30 days of generated trades.
- `seed/build-auth.cjs` → `seed/seed-auth.local.sql` — e-mail sign-in for `owner` and `test-1 … test-30`
  (`<login>@bofp.test`). The password comes from `SEED_PASSWORD` and the output is git-ignored.

Order of application: migrations → `seed.sql` → `seed-auth.local.sql`.

2026-12-06: `20261206000003_book_to_test_accounts.sql` — the generated holders' 571 resting orders moved to
test-1 … test-30 (round robin): buy orders lock the test account's coins, sell orders carry their reserved shares.
The market maker's and the owner's orders stayed.

The prototype trades on this server (`prototype/tournaments/market-api.js`): every order, trade and cancel is a call
to `place_order` / `cancel_orders` as the signed-in account; the screens re-read the server every 5 s and on pull-down.
`?demo` in the address runs the old in-browser demo instead (UI checks only).

Checks: `npm run test:market` places orders through the UI against a local copy of this server
(`tests/market-local/`: Postgres with the migrations + seed + `prepare.sql`, PostgREST in `POSTGREST`,
supabase-js in `SUPABASE_JS_DIR`) and checks every result in the database.

Rules built in: price step 1 coin, whole shares, money in hundredths of a coin; buy/sell, market/limit;
limit orders rest until cancelled; best price first, then the oldest order; trades at the resting order's price;
self-trades allowed; 0.5% fee from the buyer and from the seller, both to «КУБЫШКА»;
spread % = (ask − bid) / bid, as in the app; 24 h volume = shares.

Owner's console (SQL editor / service key only):

```sql
select admin_credit('test-5', 1000000, 'Пополнение по команде');           -- coins, with a comment in the journal
select place_order(1, 'buy', 'market', 5, null, (select id from accounts where login = 'test-5'));
select cancel_orders(array[123]);
```
