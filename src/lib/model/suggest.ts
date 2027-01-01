/** Ready-made bet builders. "Safe" means likelier, never certain. */
import type { Match } from '@/lib/data/types'
import { canMark, priceBuilder, type Analysis, type CardPick, type Leg, type PlayerPick } from './analyse'
import { bestCombination, CANDIDATES, safeEnough, type Mood } from './combine'
import { learnedJoint, learnedLeg } from './learn'
import type { LegGroup } from './markets'

export type { Mood }

/** The parts of an analysis that combinations are built from. */
export type BuilderInput = { [K in 'legs' | 'states' | 'counts' | 'marketCorners' | 'players' | 'card']: Analysis[K] }

export interface Pick {
  match: Match
  leg: Leg
  /** The same pick on the match's card. Every safe pick has one. */
  onCard?: CardPick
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

/**
 * The same combination with the wording and chances the match cards show, including cards saved earlier in the day. Combinations are still chosen by the model's own chances:
 * on past matches, choosing by the learned ones made them land slightly less often.
 */
export function withLessons(s: Suggestion): Suggestion {
  const picks = s.picks.map((x): Pick => ({
    ...x,
    leg: x.onCard ? { ...x.leg, label: x.onCard.label, model: x.onCard.p, raw: x.leg.model } : learnedLeg(x.leg, x.match.home.short, x.match.away.short),
  }))
  const p = learnedJoint(s.p, picks.map((x) => x.leg))
  return { ...s, picks, p, fairOdds: 1 / p }
}

const pickOf = ({ match, analysis }: Row, leg: Leg): Pick => {
  const onCard = analysis.card.find((c) => c.id === leg.id)
  return { match, leg, ...(onCard ? { onCard } : {}) }
}

/** Safe picks come only from the match's card, so whatever is called safe can be found there. */
const cardLegs = ({ analysis }: Row) => analysis.legs.filter((l) => analysis.card.some((c) => c.id === l.id))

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
  const legs = mood === 'safe' ? safeEnough(cardLegs(row)) : boldLegs(row.analysis.legs.filter((l) => l.kind === 'score' && !l.order && canMark(row.match, l)))
  const best = bestCombination(legs, row.analysis.states.model, mood)
  if (!best) return null
  const price = priceBuilder(row.analysis, best.legs)
  return {
    id: `${mood}:${row.match.id}`, title: null, mood, picks: best.legs.map((leg) => pickOf(row, leg)), p: best.p, fairOdds: 1 / best.p,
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
      return leg ? [pickOf(row, leg)] : []
    })
    .sort((a, b) => known(b) - known(a) || b.leg.model - a.leg.model)
}

/** One pick per match, each from a different kind of market. */
function varied(rows: readonly Row[], size: number, test: (leg: Leg) => boolean): Pick[] {
  const picks: Pick[] = []
  for (const row of rows.filter(isOpen).sort((a, b) => known(b) - known(a))) {
    if (picks.length === size) break
    const used = new Set(picks.map((x) => x.leg.group))
    const leg = cardLegs(row).filter((l) => l.kind === 'score' && test(l) && !used.has(l.group)).sort((a, b) => b.model - a.model)[0]
    if (leg) picks.push(pickOf(row, leg))
  }
  return picks
}

const scorerLeg = (x: PlayerPick): Leg => ({ id: `player:${x.team}:${x.form.name}`, group: 'player', label: `${x.form.name} to score`, kind: 'player', event: () => false, model: x.score, usual: 0.2, market: null, odds: null })

/** Combinations with one pick from each of several matches. Different matches are treated as unrelated. */
export function acrossMatches(rows: readonly Row[], mood: Mood): Suggestion[] {
  const make = (id: string, title: string, picks: Pick[], size: number) => (picks.length === size ? [combine(`${mood}:${id}`, title, mood, picks)] : [])
  if (mood === 'safe') {
    const mixed = varied(rows, 3, (l) => l.model >= 0.78)
    const rest = onePerMatch(rows, cardLegs, (l) => l.group === 'result' && l.model >= 0.7 && l.model <= 0.9).filter((x) => !mixed.some((y) => y.match.id === x.match.id))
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
