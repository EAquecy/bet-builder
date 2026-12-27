/** Kelly staking. */

export const fullKelly = (p: number, d: number) => (p * d - 1) / (d - 1)

/** Expected log growth per bet at stake fraction f. */
export function logGrowth(p: number, d: number, f: number): number {
  if (f >= 1) return -Infinity
  return p * Math.log(1 + f * (d - 1)) + (1 - p) * Math.log(1 - f)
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
