/** What the app remembers between daily runs: ratings, running averages and recent form. No raw feed data is kept. */
import type { PlayerState, Ratings } from './nba/model'
import type { TennisState } from './tennis/model'
import type { FormLine } from './types'

export interface NbaState {
  through: string
  ratings: Ratings
  teams: Record<string, { name: string; short: string; last: string; form: FormLine[] }>
  players: Record<string, PlayerState>
  /** Games of the last days that are already counted, so that none counts twice. */
  rated: number[]
  boxes: number[]
}
export interface TennisMemory { through: string; players: Record<string, TennisState>; rated: number[] }
export interface Tournament { name: string; tour: 'ATP' | 'WTA'; level: string; surface: string }
export type Tournaments = Record<string, Tournament>

/** Injury news for one NBA night, by the team's short name, gathered from public reports. */
export interface NbaNews { date: string; at: string; sources: string[]; teams: Record<string, { player: string; status: 'out' | 'doubtful'; reason: string }[]> }
