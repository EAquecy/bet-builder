import type { BetResult } from '@/lib/quant/clv'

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
}

export interface Settings {
  /** Null means use the timezone the browser reports. */
  timezone: string | null
  startingBankroll: number
  currency: string
  sidebarCollapsed: boolean
}

export const DEFAULT_SETTINGS: Settings = { timezone: null, startingBankroll: 1000, currency: '£', sidebarCollapsed: false }

/**
 * Persistence boundary. Everything the app saves goes through these two interfaces, which are async so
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

export interface Repositories {
  journal: JournalRepository
  settings: SettingsRepository
}
