/** Closing line value, track record and sample-size maths. */

export type BetResult = 'open' | 'win' | 'loss' | 'push'

export interface SettledLike {
  stake: number
  entryOdds: number
  closeOdds: number | null
  result: BetResult
}

export const priceRatio = (dEntry: number, dClose: number) => dEntry / dClose - 1
export const probabilityShift = (dEntry: number, dClose: number) => 1 / dClose - 1 / dEntry

/** Profit per unit staked. */
export function unitReturn(bet: SettledLike): number {
  if (bet.result === 'win') return bet.entryOdds - 1
  if (bet.result === 'loss') return -1
  return 0
}

export const profit = (bet: SettledLike) => bet.stake * unitReturn(bet)

export function mean(xs: readonly number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0
}

export function cumulative(xs: readonly number[]): number[] {
  let total = 0
  return xs.map((x) => (total += x))
}

export function sampleStdDev(xs: readonly number[]): number {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1))
}

/** One-sided critical values. 2.33 is the 1% level; the 5% level is 1.645. */
export const CRITICAL_VALUES = [
  { value: 2.33, label: '2.33 (1% one-sided)' },
  { value: 1.645, label: '1.645 (5% one-sided)' },
] as const

/** n = (t * sigma / edge)^2, rounded up. Null when there is no positive edge to confirm. */
export function requiredSample(sigma: number, edge: number, t = 2.33): number | null {
  if (edge <= 0 || sigma <= 0) return null
  return Math.ceil(((t * sigma) / edge) ** 2 - 1e-9)
}

export interface TrackRecord {
  settled: number
  staked: number
  profit: number
  roi: number
  /** Mean and standard deviation of profit per unit staked, each bet weighted equally. */
  meanReturn: number
  sigma: number
  tStat: number
  closed: number
  avgPriceRatio: number
  avgShift: number
}

export function trackRecord(bets: readonly SettledLike[]): TrackRecord {
  const settled = bets.filter((b) => b.result !== 'open')
  const returns = settled.map(unitReturn)
  const staked = settled.reduce((a, b) => a + b.stake, 0)
  const total = settled.reduce((a, b) => a + profit(b), 0)
  const m = mean(returns)
  const sigma = sampleStdDev(returns)
  const withClose = bets.flatMap((b) => (b.closeOdds ? [{ e: b.entryOdds, c: b.closeOdds }] : []))
  return {
    settled: settled.length,
    staked,
    profit: total,
    roi: staked ? total / staked : 0,
    meanReturn: m,
    sigma,
    tStat: sigma ? m / (sigma / Math.sqrt(returns.length)) : 0,
    closed: withClose.length,
    avgPriceRatio: mean(withClose.map((x) => priceRatio(x.e, x.c))),
    avgShift: mean(withClose.map((x) => probabilityShift(x.e, x.c))),
  }
}
