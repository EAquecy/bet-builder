/** Turns openfootball JSON and football-data.co.uk CSV into one record shape. No network access here. */
import type { LeagueId, MatchOdds, QuoteSet } from '../types'
import { clubName } from './clubs'

export interface MatchRecord {
  league: LeagueId
  /** Starting year, so 2026 means 2026-27. */
  season: number
  date: string
  /** Null when the source gives a date but no kickoff time, which means it is not final. */
  kickoff: string | null
  home: string
  away: string
  ft: [number, number] | null
  ht: [number, number] | null
  corners: [number, number] | null
  xg: [number, number] | null
  odds: MatchOdds | null
}

const LEAGUE_TZ: Record<LeagueId, string> = {
  epl: 'Europe/London', championship: 'Europe/London', laliga: 'Europe/Madrid', seriea: 'Europe/Rome', bundesliga: 'Europe/Berlin', ligue1: 'Europe/Paris', ligaportugal: 'Europe/Lisbon',
  scotland: 'Europe/London', cymru: 'Europe/London',
}

/** Converts a wall-clock time in a timezone to an ISO instant. */
export function zonedTime(date: string, time: string, tz: string): string {
  const wanted = Date.parse(`${date}T${time.padStart(5, '0')}:00Z`)
  const shown = (at: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
        .formatToParts(at)
        .map((x) => [x.type, x.value]),
    )
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`)
  }
  return new Date(wanted - (shown(wanted) - wanted)).toISOString()
}

export const seasonOf = (date: string) => Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 7 ? 1 : 0)

export interface OpenFootballMatch {
  date: string
  time?: string
  team1: string
  team2: string
  status?: string
  score?: { ft?: [number, number]; ht?: [number, number] }
}

export function fromOpenFootball(league: LeagueId, season: number, matches: readonly OpenFootballMatch[]): MatchRecord[] {
  return matches.flatMap((m) => {
    if (m.status && !m.score?.ft) return []
    return [{
      league, season, date: m.date, kickoff: m.time ? zonedTime(m.date, m.time, LEAGUE_TZ[league]) : null,
      home: clubName(league, m.team1), away: clubName(league, m.team2),
      ft: m.score?.ft ?? null, ht: m.score?.ht ?? null, corners: null, xg: null, odds: null,
    }]
  })
}

const DIVISIONS: Record<string, LeagueId> = { E0: 'epl', E1: 'championship', SP1: 'laliga', I1: 'seriea', D1: 'bundesliga', F1: 'ligue1', P1: 'ligaportugal', SC0: 'scotland' }
export const DIVISION_CODES = Object.fromEntries(Object.entries(DIVISIONS).map(([code, id]) => [id, code])) as Partial<Record<LeagueId, string>>

type Row = Record<string, string>

export function parseCsv(text: string): Row[] {
  const [head, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.replaceAll(',', '').trim())
  if (!head) return []
  const names = head.split(',').map((n) => n.trim())
  return lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [names[i] ?? `#${i}`, v.trim()])))
}

const number = (row: Row, key: string) => (row[key] ? Number(row[key]) : NaN)

function pair(row: Row, a: string, b: string): [number, number] | null {
  const xs = [number(row, a), number(row, b)] as [number, number]
  return xs.every(Number.isInteger) ? xs : null
}

function xgPair(row: Row): [number, number] | null {
  const xs: [number, number] = [number(row, 'HxG'), number(row, 'AxG')]
  return xs.every((x) => x >= 0) ? xs : null
}

function quote(row: Row, source: string, h2h: string, totals: string): QuoteSet | null {
  const price = ['H', 'D', 'A'].map((s) => number(row, h2h + s)) as [number, number, number]
  if (!price.every((p) => p > 1)) return null
  const [over, under] = [number(row, `${totals}>2.5`), number(row, `${totals}<2.5`)]
  return {
    source, h2h: price, totals: over > 1 && under > 1 ? [{ line: 2.5, over, under }] : [],
    homeTotals: [], awayTotals: [], corners: [], homeCorners: [], awayCorners: [],
  }
}

/** Pre-match prices only. The market average is the reference and the highest quote is the price on offer. */
function csvOdds(row: Row): MatchOdds | null {
  const sharp = quote(row, 'the market average', 'Avg', 'Avg')
  const best = quote(row, 'the highest quoted price', 'Max', 'Max')
  return sharp && best ? { sharp, best } : null
}

export function fromCsv(text: string): MatchRecord[] {
  return parseCsv(text).flatMap((row) => {
    const league = DIVISIONS[row.Div ?? '']
    const d = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/.exec(row.Date ?? '')
    if (!league || !d || !row.HomeTeam || !row.AwayTeam) return []
    const date = `${d[3]!.length === 2 ? `20${d[3]}` : d[3]}-${d[2]}-${d[1]}`
    return [{
      league, season: seasonOf(date), date,
      // Every kickoff in these files is in UK time.
      kickoff: /^\d{1,2}:\d{2}$/.test(row.Time ?? '') ? zonedTime(date, row.Time!, 'Europe/London') : null,
      home: clubName(league, row.HomeTeam), away: clubName(league, row.AwayTeam),
      ft: pair(row, 'FTHG', 'FTAG'), ht: pair(row, 'HTHG', 'HTAG'), corners: pair(row, 'HC', 'AC'), xg: xgPair(row), odds: csvOdds(row),
    }]
  })
}

/** Results and fixtures from open-matchday, which lists every kickoff in Central European time. */
export function fromMatchday(league: LeagueId, text: string): MatchRecord[] {
  return parseCsv(text).flatMap((row) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date ?? '') || !row.home || !row.away) return []
    const ft = pair(row, 'ft_home', 'ft_away')
    return [{
      league, season: seasonOf(row.date!), date: row.date!, kickoff: !ft && /^\d{1,2}:\d{2}$/.test(row.time ?? '') ? zonedTime(row.date!, row.time!, 'Europe/Berlin') : null,
      home: clubName(league, row.home), away: clubName(league, row.away), ft, ht: pair(row, 'ht_home', 'ht_away'),
      corners: pair(row, 'home_corners', 'away_corners'), xg: null, odds: null,
    }]
  })
}

/** In these leagues the same side can host the same opponent twice in a season. */
const REPEATS = new Set<LeagueId>(['scotland', 'cymru'])

/** One record per fixture per season. Later lists win, but only fill in what they know. */
export function mergeRecords(...lists: readonly (readonly MatchRecord[])[]): MatchRecord[] {
  const byFixture = new Map<string, MatchRecord>()
  for (const r of lists.flat()) {
    const key = `${r.league}|${r.season}|${r.home}|${r.away}${REPEATS.has(r.league) ? `|${r.date}` : ''}`
    const old = byFixture.get(key)
    byFixture.set(key, old ? {
      ...old, ...(r.kickoff || r.ft ? { date: r.date, kickoff: r.kickoff ?? (r.date === old.date ? old.kickoff : null) } : {}),
      ft: r.ft ?? old.ft, ht: r.ht ?? old.ht, corners: r.corners ?? old.corners, xg: r.xg ?? old.xg, odds: r.odds ?? old.odds,
    } : r)
  }
  return [...byFixture.values()]
}
