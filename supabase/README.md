# Market database (Supabase project «BOFP V3», organization «BOFP Version 3»)

A separate project from the game database. Nothing here touches «SMUSSENCO's Project».

- `migrations/20261205000001_market.sql` — schema, matching engine, read views, access rules.
- `data/market_snapshot.json` — 28 stocks from the 2026-12-05 13:48 snapshot (book levels, header values).
- `seed/build-seed.cjs` → `seed/seed.sql` — accounts, wallets, holdings, order book, 30 days of generated trades.
- `seed/build-auth.cjs` → `seed/seed-auth.local.sql` — e-mail sign-in for `owner` and `test-1 … test-30`
  (`<login>@bofp.test`). The password comes from `SEED_PASSWORD` and the output is git-ignored.

Order of application: migration → `seed.sql` → `seed-auth.local.sql`.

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
