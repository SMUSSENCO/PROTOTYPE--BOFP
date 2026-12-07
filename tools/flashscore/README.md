# Flashscore standings scraper

`scrape.cjs` opens flashscore.com standings pages in headless Chromium (Playwright),
accepts the cookie banner if shown, and reads each row of the overall table:
position, team name, matches played and points.

- Leagues: Premier League (`epl`), Bundesliga, LaLiga, Serie A, Ligue 1, Liga Portugal (`por`)
- European cups (league phase, 36 teams): Champions League (`ucl`), Europa League (`uel`), Conference League (`uecl`)

Output: `data/flashscore/latest.json`

```json
{ "fetched_at": "<ISO time>",
  "leagues": { "epl": [[pos, "Team", played, points], ...], ... },
  "eurocups": [ { "team": "Team", "comp": "ucl", "pos": 1, "played": 6, "points": 18 }, ... ] }
```

## Run on a Mac

```sh
npm i -g playwright && npx playwright install chromium && npm run flashscore
```

`scrape.cjs` also exports `scrapeTables(browser)`, which `feed.cjs` uses.

# Live feed to the market maker (`feed.cjs`)

`feed.cjs` keeps the market maker on the live Supabase server (RPC `mm_ingest`) up to date:

- **Every 15 minutes** it scrapes the 6 league tables and 3 eurocup tables and POSTs `{leagues, eurocups}`.
- **Fixtures.** Every 15 minutes it reads flashscore's day feed (yesterday, today and tomorrow, UTC). It keeps the matches of the 28 market clubs in the Premier League, Bundesliga, LaLiga, Serie A, Ligue 1, Liga Portugal, Champions League, Europa League and Conference League.
- **Live scores.** From 5 minutes before kick-off until the final whistle, it POSTs `{live: [{team, gf, ga, status: "live"}]}` for both teams every 60 seconds. `gf` is that team's goals. Before flashscore marks the match as started there is no score, so nothing is posted; no number is ever invented.
- **Final whistle.** It POSTs `status: "finished"` once, then scrapes and POSTs the tables again. Postponed, cancelled or abandoned matches are logged and skipped.
- **Log.** Every POST is written to stdout with a timestamp, together with the server's response (`{"table_rows":n,"eurocups":n,"live":n}`).

The ingest token comes from the `BOFP_INGEST_TOKEN` environment variable. It is never stored in the repository, and the script exits if the variable is missing.

```sh
BOFP_INGEST_TOKEN=... npm run flashscore:feed                    # runs until stopped
BOFP_INGEST_TOKEN=... npm run flashscore:feed -- --until-done    # exits when today's (Moscow) tracked matches are over
BOFP_INGEST_TOKEN=... npm run flashscore:feed -- --test          # one table POST + one live POST, then exits
```

## Run the feed on a Mac

```sh
npm i -g playwright
npx playwright install chromium
BOFP_INGEST_TOKEN=... npm run flashscore:feed
```

To keep it running in the background: `nohup env BOFP_INGEST_TOKEN=... npm run flashscore:feed > feed.log 2>&1 &`.
