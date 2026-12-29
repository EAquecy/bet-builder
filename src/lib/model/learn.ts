/**
 * How the app learns from its own marked picks. For each kind of pick it compares how often we said it would land with how often it did,
 * and moves later chances part of the way. The more picks a kind has, the further it may move. With few picks the change is next to nothing.
 */
import type { CardPick } from './analyse'
import type { Leg } from './markets'
import learned from '../../../data/learned.json'
import { listedClub, onSportyBet } from '../sportybet'

/** SportyBet's own name for a pick's market. Where SportyBet puts the club's name, this says Home Team or Away Team, so matches can be counted together. */
export function eventOf(id: string, home: string, away: string): string {
  const market = onSportyBet(id, home, away)?.path.at(-2)
  if (!market) return 'Not seen on SportyBet'
  return market.replace(`${listedClub(home)} Over/Under`, 'Home Team Over/Under').replace(`${listedClub(away)} Over/Under`, 'Away Team Over/Under')
}

/** The event, and for a total also the side taken, because overs and unders miss in opposite directions. */
export function kindOf(id: string, home: string, away: string): string {
  const event = eventOf(id, home, away)
  const side = id.startsWith('player:') ? undefined : /([ou])[\d.]+$/.exec(id)?.[1]
  return side ? `${event}: ${side === 'o' ? 'Over' : 'Under'}` : event
}

export interface Lesson {
  /** Marked picks of this kind, how many landed, and how many we expected to. */
  picks: number
  right: number
  expected: number
  /** Added to the log-odds of later picks of this kind. */
  shift: number
}
export type Lessons = Record<string, Lesson>
/** Picks with the same chance are kept together: chance, picks, picks that landed. */
export type Counted = [p: number, picks: number, right: number]

const logit = (p: number) => Math.log(p / (1 - p))
const chance = (x: number) => 1 / (1 + Math.exp(-x))

/**
 * How far off a kind of pick is thought to be before any result is in, as a standard deviation in log-odds. 0.1 is about two points at 75%.
 * Tested on past matches with scripts/backtest-learning.ts: much looser, and the app chases luck and gets worse.
 */
export const DOUBT = 0.1

/** The shift that fits the results best, held back by how little a kind of pick is usually off. */
export function lessonFrom(rows: readonly Counted[], doubt = DOUBT): Lesson {
  let shift = 0
  for (let i = 0; i < 20; i++) {
    let [slope, bend] = [-shift / doubt ** 2, 1 / doubt ** 2]
    for (const [p, n, right] of rows) {
      const q = chance(logit(p) + shift)
      slope += right - n * q
      bend += n * q * (1 - q)
    }
    shift += slope / bend
    if (Math.abs(slope / bend) < 1e-7) break
  }
  const sum = (get: (r: Counted) => number) => rows.reduce((a, r) => a + get(r), 0)
  return { picks: sum((r) => r[1]), right: sum((r) => r[2]), expected: sum((r) => r[0] * r[1]), shift }
}

let current: Lessons = learned.lessons
/** For the daily script, which learns from new results and then makes the day's picks in one go. */
export const setLessons = (lessons: Lessons) => { current = lessons }

/** Everything learned from practice matches and from our own marked picks together. */
export function learn(practice: Record<string, readonly Counted[]>, marked: readonly { id: string; home: string; away: string; p: number; right: boolean }[], doubt = DOUBT): Lessons {
  const own = Map.groupBy(marked, (m) => kindOf(m.id, m.home, m.away))
  const kinds = [...new Set([...Object.keys(practice), ...own.keys()])].sort()
  return Object.fromEntries(kinds.map((k) => [k, lessonFrom([...(practice[k] ?? []), ...(own.get(k) ?? []).map((m): Counted => [m.p, 1, Number(m.right)])], doubt)]))
}

export interface Learnt {
  name: string
  picks: number
  /** Shares: what we said on average, what came in, and what we would say now for the same chance. */
  said: number
  came: number
  now: number
}
/** The lessons that move a chance the most, by at least half a point, biggest first. */
export const biggest = (lessons: Lessons): Learnt[] =>
  Object.entries(lessons)
    .map(([name, l]) => ({ name, picks: l.picks, said: l.expected / l.picks, came: l.right / l.picks, now: adjust(l.expected / l.picks, name, lessons) }))
    .filter((l) => Math.abs(l.now - l.said) >= 0.005)
    .sort((a, b) => Math.abs(b.now - b.said) - Math.abs(a.now - a.said))

/** The chance a pick had before the app adjusted it. Lessons are drawn from this one, so that they do not pile up on themselves. */
export const rawChance = (pick: Pick<CardPick, 'p' | 'raw'>) => pick.raw ?? pick.p

/** A chance after what the app has learned about picks of its kind. */
export function adjust(p: number, kind: string, lessons: Lessons = current): number {
  const shift = lessons[kind]?.shift
  return shift && p > 0 && p < 1 ? chance(logit(p) + shift) : p
}

/** A pick with its chance as the match cards show it. */
export function learnedLeg(leg: Leg, home: string, away: string): Leg {
  const model = adjust(leg.model, kindOf(leg.id, home, away))
  return model === leg.model ? leg : { ...leg, model, raw: leg.model }
}

/** The chance that all of these land, moved by as much as each pick's own chance, and never above the least likely of them. */
export const learnedJoint = (p: number, legs: readonly Leg[]) =>
  Math.min(legs.reduce((a, l) => (a * l.model) / (l.raw ?? l.model), p), ...legs.map((l) => l.model))
