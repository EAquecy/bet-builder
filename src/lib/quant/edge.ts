/** Expected value, the error-band rule, arbitrage, middles and combo margin. */
import { sum } from './odds'

export const expectedValue = (p: number, d: number) => p * d - 1
export const probabilityGap = (p: number, d: number) => p - 1 / d

export type EdgeVerdict = 'bet' | 'pass'

/** A gap only counts once it clears the model error band plus execution costs. */
export function edgeVerdict(gap: number, errorBand: number, cost: number): EdgeVerdict {
  return gap > errorBand + cost ? 'bet' : 'pass'
}

export interface ArbitrageResult {
  a: number
  isLock: boolean
  /** (1 / A) - 1. Negative when there is no lock. */
  lockedReturn: number
  shares: number[]
}

export function arbitrage(odds: readonly number[]): ArbitrageResult {
  const q = odds.map((d) => 1 / d)
  const a = sum(q)
  return { a, isLock: a < 1, lockedReturn: 1 / a - 1, shares: q.map((x) => x / a) }
}

export interface MiddleResult {
  /** Totals on which both bets win. */
  window: number[]
  overShare: number
  underShare: number
  /** Profit per unit staked when only one side wins. */
  outside: number
  /** Profit per unit staked when both sides win. */
  inside: number
  /** How often the total must land in the window to break even. */
  breakEvenFrequency: number
}

/** Over a low half-line and under a higher half-line, staked to return the same either side. */
export function middle(overLine: number, overOdds: number, underLine: number, underOdds: number): MiddleResult {
  const { a, shares } = arbitrage([overOdds, underOdds])
  const window: number[] = []
  for (let t = Math.ceil(overLine); t < underLine; t++) window.push(t)
  return {
    window,
    overShare: shares[0]!,
    underShare: shares[1]!,
    outside: 1 / a - 1,
    inside: 2 / a - 1,
    // (1 - w) / A + 2w / A = 1  =>  w = A - 1
    breakEvenFrequency: Math.max(0, a - 1),
  }
}

export interface ComboLeg {
  /** Fair probability of the leg. */
  p: number
  /** Offered decimal odds of the leg. */
  d: number
}

/** 1 - prod(p_k * d_k). Positive means the bookmaker keeps it; negative means the bettor has the edge. */
export const comboMarginKept = (legs: readonly ComboLeg[]) => 1 - legs.reduce((acc, l) => acc * l.p * l.d, 1)
