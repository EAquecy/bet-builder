import type { LiveScore, LiveScores, Match } from './types'

/** No free source says when a match ends, so one counts as over once even long stoppages would have passed. */
const SURELY_OVER = 2.25 * 3_600_000

export const isOver = (kickoff: string, now: number) => Date.parse(kickoff) + SURELY_OVER <= now

/** The feed is read once, but the page can stay open past kickoff or full time. The clock then decides. */
export function statusAt(match: Pick<Match, 'status' | 'kickoff'>, now: number): Match['status'] {
  if (match.status === 'postponed' || match.status === 'finished') return match.status
  if (isOver(match.kickoff, now)) return 'finished'
  return Date.parse(match.kickoff) <= now ? 'started' : match.status
}

/** The live report on a match, unless it is about another meeting of the same teams. */
export function liveFor(scores: LiveScores, id: string, kickoff: string): LiveScore | undefined {
  const found = scores[id]
  return found && Math.abs(Date.parse(found.kickoff) - Date.parse(kickoff)) < 86_400_000 ? found : undefined
}

/** A live report beats the clock. Before kickoff there is nothing to report, and the clock decides. */
export function statusNow(match: Pick<Match, 'status' | 'kickoff'>, live: LiveScore | undefined, now: number): Match['status'] {
  if (match.status === 'finished' || !live || live.state === 'before') return statusAt(match, now)
  return live.state === 'live' ? 'started' : live.state === 'off' ? 'postponed' : 'finished'
}
