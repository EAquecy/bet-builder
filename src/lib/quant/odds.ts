/** Odds conversion and bookmaker margin removal. */

export type OddsFormat = 'decimal' | 'american' | 'fractional'
export type DevigMethod = 'proportional' | 'power' | 'shin'

/** Parses a quote into decimal odds. Returns null when it is not a valid price above 1. */
export function parseOdds(input: string, format: OddsFormat): number | null {
  const text = input.trim()
  if (!text) return null
  let decimal: number
  if (format === 'fractional') {
    if (/^evens?$/i.test(text)) return 2
    const m = /^(\d+(?:\.\d+)?)\s*[/-]\s*(\d+(?:\.\d+)?)$/.exec(text)
    if (!m) return null
    decimal = 1 + Number(m[1]) / Number(m[2])
  } else {
    const n = Number(text)
    if (format === 'american') {
      if (!Number.isFinite(n) || Math.abs(n) < 100) return null
      decimal = n > 0 ? 1 + n / 100 : 1 + 100 / -n
    } else {
      decimal = n
    }
  }
  return Number.isFinite(decimal) && decimal > 1 ? decimal : null
}

function toFraction(x: number): string {
  let best = { n: 1, d: 1, err: Infinity }
  for (let d = 1; d <= 100; d++) {
    const n = Math.round(x * d)
    const err = Math.abs(x - n / d)
    if (n > 0 && err < best.err - 1e-9) best = { n, d, err }
    if (best.err < 1e-6) break
  }
  return `${best.n}/${best.d}`
}

export function formatOdds(decimal: number, format: OddsFormat): string {
  if (format === 'fractional') return toFraction(decimal - 1)
  if (format === 'american') {
    const a = decimal >= 2 ? (decimal - 1) * 100 : -100 / (decimal - 1)
    return `${a > 0 ? '+' : ''}${Math.round(a)}`
  }
  return decimal.toFixed(2)
}

export const breakEven = (d: number) => 1 / d
export const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

/** S - 1, where S is the sum of break-even probabilities. */
export const overround = (odds: readonly number[]) => sum(odds.map(breakEven)) - 1

function bisect(f: (x: number) => number, lo: number, hi: number): number {
  const rising = f(hi) > f(lo)
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    if (f(mid) > 0 === rising) hi = mid
    else lo = mid
    if (hi - lo < 1e-14) break
  }
  return (lo + hi) / 2
}

export function devigProportional(odds: readonly number[]): number[] {
  const q = odds.map(breakEven)
  const s = sum(q)
  return q.map((x) => x / s)
}

/** Solves sum(q_i^k) = 1. k is above 1 whenever the book carries a positive margin. */
export function devigPower(odds: readonly number[]): { p: number[]; k: number } {
  const q = odds.map(breakEven)
  const total = (k: number) => sum(q.map((x) => x ** k)) - 1
  let hi = 2
  while (total(hi) > 0 && hi < 1e6) hi *= 2
  const k = bisect(total, 0, hi)
  return { p: q.map((x) => x ** k), k }
}

/**
 * Shin (1993). z is the implied share of insider money:
 * p_i = (sqrt(z^2 + 4(1 - z) q_i^2 / S) - z) / (2(1 - z)), with z chosen so that sum(p_i) = 1.
 * z is only defined for S >= 1; a book without margin has nothing to strip, so z = 0.
 */
export function devigShin(odds: readonly number[]): { p: number[]; z: number } {
  const q = odds.map(breakEven)
  const s = sum(q)
  if (s <= 1 + 1e-12) return { p: q.map((x) => x / s), z: 0 }
  const at = (z: number) => q.map((x) => (Math.sqrt(z * z + (4 * (1 - z) * x * x) / s) - z) / (2 * (1 - z)))
  const z = bisect((v) => sum(at(v)) - 1, 0, 0.999)
  return { p: at(z), z }
}

export function devig(odds: readonly number[], method: DevigMethod): number[] {
  if (method === 'power') return devigPower(odds).p
  if (method === 'shin') return devigShin(odds).p
  return devigProportional(odds)
}
