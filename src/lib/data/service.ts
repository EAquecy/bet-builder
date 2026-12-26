import 'server-only'
import { dateIn, shiftDate } from './dates'
import { liveConfigured, liveMatch, liveSlate } from './live/client'
import { publicMatch, publicSlate } from './public/client'
import { sampleDay, sampleMatch } from './sample'
import type { Match, SlateResponse } from './types'

/** Real matches from free sources by default. A paid key or the sample switch overrides that. */
const mode = () => (process.env.PITCHQUANT_SAMPLE === '1' ? 'sample' : liveConfigured() ? 'live' : 'public')

function sampleSlate(tz: string): SlateResponse {
  const today = dateIn(tz)
  const matches = [-1, 0, 1]
    .flatMap((d) => sampleDay(shiftDate(today, d)))
    .filter((m) => dateIn(tz, m.kickoff) === today)
    .sort((a, b) => a.kickoff.localeCompare(b.kickoff))
  return { mode: 'sample', matches, warnings: [] }
}

export async function getTodaySlate(tz: string): Promise<SlateResponse> {
  const m = mode()
  return m === 'live' ? liveSlate(tz) : m === 'public' ? publicSlate(tz) : sampleSlate(tz)
}

export async function getMatch(id: string): Promise<Match | null> {
  const m = mode()
  return m === 'live' ? liveMatch(id) : m === 'public' ? publicMatch(id) : sampleMatch(id)
}
