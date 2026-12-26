import { describe, expect, it } from 'vitest'
import { dateIn } from '@/lib/data/dates'
import { sampleDay, sampleMatch } from '@/lib/data/sample'
import { analyse, priceBuilder } from '@/lib/model/analyse'
import { cornerGrid, impliedGoalMeans, outcomes, probability, scoreGrid } from '@/lib/model/distributions'
import { TRUMP_RULES, tacticalEdge } from '@/lib/model/tactics'
import { COACHES, findCoach } from '@/lib/data/coaches'

const slate = sampleDay('2026-12-26').map((match) => ({ match, a: analyse(match) }))

describe('distributions', () => {
  it('sum to one and keep their means', () => {
    const g = scoreGrid(1.7, 1.1)
    expect(probability(g, () => true)).toBeCloseTo(1, 10)
    const c = cornerGrid(5.5, 4.5)
    const mean = c.reduce((a, row, h) => a + row.reduce((b, p, k) => b + p * (h + k), 0), 0)
    expect(mean).toBeCloseTo(10, 2)
  })
  it('recovers goal means from the prices they produce', () => {
    const g = scoreGrid(1.8, 0.95)
    const found = impliedGoalMeans(outcomes(g), { line: 2.5, over: probability(g, (h, a) => h + a > 2.5) })
    expect(found.home).toBeCloseTo(1.8, 1)
    expect(found.away).toBeCloseTo(0.95, 1)
  })
})

describe('prediction card', () => {
  it.each(slate.map((x) => [x.match.id, x] as const))('%s has the eight lines and a consistent score', (_, { match, a }) => {
    const { home, away } = match
    expect(a.card).toHaveLength(8)
    expect(a.card[0]!.label).toBe('FT')
    expect(a.card[1]!.label).toBe('1st half')
    expect(a.card[2]!.label).toBe('FT over goals')
    expect(a.card[3]!.label).toBe('HT goals')
    expect(a.card[6]!.label).toBe('FT (corners)')
    const [h, g] = a.card[7]!.value.split(' ')[0]!.split(':').map(Number) as [number, number]
    const [side, line] = a.card[2]!.value.split(' ')
    expect(side === 'over' ? h + g > Number(line) : h + g < Number(line)).toBe(true)
    for (const c of a.card.slice(4, 6)) {
      const goals = c.label.startsWith(home.short) ? h : g
      expect(c.label.endsWith('over') ? goals > Number(c.value) : goals < Number(c.value)).toBe(true)
    }
    const ft = a.card[0]!.value
    if (ft === `${home.short} win`) expect(h).toBeGreaterThan(g)
    if (ft === `${away.short} win`) expect(g).toBeGreaterThan(h)
  })
  it('shows every action type on the sample slate', () => {
    expect(new Set(slate.map((x) => x.a.action))).toEqual(new Set(['BET', 'PASS', 'WAIT FOR LINEUPS']))
  })
})

describe('bet builder', () => {
  const { a } = slate[1]!
  const leg = (id: string) => a.legs.find((l) => l.id === id)!
  it('prices correlated legs above their product', () => {
    const legs = [leg('result:Man City win'), leg('homeGoals:o1.5')]
    const q = priceBuilder(a, legs)
    expect(q.jointModel).toBeGreaterThan(q.independent)
    expect(q.marginKept).toBeGreaterThan(0)
  })
  it('gives zero for legs that cannot both win', () => {
    expect(priceBuilder(a, [leg('goals:u2.5'), leg('goals:o3.5')]).jointModel).toBe(0)
  })
  it('matches the single-leg probability for one leg', () => {
    expect(priceBuilder(a, [leg('corners:o9.5')]).jointModel).toBeCloseTo(leg('corners:o9.5').model, 10)
  })
})

describe('tactics', () => {
  it('is antisymmetric', () => {
    const coaches = Object.values(COACHES)
    for (const x of coaches) for (const y of coaches) expect(tacticalEdge(x, y).score! + tacticalEdge(y, x).score!).toBe(0)
  })
  it('includes the three matchups named in the brief', () => {
    expect(TRUMP_RULES.map((r) => r.id)).toEqual(expect.arrayContaining(['box-vs-press', 'block-vs-wingbacks', 'box-midfield-vs-pivot']))
  })
  it('finds coaches by provider spelling', () => {
    expect(findCoach('M. Arteta')?.name).toBe('Mikel Arteta')
    expect(findCoach('José Mário dos Santos Mourinho Félix')?.name).toBe('José Mourinho')
    expect(findCoach('A. Slot')).toBeNull()
  })
})

describe('sample slate', () => {
  it('can be reloaded by id and rejects unknown ids', () => {
    const id = slate[0]!.match.id
    expect(sampleMatch(id)).toEqual(slate[0]!.match)
    expect(sampleMatch('nope-2026-12-26')).toBeNull()
    expect(sampleMatch('chelsea-arsenal-2026-99-99')).toBeNull()
  })
  it('uses the local calendar date', () => {
    expect(dateIn('Pacific/Auckland', '2026-12-26T12:30:00Z')).toBe('2026-12-27')
    expect(dateIn('America/Los_Angeles', '2026-12-26T05:00:00Z')).toBe('2026-12-25')
  })
})
