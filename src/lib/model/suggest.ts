/** Ready-made bet builders. "Safe" means likelier, never certain. */
import type { Match } from '@/lib/data/types'
import { priceBuilder, type Analysis, type Leg, type PlayerPick } from './analyse'
import { learnedJoint, learnedLeg } from './learn'
import { pickForCard, type LegGroup, type States } from './markets'

export type Mood = 'safe' | 'daring'

/** The parts of an analysis that combinations are built from. */
export type BuilderInput = { [K in 'legs' | 'states' | 'counts' | 'marketCorners' | 'players']: Analysis[K] }

export interface Pick {
  match: Match
  leg: Leg
}

export interface Suggestion {
  id: string
  title: string | null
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
  analysis: BuilderInput
}

/** The likeliest combination at or under this chance is suggested, so each one pays something worth having. */
const CEILING: Record<Mood, number> = { safe: 0.72, daring: 0.2 }
/** A pick has to lower the chance by this much, or it adds nothing the others do not already say. */
const MIN_EFFECT = 0.04
/** Below this the scoreline model is guessing. */
const FLOOR = 0.05
/** How many picks to combine for one match. Every pair and trio is tried, so this keeps the page quick. */
const CANDIDATES = 14

/**
 * The same combination with the chances the match cards show. Combinations are still chosen by the model's own chances:
 * on past matches, choosing by the learned ones made them land slightly less often.
 */
export function withLessons(s: Suggestion): Suggestion {
  const picks = s.picks.map(({ match, leg }) => ({ match, leg: learnedLeg(leg, match.home.short, match.away.short) }))
  const p = learnedJoint(s.p, picks.map((x) => x.leg))
  return { ...s, picks, p, fairOdds: 1 / p }
}

const isOpen = ({ match }: Row) => match.status === 'scheduled'

/** Longer shots, one from each kind of market, starting with what sets this match apart. */
const BOLD: LegGroup[] = ['result', 'htft', 'resultBtts', 'resultGoals', 'nil', 'btts', 'goals', 'range', 'half1', 'half2', 'halves', 'either', 'handicap', 'goalsBtts', 'half1Btts', 'homeGoals', 'awayGoals']

function boldLegs(legs: readonly Leg[]): Leg[] {
  return BOLD.flatMap((group) => {
    const [best] = legs.filter((l) => l.group === group && l.model >= 0.2 && l.model <= 0.62).sort((a, b) => b.model / b.usual - a.model / a.usual)
    return best ? [best] : []
  }).slice(0, CANDIDATES)
}

/** The best two or three picks from one match. */
export function sameMatch(row: Row, mood: Mood): Suggestion | null {
  if (!isOpen(row)) return null
  const states: States = row.analysis.states.model
  const scoring = row.analysis.legs.filter((l) => l.kind === 'score' && !l.order)
  const legs = mood === 'safe' ? pickForCard(scoring, states, CANDIDATES).filter((l) => l.model >= 0.6) : boldLegs(scoring)
  const p = Float64Array.from(states, (s) => s[4])
  const hits = legs.map((l) => Uint8Array.from(states, ([h, a, h1, a1]) => Number(l.event(h, a, h1, a1, 0))))
  const joint = (xs: number[]) => {
    const [x, y, z] = [hits[xs[0]!]!, hits[xs[1] ?? xs[0]!]!, hits[xs[2] ?? xs[0]!]!]
    let total = 0
    for (let k = 0; k < p.length; k++) if (x[k]! & y[k]! & z[k]!) total += p[k]!
    return total
  }
  let best: number[] | null = null
  let bestP = 0
  const consider = (xs: number[]) => {
    const all = joint(xs)
    if (all > CEILING[mood] || all < FLOOR || all <= bestP) return
    if (xs.some((x) => joint(xs.filter((y) => y !== x)) - all < MIN_EFFECT)) return
    best = xs
    bestP = all
  }
  for (let i = 0; i < legs.length; i++)
    for (let j = i + 1; j < legs.length; j++) {
      if (legs[i]!.group === legs[j]!.group) continue
      consider([i, j])
      for (let k = j + 1; k < legs.length; k++) if (legs[k]!.group !== legs[i]!.group && legs[k]!.group !== legs[j]!.group) consider([i, j, k])
    }
  if (!best) return null
  const found = (best as number[]).map((i) => legs[i]!)
  const price = priceBuilder(row.analysis, found)
  return {
    id: `${mood}:${row.match.id}`, title: null, mood, picks: found.map((leg) => ({ match: row.match, leg })), p: bestP, fairOdds: 1 / bestP,
    quote: price.estimatedQuote, marginKept: price.marginKept,
  }
}

function combine(id: string, title: string, mood: Mood, picks: Pick[]): Suggestion {
  const p = picks.reduce((a, x) => a * x.leg.model, 1)
  const priced = picks.every((x) => x.leg.odds !== null && x.leg.market !== null)
  return {
    id, title, mood, picks, p, fairOdds: 1 / p,
    quote: priced ? picks.reduce((a, x) => a * x.leg.odds!, 1) : null,
    marginKept: priced ? 1 - picks.reduce((a, x) => a * x.leg.odds! * x.leg.market!, 1) : null,
  }
}

/** Matches with a longer history and checked injuries come first, because the model knows them better. */
const known = ({ match }: { match: Match }) => Number(!match.shortHistory) + Number(match.teamNews.checked)

/** The likeliest pick from each match that passes the test, best first. */
function onePerMatch(rows: readonly Row[], legsOf: (row: Row) => readonly Leg[], test: (leg: Leg) => boolean): Pick[] {
  return rows
    .filter(isOpen)
    .flatMap((row) => {
      const [leg] = legsOf(row).filter(test).sort((a, b) => b.model - a.model)
      return leg ? [{ match: row.match, leg }] : []
    })
    .sort((a, b) => known(b) - known(a) || b.leg.model - a.leg.model)
}

/** One pick per match, each from a different kind of market. */
function varied(rows: readonly Row[], size: number, test: (leg: Leg) => boolean): Pick[] {
  const picks: Pick[] = []
  for (const row of rows.filter(isOpen).sort((a, b) => known(b) - known(a))) {
    if (picks.length === size) break
    const used = new Set(picks.map((x) => x.leg.group))
    const leg = pickForCard(row.analysis.legs.filter((l) => l.kind === 'score'), row.analysis.states.model, 8).filter((l) => test(l) && !used.has(l.group)).sort((a, b) => b.model - a.model)[0]
    if (leg) picks.push({ match: row.match, leg })
  }
  return picks
}

const scorerLeg = (x: PlayerPick): Leg => ({ id: `player:${x.team}:${x.form.name}`, group: 'player', label: `${x.form.name} to score`, kind: 'player', event: () => false, model: x.score, usual: 0.2, market: null, odds: null })

/** Combinations with one pick from each of several matches. Different matches are treated as unrelated. */
export function acrossMatches(rows: readonly Row[], mood: Mood): Suggestion[] {
  const make = (id: string, title: string, picks: Pick[], size: number) => (picks.length === size ? [combine(`${mood}:${id}`, title, mood, picks)] : [])
  if (mood === 'safe') {
    const mixed = varied(rows, 3, (l) => l.model >= 0.78)
    const rest = onePerMatch(rows, (r) => r.analysis.legs, (l) => l.group === 'result' && l.model >= 0.7 && l.model <= 0.9).filter((x) => !mixed.some((y) => y.match.id === x.match.id))
    return [...make('results', 'Results double', rest.slice(0, 2), 2), ...make('mixed', 'Mixed treble', mixed, 3)]
  }
  const winners = onePerMatch(rows, (r) => r.analysis.legs, (l) => l.group === 'result' && l.id.endsWith(' win'))
  const scorers = onePerMatch(rows, (r) => r.analysis.players.map(scorerLeg), (l) => l.model >= 0.3)
  const both = onePerMatch(rows, (r) => r.analysis.legs, (l) => l.id === 'btts:yes')
  return [...make('scorers', 'Goalscorer double', scorers.slice(0, 2), 2), ...make('winners', 'Four winners', winners.slice(0, 4), 4), ...make('goals', 'Both teams to score in four', both.slice(0, 4), 4)]
}

/** One combination per match, the best known matches first. */
export function sameMatchPicks(rows: readonly Row[], mood: Mood): Suggestion[] {
  return rows
    .flatMap((row) => {
      const s = sameMatch(row, mood)
      return s ? [{ s, known: known(row) }] : []
    })
    .sort((a, b) => b.known - a.known || b.s.p - a.s.p)
    .map((x) => x.s)
}
