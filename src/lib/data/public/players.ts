/** How often each player scores, assists, shoots, fouls and is carded. Kept free of runtime imports so scripts can load it directly. */

export interface PlayerRow {
  date: string
  team: string
  name: string
  position: string
  starter: boolean
  minutes: number
  goals: number
  assists: number
  shots: number
  onTarget: number
  fouls: number
  /** 1 when the player was booked or sent off. */
  cards: number
}

const RATES = ['shots', 'onTarget', 'assists', 'fouls', 'cards'] as const
export type Rates = Record<(typeof RATES)[number], number>

export interface PlayerForm {
  name: string
  goals: number
  appearances: number
  starts: number
  /** Matches with a goal among the last five played. */
  scoredInLastFive: number
  /** Expected goals in a typical start against an average opponent. */
  goalRate: number
  /** Expected number of each in a typical start, and for an ordinary starter in the same position. */
  rates: Rates
  usual: Rates
  /** What the player did in each of the last ten starts, oldest first. */
  lastStarts?: (Rates & { goals: number })[]
}

/** Share of shots on target that become goals across the leagues covered. */
const CONVERSION = 0.28
/** Matches' worth of evidence given to the shot-based estimate, because goals alone are mostly luck over half a season. */
export const GOAL_PRIOR = 14
/** Extra matches of an ordinary player's shooting added to everyone. */
export const SHOT_PRIOR = 2
const ORDINARY_ON_TARGET = 0.45
/** Someone who has started fewer than this many of the last five team matches may well not play. */
const MIN_RECENT_STARTS = 3
const MIN_MINUTES = 400
/** Matches of an ordinary player's figures added to each rate. Chosen on 10,369 starts in 2026-27. See scripts/backtest-players.mjs. */
const RATE_PRIOR: Rates = { shots: 4, onTarget: 8, assists: 25, fouls: 4, cards: 50 }

type Position = 'keeper' | 'defender' | 'midfielder' | 'forward'
const positionOf = (code: string): Position => (code === 'G' ? 'keeper' : /^(CD|LB|RB|SW)/.test(code) ? 'defender' : /M/.test(code) && !code.startsWith('AM') ? 'midfielder' : 'forward')
const total = (rows: readonly PlayerRow[], key: 'minutes' | keyof Rates) => rows.reduce((a, r) => a + r[key], 0)

/** What an ordinary starter does in 90 minutes, by position. */
export function positionRates(rows: readonly PlayerRow[]): Record<Position, Rates> {
  const starts = Map.groupBy(rows.filter((r) => r.starter), (r) => positionOf(r.position))
  const of = (p: Position) => {
    const own = starts.get(p) ?? []
    return Object.fromEntries(RATES.map((k) => [k, own.length ? total(own, k) / (total(own, 'minutes') / 90) : 0])) as Rates
  }
  return { keeper: of('keeper'), defender: of('defender'), midfielder: of('midfielder'), forward: of('forward') }
}

/** Regular outfield starters, most likely scorer first. `rows` must hold only matches already played, and `ordinary` is `positionRates` of them. */
export function regularPlayers(rows: readonly PlayerRow[], team: string, ordinary: Record<Position, Rates>): PlayerForm[] {
  const own = rows.filter((r) => r.team === team)
  const dates = [...new Set(own.map((r) => r.date))].sort()
  const recent = new Set(dates.slice(-5))
  const byName = Map.groupBy(own, (r) => r.name)
  return [...byName.values()]
    .flatMap((all): PlayerForm[] => {
      const played = all.filter((r) => r.minutes > 0).sort((a, b) => a.date.localeCompare(b.date))
      const minutes = played.reduce((a, r) => a + r.minutes, 0)
      const recentStarts = played.filter((r) => r.starter && recent.has(r.date))
      if (minutes < MIN_MINUTES || recentStarts.length < Math.min(MIN_RECENT_STARTS, recent.size)) return []
      const starts = Map.groupBy(played.filter((r) => r.starter), (r) => positionOf(r.position))
      const position = [...starts].sort((a, b) => b[1].length - a[1].length)[0]![0]
      if (position === 'keeper') return []
      const nineties = minutes / 90
      const onTarget = (played.reduce((a, r) => a + r.onTarget, 0) + SHOT_PRIOR * ORDINARY_ON_TARGET) / (nineties + SHOT_PRIOR)
      const goals = played.reduce((a, r) => a + r.goals, 0)
      const goalsPer90 = (goals + GOAL_PRIOR * onTarget * CONVERSION) / (nineties + GOAL_PRIOR)
      const usual = recentStarts.reduce((a, r) => a + r.minutes, 0) / recentStarts.length / 90
      // A booking is as likely in a shorter start, so cards are not scaled by minutes.
      const typical = (k: keyof Rates) => (k === 'cards' ? 1 : usual)
      const rates = Object.fromEntries(RATES.map((k) => [k, ((total(played, k) + RATE_PRIOR[k] * ordinary[position][k]) / (nineties + RATE_PRIOR[k])) * typical(k)])) as Rates
      return [{
        name: all[0]!.name, goals, appearances: played.length, starts: played.filter((r) => r.starter).length,
        scoredInLastFive: played.slice(-5).filter((r) => r.goals > 0).length, goalRate: goalsPer90 * usual,
        rates, usual: Object.fromEntries(RATES.map((k) => [k, ordinary[position][k] * typical(k)])) as Rates,
        lastStarts: played.filter((r) => r.starter).slice(-10).map(({ goals, shots, onTarget, assists, fouls, cards }) => ({ goals, shots, onTarget, assists, fouls, cards })),
      }]
    })
    .sort((a, b) => b.goalRate - a.goalRate)
}

/** Bets on one player. `key` is what is counted, and `from` is how many it takes. */
export const PLAYER_LINES = [
  { id: 'goals1', key: 'goals', from: 1, text: 'to score' },
  { id: 'goals2', key: 'goals', from: 2, text: 'to score 2+' },
  { id: 'involved1', key: 'involved', from: 1, text: 'to score or assist' },
  { id: 'assists1', key: 'assists', from: 1, text: 'to assist' },
  { id: 'shots1', key: 'shots', from: 1, text: '1+ shots' },
  { id: 'shots2', key: 'shots', from: 2, text: '2+ shots' },
  { id: 'shots3', key: 'shots', from: 3, text: '3+ shots' },
  { id: 'onTarget1', key: 'onTarget', from: 1, text: '1+ on target' },
  { id: 'onTarget2', key: 'onTarget', from: 2, text: '2+ on target' },
  { id: 'fouls1', key: 'fouls', from: 1, text: '1+ fouls' },
  { id: 'fouls2', key: 'fouls', from: 2, text: '2+ fouls' },
  { id: 'cards1', key: 'cards', from: 1, text: 'to be carded' },
] as const
export type PlayerLineId = (typeof PLAYER_LINES)[number]['id']
type Counted = (typeof PLAYER_LINES)[number]['key']

/** How uneven these counts are from match to match. Goals, assists and cards behave like plain chance. */
const SHAPE: Partial<Record<Counted, number>> = { shots: 6, onTarget: 6, fouls: 6 }

/** Chance of at least `from` when `mean` are expected. */
function atLeast(mean: number, from: number, shape?: number): number {
  let term = shape ? (shape / (shape + mean)) ** shape : Math.exp(-mean)
  let below = term
  for (let k = 1; k < from; k++) {
    term *= shape ? (((shape + k - 1) / k) * mean) / (shape + mean) : mean / k
    below += term
  }
  return 1 - below
}

/** Chance of a line landing if the player starts. `scale` is the side's expected goals compared with its usual level. */
export function playerChance(form: Pick<PlayerForm, 'goalRate' | 'rates'>, id: PlayerLineId, scale: number): number {
  const { key, from } = PLAYER_LINES.find((l) => l.id === id)!
  const { rates } = form
  // Shots and assists rise with a side's chances, but more slowly than its goals. Fouls and cards do not follow them.
  const gentle = Math.sqrt(scale)
  const mean = key === 'goals' ? form.goalRate * scale : key === 'involved' ? form.goalRate * scale + rates.assists * gentle : key === 'fouls' || key === 'cards' ? rates[key] : rates[key] * gentle
  return atLeast(mean, from, SHAPE[key])
}
