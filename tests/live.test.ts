import { describe, expect, it } from 'vitest'
import { findEvent, mapCoach, mapFixture, mapInjuries, mapOdds, mapSchedule, ratings, type AfFixture, type OaEvent } from '@/lib/data/live/map'
import { CARD_SIZE, analyse } from '@/lib/model/analyse'

const fixture = (over: Partial<{ id: number; date: string; status: string; league: number; name: string; home: [number, string]; away: [number, string]; goals: [number, number] }> = {}): AfFixture => ({
  fixture: { id: over.id ?? 1, date: over.date ?? '2026-12-26T15:00:00+00:00', status: { short: over.status ?? 'NS' }, venue: { name: 'Ground' } },
  league: { id: over.league ?? 39, name: over.name ?? 'Premier League', season: 2026 },
  teams: { home: { id: over.home?.[0] ?? 50, name: over.home?.[1] ?? 'Manchester City' }, away: { id: over.away?.[0] ?? 39, name: over.away?.[1] ?? 'Wolves' } },
  goals: { home: over.goals?.[0] ?? null, away: over.goals?.[1] ?? null },
})

const book = (key: string, h2h: [number, number, number], totals = true) => ({
  key, title: key,
  markets: [
    { key: 'h2h', outcomes: [{ name: 'Manchester City', price: h2h[0] }, { name: 'Wolverhampton Wanderers', price: h2h[2] }, { name: 'Draw', price: h2h[1] }] },
    ...(totals ? [{ key: 'totals', outcomes: [{ name: 'Over', price: 1.8, point: 2.5 }, { name: 'Under', price: 2.08, point: 2.5 }] }] : []),
  ],
})
const event: OaEvent = {
  commence_time: '2026-12-26T15:00:00Z', home_team: 'Manchester City', away_team: 'Wolverhampton Wanderers',
  bookmakers: [book('pinnacle', [1.3, 5.9, 10]), book('soft', [1.33, 5.5, 9.5], false)],
}
const other: OaEvent = { ...event, home_team: 'Manchester United', away_team: 'Fulham' }

describe('live adapters', () => {
  it('pairs fixtures with odds across spellings', () => {
    expect(findEvent(fixture(), [other, event])).toBe(event)
    expect(findEvent(fixture(), [other])).toBeNull()
    expect(findEvent(fixture({ date: '2026-12-27T15:00:00Z' }), [event])).toBeNull()
  })
  it('uses Pinnacle as the reference and the best price from any book', () => {
    const odds = mapOdds(event)!
    expect(odds.sharp.h2h).toEqual([1.3, 5.9, 10])
    expect(odds.best.h2h).toEqual([1.33, 5.9, 10])
    expect(odds.best.totals).toEqual([{ line: 2.5, over: 1.8, under: 2.08 }])
  })
  it('shrinks ratings towards average', () => {
    const row = (id: number, f: number, a: number) => ({ rank: id, team: { id, name: '' }, all: { played: 10, goals: { for: f, against: a } } })
    const r = ratings([row(1, 20, 10), row(2, 10, 20)])
    expect(r.get(1)!.attack).toBeCloseTo((20 + 9) / 16 / 1.5)
    expect(r.get(1)!.defence).toBeLessThan(1)
  })
  it('analyses a live match with and without prices', () => {
    const priced = mapFixture(fixture(), new Map(), mapOdds(event))!
    expect(analyse(priced).best).not.toBeNull()
    const bare = analyse(mapFixture(fixture(), new Map(), null)!)
    expect(bare).toMatchObject({ action: 'PASS', best: null })
    expect(bare.card).toHaveLength(CARD_SIZE)
  })
  it('never recommends a bet once a match has started', () => {
    expect(analyse(mapFixture(fixture({ status: '1H' }), new Map(), mapOdds(event))!).action).toBe('PASS')
  })
  it('ignores other leagues', () => expect(mapFixture(fixture({ league: 999 }), new Map(), null)).toBeNull())
  it('reads injuries once per player', () => {
    const x = { player: { name: 'A', type: 'Questionable', reason: 'Knock' }, team: { id: 50 } }
    expect(mapInjuries([x, x, { ...x, team: { id: 1 } }], 50)).toEqual([{ player: 'A', position: null, status: 'doubtful', reason: 'Knock', severity: 'Unrated' }])
  })
  it('picks the current coach and keeps the confirmed formation', () => {
    const career = (end: string | null) => [{ team: { id: 50 }, start: '2026-07-01', end }]
    const coach = mapCoach([{ name: 'Old Boss', career: career('2026-06-30') }, { name: 'E. Maresca', career: career(null) }], 50, '4-3-3')
    expect(coach).toMatchObject({ name: 'Enzo Maresca', formation: '4-3-3' })
  })
  it('splits the schedule around kickoff', () => {
    const s = mapSchedule(
      [fixture(), fixture({ date: '2026-12-22T20:00:00Z', status: 'FT', league: 2, goals: [1, 2] }), fixture({ date: '2026-12-30T20:00:00Z', name: 'FA Cup', league: 45 })],
      50, '2026-12-26T15:00:00+00:00',
    )
    expect(s.previous).toMatchObject({ tag: 'Champions League', result: 'L 1-2', days: -4 })
    expect(s.next).toEqual([{ label: 'Wolves (H)', tag: 'Cup', days: 4 }])
  })
})
