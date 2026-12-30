/** Safe and daring combinations, saved before kickoff so that they can be marked. No file or network access here. */
import { LEAGUES, type Match } from '../data/types'
import { analyse } from '../model/analyse'
import { acrossMatches, sameMatchPicks, withLessons, type Row, type Suggestion } from '../model/suggest'
import type { SavedCombo, SavedDay } from './types'

const MOODS = ['safe', 'daring'] as const
/** Leaves time to publish before a match starts. */
const PUBLISH = 120_000
const round = (x: number) => Math.round(x * 1e4) / 1e4

const save = (s: Suggestion, scope: SavedCombo['scope'], at: Date): SavedCombo => ({
  id: s.id, mood: s.mood, scope, title: s.title, savedAt: at.toISOString(), p: round(s.p), quote: s.quote && round(s.quote), marginKept: s.marginKept && round(s.marginKept),
  picks: s.picks.map(({ match, leg }) => ({ match: match.id, id: leg.id, label: leg.label, p: round(leg.model) })),
})

/**
 * The day with its combinations worked out again for the matches still to come. One that has a match in play, or about to be, stays as it is, and new ones
 * are made from the later matches, as the Risk level view offers them.
 */
export function withCombos(day: SavedDay, matches: readonly Match[], at: Date): SavedDay {
  const rows = day.matches.flatMap((saved): Row[] => {
    const match = matches.find((m) => m.id === saved.id)
    if (!match || Math.min(Date.parse(match.kickoff), Date.parse(saved.kickoff)) - at.getTime() <= PUBLISH) return []
    return [{ match: { ...match, status: 'scheduled' }, analysis: { ...analyse(match), card: saved.card } }]
  })
  const open = new Set(rows.map((r) => r.match.id))
  const kept = (day.combos ?? []).filter((c) => c.picks.some((x) => !open.has(x.match)))
  const own = LEAGUES.map(({ id }) => ({ id, rows: rows.filter((r) => r.match.league === id) })).filter((l) => l.rows.length)
  const fresh = MOODS.flatMap((mood) => [
    ...own.flatMap((l) => [...sameMatchPicks(l.rows, mood), ...acrossMatches(l.rows, mood)].map((s) => save(withLessons(s), l.id, at))),
    ...(own.length > 1 ? acrossMatches(rows, mood).map((s) => save(withLessons(s), 'all', at)) : []),
  ])
  return { ...day, combos: [...kept, ...fresh] }
}

/** Picks of a match that are in a combination but not on its card. */
export const extraPicks = (day: SavedDay, match: string): string[] => {
  const card = new Set(day.matches.find((m) => m.id === match)?.card.map((c) => c.id))
  return [...new Set((day.combos ?? []).flatMap((c) => c.picks.filter((x) => x.match === match && !card.has(x.id)).map((x) => x.id)))]
}
