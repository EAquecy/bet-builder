import 'server-only'
import { unstable_cache } from 'next/cache'
import bundledBriefing from '../../../../data/briefing.json'
import { dateIn } from '../dates'
import { LEAGUES, type LeagueId, type Match, type SlateResponse } from '../types'
import { parseBriefing, type Briefing } from './briefing'
import { csvSeasons, leagueSlate, openFootballSeason } from './build'
import history from './history.json'
import { DIVISION_CODES, fromCsv, fromOpenFootball, mergeRecords, type MatchRecord, type OpenFootballMatch } from './records'

const HOUR = 3600
const OPENFOOTBALL = 'https://raw.githubusercontent.com/openfootball/football.json/master'
const CODES: Record<LeagueId, string> = { epl: 'en', laliga: 'es', seriea: 'it', bundesliga: 'de', ligue1: 'fr', ligaportugal: 'pt' }
const CSV = 'https://football-data.co.uk'
const BRIEFING_URL = process.env.BRIEFING_URL ?? 'https://raw.githubusercontent.com/eaquecy/bet-builder/main/data/briefing.json'

const csvEnabled = () => process.env.FOOTBALL_DATA_CO_UK !== 'off'

async function load(url: string): Promise<Response> {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`${res.status} from ${url}`)
  return res
}

const cached = <T>(key: string[], seconds: number, get: () => Promise<T>) => unstable_cache(get, ['pitchquant-public', ...key], { revalidate: seconds })()

/** A source that fails is skipped. The others still build a page. */
async function source<T>(key: string[], seconds: number, get: () => Promise<T>): Promise<T | null> {
  try {
    return await cached(key, seconds, get)
  } catch (error) {
    console.error(`Feed ${key.join('/')} failed:`, error instanceof Error ? error.message : error)
    return null
  }
}

const past = Object.entries(history as unknown as Record<LeagueId, Record<string, [string, string, string, ...number[]][]>>).flatMap(([league, seasons]) =>
  Object.entries(seasons).flatMap(([season, rows]) =>
    rows.map(([date, home, away, h, a, hh, ha]): MatchRecord => ({
      league: league as LeagueId, season: Number(season), date, kickoff: null, home, away, ft: [h!, a!],
      ht: hh === undefined || ha === undefined ? null : [hh, ha], corners: null, xg: null, odds: null,
    })),
  ),
)

const schedule = (league: LeagueId, season: string) =>
  source(['openfootball', league, season], 6 * HOUR, async () => {
    const body = (await (await load(`${OPENFOOTBALL}/${season}/${CODES[league]}.1.json`)).json()) as { matches: OpenFootballMatch[] }
    return fromOpenFootball(league, Number(season.slice(0, 4)), body.matches)
  })

const results = (league: LeagueId, season: string) =>
  source(['csv', league, season], 12 * HOUR, async () => fromCsv(await (await load(`${CSV}/mmz4281/${season}/${DIVISION_CODES[league]}.csv`)).text()))

const upcoming = () => source(['csv', 'fixtures'], 6 * HOUR, async () => fromCsv(await (await load(`${CSV}/fixtures.csv`)).text()))

async function briefing(): Promise<Briefing | null> {
  const bundled = parseBriefing(bundledBriefing)
  const latest = await source(['briefing'], HOUR / 4, async () => parseBriefing(await (await load(BRIEFING_URL)).json()))
  return latest && (!bundled || latest.checkedAt > bundled.checkedAt) ? latest : bundled
}

export async function publicSlate(tz: string, now = new Date()): Promise<SlateResponse> {
  const today = dateIn(tz, now)
  const [news, next] = await Promise.all([briefing(), csvEnabled() ? upcoming() : null])
  const warnings: string[] = []
  const slates = await Promise.all(
    LEAGUES.map(async ({ id, name }) => {
      const [fixtures, ...csv] = await Promise.all([schedule(id, openFootballSeason(today)), ...(csvEnabled() ? csvSeasons(today).map((s) => results(id, s)) : [])])
      const records = mergeRecords(past.filter((r) => r.league === id), fixtures ?? [], ...csv.map((c) => c ?? []), (next ?? []).filter((r) => r.league === id))
      return leagueSlate(id, name, records, news, tz, now)
    }),
  )
  const newsToday = news !== null && news.matches.some((m) => dateIn(tz, m.kickoff) === today)
  if (!next && !newsToday) warnings.push('Only the Premier League has confirmed kickoff times today. Matches in the other leagues may be missing.')
  warnings.push(...slates.flatMap((s) => s.warnings))
  return { mode: 'public', matches: slates.flatMap((s) => s.matches).sort((a, b) => a.kickoff.localeCompare(b.kickoff)), warnings }
}

/** Looks the match up in the slates of the three days that are "today" somewhere. */
export async function publicMatch(id: string, now = new Date()): Promise<Match | null> {
  for (const tz of ['UTC', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
    const match = (await publicSlate(tz, now)).matches.find((m) => m.id === id)
    if (match) return match
  }
  return null
}
