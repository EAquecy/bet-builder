/** Finds the two or three picks from one match that go best together. */
import { overlap, pickForCard, type Leg, type States } from './markets'

export type Mood = 'safe' | 'daring'

/** The likeliest combination at or under this chance is suggested, so each one pays something worth having. */
const CEILING: Record<Mood, number> = { safe: 0.72, daring: 0.2 }
/** A pick has to lower the chance by this much, or it adds nothing the others do not already say. */
const MIN_EFFECT = 0.04
/** Below this the scoreline model is guessing. */
const FLOOR = 0.05
/** How many picks to combine for one match. Every pair and trio is tried, so this keeps the page quick. */
export const CANDIDATES = 14

/** Picks that may go into a safe combination: likely, and decided by the goals alone. */
export const safeEnough = (legs: readonly Leg[]) => legs.filter((l) => l.kind === 'score' && !l.order && l.model >= 0.6)

export function bestCombination(legs: readonly Leg[], states: States, mood: Mood): { legs: Leg[]; p: number } | null {
  const p = Float64Array.from(states, (s) => s[4])
  const hits = legs.map((l) => Uint8Array.from(states, ([h, a, h1, a1]) => Number(l.event(h, a, h1, a1, 0))))
  const joint = (xs: number[]) => {
    const [x, y, z] = [hits[xs[0]!]!, hits[xs[1] ?? xs[0]!]!, hits[xs[2] ?? xs[0]!]!]
    let total = 0
    for (let k = 0; k < p.length; k++) if (x[k]! & y[k]! & z[k]!) total += p[k]!
    return total
  }
  let best: number[] = []
  let bestP = 0
  const consider = (xs: number[]) => {
    const all = joint(xs)
    if (all > CEILING[mood] || all < FLOOR || all <= bestP) return
    if (xs.some((x) => joint(xs.filter((y) => y !== x)) - all < MIN_EFFECT)) return
    best = xs
    bestP = all
  }
  for (let i = 0; i < legs.length; i++)
    for (let j = i + 1; j < legs.length; j++) {
      if (legs[i]!.group === legs[j]!.group) continue
      consider([i, j])
      for (let k = j + 1; k < legs.length; k++) if (legs[k]!.group !== legs[i]!.group && legs[k]!.group !== legs[j]!.group) consider([i, j, k])
    }
  return best.length ? { legs: best.map((i) => legs[i]!), p: bestP } : null
}

/** Picks this close say nearly the same thing. */
const SAME = 0.85

/** The safe combination a card makes room for. It fits with the card's first picks and repeats none of them. */
export function safeAround(lead: readonly Leg[], legs: readonly Leg[], states: States): Leg[] | undefined {
  const fits = legs.filter((l) => l.kind === 'score' && !l.order && lead.every((x) => { const r = x.id === l.id ? 0 : overlap(x, l, states); return r <= SAME && r >= -0.35 }))
  return bestCombination(safeEnough(pickForCard(fits, states, CANDIDATES, lead.slice(0, 1))), states, 'safe')?.legs
}
