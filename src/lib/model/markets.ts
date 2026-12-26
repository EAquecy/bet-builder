/** Every market the app can price, and the eight that say most about a match. Names follow SportyBet's. */
import { countGrid, probability, scoreGrid, type Grid } from './distributions'
import type { Match, OverUnder } from '@/lib/data/types'
import type { StatKey } from '@/lib/data/public/team-stats'

/** Goals at full time, then goals at half-time. Count markets use only the first two numbers. */
export type MatchEvent = (home: number, away: number, home1: number, away1: number) => boolean
export type LegKind = 'score' | StatKey | 'player'

export const SECTIONS = ['Main', 'Goals', 'Halves', 'Combos', 'Team stats'] as const

/** `theme` keeps the card varied: at most one pick from each. */
const GROUPS = {
  result: ['1X2 and Double Chance', 'Main', 'result'],
  dnb: ['Draw No Bet', 'Main', 'result'],
  handicap: ['Asian Handicap', 'Main', 'margin'],
  correct: ['Correct Score', 'Main', 'score'],
  goals: ['Over/Under', 'Goals', 'goals'],
  range: ['Multigoals', 'Goals', 'goals'],
  btts: ['GG/NG', 'Goals', 'btts'],
  btts2: ['GG/NG 2+', 'Goals', 'btts'],
  homeGoals: ['Home Over/Under', 'Goals', 'homeTeam'],
  awayGoals: ['Away Over/Under', 'Goals', 'awayTeam'],
  nil: ['Clean Sheet and Win to Nil', 'Goals', 'nil'],
  parity: ['Odd/Even', 'Goals', 'none'],
  half1: ['1st Half 1X2 and Double Chance', 'Halves', 'halfResult'],
  half1Goals: ['1st Half Over/Under', 'Halves', 'firstHalf'],
  half1Btts: ['1st Half GG/NG', 'Halves', 'firstHalf'],
  half2: ['2nd Half 1X2 and Double Chance', 'Halves', 'halfResult'],
  half2Goals: ['2nd Half Over/Under', 'Halves', 'secondHalf'],
  half2Btts: ['2nd Half GG/NG', 'Halves', 'secondHalf'],
  halves: ['Highest Scoring Half', 'Halves', 'halves'],
  both: ['Goals in Both Halves', 'Halves', 'halves'],
  either: ['Win Either Half or Both', 'Halves', 'either'],
  htft: ['Half Time/Full Time', 'Halves', 'htft'],
  resultGoals: ['1X2 & Over/Under', 'Combos', 'combo'],
  resultBtts: ['1X2 & GG/NG', 'Combos', 'combo'],
  dcGoals: ['Double Chance & Over/Under', 'Combos', 'combo'],
  dcBtts: ['Double Chance & GG/NG', 'Combos', 'combo'],
  goalsBtts: ['Over/Under & GG/NG', 'Combos', 'combo'],
  mix: ['Chance Mix (either one wins)', 'Combos', 'mix'],
  corners: ['Corners Over/Under', 'Team stats', 'corners'],
  homeCorners: ['Home Total Corners', 'Team stats', 'corners'],
  awayCorners: ['Away Total Corners', 'Team stats', 'corners'],
  cornerResult: ['Corners 1X2', 'Team stats', 'corners'],
  shots: ['Shots', 'Team stats', 'shots'],
  shotsOnTarget: ['Shots on Target', 'Team stats', 'shots'],
  cards: ['Bookings Over/Under', 'Team stats', 'cards'],
  fouls: ['Fouls', 'Team stats', 'cards'],
  player: ['Players', 'Team stats', 'player'],
} as const satisfies Record<string, readonly [title: string, section: (typeof SECTIONS)[number], theme: string]>

export type LegGroup = keyof typeof GROUPS
export const isGroup = (x: string): x is LegGroup => x in GROUPS
export const sectionOf = (group: LegGroup) => GROUPS[group][1]
export const MARKET_GROUPS = (Object.keys(GROUPS) as LegGroup[]).map((key) => ({ key, title: GROUPS[key][0], section: GROUPS[key][1] }))

export interface Leg {
  id: string
  group: LegGroup
  label: string
  kind: LegKind
  event: MatchEvent
  model: number
  /** Chance of the same event in an ordinary match, which shows what is unusual here. */
  usual: number
  /** Market's fair view of the same leg, when it has a price. */
  market: number | null
  odds: number | null
  /** Set when `odds` is worked out from other prices, not quoted for this pick. */
  derived?: true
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

export function chance(states: States, event: MatchEvent): number {
  let total = 0
  for (const [h, a, h1, a1, p] of states) if (event(h, a, h1, a1)) total += p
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
  const add = (group: LegGroup, id: string, label: string, event: MatchEvent, price: number | null = null, kind: Exclude<LegKind, 'player'> = 'score', refund?: MatchEvent) => {
    const of = (s: States) => (refund ? chance(s, event) / (1 - chance(s, refund)) : chance(s, event))
    const count = kind === 'score' ? null : counts[kind]
    if (kind !== 'score' && !count) return
    const fair = kind === 'score' ? market && of(market) : kind === 'corners' && marketCorners ? probability(marketCorners, event as (h: number, a: number) => boolean) : null
    const plain = event as (h: number, a: number) => boolean
    legs.push({
      id: `${group}:${id}`, group, label, kind, event, odds: price, market: price ? fair : null,
      model: count ? probability(count.grid, plain) : of(states), usual: count ? probability(count.usual, plain) : of(ORDINARY), ...(refund ? { refund } : {}),
    })
  }
  const lines = (group: LegGroup, name: string, value: (h: number, a: number, h1: number, a1: number) => number, wanted: number[], quotes: OverUnder[] = [], kind: Exclude<LegKind, 'player'> = 'score') => {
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
  add('nil', 'homeClean', `${home} clean sheet`, (_, a) => a === 0)
  add('nil', 'awayClean', `${away} clean sheet`, (h) => h === 0)
  add('nil', 'homeNil', `${home} win to nil`, (h, a) => h > 0 && a === 0)
  add('nil', 'awayNil', `${away} win to nil`, (h, a) => a > 0 && h === 0)
  add('parity', 'odd', 'Odd number of goals', (h, a) => (h + a) % 2 === 1)
  add('parity', 'even', 'Even number of goals', (h, a) => (h + a) % 2 === 0)

  const first = (e: MatchEvent): MatchEvent => (_h, _a, h1, a1) => e(h1, a1, 0, 0)
  const second = (e: MatchEvent): MatchEvent => (h, a, h1, a1) => e(h - h1, a - a1, 0, 0)
  for (const [n, name, wrap] of [[1, '1st half: ', first], [2, '2nd half: ', second]] as const) {
    for (const [label, e] of [...results, ...pairs]) add(`half${n}`, label, name + label, wrap(e))
    lines(`half${n}Goals`, `${name}goals `, (h, a, h1, a1) => (n === 1 ? h1 + a1 : h + a - h1 - a1), [0.5, 1.5, 2.5])
    add(`half${n}Btts`, 'yes', `${name}GG (both score)`, wrap(gg))
    add(`half${n}Btts`, 'no', `${name}NG (not both score)`, wrap(ng))
  }
  const late = (h: number, a: number, h1: number, a1: number) => h + a - 2 * (h1 + a1)
  add('halves', '1', 'More goals in 1st half', (...s) => late(...s) < 0)
  add('halves', '2', 'More goals in 2nd half', (...s) => late(...s) > 0)
  add('halves', 'x', 'Equal goals in both halves', (...s) => late(...s) === 0)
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
  results.forEach(([, ht], i) => results.forEach(([, ft], j) => add('htft', `${i}${j}`, `HT/FT ${names[i]}/${names[j]}`, (h, a, h1, a1) => ht(h1, a1, 0, 0) && ft(h, a, 0, 0))))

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
  add('cornerResult', 'home', `${home} most corners`, (h, a) => h > a, null, 'corners')
  add('cornerResult', 'away', `${away} most corners`, (h, a) => h < a, null, 'corners')
  for (const [kind, name, total] of [['shots', 'shots', [21.5, 23.5, 25.5, 27.5]], ['shotsOnTarget', 'shots on target', [6.5, 7.5, 8.5, 9.5]]] as const) {
    const near = (side: 'home' | 'away') => {
      const middle = counts[kind]?.grid.reduce((a, row, h) => a + row.reduce((b, p, i) => b + p * (side === 'home' ? h : i), 0), 0) ?? 5
      return [Math.floor(middle) - 1.5, Math.floor(middle) + 0.5].filter((x) => x > 0)
    }
    const upper = name[0]!.toUpperCase() + name.slice(1)
    lines(kind, `${upper} `, (h, a) => h + a, [...total], [], kind)
    lines(kind, `${home} ${name} `, (h) => h, near('home'), [], kind)
    lines(kind, `${away} ${name} `, (_, a) => a, near('away'), [], kind)
  }
  lines('cards', 'Bookings ', (h, a) => h + a, [2.5, 3.5, 4.5, 5.5], [], 'cards')
  lines('fouls', 'Fouls ', (h, a) => h + a, [19.5, 21.5, 23.5, 25.5], [], 'fouls')
  return legs
}

const logit = (p: number) => Math.log(p / (1 - p))

/** Correlation between two events in the same match, from -1 (never together) to 1 (always together). */
function overlap(x: Leg, y: Leg, states: States): number {
  if (x.kind !== 'score' || y.kind !== 'score') return 0
  const [px, py] = [x.model, y.model]
  return (chance(states, (...s) => x.event(...s) && y.event(...s)) - px * py) / Math.sqrt(px * (1 - px) * py * (1 - py))
}

/** Picks shown on a card are likelier than not, but not so certain that they say nothing. */
const CARD_RANGE = [0.55, 0.88] as const
/** Something that happens this often in any match is not worth a place, however likely it is. */
const COMMONPLACE = 0.8

/**
 * The result pick, then the picks where this match differs most from an ordinary one.
 * Picks that repeat or contradict an earlier one are skipped.
 */
export function pickForCard(legs: readonly Leg[], states: States, count: number): Leg[] {
  const results = legs.filter((l) => l.group === 'result')
  const favourite = results[0]!.model >= results[2]!.model ? 0 : 2
  const chosen = [results[favourite]!.model >= 0.5 ? results[favourite]! : results[favourite === 0 ? 3 : 4]!]
  const score = (l: Leg) => logit(l.model) - logit(l.usual) + 1.5 * (l.model - 0.55)
  const pool = legs
    .filter((l) => l.kind !== 'player' && !l.refund && GROUPS[l.group][2] !== 'none' && l.model >= CARD_RANGE[0] && l.model <= CARD_RANGE[1] && l.usual <= COMMONPLACE)
    .sort((a, b) => score(b) - score(a))
  for (const [perTheme, limit] of [[1, 0.6], [2, 0.75], [9, 0.95]] as const)
    for (const leg of pool) {
      if (chosen.length >= count) return chosen
      const theme = GROUPS[leg.group][2]
      if (chosen.includes(leg) || chosen.filter((x) => GROUPS[x.group][2] === theme).length >= perTheme) continue
      if (chosen.some((x) => { const r = overlap(x, leg, states); return r > limit || r < -0.35 })) continue
      chosen.push(leg)
    }
  return chosen
}
