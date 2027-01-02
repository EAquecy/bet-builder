# Trebl

Formerly PitchQuant. Settings that start with `PITCHQUANT_` and what browsers have saved under `pitchquant:` keep the old name, so nothing is lost.

Football tactical analysis and quantitative sports pricing for today's matches in the Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Liga Portugal, the Dutch Eredivisie, the Turkish Süper Lig, the English Championship, the Scottish Premiership and the Cymru Premier.

For education only. Not financial or betting advice.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

`npm test`, `npm run lint`, `npm run typecheck` and `npm run build` cover the checks.

With no configuration the app shows **real matches from free sources**. No key or account is needed.

## Where the data comes from

| Source | Supplies |
| --- | --- |
| [football-data.co.uk](https://www.football-data.co.uk) | Results, corners, shots, cards, fouls, xG and bookmaker prices for this season and last, plus upcoming fixtures. Its owner offers it for private, non-commercial use, so keep this app personal. |
| [openfootball](https://github.com/openfootball/football.json) | Fixture dates and four past seasons of results. Public domain. |
| [open-matchday](https://github.com/oladeeayo/open-matchday) | Player figures, offsides, saves and goal times for every league but the Cymru Premier, and that league's fixtures, results and odds. Non-commercial use, credit required. |
| `data/picks`, `data/results` | The app's own record of predictions and how they turned out. |
| `data/briefing.json` | Injuries, suspensions and coach changes, gathered once a day from public reports with a link to each source. |

A match appears only when a source confirms its kickoff time. If injuries were not checked, the match says so and its error band is wider. Squad continuity and new-signing output have no free source, so they are left out. You can type your own bookmaker's odds on the Verdict tab.

The Cymru Premier is thinner than the rest: results from round 7 on, and no injuries, players, xG, table or coach details. It has win, draw and loss odds but no corner, card or shot picks. Its cards also leave out picks on halves and the order of goals, because its results give only the final score. The app marks these gaps.

SofaScore and LiveScore are not used: neither offers a public data feed.

| Variable | Purpose |
| --- | --- |
| `PITCHQUANT_SAMPLE=1` | Shows an invented slate for trying the screens. |
| `FOOTBALL_DATA_CO_UK=off` | Stops using football-data.co.uk. |
| `BRIEFING_URL` | Reads the briefing from another address. The default is this repository's `main` branch. |
| `API_FOOTBALL_KEY`, `ODDS_API_KEY`, `ODDS_REFRESH_SECONDS` | Optional paid feeds. Setting the first replaces the free sources. These adapters were tested only against stubbed responses. |

`npm run build` does not fetch match data. Behind a proxy, start Node with `NODE_USE_ENV_PROXY=1`.

### The daily briefing

`src/lib/data/public/briefing.ts` defines the format. Club names must match the short names in `clubs.ts`. `npx vitest run tests/public.test.ts` checks the file.

### The prediction record

`npm run predictions` does three things, once a day after the briefing:

- Saves today's twelve picks per match to `data/picks/<date>.json`, with the expected goals, chances and odds behind them. Only matches that have not kicked off are saved, and a saved match stays as it is until its lineups are announced (see below). The other exception is `npm run predictions -- --renew`, for use after a change to the app: it saves matches again if they are at least ten minutes from kickoff. Git keeps the earlier version. The commit time shows when it was saved.
- Learns from the marks (see below).
- Marks earlier picks in `data/results/<date>.json`, using football-data.co.uk and open-matchday. A mark is kept once given. It keeps looking for a missing result for 14 days.

Cards show the saved picks until the match is over, so the history marks what was on screen. A match then moves to the history: when a feed has its result, or 2 hours and 15 minutes after kickoff, because no free source says when a match ends. Its picks wait there for the daily run to mark them, since the free results come out once a day at most. A score, and the half-time score, can be entered sooner in `data/scores` when two news reports agree on it. That decides the picks that depend on the score, and the feeds decide the rest later. A player who did not play counts as neither right nor wrong. A kind of pick is judged only after 50 matches. The formulas behind the chances never change by themselves, but the chances on the cards do, as described next.

### Likely and real lineups

The morning's picks are built on the likely lineups from Bzzoiro Sports Data. The daily task then plans one run about 50 minutes before each kickoff time, and another about 20 minutes later if a lineup is still missing. Each run is `SLATE_URL=https://bet-builder-pearl.vercel.app/api/slate?tz=UTC npm run predictions -- --lineups`, then a push of `data/picks`. Each match is worked out again once, up to two minutes before kickoff, and published. `first` in `data/picks` keeps the morning's picks, and the history marks the latest ones. The Cymru Premier has no lineups, so its picks stay as they were in the morning.

A regular starter (three of the last five league matches) who is left out counts as missing, and an announced starter as fit. Players left out get no picks of their own. The effect on the other chances is small, usually under one point, and tests say it should be: on 902 matches of 2026-27, `scripts/backtest-lineups.ts` found that sides scored about 1.5% less per missing regular than the bookmakers' odds expected, a gain too small to tell from luck. The app moves goals by about 0.5% each, because the odds count for 85%.

The slips on `/bet-builder` follow every update, in each color, even when other games in the league have started. A game's pick is fixed at its own kickoff, and changed picks are labeled as new.

### Slips in the history

The color slips follow exactly from the saved cards, so nothing more is saved for them. The Safe and Daring combinations also depend on that moment's odds, so `npm run predictions` saves them in `combos` in `data/picks` (`src/lib/history/combos.ts`), and Risk level shows the saved ones. Each lineup run works them out again until one of their games is about to start. Picks that are on no card get their marks in `extra` in `data/results`. A slip is lost with one wrong pick, and a pick that did not count drops out.

### Live standing of each pick

While a match is on, every pick on a card and on a slip shows where it stands: "Came in" or "Missed" once nothing can change it, otherwise "On track" or "Not yet", with the figure so far (`src/lib/model/standing.ts`). `/api/live` adds goals, corners, shots, shots on target, offsides, cards and scorers to the scores. A count that Bzzoiro leaves empty on both sides means none yet; on 14 matches in play this agreed with its list of cards every time. One player's shots and fouls are not reported during a match, so those picks say "No live count" unless the player scores, which is also a shot on target.

All viewers share one copy, and matches are only read while someone has the page open. Each read takes two requests per match, so the refresh slows from every minute on days with up to 17 matches to every three minutes at 50. That keeps it near 4,000 of the 7,500 free requests a day. None of this marks a pick: Prediction History uses the final figures.

### Bzzoiro Sports Data

With `BSD_API_KEY` set, the app also uses [Bzzoiro Sports Data](https://sports.bzzoiro.com) for ten leagues, all but the Cymru Premier. `src/lib/data/public/bsd.ts` reads it.

- Live scores on the match cards and in Prediction History, through `/api/live`. The server keeps one copy a minute, so the number of visitors does not use up the 7,500 free requests a day.
- Announced lineups, usually about an hour before kickoff. Each card opens both elevens in formation, with the substitutes. An open page asks for them every two minutes from two hours before kickoff, and the server asks the source at most every three minutes per match. The source's predicted lineups are not used. A player pick is flagged when the player does not start.
- Who referees each match, usually named a day or more before. See "Referees" below.
- Kickoff times, when a match was moved by a few minutes, for example for TV.
- Injuries and suspensions, added to the morning briefing. A player the briefing did not name only moves the chances if they have been starting. The list changes after kickoff, so it is not used from then on.
- Results for `npm run predictions`: scores, goals in order, cards, match figures and player figures, soon after full time.

On the picks from 26 to 28 December 2026, marking with Bzzoiro alone gave the same mark in all 310 cases that could be compared. Two player names could not be matched, and such picks wait for open-matchday.

Its licence allows showing the data in this app but not passing on the raw data. Do not commit its files or the key. `BSD=on` tries it on a local server where the network adds the key.

### Referees

Each match shows its referee and how many yellow cards, red cards and fouls their league matches had since the start of last season, beside what was usual in those leagues (`src/lib/data/public/referees.ts`). Bzzoiro says who refereed each match and football-data.co.uk has the figures. Premier League and Championship referees are shared, so both count. The Cymru Premier has no referee data, and a match without a named referee is forecast from the two teams alone.

The expected bookings are multiplied by how strict the referee has been, with 20 ordinary matches mixed in so that a few matches change little. `scripts/backtest-referees.ts` tested this on lines from 2.5 to 5.5 bookings, each match forecast only from earlier ones. The 20 was chosen on 2025-26 and checked on 2026-27 (log loss, lower is better):

| | Matches | Teams only | With the referee | z |
| --- | --- | --- | --- | --- |
| 2025-26 | 2,984 | 0.6046 | 0.5987 | −3.2 |
| 2026-27 | 1,267 | 0.6092 | 0.6035 | −2.1 |

Bookings rated 60% or more came in 72.2% of the time with the referee and 71.7% without in 2026-27, so the gain is real but small. A player's fouls and cards are left as they were. On 11,589 starts in 2026-27, adjusting them for the referee made no difference that could be told from luck (z between −0.6 and −1.4). The half of a bookings forecast that comes from SportyBet's list, on days when there is one, is not adjusted.

### Cup and European matches

`src/lib/data/public/cups.ts` reads the Champions League, Europa League, Conference League and the main domestic cups from open-matchday. All of them count for rest days. Only the three European competitions count for a team's record, because domestic cup scores can include extra time and many opponents are from far lower divisions. The feed has no Welsh cup, no Portuguese league cup and no European qualifiers. It has no Turkish Cup either, so that one comes from Bzzoiro.

On 1,206 matches from 2026-27 this changed the rest check in about 500. It made the predictions neither better nor worse: 74.3% of card picks came in with and without it, and the log loss of the results stayed at 0.970. It is there so that the rest days shown are right.

### Learning from its own results

After marking, `npm run predictions` works out how far off each kind of pick has been and writes that to `data/learned.json`. A kind is a SportyBet event, with overs and unders kept apart. New cards use the adjusted chances, so an event that keeps missing gets a lower chance and loses places to others. A saved pick keeps its unadjusted chance as `raw`, and lessons are drawn from that one. Match cards, league slips, Risk level and each match's builder all show the adjusted chances. Risk level still chooses its combinations by the model's own chances. On 1,206 matches from 2026-27, choosing by the adjusted ones made the safe combinations land 71.5% of the time instead of 72.5%, and the daring ones 19.7% instead of 21.9%, which may be chance. `npm run predictions -- --results` marks and learns without saving picks.

It starts from practice: 3,904 earlier matches from this season and last, replayed by `scripts/replay.ts` with only what was known before each match (`data/practice.json`). Every pick we mark is added to that. It learns cautiously. A kind of pick is assumed to be off by no more than about two points, unless many results say otherwise, so one bad evening changes almost nothing.

`scripts/backtest-learning.ts` tests this day by day, using only earlier days. The figure is log loss, where lower is better:

| | 2025-26 | 2026-27 |
| --- | --- | --- |
| No learning | 0.53539 | 0.54268 |
| Cautious learning (used) | 0.53522 | 0.54159 |
| Trusting raw results | 0.54513 | 0.54544 |

The gain is clear this season (z = −4.0) and too small to be sure of last season (z = −1.2). It is small in both. Trusting raw results makes the app worse. In a second test the app learned from 2025-26 only and then built its cards for 2026-27: 74.7% of its picks came in, against 74.3% without learning.

### When someone sends SportyBet's full list

`npm run sportybet -- <file> [more files]` reads one or more JSON lists of every bet SportyBet has on a day's matches and writes `data/sportybet.json`. Matches already read for the same day stay in, and a new day starts afresh. For a file that covers several days, give the day first: `npm run sportybet -- 2027-01-02 <file>`. The list and its prices stay out of this repository and off the screens. What is kept is which of our picks SportyBet offers, and the goals, corners, shots, bookings, offsides and player chances its prices as a whole expect. Those matches then show only picks it offers. Its expected goals count for 85%, like other bookmaker odds, which past matches support. Its other figures count for half beside our own forecast. That share is a judgment, because no old prices were free to test it on. A match listed without any bet on the winner, as very one-sided ones can be, keeps its usual picks, because the list is too short for a card. The script also reports any market name in the app that SportyBet's list does not have.

## NBA and tennis

The switch in the menu (in the top bar on a phone) moves between football, the NBA and tennis, and keeps the same tab. Football lives at the root, the others under `/nba` and `/tennis`. Each sport has its own colors, set by `data-sport` in `globals.css`.

**Data.** Bzzoiro's basketball and tennis feeds, with the same key as football. Each allows 100 requests a day, counted from midnight UTC, shared by the daily runs and the live scores. Raw answers are never committed: `data/nba` and `data/tennis` hold only our own ratings, running averages, picks and marks.

**Daily run.** `npm run sports` (or `-- nba`, `-- tennis`) reads the last days' results, marks the saved picks, learns from them, and saves picks for the current day and the next. A game's picks can change until two minutes before it starts, and never after. Commit `data/nba` and `data/tennis` afterwards.

**Injuries.** The NBA feed has none, so `data/nba/news.json` is filled in before a run from public reports: the night's date, when they were read, the sources, and for each team (short name) who is `out` or `doubtful`. Neither gets a player pick.

**Days.** An NBA night goes by the date in New York, so games after midnight UTC belong to the evening before. Tennis goes by the date in UTC, and only covers the ATP and WTA tours, the Grand Slams and the United Cup (`data/tennis/tournaments.json`).

**NBA model.** Ratings for each team's attack and defense from 3,133 games, corrected for home court and for a second game in two nights. Where there are odds, they count for 85% of the expected points; that share is a judgment, not tested. A simulation then plays each game 24,000 times, by quarter and by player. On 1,813 past games the ratings alone scored a log loss of 0.607 on the winner (a coin flip scores 0.693). How much players' figures scatter was fitted on 334 player games of December 2026; on those same games, picks said to land 60% of the time or more landed within about 3 points of that for points and rebounds, 5 for assists, and up to 11 for threes. That is a small sample and not an independent test.

**SportyBet's list.** `npm run sportybet-nba -- <file>` reads a JSON list of every bet SportyBet has on NBA games into `data/nba/sportybet.json`, without prices: which of our bets it offers, and the margin, total and players' averages its prices expect. The next `npm run sports`, or `npm run sports -- --list` at once and without any request to the feed, then shows only bets it offers on those games, takes the margin and total as one more set of odds, and moves players' averages 85% of the way to its lines, because those know about injuries and new roles. That share is a judgment. A game without a list, or with one too short for twelve picks, is worked out as usual. A list without any player bets, which SportyBet adds late, leaves our player picks as they are. `npm run sportybet-tennis -- <file>` does the same for singles matches into `data/tennis/sportybet.json`: the winner's chance counts as one more bookmaker, and the lines on total games set 85% of the serve strength, again a judgment. Players are matched by name, whichever of them SportyBet puts first.

**Tennis model.** The odds give the winner's chance, from which serve strength follows, and every match is played out point by game by set. On 5,491 past matches our own Elo ratings added nothing to the odds, so they only count when there are none. On 887 past matches the card's picks came in about as often as we said; Total Games Under was the weakest (67.8% said, 64.1% came).

**Limits.** No confirmed NBA lineups before tip-off, so the fives shown are likely ones. Live scores are up to 15 minutes old in the NBA and 30 in tennis, without player figures. No aces. SportyBet has no bet on a tie-break in the match, so there is none here. Three tennis bets added on 2 January 2027 (1st set game handicap, 1st set and match, a set to nil) come from the same simulation but were not tested on past matches.

## Screens

| Route | Contents |
| --- | --- |
| `/` | Today's matches as prediction cards, suggested bet builders by risk level, or a scanner table that compares the odds with the model. There is no date picker by design. A floating circle totals the odds of every ticked pick across all matches. It can be dragged, and a tap lists the picks. |
| `/match/[id]` | Verdict, what's at stake, coach and formation, H2H and squads, injuries and fatigue, predictions and bet builder. |
| `/bet-builder` | One long slip per league and color with the likeliest single bet of that color from each game's card, and the chance that it all lands. The colors are deep green (86% and up), light green (76 to 85%) and amber (66 to 75%). "Mix" takes every deep green pick of each game, and up to three light green ones of 80% and up from a game without any; picks from one game are priced together. Games without a pick of the color are named below the slip. Player picks are left out, because their chance only holds if the player starts. It covers every league playing today, and never shows the next day's picks. The next day's games appear at midnight on the reader's clock. A night that runs past midnight stays above them, under its own date, until its last game is over. The NBA and tennis match pages follow the same rule. A slip keeps all its games until the last has been played, and each game shows whether it is in play or finished. A step-by-step list shows the market and option for each pick on SportyBet's match page and lets users tick off what they have added. The app does not make booking codes, because SportyBet's terms do not let robots interfere with its site and it may block automated activity; users can keep a code they made on each slip, saved in their browser. |
| `/history` | Today's saved predictions and all past ones, each marked right or wrong, with a review of what went wrong. "Traffic Lights" shows how the deep green, light green and amber slips did, league by league, since 30 December 2026. "Risk level" does the same for the Safe and Daring combinations since 31 December 2026. |
| `/analytics` | Bar charts of SportyBet events, by SportyBet’s own names, sorted into nearly always right, mostly right, often right, moderate and mostly wrong by the color bands below, from every marked pick, with where we fell short and each league's record. |
| `/journal` | Positions, closing line value and a sample-size test. |

## How a prediction is made

1. Expected goals start from team attack and defence ratings plus home advantage.
2. Tactical matchup, absences and head to head each apply a small multiplier.
3. The result is blended with the goals implied by the bookmakers' average odds, which count for 85%. Without odds, the ratings stand alone.
4. A Dixon-Coles scoreline grid gives every goals market. Corners use a separate distribution and are treated as independent of goals.
5. A price is a `BET` only when the probability gap is larger than the model's error band plus costs.

The multipliers, the matchup rules in `src/lib/model/tactics.ts` and the error band are **judgments, not fitted values**. They have not been backtested, and neither has profit against real odds.

The team ratings have been. `node scripts/backtest.mjs` rates teams before each of 2,443 matches from 2025-26, a season not used for tuning. Lower log loss is better:

| Market | Ratings | League averages |
| --- | --- | --- |
| Win, draw, loss | 0.981 | 1.056 |
| Over 2.5 goals | 0.682 | 0.686 |

The odds predict better still, which is why they carry most of the weight. `npx tsx scripts/backtest-odds.mjs <folder>` compares blends. The weight was chosen on 8,588 matches from 2022-23 to 2024-25 and checked on 4,091 from 2025-26 and 2026-27 (log loss, lower is better):

| Weight on the odds | Exact score | Win, draw, loss | Over 2.5 goals |
| --- | --- | --- | --- |
| None | 2.926 | 0.999 | 0.684 |
| 50% (used until 26 December 2026) | 2.902 | 0.985 | 0.677 |
| 85% | 2.895 | 0.980 | 0.675 |
| 100% | 2.894 | 0.979 | 0.674 |

Expected goals are not pulled toward the average: sides expected to score 2.2 scored 2.2 or 2.3, whichever blend is used. Spreading them further apart made predictions worse. The remaining 15% keeps injuries and team news in the forecast.

The ratings clearly help with results and barely help with goal totals. In the Championship alone the gain on results is small (1.052 against 1.065). Lines rated 75% or more happened 85% of the time, against 82% predicted.

### Markets, card picks and suggested bet builders

`src/lib/model/markets.ts` prices more than 300 selections named after SportyBet's markets: results, goals, halves, combinations, corners, bookings, first and last goal, leading at any time (1UP and 2UP), shots, saves and offsides. SportyBet's Bet Builder has fouls for players only and bookings for the whole match only, so match fouls and team bookings are left out. Goalkeeper saves are never suggested, because SportyBet counts them for one named goalkeeper and the lineup is not out yet when picks are made. Offsides are never suggested in the Championship, which has no VAR. `src/lib/data/public/players.ts` adds goals, assists, shots, fouls and bookings for each regular starter. Each card has twelve picks. It leads with what most people look for: the result, total goals, goals by one side and corners. SportyBet's 1UP and 2UP for the side likelier to lead follow, each when it is 55 to 88% likely. 1UP lands once that side leads by a goal at any time, and 2UP once it leads by two or if it wins, so 2UP lands nearly as often as a plain win. On 969 matches from 2026-27, 1UP picks were expected to land 67% of the time and did 66% (869 picks), and 2UP 67% and 69% (383). They stay out of combinations within one match, because we have not seen whether SportyBet's Bet Builder takes them with other picks, and off Cymru Premier cards, where no goal times are published to mark them with. Next comes the match's safe combination from the Risk level view, where the first four do not already cover it. The others come from the numbers: a likely goalscorer when there is one, up to two other player picks, and match picks of different kinds that stand out for these two teams. Each must also have come true this season: in at least 60% of the two teams' league and European matches together and half of each team's, or 60% of the player's starts. While a team has played fewer than ten, its last ten count instead. The info sign shows that record. Where there are too few figures, as in the Cymru Premier, joined bets fill the card. On 1,364 matches from 2025-26 and 2026-27, the match picks chosen this way were expected to land 77.6% of the time and did 77.8%. With only the last ten matches, used until 28 December 2026, 77.3% did, so the whole season is at least as good. Player picks were not part of that test. Shots on target did worse than expected (71% against 76% of 520). Picks that repeat or contradict each other are skipped.

Every chance is colored by the percentage shown: red at 50% or less, orange from 51 to 65%, amber from 66 to 75%, light green from 76 to 85% and green above 85% (`src/lib/bands.ts`). Cards, slips, Risk level, history and Analytics use the same bands.

The first four picks show at once and the rest open on request. Each card also shows three scores that fit the match: likely here, and more so than in an ordinary match. On 4,091 past matches one of the three landed 31% of the time, against 34% for the three likeliest, which are nearly the same everywhere. The single likeliest score is 1:1 in about three matches out of four, because a win is spread over many scores. Over 3,131 past matches the top winning score landed 11% of the time, the same as 1:1.

Every pick shows odds. A plain figure is the best bookmaker price in the free feeds, which cover only win, draw, loss and some goal lines. A figure with `~` is an estimate: the odds implied by the model's chance, less a typical bookmaker margin (5% on goals and results, 8% on corners, shots, bookings and fouls, 9% on scorers, taken from one SportyBet match page). Ticking picks adds them up in `src/lib/model/price-card.ts`. The total uses the chance that all of them land together, not the product of their odds, and is always an estimate for two or more picks.

The Risk level view suggests Safe and Daring combinations for each league, then for all leagues together. Safe picks come only from the match cards, with the same wording and chance, so each one can be found there. Daring picks are long shots and need not be on a card. Picks from one match share one set of possible scores, so their correlation is counted. Different matches are multiplied as unrelated.

The "What's at stake" tab shows who needs the win more, whether each side can afford a draw or a defeat, and whether a crucial match comes next. It is for information only and changes no chance. `src/lib/model/stakes.ts` has the rules. The table comes from Bzzoiro with the day's results taken back out. It has none for the Cymru Premier. `scripts/backtest-next.ts` tested one such case on eight leagues from 2017-18 to December 2026: a top-quarter side against a bottom-quarter one, with another top-quarter side next within four days. It won 56% of 158 matches where the odds implied 64%, which could be luck. Favorites with any hard match next, a Champions League match next, or three days' rest or less did as well as expected.

Every test below predicts a match only from earlier ones. Card picks and combinations use team ratings alone.

| Test | Estimated | Happened | Count |
| --- | --- | --- | --- |
| Goal-based card picks, 2025-26 | 74% | 75% | 29,316 |
| Safe, one match | 71% | 71% | 2,443 |
| Daring, one match | 20% | 19% | 2,443 |
| Likeliest scorer to score, 2026-27, four leagues not used for tuning | 23% | 24% | 907 |
| Corners rated 60% or more, 2026-27 | 67% | 66% | 3,175 |
| Shots rated 60% or more | 71% | 74% | 4,087 |
| Bookings rated 60% or more | 71% | 71% | 5,117 |
| Fouls rated 60% or more | 72% | 70% | 4,037 |
| Offsides rated 60% or more | 72% | 72% | 6,088 tested |
| Goalkeeper saves rated 60% or more | 72% | 73% | 6,088 tested |
| Player with 1+ shots, 2026-27 | 58% | 59% | 10,369 |
| Player with 2+ shots | 30% | 30% | 10,369 |
| Player with 1+ shots on target | 28% | 28% | 10,369 |
| Player to assist | 8% | 8% | 10,369 |
| Player with 1+ fouls | 59% | 61% | 10,369 |
| Player to be carded | 17% | 18% | 10,369 |

Booking points follow SportyBet's rule: 10 for a yellow, 25 for a red, and nothing for a second yellow that leads to a red. On 3,904 matches from 2025-26 and 2026-27, over 35.5 was expected in 60% and happened in 58 to 60%, and over 45.5 in 42% against 40 to 42%. The ranges are there because the results alone don't say which reds came from two yellows. When marking picks, the two result sources together do.

The player, offsides and saves settings were chosen on the same 2026-27 matches, so expect those to do a little worse from here. Player bookings and red cards beat a flat guess only slightly or not at all, so they are listed but never put on a card. Bets on the order of goals assume that within a half any order is as likely as another. In 408 matches where both sides scored, the home side was expected to score first in 53% and did in 56%.

- `BACKTEST=1 npx vitest run tests/builders.backtest.test.ts --disable-console-intercept`
- `node scripts/backtest-stats.mjs <folder>` and `node scripts/backtest-players.mjs <folder>`; each file explains which downloads it needs.

These check the chances, not profit. Small groups are noisy: GG/NG picks landed 54% against 60% estimated, over 184 picks. Wales was not part of any test. The Süper Lig was tested on its own when it was added: 5,009 card picks from 421 matches in 2025-26 and 2026-27 were expected to land 75.4% of the time and did 76.0%. On 450 matches from the same seasons, the 85% weight on the odds gave a log loss of 0.954 for win, draw and loss, against 0.986 without odds. The Eredivisie, added in January 2027, was tested the same way: 5,090 card picks from 433 matches were expected to land 74.4% of the time and did 75.2%. Booking points did worse there, 65% against 72% expected over 211 picks. On 456 matches the 85% weight gave 0.988 against 0.991 without odds.

Left out because no free source has the figures: anything in the first half other than goals (corners, bookings, shots), the first corner and first booking, player passes and tackles, throw-ins, goal kicks, woodwork, headers, goals from outside the box, penalties and goals by a substitute, and bets on the minute of a goal. The first player to be carded is left out as too close to a guess.

## Two notes on the formulas

- `t = 2.33` is the one-sided **1%** critical value. The one-sided 5% value is 1.645. The journal defaults to 2.33 and offers both.

## Code layout

```
src/lib/quant      pricing and CLV maths, no dependencies
src/lib/model      scoreline grid, tactics, schedule, match analysis
src/lib/history    saving, marking and reviewing predictions
src/lib/data       types, free sources (public/), sample slate, paid adapters (live/), service.ts picks between them
src/lib/storage    repository interfaces and the localStorage version
src/components     screens
```

To add cloud sync, implement `Repositories` from `src/lib/storage/types.ts` and swap it in `src/lib/storage/index.ts`.
