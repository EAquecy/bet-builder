/** Attack and defence ratings from results alone. Kept free of runtime imports so scripts can load it directly. */

export interface ScoredMatch {
  date: string
  home: string
  away: string
  ft: readonly [number, number]
}

export interface RatingOptions {
  /** A result this many days old counts half as much as one from today. */
  halfLifeDays: number
  /** Goals of league-average evidence added to every team, which stops small samples running wild. */
  prior: number
  /** Starting assumption for clubs with no history in the division, who are usually newly promoted. */
  newcomer: { attack: number; defence: number }
  /** The same for clubs that came down from the division above. */
  relegated: { attack: number; defence: number }
}

/** Chosen on 2023-24 and 2024-25, then checked once on 2025-26. See scripts/backtest.mjs. */
export const RATING_OPTIONS: RatingOptions = { halfLifeDays: 400, prior: 12, newcomer: { attack: 0.75, defence: 1.25 }, relegated: { attack: 1.2, defence: 0.85 } }
/** Clubs that change division fare differently in the second tier. Chosen on the same two seasons. */
export const SECOND_TIER_OPTIONS: RatingOptions = { ...RATING_OPTIONS, newcomer: { attack: 0.95, defence: 1.05 }, relegated: { attack: 1.35, defence: 0.75 } }

export interface TeamRating {
  attack: number
  defence: number
}

export interface LeagueRatings {
  /** Average home and away goals. */
  goals: { home: number; away: number }
  teams: Map<string, TeamRating>
}

const DAY = 86_400_000
const AVERAGE: TeamRating = { attack: 1, defence: 1 }

/** Starting ratings for the clubs that were not in this division last season. */
export function startingRatings(current: Iterable<string>, lastSeason: ReadonlySet<string>, divisionAbove: ReadonlySet<string>, options: RatingOptions = RATING_OPTIONS): Map<string, TeamRating> {
  if (!lastSeason.size) return new Map()
  return new Map([...current].filter((t) => !lastSeason.has(t)).map((t) => [t, divisionAbove.has(t) ? options.relegated : options.newcomer]))
}

/** Weighted Poisson strength model, solved by alternating updates. Uses only matches before `asOf`. */
export function rateTeams(matches: readonly ScoredMatch[], asOf: string, options: RatingOptions = RATING_OPTIONS, starts?: ReadonlyMap<string, TeamRating>): LeagueRatings {
  const now = Date.parse(asOf)
  const rows = matches.filter((m) => m.date < asOf).map((m) => ({ ...m, w: 0.5 ** ((now - Date.parse(m.date)) / DAY / options.halfLifeDays) }))
  const weight = rows.reduce((a, r) => a + r.w, 0)
  if (!weight) return { goals: { home: 1.52, away: 1.22 }, teams: new Map() }
  const goals = {
    home: rows.reduce((a, r) => a + r.w * r.ft[0], 0) / weight,
    away: rows.reduce((a, r) => a + r.w * r.ft[1], 0) / weight,
  }
  const start = (team: string): TeamRating => ({ ...(starts?.get(team) ?? AVERAGE) })
  const names = [...new Set(rows.flatMap((r) => [r.home, r.away]))]
  const prior = new Map(names.map((n) => [n, start(n)]))
  let teams = new Map(names.map((n) => [n, start(n)]))
  for (let round = 0; round < 25; round++) {
    const sums = new Map(names.map((n) => [n, { scored: 0, expScored: 0, conceded: 0, expConceded: 0 }]))
    for (const r of rows) {
      const [h, a] = [teams.get(r.home)!, teams.get(r.away)!]
      const [sh, sa] = [sums.get(r.home)!, sums.get(r.away)!]
      sh.scored += r.w * r.ft[0]
      sh.expScored += r.w * goals.home * a.defence
      sh.conceded += r.w * r.ft[1]
      sh.expConceded += r.w * goals.away * a.attack
      sa.scored += r.w * r.ft[1]
      sa.expScored += r.w * goals.away * h.defence
      sa.conceded += r.w * r.ft[0]
      sa.expConceded += r.w * goals.home * h.attack
    }
    teams = new Map(
      names.map((n) => {
        const s = sums.get(n)!
        const p = prior.get(n)!
        return [n, { attack: (s.scored + options.prior * p.attack) / (s.expScored + options.prior), defence: (s.conceded + options.prior * p.defence) / (s.expConceded + options.prior) }]
      }),
    )
  }
  return { goals, teams }
}
