/** Every market the app can price, and the ones that say most about a match. Names follow SportyBet's. */
import { countGrid, probability, scoreGrid, type Grid } from './distributions'
import type { Match, OverUnder } from '@/lib/data/types'
import type { StatKey } from '@/lib/data/public/team-stats'

/**
 * Goals at full time, then goals at half-time. Count markets use only the first two numbers.
 * `run` says how the score got there, as RUN flags. Only legs marked `order` read it.
 */
export type MatchEvent = (home: number, away: number, home1: number, away1: number, run: number) => boolean
export type LegKind = 'score' | StatKey | 'player'

export const SECTIONS = ['Main', 'Goals', 'Halves', 'Combos', 'Corners', 'Bookings', 'Specials'] as const

/** `theme` keeps the card varied: at most one pick from each. */
const GROUPS = {
  result: ['1X2, Double Chance', 'Main', 'result'],
  dnb: ['Draw No Bet', 'Main', 'result'],
  handicap: ['Asian Handicap', 'Main', 'margin'],
  correct: ['Correct Score', 'Main', 'score'],
  margin: ['Winning Margin', 'Main', 'margin'],
  firstGoal: ['1st Goal', 'Main', 'order'],
  lastGoal: ['Last Goal', 'Main', 'order'],
  goals: ['Over/Under', 'Goals', 'goals'],
  range: ['Multigoals', 'Goals', 'goals'],
  btts: ['GG/NG', 'Goals', 'btts'],
  btts2: ['GG/NG 2+', 'Goals', 'btts'],
  homeGoals: ['Home Team Over/Under', 'Goals', 'homeTeam'],
  awayGoals: ['Away Team Over/Under', 'Goals', 'awayTeam'],
  homeRange: ['Home Multigoals', 'Goals', 'homeTeam'],
  awayRange: ['Away Multigoals', 'Goals', 'awayTeam'],
  nil: ['Clean Sheet, Win to Nil', 'Goals', 'nil'],
  parity: ['Odd/Even', 'Goals', 'none'],
  half1: ['1st Half - 1X2, Double Chance', 'Halves', 'halfResult'],
  half1Goals: ['1st Half - Over/Under', 'Halves', 'firstHalf'],
  half1Team: ['1st Half - Team Over/Under', 'Halves', 'firstHalf'],
  half1Range: ['1st Half - Multigoals', 'Halves', 'firstHalf'],
  half1Handicap: ['1st Half - Asian Handicap', 'Halves', 'halfResult'],
  half1First: ['1st Half - 1st Goal', 'Halves', 'order'],
  half1Correct: ['1st Half - Correct Score', 'Halves', 'score'],
  half1Btts: ['1st Half - GG/NG', 'Halves', 'firstHalf'],
  half2: ['2nd Half - 1X2, Double Chance', 'Halves', 'halfResult'],
  half2Goals: ['2nd Half - Over/Under', 'Halves', 'secondHalf'],
  half2Team: ['2nd Half - Team Over/Under', 'Halves', 'secondHalf'],
  half2Range: ['2nd Half - Multigoals', 'Halves', 'secondHalf'],
  half2Handicap: ['2nd Half - Asian Handicap', 'Halves', 'halfResult'],
  half2First: ['2nd Half - 1st Goal', 'Halves', 'order'],
  half2Btts: ['2nd Half - GG/NG', 'Halves', 'secondHalf'],
  halves: ['Highest Scoring Half', 'Halves', 'halves'],
  teamHalves: ['Home and Away Team Highest Scoring Half', 'Halves', 'halves'],
  both: ['Goals in Both Halves', 'Halves', 'halves'],
  either: ['Team to Win Either Half, Both Halves', 'Halves', 'either'],
  htft: ['Half Time/Full Time', 'Halves', 'htft'],
  resultGoals: ['1X2 & Over/Under', 'Combos', 'combo'],
  resultBtts: ['1X2 & GG/NG', 'Combos', 'combo'],
  dcGoals: ['Double Chance & Over/Under', 'Combos', 'combo'],
  dcBtts: ['Double Chance & GG/NG', 'Combos', 'combo'],
  goalsBtts: ['Over/Under & GG/NG', 'Combos', 'combo'],
  mix: ['GG or Over 2.5 Goals, Home Team or Over 2.5 and others', 'Combos', 'mix'],
  corners: ['Corners - Over/Under', 'Corners', 'corners'],
  homeCorners: ['Home Team Total Corners', 'Corners', 'corners'],
  awayCorners: ['Away Team Total Corners', 'Corners', 'corners'],
  cornerResult: ['Corners - 1X2', 'Corners', 'corners'],
  cornerHandicap: ['Corner Handicap', 'Corners', 'corners'],
  cornerRange: ['Corner Range', 'Corners', 'corners'],
  points: ['Booking Points-Over/Under', 'Bookings', 'cards'],
  // Nearly the same bet as booking points, so a card never carries it.
  cards: ['Bookings - Over/Under', 'Bookings', 'none'],
  // On SportyBet's match page but not in its Bet Builder, as a user's photos showed. Kept so that its list can be read.
  homeCards: ['Home Team Total Bookings', 'Bookings', 'none'],
  awayCards: ['Away Team Total Bookings', 'Bookings', 'none'],
  cardResult: ['Bookings 1X2', 'Bookings', 'cards'],
  reds: ['Sending Off', 'Bookings', 'none'],
  lead: ['1X2 - 1UP, 1X2 - 2UP', 'Specials', 'order'],
  shots: ['Shots', 'Specials', 'shots'],
  shotsOnTarget: ['Shots on Target', 'Specials', 'shots'],
  saves: ['Player Saves', 'Specials', 'shots'],
  offsides: ['Offsides', 'Specials', 'offsides'],
  // SportyBet's Bet Builder has fouls for players only. Kept so that picks saved before this was known can be marked.
  fouls: ['Fouls', 'Specials', 'none'],
  player: ['Players', 'Specials', 'player'],
} as const satisfies Record<string, readonly [title: string, section: (typeof SECTIONS)[number], theme: string]>

export type LegGroup = keyof typeof GROUPS
export const isGroup = (x: string): x is LegGroup => x in GROUPS
export const sectionOf = (group: LegGroup) => GROUPS[group][1]
const NOT_IN_BUILDER: readonly LegGroup[] = ['fouls', 'homeCards', 'awayCards']
export const MARKET_GROUPS = (Object.keys(GROUPS) as LegGroup[]).filter((key) => !NOT_IN_BUILDER.includes(key)).map((key) => ({ key, title: GROUPS[key][0], section: GROUPS[key][1] }))

export interface Leg {
  id: string
  group: LegGroup
  label: string
  kind: LegKind
  event: MatchEvent
  model: number
  /** `model` before what the app learned from earlier results, when that changed it. */
  raw?: number
  /** Chance of the same event in an ordinary match, which shows what is unusual here. */
  usual: number
  /** Market's fair view of the same leg, when it has a price. */
  market: number | null
  odds: number | null
  /** The event depends on the order of the goals, not only on the scores at half-time and full time. */
  order?: true
  /** Set when `odds` is worked out from other prices, not quoted for this pick. */
  derived?: true
  /** Decides the pick from each side's booking points, which can differ from its bookings when players are sent off. */
  onPoints?: (home: number, away: number) => boolean
  /** The stake comes back when this happens, so `model` counts only the other outcomes. */
  refund?: MatchEvent
}

/** All likely ways a match can go, as [home, away, home at half-time, away at half-time, probability]. */
export type States = [number, number, number, number, number][]

/** 44.8% of 29,402 goals in seven leagues from 2022 to 2026 came before half-time. */
const FIRST_HALF_SHARE = 0.448

const MIN_STATE = 4e-5

/** Splits each final score into halves. Every goal lands in the first half with the same chance. */
export function matchStates(grid: Grid): States {
  const split = (n: number, k: number) => {
    let ways = 1
    for (let i = 0; i < k; i++) ways = (ways * (n - i)) / (i + 1)
    return ways * FIRST_HALF_SHARE ** k * (1 - FIRST_HALF_SHARE) ** (n - k)
  }
  const out: States = []
  let total = 0
  grid.forEach((row, h) => row.forEach((p, a) => {
    if (p < 1e-5) return
    for (let h1 = 0; h1 <= h; h1++)
      for (let a1 = 0; a1 <= a; a1++) {
        const each = p * split(h, h1) * split(a, a1)
        // Dropping the rarest paths keeps the page quick and moves no chance by more than about half a point.
        if (each < MIN_STATE) continue
        total += each
        out.push([h, a, h1, a1, each])
      }
  }))
  for (const s of out) s[4] /= total
  return out
}

/** How the score got to where it ended, as flags. */
export const RUN = { homeFirst: 1, awayFirst: 2, homeLast: 4, awayLast: 8, homeFirst2: 16, awayFirst2: 32, homeLed1: 64, awayLed1: 128, homeLed2: 256, awayLed2: 512 } as const

/** Flags after one more goal, which makes the score h:a. */
function step(run: number, h: number, a: number, home: boolean, second: boolean): number {
  let out = (run & ~(RUN.homeLast | RUN.awayLast)) | (home ? RUN.homeLast : RUN.awayLast)
  if (h + a === 1) out |= home ? RUN.homeFirst : RUN.awayFirst
  if (second && !(run & (RUN.homeFirst2 | RUN.awayFirst2))) out |= home ? RUN.homeFirst2 : RUN.awayFirst2
  if (h - a >= 1) out |= RUN.homeLed1
  if (a - h >= 1) out |= RUN.awayLed1
  if (h - a >= 2) out |= RUN.homeLed2
  if (a - h >= 2) out |= RUN.awayLed2
  return out
}

/**
 * Every way the goals can fall for these scores, with how likely each is. Within a half, any order is as likely as another.
 * `seen` holds scorelines known to have come up on the way, which rules out some orders.
 */
export function runsOf(h: number, a: number, h1: number, a1: number, seen: readonly (readonly [number, number])[] = []): Map<number, number> {
  let now = new Map([['0:0', new Map([[0, 1]])]])
  for (let n = 1; n <= h + a; n++) {
    const second = n > h1 + a1
    const [th, ta] = second ? [h, a] : [h1, a1]
    const next: typeof now = new Map()
    for (const [at, runs] of now) {
      const [x, y] = at.split(':').map(Number) as [number, number]
      const left = th - x + ta - y
      for (const home of [true, false]) {
        const goals = home ? th - x : ta - y
        const [nx, ny] = home ? [x + 1, y] : [x, y + 1]
        if (goals <= 0 || seen.some(([sh, sa]) => sh + sa === n && sh !== nx)) continue
        const to = next.get(`${nx}:${ny}`) ?? new Map<number, number>()
        for (const [run, p] of runs) {
          const flags = step(run, nx, ny, home, second)
          to.set(flags, (to.get(flags) ?? 0) + (p * goals) / left)
        }
        next.set(`${nx}:${ny}`, to)
      }
    }
    now = next
  }
  return now.get(`${h}:${a}`) ?? new Map()
}

const runCache = new Map<number, [run: number, share: number][]>()
function runShares(h: number, a: number, h1: number, a1: number) {
  const key = ((h * 16 + a) * 16 + h1) * 16 + a1
  let found = runCache.get(key)
  if (!found) runCache.set(key, (found = [...runsOf(h, a, h1, a1)]))
  return found
}

/** The same outcomes, split by the order of the goals when that matters. */
export function eachOutcome(states: States, order: boolean, visit: (h: number, a: number, h1: number, a1: number, run: number, p: number) => void) {
  for (const [h, a, h1, a1, p] of states)
    if (order) for (const [run, share] of runShares(h, a, h1, a1)) visit(h, a, h1, a1, run, p * share)
    else visit(h, a, h1, a1, 0, p)
}

export function chance(states: States, event: MatchEvent, order = false): number {
  let total = 0
  eachOutcome(states, order, (h, a, h1, a1, run, p) => { if (event(h, a, h1, a1, run)) total += p })
  return total
}

export interface CountModel {
  grid: Grid
  usual: Grid
}
export type Counts = Partial<Record<StatKey, CountModel>>

const ORDINARY = matchStates(scoreGrid(1.5, 1.2))

export function countModel(f: { home: number; away: number; spread: number; average: { home: number; away: number } }): CountModel {
  return { grid: countGrid(f.home, f.away, f.spread), usual: countGrid(f.average.home, f.average.away, f.spread) }
}

export interface LegInput {
  home: string
  away: string
  states: States
  market: States | null
  counts: Counts
  /** Fair market view of corners. */
  marketCorners: Grid | null
  odds: Match['odds']
}

export function buildLegs({ home, away, states, market, counts, marketCorners, odds }: LegInput): Leg[] {
  const best = odds?.best
  const legs: Leg[] = []
  const add = (group: LegGroup, id: string, label: string, event: MatchEvent, price: number | null = null, kind: Exclude<LegKind, 'player'> = 'score', refund?: MatchEvent, order = false) => {
    const of = (s: States) => (refund ? chance(s, event) / (1 - chance(s, refund)) : chance(s, event, order))
    const count = kind === 'score' ? null : counts[kind]
    if (kind !== 'score' && !count) return
    const fair = kind === 'score' ? market && of(market) : kind === 'corners' && marketCorners ? probability(marketCorners, event as (h: number, a: number) => boolean) : null
    const plain = event as (h: number, a: number) => boolean
    legs.push({
      id: `${group}:${id}`, group, label, kind, event, odds: price, market: price ? fair : null,
      model: count ? probability(count.grid, plain) : of(states), usual: count ? probability(count.usual, plain) : of(ORDINARY), ...(refund ? { refund } : {}), ...(order ? { order: true as const } : {}),
    })
  }
  const lines = (group: LegGroup, name: string, value: (h: number, a: number, h1: number, a1: number, run: number) => number, wanted: number[], quotes: OverUnder[] = [], kind: Exclude<LegKind, 'player'> = 'score') => {
    for (const line of [...new Set([...wanted, ...quotes.map((q) => q.line).filter((l) => l % 1 === 0.5)])].sort((a, b) => a - b)) {
      const quote = quotes.find((q) => q.line === line)
      add(group, `${name}o${line}`, `${name}over ${line}`, (...s) => value(...s) > line, quote?.over, kind)
      add(group, `${name}u${line}`, `${name}under ${line}`, (...s) => value(...s) < line, quote?.under, kind)
    }
  }
  const split = (a: number, b: number) => 1 / (1 / a + 1 / b)
  const [oh, od, oa] = best?.h2h ?? [0, 0, 0]

  // The three results, and the pairs of them.
  const results: [string, MatchEvent][] = [[`${home} win`, (h, a) => h > a], ['Draw', (h, a) => h === a], [`${away} win`, (h, a) => h < a]]
  const pairs: [string, MatchEvent][] = [[`${home} or draw`, (h, a) => h >= a], [`${away} or draw`, (h, a) => h <= a], [`${home} or ${away}`, (h, a) => h !== a]]
  results.forEach(([label, e], i) => add('result', label, label, e, best?.h2h[i]))
  // Double chance is priced by splitting the stake across its two results.
  pairs.forEach(([label, e], i) => add('result', label, label, e, best ? [split(oh, od), split(oa, od), split(oh, oa)][i] : null))
  for (const l of legs) if (l.odds && pairs.some(([label]) => l.id === `result:${label}`)) l.derived = true
  add('dnb', 'home', `${home} (draw no bet)`, (h, a) => h > a, null, 'score', (h, a) => h === a)
  add('dnb', 'away', `${away} (draw no bet)`, (h, a) => h < a, null, 'score', (h, a) => h === a)
  for (const [name, lead] of [[home, (h: number, a: number) => h - a], [away, (h: number, a: number) => a - h]] as const)
    for (const line of [-2.5, -1.5, 1.5, 2.5]) add('handicap', `${name}${line}`, `${name} ${line > 0 ? `+${line}` : `−${-line}`} handicap`, (h, a) => lead(h, a) + line > 0)
  for (let h = 0; h <= 4; h++) for (let a = 0; a <= 4; a++) add('correct', `${h}:${a}`, `Correct score ${h}:${a}`, (x, y) => x === h && y === a)

  for (const [name, lead] of [[home, (h: number, a: number) => h - a], [away, (h: number, a: number) => a - h]] as const) {
    for (const n of [1, 2]) add('margin', `${name}${n}`, `${name} win by exactly ${n}`, (h, a) => lead(h, a) === n)
    add('margin', `${name}3`, `${name} win by 3 or more`, (h, a) => lead(h, a) >= 3)
  }
  const flag = (group: LegGroup, id: string, label: string, bit: number, also: MatchEvent = () => true) => add(group, id, label, (...s) => (s[4] & bit) > 0 && also(...s), null, 'score', undefined, true)
  flag('firstGoal', 'home', `${home} score first`, RUN.homeFirst)
  flag('firstGoal', 'away', `${away} score first`, RUN.awayFirst)
  add('firstGoal', 'none', 'No goals', (h, a) => h + a === 0)
  flag('lastGoal', 'home', `${home} score last`, RUN.homeLast)
  flag('lastGoal', 'away', `${away} score last`, RUN.awayLast)
  // Any side that wins has led by a goal, so "1UP" is the same bet as leading by one at any time.
  flag('lead', 'home1', `${home} to lead (1UP)`, RUN.homeLed1)
  flag('lead', 'away1', `${away} to lead (1UP)`, RUN.awayLed1)
  add('lead', 'home2up', `${home} win or lead by 2 (2UP)`, (h, a, _h1, _a1, run) => h > a || (run & RUN.homeLed2) > 0, null, 'score', undefined, true)
  add('lead', 'away2up', `${away} win or lead by 2 (2UP)`, (h, a, _h1, _a1, run) => h < a || (run & RUN.awayLed2) > 0, null, 'score', undefined, true)
  flag('lead', 'home2', `${home} to lead by 2`, RUN.homeLed2)
  flag('lead', 'away2', `${away} to lead by 2`, RUN.awayLed2)
  flag('lead', 'any2', 'Either side to lead by 2', RUN.homeLed2 | RUN.awayLed2)

  lines('goals', '', (h, a) => h + a, [1.5, 2.5, 3.5, 4.5], best?.totals)
  for (const l of legs) if (l.group === 'goals') l.label = `Goals ${l.label}`
  for (const [lo, hi] of [[1, 2], [1, 3], [1, 4], [2, 3], [2, 4], [2, 5], [3, 4], [3, 5], [3, 6]] as const) add('range', `${lo}-${hi}`, `${lo} to ${hi} goals`, (h, a) => h + a >= lo && h + a <= hi)
  const gg: MatchEvent = (h, a) => h > 0 && a > 0
  const ng: MatchEvent = (h, a) => h === 0 || a === 0
  add('btts', 'yes', 'GG (both teams score)', gg)
  add('btts', 'no', 'NG (not both score)', ng)
  add('btts2', 'yes', 'Both teams score 2+', (h, a) => h > 1 && a > 1)
  add('btts2', 'no', 'Not both teams score 2+', (h, a) => h < 2 || a < 2)
  lines('homeGoals', `${home} goals `, (h) => h, [0.5, 1.5, 2.5], best?.homeTotals)
  lines('awayGoals', `${away} goals `, (_, a) => a, [0.5, 1.5, 2.5], best?.awayTotals)
  for (const [lo, hi] of [[1, 2], [1, 3], [2, 3]] as const) {
    add('homeRange', `${lo}-${hi}`, `${home} ${lo} to ${hi} goals`, (h) => h >= lo && h <= hi)
    add('awayRange', `${lo}-${hi}`, `${away} ${lo} to ${hi} goals`, (_, a) => a >= lo && a <= hi)
  }
  add('nil', 'homeClean', `${home} clean sheet`, (_, a) => a === 0)
  add('nil', 'awayClean', `${away} clean sheet`, (h) => h === 0)
  add('nil', 'homeNil', `${home} win to nil`, (h, a) => h > 0 && a === 0)
  add('nil', 'awayNil', `${away} win to nil`, (h, a) => a > 0 && h === 0)
  add('parity', 'odd', 'Odd number of goals', (h, a) => (h + a) % 2 === 1)
  add('parity', 'even', 'Even number of goals', (h, a) => (h + a) % 2 === 0)

  const first = (e: MatchEvent): MatchEvent => (_h, _a, h1, a1) => e(h1, a1, 0, 0, 0)
  const second = (e: MatchEvent): MatchEvent => (h, a, h1, a1) => e(h - h1, a - a1, 0, 0, 0)
  for (const [n, name, wrap] of [[1, '1st half: ', first], [2, '2nd half: ', second]] as const) {
    for (const [label, e] of [...results, ...pairs]) add(`half${n}`, label, name + label, wrap(e))
    lines(`half${n}Goals`, `${name}goals `, (h, a, h1, a1) => (n === 1 ? h1 + a1 : h + a - h1 - a1), [0.5, 1.5, 2.5])
    lines(`half${n}Team`, `${name}${home} goals `, (h, _a, h1) => (n === 1 ? h1 : h - h1), [0.5, 1.5])
    lines(`half${n}Team`, `${name}${away} goals `, (_h, a, _h1, a1) => (n === 1 ? a1 : a - a1), [0.5, 1.5])
    for (const [lo, hi] of [[1, 2], [1, 3], [2, 3]] as const) add(`half${n}Range`, `${lo}-${hi}`, `${name}${lo} to ${hi} goals`, wrap((h, a) => h + a >= lo && h + a <= hi))
    for (const [team, lead] of [[home, (h: number, a: number) => h - a], [away, (h: number, a: number) => a - h]] as const)
      for (const line of [-1.5, 1.5]) add(`half${n}Handicap`, `${team}${line}`, `${name}${team} ${line > 0 ? `+${line}` : `−${-line}`}`, wrap((h, a) => lead(h, a) + line > 0))
    if (n === 1) {
      flag('half1First', 'home', `${name}${home} score first`, RUN.homeFirst, (_h, _a, h1, a1) => h1 + a1 > 0)
      flag('half1First', 'away', `${name}${away} score first`, RUN.awayFirst, (_h, _a, h1, a1) => h1 + a1 > 0)
      for (let h = 0; h <= 2; h++) for (let a = 0; a <= 2; a++) add('half1Correct', `${h}:${a}`, `${name}score ${h}:${a}`, (_h, _a, x, y) => x === h && y === a)
    } else {
      flag('half2First', 'home', `${name}${home} score first`, RUN.homeFirst2)
      flag('half2First', 'away', `${name}${away} score first`, RUN.awayFirst2)
    }
    add(`half${n}Btts`, 'yes', `${name}GG (both score)`, wrap(gg))
    add(`half${n}Btts`, 'no', `${name}NG (not both score)`, wrap(ng))
  }
  const late = (h: number, a: number, h1: number, a1: number) => h + a - 2 * (h1 + a1)
  add('halves', '1', 'More goals in 1st half', (h, a, h1, a1) => late(h, a, h1, a1) < 0)
  add('halves', '2', 'More goals in 2nd half', (h, a, h1, a1) => late(h, a, h1, a1) > 0)
  add('halves', 'x', 'Equal goals in both halves', (h, a, h1, a1) => late(h, a, h1, a1) === 0)
  for (const [name, side, of] of [[home, 'home', (h: number, _a: number, h1: number) => h - 2 * h1], [away, 'away', (_h: number, a: number, _h1: number, a1: number) => a - 2 * a1]] as const) {
    add('teamHalves', `${side}1`, `${name} score more in 1st half`, (h, a, h1, a1) => of(h, a, h1, a1) < 0)
    add('teamHalves', `${side}2`, `${name} score more in 2nd half`, (h, a, h1, a1) => of(h, a, h1, a1) > 0)
    add('teamHalves', `${side}x`, `${name} equal in both halves`, (h, a, h1, a1) => of(h, a, h1, a1) === 0)
  }
  add('both', 'over', 'Both halves over 1.5', (h, a, h1, a1) => h1 + a1 > 1 && h + a - h1 - a1 > 1)
  add('both', 'yes', 'Goal in both halves', (h, a, h1, a1) => h1 + a1 > 0 && h + a > h1 + a1)
  add('both', 'no', 'No goal in one or both halves', (h, a, h1, a1) => h1 + a1 === 0 || h + a === h1 + a1)
  add('both', 'under', 'Both halves under 1.5', (h, a, h1, a1) => h1 + a1 < 2 && h + a - h1 - a1 < 2)
  add('both', 'home', `${home} score in both halves`, (h, _, h1) => h1 > 0 && h > h1)
  add('both', 'away', `${away} score in both halves`, (_h, a, _h1, a1) => a1 > 0 && a > a1)
  add('either', 'home', `${home} win either half`, (h, a, h1, a1) => h1 > a1 || h - h1 > a - a1)
  add('either', 'away', `${away} win either half`, (h, a, h1, a1) => h1 < a1 || h - h1 < a - a1)
  add('either', 'homeBoth', `${home} win both halves`, (h, a, h1, a1) => h1 > a1 && h - h1 > a - a1)
  add('either', 'awayBoth', `${away} win both halves`, (h, a, h1, a1) => h1 < a1 && h - h1 < a - a1)
  const names = [home, 'Draw', away]
  results.forEach(([, ht], i) => results.forEach(([, ft], j) => add('htft', `${i}${j}`, `HT/FT ${names[i]}/${names[j]}`, (h, a, h1, a1) => ht(h1, a1, 0, 0, 0) && ft(h, a, 0, 0, 0))))

  const over = (line: number): MatchEvent => (h, a) => h + a > line
  const under = (line: number): MatchEvent => (h, a) => h + a < line
  const and = (x: MatchEvent, y: MatchEvent): MatchEvent => (...s) => x(...s) && y(...s)
  const or = (x: MatchEvent, y: MatchEvent): MatchEvent => (...s) => x(...s) || y(...s)
  for (const [set, goals, btts, totals] of [[results, 'resultGoals', 'resultBtts', [1.5, 2.5, 3.5]], [pairs, 'dcGoals', 'dcBtts', [1.5, 2.5, 3.5, 4.5]]] as const)
    for (const [label, e] of set) {
      for (const line of totals) {
        add(goals, `${label}o${line}`, `${label} & over ${line} goals`, and(e, over(line)))
        add(goals, `${label}u${line}`, `${label} & under ${line} goals`, and(e, under(line)))
      }
      add(btts, `${label}gg`, `${label} & GG`, and(e, gg))
      add(btts, `${label}ng`, `${label} & NG`, and(e, ng))
    }
  for (const [n, e] of [['over', over(2.5)], ['under', under(2.5)]] as const) {
    add('goalsBtts', `${n}gg`, `Goals ${n} 2.5 & GG`, and(e, gg))
    add('goalsBtts', `${n}ng`, `Goals ${n} 2.5 & NG`, and(e, ng))
  }
  for (const [label, e] of results) {
    const name = label.replace(/ win$/, '')
    add('mix', `${name}gg`, `${name} or GG`, or(e, gg))
    add('mix', `${name}o`, `${name} or over 2.5 goals`, or(e, over(2.5)))
    add('mix', `${name}u`, `${name} or under 2.5 goals`, or(e, under(2.5)))
    add('mix', `${name}cs`, `${name} or any clean sheet`, or(e, ng))
  }
  add('mix', 'ggo', 'GG or over 2.5 goals', or(gg, over(2.5)))

  lines('corners', 'Corners ', (h, a) => h + a, [7.5, 8.5, 9.5, 10.5, 11.5], best?.corners, 'corners')
  lines('homeCorners', `${home} corners `, (h) => h, [3.5, 4.5, 5.5, 6.5], best?.homeCorners, 'corners')
  lines('awayCorners', `${away} corners `, (_, a) => a, [2.5, 3.5, 4.5, 5.5], best?.awayCorners, 'corners')
  const most = (group: LegGroup, kind: StatKey, what: string) => {
    add(group, 'home', `${home} most ${what}`, (h, a) => h > a, null, kind)
    add(group, 'away', `${away} most ${what}`, (h, a) => h < a, null, kind)
  }
  most('cornerResult', 'corners', 'corners')
  for (const [name, lead] of [[home, (h: number, a: number) => h - a], [away, (h: number, a: number) => a - h]] as const)
    for (const line of [-2.5, -1.5, 1.5, 2.5]) add('cornerHandicap', `${name}${line}`, `${name} ${line > 0 ? `+${line}` : `−${-line}`} corners`, (h, a) => lead(h, a) + line > 0, null, 'corners')
  add('cornerRange', '0-8', '0 to 8 corners', (h, a) => h + a <= 8, null, 'corners')
  add('cornerRange', '9-11', '9 to 11 corners', (h, a) => h + a >= 9 && h + a <= 11, null, 'corners')
  add('cornerRange', '12', '12 or more corners', (h, a) => h + a >= 12, null, 'corners')
  for (const [kind, name, total] of [['shots', 'shots', [21.5, 23.5, 25.5, 27.5]], ['shotsOnTarget', 'shots on target', [6.5, 7.5, 8.5, 9.5]], ['offsides', 'offsides', [2.5, 3.5, 4.5]], ['saves', 'saves', [4.5, 5.5, 6.5]]] as const) {
    const near = (side: 'home' | 'away') => {
      const middle = counts[kind]?.grid.reduce((a, row, h) => a + row.reduce((b, p, i) => b + p * (side === 'home' ? h : i), 0), 0) ?? 5
      return [Math.floor(middle) - 1.5, Math.floor(middle) + 0.5].filter((x) => x > 0)
    }
    const upper = name[0]!.toUpperCase() + name.slice(1)
    lines(kind, `${upper} `, (h, a) => h + a, [...total], [], kind)
    lines(kind, `${home} ${name} `, (h) => h, near('home'), [], kind)
    lines(kind, `${away} ${name} `, (_, a) => a, near('away'), [], kind)
    if (kind !== 'saves') most(kind, kind, name)
  }
  lines('cards', 'Bookings ', (h, a) => h + a, [2.5, 3.5, 4.5, 5.5], [], 'cards')
  lines('homeCards', `${home} bookings `, (h) => h, [0.5, 1.5, 2.5, 3.5], [], 'cards')
  lines('awayCards', `${away} bookings `, (_, a) => a, [0.5, 1.5, 2.5, 3.5], [], 'cards')
  most('cardResult', 'cards', 'bookings')
  // 10 for a yellow and 25 for a red. Passing 35.5 takes four bookings, a red counting as two, unless there are two reds and no yellow.
  for (const n of [2, 3, 4, 5, 6]) {
    const line = n * 10 + 5.5
    add('points', `o${line}`, `Booking points over ${line}`, (h, a) => h + a > n, null, 'cards')
    add('points', `u${line}`, `Booking points under ${line}`, (h, a) => h + a <= n, null, 'cards')
    for (const [leg, over] of [[legs.at(-2), true], [legs.at(-1), false]] as const) if (leg?.group === 'points') leg.onPoints = (h, a) => h + a > line === over
  }
  add('reds', 'yes', 'A player is sent off', (h, a) => h + a > 0, null, 'reds')
  add('reds', 'no', 'Nobody is sent off', (h, a) => h + a === 0, null, 'reds')
  most('fouls', 'fouls', 'fouls')
  lines('fouls', 'Fouls ', (h, a) => h + a, [19.5, 21.5, 23.5, 25.5], [], 'fouls')
  return legs
}

export const themeOf = (group: LegGroup): string => GROUPS[group][2]

const logit = (p: number) => Math.log(p / (1 - p))

/** Correlation between two events in the same match, from -1 (never together) to 1 (always together). Different counts are treated as unrelated. */
export function overlap(x: Leg, y: Leg, states: States, counts: Counts = {}): number {
  if (x.kind !== y.kind || x.kind === 'player') return 0
  const [px, py] = [x.model, y.model]
  if (x.kind !== 'score') {
    const both = counts[x.kind] && probability(counts[x.kind]!.grid, (h, a) => x.event(h, a, 0, 0, 0) && y.event(h, a, 0, 0, 0))
    return both === undefined ? 0 : (both - px * py) / Math.sqrt(px * (1 - px) * py * (1 - py))
  }
  return (chance(states, (...s) => x.event(...s) && y.event(...s), Boolean(x.order || y.order)) - px * py) / Math.sqrt(px * (1 - px) * py * (1 - py))
}

/** Picks shown on a card are likelier than not, but not so certain that they say nothing. */
const CARD_RANGE = [0.55, 0.88] as const
/** Something that happens this often in any match is not worth a place, however likely it is. */
const COMMONPLACE = 0.8

/** How much a pick says about this match: how unusual it is, then how likely. */
export const standout = (p: number, usual: number) => logit(p) - logit(usual) + 1.5 * (p - 0.55)
export const worthACard = (p: number, usual: number) => p >= CARD_RANGE[0] && p <= CARD_RANGE[1] && usual <= COMMONPLACE

/** A side to win when it is likelier than not, otherwise the better side or a draw. */
function resultPick(legs: readonly Leg[]): Leg {
  const results = legs.filter((l) => l.group === 'result')
  const favourite = results[0]!.model >= results[2]!.model ? 0 : 2
  return results[favourite]!.model >= 0.5 ? results[favourite]! : results[favourite === 0 ? 3 : 4]!
}

/**
 * What most people look for first: the result, total goals, goals by the side with the clearer pick, and corners.
 * Where only one side's corners are offered, as in Scotland, those stand in. Without any corner figures, goals by the other side take the last place.
 */
export function leadPicks(legs: readonly Leg[], states: States): Leg[] {
  const lead = [resultPick(legs)]
  const best = (group: LegGroup): Leg | undefined =>
    legs
      .filter((l) => l.group === group && worthACard(l.model, l.usual) && !lead.some((x) => overlap(x, l, states) < -0.35))
      .sort((a, b) => standout(b.model, b.usual) - standout(a.model, a.usual))[0]
  const add = (l: Leg | undefined) => { if (l) lead.push(l) }
  add(best('goals'))
  const either = (...groups: LegGroup[]) => groups.flatMap((g) => best(g) ?? []).sort((a, b) => standout(b.model, b.usual) - standout(a.model, a.usual))
  const teams = either('homeGoals', 'awayGoals')
  add(teams[0])
  add(best('corners') ?? either('homeCorners', 'awayCorners')[0] ?? teams[1])
  return lead
}

/**
 * SportyBet's 1UP and 2UP for the side likelier to lead. The user asked for both, so they get places of their own, though 2UP lands nearly as often as the win itself.
 * On 969 matches from 2026-27, 1UP picks this likely were expected to land 67% of the time and did 66%, and 2UP picks 67% and 69%.
 */
export function upPicks(legs: readonly Leg[]): Leg[] {
  const [one, other] = ['home', 'away'].map((side) => [`lead:${side}1`, `lead:${side}2up`].flatMap((id) => legs.find((l) => l.id === id) ?? [])) as [Leg[], Leg[]]
  return ((one[0]?.model ?? 0) >= (other[0]?.model ?? 0) ? one : other).filter((l) => worthACard(l.model, l.usual))
}

/**
 * Starts from `start`, which is the result unless given, and adds the picks where this match differs most from an ordinary one.
 * Picks that repeat or contradict an earlier one are skipped. `again` allows a second line of a market already chosen, such as over 1.5 beside over 0.5, when nothing else is left.
 */
export function pickForCard(legs: readonly Leg[], states: States, count: number, start: readonly Leg[] = [resultPick(legs)], again = true): Leg[] {
  const chosen = [...start]
  const score = (l: Leg) => standout(l.model, l.usual)
  const pool = legs
    .filter((l) => l.kind !== 'player' && !l.refund && GROUPS[l.group][2] !== 'none' && worthACard(l.model, l.usual))
    .sort((a, b) => score(b) - score(a))
  for (const [perTheme, limit, repeat] of [[1, 0.6, false], [2, 0.75, false], [9, 0.95, false], ...(again ? [[9, 0.95, true] as const, [9, 0.99, true] as const] : [])] as const)
    for (const leg of pool) {
      if (chosen.length >= count) return chosen
      const theme = GROUPS[leg.group][2]
      // Shots, shots on target and saves rise and fall together, and so do the kinds of booking. The totals treat different counts as unrelated.
      if (leg.kind !== 'score' && chosen.some((x) => x.kind !== leg.kind && GROUPS[x.group][2] === theme)) continue
      if (!repeat && leg.kind === 'score' && chosen.some((x) => x.group === leg.group)) continue
      if (chosen.includes(leg) || (leg.group === 'result' && chosen.some((x) => x.group === 'result')) || chosen.filter((x) => GROUPS[x.group][2] === theme).length >= perTheme) continue
      if (chosen.some((x) => { const r = overlap(x, leg, states); return r > limit || r < -0.35 })) continue
      chosen.push(leg)
    }
  return chosen
}
