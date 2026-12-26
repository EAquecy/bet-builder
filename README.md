# PitchQuant

Football tactical analysis and quantitative sports pricing for today's matches in the Premier League, La Liga, Serie A, Bundesliga, Ligue 1 and Liga Portugal.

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
| [football-data.co.uk](https://www.football-data.co.uk) | Results, corners, xG and bookmaker prices for this season and last, plus upcoming fixtures. Its owner offers it for private, non-commercial use, so keep this app personal. |
| [openfootball](https://github.com/openfootball/football.json) | Fixture dates and four past seasons of results. Public domain. |
| `data/briefing.json` | Injuries, suspensions and coach changes, gathered once a day from public reports with a link to each source. |

A match appears only when a source confirms its kickoff time. If injuries were not checked, the match says so and its error band is wider. Squad continuity and new-signing output have no free source, so they are left out. You can type your own bookmaker's odds on the Verdict tab.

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

## Screens

| Route | Contents |
| --- | --- |
| `/` | Today's matches as prediction cards or a scanner table. There is no date picker by design. |
| `/match/[id]` | Verdict, coach and formation, H2H and squads, injuries and fatigue, predictions and bet builder. |
| `/quant-lab` | Margin removal, EV against error, arbitrage, lagging quotes, middles, combo margin. |
| `/staking` | Kelly sizing, growth curve, Monte Carlo drawdown. |
| `/journal` | Positions, closing line value and a sample-size test. |

## How a prediction is made

1. Expected goals start from team attack and defence ratings plus home advantage.
2. Tactical matchup, absences, fatigue and head to head each apply a small multiplier.
3. The result is blended half and half with the goals implied by the sharp market.
4. A Dixon-Coles scoreline grid gives every goals market. Corners use a separate distribution and are treated as independent of goals.
5. A price is a `BET` only when the probability gap is larger than the model's error band plus costs.

The multipliers, the matchup rules in `src/lib/model/tactics.ts` and the error band are **judgments, not fitted values**. They have not been backtested, and neither has profit against real odds.

The team ratings have been. `node scripts/backtest.mjs` rates teams before each of 1,925 matches from 2025-26, a season not used for tuning. Lower log loss is better:

| Market | Ratings | League averages |
| --- | --- | --- |
| Win, draw, loss | 0.962 | 1.053 |
| Over 2.5 goals | 0.678 | 0.682 |

The ratings clearly help with results and barely help with goal totals. They also underrate strong favorites: teams given about 64% won 73% of the time.

## Two notes on the formulas

- `t = 2.33` is the one-sided **1%** critical value. The one-sided 5% value is 1.645. The journal defaults to 2.33 and offers both.
- Growth at twice Kelly is only exactly zero in the continuous approximation. The staking page shows the exact zero point.

## Code layout

```
src/lib/quant      pricing, Kelly and CLV maths, no dependencies
src/lib/model      scoreline grid, tactics, schedule, match analysis
src/lib/data       types, free sources (public/), sample slate, paid adapters (live/), service.ts picks between them
src/lib/storage    repository interfaces and the localStorage version
src/components     screens
```

To add cloud sync, implement `Repositories` from `src/lib/storage/types.ts` and swap it in `src/lib/storage/index.ts`.
