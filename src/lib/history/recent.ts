import type { SavedMatch } from './types'
import { pickDates, readPicks } from './store'

/** The latest two days cover "today" in every timezone. */
export function recentCards(): Pick<SavedMatch, 'id' | 'kickoff' | 'card' | 'scores' | 'goals'>[] {
  return pickDates().slice(-2).flatMap((d) => readPicks(d)!.matches.map(({ id, kickoff, card, scores, goals }) => ({ id, kickoff, card, scores, goals })))
}
