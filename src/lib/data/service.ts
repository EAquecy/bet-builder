import 'server-only'
import { dateIn, shiftDate, siteDay } from './dates'
import { liveConfigured, liveMatch, liveSlate } from './live/client'
import { publicLineups, publicLive, publicMatch, publicSlate } from './public/client'
import { sampleDay, sampleMatch } from './sample'
import type { LineupsById, LiveScores, Match, SlateResponse } from './types'

/** Real matches from free sources by default. A paid key or the sample switch overrides that. */
const mode = () => (process.env.PITCHQUANT_SAMPLE === '1' ? 'sample' : liveConfigured() ? 'live' : 'public')

function sampleSlate(tz: string, ahead: number): SlateResponse {
  const today = shiftDate(dateIn(tz), ahead)
  const matches = [-1, 0, 1]
    .flatMap((d) => sampleDay(shiftDate(today, d)))
    .filter((m) => dateIn(tz, m.kickoff) === today)
    .sort((a, b) => a.kickoff.localeCompare(b.kickoff))
  return { mode: 'sample', matches, warnings: [] }
}

/** Tomorrow's matches are only for the Bet Builder page. The main feed shows today's. The paid feed covers today only. */
export async function getSlate(tz: string, ahead: 0 | 1): Promise<SlateResponse> {
  const m = mode()
  if (m === 'live') return ahead ? { mode: 'live', matches: [], warnings: [] } : liveSlate(tz)
  const early = siteDay(tz) > dateIn(tz) ? 1 : 0
  return m === 'public' ? publicSlate(tz, new Date(), ahead + early) : sampleSlate(tz, ahead)
}

export async function getMatch(id: string): Promise<Match | null> {
  const m = mode()
  return m === 'live' ? liveMatch(id) : m === 'public' ? ((await publicMatch(id)) ?? (await getSlate('UTC', 0)).matches.find((x) => x.id === id) ?? null) : sampleMatch(id)
}

export const liveScores = async (): Promise<LiveScores> => (mode() === 'public' ? publicLive() : {})

export const announcedLineups = async (): Promise<LineupsById> => (mode() === 'public' ? publicLineups() : {})
