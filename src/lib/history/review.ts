/** Explains marked predictions: what happened, what went wrong in each match, and which kinds of pick are off overall. */
import { PLAYER_LINES } from '../data/public/players'
import type { StatKey } from '../data/public/team-stats'
import { isGroup, sectionOf } from '../model/markets'
import type { Mark, MatchResult, SavedDay, SavedMatch, ResultsDay } from './types'

export interface ReviewedPick {
  id: string
  label: string
  p: number
  mark: Mark
  /** What happened, in a few words. */
  actual: string | null
}

export interface ReviewedMatch {
  saved: SavedMatch
  result: MatchResult | null
  postponed: boolean
  picks: ReviewedPick[]
  lessons: string[]
}

export interface ReviewedDay {
  date: string
  matches: ReviewedMatch[]
}

const STAT_NAMES: Record<StatKey, [one: string, many: string]> = {
  corners: ['corner', 'corners'], shots: ['shot', 'shots'], shotsOnTarget: ['shot on target', 'shots on target'], cards: ['booking', 'bookings'], fouls: ['foul', 'fouls'],
  offsides: ['offside', 'offsides'], saves: ['save', 'saves'], reds: ['red card', 'red cards'],
}
const countOf = (n: number, key: StatKey) => `${n} ${STAT_NAMES[key][n === 1 ? 0 : 1]}`
const score = ([h, a]: readonly [number, number]) => `${h}:${a}`
const pct = (p: number) => `${Math.round(p * 100)}%`

type Topic = 'result' | 'goals' | 'halves' | 'player' | StatKey

function topicOf(id: string): Topic {
  const group = id.split(':')[0]!
  if (group === 'player') return 'player'
  if (!isGroup(group)) return 'goals'
  if (sectionOf(group) === 'Corners') return 'corners'
  if (group === 'cardResult' || group === 'points') return 'cards'
  if (group === 'shots' || group === 'shotsOnTarget' || group === 'cards' || group === 'fouls' || group === 'offsides' || group === 'saves' || group === 'reds') return group
  if (sectionOf(group) === 'Halves') return 'halves'
  return sectionOf(group) === 'Main' || group === 'lead' ? 'result' : 'goals'
}

function actual(id: string, saved: SavedMatch, r: MatchResult): string | null {
  const topic = topicOf(id)
  if (topic === 'player') {
    const [, , name = '', line = 'goals1'] = id.split(':')
    const did = r.players[name]
    if (!did) return null
    if (did.minutes === 0) return 'did not play'
    if (line.startsWith('goals')) return did.goals ? `scored ${did.goals}` : `no goal in ${did.minutes} min`
    const { key } = PLAYER_LINES.find((l) => l.id === line)!
    if (key === 'involved') return `${did.goals} goals, ${did.assists} assists`
    const names = { goals: ['goal', 'goals'], assists: ['assist', 'assists'], shots: STAT_NAMES.shots, onTarget: STAT_NAMES.shotsOnTarget, fouls: STAT_NAMES.fouls, cards: ['card', 'cards'] }[key]
    return `${did[key]} ${names[did[key] === 1 ? 0 : 1]} in ${did.minutes} min`
  }
  if (topic === 'halves') return r.ht ? `half-time ${score(r.ht)}, final ${score(r.ft)}` : `final ${score(r.ft)}`
  if (topic === 'result' || topic === 'goals') return `final ${score(r.ft)}`
  if (id.startsWith('points:') && r.yellows && r.reds) {
    const [y, reds] = [r.yellows[0]!, r.reds]
    return `${(y[0] + y[1]) * 10 + (reds[0] + reds[1]) * 25} booking points`
  }
  const n = r.stats[topic]
  if (!n) return null
  // Team lines start with the club's name.
  const line = id.slice(id.indexOf(':') + 1)
  if (/^(home|away)$/.test(line) || line.startsWith(`${saved.home}-`) || line.startsWith(`${saved.home}1.`) || line.startsWith(`${saved.away}-`) || line.startsWith(`${saved.away}1.`)) return `${n[0]} and ${countOf(n[1], topic)}`
  const side = line.startsWith(`${saved.home} `) ? 0 : line.startsWith(`${saved.away} `) ? 1 : null
  return countOf(side === null ? n[0] + n[1] : n[side], topic)
}

/** Chances created count as clearly different from this many expected goals. */
const CLEAR_XG = 0.4

function lessons(saved: SavedMatch, r: MatchResult, picks: readonly ReviewedPick[]): string[] {
  const missed = picks.filter((p) => p.mark === 'wrong')
  if (!missed.length) return []
  const out: string[] = []
  const topics = new Set(missed.map((p) => topicOf(p.id)))
  const [ph, , pa] = saved.chances
  const fav = ph >= pa ? 0 : 1
  const names = [saved.home, saved.away] as const
  const [us, them] = [names[fav], names[1 - fav]!]
  const [scored, conceded] = [r.ft[fav], r.ft[1 - fav]!]

  if (scored <= conceded && (['result', 'goals', 'halves'] as const).some((t) => topics.has(t))) {
    const [mine, theirs] = r.xg ? [r.xg[fav], r.xg[1 - fav]!] : [0, 0]
    const said = `We made ${us} the likelier winner at ${pct(Math.max(ph, pa))}, and they ${scored === conceded ? 'drew' : 'lost'} ${score(r.ft)}.`
    out.push(
      !r.xg ? said
      : mine - theirs >= CLEAR_XG ? `${said} They created the better chances (${mine.toFixed(1)} expected goals to ${theirs.toFixed(1)}), so this looks more like poor finishing than a bad read.`
      : theirs - mine >= CLEAR_XG ? `${said} ${them} also created the better chances (${theirs.toFixed(1)} expected goals to ${mine.toFixed(1)}), so we rated ${us} too high.`
      : `${said} The chances were about even (${mine.toFixed(1)} expected goals to ${theirs.toFixed(1)}), so it was closer than we thought.`,
    )
  }

  const total = r.ft[0] + r.ft[1]
  const expected = saved.goals[0] + saved.goals[1]
  if ((topics.has('goals') || topics.has('halves')) && Math.abs(total - expected) >= 1) {
    const said = `We expected about ${expected.toFixed(1)} goals and there ${total === 1 ? 'was' : 'were'} ${total}.`
    const created = r.xg && r.xg[0] + r.xg[1]
    out.push(
      created === null ? said
      : Math.abs(created - expected) <= Math.abs(created - total) ? `${said} The chances were worth ${created.toFixed(1)}, close to our estimate, so finishing made the difference.`
      : `${said} The chances were worth ${created.toFixed(1)}, so our goal estimate was too ${total < expected ? 'high' : 'low'}.`,
    )
  } else if (topics.has('halves') && r.ht) {
    const first = r.ht[0] + r.ht[1]
    out.push(`The number of goals was about as expected, but not when they came: ${first} before half-time and ${total - first} after.`)
  }

  for (const key of ['corners', 'shots', 'shotsOnTarget', 'cards', 'fouls', 'offsides', 'saves'] as const) {
    const [f, n] = [saved.stats[key], r.stats[key]]
    if (topics.has(key) && f && n) out.push(`We expected about ${saved.home} ${f.home.toFixed(0)} and ${saved.away} ${f.away.toFixed(0)} for ${STAT_NAMES[key][1]}. It was ${n[0]} and ${n[1]}.`)
  }

  for (const pick of missed) {
    const [kind, , name = '', line = 'goals1'] = pick.id.split(':')
    const did = kind === 'player' && r.players[name]
    if (!did) continue
    if (did.minutes < 45) out.push(`${name} played only ${did.minutes} minutes. Our chance assumed a start.`)
    else if (line === 'goals1') out.push(`${name} had ${countOf(did.onTarget, 'shotsOnTarget')} in ${did.minutes} minutes without scoring. At ${pct(pick.p)}, no goal was the likelier outcome.`)
  }
  for (const [i, n] of (r.reds ?? []).entries()) if (n) out.push(`${names[i]} had ${n === 1 ? 'a player' : `${n} players`} sent off, which no estimate before kickoff can see.`)
  if (!saved.newsChecked) out.push('We had no injury news for this match.')

  const marked = picks.filter((p) => p.mark === 'right' || p.mark === 'wrong')
  const usual = marked.reduce((a, p) => a + 1 - p.p, 0)
  const spread = Math.sqrt(marked.reduce((a, p) => a + p.p * (1 - p.p), 0))
  out.push(
    missed.length <= usual + spread
      ? `${missed.length} of ${marked.length} missed. Our own chances said to expect about ${usual.toFixed(1)}, so this is normal.`
      : `${missed.length} of ${marked.length} missed, more than the ${usual.toFixed(1)} our own chances said to expect. Picks in one match often miss together.`,
  )
  return out
}

export function reviewMatch(saved: SavedMatch, result: MatchResult | null, postponed = false): ReviewedMatch {
  const picks = saved.card.map(({ id, label, p }, i): ReviewedPick => ({ id, label, p, mark: result?.marks[i] ?? null, actual: result && actual(id, saved, result) }))
  return { saved, result, postponed, picks, lessons: result ? lessons(saved, result, picks) : [] }
}

export const reviewDay = (day: SavedDay, results: ResultsDay | null): ReviewedDay => ({ date: day.date, matches: day.matches.map((m) => reviewMatch(m, results?.matches[m.id] ?? null, results?.postponed?.includes(m.id))) })

export interface Tally {
  right: number
  marked: number
}
export const tally = (matches: readonly ReviewedMatch[]): Tally => {
  const marks = matches.flatMap((m) => m.picks.map((p) => p.mark))
  return { right: marks.filter((m) => m === 'right').length, marked: marks.filter((m) => m === 'right' || m === 'wrong').length }
}

export interface TypeRecord extends Tally {
  name: string
  /** Average chance we gave these picks. */
  expected: number
  verdict: 'early' | 'fine' | 'confident' | 'careful'
}

const TYPES: [name: string, topics: Topic[]][] = [
  ['Match result', ['result']], ['Goals', ['goals']], ['Halves', ['halves']], ['Players', ['player']], ['Corners', ['corners']], ['Shots and saves', ['shots', 'shotsOnTarget', 'saves']], ['Offsides', ['offsides']], ['Bookings and fouls', ['cards', 'fouls', 'reds']],
]
/** Fewer matches than this say nothing about a kind of pick. */
export const MIN_MATCHES = 50

/** Compares what we said with what happened, for each kind of pick. Picks in one match move together, so the unit of evidence is the match. */
export function byType(days: readonly ReviewedDay[]): TypeRecord[] {
  return TYPES.flatMap(([name, topics]): TypeRecord[] => {
    const matches = days.flatMap((d) => d.matches).map((m) => m.picks.filter((p) => topics.includes(topicOf(p.id)) && (p.mark === 'right' || p.mark === 'wrong'))).filter((ps) => ps.length)
    const picks = matches.flat()
    if (!picks.length) return []
    const gaps = matches.map((ps) => ps.reduce((a, p) => a + (p.mark === 'right' ? 1 : 0) - p.p, 0))
    const gap = gaps.reduce((a, x) => a + x, 0)
    const error = Math.sqrt(gaps.reduce((a, x) => a + x * x, 0))
    return [{
      name, marked: picks.length, right: picks.filter((p) => p.mark === 'right').length, expected: picks.reduce((a, p) => a + p.p, 0) / picks.length,
      verdict: matches.length < MIN_MATCHES ? 'early' : Math.abs(gap) < 2.5 * error ? 'fine' : gap < 0 ? 'confident' : 'careful',
    }]
  })
}
