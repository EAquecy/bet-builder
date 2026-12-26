/** Ready-made bet builders. "Safe" means likelier, never certain. */
import type { Match } from '@/lib/data/types'
import { priceBuilder, type Analysis, type Leg } from './analyse'

export type Mood = 'safe' | 'daring'

export interface Pick {
  match: Match
  leg: Leg
}

export interface Suggestion {
  id: string
  mood: Mood
  picks: Pick[]
  /** Chance that every pick lands. Picks from one match are priced together, because they affect each other. */
  p: number
  /** Break-even price: the offer has to beat this. */
  fairOdds: number
  /** What the best available prices would probably pay, when every pick has a price. */
  quote: number | null
  /** Bookmaker margin over the whole combination, when every pick has a price. */
  marginKept: number | null
}

export interface Row {
  match: Match
  analysis: Analysis
}

/** The likeliest combination at or under this chance is suggested, so each one pays something worth having. */
const CEILING: Record<Mood, number> = { safe: 0.72, daring: 0.2 }
/** A pick has to lower the chance by this much, or it adds nothing the others do not already say. */
const MIN_EFFECT = 0.03
/** Below this the scoreline model is guessing. */
const FLOOR = 0.05

/** Results and goals only: corner chances have never been checked against past matches. */
const usable = ({ analysis }: Row) => analysis.legs.filter((l) => l.kind === 'score')
const isWin = (l: Leg) => l.group === 'result' && l.label.endsWith(' win')
const isOpen = ({ match }: Row) => match.status === 'scheduled'

/** The best two or three picks from one match. */
export function sameMatch(row: Row, mood: Mood): Suggestion | null {
  if (!isOpen(row)) return null
  const legs = usable(row).filter((l) => l.model >= (mood === 'safe' ? 0.6 : 0.25) && l.model <= 0.93)
  const joint = (xs: Leg[]) => priceBuilder(row.analysis, xs).jointModel
  let best: { legs: Leg[]; p: number } | null = null
  const consider = (xs: Leg[]) => {
    const p = joint(xs)
    if (mood === 'daring' && !xs.some(isWin)) return
    if (p > CEILING[mood] || p < FLOOR || (best && p <= best.p)) return
    if (xs.some((x) => joint(xs.filter((y) => y !== x)) - p < MIN_EFFECT)) return
    best = { legs: xs, p }
  }
  legs.forEach((a, i) =>
    legs.slice(i + 1).forEach((b, j) => {
      if (a.group === b.group) return
      if (mood === 'safe') consider([a, b])
      for (const c of legs.slice(i + j + 2)) if (c.group !== a.group && c.group !== b.group) consider([a, b, c])
    }),
  )
  if (!best) return null
  const found: { legs: Leg[]; p: number } = best
  const price = priceBuilder(row.analysis, found.legs)
  return {
    id: `${mood}:${row.match.id}`, mood, picks: found.legs.map((leg) => ({ match: row.match, leg })), p: found.p, fairOdds: 1 / found.p,
    quote: price.estimatedQuote, marginKept: price.marginKept,
  }
}

function combine(id: string, mood: Mood, picks: Pick[]): Suggestion {
  const p = picks.reduce((a, x) => a * x.leg.model, 1)
  const priced = picks.every((x) => x.leg.odds !== null && x.leg.market !== null)
  return {
    id, mood, picks, p, fairOdds: 1 / p,
    quote: priced ? picks.reduce((a, x) => a * x.leg.odds!, 1) : null,
    marginKept: priced ? 1 - picks.reduce((a, x) => a * x.leg.odds! * x.leg.market!, 1) : null,
  }
}

/** Matches with bookmaker prices come first: they have more data behind them, and the odds can be compared. */
const known = ({ match }: { match: Match }) => Number(match.odds !== null)

/** The likeliest pick from each match that passes the test, best first. */
function onePerMatch(rows: readonly Row[], test: (leg: Leg) => boolean): Pick[] {
  return rows
    .filter(isOpen)
    .flatMap((row) => {
      const [leg] = usable(row).filter(test).sort((a, b) => b.model - a.model)
      return leg ? [{ match: row.match, leg }] : []
    })
    .sort((a, b) => known(b) - known(a) || b.leg.model - a.leg.model)
}

/** Combinations with one pick from each of several matches. Different matches are treated as unrelated. */
export function acrossMatches(rows: readonly Row[], mood: Mood): Suggestion[] {
  const make = (id: string, picks: Pick[], size: number) => (picks.length === size ? [combine(`${mood}:${id}`, mood, picks)] : [])
  if (mood === 'safe') {
    const picks = onePerMatch(rows, (l) => l.model <= 0.88 && l.model >= 0.75)
    return [...make('double', picks.slice(0, 2), 2), ...make('treble', picks.slice(2, 5), 3)]
  }
  const winners = onePerMatch(rows, isWin)
  const goals = onePerMatch(rows, (l) => l.group === 'goals' && l.label.includes('over') && l.model <= 0.62)
  return [...make('winners', winners.slice(0, 4), 4), ...make('goals', goals.slice(0, 4), 4)]
}

export function sameMatchPicks(rows: readonly Row[], mood: Mood, count: number): Suggestion[] {
  return rows
    .flatMap((row) => {
      const s = sameMatch(row, mood)
      return s ? [{ s, known: known(row) }] : []
    })
    .sort((a, b) => b.known - a.known || b.s.p - a.s.p)
    .slice(0, count)
    .map((x) => x.s)
}
