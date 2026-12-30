'use client'

import { useEffect, useMemo } from 'react'
import { siteDay } from '@/lib/data/dates'
import { liveFor, statusNow } from '@/lib/data/status'
import type { Match, SlateResponse } from '@/lib/data/types'
import type { SavedMatch } from '@/lib/history/types'
import { analyse, type Analysis } from '@/lib/model/analyse'
import { useApp } from '../app-state'
import { useJson } from '../use-json'
import { useLineups } from '../use-lineups'
import { useLive } from '../use-live'
import { useNow } from '../use-now'

/** The saved picks: from the morning, then from the real lineups. Cards show these, so the history marks exactly what was on screen. */
export type SavedCard = Pick<SavedMatch, 'id' | 'kickoff' | 'card' | 'scores' | 'goals' | 'savedAt' | 'basis' | 'first'>

export interface SlateRow {
  match: Match
  analysis: Analysis
  saved?: SavedCard
}

const NONE: Match[] = []

/** Ticks the leagues of these matches in the league menu, for as long as the page shows them. */
export function usePlaying(rows: readonly SlateRow[]) {
  const { setPlaying } = useApp()
  const leagues = [...new Set(rows.map((r) => r.match.league))].join(' ')
  useEffect(() => {
    setPlaying(leagues)
    return () => setPlaying('')
  }, [leagues, setPlaying])
}

/** Today's matches with their picks, or tomorrow's. The status is checked again every minute, so a match that kicks off stops being offered. */
export function useSlate(saved: readonly SavedCard[], tomorrow = false) {
  const { timezone } = useApp()
  const now = useNow()
  const today = siteDay(timezone, new Date(now))
  // The date is part of the URL only so that a new day triggers a new request. The server ignores it.
  const { data, error, retry } = useJson<SlateResponse>(`/api/slate?tz=${encodeURIComponent(timezone)}&day=${today}${tomorrow ? '&tomorrow=1' : ''}`)
  const matches = useLineups(data?.matches ?? NONE, now)
  const loaded = useMemo(() => matches.map((match): SlateRow => {
    const analysis = analyse(match)
    const kept = saved.find((s) => s.id === match.id && s.kickoff.slice(0, 10) === match.kickoff.slice(0, 10))
    return { match, ...(kept ? { saved: kept } : {}), analysis: kept ? { ...analysis, card: kept.card, scores: { ...kept.scores, goals: kept.goals } } : analysis }
  }), [matches, saved])
  const scores = useLive(useMemo(() => loaded.map((r) => r.match.kickoff), [loaded]), now)
  const rows = useMemo(() => loaded.map((row): SlateRow => {
    const live = liveFor(scores, row.match.id, row.match.kickoff)
    const status = statusNow(row.match, live, now)
    return status === row.match.status && !live ? row : { ...row, match: { ...row.match, status, live } }
  }), [loaded, now, scores])
  return { today, rows, data, error, retry }
}
