/** Odds for single picks and for any set of them, from the same simulated games. */
import type { Price, Total } from '../model/price-card'
import { lands, play } from './markets'
import type { GameModel, SavedGame, SportPick } from './types'

/** What a bookmaker usually keeps on one pick, and on a player pick. The same shares as in football. */
const KEEPS = (id: string) => (id.startsWith('player') ? 0.09 : 0.05)
const LOWEST = 1.01

export const priceOf = (pick: SportPick): Price => (pick.odds ? { odds: pick.odds, estimated: false } : { odds: Math.max(LOWEST, 1 / (pick.p * (1 + KEEPS(pick.id)))), estimated: true })

const GAMES = 4000
const played = new WeakMap<GameModel, ReturnType<typeof play>>()
const gamesOf = (model: GameModel) => { const x = played.get(model) ?? play(model, GAMES); played.set(model, x); return x }

/** Chance that all of these land in one game. Picks in one game move together, so their chances cannot just be multiplied. */
export function together(model: GameModel, picks: readonly SportPick[]): number {
  if (picks.length === 1) return picks[0]!.p
  const alone = picks.map(() => 0)
  let all = 0
  for (const o of gamesOf(model)) {
    let every = true
    picks.forEach((x, i) => { if (lands(x.id, o)) alone[i]!++; else every = false })
    if (every) all++
  }
  const p = picks.reduce((a, x, i) => (a * x.p * GAMES) / Math.max(1, alone[i]!), all / GAMES)
  return Math.min(p, ...picks.map((x) => x.p))
}

/** Total odds, shaved by the same share as the single odds. Null when the picks rule each other out. */
export function totalOf(game: Pick<SavedGame, 'model'>, picks: readonly SportPick[]): Total | null {
  if (!picks.length) return null
  const p = together(game.model, picks)
  if (p < 1 / GAMES) return null
  const prices = picks.map(priceOf)
  if (picks.length === 1) return { ...prices[0]!, p }
  const kept = prices.reduce((a, x) => a + Math.log(x.odds), 0) / picks.reduce((a, x) => a - Math.log(x.p), 0)
  return { odds: Math.max(p ** -kept, ...prices.map((x) => x.odds)), estimated: true, p }
}
