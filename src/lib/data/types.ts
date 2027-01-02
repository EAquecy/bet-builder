import type { Offer } from './public/offered'
import type { PlayerForm } from './public/players'
import type { StatForecast, StatKey } from './public/team-stats'

export const LEAGUES = [
  { id: 'epl', name: 'Premier League', short: 'EPL' },
  { id: 'championship', name: 'Championship', short: 'CHA' },
  { id: 'laliga', name: 'La Liga', short: 'LAL' },
  { id: 'seriea', name: 'Serie A', short: 'SEA' },
  { id: 'bundesliga', name: 'Bundesliga', short: 'BUN' },
  { id: 'ligue1', name: 'Ligue 1', short: 'LI1' },
  { id: 'ligaportugal', name: 'Liga Portugal', short: 'POR' },
  { id: 'eredivisie', name: 'Eredivisie', short: 'NED' },
  { id: 'superlig', name: 'Süper Lig', short: 'TUR' },
  { id: 'scotland', name: 'Scottish Premiership', short: 'SCO' },
  { id: 'cymru', name: 'Cymru Premier', short: 'CYM' },
] as const

export type LeagueId = (typeof LEAGUES)[number]['id']
export const leagueName = (id: LeagueId) => LEAGUES.find((l) => l.id === id)!.name

export type Formation = '4-3-3' | '4-2-3-1' | '4-2-2-2' | '4-4-2' | '3-4-2-1' | '3-5-2' | '5-3-2'

export type StyleTag =
  | 'Positional Play'
  | 'Gegenpressing'
  | 'Compact Mid-Block'
  | 'Vertical Counter-Press'
  | 'Bait-the-Press'

export interface Coach {
  name: string
  /** Null when no style profile is held for this coach. */
  formation: Formation | null
  /** Shape in possession when it differs from the base formation. */
  inPossession?: string
  styles: StyleTag[]
  record: string
}

/** 'Unrated' is used when the provider does not say how important the player is. */
export type Severity = 'Critical Spine' | 'Starter' | 'Rotation' | 'Unrated'

export interface Absence {
  player: string
  position: string | null
  status: 'out' | 'doubtful'
  reason: string
  severity: Severity
  /** Listed for information. It does not move the chances. */
  shownOnly?: boolean
}

export interface LineupPlayer {
  name: string
  short: string
  number: number | null
  /** G, D, M or F. */
  position: string | null
  captain?: boolean
}
export interface TeamLineup {
  /** Such as 4-2-3-1. */
  formation: string | null
  /** The goalkeeper first, then line by line, each from the team's right to its left. */
  starters: LineupPlayer[]
  substitutes: LineupPlayer[]
}
/** Both teams, once announced. */
export interface Lineups {
  home: TeamLineup
  away: TeamLineup
}
/** By match id. */
export type LineupsById = Record<string, Lineups>

/** How a match stands right now. `off` means it was postponed or stopped. */
export interface LiveScore {
  state: 'before' | 'live' | 'finished' | 'off'
  score: [home: number, away: number] | null
  minute: number | null
  /** The half-time score, once the first half is over. */
  ht?: [home: number, away: number] | null
  firstHalf?: boolean
  detail?: LiveDetail
}

/** What has happened in a match so far. A figure is missing when the source does not have it. */
export interface LiveDetail {
  at: string
  stats: Partial<Record<StatKey, [home: number, away: number]>>
  /** Yellow cards, without a second one that led to a red. */
  yellows: [home: number, away: number] | null
  reds: [home: number, away: number] | null
  /** Scorelines as the goals went in. */
  run: [home: number, away: number][] | null
  /** One entry per goal, assist or card. Own goals have no scorer. */
  scorers: Record<'home' | 'away', string[]>
  assists: Record<'home' | 'away', string[]>
  booked: Record<'home' | 'away', string[]>
}
/** By match id. The kickoff tells two meetings of the same teams apart. */
export type LiveScores = Record<string, LiveScore & { kickoff: string }>

export interface Signing {
  player: string
  position: string
  from: string
  goalsPer90: number
  xgPer90: number
  rating: number
}

export type FixtureTag = 'Champions League' | 'Europa League' | 'Conference League' | 'Derby' | 'Relegation Six-Pointer' | 'Cup' | 'Winter Break' | 'League'

export interface ScheduleEntry {
  label: string
  tag: FixtureTag
  /** Whole days from today's match. Negative for past matches. */
  days: number
  result?: string
  /** The opponent's league position today. */
  position?: number
}

/** One of a team's own past matches, with its figure first and the opponent's second. */
export interface RecentMatch {
  date: string
  opponent: string
  /** Whether the team played at home. */
  home: boolean
  thisSeason: boolean
  /** Set for European matches. The others are league matches. */
  competition?: FixtureTag
  ft: [own: number, other: number]
  ht: [own: number, other: number] | null
  xg: [own: number, other: number] | null
  /** The most goals each side was ahead by at any time. Missing when the order of the goals is not known. */
  lead?: [own: number, other: number]
  stats: Partial<Record<StatKey, [own: number, other: number]>>
}

export interface TeamContext {
  id: string
  name: string
  short: string
  position: number | null
  coach: Coach | null
  /** Goals scored and conceded relative to a league-average side (1 = average). */
  attack: number
  defence: number
  /** Average corners won and conceded per match. */
  corners: { won: number; conceded: number } | null
  /** Share of today's expected XI already at the club three seasons ago, 0-1. */
  continuity: number | null
  signings: Signing[]
  absences: Absence[]
  /** Every league and European match this season, or the last ten league matches while there are fewer, oldest first. */
  recent?: RecentMatch[]
  /** Regular starters who shoot most, when the league has player data. */
  players?: PlayerForm[]
  previous: ScheduleEntry | null
  next: ScheduleEntry[]
}

export interface H2HMeeting {
  season: string
  homeTeamId: string
  homeGoals: number
  awayGoals: number
  homeXg: number | null
  awayXg: number | null
}

export interface OverUnder {
  line: number
  over: number
  under: number
}

export interface QuoteSet {
  source: string
  /** Home, draw, away. */
  h2h: [number, number, number]
  totals: OverUnder[]
  homeTotals: OverUnder[]
  awayTotals: OverUnder[]
  corners: OverUnder[]
  homeCorners: OverUnder[]
  awayCorners: OverUnder[]
}

export interface MatchOdds {
  /** Low-margin reference book used to estimate the fair market probability. */
  sharp: QuoteSet
  /** Best available price for the bettor. */
  best: QuoteSet
}

export interface StandingRow { team: string; played: number; points: number }
export interface Zone { label: string; type: string; from: number; to: number }
/** A league table, best side first, as it was before the day's matches. */
export interface Standings { rows: StandingRow[]; zones: Zone[]; rounds: number }

/** The referee of a match, with their league matches since the start of last season. */
export interface Referee {
  name: string
  /** Null when they had no match in these leagues. */
  record: {
    matches: number
    /** Averages a match, and what was usual in the same leagues at the time. */
    own: { yellows: number; reds: number; fouls: number }
    usual: { yellows: number; reds: number; fouls: number }
    /** How many times the usual number of bookings we expect. */
    strictness: number
  } | null
}

export interface Match {
  id: string
  source: 'sample' | 'public' | 'live'
  league: LeagueId
  kickoff: string
  status: 'scheduled' | 'started' | 'finished' | 'postponed'
  venue: string | null
  lineupsConfirmed: boolean
  lineups?: Lineups
  /** The elevens our source expects, until the real ones are out. A side is null when it expects no clear eleven. */
  likely?: Record<'home' | 'away', TeamLineup | null>
  /** Set while a source reports on the match. */
  live?: LiveScore
  /** Whether injuries and suspensions were checked. If not, an empty list means unknown, not fully fit. */
  teamNews: { checked: boolean; at?: string; sources?: string[] }
  /** Average home and away goals in this league. */
  leagueGoals: { home: number; away: number }
  /** Set when ratings rest on part of one season, so they deserve a wider error band. */
  shortHistory?: boolean
  home: TeamContext
  away: TeamContext
  odds: MatchOdds | null
  /** Corners, shots, cards and fouls expected from each side. Missing when the source has too few matches. */
  stats?: Partial<Record<StatKey, StatForecast>>
  /** Missing until the referee is named. The bookings in `stats` already allow for them. */
  referee?: Referee
  /** What SportyBet offers on this match, on days when its list was sent to us. */
  offer?: Offer
  /** Missing when no source has a reliable table. */
  standings?: Standings
  h2h: H2HMeeting[]
  /** False until injuries, coaches, schedule and H2H have been loaded for a live match. */
  detailed: boolean
  /** Plain-language notes on inputs that were unavailable. */
  gaps: string[]
}

export interface SlateResponse {
  mode: 'sample' | 'public' | 'live'
  matches: Match[]
  warnings: string[]
}
