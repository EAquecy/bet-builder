import 'server-only'
import { unstable_cache } from 'next/cache'
import bundledBriefing from '../../../../data/briefing.json'
import offers from '../../../../data/sportybet.json'
import { dateIn, shiftDate } from '../dates'
import { LEAGUES, type LeagueId, type LineupsById, type LiveScores, type Match, type SlateResponse } from '../types'
import { parseBriefing, type Briefing } from './briefing'
import { NO_NEWS, csvSeasons, leagueSlate, matchId, openFootballSeason } from './build'
import { BSD_CUPS, bsdCup, addMissing, bsdEvents, leagueNumber, liveDetail, onTime, standingsBefore, teamSheet, withDates, type BsdEvent, type RawMatchFiles, type RawStandings } from './bsd'
import { CUPS, cupMatches, type CupMatch } from './cups'
import history from './history.json'
import { withOffer, type OfferDay } from './offered'
import { refereeRecord, withReferees, type RefereeLog } from './referees'
import { positionRates, regularPlayers, type PlayerForm } from './players'
import { DIVISION_CODES, fromCsv, fromMatchday, fromOpenFootball, matchdayExtras, matchdayOdds, matchdayPlayers, mergeRecords, seasonOf, type MatchRecord, type OpenFootballMatch } from './records'

const HOUR = 3600
const OPENFOOTBALL = 'https://raw.githubusercontent.com/openfootball/football.json/master'
/** Leagues with a current fixture list in openfootball. */
const CODES: Partial<Record<LeagueId, string>> = { epl: 'en.1', championship: 'en.2', laliga: 'es.1', seriea: 'it.1', bundesliga: 'de.1', ligue1: 'fr.1', ligaportugal: 'pt.1', eredivisie: 'nl.1' }
export const CSV = 'https://football-data.co.uk'
export const MATCHDAY = 'https://raw.githubusercontent.com/oladeeayo/open-matchday/master/data'
const BRIEFING_URL = process.env.BRIEFING_URL ?? 'https://raw.githubusercontent.com/eaquecy/bet-builder/main/data/briefing.json'

const csvEnabled = () => process.env.FOOTBALL_DATA_CO_UK !== 'off'

export async function load(url: string, headers?: Record<string, string>): Promise<Response> {
  const res = await fetch(url, { cache: 'no-store', headers, signal: AbortSignal.timeout(10_000) })
  if (!res.ok) throw new Error(`${res.status} from ${url}`)
  return res
}

/** Raise the number when the parsed shape or the league list changes, because the host keeps this cache between releases. */
const CACHE = 'pitchquant-public-14'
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
  ligaportugal: 'POR_1_primeira-liga', eredivisie: 'NED_1_eredivisie', superlig: 'TUR_1_super-lig', scotland: 'SCO_1_premiership', cymru: 'WAL_1_cymru-premier',
}

/** Regular starters per club. The full player file is far too large to cache, so only the summary is kept. */
const regulars = (league: LeagueId, season: string) =>
  source(['regulars', league, season], 12 * HOUR, async (): Promise<Record<string, PlayerForm[]>> => {
    const rows = matchdayPlayers(league, await (await load(`${MATCHDAY}/${FOLDERS[league]}/players_${season}.csv`)).text())
    const ordinary = positionRates(rows)
    return Object.fromEntries([...new Set(rows.map((r) => r.team))].map((team) => [team, regularPlayers(rows, team, ordinary)]))
  })

const extras = (league: LeagueId, season: string) =>
  source(['extras', league, season], 12 * HOUR, async () => {
    const text = async (file: string) => (await load(`${MATCHDAY}/${FOLDERS[league]}/${file}_${season}.csv`)).text()
    return matchdayExtras(league, ...(await Promise.all([text('results'), text('goals').catch(() => '')])))
  })

/** The Cymru Premier is covered by neither of the other two sources. */
const cymru = (season: string) =>
  source(['matchday', 'cymru', season], 6 * HOUR, async () => {
    const folder = `${MATCHDAY}/${FOLDERS.cymru}`
    const files = await Promise.all(['results', 'fixtures'].map(async (f) => (await load(`${folder}/${f}_${season}.csv`)).text()))
    const prices = matchdayOdds('cymru', await load(`${folder}/odds_fixtures_${season}.csv`).then((r) => r.text(), () => ''))
    return files.flatMap((text) => fromMatchday('cymru', text)).map((r) => ({ ...r, odds: prices[`${r.date}|${r.home}|${r.away}`] ?? null }))
  })

/** A cup's results and fixtures. Several leagues need the European files, so one request to the app loads each file once. */
function cupLoader(season: string, today: string) {
  const files = new Map<string, Promise<string | null>>()
  const file = (path: string) => {
    const known = files.get(path) ?? source(['cup', path], 12 * HOUR, async () => (await load(`${MATCHDAY}/${path}_${season}.csv`)).text())
    files.set(path, known)
    return known
  }
  return async (league: LeagueId): Promise<{ matches: CupMatch[]; complete: boolean }> => {
    const listed = BSD_CUPS[league]
    const [more, ...texts] = await Promise.all([listed && bsdEnabled() ? bsdCupDays(league, listed, today) : [], ...CUPS[league].flatMap(([folder, tag]) => ['results', 'fixtures'].map(async (kind) => ({ tag, text: await file(`${folder}/${kind}`) })))])
    return { matches: texts.flatMap(({ tag, text }) => (text === null ? [] : cupMatches(league, tag, text))).concat(more ?? []), complete: texts.length > 0 && texts.every((t) => t.text !== null) && more !== null && !(listed && !bsdEnabled()) }
  }
}

const BSD = 'https://sports.bzzoiro.com/api/v2'
/** The live app sends its own key. Where the daily tasks run, the network adds one. `BSD=on` tries that on a local server. */
const bsdEnabled = () => Boolean(process.env.BSD_API_KEY) || process.env.PITCHQUANT_SCRIPT === '1' || process.env.BSD === 'on'
async function bsd<T>(path: string): Promise<T> {
  const key = process.env.BSD_API_KEY?.trim()
  const get = () => load(`${BSD}${path}`, key ? { Authorization: `Token ${key.replace(/^Token\s+/i, '')}` } : undefined)
  // A full matchday asks for many lineups at once, and some of those requests fail the first time.
  const res = await get().catch(async () => {
    await new Promise((done) => setTimeout(done, 500 + Math.random() * 1500))
    return get()
  })
  return (await res.json()) as T
}

/** Every match on these UTC days in the leagues it covers. One request serves all leagues, which matters because 7,500 a day are free. */
export const bsdDays = (from: string, to: string, seconds = 60): Promise<BsdEvent[] | null> =>
  bsdEnabled() ? source(['bsd', 'events', from, to, String(seconds)], seconds, async () => {
    const out: BsdEvent[] = []
    for (let offset = 0; offset < 2000; offset += 200) {
      const page = await bsd<Parameters<typeof bsdEvents>[0] & { next: string | null }>(`/events/?date_from=${from}&date_to=${to}&limit=200&offset=${offset}`)
      out.push(...bsdEvents(page))
      if (!page.next) break
    }
    return out
  }) : Promise.resolve(null)

/** What decides the picks of a finished match. Only the daily tasks ask for this. */
export async function bsdMatch(event: number): Promise<RawMatchFiles> {
  const [stats, incidents, players, lineups] = await Promise.all(['stats', 'incidents', 'player-stats', 'lineups'].map((part) => bsd(`/events/${event}/${part}/`)))
  return { stats, incidents, players, lineups } as RawMatchFiles
}

const NEAR = 2 * HOUR * 1000
/**
 * Lineups come out in the last 75 minutes, so a match is checked every three minutes from two hours before kickoff until half an hour after.
 * The time is part of the key then, because this cache would otherwise hand out one old copy before it looks again.
 */
const sheet = (event: number, left: number, now: Date) => {
  const near = left < NEAR && left > -NEAR / 4
  const when = near ? `near-${Math.floor(now.getTime() / 180_000)}` : left <= 0 ? 'after' : 'far'
  return source(['bsd', 'sheets', String(event), when], near ? HOUR / 12 : 3 * HOUR, async () => ({ ...teamSheet(await bsd(`/events/${event}/lineups/`)), at: new Date().toISOString() }))
}

/** Adds injuries and announced lineups. The injury list keeps changing after kickoff, so from then on only the lineup is used. */
async function addSheets(matches: readonly Match[], events: readonly BsdEvent[], now: Date) {
  await Promise.all(matches.map(async (m) => {
    const event = findEvent(events, m)
    const left = Date.parse(m.kickoff) - now.getTime()
    if (!event || event.state === 'off' || left < -2 * NEAR) return
    const found = await sheet(event.event, left, now)
    if (!found) return
    if (found.lineups) {
      m.lineups = found.lineups
      m.lineupsConfirmed = true
    }
    if (left <= 0) return
    if (!found.lineups && found.likely) m.likely = found.likely
    for (const side of ['home', 'away'] as const) m[side].absences = addMissing(m[side].absences, found.missing[side], (m[side].players ?? []).map((p) => p.name))
    m.teamNews = { checked: true, at: found.at, sources: [...(m.teamNews.sources ?? []), 'https://sports.bzzoiro.com'] }
    m.gaps = m.gaps.filter((g) => g !== NO_NEWS)
  }))
}

/** Lineups announced so far for matches that start within two hours or can still be in play. */
export async function publicLineups(now = new Date()): Promise<LineupsById> {
  const day = now.toISOString().slice(0, 10)
  const events = await bsdDays(shiftDate(day, -1), shiftDate(day, 1), HOUR)
  const sheets = await Promise.all((events ?? []).map(async (e) => {
    const left = Date.parse(e.kickoff) - now.getTime()
    if (e.state === 'off' || left > NEAR || left < -2 * NEAR) return []
    const found = await sheet(e.event, left, now)
    return found?.lineups ? [[matchId(e.league, e.home, e.away), found.lineups] as const] : []
  }))
  return Object.fromEntries(sheets.flat())
}

/** Scores of today's matches, and of last night's while they can still be running. */
export async function publicLive(now = new Date()): Promise<LiveScores> {
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
  const events = await bsdDays(day(now.getTime() - 4 * HOUR * 1000), day(now.getTime()))
  const recent = (events ?? []).filter((e) => e.state !== 'before')
  const seconds = refresh((events ?? []).length)
  const details = await Promise.all(recent.map((e) => (e.score && now.getTime() - Date.parse(e.kickoff) < 4 * HOUR * 1000 ? detail(e.event, e.score, e.state === 'finished' ? HOUR / 4 : seconds, now) : null)))
  return Object.fromEntries(recent.map(({ league, home, away, kickoff, state, score, minute, ht, firstHalf }, i) => [matchId(league, home, away), { kickoff, state, score, minute, ht, firstHalf, ...(details[i] ? { detail: details[i] } : {}) }]))
}

/** Live figures take two requests per match each time. The busier the day, the longer the wait, so that they never use much more than half of the 7,500 free ones. */
const refresh = (matches: number) => Math.max(1, Math.ceil((matches * 115 * 2) / 4000)) * 60
/** Shared by everyone who is watching. The time is part of the key, because the cache would otherwise hand out one old copy first. */
const detail = (event: number, score: [number, number], seconds: number, now: Date) =>
  source(['bsd', 'detail', String(event), score.join(':'), `${seconds}-${Math.floor(now.getTime() / 1000 / seconds)}`], HOUR, async () => {
    const [stats, incidents] = await Promise.all([bsd<RawMatchFiles['stats']>(`/events/${event}/stats/`), bsd<RawMatchFiles['incidents']>(`/events/${event}/incidents/`)])
    return liveDetail({ stats, incidents }, score, new Date())
  })

/** The table before `day`. The table and the day's scores are read together, so that both are from the same moment. */
const standings = (league: LeagueId, day: string) => {
  const number = leagueNumber(league)
  return number && bsdEnabled() ? source(['bsd', 'standings', league, day], HOUR, async () => {
    const [raw, events] = await Promise.all([bsd<RawStandings>(`/leagues/${number}/standings/`), bsd<Parameters<typeof bsdEvents>[0]>(`/events/?league_id=${number}&date_from=${day}&date_to=${shiftDate(day, 1)}&limit=200`)])
    return standingsBefore(raw, bsdEvents(events), league, day)
  }) : null
}

export const findEvent = (events: readonly BsdEvent[], m: { league: LeagueId; home: { name: string }; away: { name: string }; kickoff: string }) =>
  events.find((e) => e.league === m.league && e.home === m.home.name && e.away === m.away.name && Math.abs(Date.parse(e.kickoff) - Date.parse(m.kickoff)) < 24 * HOUR * 1000)

/** Only the matches around the day are needed: the last one decides the rest days and the next one may matter. */
const bsdCupDays = (league: LeagueId, number: number, day: string) =>
  source(['bsd', 'cup', league, day], 12 * HOUR, async () => bsdCup(await bsd<Parameters<typeof bsdCup>[0]>(`/events/?league_id=${number}&date_from=${shiftDate(day, -30)}&date_to=${shiftDate(day, 30)}&limit=200`), league))

/** Who refereed each finished match of a season. Last season's no longer change. */
export const refereeLog = (league: LeagueId, season: number, current: boolean) =>
  source(['bsd', 'referees', league, String(season)], current ? 12 * HOUR : 30 * 24 * HOUR, async (): Promise<RefereeLog[]> => {
    const out: RefereeLog[] = []
    for (let offset = 0; offset < 2000; offset += 200) {
      const page = await bsd<Parameters<typeof bsdEvents>[0] & { next: string | null }>(`/events/?league_id=${leagueNumber(league)}&date_from=${season}-07-01&date_to=${season + 1}-06-30&limit=200&offset=${offset}`)
      out.push(...bsdEvents(page).flatMap((e) => (e.state === 'finished' && e.referee ? [{ date: e.kickoff.slice(0, 10), home: e.home, away: e.away, referee: e.referee }] : [])))
      if (!page.next) break
    }
    return out
  })

const refereeName = (id: number) => source(['bsd', 'referee', String(id)], 30 * 24 * HOUR, async () => (await bsd<{ name: string }>(`/referees/${id}/`)).name)

/** Leagues that share their referees. */
const SHARED: Partial<Record<LeagueId, LeagueId[]>> = { epl: ['epl', 'championship'], championship: ['epl', 'championship'] }

/** Names the referee and moves the expected bookings by how strict they have been. Fouls are only shown, because moving those did not improve the picks. */
async function addReferees(matches: readonly Match[], events: readonly BsdEvent[], records: ReadonlyMap<LeagueId, readonly MatchRecord[]>, today: string) {
  const named = matches.flatMap((m) => { const id = findEvent(events, m)?.referee; return id ? [{ m, id }] : [] })
  const season = seasonOf(today)
  const leagues = [...new Set(named.flatMap(({ m }) => SHARED[m.league] ?? [m.league]))]
  const rows = new Map(await Promise.all(leagues.map(async (league) => {
    const logs = await Promise.all([refereeLog(league, season - 1, false), refereeLog(league, season, true)])
    const played = (records.get(league) ?? []).filter((r) => r.stats && r.date < today).sort((a, b) => a.date.localeCompare(b.date))
    // Without the whole list, a referee's record would be from some of their matches only.
    return [league, logs.every((l) => l !== null) ? withReferees(played.map((r) => ({ ...r, stats: r.stats ?? null })), logs.flatMap((l) => l ?? [])) : null] as const
  })))
  await Promise.all(named.map(async ({ m, id }) => {
    const name = await refereeName(id)
    const own = (SHARED[m.league] ?? [m.league]).map((l) => rows.get(l) ?? null)
    if (!name || own.some((r) => r === null)) return
    const record = refereeRecord(own.flatMap((r) => (r ? [r] : [])), id)
    m.referee = { name, record }
    const cards = m.stats?.cards
    if (cards && record) m.stats = { ...m.stats, cards: { ...cards, home: cards.home * record.strictness, away: cards.away * record.strictness } }
  }))
}

const upcoming = () => source(['csv', 'fixtures'], 6 * HOUR, async () => fromCsv(await (await load(`${CSV}/fixtures.csv`)).text()))

async function briefing(): Promise<Briefing | null> {
  const bundled = parseBriefing(bundledBriefing)
  const latest = await source(['briefing'], HOUR / 4, async () => parseBriefing(await (await load(BRIEFING_URL)).json()))
  return latest && (!bundled || latest.checkedAt > bundled.checkedAt) ? latest : bundled
}

/** `ahead` is 0 for today's matches and 1 for tomorrow's. `listed` leaves out what SportyBet offers, for the script that reads its list. */
export async function publicSlate(tz: string, now = new Date(), ahead = 0, listed = true): Promise<SlateResponse> {
  const today = dateIn(tz, now)
  const day = shiftDate(today, ahead)
  const [told, next, events, coming] = await Promise.all([briefing(), csvEnabled() ? upcoming() : null, bsdDays(shiftDate(day, -1), shiftDate(day, 1), HOUR), bsdDays(shiftDate(day, 1), shiftDate(day, 9), 6 * HOUR)])
  const news = told && { ...told, matches: told.matches.map((m) => onTime(events ?? [], m.league, m)) }
  const warnings: string[] = []
  // Clubs that were in the Premier League last season start the Championship with a stronger rating.
  const topFlight = new Set(past.filter((r) => r.league === 'epl' && r.season === seasonOf(today) - 1).flatMap((r) => [r.home, r.away]))
  const cupsOf = cupLoader(csvSeasons(today).at(-1)!, day)
  const played = new Map<LeagueId, MatchRecord[]>()
  const slates = await Promise.all(
    LEAGUES.map(async ({ id, name }) => {
      const [fixtures, ...csv] = await Promise.all([
        id === 'cymru' ? cymru(csvSeasons(today).at(-1)!) : CODES[id] ? schedule(id, openFootballSeason(today)) : null,
        ...(csvEnabled() && DIVISION_CODES[id] ? csvSeasons(today).map((s) => results(id, s)) : []),
      ])
      const records = withDates([...(events ?? []).filter((e) => e.kickoff.slice(0, 10) === day), ...(coming ?? [])], id, mergeRecords(past.filter((r) => r.league === id), fixtures ?? [], ...csv.map((c) => c ?? []), (next ?? []).filter((r) => r.league === id))).map((r) => onTime(events ?? [], id, r))
      played.set(id, records)
      // Neither offsides, saves nor player figures are published for the Cymru Premier.
      const [more, players] = id === 'cymru' ? [null, null] : await Promise.all([extras(id, csvSeasons(today).at(-1)!), regulars(id, csvSeasons(today).at(-1)!)])
      const cups = await cupsOf(id)
      const slate = leagueSlate(id, name, records, news, tz, now, id === 'championship' ? topFlight : undefined, more ?? [], ahead, cups.matches)
      const table = slate.matches.length ? await standings(id, day) : null
      const place = (name: string) => (table ? table.rows.findIndex((r) => r.team === name) + 1 || undefined : undefined)
      for (const m of slate.matches) {
        if (table) {
          m.standings = table
          for (const t of [m.home, m.away]) {
            t.position = place(t.name) ?? t.position
            t.next = t.next.map((n) => (n.tag === 'League' ? { ...n, position: place(n.label.replace(/ \([HA]\)$/, '')) ?? n.position } : n))
          }
        }
        if (!cups.complete) m.gaps.push(id === 'cymru' ? 'No free source lists Welsh cup matches, so they are missing from the rest days.' : 'Some cup or European results did not load, so rest days may be wrong.')
        for (const t of [m.home, m.away]) if (players?.[t.name]?.length) t.players = players[t.name]
        if (!m.home.players || !m.away.players) m.gaps.push('No player statistics for at least one side, so its player picks are left out.')
      }
      return slate
    }),
  )
  if (events) {
    const matches = slates.flatMap((s) => s.matches)
    await Promise.all([addSheets(matches, events, now), addReferees(matches, events, played, today)])
  }
  const newsToday = news !== null && news.matches.some((m) => dateIn(tz, m.kickoff) === day)
  if (!next && !newsToday) warnings.push('Only the Premier League has confirmed kickoff times today. Matches in the other leagues may be missing.')
  warnings.push(...slates.flatMap((s) => s.warnings))
  return { mode: 'public', matches: slates.flatMap((s) => s.matches).map((m) => (listed ? withOffer(m, offers as OfferDay) : m)).sort((a, b) => a.kickoff.localeCompare(b.kickoff)), warnings }
}

/** Looks the match up in the slates of the three days that are "today" somewhere. */
export async function publicMatch(id: string, now = new Date()): Promise<Match | null> {
  for (const tz of ['UTC', 'Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
    const match = (await publicSlate(tz, now)).matches.find((m) => m.id === id)
    if (match) return match
  }
  return null
}
