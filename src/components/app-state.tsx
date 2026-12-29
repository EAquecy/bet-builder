'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { LeagueId } from '@/lib/data/types'
import { DEFAULT_SETTINGS, repositories, type JournalEntry, type Settings } from '@/lib/storage'

export type LeagueFilter = LeagueId | 'all'

interface AppState {
  /** False until saved data has been read, so screens do not flash default values. */
  ready: boolean
  settings: Settings
  updateSettings: (patch: Partial<Settings>) => void
  timezone: string
  detectedTimezone: string
  league: LeagueFilter
  setLeague: (league: LeagueFilter) => void
  /** Leagues with a match on the page, which get a tick in the league menu. */
  playing: string
  setPlaying: (leagues: string) => void
  journal: JournalEntry[]
  saveEntry: (entry: JournalEntry) => Promise<void>
  removeEntry: (id: string) => Promise<void>
}

const Context = createContext<AppState | null>(null)
const never = () => () => {}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const detected = useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => null)
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [journal, setJournal] = useState<JournalEntry[]>([])
  const [loaded, setLoaded] = useState(false)
  const [league, setLeague] = useState<LeagueFilter>('all')
  const [playing, setPlaying] = useState('')

  useEffect(() => {
    Promise.all([repositories.settings.load(), repositories.journal.list()])
      .then(([saved, entries]) => {
        setSettings({ ...DEFAULT_SETTINGS, ...saved })
        setJournal(entries)
      })
      .catch(console.error)
      .finally(() => setLoaded(true))
  }, [])

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      const next = { ...settings, ...patch }
      setSettings(next)
      repositories.settings.save(next).catch(console.error)
    },
    [settings],
  )
  const saveEntry = useCallback(async (entry: JournalEntry) => {
    await repositories.journal.save(entry)
    setJournal(await repositories.journal.list())
  }, [])
  const removeEntry = useCallback(async (id: string) => {
    await repositories.journal.remove(id)
    setJournal(await repositories.journal.list())
  }, [])

  const value = useMemo<AppState>(
    () => ({
      ready: loaded && detected !== null,
      settings,
      updateSettings,
      timezone: settings.timezone ?? detected ?? 'UTC',
      detectedTimezone: detected ?? 'UTC',
      league,
      setLeague,
      playing,
      setPlaying,
      journal,
      saveEntry,
      removeEntry,
    }),
    [loaded, detected, settings, updateSettings, league, playing, journal, saveEntry, removeEntry],
  )
  return <Context value={value}>{children}</Context>
}

export function useApp(): AppState {
  const value = useContext(Context)
  if (!value) throw new Error('useApp must be used inside AppStateProvider')
  return value
}
