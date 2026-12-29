import { heldBack } from '@/lib/model/schedule'
import { describe, expect, it } from 'vitest'
import { dateIn } from '@/lib/data/dates'
import { sampleDay, sampleMatch } from '@/lib/data/sample'
import { analyse, priceBuilder, tellingScores } from '@/lib/model/analyse'
import { countGrid, cornerGrid, impliedGoalMeans, outcomes, probability, scoreGrid } from '@/lib/model/distributions'
import { buildLegs, chance, matchStates, RUN, runsOf, leadPicks, type Counts } from '@/lib/model/markets'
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
  it.each(slate.map((x) => [x.match.id, x] as const))('%s has twelve different, compatible picks', (_, { a }) => {
    expect(a.card).toHaveLength(12)
    expect(new Set(a.card.map((c) => c.label)).size).toBe(12)
    const legs = a.card.map((c) => a.legs.find((l) => l.label === c.label)!)
    expect(legs[0]!.group).toBe('result')
    for (const [i, x] of legs.entries()) for (const y of legs.slice(i + 1)) if (x.kind === y.kind) expect(priceBuilder(a, [x, y]).jointModel).toBeGreaterThan(0.05)
  })
  it.each(slate.map((x) => [x.match.id, x] as const))('%s lists winning scores for the favored side, likeliest first', (_, { match, a }) => {
    const { favorite, wins, draw } = a.scores
    const home = a.outcomes.find((o) => o.side === 'home')!.model >= a.outcomes.find((o) => o.side === 'away')!.model
    expect(favorite).toBe(home ? match.home.short : match.away.short)
    expect(wins).toHaveLength(3)
    for (const s of wins) expect(home ? s.h > s.a : s.a > s.h).toBe(true)
    expect(wins.map((s) => s.p)).toEqual(wins.map((s) => s.p).sort((x, y) => y - x))
    expect(draw.h).toBe(draw.a)
  })
  it('shows scores that fit the match, not the same ones everywhere', () => {
    const top = (h: number, a: number) => tellingScores(scoreGrid(h, a)).map((s) => `${s.h}:${s.a}`)
    expect(top(1.5, 1.2)).toContain('1:1')
    expect(top(2.9, 0.8)).toEqual(expect.arrayContaining(['3:0', '4:0']))
    expect(top(1.0, 2.0)).toContain('0:3')
    expect(top(1.2, 0.9)).toContain('0:0')
  })
  it('varies the picks from match to match', () => {
    expect(new Set(slate.flatMap((x) => x.a.card.map((c) => x.a.legs.find((l) => l.label === c.label)!.group))).size).toBeGreaterThan(10)
  })
  it('calls a bet only when a price is far better than the market average', () => {
    const generous = slate.flatMap(({ match }) => (match.odds ? [analyse({ ...match, odds: { ...match.odds, best: { ...match.odds.best, h2h: match.odds.best.h2h.map((d) => d * 1.3) as [number, number, number] } } }).action] : []))
    expect(new Set(slate.map((x) => x.a.action))).toEqual(new Set(['PASS']))
    expect(new Set(generous)).toEqual(new Set(['BET', 'WAIT FOR LINEUPS']))
  })
})

describe('markets', () => {
  const states = matchStates(scoreGrid(1.6, 1.1))
  it('splits scores into halves without changing the full-time chances', () => {
    expect(chance(states, () => true)).toBeCloseTo(1, 6)
    expect(chance(states, (h, a) => h > a)).toBeCloseTo(outcomes(scoreGrid(1.6, 1.1))[0], 3)
    expect(states.reduce((t, [, , h1, a1, p]) => t + p * (h1 + a1), 0) / 2.7).toBeCloseTo(0.448, 2)
  })
  it('leads with the result, goals, a side’s goals and corners', () => {
    const corners = { grid: countGrid(6, 4, 1.4), usual: countGrid(5.4, 4.6, 1.4) }
    const groups = (counts: Counts) => leadPicks(buildLegs({ home: 'A', away: 'B', states, market: null, counts, marketCorners: null, odds: null }), states).map((l) => l.group)
    const withCorners = groups({ corners })
    expect(withCorners.slice(0, 4).map((g) => g.replace(/^(home|away)/, 'team'))).toEqual(['result', 'goals', 'teamGoals', 'corners'])
    expect(groups({})).toEqual(withCorners.filter((g) => g !== 'corners'))
  })
  it('prices bets on the order of the goals', () => {
    const legs = buildLegs({ home: 'A', away: 'B', states, market: null, counts: {}, marketCorners: null, odds: null })
    const p = (id: string) => legs.find((l) => l.id === id)!.model
    expect(p('firstGoal:home') + p('firstGoal:away') + p('firstGoal:none')).toBeCloseTo(1, 6)
    // With goals arriving evenly, first and last are won by each side equally often.
    expect(p('firstGoal:home')).toBeCloseTo(p('lastGoal:home'), 3)
    expect(p('lead:home1')).toBeGreaterThan(p('result:A win'))
    expect(p('lead:home2up')).toBeGreaterThan(p('result:A win'))
    expect(p('lead:home1')).toBeGreaterThan(p('lead:home2up'))
    // 1-0 at half-time and 2-1 at the end goes through 2-0 or 1-1, equally often.
    const led2 = [...runsOf(2, 1, 1, 0)].reduce((t, [run, share]) => t + (run & RUN.homeLed2 ? share : 0), 0)
    expect(led2).toBeCloseTo(0.5, 6)
  })
  it('settles each market by its rule', () => {
    const legs = buildLegs({ home: 'A', away: 'B', states, market: null, counts: {}, marketCorners: null, odds: null })
    const wins = (id: string, ...s: [number, number, number, number]) => legs.find((l) => l.id === id)!.event(...s, 0)
    // Final score 2-1 after 0-1 at half-time.
    const s: [number, number, number, number] = [2, 1, 0, 1]
    expect(wins('htft:20', ...s)).toBe(true)
    expect(wins('either:home', ...s) && wins('either:away', ...s)).toBe(true)
    expect(wins('halves:2', ...s)).toBe(true)
    expect(wins('both:yes', ...s)).toBe(true)
    expect(wins('range:2-3', ...s)).toBe(true)
    expect(wins('handicap:A-1.5', ...s)).toBe(false)
    expect(wins('handicap:B1.5', ...s)).toBe(true)
    expect(wins('half2:A win', ...s)).toBe(true)
    expect(wins('mix:Bgg', ...s)).toBe(true)
    expect(wins('dcBtts:A or drawng', ...s)).toBe(false)
  })
  it('treats a draw as a refund for draw no bet', () => {
    const legs = buildLegs({ home: 'A', away: 'B', states, market: null, counts: {}, marketCorners: null, odds: null })
    const p = (id: string) => legs.find((l) => l.id === id)!.model
    expect(p('dnb:home') + p('dnb:away')).toBeCloseTo(1, 10)
  })
})

describe('bet builder', () => {
  const { a } = slate[1]!
  const leg = (id: string) => a.legs.find((l) => l.id === id)!
  it('prices correlated legs above their product', () => {
    const legs = [leg('result:Man City win'), leg('homeGoals:Man City goals o1.5')]
    const q = priceBuilder(a, legs)
    expect(q.jointModel).toBeGreaterThan(q.independent)
    expect(q.marginKept).toBeGreaterThan(0)
  })
  it('gives zero for legs that cannot both win', () => {
    expect(priceBuilder(a, [leg('goals:u2.5'), leg('goals:o3.5')]).jointModel).toBe(0)
  })
  it('matches the single-leg probability for one leg', () => {
    expect(priceBuilder(a, [leg('corners:Corners o9.5')]).jointModel).toBeCloseTo(leg('corners:Corners o9.5').model, 10)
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

describe('a side saving itself for its next match', () => {
  const { match } = slate[0]!
  const top = { ...match.home, short: 'West Brom', position: 3, table: { size: 24, played: 23 }, next: [{ label: 'Stoke (H)', tag: 'League' as const, days: 3, position: 2 }] }
  const bottom = { ...match.away, short: 'Preston', position: 24, table: { size: 24, played: 23 }, next: [] }
  it('is seen only between top and bottom, with a top side next within four days', () => {
    expect(heldBack(top, bottom)!.reason).toBe('West Brom may hold back: Stoke (2nd) in 3 days')
    expect(heldBack(bottom, top)).toBeNull()
    expect(heldBack({ ...top, position: 7 }, bottom)).toBeNull()
    expect(heldBack(top, { ...bottom, position: 18 })).toBeNull()
    expect(heldBack({ ...top, next: [{ ...top.next[0]!, days: 5 }] }, bottom)).toBeNull()
    expect(heldBack({ ...top, next: [{ ...top.next[0]!, position: 9 }] }, bottom)).toBeNull()
    expect(heldBack({ ...top, table: { size: 24, played: 5 } }, bottom)).toBeNull()
  })
  it('lowers its expected goals by 5% and leaves the other side alone', () => {
    const [saving, usual] = [analyse({ ...match, home: top, away: bottom }), analyse({ ...match, home: { ...top, next: [] }, away: bottom })]
    expect(saving.goals.home / usual.goals.home).toBeCloseTo(0.95)
    expect(saving.goals.away).toBeCloseTo(usual.goals.away)
    expect(saving.saving!.team).toBe('West Brom')
  })
})
