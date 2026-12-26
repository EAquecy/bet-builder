import 'server-only'
import { unstable_cache } from 'next/cache'
import { dateIn, shiftDate } from '../dates'
import type { LeagueId, Match, SlateResponse } from '../types'
import {
  API_FOOTBALL_LEAGUES, ODDS_API_SPORTS, findEvent, mapCoach, mapFixture, mapH2H, mapInjuries, mapOdds, mapSchedule, ratings, trimFixture,
  type AfCoach, type AfFixture, type AfInjury, type AfLineup, type AfStandingRow, type OaEvent,
} from './map'

const MINUTE = 60
const HOUR = 60 * MINUTE
const INJURY_NOTE = 'Injuries could not be loaded.'

export class ProviderError extends Error {}

export const liveConfigured = () => Boolean(process.env.API_FOOTBALL_KEY)

async function apiFootball<T>(path: string, params: Record<string, string | number>): Promise<T[]> {
  const url = new URL(`https://v3.football.api-sports.io/${path}`)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v))
  const res = await fetch(url, { headers: { 'x-apisports-key': process.env.API_FOOTBALL_KEY! }, cache: 'no-store', signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new ProviderError(`API-Football answered ${res.status} for /${path}.`)
  const body = (await res.json()) as { errors?: unknown; response?: T[] }
  // The provider reports quota and plan problems with status 200 and an errors object.
  const errors = body.errors && typeof body.errors === 'object' ? Object.values(body.errors) : []
  if (errors.length) throw new ProviderError(`API-Football: ${errors.join(' ')}`)
  return body.response ?? []
}

const cached = <T>(key: string[], seconds: number, load: () => Promise<T>) => unstable_cache(load, ['pitchquant', ...key], { revalidate: seconds })()

const fixturesOn = (utcDate: string) =>
  cached(['fixtures', utcDate], 30 * MINUTE, async () =>
    (await apiFootball<AfFixture>('fixtures', { date: utcDate })).filter((f) => f.league.id in API_FOOTBALL_LEAGUES).map(trimFixture),
  )

const standings = (league: number, season: number) =>
  cached(['standings', String(league), String(season)], 12 * HOUR, async () => {
    const res = await apiFootball<{ league: { standings: AfStandingRow[][] } }>('standings', { league, season })
    return res[0]?.league.standings.flat() ?? []
  })

const oddsSeconds = () => Math.max(5 * MINUTE, Number(process.env.ODDS_REFRESH_SECONDS) || 3 * HOUR)

const oddsFor = (league: LeagueId) =>
  cached(['odds', league], oddsSeconds(), async () => {
    const url = new URL(`https://api.the-odds-api.com/v4/sports/${ODDS_API_SPORTS[league]}/odds`)
    url.search = new URLSearchParams({ apiKey: process.env.ODDS_API_KEY!, regions: 'eu', markets: 'h2h,totals', oddsFormat: 'decimal' }).toString()
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    if (!res.ok) throw new ProviderError(`The Odds API answered ${res.status}.`)
    return (await res.json()) as OaEvent[]
  })

/** A failure here costs some detail, not the whole page, so it is recorded instead of thrown. */
async function optional<T>(load: Promise<T>, fallback: T, note: string, notes: string[]): Promise<T> {
  try {
    return await load
  } catch (error) {
    console.error(note, error instanceof Error ? error.message : error)
    if (!notes.includes(note)) notes.push(note)
    return fallback
  }
}

async function assemble(fixtures: AfFixture[], warnings: string[]): Promise<Match[]> {
  const leagues = [...new Set(fixtures.map((f) => f.league.id))]
  const context = new Map(
    await Promise.all(
      leagues.map(async (id) => {
        const league = API_FOOTBALL_LEAGUES[id]!
        const season = fixtures.find((f) => f.league.id === id)!.league.season
        const [table, events] = await Promise.all([
          optional(standings(id, season), [], 'Some league tables could not be loaded.', warnings),
          process.env.ODDS_API_KEY ? optional(oddsFor(league), [], 'Some bookmaker prices could not be loaded.', warnings) : [],
        ])
        return [id, { table: ratings(table), events }] as const
      }),
    ),
  )
  if (!process.env.ODDS_API_KEY) warnings.push('ODDS_API_KEY is not set, so matches have no prices.')
  return fixtures.flatMap((f) => {
    const { table, events } = context.get(f.league.id)!
    const event = findEvent(f, events)
    return mapFixture(f, table, event && mapOdds(event)) ?? []
  })
}

export async function liveSlate(tz: string): Promise<SlateResponse> {
  const today = dateIn(tz)
  // A local day can spill into the UTC day either side. Fixture lists are cached per UTC day.
  const days = [shiftDate(today, -1), today, shiftDate(today, 1)]
  const fixtures = (await Promise.all(days.map(fixturesOn))).flat().filter((f) => dateIn(tz, f.fixture.date) === today)
  const warnings: string[] = []
  const matches = await assemble(fixtures, warnings)
  return { mode: 'live', matches: matches.sort((a, b) => a.kickoff.localeCompare(b.kickoff)), warnings }
}

export async function liveMatch(id: string): Promise<Match | null> {
  const fixtureId = Number(/^af-(\d+)$/.exec(id)?.[1])
  if (!fixtureId) return null
  // Only matches near today are served, so arbitrary ids cannot spend the provider quota.
  const utc = dateIn('UTC')
  const near = (await Promise.all([utc, shiftDate(utc, -1), shiftDate(utc, 1)].map(fixturesOn))).flat()
  const fixture = near.find((f) => f.fixture.id === fixtureId)
  if (!fixture) return null
  const notes: string[] = []
  const [base] = await assemble([fixture], notes)
  if (!base) return null

  const { home, away } = fixture.teams
  const get = <T,>(path: string, params: Record<string, string | number>, seconds: number, note: string) =>
    optional(cached([path, JSON.stringify(params)], seconds, () => apiFootball<T>(path, params)), [] as T[], note, notes)
  const schedule = async (team: number) => {
    const note = 'The schedule could not be loaded.'
    const rows = await Promise.all([
      get<AfFixture>('fixtures', { team, last: 3 }, 6 * HOUR, note),
      get<AfFixture>('fixtures', { team, next: 4 }, 6 * HOUR, note),
    ])
    return mapSchedule(rows.flat(), team, fixture.fixture.date)
  }
  const [injuries, h2h, lineups, homeCoaches, awayCoaches, homeSchedule, awaySchedule] = await Promise.all([
    get<AfInjury>('injuries', { fixture: fixtureId }, 4 * HOUR, INJURY_NOTE),
    get<AfFixture>('fixtures/headtohead', { h2h: `${home.id}-${away.id}` }, 24 * HOUR, 'Head-to-head results could not be loaded.'),
    get<AfLineup>('fixtures/lineups', { fixture: fixtureId }, 10 * MINUTE, 'Lineups could not be loaded.'),
    get<AfCoach>('coachs', { team: home.id }, 24 * HOUR, 'Coaches could not be loaded.'),
    get<AfCoach>('coachs', { team: away.id }, 24 * HOUR, 'Coaches could not be loaded.'),
    schedule(home.id),
    schedule(away.id),
  ])
  const formation = (team: number) => lineups.find((l) => l.team.id === team)?.formation ?? null
  return {
    ...base,
    lineupsConfirmed: lineups.length === 2,
    teamNews: { checked: !notes.includes(INJURY_NOTE) },
    home: { ...base.home, ...homeSchedule, coach: mapCoach(homeCoaches, home.id, formation(home.id)), absences: mapInjuries(injuries, home.id) },
    away: { ...base.away, ...awaySchedule, coach: mapCoach(awayCoaches, away.id, formation(away.id)), absences: mapInjuries(injuries, away.id) },
    h2h: mapH2H(h2h, fixture.league.season),
    detailed: true,
    gaps: [...base.gaps, ...notes],
  }
}
