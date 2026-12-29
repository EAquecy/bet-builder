import type { LineupPlayer, TeamLineup } from './types'

/** Splits the eleven into lines, the goalkeeper first. Without a formation that adds up to ten, the players' positions decide. */
export function formationRows({ formation, starters }: TeamLineup): LineupPlayer[][] {
  const sizes = (formation ?? '').split('-').map(Number)
  const [keeper, ...field] = starters
  if (!keeper) return []
  if (sizes.every((n) => n > 0) && sizes.reduce((a, b) => a + b, 0) === field.length) {
    let at = 0
    return [[keeper], ...sizes.map((n) => field.slice(at, (at += n)))]
  }
  const lines = ['G', 'D', 'M', 'F'].map((p) => starters.filter((s) => (s.position ?? 'M') === p))
  return lines.filter((l) => l.length)
}
