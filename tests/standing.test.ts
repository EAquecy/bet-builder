import { describe, expect, it } from 'vitest'
import { liveDetail } from '@/lib/data/public/bsd'
import { sampleDay } from '@/lib/data/sample'
import type { LiveScore, Match } from '@/lib/data/types'
import { standing } from '@/lib/model/standing'

const base = sampleDay('2026-12-26')[0]!
const [home, away] = [base.home.short, base.away.short]
const person = (name: string, short: string) => ({ name, short, number: null, position: null })
const eleven = (...starters: ReturnType<typeof person>[]) => ({ formation: null, starters, substitutes: [] })
const lineups = { home: eleven(person('Adam Striker', 'A. Striker'), person('Ben Runner', 'B. Runner')), away: eleven() }
const detail: NonNullable<LiveScore['detail']> = {
  at: '', stats: { corners: [5, 3], shots: [4, 9] }, yellows: [1, 1], reds: [0, 0], run: [[1, 0]],
  scorers: { home: ['A. Striker'], away: [] }, assists: { home: [], away: [] }, booked: { home: [], away: [] },
}
const live: LiveScore = { state: 'live', score: [1, 0], minute: 30, ht: null, firstHalf: true, detail }
const at = (id: string, over: Partial<LiveScore> = {}) => standing({ ...base, lineups, live: { ...live, ...over } } as Match, id)

describe('live standing of a pick', () => {
  it('settles a pick only when nothing can change it any more', () => {
    expect(at('corners:Corners o7.5')).toEqual({ state: 'in', text: '8 corners' })
    expect(at(`homeCorners:${home} corners u4.5`)).toEqual({ state: 'out', text: '5 corners' })
    expect(at(`awayCorners:${away} corners u4.5`)).toEqual({ state: 'ahead', text: '3 corners' })
    expect(at('goals:o1.5')).toEqual({ state: 'behind', text: '1 goal' })
    expect(at(`result:${home} win`)).toEqual({ state: 'ahead', text: '1:0' })
    expect(at(`result:${home} win`, { state: 'finished', ht: [1, 0], firstHalf: false })!.state).toBe('in')
    expect(at('points:o25.5')).toEqual({ state: 'behind', text: '20 points' })
  })
  it('keeps the halves apart', () => {
    expect(at('half1Goals:1st half: goals o0.5')!.state).toBe('in')
    expect(at('half2Goals:2nd half: goals o0.5')!.state).toBe('waiting')
    expect(at('half2Goals:2nd half: goals o0.5', { firstHalf: false, ht: [1, 0] })).toEqual({ state: 'behind', text: '0:0 in the 2nd half' })
    expect(at('half1Goals:1st half: goals o0.5', { firstHalf: false, ht: [0, 0] })!.state).toBe('out')
  })
  it('knows scorers, and says so when a figure is not reported live', () => {
    expect(at(`player:${home}:Adam Striker`)).toEqual({ state: 'in', text: '1 goal' })
    expect(at(`player:${home}:Adam Striker:shots1`)!.state).toBe('in')
    expect(at(`player:${home}:Adam Striker:shots2`)!.state).toBe('unknown')
    expect(at(`player:${home}:Ben Runner`)!.state).toBe('behind')
    expect(at('corners:Corners o7.5', { detail: undefined })!.state).toBe('unknown')
    expect(at('goals:o1.5', { state: 'before', score: null })).toBeNull()
  })
  it('reads a count that is empty on both sides as none yet, and leaves own goals without a scorer', () => {
    const side = (over: object) => ({ total_shots: 2, corner_kicks: null, offsides: null, yellow_cards: null, ...over })
    const incidents = { incidents: [{ type: 'goal', goal_type: 'ownGoal', player: 'C. Unlucky', is_home: true, home_score: 1, away_score: 0 }] }
    const got = liveDetail({ stats: { stats: { home: side({ offsides: 1 }), away: side({}) } }, incidents }, [1, 0], new Date(0))!
    expect(got).toMatchObject({ yellows: [0, 0], reds: [0, 0], run: [[1, 0]], scorers: { home: [], away: [] } })
    expect(got.stats.corners).toEqual([0, 0])
    expect(got.stats.offsides).toBeUndefined()
    expect(liveDetail({ stats: { stats: {} }, incidents }, [1, 0], new Date(0))).toBeNull()
  })
})
