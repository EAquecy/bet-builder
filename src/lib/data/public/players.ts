/** How often each player scores and hits the target. Kept free of runtime imports so scripts can load it directly. */

export interface PlayerRow {
  date: string
  team: string
  name: string
  starter: boolean
  minutes: number
  goals: number
  onTarget: number
}

export interface PlayerForm {
  name: string
  goals: number
  appearances: number
  starts: number
  /** Matches with a goal among the last five played. */
  scoredInLastFive: number
  /** Expected goals and shots on target in a typical appearance against an average opponent. */
  goalRate: number
  onTargetRate: number
}

/** Share of shots on target that become goals across the leagues covered. */
const CONVERSION = 0.28
/** Matches' worth of evidence given to the shot-based estimate, because goals alone are mostly luck over half a season. */
export const GOAL_PRIOR = 14
/** Extra matches of an ordinary player's shooting added to everyone. */
export const SHOT_PRIOR = 2
const ORDINARY_ON_TARGET = 0.45
/** Someone who has started fewer than this many of the last five team matches may well not play. */
const MIN_RECENT_STARTS = 3
const MIN_MINUTES = 400

/** Regular starters who shoot, most likely scorer first. `rows` must hold only matches already played. */
export function regularScorers(rows: readonly PlayerRow[], team: string, limit = 6): PlayerForm[] {
  const own = rows.filter((r) => r.team === team)
  const dates = [...new Set(own.map((r) => r.date))].sort()
  const recent = new Set(dates.slice(-5))
  const byName = Map.groupBy(own, (r) => r.name)
  return [...byName.values()]
    .flatMap((all): PlayerForm[] => {
      const played = all.filter((r) => r.minutes > 0).sort((a, b) => a.date.localeCompare(b.date))
      const minutes = played.reduce((a, r) => a + r.minutes, 0)
      const recentStarts = played.filter((r) => r.starter && recent.has(r.date))
      if (minutes < MIN_MINUTES || recentStarts.length < Math.min(MIN_RECENT_STARTS, recent.size)) return []
      const nineties = minutes / 90
      const onTarget = (played.reduce((a, r) => a + r.onTarget, 0) + SHOT_PRIOR * ORDINARY_ON_TARGET) / (nineties + SHOT_PRIOR)
      const goals = played.reduce((a, r) => a + r.goals, 0)
      const goalsPer90 = (goals + GOAL_PRIOR * onTarget * CONVERSION) / (nineties + GOAL_PRIOR)
      const usual = recentStarts.reduce((a, r) => a + r.minutes, 0) / recentStarts.length / 90
      return [{
        name: all[0]!.name, goals, appearances: played.length, starts: played.filter((r) => r.starter).length,
        scoredInLastFive: played.slice(-5).filter((r) => r.goals > 0).length, goalRate: goalsPer90 * usual, onTargetRate: onTarget * usual,
      }]
    })
    .sort((a, b) => b.goalRate - a.goalRate)
    .slice(0, limit)
}

/** Chances for one match, given how many goals the side is expected to score compared with its usual level. */
export const scoringChance = (form: Pick<PlayerForm, 'goalRate'>, scale: number) => 1 - Math.exp(-form.goalRate * scale)
/** Shots on target vary more between matches than goals do, so this curve is flatter. */
export const onTargetChance = (form: Pick<PlayerForm, 'onTargetRate'>, scale: number) => 1 - (1 + (form.onTargetRate * scale) / 4) ** -4
