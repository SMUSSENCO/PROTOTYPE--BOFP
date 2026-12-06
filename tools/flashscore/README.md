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
