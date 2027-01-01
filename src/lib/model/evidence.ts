/** How often a pick came true in the two teams' matches this season. This is what puts a pick on a card, and it is shown beside it. */
import type { PlayerForm } from '@/lib/data/public/players'
import type { StatKey } from '@/lib/data/public/team-stats'
import type { RecentMatch, TeamContext } from '@/lib/data/types'
import { RUN, sectionOf, type Leg } from './markets'

export interface Tally {
  hits: number
  of: number
}

/** Fewer matches than this say nothing. */
const MIN_MATCHES = 6

/** Replays a pick over one team's matches, with the team put in the place it has today. */
export function replay(leg: Leg, recent: readonly RecentMatch[], side: 'home' | 'away'): Tally {
  const place = ([own, other]: readonly [number, number]) => (side === 'home' ? [own, other] : [other, own]) as [number, number]
  const outcomes = recent.flatMap((m): boolean[] => {
    if (leg.kind === 'player') return []
    if (leg.order) {
      if (leg.group !== 'lead' || !m.lead) return []
      const [h, a] = place(m.lead)
      return [leg.event(...place(m.ft), ...place(m.ht ?? [0, 0]), (h >= 1 ? RUN.homeLed1 : 0) | (h >= 2 ? RUN.homeLed2 : 0) | (a >= 1 ? RUN.awayLed1 : 0) | (a >= 2 ? RUN.awayLed2 : 0))]
    }
    if (leg.kind !== 'score') {
      const n = m.stats[leg.kind]
      return n ? [leg.event(...place(n), 0, 0, 0)] : []
    }
    if (!m.ht && sectionOf(leg.group) === 'Halves') return []
    return leg.refund?.(...place(m.ft), 0, 0, 0) ? [] : [leg.event(...place(m.ft), ...place(m.ht ?? [0, 0]), 0)]
  })
  return { hits: outcomes.filter(Boolean).length, of: outcomes.length }
}

export interface Evidence {
  tallies: Tally[]
  text: string
}

const STAT_WORDS: Partial<Record<StatKey, string>> = { corners: 'corners', shots: 'shots', shotsOnTarget: 'shots on target', offsides: 'offsides', cards: 'bookings', saves: 'saves' }
/** "Liverpool’s", "Wolves’". */
const possessive = (name: string) => `${name}’${name.endsWith('s') ? '' : 's'}`

export function legEvidence(leg: Leg, home: TeamContext, away: TeamContext): Evidence | null {
  if (!home.recent || !away.recent) return null
  const [h, a] = [replay(leg, home.recent, 'home'), replay(leg, away.recent, 'away')]
  if (h.of < MIN_MATCHES || a.of < MIN_MATCHES) return null
  const about = [home, away].filter((t) => leg.label.includes(t.short))
  const [team, tally, other, otherTally] = about.length === 1 && about[0] === away ? [away, a, home, h] : [home, h, away, a]
  const all = [home, away].every((t) => t.recent!.every((m) => m.thisSeason))
  const last = all || leg.order ? '' : 'last '
  const first = `Happened in ${tally.hits} of ${possessive(team.short)} ${last}${tally.of} matches${leg.order ? ' with every goal time known' : all ? ' this season' : ''}`
  const came = about.length === 1 ? `${first}. For ${possessive(other.short)} opponents, it was ${otherTally.hits} of ${otherTally.of}.` : `${first} and ${otherTally.hits} of ${possessive(other.short)} ${last}${otherTally.of}.`
  const words = leg.kind !== 'score' && leg.kind !== 'player' ? STAT_WORDS[leg.kind] : undefined
  const mean = (t: TeamContext) => {
    const own = t.recent!.flatMap((m) => m.stats[leg.kind as StatKey]?.[0] ?? [])
    return (own.reduce((x, n) => x + n, 0) / own.length).toFixed(1)
  }
  return { tallies: [h, a], text: words ? `${came} Average ${words} a match: ${home.short} ${mean(home)}, ${away.short} ${mean(away)}.` : came }
}

const PLAYER_WORDS = { goals: ['goal', 'goals'], involved: ['goal or assist', 'goals and assists'], assists: ['assist', 'assists'], shots: ['shot', 'shots'], onTarget: ['shot on target', 'shots on target'], fouls: ['foul', 'fouls'], cards: ['card', 'cards'] } as const

export function playerEvidence(form: PlayerForm, key: keyof typeof PLAYER_WORDS, from: number): Evidence | null {
  const counts = form.seasonStarts?.map((s) => (key === 'involved' ? s.goals + s.assists : s[key])) ?? []
  if (counts.length < MIN_MATCHES) return null
  const hits = counts.filter((n) => n >= from).length
  const total = counts.reduce((x, n) => x + n, 0)
  return { tallies: [{ hits, of: counts.length }], text: `Had ${from === 1 ? 'at least one' : `${from} or more`} ${PLAYER_WORDS[key][from === 1 ? 0 : 1]} in ${hits} of ${counts.length} starts this season, with ${total} in all.` }
}

const logit = (p: number) => Math.log(p / (1 - p))
/** How much better the record is than an ordinary one, with a few ordinary matches mixed in so that short runs count for less. */
export function support({ tallies }: Evidence, usual: number): number {
  const [hits, of] = tallies.reduce(([x, y], t) => [x + t.hits, y + t.of], [0, 0])
  const base = Math.min(0.97, Math.max(0.03, usual))
  return logit((hits + 6 * base) / (of + 6)) - logit(base)
}
/** The record is good enough to give as a reason: true at least 60% of the time overall, and no less than half the time for either team. */
export function agrees({ tallies }: Evidence): boolean {
  const [hits, of] = tallies.reduce(([x, y], t) => [x + t.hits, y + t.of], [0, 0])
  return hits >= 0.6 * of && tallies.every((t) => t.hits * 2 >= t.of)
}
