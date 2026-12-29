import 'server-only'
import { unstable_cache } from 'next/cache'
import bundledBriefing from '../../../../data/briefing.json'
import { dateIn, shiftDate } from '../dates'
import { LEAGUES, type LeagueId, type Match, type SlateResponse } from '../types'
import { parseBriefing, type Briefing } from './briefing'
import { csvSeasons, leagueSlate, openFootballSeason } from './build'
import { CUPS, cupMatches, type CupMatch } from './cups'
import history from './history.json'
import { positionRates, regularPlayers, type PlayerForm } from './players'
import { DIVISION_CODES, fromCsv, fromMatchday, fromOpenFootball, matchdayExtras, matchdayOdds, matchdayPlayers, mergeRecords, seasonOf, type MatchRecord, type OpenFootballMatch } from './records'

const HOUR = 3600
const OPENFOOTBALL = 'https://raw.githubusercontent.com/openfootball/football.json/master'
/** Leagues with a current fixture list in openfootball. */
const CODES: Partial<Record<LeagueId, string>> = { epl: 'en.1', championship: 'en.2', laliga: 'es.1', seriea: 'it.1', bundesliga: 'de.1', ligue1: 'fr.1', ligaportugal: 'pt.1' }
export const CSV = 'https://football-data.co.uk'
export const MATCHDAY = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data'
const BRIEFING_URL = process.env.BRIEFING_URL ?? 'https://raw.githubusercontent.com/eaquecy/bet-builder/main/data/briefing.json'

const csvEnabled = () => process.env.FOOTBALL_DATA_CO_UK !== 'off'

export async function load(url: string): Promise<Response> {
  const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`${res.status} from ${url}`)
  return res
}

/** Raise the number when the parsed shape or the league list changes, because the host keeps this cache between releases. */
const CACHE = 'pitchquant-public-8'
const cached = <T>(key: string[], seconds: number, get: () => Promise<T>) =>
  // The daily script runs outside Next.js, where this cache does not exist.
  process.env.PITCHQUANT_SCRIPT === '1' ? get() : unstable_cache(get, [CACHE, ...key], { revalidate: seconds })()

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
    const body = (await (await load(`${OPENFOOTBALL}/${season}/${CODES[league]}.json`)).json()) as { matches: OpenFootballMatch[] }
    return fromOpenFootball(league, Number(season.slice(0, 4)), body.matches)
  })

const results = (league: LeagueId, season: string) =>
  source(['csv', league, season], 12 * HOUR, async () => fromCsv(await (await load(`${CSV}/mmz4281/${season}/${DIVISION_CODES[league]}.csv`)).text()))

export const FOLDERS: Record<LeagueId, string> = {
  epl: 'ENG_1_premier-league', championship: 'ENG_2_championship', laliga: 'ESP_1_la-liga', seriea: 'ITA_1_serie-a', bundesliga: 'GER_1_bundesliga', ligue1: 'FRA_1_ligue-1',
  ligaportugal: 'POR_1_primeira-liga', scotland: 'SCO_1_premiership', cymru: 'WAL_1_cymru-premier',
}

/** Regular starters per club. The full player file is far too large to cache, so only the summary is kept. */
const regulars = (league: LeagueId, season: string) =>
  source(['regulars', league, season], 12 * HOUR, async (): Promise<Record<string, PlayerForm[]>> => {
    const rows = matchdayPlayers(league, await (await load(`${MATCHDAY}/${FOLDERS[league]}/players_${season}.csv`)).text())
    const ordinary = positionRates(rows)
    return Object.fromEntries([...new Set(rows.map((r) => r.team))].map((team) => [team, regularPlayers(rows, team, ordinary)]))
  })

const extras = (league: LeagueId, season: string) =>
  source(['extras', league, season], 12 * HOUR, async () => matchdayExtras(league, await (await load(`${MATCHDAY}/${FOLDERS[league]}/results_${season}.csv`)).text()))

/** The Cymru Premier is covered by neither of the other two sources. */
const cymru = (season: string) =>
  source(['matchday', 'cymru', season], 6 * HOUR, async () => {
    const folder = `${MATCHDAY}/${FOLDERS.cymru}`
    const files = await Promise.all(['results', 'fixtures'].map(async (f) => (await load(`${folder}/${f}_${season}.csv`)).text()))
    const prices = matchdayOdds('cymru', await load(`${folder}/odds_fixtures_${season}.csv`).then((r) => r.text(), () => ''))
    return files.flatMap((text) => fromMatchday('cymru', text)).map((r) => ({ ...r, odds: prices[`${r.date}|${r.home}|${r.away}`] ?? null }))
  })

/** A cup's results and fixtures. Several leagues need the European files, so one request to the app loads each file once. */
function cupLoader(season: string) {
  const files = new Map<string, Promise<string | null>>()
  const file = (path: string) => {
    const known = files.get(path) ?? source(['cup', path], 12 * HOUR, async () => (await load(`${MATCHDAY}/${path}_${season}.csv`)).text())
    files.set(path, known)
    return known
  }
  return async (league: LeagueId): Promise<{ matches: CupMatch[]; complete: boolean }> => {
    const texts = await Promise.all(CUPS[league].flatMap(([folder, tag]) => ['results', 'fixtures'].map(async (kind) => ({ tag, text: await file(`${folder}/${kind}`) }))))
    return { matches: texts.flatMap(({ tag, text }) => (text === null ? [] : cupMatches(league, tag, text))), complete: texts.length > 0 && texts.every((t) => t.text !== null) }
  }
}

const upcoming = () => source(['csv', 'fixtures'], 6 * HOUR, async () => fromCsv(await (await load(`${CSV}/fixtures.csv`)).text()))

async function briefing(): Promise<Briefing | null> {
  const bundled = parseBriefing(bundledBriefing)
  const latest = await source(['briefing'], HOUR / 4, async () => parseBriefing(await (await load(BRIEFING_URL)).json()))
  return latest && (!bundled || latest.checkedAt > bundled.checkedAt) ? latest : bundled
}

/** `ahead` is 0 for today's matches and 1 for tomorrow's. */
export async function publicSlate(tz: string, now = new Date(), ahead = 0): Promise<SlateResponse> {
  const today = dateIn(tz, now)
  const day = shiftDate(today, ahead)
  const [news, next] = await Promise.all([briefing(), csvEnabled() ? upcoming() : null])
  const warnings: string[] = []
  // Clubs that were in the Premier League last season start the Championship with a stronger rating.
  const topFlight = new Set(past.filter((r) => r.league === 'epl' && r.season === seasonOf(today) - 1).flatMap((r) => [r.home, r.away]))
  const cupsOf = cupLoader(csvSeasons(today).at(-1)!)
  const slates = await Promise.all(
    LEAGUES.map(async ({ id, name }) => {
      const [fixtures, ...csv] = await Promise.all([
        id === 'cymru' ? cymru(csvSeasons(today).at(-1)!) : CODES[id] ? schedule(id, openFootballSeason(today)) : null,
        ...(csvEnabled() && DIVISION_CODES[id] ? csvSeasons(today).map((s) => results(id, s)) : []),
      ])
      const records = mergeRecords(past.filter((r) => r.league === id), fixtures ?? [], ...csv.map((c) => c ?? []), (next ?? []).filter((r) => r.league === id))
      // Neither offsides, saves nor player figures are published for the Cymru Premier.
      const [more, players] = id === 'cymru' ? [null, null] : await Promise.all([extras(id, csvSeasons(today).at(-1)!), regulars(id, csvSeasons(today).at(-1)!)])
      const cups = await cupsOf(id)
      const slate = leagueSlate(id, name, records, news, tz, now, id === 'championship' ? topFlight : undefined, more ?? [], ahead, cups.matches)
      for (const m of slate.matches) {
        if (!cups.complete) m.gaps.push(id === 'cymru' ? 'No free source lists Welsh cup matches, so they are missing from the rest days.' : 'Some cup or European results did not load, so rest days may be wrong.')
        for (const t of [m.home, m.away]) if (players?.[t.name]?.length) t.players = players[t.name]
        if (!m.home.players || !m.away.players) m.gaps.push('No player statistics for at least one side, so its player picks are left out.')
      }
      return slate
    }),
  )
  const newsToday = news !== null && news.matches.some((m) => dateIn(tz, m.kickoff) === day)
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
