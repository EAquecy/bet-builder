/** Which kinds of pick come in and which do not, and an honest account of the misses. */
import { PLAYER_LINES } from '../data/public/players'
import { LEAGUES, leagueName, type LeagueId } from '../data/types'
import { isGroup, sectionOf } from '../model/markets'
import { CLEAR_XG, tally, type ReviewedDay, type ReviewedMatch, type ReviewedPick, type Tally } from './review'

const PLAYER_EVENTS: Record<(typeof PLAYER_LINES)[number]['key'], string> = {
  goals: 'Player to score', involved: 'Player to score or assist', assists: 'Player to assist', shots: 'Player shots', onTarget: 'Player shots on target', fouls: 'Player fouls', cards: 'Player to be booked',
}

/** Names for the picks made of two parts, one where either part is enough and one that needs both. */
export const ONE_ENOUGH = 'Picks where one is enough'
export const BOTH_NEEDED = 'Picks where both must happen'

/** The everyday name for a pick's bet type. */
export function eventOf(id: string): string {
  const [group = '', ...rest] = id.split(':')
  const side = /(^|\s)u\d/.test(rest.join(':')) ? 'under' : 'over'
  if (group === 'player') return PLAYER_EVENTS[PLAYER_LINES.find((l) => l.id === (rest[2] ?? 'goals1'))?.key ?? 'goals']
  if (group === 'result') return id.endsWith(' or draw') ? 'Win or draw' : / or /.test(id) ? 'Either team to win' : 'Match winner'
  if (group === 'goals') return `Total goals ${side}`
  if (group === 'homeGoals' || group === 'awayGoals') return `One team’s goals ${side}`
  if (group === 'range' || group === 'homeRange' || group === 'awayRange') return 'Goals range, like 1 to 3'
  if (group === 'btts' || group === 'btts2') return 'Both teams to score'
  if (group === 'mix') return ONE_ENOUGH
  if (group === 'corners' || group === 'cornerRange') return 'Match corners'
  if (group === 'homeCorners' || group === 'awayCorners') return 'One team’s corners'
  if (group === 'cornerHandicap') return 'Corners with a head start'
  if (group === 'cornerResult') return 'Most corners'
  if (group === 'shots' || group === 'shotsOnTarget') return 'Match and team shots'
  if (group === 'handicap' || group === 'dnb') return 'Team with a head start'
  if (group.startsWith('half1')) return 'First half bets'
  if (group.startsWith('half2')) return 'Second half bets'
  if (!isGroup(group)) return 'Other bets'
  if (group === 'saves') return 'Goalkeeper saves'
  if (group === 'offsides') return 'Offsides'
  const section = sectionOf(group)
  return section === 'Combos' ? BOTH_NEEDED : section === 'Bookings' ? 'Booking points' : section === 'Halves' ? 'Other half bets' : 'Other bets'
}

export type Verdict = 'early' | 'fine' | 'confident' | 'careful'
export interface EventRecord extends Tally {
  name: string
  /** Average chance we gave these picks. */
  expected: number
  matches: number
  verdict: Verdict
}

/** Fewer matches than this are not enough to change the model for a kind of pick. */
export const MIN_MATCHES = 50
/** Fewer picks than this are not sorted into a group. */
export const MIN_PICKS = 5
export const MOSTLY_RIGHT = 0.75
export const MODERATE = 0.5

const counted = (p: ReviewedPick) => p.mark === 'right' || p.mark === 'wrong'
const rate = (t: Tally) => t.right / t.marked

function record(name: string, groups: ReviewedPick[][]): EventRecord {
  const matches = groups.filter((ps) => ps.length)
  const picks = matches.flat()
  // Picks in one match move together, so the unit of evidence is the match.
  const gaps = matches.map((ps) => ps.reduce((a, p) => a + (p.mark === 'right' ? 1 : 0) - p.p, 0))
  const gap = gaps.reduce((a, x) => a + x, 0)
  const error = Math.sqrt(gaps.reduce((a, x) => a + x * x, 0))
  return {
    name, matches: matches.length, marked: picks.length, right: picks.filter((p) => p.mark === 'right').length, expected: picks.reduce((a, p) => a + p.p, 0) / Math.max(1, picks.length),
    verdict: matches.length < MIN_MATCHES ? 'early' : Math.abs(gap) < 2.5 * error ? 'fine' : gap < 0 ? 'confident' : 'careful',
  }
}

/** Every kind of pick with at least one mark, those with the most right answers first. */
export function byEvent(matches: readonly ReviewedMatch[]): EventRecord[] {
  const picks = matches.map((m) => m.picks.filter(counted))
  const names = [...new Set(picks.flat().map((p) => eventOf(p.id)))]
  return names.map((name) => record(name, picks.map((ps) => ps.filter((p) => eventOf(p.id) === name)))).sort((a, b) => b.right - a.right || rate(b) - rate(a))
}

export interface Fault {
  kind: 'ours' | 'misread' | 'mixed'
  title: string
  text: string
}

const pct = (x: number) => `${Math.round(x * 100)}%`
/** This many misses on one card count as a collapse. */
const COLLAPSE = 5
/** A record this far below the chance we gave is worth owning up to. */
const SHORT = 0.05

/** What our method or our choices got wrong, worked out from the marks. Each point appears only while the figures support it. */
export function faults(matches: readonly ReviewedMatch[], events: readonly EventRecord[], leagues: readonly LeagueRecord[]): Fault[] {
  const out: Fault[] = []
  const all = tally(matches)
  const picks = matches.flatMap((m) => m.picks.filter(counted))

  const long = picks.filter((p) => p.p < 0.5)
  const hits = long.filter((p) => p.mark === 'right').length
  if (long.length >= MIN_PICKS && hits / long.length < 0.5) {
    const scorers = long.every((p) => eventOf(p.id) === 'Player to score')
    out.push({ kind: 'ours', title: 'We put unlikely picks beside likely ones', text: `We gave ${long.length} ${scorers ? 'goalscorer picks' : 'picks'} less than a 50% chance and still put them on the cards. ${hits} came in.` })
  }

  for (const e of events.filter((x) => x.marked >= 10 && x.name !== 'Player to score' && x.expected - rate(x) >= SHORT).sort((a, b) => b.expected * b.marked - b.right - (a.expected * a.marked - a.right)).slice(0, 2)) {
    out.push({ kind: 'misread', title: `Too sure about ${e.name[0]!.toLowerCase()}${e.name.slice(1)}`, text: `We said ${pct(e.expected)} on average. ${e.right} of ${e.marked} came in, which is ${pct(rate(e))}.` })
  }

  const wrong = matches.flatMap((m) => {
    const miss = m.picks.some((p) => p.mark === 'wrong' && p.id.startsWith('result:'))
    if (!miss || !m.result) return []
    const fav = m.saved.chances[0] >= m.saved.chances[2] ? 0 : 1
    return [m.result.xg ? m.result.xg[fav] - m.result.xg[1 - fav]! : null]
  })
  const known = wrong.filter((x) => x !== null)
  const unlucky = known.filter((x) => x >= CLEAR_XG).length
  if (known.length >= 3 && unlucky < known.length) {
    out.push({ kind: 'mixed', title: 'We backed the wrong team', text: `Our result pick lost in ${wrong.length} games. We know the chances created in ${known.length} of them. In ${unlucky}, our team clearly made the better chances and did not finish them, which is bad luck. In the other ${known.length - unlucky} they did not, so the mistake was ours.` })
  }

  const misses = matches.map((m) => m.picks.filter((p) => p.mark === 'wrong').length)
  const bad = misses.filter((n) => n >= COLLAPSE)
  if (bad.length >= 2) {
    const total = bad.reduce((a, n) => a + n, 0)
    out.push({ kind: 'ours', title: 'One wrong idea sank whole cards', text: `${bad.length} games had ${COLLAPSE} or more misses. They make up ${total} of all ${all.marked - all.right} misses. Many picks on a card need the same thing to happen, such as the favorite playing well, so they fail together.` })
  }

  const weak = leagues.filter((l) => l.matches >= 5 && l.expected - rate(l) >= SHORT).sort((a, b) => rate(a) - a.expected - (rate(b) - b.expected))[0]
  if (weak) out.push({ kind: 'misread', title: `${weak.name} was our weak league`, text: `${weak.right} of ${weak.marked} came in (${pct(rate(weak))}), and we said ${pct(weak.expected)}.` })
  const best = leagues.length > 1 ? leagues.filter((l) => l.matches >= 5).sort((a, b) => rate(b) - rate(a))[0] : undefined
  if (best && all.marked > best.marked) {
    const rest = (all.right - best.right) / (all.marked - best.marked)
    if (rate(all) - rest >= 0.03) out.push({ kind: 'mixed', title: `${best.name} makes us look better`, text: `It came in at ${pct(rate(best))}. Without it, the total drops from ${pct(rate(all))} to ${pct(rest)}.` })
  }
  return out
}

export interface LeagueRecord extends EventRecord {
  id: LeagueId
}
export interface Report {
  total: EventRecord
  events: EventRecord[]
  leagues: LeagueRecord[]
  faults: Fault[]
}

export function report(days: readonly ReviewedDay[], league: LeagueId | 'all'): Report {
  const matches = days.flatMap((d) => d.matches).filter((m) => (league === 'all' || m.saved.league === league) && tally([m]).marked > 0)
  const of = (ms: readonly ReviewedMatch[]) => ms.map((m) => m.picks.filter(counted))
  const events = byEvent(matches)
  const leagues = LEAGUES.flatMap(({ id }): LeagueRecord[] => {
    const own = matches.filter((m) => m.saved.league === id)
    return own.length ? [{ id, ...record(leagueName(id), of(own)) }] : []
  }).sort((a, b) => rate(b) - rate(a))
  return { total: record('All picks', of(matches)), events, leagues, faults: faults(matches, events, leagues) }
}
