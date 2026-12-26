import 'server-only'
import { dateIn, shiftDate } from './dates'
import { liveConfigured, liveMatch, liveSlate } from './live/client'
import { sampleDay, sampleMatch } from './sample'
import type { Match, SlateResponse } from './types'

/** The one place that chooses between live providers and the sample slate. */
export async function getTodaySlate(tz: string): Promise<SlateResponse> {
  if (liveConfigured()) return liveSlate(tz)
  const today = dateIn(tz)
  const matches = [-1, 0, 1]
    .flatMap((d) => sampleDay(shiftDate(today, d)))
    .filter((m) => dateIn(tz, m.kickoff) === today)
    .sort((a, b) => a.kickoff.localeCompare(b.kickoff))
  return { mode: 'sample', matches, warnings: [] }
}

export async function getMatch(id: string): Promise<Match | null> {
  return liveConfigured() ? liveMatch(id) : sampleMatch(id)
}
