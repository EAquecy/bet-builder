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
