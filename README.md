# PitchQuant

Football tactical analysis and quantitative sports pricing for today's matches in the Premier League, La Liga, Serie A, Bundesliga, Ligue 1 and Liga Portugal.

For education only. Not financial or betting advice.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

`npm test`, `npm run lint`, `npm run typecheck` and `npm run build` cover the checks.

With no configuration the app shows an **invented sample slate**, marked as such on screen. Clubs and coaches are real. Pairings, players, injuries, results, ratings and prices are not.

## Live data

Copy `.env.example` to `.env.local` and set the keys, or add them as environment variables on your host.

| Variable | Purpose |
| --- | --- |
| `API_FOOTBALL_KEY` | Turns live mode on. Fixtures, tables, injuries, lineups, coaches, schedule and head to head. |
| `ODDS_API_KEY` | Bookmaker prices. Without it, matches show predictions but no edge. |
| `ODDS_REFRESH_SECONDS` | Price cache time. Default three hours. |

Keys stay on the server and responses are cached to protect your quota. Opening one match uses up to ten API-Football requests, so check your plan's daily limit. The feeds do not supply corner averages, squad continuity, new-signing output, H2H xG or player importance. The app says so on each match and leaves those inputs out.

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

The multipliers, the matchup rules in `src/lib/model/tactics.ts` and the error band are **judgments, not fitted values**. The model has not been backtested.

## Two notes on the formulas

- `t = 2.33` is the one-sided **1%** critical value. The one-sided 5% value is 1.645. The journal defaults to 2.33 and offers both.
- Growth at twice Kelly is only exactly zero in the continuous approximation. The staking page shows the exact zero point.

## Code layout

```
src/lib/quant      pricing, Kelly and CLV maths, no dependencies
src/lib/model      scoreline grid, tactics, schedule, match analysis
src/lib/data       types, sample slate, live adapters, service.ts picks between them
src/lib/storage    repository interfaces and the localStorage version
src/components     screens
```

To add cloud sync, implement `Repositories` from `src/lib/storage/types.ts` and swap it in `src/lib/storage/index.ts`.
