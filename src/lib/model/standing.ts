/** Where a pick stands while its match is on. This is only shown: the history marks picks from the final figures. */
import { PLAYER_LINES } from '../data/public/players'
import { findPlayer } from '../data/names'
import type { LiveScore, Match } from '../data/types'
import { countModel, buildLegs, runsOf, type Leg } from './markets'
import { STATS, type StatKey } from '../data/public/team-stats'

type Pair = readonly [number, number]
export interface Standing {
  /** `in` and `out` cannot change any more, unless the source corrects a figure. The others say how it would end right now. */
  state: 'in' | 'out' | 'ahead' | 'behind' | 'waiting' | 'unknown'
  text: string
}

const ORDINARY = { home: 5, away: 5, spread: 1.5, average: { home: 5, away: 5 } }
/** Every pick there is for two teams, to look up what decides one. */
export function allLegs(home: string, away: string, stats: Match['stats'] = {}): Leg[] {
  const counts = Object.fromEntries(STATS.map((k) => [k, countModel(stats[k] ?? ORDINARY)]))
  return buildLegs({ home, away, states: [[0, 0, 0, 0, 1]], market: null, counts, marketCorners: null, odds: null })
}
const known = new WeakMap<Match['home'], Map<string, Leg>>()
function legOf({ home, away, stats }: Match, id: string) {
  const legs = known.get(home) ?? new Map(allLegs(home.short, away.short, stats).map((l) => [l.id, l]))
  known.set(home, legs)
  return legs.get(id)
}

/** Far more than any side adds in a match, so that every line still in reach is tried. */
const MORE_GOALS = 7
const MORE_COUNTS = 45
const MORE_CARDS = [9, 3] as const
const upTo = (from: number, more: number) => Array.from({ length: more + 1 }, (_, i) => from + i)
const pairs = ([h, a]: Pair, more: number): Pair[] => upTo(h, more).flatMap((x) => upTo(a, more).map((y) => [x, y] as const))

/** Whether the pick holds as things are, and whether it does in every way or no way the match can still go. */
function judge(now: boolean, ways: Iterable<boolean>): Standing['state'] {
  let [yes, no] = [false, false]
  for (const w of ways) {
    if (w) yes = true
    else no = true
    if (yes && no) return now ? 'ahead' : 'behind'
  }
  return yes ? 'in' : 'out'
}

const UNITS: Partial<Record<StatKey, [one: string, many: string]>> = { corners: ['corner', 'corners'], shots: ['shot', 'shots'], shotsOnTarget: ['on target', 'on target'], offsides: ['offside', 'offsides'], fouls: ['foul', 'fouls'] }
const say = (n: number, [one, many]: readonly [string, string]) => `${n} ${n === 1 ? one : many}`

/** The figure a pick is about: one side's, both sides added up, or the two next to each other. */
function figure({ id }: Leg, match: Match, n: Pair, unit: readonly [string, string]): string {
  const what = id.slice(id.indexOf(':') + 1)
  const side = [match.home.short, match.away.short].findIndex((t) => what.includes(`${t} `) && !what.includes(' or '))
  if (side >= 0) return say(n[side]!, unit)
  return /(^|[a-z] )[ou]\d/.test(what) || /^\d+[-+]/.test(what) ? say(n[0] + n[1], unit) : `${n.join(':')} ${unit[1]}`
}

function* scoreWays(leg: Leg, live: LiveScore, score: Pair): Iterable<boolean> {
  const seen = [...(live.detail?.run ?? []), ...(score[0] + score[1] ? [score] : [])]
  const over = live.state === 'finished'
  for (const [h, a] of pairs(score, over ? 0 : MORE_GOALS)) {
    // Without a known half-time score, every one that fits is tried.
    const halves = live.ht ? [live.ht] : live.firstHalf ? pairs(score, MORE_GOALS).filter(([x, y]) => x <= h && y <= a) : pairs([0, 0], Math.max(...score)).filter(([x, y]) => x <= score[0] && y <= score[1])
    for (const [h1, a1] of halves) for (const run of leg.order ? runsOf(h, a, h1, a1, seen).keys() : [0]) yield leg.event(h, a, h1, a1, run)
  }
}

function scoreStanding(leg: Leg, match: Match, live: LiveScore, score: Pair): Standing {
  const { group } = leg
  if (group.startsWith('half2') && live.firstHalf) return { state: 'waiting', text: 'Starts after half-time' }
  const half = live.ht ?? (live.firstHalf ? score : null)
  const run = leg.order ? [...runsOf(...score, ...(half ?? score), live.detail?.run ?? []).keys()] : [0]
  const now = half !== null && run.every((r) => leg.event(...score, ...half, r))
  const state = judge(now, scoreWays(leg, live, score))
  const goals = ['goal', 'goals'] as const
  if (group.startsWith('half1') && half) return { state, text: `${half.join(':')} in the 1st half` }
  if (group.startsWith('half2') && half) return { state, text: `${score[0] - half[0]}:${score[1] - half[1]} in the 2nd half` }
  if (group === 'homeGoals' || group === 'homeRange') return { state, text: say(score[0], goals) }
  if (group === 'awayGoals' || group === 'awayRange') return { state, text: say(score[1], goals) }
  if (group === 'goals' || group === 'range') return { state, text: say(score[0] + score[1], goals) }
  return { state, text: score.join(':') }
}

function cardStanding(leg: Leg, match: Match, live: LiveScore): Standing | null {
  const { yellows, reds } = live.detail ?? {}
  if (!yellows || !reds) return null
  const count = (y: Pair, r: Pair, yellow: number, red: number) => [y[0] * yellow + r[0] * red, y[1] * yellow + r[1] * red] as const
  const holds = (y: Pair, r: Pair) => (leg.onPoints ? leg.onPoints(...count(y, r, 10, 25)) : leg.event(...count(y, r, 1, 2), 0, 0, 0))
  const over = live.state === 'finished'
  const later = pairs(reds, over ? 0 : MORE_CARDS[1])
  const ways = pairs(yellows, over ? 0 : MORE_CARDS[0]).flatMap((y) => later.map((r) => holds(y, r)))
  const text = leg.onPoints ? figure(leg, match, count(yellows, reds, 10, 25), ['point', 'points']) : figure(leg, match, count(yellows, reds, 1, 2), ['booking', 'bookings'])
  return { state: judge(holds(yellows, reds), ways), text }
}

/** Goals, assists and cards are reported as they happen. Shots and fouls of one player are not, but a goal is also a shot on target. */
function playerStanding(id: string, match: Match, live: LiveScore): Standing | null {
  const [, team, name, lineId = 'goals1'] = id.split(':')
  const side = team === match.home.short ? 'home' : 'away'
  const line = PLAYER_LINES.find((l) => l.id === lineId)
  const { detail } = live
  const lineup = match.lineups?.[side]
  if (!line || !detail || !lineup) return null
  const squad = [...lineup.starters, ...lineup.substitutes]
  const own = findPlayer(name!, squad, (p) => [p.name, p.short])
  // Reports use the short name, so it has to belong to one player only.
  if (!own || squad.filter((p) => p.short === own.short).length > 1) return null
  const times = (list: Record<'home' | 'away', string[]>) => list[side].filter((n) => n === own.short || n === own.name).length
  const [goals, assists, cards] = [times(detail.scorers), times(detail.assists), times(detail.booked)]
  const { key, from } = line
  const n = key === 'involved' ? goals + assists : key === 'assists' ? assists : key === 'cards' ? cards : key === 'fouls' ? 0 : goals
  const exact = key !== 'shots' && key !== 'onTarget' && key !== 'fouls'
  if (n >= from) return { state: 'in', text: key === 'assists' ? say(assists, ['assist', 'assists']) : key === 'cards' ? 'booked' : goals ? say(goals, ['goal', 'goals']) : say(assists, ['assist', 'assists']) }
  if (!exact) return null
  // Without a match report, nobody can tell a player who missed out from one who never played.
  if (live.state === 'finished') return lineup.starters.includes(own) ? { state: 'out', text: '' } : null
  return { state: 'behind', text: '' }
}

/** Null before kickoff, or when the match was called off. */
export function standing(match: Match, id: string): Standing | null {
  const { live } = match
  if (!live?.score || (live.state !== 'live' && live.state !== 'finished')) return null
  const none: Standing = { state: 'unknown', text: 'No live count' }
  if (id.startsWith('player:')) return playerStanding(id, match, live) ?? none
  const leg = legOf(match, id)
  if (!leg) return none
  if (leg.kind === 'score') return scoreStanding(leg, match, live, live.score)
  if (leg.kind === 'cards') return cardStanding(leg, match, live) ?? none
  const n = leg.kind === 'player' ? undefined : live.detail?.stats[leg.kind]
  if (!n) return none
  const holds = ([h, a]: Pair) => leg.event(h, a, 0, 0, 0)
  return { state: judge(holds(n), pairs(n, live.state === 'finished' ? 0 : MORE_COUNTS).values().map(holds)), text: figure(leg, match, n, UNITS[leg.kind as StatKey] ?? ['', '']) }
}
