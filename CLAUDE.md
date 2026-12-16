# Project rules (from the owner)

## Matches
- A match is always shown as two lines: the home team on the first line, the away team on the second, scores on the right.
- This applies everywhere: the tournaments screen, the tournament calendar, brackets, ratings, point details, and any screen built later.
- Never put the two teams on one line ("Home 1 : 2 Away").
- Inside a round, finished matches come first, then live, then upcoming. Your own match is never lifted to the top.
- Calendar dates are short: «27.08», never «27 августа».

## Style
- Minimal: thin lines, outlined icons, light outlined buttons, one accent colour. Nothing heavy or boxy.
- A player's rating always sits on a coloured plate, as in Score Clash (`ratingBadge`, colours from `ratingColor`).

## News
- A limited action always has a yellow countdown under its button.
- Wherever a specific tournament is named, its logo is shown and a tap opens that tournament.
- A match's scorers: the home team's on the left, the away team's on the right; our players, scorer and assistant, no minutes, no team average rating.
- Stories are round, without captions; each is a poster (made in Magnific, `assets/stories/`) with live content on top and one button at the bottom.

## Tables
- Every league table has one structure: И, О, Мячи, then В, Н, П (and xG, Форма where shown).
- The position and the team logo are always fixed (sticky) and close together.
- When a table is swiped sideways, the names fold away and only the position, the logo (or coloured alliance letters) and the numbers stay.
- Long column names are shortened; the auction column uses our gavel icon.

## You (the player's own account)
- Your avatar and your coin balance are in the top-right corner of every screen, including detail screens.
- Your data is your real account: the same avatar and numbers everywhere. You appear only where you really belong (your alliance, your club).
- When your row is pinned outside the table, a tap on it scrolls the list to your place.

## Navigation
- A tap on any tab-bar button goes to the start screen of that tab: every screen opened on top of it closes and the list goes to the top.
- In «Все турниры» the ratings stay on top while the list scrolls; group headers stick under them.

## Tournament screen
- Rules are not written under stages or above lists. They live only in the «Правила и рейтинг» tab.
- The stage card under the timeline is hidden until a dot is tapped; a tap anywhere outside the timeline folds it.
- «Правила турнира» on the stage card switches to the «Правила и рейтинг» tab at that stage (no modal).
- Individual tournaments (fan clubs, national teams, UEFA cups): tabs are Таблица, Календарь, Рейтинг и аукцион, … ; inside, «Рейтинг» on the left and «Аукцион» on the right, with a yellow dot where something concerns you.
- A real knock-out bracket (each round feeds the next) is a swipe pager like in the Battle of Predictions app: rounds side by side, a bracket line merges two entries into the next round with an arrow to it; while swiping, the next round stands where the arrows point and tightens at the end.
- In a fan-club rating, the green ticket in place of the position means the player has a bid in the running auction that still stands.
- Coupons appear in the header only on the auction screen.
- European cups: qualification rounds 1–4, then the league (main) stage with its tours, then 1/16, 1/8, 1/4, 1/2, final. Never write «пары сформируются автоматически».
- While an auction is running, in its last 24 hours the auction tab of the tournament carries an animated gavel and a countdown.

## Activity
- Blocks: Галеадор (season tracker on top, the player's tournaments below; a passed level gives a penalty kick), Лесенка прогнозов, Футбольный куш, Викторина.
- Ladder coupons look like match tickets: the two clubs' logos on a gradient between their colours; the match still in two lines.
- Ladder leaderboard: weekly, by coupon level; record holders (highest level, total level, % correct) all lead to one summary table.
- Футбольный куш: one free kick a day (1 000 coins), then the player's own stake; 5 points hide ×0, ×0,4, ×1,1, ×1,25, ×2 — 95 % return per kick on average (5 % to us).

## Profile
- Header: framed avatar left with PWR on a green plate under it (tap → PWR radar); name and flag, then followers (with their icon) and the account date in one line beside it. No «alliance · team» line: the career tiles (alliance squad, team, fan club, national team, ATP with the racket rating, ATP pair, mixed — only those the player has) sit in the header instead.
- Your own profile: tokens and inventory next to the coin balance in the profile's top bar.
- The trophy shelf (owner's art in `assets/profile/trophies`): a swipeable coverflow of small trophies, five or more in view, the most valuable in the middle and tallest, each next one lower, standing on one line with room between them; a tap on any trophy opens the hall of fame.
- Tabs under the header: Обзор, Матчи, Карьера, Статистика, Турниры, Трофеи. The calendar is the first block of «Обзор».
- A player's matches as in FlashScore: date, the two teams in two lines (the player's side bold), what the player did (goal and assist icons, rating plate), the score, a В/Н/П square, and a thin outline in the result's colour (green, yellow, red; red for live).
- Coins and the portfolio are not repeated in the profile (header balance, «Портфель» tab); tokens and inventory only in your own profile.
- Career is one tab: role chips, the current club with PWR, actions (own profile) and the transfer history.
- Someone else's profile: no wallet; «В друзья», «Подписаться», «Сравнить PWR».

