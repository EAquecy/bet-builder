import { describe, expect, it } from 'vitest'
import { arbitrage, comboMarginKept, edgeVerdict, expectedValue, middle, probabilityGap } from '@/lib/quant/edge'
import { fullKelly, growthRate, logGrowth, simulateBankrolls, stakePlan, zeroGrowthFraction } from '@/lib/quant/kelly'
import { priceRatio, probabilityShift, requiredSample, trackRecord } from '@/lib/quant/clv'
import { devigPower, devigProportional, devigShin, formatOdds, overround, parseOdds, sum } from '@/lib/quant/odds'

describe('odds formats', () => {
  it('parses each format to decimal', () => {
    expect(parseOdds('2.5', 'decimal')).toBe(2.5)
    expect(parseOdds('+150', 'american')).toBe(2.5)
    expect(parseOdds('-200', 'american')).toBe(1.5)
    expect(parseOdds('3/2', 'fractional')).toBe(2.5)
    expect(parseOdds('evens', 'fractional')).toBe(2)
  })
  it.each([['1', 'decimal'], ['abc', 'decimal'], ['', 'decimal'], ['50', 'american'], ['3/0', 'fractional'], ['0/3', 'fractional']] as const)('rejects %s as %s', (text, format) => {
    expect(parseOdds(text, format)).toBeNull()
  })
  it('formats back', () => {
    expect(formatOdds(2.5, 'american')).toBe('+150')
    expect(formatOdds(1.5, 'american')).toBe('-200')
    expect(formatOdds(2.5, 'fractional')).toBe('3/2')
  })
})

describe('margin removal', () => {
  const odds = [1.57, 4.3, 6]
  it('computes the overround', () => expect(overround([1.9, 1.9])).toBeCloseTo(0.052632, 6))
  it('returns probabilities that sum to one', () => {
    for (const p of [devigProportional(odds), devigPower(odds).p, devigShin(odds).p]) expect(sum(p)).toBeCloseTo(1, 10)
  })
  it('solves the power exponent above one when there is margin', () => {
    const { k } = devigPower(odds)
    expect(k).toBeGreaterThan(1)
    expect(sum(odds.map((d) => (1 / d) ** k))).toBeCloseTo(1, 10)
  })
  it('matches the additive method for two outcomes under Shin, a known identity', () => {
    const q = [0.7, 0.36]
    const { p, z } = devigShin(q.map((x) => 1 / x))
    expect(p[0]).toBeCloseTo(0.7 - 0.03, 8)
    expect(p[1]).toBeCloseTo(0.36 - 0.03, 8)
    expect(z).toBeGreaterThan(0)
  })
  it('takes more from longshots than proportional scaling does', () => {
    const base = devigProportional(odds)[2]!
    expect(devigPower(odds).p[2]).toBeLessThan(base)
    expect(devigShin(odds).p[2]).toBeLessThan(base)
  })
  it('handles a book with no margin', () => {
    expect(devigShin([2.1, 2.1])).toEqual({ p: [0.5, 0.5], z: 0 })
    expect(devigPower([2.1, 2.1]).k).toBeLessThan(1)
  })
})

describe('edge', () => {
  it('computes EV and gap', () => {
    expect(expectedValue(0.55, 2)).toBeCloseTo(0.1)
    expect(probabilityGap(0.55, 2)).toBeCloseTo(0.05)
  })
  it('passes when the gap is inside error plus cost', () => {
    expect(edgeVerdict(0.034, 0.03, 0.005)).toBe('pass')
    expect(edgeVerdict(0.036, 0.03, 0.005)).toBe('bet')
  })
  it('locks a return with equal payouts', () => {
    const odds = [2.1, 2.1]
    const r = arbitrage(odds)
    expect(r.isLock).toBe(true)
    expect(r.lockedReturn).toBeCloseTo(0.05)
    r.shares.forEach((s, i) => expect(s * odds[i]!).toBeCloseTo(1.05))
  })
  it('breaks even on a middle at exactly the stated frequency', () => {
    const m = middle(2.5, 1.95, 3.5, 1.9)
    expect(m.window).toEqual([3])
    const w = m.breakEvenFrequency
    expect((1 - w) * m.outside + w * m.inside).toBeCloseTo(0, 12)
  })
  it('compounds margin', () => {
    const leg = { p: 0.5, d: 1.9 }
    expect(comboMarginKept([leg])).toBeCloseTo(0.05)
    expect(comboMarginKept([leg, leg, leg])).toBeCloseTo(1 - 0.95 ** 3)
  })
})

describe('Kelly', () => {
  it('matches the textbook case and peaks there', () => {
    const f = fullKelly(0.55, 2)
    expect(f).toBeCloseTo(0.1)
    expect(growthRate(0.55, 2, f)).toBeGreaterThan(growthRate(0.55, 2, f - 0.01))
    expect(growthRate(0.55, 2, f)).toBeGreaterThan(growthRate(0.55, 2, f + 0.01))
  })
  it('has zero growth near twice Kelly', () => {
    const zero = zeroGrowthFraction(0.55, 2)!
    expect(logGrowth(0.55, 2, zero)).toBeCloseTo(0, 10)
    expect(zero / 0.2).toBeCloseTo(1, 1)
  })
  it('limits the stake to the exposure still available', () => {
    const plan = stakePlan(1000, 0.55, 2, 0.5, 0.05, 0.02)
    expect(plan.capped).toBe(true)
    expect(plan.stake).toBeCloseTo(30)
    expect(stakePlan(1000, 0.4, 2, 1, 0.05).stake).toBe(0)
  })
  it('simulates medians close to the closed form', () => {
    const { outcomes } = simulateBankrolls({ p: 0.55, d: 2, bets: 400, paths: 3000, seed: 7 })
    for (const o of outcomes) expect(Math.abs(Math.log(o.median) - 400 * logGrowth(0.55, 2, o.fraction))).toBeLessThan(0.45)
    expect(outcomes[0]!.medianMaxDrawdown).toBeLessThan(outcomes[3]!.medianMaxDrawdown)
  })
})

describe('closing line and sample size', () => {
  it('computes CLV', () => {
    expect(priceRatio(2.1, 2)).toBeCloseTo(0.05)
    expect(probabilityShift(2.1, 2)).toBeCloseTo(0.5 - 1 / 2.1)
  })
  it('computes the required sample', () => {
    expect(requiredSample(1, 0.05)).toBe(2172)
    expect(requiredSample(1, 0.05, 1.645)).toBe(1083)
    expect(requiredSample(1, -0.01)).toBeNull()
  })
  it('summarises settled bets, ignoring open ones for profit', () => {
    const r = trackRecord([
      { stake: 10, entryOdds: 2.5, closeOdds: 2.4, result: 'win' },
      { stake: 10, entryOdds: 2, closeOdds: null, result: 'loss' },
      { stake: 10, entryOdds: 2, closeOdds: null, result: 'push' },
      { stake: 99, entryOdds: 2, closeOdds: null, result: 'open' },
    ])
    expect(r).toMatchObject({ settled: 3, staked: 30, profit: 5, closed: 1 })
    expect(r.roi).toBeCloseTo(1 / 6)
  })
})
