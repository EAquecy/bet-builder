/** Turns openfootball JSON and football-data.co.uk CSV into one record shape. No network access here. */
import type { LeagueId, MatchOdds, QuoteSet } from '../types'
import { clubName } from './clubs'
import type { PlayerRow } from './players'
import type { StatRow } from './team-stats'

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
  /** Shots, cards and fouls. Corners are kept separately above. */
  stats?: StatRow['stats']
}

const LEAGUE_TZ: Record<LeagueId, string> = {
  epl: 'Europe/London', championship: 'Europe/London', laliga: 'Europe/Madrid', seriea: 'Europe/Rome', bundesliga: 'Europe/Berlin', ligue1: 'Europe/Paris', ligaportugal: 'Europe/Lisbon',
  eredivisie: 'Europe/Amsterdam', superlig: 'Europe/Istanbul', scotland: 'Europe/London', cymru: 'Europe/London',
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

const DIVISIONS: Record<string, LeagueId> = { E0: 'epl', E1: 'championship', SP1: 'laliga', I1: 'seriea', D1: 'bundesliga', F1: 'ligue1', P1: 'ligaportugal', N1: 'eredivisie', T1: 'superlig', SC0: 'scotland' }
export const DIVISION_CODES = Object.fromEntries(Object.entries(DIVISIONS).map(([code, id]) => [id, code])) as Partial<Record<LeagueId, string>>

type Row = Record<string, string>

export function parseCsv(text: string): Row[] {
  const [head, ...lines] = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.replaceAll(',', '').trim())
  if (!head) return []
  const names = head.split(',').map((n) => n.trim())
  return lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [names[i] ?? `#${i}`, v.trim()])))
}

export const number = (row: Row, key: string) => (row[key] ? Number(row[key]) : NaN)

export function pair(row: Row, a: string, b: string): [number, number] | null {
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

function csvStats(row: Row): StatRow['stats'] {
  const [yellow, red] = [pair(row, 'HY', 'AY'), pair(row, 'HR', 'AR')]
  const stats = {
    shots: pair(row, 'HS', 'AS') ?? undefined, shotsOnTarget: pair(row, 'HST', 'AST') ?? undefined, fouls: pair(row, 'HF', 'AF') ?? undefined,
    // SportyBet counts a yellow card as one booking and a red as two.
    cards: yellow && red ? ([yellow[0] + 2 * red[0], yellow[1] + 2 * red[1]] as [number, number]) : undefined, reds: red ?? undefined,
  }
  return Object.values(stats).some(Boolean) ? stats : null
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
      ft: pair(row, 'FTHG', 'FTAG'), ht: pair(row, 'HTHG', 'HTAG'), corners: pair(row, 'HC', 'AC'), xg: xgPair(row), odds: csvOdds(row), stats: csvStats(row),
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

/** Offsides, saves and how far each side was ahead, which only open-matchday has. Its goal list misses some goals, and such a match gets no lead. */
export function matchdayExtras(league: LeagueId, text: string, goals = ''): StatRow[] {
  const key = (row: Row) => `${row.date}|${row.home}|${row.away}`
  const scored = Map.groupBy(parseCsv(goals), key)
  const leadOf = (row: Row): [number, number] | undefined => {
    const ft = pair(row, 'ft_home', 'ft_away')
    if (!ft) return
    const steps = (scored.get(key(row)) ?? []).flatMap((g) => [pair(g, 'score_home', 'score_away') ?? []]) as [number, number][]
    const whole = steps.length === ft[0] + ft[1] && steps.every(([h, a], i) => h + a === i + 1 && h <= ft[0] && a <= ft[1])
    return whole ? [Math.max(0, ...steps.map(([h, a]) => h - a)), Math.max(0, ...steps.map(([h, a]) => a - h))] : undefined
  }
  return parseCsv(text).flatMap((row) => {
    const lead = leadOf(row)
    const stats = { offsides: pair(row, 'home_offsides', 'away_offsides') ?? undefined, saves: pair(row, 'home_saves', 'away_saves') ?? undefined }
    return row.date && row.home && row.away && (stats.offsides || stats.saves || lead) ? [{ date: row.date, home: clubName(league, row.home), away: clubName(league, row.away), stats, ...(lead ? { lead } : {}) }] : []
  })
}

/** Best prices from open-matchday, keyed by "date|home|away". Used where football-data.co.uk has no odds. */
export function matchdayOdds(league: LeagueId, text: string): Record<string, MatchOdds> {
  return Object.fromEntries(parseCsv(text).flatMap((row) => {
    const h2h = [number(row, 'home_odds'), number(row, 'draw_odds'), number(row, 'away_odds')] as [number, number, number]
    if (!row.date || !row.home || !row.away || !h2h.every((x) => x > 1)) return []
    const quotes: QuoteSet = { source: `the best of ${row.n_books} bookmakers`, h2h, totals: [], homeTotals: [], awayTotals: [], corners: [], homeCorners: [], awayCorners: [] }
    return [[`${row.date}|${clubName(league, row.home)}|${clubName(league, row.away)}`, { sharp: quotes, best: quotes }]]
  }))
}

export function matchdayPlayers(league: LeagueId, text: string): PlayerRow[] {
  return parseCsv(text).flatMap((row) => (row.date && row.team && row.name ? [{
    date: row.date, team: clubName(league, row.team), name: row.name, position: row.position ?? '', starter: row.starter === '1',
    minutes: number(row, 'minutes') || 0, goals: number(row, 'goals') || 0, assists: number(row, 'assists') || 0, shots: number(row, 'shots') || 0, onTarget: number(row, 'sot') || 0,
    fouls: number(row, 'fouls_committed') || 0, cards: number(row, 'yellow') > 0 || number(row, 'red') > 0 ? 1 : 0,
  }] : []))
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
      ft: r.ft ?? old.ft, ht: r.ht ?? old.ht, corners: r.corners ?? old.corners, xg: r.xg ?? old.xg, odds: r.odds ?? old.odds, stats: r.stats ?? old.stats,
    } : r)
  }
  return [...byFixture.values()]
}
