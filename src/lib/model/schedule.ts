import type { FixtureTag, TeamContext } from '@/lib/data/types'

export type RotationRisk = 'Low' | 'Medium' | 'High'

export interface RotationAudit {
  risk: RotationRisk | null
  points: number
  reasons: string[]
}

const EUROPE: FixtureTag[] = ['Champions League', 'Europa League', 'Conference League']
const BIG: FixtureTag[] = [...EUROPE, 'Derby', 'Relegation Six-Pointer']

export function rotationAudit(team: TeamContext): RotationAudit {
  if (!team.previous && team.next.length === 0) return { risk: null, points: 0, reasons: ['Schedule not loaded.'] }
  let points = 0
  const reasons: string[] = []
  const prev = team.previous
  if (prev) {
    const rest = Math.abs(prev.days)
    if (rest <= 3) {
      points += 2
      reasons.push(`Only ${rest} days since the last match.`)
    } else if (rest === 4) {
      points += 1
      reasons.push('Four days since the last match, one short of a normal week.')
    }
    if (EUROPE.includes(prev.tag)) {
      points += 1
      reasons.push(`Coming off a ${prev.tag} tie.`)
    }
  }
  const upcoming = team.next[0]
  if (upcoming?.tag === 'Winter Break') {
    points -= 1
    reasons.push('A break follows, so there is no reason to hold players back.')
  } else if (upcoming) {
    if (upcoming.days <= 4) {
      points += 1
      reasons.push(`Next match is ${upcoming.days} days away.`)
    }
    if (BIG.includes(upcoming.tag)) {
      points += 1
      reasons.push(`Next up is a priority fixture (${upcoming.tag}).`)
    }
  }
  if (reasons.length === 0) reasons.push('Normal rest either side of this match.')
  points = Math.max(0, points)
  return { risk: points >= 4 ? 'High' : points >= 2 ? 'Medium' : 'Low', points, reasons }
}

const ORDER: RotationRisk[] = ['Low', 'Medium', 'High']
export const highestRisk = (...risks: (RotationRisk | null)[]): RotationRisk | null =>
  risks.reduce<RotationRisk | null>((a, r) => (r && (!a || ORDER.indexOf(r) > ORDER.indexOf(a)) ? r : a), null)

export interface HeldBack {
  team: string
  /** Why the team may save itself, in words. */
  reason: string
}

/**
 * How many fewer goals a side at the top scores against one at the bottom when another top side comes next within four days.
 * On 158 such matches since 2017 it scored 16% less than the odds implied, against 7% less in other matches between top and bottom sides.
 * The gap could be luck, so only about half of it counts. See scripts/backtest-next.ts.
 */
export const HOLD_BACK = 0.05
const SOON = 4
/** Before this the table says little. */
const SETTLED = 8

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`

/** A side in the top quarter of the table that meets one in the bottom quarter, with another from the top quarter next, within days. */
export function heldBack(team: TeamContext, opponent: TeamContext): HeldBack | null {
  const { table, position } = team
  if (!table || !position || !opponent.position || table.played < SETTLED) return null
  const quarter = Math.round(table.size / 4)
  const next = team.next.find((m) => m.tag === 'League')
  if (position > quarter || opponent.position <= table.size - quarter || !next?.position || next.position > quarter || next.days > SOON) return null
  const name = next.label.replace(/ \([HA]\)$/, '')
  return { team: team.short, reason: `${team.short} may hold back: ${name} (${ordinal(next.position)}) ${next.days === 1 ? 'tomorrow' : `in ${next.days} days`}` }
}
