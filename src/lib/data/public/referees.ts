/** How many cards each referee shows, compared with what is usual in the leagues they work in. Kept free of runtime imports so scripts can load it directly. */
import type { Referee } from '../types'
import type { StatRow } from './team-stats'

/** Who was in charge of a match. */
export interface RefereeLog { date: string; home: string; away: string; referee: number }
export interface RefereedRow extends StatRow { referee?: number }

/** Matches of an ordinary referee added to each one. Chosen on 2025-26, checked on 2026-27. See scripts/backtest-referees.ts. */
export const REFEREE_PRIOR = 20
/** The league's latest matches that set what is usual, and the fewest that will do. The same as for the teams' figures. */
const USUAL = 400
const MIN_USUAL = 60

const DAY = 86_400_000
/** Adds the referee to each match. The two sources can date a match some days apart when it was moved. */
export function withReferees(rows: readonly StatRow[], log: readonly RefereeLog[]): RefereedRow[] {
  const byPair = Map.groupBy(log, (l) => `${l.home}|${l.away}`)
  return rows.map(({ date, home, away, stats }) => {
    const found = byPair.get(`${home}|${away}`)?.find((l) => Math.abs(Date.parse(l.date) - Date.parse(date)) <= 4 * DAY)
    return { date, home, away, stats, ...(found ? { referee: found.referee } : {}) }
  })
}

type Figures = NonNullable<Referee['record']>['own']
const sum = ([h, a]: readonly [number, number]) => h + a
/** Cards count a red as two, so the yellows are what is left. */
const figures = (r: RefereedRow) => ({ cards: sum(r.stats!.cards!), yellows: sum(r.stats!.cards!) - 2 * sum(r.stats!.reds ?? [0, 0]), reds: sum(r.stats!.reds ?? [0, 0]), fouls: r.stats!.fouls ? sum(r.stats!.fouls) : null })
const mean = (xs: readonly (number | null)[]) => { const known = xs.filter((x) => x !== null); return known.length ? known.reduce((a, x) => a + x, 0) / known.length : 0 }
const average = (list: readonly ReturnType<typeof figures>[]): Figures & { cards: number } => ({ cards: mean(list.map((x) => x.cards)), yellows: mean(list.map((x) => x.yellows)), reds: mean(list.map((x) => x.reds)), fouls: mean(list.map((x) => x.fouls)) })

/**
 * A referee's matches against the league average at the time of each one. `leagues` holds each league's matches sorted by date, all played before the one being forecast.
 * Null without any. `strictness` is how many times the usual number of cards to expect, pulled toward 1 while there is little to go on.
 */
export function refereeRecord(leagues: readonly (readonly RefereedRow[])[], referee: number, prior = REFEREE_PRIOR): Referee['record'] {
  const pairs = leagues.flatMap((rows) => {
    const known = rows.filter((r) => r.stats?.cards)
    return known.flatMap((r) => {
      if (r.referee !== referee) return []
      const before = known.filter((x) => x.date < r.date).slice(-USUAL)
      return before.length < MIN_USUAL ? [] : [{ own: figures(r), usual: average(before.map(figures)) }]
    })
  })
  if (!pairs.length) return null
  const [own, usual] = [average(pairs.map((p) => p.own)), average(pairs.map((p) => p.usual))]
  const shown = ({ yellows, reds, fouls }: Figures): Figures => ({ yellows, reds, fouls })
  return { matches: pairs.length, own: shown(own), usual: shown(usual), strictness: (pairs.length * (own.cards / usual.cards) + prior) / (pairs.length + prior) }
}
