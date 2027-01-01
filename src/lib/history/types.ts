import type { LeagueId } from '../data/types'
import type { StatForecast, StatKey } from '../data/public/team-stats'
import type { CardPick, LikelyScores } from '../model/analyse'

export type Pair = [home: number, away: number]

/** Everything known about a match before kickoff. Written once and never changed. */
export interface SavedMatch {
  id: string
  league: LeagueId
  home: string
  away: string
  kickoff: string
  savedAt: string
  /** The elevens these picks are built on. Missing when none was known, and on picks saved before 31 December 2026. */
  basis?: 'likely' | 'real'
  /** The picks as they were before the real lineups came out, when they were worked out again. */
  first?: { savedAt: string; card: CardPick[] }
  card: CardPick[]
  scores: LikelyScores
  /** Home win, draw, away win. */
  chances: [number, number, number]
  /** Expected goals after blending, from the ratings alone, and from the odds alone. */
  goals: Pair
  ratingGoals: Pair
  marketGoals: Pair | null
  /** Best price for home win, draw and away win at the time. */
  odds: [number, number, number] | null
  stats: Partial<Record<StatKey, StatForecast>>
  newsChecked: boolean
  /** Who was due to referee, and how far that moved the expected bookings. Saved since 1 January 2027. */
  referee?: { name: string; strictness?: number }
}

/** A safe or daring combination as the Risk level view showed it. It can change until its first match kicks off. */
export interface SavedCombo {
  id: string
  mood: 'safe' | 'daring'
  /** The league it was made for, or all of them together. */
  scope: LeagueId | 'all'
  /** Null when all picks are from one match. */
  title: string | null
  savedAt: string
  /** Chance that every pick lands. */
  p: number
  quote: number | null
  marginKept: number | null
  picks: { match: string; id: string; label: string; p: number }[]
}

export interface SavedDay {
  date: string
  /** Saved since 31 December 2026. */
  combos?: SavedCombo[]
  matches: SavedMatch[]
}

/** `void` means the pick never came into play, such as a scorer who did not get on the pitch. Null is still unknown. */
export type Mark = 'right' | 'wrong' | 'void' | null

export interface FinalScore {
  ft: Pair
  ht: Pair | null
  xg: Pair | null
  reds: Pair | null
  stats: Partial<Record<StatKey, Pair>>
  /** Yellow cards on each side, leaving out a second one that led to a red. Several when the sources leave it open. */
  yellows?: Pair[]
  /** Scorelines known to have come up on the way, in order. Often incomplete. */
  run?: Pair[]
}

/** Final scores, and half-time scores where known, looked up in news reports while the free feeds were not in yet. Each needs two reports that agree. */
export interface ConfirmedDay {
  date: string
  matches: Record<string, { ft: Pair; ht?: Pair; sources: [string, string, ...string[]] }>
  postponed: Record<string, [string, string, ...string[]]>
}

/** What one player did in the match. */
export interface PlayerLine {
  minutes: number
  goals: number
  assists: number
  shots: number
  onTarget: number
  fouls: number
  cards: number
}

export interface MatchResult extends FinalScore {
  /** Each picked player's match, by name. Empty until player figures arrive. */
  players: Record<string, PlayerLine>
  marks: Mark[]
  /** Marks of picks that were in a combination but not on the card, by pick id. */
  extra?: Record<string, Mark>
}

export interface ResultsDay {
  date: string
  /** Matches that were not played that day. Their picks count as neither right nor wrong. */
  postponed?: string[]
  matches: Record<string, MatchResult>
}
