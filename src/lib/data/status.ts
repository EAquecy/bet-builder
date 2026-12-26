import type { Match } from './types'

/** No free source says when a match ends, so one counts as over once even long stoppages would have passed. */
const SURELY_OVER = 2.25 * 3_600_000

export const isOver = (kickoff: string, now: number) => Date.parse(kickoff) + SURELY_OVER <= now

/** The feed is read once, but the page can stay open past kickoff or full time. The clock then decides. */
export function statusAt(match: Pick<Match, 'status' | 'kickoff'>, now: number): Match['status'] {
  if (match.status === 'postponed' || match.status === 'finished') return match.status
  if (isOver(match.kickoff, now)) return 'finished'
  return Date.parse(match.kickoff) <= now ? 'started' : match.status
}
