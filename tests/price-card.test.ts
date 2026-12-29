import { rawChance } from '@/lib/model/learn'
import { describe, expect, it } from 'vitest'
import { sampleDay } from '@/lib/data/sample'
import { analyse, priceBuilder } from '@/lib/model/analyse'
import { priceCard } from '@/lib/model/price-card'

const all = sampleDay('2026-12-26').map(analyse)
const a = all[0]!
const leg = (id: string) => a.legs.find((x) => x.id === id)!
const pick = (id: string) => ({ id, label: leg(id).label, p: leg(id).model })
const [homeWin, draw, , homeOrDraw] = a.legs.slice(0, 4).map((l) => pick(l.id)) as ReturnType<typeof pick>[]
const price = (...picks: ReturnType<typeof pick>[]) => {
  const { prices, total } = priceCard(a, picks)
  return { prices, total: total(picks.map((x) => x.id)) }
}

describe('card odds', () => {
  it('uses a quoted price as it is and marks the rest as estimates below the fair odds', () => {
    const quoted = leg(homeWin!.id).odds!
    expect(price(homeWin!).prices).toEqual([{ odds: quoted, estimated: false }])
    expect(price(homeWin!).total).toMatchObject({ estimated: false, p: homeWin!.p })
    expect(price(homeWin!).total!.odds).toBeCloseTo(quoted)
    const gg = pick('btts:yes')
    expect(price(gg).prices[0]!.estimated).toBe(true)
    expect(price(gg).prices[0]!.odds).toBeLessThan(1 / gg.p)
    // Double chance is worked out from two win prices, so it is not a quoted one.
    expect(price(homeOrDraw!).prices[0]!.estimated).toBe(true)
  })
  it('multiplies picks that have nothing to do with each other', () => {
    const { prices, total } = price(homeWin!, pick('corners:Corners o9.5'))
    expect(total!.odds).toBeCloseTo(prices[0]!.odds * prices[1]!.odds)
  })
  it('lowers the total for picks that tend to land together', () => {
    const { prices, total } = price(pick('goals:o2.5'), pick('btts:yes'))
    expect(total!.odds).toBeLessThan(prices[0]!.odds * prices[1]!.odds)
  })
  it('has no total for picks that exclude each other, or for none', () => {
    expect(price(homeWin!, draw!).total).toBeNull()
    expect(price().total).toBeNull()
  })
  it('agrees with the bet builder and never pays less for one more pick', () => {
    for (const x of all) {
      const { total } = priceCard(x, x.card)
      for (let n = 1, before = 0; n <= x.card.length; n++) {
        const picks = x.card.slice(0, n)
        const now = total(picks.map((c) => c.id))
        if (!now) break
        // The bet builder works from the scorelines alone, without what the app learned from earlier results.
        const learned = picks.reduce((a, c) => (a * c.p) / rawChance(c), 1)
        expect(now.p).toBeCloseTo(priceBuilder(x, picks.map((c) => x.legs.find((l) => l.id === c.id)!)).jointModel * learned, 6)
        expect(now.odds).toBeGreaterThanOrEqual(before)
        before = now.odds
      }
    }
  })
})
