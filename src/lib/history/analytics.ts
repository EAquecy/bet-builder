/** Which kinds of pick come in and which do not, and an honest account of the misses. */
import { LEAGUES, leagueName, type LeagueId } from '../data/types'
import { onSportyBet } from '../sportybet'
import { CLEAR_XG, tally, type ReviewedDay, type ReviewedMatch, type ReviewedPick, type Tally } from './review'

/** SportyBet's own name for a pick's market. Where SportyBet puts the club's name, this says Home Team or Away Team, so matches can be counted together. */
export function eventOf(id: string, home: string, away: string): string {
  const market = onSportyBet(id, home, away)?.path.at(-2)
  if (!market) return 'Not seen on SportyBet'
  return market.replace(`${home} Over/Under`, 'Home Team Over/Under').replace(`${away} Over/Under`, 'Away Team Over/Under')
}

/** The option inside the market, without club or player names. */
function optionOf(id: string, home: string, away: string): string {
  const option = onSportyBet(id, home, away)?.path.at(-1) ?? ''
  if (id.startsWith('player:')) return option.slice(option.lastIndexOf(', ') + 2)
  return option.replace(/^(Home|Away) \(.*\)$/, '$1').replace(/^.*’s goalkeeper, /, '')
}

/** SportyBet's name for a goalscorer pick. */
export const SCORER = 'Player goals (incl. overtime)'

export type Verdict = 'early' | 'fine' | 'confident' | 'careful'
export interface EventRecord extends Tally {
  name: string
  /** Average chance we gave these picks. */
  expected: number
  matches: number
  /** Results for each option inside the market, such as Over 1.5. */
  options: { name: string; right: number; marked: number }[]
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
    name, options: [], matches: matches.length, marked: picks.length, right: picks.filter((p) => p.mark === 'right').length, expected: picks.reduce((a, p) => a + p.p, 0) / Math.max(1, picks.length),
    verdict: matches.length < MIN_MATCHES ? 'early' : Math.abs(gap) < 2.5 * error ? 'fine' : gap < 0 ? 'confident' : 'careful',
  }
}

/** Every kind of pick with at least one mark, those with the most right answers first. */
export function byEvent(matches: readonly ReviewedMatch[]): EventRecord[] {
  const groups = matches.map((m) => Map.groupBy(m.picks.filter(counted), (p) => eventOf(p.id, m.saved.home, m.saved.away)))
  const names = [...new Set(groups.flatMap((g) => [...g.keys()]))]
  return names.map((name) => {
    const options = new Map<string, Tally>()
    matches.forEach((m, i) => groups[i]!.get(name)?.forEach((p) => {
      const key = optionOf(p.id, m.saved.home, m.saved.away)
      const { right, marked } = options.get(key) ?? { right: 0, marked: 0 }
      options.set(key, { right: right + (p.mark === 'right' ? 1 : 0), marked: marked + 1 })
    }))
    return { ...record(name, groups.map((g) => g.get(name) ?? [])), options: [...options].map(([option, t]) => ({ name: option, ...t })).sort((a, b) => b.marked - a.marked) }
  }).sort((a, b) => b.right - a.right || rate(b) - rate(a))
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
    const scorers = long.every((p) => /^player:[^:]*:[^:]*(:goals1)?$/.test(p.id))
    out.push({ kind: 'ours', title: 'We put unlikely picks beside likely ones', text: `We gave ${long.length} ${scorers ? 'goalscorer picks' : 'picks'} less than a 50% chance and still put them on the cards. ${hits} came in.` })
  }

  for (const e of events.filter((x) => x.marked >= 10 && x.name !== SCORER && x.expected - rate(x) >= SHORT).sort((a, b) => b.expected * b.marked - b.right - (a.expected * a.marked - a.right)).slice(0, 2)) {
    out.push({ kind: 'misread', title: `Too sure about ${e.name}`, text: `We said ${pct(e.expected)} on average. ${e.right} of ${e.marked} came in, which is ${pct(rate(e))}.` })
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
