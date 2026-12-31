import type { BetResult } from '@/lib/quant/clv'
import type { Sport } from '@/lib/sports/config'

export interface JournalEntry {
  id: string
  date: string
  match: string
  market: string
  stake: number
  entryOdds: number
  /** Margin-free closing odds from the sharp reference book. */
  closeOdds: number | null
  result: BetResult
  /** Missing on football positions, which came first. */
  sport?: Sport
}

/** A place between the header and the bottom menu: shares of the free width and height, and the pixels those two bars take. */
export interface CirclePlace {
  x: number
  y: number
  top: number
  bottom: number
}

export interface Settings {
  /** Null means use the timezone the browser reports. */
  timezone: string | null
  currency: string
  sidebarCollapsed: boolean
  /** Where the user dragged the floating total. Missing until they move it. */
  circle?: CirclePlace
}

export const DEFAULT_SETTINGS: Settings = { timezone: null, currency: '£', sidebarCollapsed: false }

/**
 * Persistence boundary. Everything the app saves goes through these interfaces, which are async so
 * that a Supabase or Firebase version can replace the local one in `index.ts` without touching the UI.
 */
export interface JournalRepository {
  list(): Promise<JournalEntry[]>
  save(entry: JournalEntry): Promise<void>
  remove(id: string): Promise<void>
}

export interface SettingsRepository {
  load(): Promise<Partial<Settings>>
  save(settings: Settings): Promise<void>
}

/** SportyBet booking codes the user made and typed in, by league slip and day. */
export interface CodesRepository {
  list(): Promise<Record<string, string>>
  /** An empty code removes the saved one. */
  save(id: string, code: string): Promise<void>
}

/** What the user did with a league's slip: picks taken out, and picks already added in SportyBet. */
export interface SlipMarks {
  off: string[]
  added: string[]
}

export interface SlipsRepository {
  load(id: string): Promise<SlipMarks>
  save(id: string, marks: SlipMarks): Promise<void>
}

export interface Repositories {
  slips: SlipsRepository
  codes: CodesRepository
  journal: JournalRepository
  settings: SettingsRepository
}
