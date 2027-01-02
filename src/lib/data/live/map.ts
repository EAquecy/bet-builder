/** Pure translation from provider payloads to PitchQuant types. No network access here. */
import { findCoach } from '../coaches'
import type { Absence, Coach, FixtureTag, Formation, H2HMeeting, LeagueId, Match, MatchOdds, OverUnder, QuoteSet, ScheduleEntry, TeamContext } from '../types'

export const API_FOOTBALL_LEAGUES: Record<number, LeagueId> = { 39: 'epl', 40: 'championship', 140: 'laliga', 135: 'seriea', 78: 'bundesliga', 61: 'ligue1', 94: 'ligaportugal', 88: 'eredivisie', 203: 'superlig', 179: 'scotland', 110: 'cymru' }

export const ODDS_API_SPORTS: Partial<Record<LeagueId, string>> = {
  epl: 'soccer_epl',
  championship: 'soccer_efl_champ',
  laliga: 'soccer_spain_la_liga',
  seriea: 'soccer_italy_serie_a',
  bundesliga: 'soccer_germany_bundesliga',
  ligue1: 'soccer_france_ligue_one',
  ligaportugal: 'soccer_portugal_primeira_liga',
  eredivisie: 'soccer_netherlands_eredivisie',
  superlig: 'soccer_turkey_super_league',
  scotland: 'soccer_spl',
}

// ---- API-Football ----

export interface AfFixture {
  fixture: { id: number; date: string; status: { short: string }; venue: { name: string | null } | null }
  league: { id: number; name: string; season: number }
  teams: { home: { id: number; name: string }; away: { id: number; name: string } }
  goals: { home: number | null; away: number | null }
}
export interface AfStandingRow {
  rank: number
  team: { id: number; name: string }
  all: { played: number; goals: { for: number; against: number } }
}
export interface AfInjury {
  player: { name: string; type: string; reason: string | null }
  team: { id: number }
}
export interface AfCoach {
  name: string
  career: { team: { id: number | null }; start: string | null; end: string | null }[]
}
export interface AfLineup {
  team: { id: number }
  formation: string | null
}

/** Drops the fields the app does not use, so cached payloads stay small. */
export const trimFixture = (f: AfFixture): AfFixture => ({
  fixture: { id: f.fixture.id, date: f.fixture.date, status: { short: f.fixture.status.short }, venue: f.fixture.venue && { name: f.fixture.venue.name } },
  league: { id: f.league.id, name: f.league.name, season: f.league.season },
  teams: { home: { id: f.teams.home.id, name: f.teams.home.name }, away: { id: f.teams.away.id, name: f.teams.away.name } },
  goals: f.goals,
})

export function mapStatus(short: string): Match['status'] {
  if (['NS', 'TBD'].includes(short)) return 'scheduled'
  if (['FT', 'AET', 'PEN'].includes(short)) return 'finished'
  if (['PST', 'CANC', 'ABD', 'AWD', 'WO'].includes(short)) return 'postponed'
  return 'started'
}

/** Matches of league-average scoring added to each record, so early-season ratings are not extreme. */
const PRIOR_MATCHES = 6

export interface Rating {
  attack: number
  defence: number
  position: number
}

export function ratings(rows: readonly AfStandingRow[]): Map<number, Rating> {
  const played = rows.reduce((a, r) => a + r.all.played, 0)
  const average = played ? rows.reduce((a, r) => a + r.all.goals.for, 0) / played : 1.35
  const rate = (goals: number, n: number) => (goals + PRIOR_MATCHES * average) / (n + PRIOR_MATCHES) / average
  return new Map(
    rows.map((r) => [r.team.id, { attack: rate(r.all.goals.for, r.all.played), defence: rate(r.all.goals.against, r.all.played), position: r.rank }]),
  )
}

export function mapFixture(f: AfFixture, table: Map<number, Rating>, odds: MatchOdds | null): Match | null {
  const league = API_FOOTBALL_LEAGUES[f.league.id]
  if (!league) return null
  const team = (t: { id: number; name: string }): TeamContext => {
    const r = table.get(t.id)
    return {
      id: String(t.id), name: t.name, short: t.name, position: r?.position ?? null, coach: null,
      attack: r?.attack ?? 1, defence: r?.defence ?? 1, corners: null, continuity: null,
      signings: [], absences: [], previous: null, next: [],
    }
  }
  const gaps = ['Corner averages are not in the feed, so corner lines use league averages.', 'Squad continuity and new-signing data are not in the feed.']
  if (!table.has(f.teams.home.id) || !table.has(f.teams.away.id)) gaps.push('League table unavailable, so both sides are rated as average.')
  if (!odds) gaps.push('No bookmaker prices found for this match.')
  return {
    id: `af-${f.fixture.id}`, source: 'live', league, kickoff: f.fixture.date, status: mapStatus(f.fixture.status.short),
    venue: f.fixture.venue?.name ?? null, lineupsConfirmed: false, teamNews: { checked: false }, leagueGoals: { home: 1.52, away: 1.22 }, home: team(f.teams.home), away: team(f.teams.away),
    odds, h2h: [], detailed: false, gaps,
  }
}

export function mapInjuries(rows: readonly AfInjury[], teamId: number): Absence[] {
  const seen = new Set<string>()
  return rows.flatMap((r) => {
    if (r.team.id !== teamId || seen.has(r.player.name)) return []
    seen.add(r.player.name)
    return [{
      player: r.player.name, position: null, status: /question|doubt/i.test(r.player.type) ? 'doubtful' as const : 'out' as const,
      reason: r.player.reason ?? 'Not stated', severity: 'Unrated' as const,
    }]
  })
}

const FORMATIONS: Record<string, Formation> = {
  '4-3-3': '4-3-3', '4-1-4-1': '4-3-3', '4-2-3-1': '4-2-3-1', '4-2-2-2': '4-2-2-2', '4-4-2': '4-4-2', '4-4-1-1': '4-4-2',
  '3-4-2-1': '3-4-2-1', '3-4-3': '3-4-2-1', '3-5-2': '3-5-2', '3-1-4-2': '3-5-2', '5-3-2': '5-3-2', '5-4-1': '5-3-2',
}

export function mapCoach(rows: readonly AfCoach[], teamId: number, lineupFormation: string | null): Coach | null {
  const spells = rows.flatMap((c) =>
    c.career.filter((s) => s.team.id === teamId && s.end === null).map((s) => ({ name: c.name, start: s.start ?? '' })),
  )
  const current = spells.sort((a, b) => b.start.localeCompare(a.start))[0]
  if (!current) return null
  const formation = lineupFormation ? FORMATIONS[lineupFormation] : undefined
  const known = findCoach(current.name)
  if (known) return { ...known, formation: formation ?? known.formation }
  return { name: current.name, formation: null, styles: [], record: 'No style profile is held for this coach yet.' }
}

function fixtureTag(f: AfFixture): FixtureTag {
  if (f.league.id === 2) return 'Champions League'
  if (f.league.id === 3) return 'Europa League'
  if (f.league.id === 848) return 'Conference League'
  return /cup|copa|coppa|coupe|pokal|ta[çc]a/i.test(f.league.name) ? 'Cup' : 'League'
}

export function mapSchedule(rows: readonly AfFixture[], teamId: number, kickoff: string): Pick<TeamContext, 'previous' | 'next'> {
  const at = Date.parse(kickoff)
  const entries = rows
    .filter((f) => mapStatus(f.fixture.status.short) !== 'postponed')
    .map((f) => {
      const home = f.teams.home.id === teamId
      const [us, them] = home ? [f.goals.home, f.goals.away] : [f.goals.away, f.goals.home]
      const done = mapStatus(f.fixture.status.short) === 'finished' && us !== null && them !== null
      const entry: ScheduleEntry = {
        label: `${home ? f.teams.away.name : f.teams.home.name} (${home ? 'H' : 'A'})`,
        tag: fixtureTag(f),
        days: Math.round((Date.parse(f.fixture.date) - at) / 86_400_000),
        ...(done ? { result: `${us > them ? 'W' : us < them ? 'L' : 'D'} ${us}-${them}` } : {}),
      }
      return { entry, time: Date.parse(f.fixture.date) }
    })
    .sort((a, b) => a.time - b.time)
  const hour = 3_600_000
  return {
    previous: entries.filter((e) => e.time < at - hour).at(-1)?.entry ?? null,
    next: entries.filter((e) => e.time > at + hour).slice(0, 2).map((e) => e.entry),
  }
}

export function mapH2H(rows: readonly AfFixture[], season: number): H2HMeeting[] {
  return rows
    .filter((f) => f.league.season >= season - 3 && mapStatus(f.fixture.status.short) === 'finished' && f.goals.home !== null && f.goals.away !== null)
    .sort((a, b) => b.fixture.date.localeCompare(a.fixture.date))
    .map((f) => ({
      season: `${f.league.season}-${String(f.league.season + 1).slice(2)}`, homeTeamId: String(f.teams.home.id),
      homeGoals: f.goals.home!, awayGoals: f.goals.away!, homeXg: null, awayXg: null,
    }))
}

// ---- The Odds API ----

export interface OaEvent {
  commence_time: string
  home_team: string
  away_team: string
  bookmakers: { key: string; title: string; markets: { key: string; outcomes: { name: string; price: number; point?: number }[] }[] }[]
}

const ALIASES: Record<string, string> = {
  wolves: 'wolverhampton wanderers', 'bayern munchen': 'bayern munich', spurs: 'tottenham hotspur', psg: 'paris saint germain',
  internazionale: 'inter milan', inter: 'inter milan', 'athletic club': 'athletic bilbao', 'sporting cp': 'sporting lisbon', milan: 'ac milan',
}
const FILLER = new Set(['fc', 'cf', 'afc', 'sc', 'ac', 'as', 'cd', 'rc', 'ssc', 'us', 'sl', 'club', 'de', 'and', '1'])

export function teamTokens(name: string): Set<string> {
  let s = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim()
  s = ALIASES[s] ?? s
  const words = s.split(' ')
  const kept = words.filter((w) => !FILLER.has(w))
  return new Set(kept.length ? kept : words)
}

function similarity(a: string, b: string): number {
  const [x, y] = [teamTokens(a), teamTokens(b)]
  return [...x].filter((w) => y.has(w)).length / Math.min(x.size, y.size)
}

/** Both names must share a word and the kickoffs must be within three hours; the closest pair wins. */
export function findEvent(f: AfFixture, events: readonly OaEvent[]): OaEvent | null {
  let best: { event: OaEvent; score: number } | null = null
  for (const event of events) {
    if (Math.abs(Date.parse(event.commence_time) - Date.parse(f.fixture.date)) > 3 * 3_600_000) continue
    const h = similarity(f.teams.home.name, event.home_team)
    const a = similarity(f.teams.away.name, event.away_team)
    if (h > 0 && a > 0 && (!best || h + a > best.score)) best = { event, score: h + a }
  }
  return best && best.score >= 1 ? best.event : null
}

type Book = { title: string; key: string; h2h: [number, number, number]; totals: OverUnder[] }

export function mapOdds(event: OaEvent): MatchOdds | null {
  const books: Book[] = event.bookmakers.flatMap((b) => {
    const h2h = b.markets.find((m) => m.key === 'h2h')?.outcomes
    const price = (name: string) => h2h?.find((o) => o.name === name)?.price
    const three = [price(event.home_team), price('Draw'), price(event.away_team)]
    if (!three.every((x): x is number => typeof x === 'number' && x > 1)) return []
    const outcomes = b.markets.find((m) => m.key === 'totals')?.outcomes ?? []
    const totals = outcomes.flatMap((o) => {
      const under = outcomes.find((u) => u.name === 'Under' && u.point === o.point)
      return o.name === 'Over' && o.point !== undefined && under ? [{ line: o.point, over: o.price, under: under.price }] : []
    })
    return [{ title: b.title, key: b.key, h2h: three as [number, number, number], totals }]
  })
  if (!books.length) return null
  const margin = (b: Book) => b.h2h.reduce((a, d) => a + 1 / d, 0)
  const sharp = books.find((b) => b.key === 'pinnacle') ?? books.reduce((a, b) => (margin(b) < margin(a) ? b : a))
  const lines = [...new Set(books.flatMap((b) => b.totals.map((t) => t.line)))].sort((a, b) => a - b)
  const set = (source: string, h2h: QuoteSet['h2h'], totals: OverUnder[]): QuoteSet => ({
    source, h2h, totals, homeTotals: [], awayTotals: [], corners: [], homeCorners: [], awayCorners: [],
  })
  const top = (i: 0 | 1 | 2) => Math.max(...books.map((b) => b.h2h[i]))
  return {
    sharp: set(sharp.title, sharp.h2h, sharp.totals),
    best: set(
      `Best of ${books.length} books`,
      [top(0), top(1), top(2)],
      lines.map((line) => {
        const at = books.flatMap((b) => b.totals.filter((t) => t.line === line))
        return { line, over: Math.max(...at.map((t) => t.over)), under: Math.max(...at.map((t) => t.under)) }
      }),
    ),
  }
}
