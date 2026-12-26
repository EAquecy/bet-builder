/** Kelly staking and the bankroll simulator. */

export const fullKelly = (p: number, d: number) => (p * d - 1) / (d - 1)

/** Expected log growth per bet at stake fraction f. */
export function logGrowth(p: number, d: number, f: number): number {
  if (f >= 1) return -Infinity
  return p * Math.log(1 + f * (d - 1)) + (1 - p) * Math.log(1 - f)
}

/** Expected compound growth per bet, as a fraction of bankroll. */
export const growthRate = (p: number, d: number, f: number) => Math.exp(logGrowth(p, d, f)) - 1

/** The stake fraction above full Kelly at which growth returns to exactly zero. */
export function zeroGrowthFraction(p: number, d: number): number | null {
  const f = fullKelly(p, d)
  if (f <= 0 || f >= 1) return null
  let lo = f
  let hi = 1 - 1e-12
  for (let i = 0; i < 100; i++) {
    const mid = (lo + hi) / 2
    if (logGrowth(p, d, mid) > 0) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export interface StakePlan {
  fraction: number
  stake: number
  capped: boolean
}

/** Applies a Kelly multiple, then limits it to the room left under the correlated exposure cap. */
export function stakePlan(
  bankroll: number,
  p: number,
  d: number,
  multiple: number,
  cap: number,
  openExposure = 0,
): StakePlan {
  const wanted = Math.max(0, fullKelly(p, d) * multiple)
  const room = Math.max(0, cap - openExposure)
  const fraction = Math.min(wanted, room)
  return { fraction, stake: fraction * bankroll, capped: wanted > room }
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function quantile(sorted: ArrayLike<number>, q: number): number {
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const a = sorted[lo] ?? NaN
  const b = sorted[Math.min(lo + 1, sorted.length - 1)] ?? NaN
  return a + (b - a) * (pos - lo)
}

export const KELLY_MULTIPLES = [
  { key: 'quarter', label: 'Quarter Kelly', multiple: 0.25 },
  { key: 'half', label: 'Half Kelly', multiple: 0.5 },
  { key: 'full', label: 'Full Kelly', multiple: 1 },
  { key: 'twice', label: 'Twice Kelly', multiple: 2 },
] as const

export type KellyKey = (typeof KELLY_MULTIPLES)[number]['key']

export interface SimulationInput {
  p: number
  d: number
  bets: number
  paths: number
  seed: number
}

export interface StrategyOutcome {
  key: KellyKey
  label: string
  fraction: number
  p5: number
  median: number
  medianMaxDrawdown: number
}

export interface SimulationResult {
  outcomes: StrategyOutcome[]
  /** Median bankroll multiple at each sampled bet count, by strategy. */
  medianPaths: ({ bet: number } & Record<KellyKey, number>)[]
}

/** Every strategy faces the same sequence of wins and losses, so the comparison is like for like. */
export function simulateBankrolls({ p, d, bets, paths, seed }: SimulationInput): SimulationResult {
  const rand = mulberry32(seed)
  const wins = new Uint8Array(bets * paths)
  for (let i = 0; i < wins.length; i++) wins[i] = rand() < p ? 1 : 0

  const samples = Math.min(25, bets)
  const marks = Array.from({ length: samples + 1 }, (_, i) => Math.round((i * bets) / samples))
  const medianPaths = marks.map((bet) => ({ bet, quarter: 1, half: 1, full: 1, twice: 1 }))
  const kelly = Math.max(0, fullKelly(p, d))

  const outcomes = KELLY_MULTIPLES.map(({ key, label, multiple }) => {
    const f = Math.min(kelly * multiple, 0.999)
    const up = Math.log(1 + f * (d - 1))
    const down = Math.log(1 - f)
    const finals = new Float64Array(paths)
    const drawdowns = new Float64Array(paths)
    const atMark = marks.map(() => new Float64Array(paths))
    for (let j = 0; j < paths; j++) {
      let w = 0
      let peak = 0
      let worst = 0
      let next = 1
      for (let i = 0; i < bets; i++) {
        w += wins[j * bets + i] ? up : down
        if (w > peak) peak = w
        else if (peak - w > worst) worst = peak - w
        if (i + 1 === marks[next]) atMark[next++]![j] = w
      }
      finals[j] = w
      drawdowns[j] = 1 - Math.exp(-worst)
    }
    finals.sort()
    drawdowns.sort()
    atMark.forEach((column, i) => {
      if (i > 0) medianPaths[i]![key] = Math.exp(quantile(column.sort(), 0.5))
    })
    return {
      key,
      label,
      fraction: f,
      p5: Math.exp(quantile(finals, 0.05)),
      median: Math.exp(quantile(finals, 0.5)),
      medianMaxDrawdown: quantile(drawdowns, 0.5),
    }
  })
  return { outcomes, medianPaths }
}
