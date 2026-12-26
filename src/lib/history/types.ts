import type { LeagueId } from '../data/types'
import type { StatForecast, StatKey } from '../data/public/team-stats'
import type { CardPick, LikelyScores } from '../model/analyse'

type Pair = [home: number, away: number]

/** Everything known about a match before kickoff. Written once and never changed. */
export interface SavedMatch {
  id: string
  league: LeagueId
  home: string
  away: string
  kickoff: string
  savedAt: string
  card: Omit<CardPick, 'likely'>[]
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
}

export interface SavedDay {
  date: string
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
}

export interface ScorerLine {
  minutes: number
  goals: number
  onTarget: number
}

export interface MatchResult extends FinalScore {
  /** The picked scorer's match. Null until player figures arrive, or when no scorer was picked. */
  scorer: ScorerLine | null
  marks: Mark[]
}

export interface ResultsDay {
  date: string
  matches: Record<string, MatchResult>
}
