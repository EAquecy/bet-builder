import type { Coach, Formation, StyleTag } from '@/lib/data/types'

interface System {
  label: string
  test: (c: Coach) => boolean
}

const has = (...styles: StyleTag[]) => (c: Coach) => styles.some((s) => c.styles.includes(s))
const plays = (...formations: Formation[]) => (c: Coach) => c.formation !== null && formations.includes(c.formation)
const both = (a: (c: Coach) => boolean, b: (c: Coach) => boolean) => (c: Coach) => a(c) && b(c)

interface TrumpRule {
  id: string
  winner: System
  loser: System
  points: number
  why: string
}

/**
 * Matchup priors. Each rule says which system tends to trouble the other, and by how much on a
 * 10-point scale. They are editorial judgments, not fitted coefficients, so their effect on the
 * goal model is deliberately small.
 */
export const TRUMP_RULES: TrumpRule[] = [
  {
    id: 'box-vs-press',
    winner: { label: 'Structured 3-2-5 Positional Play', test: (c) => c.styles.includes('Positional Play') && c.inPossession === '3-2-5' },
    loser: { label: 'High press without a compact block', test: (c) => c.styles.includes('Gegenpressing') && !c.styles.includes('Compact Mid-Block') },
    points: 4,
    why: 'Five build-up players outnumber the first pressing line, and the front five pin the back line behind it.',
  },
  {
    id: 'block-vs-wingbacks',
    winner: { label: 'Compact 4-4-2 Mid-Block', test: both(plays('4-4-2'), has('Compact Mid-Block')) },
    loser: { label: 'Wing-back 3-4-2-1', test: plays('3-4-2-1') },
    points: 4,
    why: 'Two banks of four double up on the wing-backs and leave the two number tens no space between the lines.',
  },
  {
    id: 'box-midfield-vs-pivot',
    winner: { label: '4-2-2-2 Central Counter-Press', test: both(plays('4-2-2-2'), has('Vertical Counter-Press', 'Gegenpressing')) },
    loser: { label: 'Single-pivot 4-3-3', test: plays('4-3-3') },
    points: 5,
    why: 'Two strikers and two narrow tens surround the lone pivot, so turnovers happen in front of goal.',
  },
  {
    id: 'bait-vs-press',
    winner: { label: 'Bait-the-Press build-up', test: has('Bait-the-Press') },
    loser: { label: 'Aggressive Gegenpressing', test: has('Gegenpressing') },
    points: 3,
    why: 'Holding the ball deep draws the press forward and opens the space behind it.',
  },
  {
    id: 'counterpress-vs-bait',
    winner: { label: 'Vertical Counter-Press', test: has('Vertical Counter-Press') },
    loser: { label: 'Bait-the-Press build-up', test: both(has('Bait-the-Press'), (c) => !c.styles.includes('Compact Mid-Block')) },
    points: 2,
    why: 'Central traps punish risky passes from the goalkeeper and centre-backs.',
  },
  {
    id: 'block-vs-positional',
    winner: { label: 'Back-five Compact Mid-Block', test: both(plays('3-5-2', '5-3-2'), has('Compact Mid-Block')) },
    loser: { label: 'Positional Play', test: has('Positional Play') },
    points: 2,
    why: 'Five defenders match a front five man for man, and two strikers stay high for the counter.',
  },
  {
    id: 'wingbacks-vs-4231',
    winner: { label: 'Wing-back overloads', test: plays('3-4-2-1') },
    loser: { label: '4-2-3-1', test: plays('4-2-3-1') },
    points: 2,
    why: 'Wing-back plus wide ten makes two against one on the full-back whenever the winger is slow to recover.',
  },
  {
    id: 'width-vs-narrow',
    winner: { label: 'Wide 4-2-3-1', test: plays('4-2-3-1') },
    loser: { label: 'Narrow 4-2-2-2', test: plays('4-2-2-2') },
    points: 2,
    why: 'Switches of play reach the winger before a narrow midfield can slide across.',
  },
]

export interface TacticalFinding {
  id: string
  side: 'home' | 'away'
  winner: string
  loser: string
  points: number
  why: string
}

export interface TacticalEdge {
  /** -10 (away side favored) to +10 (home side favored). Null when a coach has no profile. */
  score: number | null
  findings: TacticalFinding[]
}

const profiled = (c: Coach | null): c is Coach => c !== null && c.formation !== null

export function tacticalEdge(home: Coach | null, away: Coach | null): TacticalEdge {
  if (!profiled(home) || !profiled(away)) return { score: null, findings: [] }
  const findings: TacticalFinding[] = []
  for (const r of TRUMP_RULES) {
    const homeWins = r.winner.test(home) && r.loser.test(away)
    const awayWins = r.winner.test(away) && r.loser.test(home)
    // A rule that applies in both directions cancels out.
    if (homeWins === awayWins) continue
    findings.push({
      id: r.id,
      side: homeWins ? 'home' : 'away',
      winner: r.winner.label,
      loser: r.loser.label,
      points: r.points,
      why: r.why,
    })
  }
  const raw = findings.reduce((a, f) => a + (f.side === 'home' ? f.points : -f.points), 0)
  return { score: Math.max(-10, Math.min(10, raw)), findings }
}

export const clashTag = (home: Coach | null, away: Coach | null) =>
  profiled(home) && profiled(away) ? `${home.formation} v ${away.formation}` : 'No profile'
