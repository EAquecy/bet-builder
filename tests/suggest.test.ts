import { describe, expect, it } from 'vitest'
import { sampleDay } from '@/lib/data/sample'
import { LIKELY, analyse, priceBuilder } from '@/lib/model/analyse'
import { acrossMatches, sameMatch, sameMatchPicks } from '@/lib/model/suggest'

const rows = sampleDay('2026-12-26').map((match) => ({ match: { ...match, status: 'scheduled' as const }, analysis: analyse(match) }))

describe('suggested bet builders', () => {
  it('builds safe and daring picks inside one match, priced together', () => {
    for (const row of rows) {
      for (const mood of ['safe', 'daring'] as const) {
        const s = sameMatch(row, mood)!
        const legs = s.picks.map((x) => x.leg)
        expect(legs.length).toBeGreaterThanOrEqual(2)
        expect(new Set(legs.map((l) => l.group)).size).toBe(legs.length)
        expect(s.p).toBeCloseTo(priceBuilder(row.analysis, legs).jointModel)
        expect(s.p).toBeLessThanOrEqual(mood === 'safe' ? 0.72 : 0.2)
        expect(s.fairOdds).toBeCloseTo(1 / s.p)
      }
    }
  })
  it('uses each match once across matches and multiplies the chances', () => {
    for (const s of [...acrossMatches(rows, 'safe'), ...acrossMatches(rows, 'daring')]) {
      expect(new Set(s.picks.map((x) => x.match.id)).size).toBe(s.picks.length)
      expect(s.p).toBeCloseTo(s.picks.reduce((a, x) => a * x.leg.model, 1))
    }
  })
  it('has a combination for every match, however many there are', () => {
    for (const mood of ['safe', 'daring'] as const) expect(new Set(sameMatchPicks(rows, mood).map((s) => s.picks[0]!.match.id)).size).toBe(rows.length)
  })
  it('leaves out matches that have started', () => {
    const started = rows.map((r) => ({ ...r, match: { ...r.match, status: 'started' as const } }))
    expect(sameMatch(started[0]!, 'safe')).toBeNull()
    expect(acrossMatches(started, 'daring')).toEqual([])
  })
})

describe('highlighted lines', () => {
  it('marks at most three, all above the threshold', () => {
    for (const { analysis } of rows) {
      const likely = analysis.card.filter((c) => c.likely)
      expect(likely.length).toBeLessThanOrEqual(3)
      expect(likely.every((c) => c.p >= LIKELY)).toBe(true)
    }
  })
})
