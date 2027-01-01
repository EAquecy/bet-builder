/** Builds one day's matches from records. Pure, so it can be tested with fixed inputs. */
import { dateIn, shiftDate } from '../dates'
import { namedCoach, teamCoach } from '../coaches'
import type { H2HMeeting, LeagueId, Match, QuoteSet, RecentMatch, ScheduleEntry, TeamContext, FixtureTag } from '../types'
import type { CupMatch } from './cups'
import type { Briefing, BriefingMatch } from './briefing'
import { RATING_OPTIONS, SECOND_TIER_OPTIONS, rateTeams, startingRatings } from './ratings'
import { seasonOf, type MatchRecord } from './records'
import { STATS, forecastStat, type StatRow } from './team-stats'

type Played = MatchRecord & { ft: [number, number] }
const isPlayed = (r: MatchRecord): r is Played => r.ft !== null
const days = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const longDate = (d: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`))

/** A table older than this says little about today, so league positions are hidden. */
const FRESH_DAYS = 14
/** Several leagues stop from late December to mid-January, the Süper Lig for 25 days. */
const WINTER_BREAK_DAYS = 30
/** Corners need a few matches before an average means anything. */
const MIN_CORNER_MATCHES = 5
const MAX_REST_DAYS = 40
/** The feed lacks the first six rounds, so a table built from it would be wrong. */
const PARTIAL_RESULTS = new Set<LeagueId>(['cymru'])

function table(played: readonly Played[]): Map<string, number> {
  const rows = new Map<string, { points: number; diff: number; goals: number }>()
  const add = (team: string, f: number, a: number) => {
    const r = rows.get(team) ?? { points: 0, diff: 0, goals: 0 }
    rows.set(team, { points: r.points + (f > a ? 3 : f === a ? 1 : 0), diff: r.diff + f - a, goals: r.goals + f })
  }
  for (const m of played) {
    add(m.home, m.ft[0], m.ft[1])
    add(m.away, m.ft[1], m.ft[0])
  }
  const order = [...rows].sort(([, x], [, y]) => y.points - x.points || y.diff - x.diff || y.goals - x.goals)
  return new Map(order.map(([team], i) => [team, i + 1]))
}

function cornerAverages(played: readonly Played[], team: string): TeamContext['corners'] {
  const rows = played.flatMap((m) => (m.corners && (m.home === team || m.away === team) ? [m.home === team ? m.corners : [m.corners[1], m.corners[0]]] : [])).slice(-19)
  if (rows.length < MIN_CORNER_MATCHES) return null
  return { won: rows.reduce((a, r) => a + r[0]!, 0) / rows.length, conceded: rows.reduce((a, r) => a + r[1]!, 0) / rows.length }
}

/** Early in a season, matches from the last one make up this many. */
const FEWEST = 10

function recentMatches(played: readonly Played[], extras: readonly StatRow[], cups: readonly CupMatch[], team: string, season: number): RecentMatch[] {
  const all = played.filter((m) => m.home === team || m.away === team)
  const league = all.filter((m, i) => m.season === season || i >= all.length - FEWEST).map((m): RecentMatch => {
    const own = (n: readonly [number, number]): [number, number] => (m.home === team ? [n[0], n[1]] : [n[1], n[0]])
    // The two sources can date a match a day apart.
    const extra = extras.find((x) => x.home === m.home && x.away === m.away && Math.abs(days(x.date, m.date)) <= 2)
    const stats = { ...m.stats, ...extra?.stats, ...(m.corners ? { corners: m.corners } : {}) }
    return { date: m.date, opponent: m.home === team ? m.away : m.home, home: m.home === team, thisSeason: m.season === season, ft: own(m.ft), ht: m.ht && own(m.ht), xg: m.xg && own(m.xg), ...(extra?.lead ? { lead: own(extra.lead) } : {}), stats: Object.fromEntries(Object.entries(stats).flatMap(([k, n]) => (n ? [[k, own(n)]] : []))) }
  })
  // Domestic cups are left out: their scores can include extra time, and many opponents are from far lower divisions.
  const europe = cups.filter((m) => m.ft && m.tag !== 'Cup' && (m.home === team || m.away === team) && seasonOf(m.date) === season).map((m): RecentMatch => {
    const own = (n: readonly [number, number]): [number, number] => (m.home === team ? [n[0], n[1]] : [n[1], n[0]])
    return { date: m.date, opponent: m.home === team ? m.away : m.home, home: m.home === team, thisSeason: true, competition: m.tag, ft: own(m.ft!), ht: null, xg: null, stats: Object.fromEntries(Object.entries(m.stats ?? {}).flatMap(([k, n]) => (n ? [[k, own(n)]] : []))) }
  })
  return europe.length ? [...league, ...europe].sort((a, b) => a.date.localeCompare(b.date)) : league
}

type Fixture = Pick<MatchRecord, 'date' | 'home' | 'away' | 'ft'> & { kickoff?: string | null; tag?: FixtureTag }

function schedule(records: readonly Fixture[], team: string, today: string, positions: ReadonlyMap<string, number>): Pick<TeamContext, 'previous' | 'next'> {
  const entry = (m: Fixture): ScheduleEntry => {
    const home = m.home === team
    const position = positions.get(home ? m.away : m.home)
    const score = m.ft && (home ? m.ft : [m.ft[1], m.ft[0]])
    return {
      label: `${home ? m.away : m.home} (${home ? 'H' : 'A'})`, tag: m.tag ?? 'League', days: days(today, m.date), ...(position && !m.tag ? { position } : {}),
      ...(score ? { result: `${score[0]! > score[1]! ? 'W' : score[0]! < score[1]! ? 'L' : 'D'} ${score[0]}-${score[1]}` } : {}),
    }
  }
  const own = records.filter((m) => (m.home === team || m.away === team) && (m.ft || m.kickoff || m.tag)).sort((a, b) => a.date.localeCompare(b.date))
  // Nothing after a league match without a confirmed date can be called the next one. Without a fixture list, that is true of anything over a week away.
  const league = records.filter((m) => !m.tag && !m.ft && m.date > today && (m.home === team || m.away === team))
  const unsure = league.filter((m) => !m.kickoff).map((m) => m.date).sort()[0] ?? (league.length ? '9999' : shiftDate(today, 7))
  // Without confirmed dates for recent rounds, the latest match on record can be months old.
  const last = own.filter((m) => m.date < today && days(m.date, today) <= MAX_REST_DAYS).at(-1)
  return { previous: last ? entry(last) : null, next: own.filter((m) => m.date > today && m.date < unsure).slice(0, 2).map(entry) }
}

function meetings(played: readonly Played[], a: string, b: string, season: number): H2HMeeting[] {
  return played
    .filter((m) => m.season >= season - 3 && ((m.home === a && m.away === b) || (m.home === b && m.away === a)))
    .sort((x, y) => y.date.localeCompare(x.date))
    .map((m) => ({ season: `${m.season}-${String(m.season + 1).slice(2)}`, homeTeamId: slug(m.home), homeGoals: m.ft[0], awayGoals: m.ft[1], homeXg: m.xg?.[0] ?? null, awayXg: m.xg?.[1] ?? null }))
}

const briefingQuote = (odds: NonNullable<BriefingMatch['odds']>): QuoteSet => ({
  source: `${odds.source}, ${longDate(odds.published)}`, h2h: odds.h2h, totals: [], homeTotals: [], awayTotals: [], corners: [], homeCorners: [], awayCorners: [],
})

export const matchId = (league: LeagueId, home: string, away: string) => `pb-${league}-${slug(home)}-${slug(away)}`
export const NO_NEWS = 'Injuries and suspensions have not been checked for this match.'

export interface LeagueSlate {
  matches: Match[]
  warnings: string[]
}

export function leagueSlate(league: LeagueId, leagueLabel: string, records: readonly MatchRecord[], briefing: Briefing | null, tz: string, now: Date, divisionAbove: ReadonlySet<string> = new Set(), extras: readonly StatRow[] = [], ahead = 0, cups: readonly CupMatch[] = []): LeagueSlate {
  const today = dateIn(tz, now)
  /** The day whose matches are wanted. Figures still stop at today, because nothing later has been played. */
  const day = shiftDate(today, ahead)
  const season = seasonOf(today)
  const pairKey = (m: { home: string; away: string }) => `${m.home}|${m.away}`
  const news = new Map(briefing?.matches.filter((m) => m.league === league && dateIn(tz, m.kickoff) === day).map((m) => [pairKey(m), m]))

  // Only fixtures with a confirmed kickoff time are shown. A bare date is a placeholder for the round.
  const fixtures = new Map<string, { home: string; away: string; kickoff: string; record: MatchRecord | null }>()
  for (const r of records) if (r.kickoff && dateIn(tz, r.kickoff) === day) fixtures.set(pairKey(r), { home: r.home, away: r.away, kickoff: r.kickoff, record: r })
  for (const [key, m] of news) fixtures.set(key, { home: m.home, away: m.away, kickoff: m.kickoff, record: fixtures.get(key)?.record ?? null })
  if (!fixtures.size) return { matches: [], warnings: [] }

  const played = records.filter(isPlayed).filter((r) => r.date < today).sort((a, b) => a.date.localeCompare(b.date))
  const current = played.filter((r) => r.season === season)
  const latest = current.at(-1)?.date
  const onBreak = latest !== undefined && latest.slice(5, 7) === '12' && !records.some((r) => !r.ft && r.date > latest && r.date < today)
  const fresh = latest !== undefined && days(latest, today) <= (onBreak ? WINTER_BREAK_DAYS : FRESH_DAYS)
  const lastSeason = new Set(played.filter((r) => r.season === season - 1).flatMap((r) => [r.home, r.away]))
  const options = league === 'championship' ? SECOND_TIER_OPTIONS : RATING_OPTIONS
  const starts = startingRatings(new Set([...current, ...fixtures.values()].flatMap((r) => [r.home, r.away])), lastSeason, divisionAbove, options)
  const rated = rateTeams(played, today, options, starts)
  const positions = fresh && !PARTIAL_RESULTS.has(league) ? table(current) : new Map<string, number>()
  const counted = played.flatMap((r): StatRow[] => (r.stats || r.corners ? [{ date: r.date, home: r.home, away: r.away, stats: { ...r.stats, ...(r.corners ? { corners: r.corners } : {}) } }] : []))
  counted.push(...extras.filter((r) => r.date < today).sort((a, b) => a.date.localeCompare(b.date)))
  const warnings = fresh ? [] : [`${leagueLabel}: ${latest ? `the newest result in the free feed is from ${longDate(latest)}` : 'the free feed has no results for this season'}, so recent form is missing from the ratings.`]

  const matches = [...fixtures.values()].map(({ home, away, kickoff, record }): Match => {
    const report = news.get(pairKey({ home, away }))
    const team = (name: string, coach: string | null | undefined): TeamContext => {
      const r = rated.teams.get(name) ?? starts.get(name) ?? { attack: 1, defence: 1 }
      return {
        id: slug(name), name, short: name, position: positions.get(name) ?? null, coach: coach === undefined ? teamCoach(league, name) : coach === null ? null : namedCoach(coach), attack: r.attack, defence: r.defence,
        corners: cornerAverages(played, name), continuity: null, signings: [], absences: [], recent: recentMatches(played, extras, cups.filter((m) => m.date < today), name, season), ...schedule([...records, ...cups], name, day, positions),
      }
    }
    const [h, a] = [team(home, report?.coaches?.home), team(away, report?.coaches?.away)]
    if (report?.teamNews) {
      h.absences = report.teamNews.home
      a.absences = report.teamNews.away
    }
    const quote = report?.odds ? briefingQuote(report.odds) : null
    const odds = record?.odds ?? (quote && { sharp: quote, best: quote })
    const gaps = [`Squad continuity and new-signing output have no free source. ${PARTIAL_RESULTS.has(league) ? 'Neither does xG for this league.' : 'Head-to-head xG is available from the 2026-27 season on.'}`]
    if (!lastSeason.size) gaps.push('Ratings use only this season’s results since September, and past meetings before that are missing. The error band is wider as a result.')
    if (!h.corners || !a.corners) gaps.push('No corner, shot, card or foul figures, so those markets are left out.')
    if (!report?.teamNews) gaps.push(NO_NEWS)
    if (h.coach && a.coach && !(h.coach.formation && a.coach.formation)) gaps.push('At least one coach has no style profile, so the tactical matchup is left out.')
    for (const t of [h, a]) if (!t.coach) gaps.push(`${t.name}: no current coach is on file, so the tactical matchup is left out.`)
    if (record?.odds) gaps.push('Prices are gathered a day or more before kickoff. Check the current price before relying on the edge.')
    if (!odds) gaps.push('No free source has a price for this match. Add your bookmaker’s odds on the Verdict tab to check for an edge.')
    else if (!record?.odds && report?.odds) gaps.push(`The odds were published on ${longDate(report.odds.published)}. Check the current price before relying on the edge.`)
    const stats = Object.fromEntries(STATS.flatMap((key) => {
      const f = forecastStat(counted, key, home, away)
      return f ? [[key, f]] : []
    }))
    const started = Date.parse(kickoff) <= now.getTime()
    return {
      id: matchId(league, home, away), source: 'public', league, kickoff, venue: null,
      status: record?.ft ? 'finished' : started ? 'started' : 'scheduled',
      lineupsConfirmed: report?.lineupsConfirmed ?? false,
      teamNews: report?.teamNews ? { checked: true, at: briefing!.checkedAt, sources: report.sources } : { checked: false },
      leagueGoals: rated.goals, shortHistory: !lastSeason.size, home: h, away: a, odds, stats, h2h: meetings(played, home, away, season), detailed: true, gaps,
    }
  })
  return { matches, warnings }
}

/** Seasons to request for a given day: this one and the last, which still supplies corner averages in August. */
export const csvSeasons = (today: string) => [seasonOf(today) - 1, seasonOf(today)].map((s) => `${String(s).slice(2)}${String(s + 1).slice(2)}`)
export const openFootballSeason = (today: string) => `${seasonOf(today)}-${String(seasonOf(today) + 1).slice(2)}`
