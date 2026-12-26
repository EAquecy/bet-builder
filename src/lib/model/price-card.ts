/** Odds for the eight picks on a card, and for any set of them together. */
import type { Analysis, CardPick } from './analyse'
import { eachOutcome, type Leg } from './markets'

type Priced = Pick<Analysis, 'legs' | 'states' | 'counts'>

export interface Price {
  odds: number
  /** True when no bookmaker price is known, so the figure is worked out from the model's chance. */
  estimated: boolean
}

/**
 * What a bookmaker typically keeps on one pick: about 5% on goals and results, 8% on corners, shots, cards and fouls, 9% on players.
 * Taken from the two-way markets on one SportyBet match page in December 2026.
 */
const margin = (kind: Leg['kind']) => (kind === 'score' ? 0.05 : kind === 'player' ? 0.09 : 0.08)
const LOWEST = 1.01

const legOf = (analysis: Priced, pick: CardPick) => analysis.legs.find((l) => l.id === pick.id)

function pickPrice(analysis: Priced, pick: CardPick): Price {
  const leg = legOf(analysis, pick)
  const quoted = pick.odds ?? (leg?.derived ? null : leg?.odds)
  if (quoted) return { odds: quoted, estimated: false }
  const kind = pick.id.startsWith('player:') ? 'player' : (leg?.kind ?? 'score')
  return { odds: leg?.odds ?? Math.max(LOWEST, 1 / (pick.p * (1 + margin(kind)))), estimated: true }
}

export interface Total extends Price {
  /** Chance that every pick lands. */
  p: number
}

/** Chance that all picks in a set land, for every set. Bit i of the index stands for pick i. */
function jointChances(analysis: Priced, picks: readonly CardPick[]): number[] {
  const size = 1 << picks.length
  const legs = picks.map((x) => legOf(analysis, x))
  const kinds = [...new Set(legs.flatMap((l) => (l && l.kind !== 'player' ? [l.kind] : [])))]
  // Goals, corners, shots, cards and scorers are treated as unrelated to each other, as in the bet builder.
  const joint = Array.from({ length: size }, () => 1)
  const alone = legs.map(() => 1)
  for (const kind of kinds) {
    const all = Array.from({ length: size }, () => 0)
    const add = (h: number, a: number, h1: number, a1: number, run: number, chance: number) => {
      let lands = 0
      legs.forEach((l, i) => { if (l?.kind !== kind || l.event(h, a, h1, a1, run)) lands |= 1 << i })
      all[lands]! += chance
    }
    if (kind === 'score') eachOutcome(analysis.states.model, legs.some((l) => l?.order), add)
    else analysis.counts[kind]?.grid.forEach((row, h) => row.forEach((chance, a) => add(h, a, 0, 0, 0, chance)))
    // Each set also counts every outcome in which more than its own picks land.
    picks.forEach((_, i) => { for (let set = 0; set < size; set++) if (!(set & (1 << i))) all[set]! += all[set | (1 << i)]! })
    for (let set = 0; set < size; set++) joint[set]! *= all[set]!
    legs.forEach((l, i) => { if (l?.kind === kind) alone[i] = all[1 << i]! })
  }
  // Scaled so that one pick on its own keeps the chance shown on the card.
  return joint.map((p, set) => picks.reduce((x, pick, i) => (set & (1 << i) ? (x * pick.p) / alone[i]! : x), p))
}

export interface CardPrices {
  prices: Price[]
  /** For the picks with these ids. Null when they cannot all land, or when none is given. */
  total: (ids: readonly string[]) => Total | null
}

/**
 * Picks from one match move together, so multiplying their odds would be wrong. A total comes from the chance that all
 * of them land, shaved by the same share as the single odds. Unrelated picks give the product, and one pick its own odds.
 * Adding a pick never lowers the total.
 */
export function priceCard(analysis: Priced, picks: readonly CardPick[]): CardPrices {
  const prices = picks.map((x) => pickPrice(analysis, x))
  const joint = jointChances(analysis, picks)
  const best: number[] = [0]
  for (let set = 1; set < joint.length; set++) {
    const inside = picks.flatMap((_, i) => (set & (1 << i) ? [i] : []))
    const share = inside.reduce((a, i) => a + Math.log(prices[i]!.odds), 0) / inside.reduce((a, i) => a - Math.log(picks[i]!.p), 0)
    best[set] = Math.max(joint[set]! ** -share, ...inside.map((i) => best[set & ~(1 << i)]!))
  }
  return {
    prices,
    total: (ids) => {
      const set = picks.reduce((a, x, i) => (ids.includes(x.id) ? a | (1 << i) : a), 0)
      if (!set || joint[set]! < 1e-6) return null
      const one = picks.findIndex((_, i) => set === 1 << i)
      return { odds: best[set]!, estimated: one < 0 || prices[one]!.estimated, p: joint[set]! }
    },
  }
}
