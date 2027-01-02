/**
 * Reads Bzzoiro Sports Data: live scores, lineups, injuries, and the figures that decide picks. No network access here.
 * Its licence allows showing the data in our own app and forbids passing the raw data on, so never commit its files.
 */
import { findPlayer, sameName } from '../names'
import type { Absence, LeagueId, LineupPlayer, Lineups, LiveDetail, LiveScore, Match, Standings, TeamLineup } from '../types'
import { clubName, isKnownClub } from './clubs'
import type { CupMatch } from './cups'
import type { PlayerRow } from './players'
import { seasonOf, type MatchRecord } from './records'
import type { StatRow } from './team-stats'

/** It has no Cymru Premier. */
const LEAGUE_IDS: Record<number, LeagueId> = { 1: 'epl', 2: 'ligaportugal', 3: 'laliga', 4: 'seriea', 5: 'bundesliga', 6: 'ligue1', 10: 'eredivisie', 11: 'superlig', 12: 'championship', 13: 'scotland' }

export const leagueNumber = (league: LeagueId) => Object.keys(LEAGUE_IDS).find((id) => LEAGUE_IDS[Number(id)] === league) ?? null

type Side = 'home' | 'away'
type Pair = [number, number]
const SIDES = ['home', 'away'] as const

interface RawEvent {
  id: number
  league_id: number
  home_team: string
  away_team: string
  event_date: string
  status: string
  replaced_by: number | null
  referee_id?: number | null
  current_minute: number | null
  period: string | null
  home_score: number | null
  away_score: number | null
  home_score_ht: number | null
  away_score_ht: number | null
}

export interface BsdEvent extends LiveScore {
  event: number
  league: LeagueId
  home: string
  away: string
  kickoff: string
  ht: Pair | null
  /** Null until one is named. */
  referee?: number | null
}

const pairOf = (a: number | null | undefined, b: number | null | undefined): Pair | null => (Number.isInteger(a) && Number.isInteger(b) ? [a!, b!] : null)
const BEFORE = new Set(['notstarted', 'upcoming'])
const CALLED_OFF = new Set(['postponed', 'cancelled', 'abandoned', 'suspended', 'awarded', 'walkover', 'unresolved'])

export function bsdEvents(raw: { results: RawEvent[] }): BsdEvent[] {
  return raw.results.flatMap((e): BsdEvent[] => {
    const league = LEAGUE_IDS[e.league_id]
    const score = pairOf(e.home_score, e.away_score)
    // A rescheduled match can stay behind under its old date, marked finished without a score.
    if (!league || e.replaced_by || (e.status === 'finished' && !score)) return []
    const state = BEFORE.has(e.status) ? 'before' : e.status === 'finished' ? 'finished' : CALLED_OFF.has(e.status) ? 'off' : 'live'
    return [{
      event: e.id, league, home: clubName(league, e.home_team), away: clubName(league, e.away_team), kickoff: new Date(e.event_date).toISOString(),
      state, score: state === 'before' || state === 'off' ? null : score, minute: state === 'live' ? e.current_minute : null, // During the first half this field holds the running score.
      firstHalf: e.status === '1st_half', ht: e.status === '1st_half' ? null : pairOf(e.home_score_ht, e.away_score_ht), referee: e.referee_id ?? null,
    }]
  })
}

/** A domestic cup that open-matchday lacks. Scores can include extra time, as there. */
export const BSD_CUPS: Partial<Record<LeagueId, number>> = { superlig: 110 }

export const bsdCup = (raw: { results: RawEvent[] }, league: LeagueId): CupMatch[] =>
  raw.results.flatMap((e): CupMatch[] => {
    const ft = e.status === 'finished' ? pairOf(e.home_score, e.away_score) : null
    if (e.replaced_by || CALLED_OFF.has(e.status) || (e.status === 'finished' && !ft) || ![e.home_team, e.away_team].some((t) => isKnownClub(league, t))) return []
    return [{ date: new Date(e.event_date).toISOString().slice(0, 10), tag: 'Cup', home: clubName(league, e.home_team), away: clubName(league, e.away_team), ft, stats: null }]
  })

export interface RawStandings {
  season: { stages: { stage: string; rounds: number }[] }
  zones: { label: string; type: string; from: number; to: number }[]
  standings: { team_name: string; played: number; pts: number; gf: number; ga: number; live: boolean }[]
}

/** The table before `day`: results from that day on are taken back out. Null when the table does not add up, so nobody reads a wrong one. */
export function standingsBefore(raw: RawStandings, events: readonly BsdEvent[], league: LeagueId, day: string): Standings | null {
  const rows = raw.standings.map((r) => ({ team: clubName(league, r.team_name), played: r.played, points: r.pts, gf: r.gf, ga: r.ga, live: r.live }))
  for (const e of events) {
    if (e.league !== league || !e.score || e.kickoff.slice(0, 10) < day) continue
    for (const [team, f, a] of [[e.home, ...e.score], [e.away, e.score[1], e.score[0]]] as const) {
      const row = rows.find((r) => r.team === team)
      if (!row) return null
      if (e.state !== 'finished' && !row.live) continue
      row.played -= 1
      row.points -= f > a ? 3 : f === a ? 1 : 0
      row.gf -= f
      row.ga -= a
    }
  }
  // Scotland plays five more rounds after its split, which the source lists apart.
  const rounds = league === 'scotland' ? 38 : raw.season.stages.find((s) => s.stage === 'regular-season')?.rounds
  if (!rounds || !raw.zones.length) return null
  // It also lists the bottom half after the split as if all six went down. Only 12th does, and 11th has a play-off.
  const zones = league === 'scotland' ? [...raw.zones.filter((z) => z.type !== 'relegation'), { label: 'Relegation', type: 'relegation', from: 11, to: 12 }] : raw.zones
  rows.sort((x, y) => y.points - x.points || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf)
  return { rows: rows.map(({ team, played, points }) => ({ team, played, points })), zones: zones.map(({ label, type, from, to }) => ({ label, type, from, to })), rounds }
}

interface RawPlayer { id: number; name: string; short_name: string; position?: string | null; jersey_number?: number | null; captain?: boolean }
interface RawLineups {
  lineup_status: string
  lineups: Record<Side, { formation?: string | null; players: RawPlayer[]; substitutes: RawPlayer[] }> | null
  unavailable_players: Record<Side, (RawPlayer & { status: string; reason: string | null })[]> | null
}

export interface TeamSheet {
  /** Null until the teams are announced. A forecast lineup does not count. */
  lineups: Lineups | null
  /** The forecast, until then. */
  likely: NonNullable<Match['likely']> | null
  missing: Record<Side, Pick<Absence, 'player' | 'status' | 'reason'>[]>
}

const REASONS: Record<string, string> = { yellow_card_accumulation_suspension: 'Suspended after too many bookings', yellow_or_red_card_suspension: 'Suspended', red_card_suspension: 'Suspended after a red card', coach_decision: 'Left out by the coach', Unknown: 'Injured' }
const plain = (reason: string | null, status: string) => {
  const text = reason ? (REASONS[reason] ?? reason.replaceAll('_', ' ').toLowerCase()) : status
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function teamSheet(raw: RawLineups): TeamSheet {
  const { lineups, unavailable_players: missing } = raw
  const player = (p: RawPlayer): LineupPlayer => ({ name: p.name, short: p.short_name || p.name, number: p.jersey_number ?? null, position: p.position ?? null, ...(p.captain ? { captain: true } : {}) })
  const team = (side: Side): TeamLineup => ({ formation: lineups![side].formation ?? null, starters: lineups![side].players.map(player), substitutes: (lineups![side].substitutes ?? []).map(player) })
  const known = raw.lineup_status === 'confirmed' && lineups && SIDES.every((s) => lineups[s]?.players?.length === 11)
  // The forecast sometimes lists two goalkeepers, which leaves out someone who should be there.
  const whole = (side: Side) => { const eleven = lineups?.[side]?.players ?? []; return eleven.length === 11 && eleven.filter((p) => p.position === 'G').length === 1 }
  const likely = raw.lineup_status === 'predicted' && SIDES.some(whole) ? { home: whole('home') ? team('home') : null, away: whole('away') ? team('away') : null } : null
  const away = (side: Side) => (missing?.[side] ?? []).map((p) => ({ player: p.name, status: p.status === 'doubtful' ? ('doubtful' as const) : ('out' as const), reason: plain(p.reason, p.status) }))
  return { lineups: known ? { home: team('home'), away: team('away') } : null, likely, missing: { home: away('home'), away: away('away') } }
}

/**
 * Adds the players our morning reports did not name. How much an absence matters is our own judgment, so an addition only moves the
 * chances when the player has been starting. The others are mostly long-term injuries, which the team's results already reflect.
 */
export function addMissing(reported: readonly Absence[], missing: TeamSheet['missing'][Side], starters: readonly string[]): Absence[] {
  const extra = missing.filter((m) => !reported.some((a) => sameName(a.player, m.player)))
  return [...reported, ...extra.map((m): Absence => (starters.some((s) => sameName(s, m.player)) ? { ...m, position: null, severity: 'Starter' } : { ...m, position: null, severity: 'Unrated', shownOnly: true }))]
}

type RawStats = Record<string, unknown>
export interface RawMatchFiles {
  stats: { stats: Partial<Record<Side, RawStats>> }
  incidents: { incidents: { type: string; card_type?: string; rescinded?: boolean; goal_type?: string; player?: string | null; assist?: string | null; is_home?: boolean; home_score?: number | null; away_score?: number | null }[] }
  players: { player_stats: ({ player_id: number; team_id: number } & Record<string, unknown>)[] }
  lineups: RawLineups & { lineups: Record<Side, { team_id: number }> | null }
}

export interface BsdFinal {
  /** Scorelines as the goals went in. */
  run: Pair[] | null
  stats: NonNullable<StatRow['stats']>
  /** Yellow cards the way SportyBet counts them: the second one of a player sent off is left out. */
  yellows: Pair | null
  reds: Pair | null
  xg: Pair | null
}

export function bsdFinal(raw: Pick<RawMatchFiles, 'stats' | 'incidents'>, ft: Pair): BsdFinal {
  const { home, away } = raw.stats.stats
  const both = (key: string) => pairOf(home?.[key] as number, away?.[key] as number) ?? undefined
  const events = raw.incidents.incidents
  const cards = (test: (type: string) => boolean): Pair => [true, false].map((h) => events.filter((e) => e.type === 'card' && !e.rescinded && e.is_home === h && test(e.card_type ?? '')).length) as Pair
  const [yellow, second, red] = [cards((t) => t === 'yellow'), cards((t) => t === 'yellowRed'), cards((t) => t === 'red')]
  const counted = both('yellow_cards')
  // The list of cards has to agree with the totals, with or without second yellows, before it decides a pick.
  const agree = counted !== undefined && [0, 1].every((i) => counted[i] === yellow[i] || counted[i] === yellow[i]! + second[i]!)
  const reds: Pair = [second[0] + red[0], second[1] + red[1]]
  const goals = events.flatMap((e) => (e.type === 'goal' ? [pairOf(e.home_score, e.away_score)] : []))
  const run = goals.every((g) => g !== null) ? (goals as Pair[]).sort((a, b) => a[0] + a[1] - b[0] - b[1]) : null
  const whole = run && run.length === ft[0] + ft[1] && run.every((g, i) => g[0] + g[1] === i + 1) && (!run.length || (run.at(-1)![0] === ft[0] && run.at(-1)![1] === ft[1]))
  const xg = [home, away].map((s) => (s?.xg as { actual?: number | null } | undefined)?.actual)
  return {
    run: whole ? run : null, yellows: agree ? yellow : null, reds: agree ? reds : null,
    xg: xg.every((x) => typeof x === 'number') ? (xg as Pair) : null,
    stats: Object.fromEntries(Object.entries({
      corners: both('corner_kicks'), shots: both('total_shots'), shotsOnTarget: both('shots_on_target'), fouls: both('fouls'), offsides: both('offsides'), saves: both('goalkeeper_saves'),
      ...(agree ? { reds, cards: [yellow[0] + 2 * reds[0], yellow[1] + 2 * reds[1]] } : {}),
    }).filter(([, v]) => v)),
  }
}

/** The figures of a match in play. The source leaves a count empty on both sides until the first one happens, so that means none yet. */
export function liveDetail(raw: Pick<RawMatchFiles, 'stats' | 'incidents'>, score: Pair, at: Date): LiveDetail | null {
  const { home, away } = raw.stats.stats
  if (!home || !away || !pairOf(home.total_shots as number, away.total_shots as number)) return null
  const empty = Object.keys(home).filter((k) => home[k] === null && away[k] === null)
  const none = Object.fromEntries(empty.map((k) => [k, 0]))
  const { stats, yellows, reds, run } = bsdFinal({ stats: { stats: { home: { ...home, ...none }, away: { ...away, ...none } } }, incidents: raw.incidents }, score)
  const names = (get: (e: RawMatchFiles['incidents']['incidents'][number]) => string | null | undefined) =>
    ({ home: raw.incidents.incidents.flatMap((e) => (e.is_home === true ? get(e) ?? [] : [])), away: raw.incidents.incidents.flatMap((e) => (e.is_home === false ? get(e) ?? [] : [])) })
  return {
    at: at.toISOString(), stats, yellows, reds, run,
    scorers: names((e) => (e.type === 'goal' && e.goal_type !== 'ownGoal' ? e.player : null)), assists: names((e) => (e.type === 'goal' ? e.assist : null)), booked: names((e) => (e.type === 'card' && !e.rescinded ? e.player : null)),
  }
}

/** What the picked players did, under the names our picks use. A side with a name that cannot be placed is left for another source. */
export function bsdPlayers(raw: Pick<RawMatchFiles, 'players' | 'lineups'>, date: string, picked: Record<Side, { team: string; names: readonly string[] }>): PlayerRow[] {
  const { lineups } = raw.lineups
  if (!lineups || raw.lineups.lineup_status !== 'confirmed') return []
  return SIDES.flatMap((side) => {
    const squad = [...lineups[side].players.map((p) => ({ ...p, starter: true })), ...lineups[side].substitutes.map((p) => ({ ...p, starter: false }))]
    const rows = picked[side].names.map((name): PlayerRow | null => {
      const own = findPlayer(name, squad, (p) => [p.name, p.short_name])
      const did = own && raw.players.player_stats.find((p) => p.player_id === own.id)
      if (!did) return null
      const n = (key: string) => (typeof did[key] === 'number' ? (did[key] as number) : 0)
      return {
        date, team: picked[side].team, name, position: '', starter: own.starter, minutes: n('minutes_played'), goals: n('goals'), assists: n('goal_assist'),
        shots: n('total_shots'), onTarget: n('shots_on_target'), fouls: n('fouls'), cards: n('yellow_card') + n('red_card') > 0 ? 1 : 0,
      }
    })
    return rows.every((r) => r !== null) ? rows : []
  })
}

/** Fills in the confirmed dates of coming matches, which the season's fixture files leave out for most leagues, and adds matches those files lack. */
export function withDates(events: readonly BsdEvent[], league: LeagueId, records: readonly MatchRecord[]): MatchRecord[] {
  const coming = events.filter((e) => e.league === league && e.state !== 'off')
  const isFor = (m: MatchRecord) => (e: BsdEvent) => e.home === m.home && e.away === m.away && Math.abs(Date.parse(e.kickoff) - Date.parse(m.date)) <= 5 * 86_400_000
  const dated = records.map((m) => {
    const event = m.kickoff || m.ft ? undefined : coming.find(isFor(m))
    return event ? { ...m, date: event.kickoff.slice(0, 10), kickoff: event.kickoff } : m
  })
  const added = coming.filter((e) => !dated.some((m) => isFor(m)(e))).map((e): MatchRecord => ({
    league, season: seasonOf(e.kickoff.slice(0, 10)), date: e.kickoff.slice(0, 10), kickoff: e.kickoff, home: e.home, away: e.away, ft: null, ht: null, corners: null, xg: null, odds: null,
  }))
  return [...dated, ...added]
}

/** Matches picked for TV can move by a few minutes, and the season's fixture file does not follow. The live source does. */
export function onTime<T extends { home: string; away: string; kickoff: string | null }>(events: readonly BsdEvent[], league: LeagueId, m: T): T {
  const { kickoff } = m
  if (!kickoff) return m
  const event = events.find((e) => e.league === league && e.state !== 'off' && e.home === m.home && e.away === m.away && Math.abs(Date.parse(e.kickoff) - Date.parse(kickoff)) <= 3 * 3_600_000)
  return event ? { ...m, kickoff: event.kickoff } : m
}
