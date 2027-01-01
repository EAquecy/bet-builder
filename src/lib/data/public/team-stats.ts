/** Corners, shots, cards, fouls, offsides and saves: how much each side makes and allows. Kept free of runtime imports so scripts can load it directly. */

export const STATS = ['corners', 'shots', 'shotsOnTarget', 'cards', 'fouls', 'offsides', 'saves', 'reds'] as const
export type StatKey = (typeof STATS)[number]

export interface StatRow {
  date: string
  home: string
  away: string
  stats: Partial<Record<StatKey, [number, number]>> | null
  /** The most goals each side was ahead by at any time. */
  lead?: [number, number]
}

export interface StatForecast {
  home: number
  away: number
  /** Variance divided by mean, so counts can spread wider than Poisson. */
  spread: number
  /** League averages, to tell a normal match from an unusual one. */
  average: { home: number; away: number }
}

/** Matches of league-average evidence added to each side. Chosen on 2025-26, checked on 2026-27. See scripts/backtest-stats.mjs.
 * Offsides and saves were chosen on 2026-27, the only season with figures. A side's own red cards say nothing about its next one, so those stay close to the league average. */
export const STAT_PRIOR: Record<StatKey, number> = { corners: 16, shots: 6, shotsOnTarget: 12, cards: 30, fouls: 8, offsides: 8, saves: 16, reds: 200 }
const WINDOW = 38
const MIN_TEAM_MATCHES = 5
const MIN_LEAGUE_MATCHES = 60

const mean = (xs: readonly number[]) => xs.reduce((a, x) => a + x, 0) / xs.length

/** `rows` must be sorted by date and hold only matches before the one being forecast. */
export function forecastStat(rows: readonly StatRow[], key: StatKey, home: string, away: string, prior = STAT_PRIOR[key]): StatForecast | null {
  const known = rows.flatMap((r) => (r.stats?.[key] ? [{ ...r, value: r.stats[key] }] : []))
  if (known.length < MIN_LEAGUE_MATCHES) return null
  const recent = known.slice(-400)
  const average = { home: mean(recent.map((r) => r.value[0])), away: mean(recent.map((r) => r.value[1])) }
  /** Ratios to the league average for the same venue, pulled toward 1 when there is little evidence. */
  const rate = (team: string) => {
    const own = known.filter((r) => r.home === team || r.away === team).slice(-WINDOW)
    let made = 0, allowed = 0, expMade = 0, expAllowed = 0
    for (const r of own) {
      const [i, j, x, y] = r.home === team ? ([0, 1, average.home, average.away] as const) : ([1, 0, average.away, average.home] as const)
      made += r.value[i]
      allowed += r.value[j]
      expMade += x
      expAllowed += y
    }
    const pad = (prior * (average.home + average.away)) / 2
    return { n: own.length, made: (made + pad) / (expMade + pad), allowed: (allowed + pad) / (expAllowed + pad) }
  }
  const [h, a] = [rate(home), rate(away)]
  if (h.n < MIN_TEAM_MATCHES || a.n < MIN_TEAM_MATCHES) return null
  const totals = recent.flatMap((r) => r.value.map((v, i) => (v - (i ? average.away : average.home)) ** 2))
  const spread = Math.max(1.02, mean(totals) / ((average.home + average.away) / 2))
  return { home: average.home * h.made * a.allowed, away: average.away * a.made * h.allowed, spread, average }
}
