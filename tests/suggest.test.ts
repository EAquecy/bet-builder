import { describe, expect, it } from 'vitest'
import { sampleDay } from '@/lib/data/sample'
import { bandOf } from '@/lib/bands'
import { analyse, priceBuilder } from '@/lib/model/analyse'
import { adjust, kindOf } from '@/lib/model/learn'
import { acrossMatches, sameMatch, sameMatchPicks, withLessons } from '@/lib/model/suggest'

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
  it('shows the same chance for a pick as the match card', () => {
    let shared = 0
    for (const row of rows) for (const mood of ['safe', 'daring'] as const) {
      const s = sameMatch(row, mood)!
      const now = withLessons(s)
      now.picks.forEach(({ leg }, i) => {
        expect(leg.model).toBe(adjust(s.picks[i]!.leg.model, kindOf(leg.id, row.match.home.short, row.match.away.short)))
        const card = row.analysis.card.find((c) => c.id === leg.id)
        if (card) { shared++; expect(leg.model).toBeCloseTo(card.p, 10) }
        expect(now.p).toBeLessThanOrEqual(leg.model)
      })
    }
    expect(shared).toBeGreaterThan(0)
  })
  it('takes every safe pick from the match card, with its wording and chance', () => {
    // A card saved in the morning can hold slightly different chances from the ones worked out now.
    const saved = rows.map((r) => ({ ...r, analysis: { ...r.analysis, card: r.analysis.card.map((c) => ({ ...c, p: c.p - 0.01 })) } }))
    for (const day of [rows, saved]) {
      const safe = [...day.map((r) => sameMatch(r, 'safe')!), ...acrossMatches(day, 'safe')].map(withLessons)
      expect(safe.length).toBeGreaterThan(day.length)
      for (const { match, leg } of safe.flatMap((s) => s.picks)) {
        const on = day.find((r) => r.match.id === match.id)!.analysis.card.find((c) => c.id === leg.id)
        expect(on).toMatchObject({ label: leg.label, p: leg.model })
      }
    }
  })
  it('leaves out matches that have started', () => {
    const started = rows.map((r) => ({ ...r, match: { ...r.match, status: 'started' as const } }))
    expect(sameMatch(started[0]!, 'safe')).toBeNull()
    expect(acrossMatches(started, 'daring')).toEqual([])
  })
})

describe('chance colors', () => {
  it('follows the percentage as shown', () => {
    expect([0.1, 0.5, 0.504, 0.505, 0.51, 0.65, 0.66, 0.75, 0.754, 0.76, 0.854, 0.86, 1].map(bandOf)).toEqual(['red', 'red', 'red', 'orange', 'orange', 'orange', 'amber', 'amber', 'amber', 'light', 'light', 'green', 'green'])
  })
})

describe('bets outside the Bet Builder', () => {
  it('stay off the cards', () => {
    for (const { analysis } of rows) expect(analysis.card.filter((c) => /^(homeCards|awayCards|fouls):/.test(c.id))).toEqual([])
  })
})
