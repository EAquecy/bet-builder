'use client'

import { useEffect, useMemo, useState } from 'react'
import { dateIn } from '@/lib/data/dates'
import type { Match, SlateResponse } from '@/lib/data/types'
import type { SavedMatch } from '@/lib/history/types'
import { analyse, markLikely, type Analysis } from '@/lib/model/analyse'
import { useApp } from '../app-state'
import { useJson } from '../use-json'

/** Today's date in a timezone, re-checked every minute so the slate rolls over at midnight. */
function useToday(tz: string) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60_000)
    return () => clearInterval(id)
  }, [])
  return dateIn(tz)
}

/** The picks saved this morning. Cards show these all day, so the history marks exactly what was on screen. */
export type SavedCard = Pick<SavedMatch, 'id' | 'kickoff' | 'card' | 'scores' | 'goals'>

export interface SlateRow {
  match: Match
  analysis: Analysis
}

/** Today's matches with their picks, or tomorrow's. Every minute it renders again, so a match that kicks off stops being offered. */
export function useSlate(saved: readonly SavedCard[], tomorrow = false) {
  const { timezone } = useApp()
  const today = useToday(timezone)
  // The date is part of the URL only so that a new day triggers a new request. The server ignores it.
  const { data, error, retry } = useJson<SlateResponse>(`/api/slate?tz=${encodeURIComponent(timezone)}&day=${today}${tomorrow ? '&tomorrow=1' : ''}`)
  const rows = useMemo(() => data?.matches.map((match): SlateRow => {
    const analysis = analyse(match)
    const kept = saved.find((s) => s.id === match.id && s.kickoff.slice(0, 10) === match.kickoff.slice(0, 10))
    return { match, analysis: kept ? { ...analysis, card: markLikely(kept.card), scores: { ...kept.scores, goals: kept.goals } } : analysis }
  }) ?? [], [data, saved])
  return { today, rows, data, error, retry }
}
