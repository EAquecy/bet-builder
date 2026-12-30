import type { SavedMatch } from './types'
import { pickDates, readPicks } from './store'

/** Their safe and daring combinations, with the day they are for. */
export const recentCombos = () => pickDates().slice(-2).flatMap((date) => (readPicks(date)!.combos ?? []).map((c) => ({ ...c, date })))

/** The latest two days cover "today" in every timezone. */
export function recentCards(): Pick<SavedMatch, 'id' | 'kickoff' | 'card' | 'scores' | 'goals' | 'savedAt' | 'basis' | 'first'>[] {
  return pickDates().slice(-2).flatMap((d) => readPicks(d)!.matches.map(({ id, kickoff, card, scores, goals, savedAt, basis, first }) => ({ id, kickoff, card, scores, goals, savedAt, basis, first })))
}
