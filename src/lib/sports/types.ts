import type { Mark } from '../history/types'
import type { OtherSport } from './config'

export type Pair = [number, number]

export interface Side {
  id: number
  name: string
  short: string
  /** World ranking in tennis. */
  rank?: number | null
  country?: string
}

/** One player's usual figures, and what a simulation or a box score gives. `own` is our average, when a bookmaker's lines moved the figures. */
export interface PlayerMeans { id: number; name: string; side: 0 | 1; min: number; pts: number; reb: number; ast: number; th: number; own?: Record<PlayerStat, number> }
export type PlayerStat = 'pts' | 'reb' | 'ast' | 'th'

/** What the simulation needs to play the game again, so that any set of picks can be priced together in the browser. */
export type GameModel =
  | { sport: 'nba'; points: Pair; players: PlayerMeans[] }
  | { sport: 'tennis'; base: number; gap: number; bestOf: 3 | 5 }

/** How a game went, played or simulated. Pick ids are settled against this. */
export interface Outcome {
  /** Final points in the NBA, sets won in tennis. */
  score: Pair
  /** Points by quarter, without overtime, or games by set. Null when the source has none. */
  parts: Pair[] | null
  players: Record<number, { min: number } & Record<PlayerStat, number>>
}

export interface SportPick {
  id: string
  /** The bet type, as a bookmaker lists it, and the option inside it. */
  event: string
  option: string
  label: string
  /** Chance shown, and the one before the app adjusted it from its own results. */
  p: number
  raw?: number
  /** Best bookmaker price found. Missing when only our own estimate is known. */
  odds?: number
  why?: string
}

export interface FormLine { date: string; home: boolean; opponent: string; score: Pair }
export interface Absent { player: string; status: 'out' | 'doubtful'; reason: string }

/** What the Analysis shows beside the picks. */
export interface Facts {
  nba?: {
    /** Wins and losses this season. */
    record: [Pair, Pair]
    position: [number | null, number | null]
    form: [FormLine[], FormLine[]]
    /** True when the team also played the night before. */
    backToBack: [boolean, boolean]
    absent: [Absent[], Absent[]]
    /** Whether injury reports were read for this night, and when. */
    newsAt: string | null
    sources: string[]
    /** The five most likely starters. */
    five: [PlayerMeans[], PlayerMeans[]]
  }
  tennis?: {
    surface: string
    round: string
    /** W and L, newest last. */
    form: [string, string]
    /** Our own rating on this surface, and the matches behind it. */
    rating: [number, number]
    played: [number, number]
    /** Earlier meetings won by each, when the source has them. */
    h2h: Pair | null
  }
}

export interface SavedGame {
  id: number
  /** `NBA`, or the tournament. */
  group: string
  home: Side
  away: Side
  start: string
  savedAt: string
  model: GameModel
  /** Chance that the first side wins, by the odds alone and by our own ratings alone. */
  market: number | null
  own: number
  /** Best prices for the two sides. */
  best: [number, number] | null
  card: SportPick[]
  /** Every other bet we worked out, for the Analysis. */
  more: SportPick[]
  facts: Facts
}

export interface SportCombo {
  id: string
  mood: 'safe' | 'daring'
  /** Null when all picks are from one game. */
  title: string | null
  p: number
  odds: number
  picks: { game: number; id: string; label: string; p: number }[]
}

export interface SavedSlate { date: string; games: SavedGame[]; combos: SportCombo[] }

export interface GameResult {
  final: Outcome
  /** A retirement or walkover, after which no pick counts. */
  stopped?: boolean
  marks: Mark[]
  /** Marks of picks that were in a combination but not on the card. */
  extra?: Record<string, Mark>
}
export interface SlateResults { date: string; games: Record<string, GameResult>; off: number[] }

export interface LiveGame { score: Pair }
export type LiveGames = Record<string, LiveGame>

export type { Mark, OtherSport }
