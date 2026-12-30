/** Tennis: serve strength from the odds or our own ratings, the exact spread of set scores, and a simulation of the match. */
import type { Random } from '../random'
import type { GameModel, Outcome, Pair } from '../types'

export type Circuit = 'ATP' | 'WTA'
/** How often the server wins a game on average. Fitted on 5,400 tour matches of 2025 and 2026. */
const HOLD: Record<Circuit, Record<string, number>> = { ATP: { hard: 0.83, clay: 0.8, grass: 0.86 }, WTA: { hard: 0.68, clay: 0.66, grass: 0.71 } }
export const holdBase = (circuit: Circuit, surface: string) => HOLD[circuit][surface] ?? HOLD[circuit].hard!

/** How much a player's level differs from day to day. Without it the model expects too many three-set matches. */
export const DAY_SWING = 0.85

const logit = (p: number) => Math.log(p / (1 - p))
const chance = (x: number) => 1 / (1 + Math.exp(-x))
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/** Both players' chances to hold serve, when the first is `gap` better on the day. */
const holds = (base: number, gap: number): Pair => [chance(logit(base) + gap / 2), chance(logit(base) - gap / 2)]
const tiebreak = ([a, b]: Pair) => clamp(0.5 + 1.1 * (a - b), 0.05, 0.95)

/** Chance that the first player wins a set. */
function setChance(h: Pair): number {
  const won = (first: 0 | 1) => {
    let now = new Map<number, number>([[0, 1]])
    let total = 0
    for (let n = 0; n < 12; n++) {
      const next = new Map<number, number>()
      for (const [key, p] of now) {
        const [x, y] = [key >> 4, key & 15]
        const w = (n + first) % 2 === 0 ? h[0] : 1 - h[1]
        for (const [i, j, q] of [[x + 1, y, w], [x, y + 1, 1 - w]] as const) {
          if ((i === 6 && j <= 4) || i === 7) total += p * q
          else if (!((j === 6 && i <= 4) || j === 7)) next.set((i << 4) | j, (next.get((i << 4) | j) ?? 0) + p * q)
        }
      }
      now = next
    }
    return total + (now.get((6 << 4) | 6) ?? 0) * tiebreak(h)
  }
  return (won(0) + won(1)) / 2
}

/** Three points stand in for the bell curve of daily form. */
const DAYS = [[-Math.sqrt(3), 1 / 6], [0, 2 / 3], [Math.sqrt(3), 1 / 6]] as const

export const matchChance = (base: number, gap: number, bestOf: 3 | 5) =>
  DAYS.reduce((a, [z, w]) => {
    const p = setChance(holds(base, gap + DAY_SWING * z))
    return a + w * (bestOf === 3 ? p * p * (3 - 2 * p) : p ** 3 * (1 + 3 * (1 - p) + 6 * (1 - p) ** 2))
  }, 0)

/** The difference in level that gives this chance to win the match. */
export function gapFor(win: number, base: number, bestOf: 3 | 5): number {
  const p = clamp(win, 0.02, 0.98)
  let [lo, hi] = [-6, 6]
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (matchChance(base, m, bestOf) < p) lo = m; else hi = m }
  return (lo + hi) / 2
}

export function simulateTennis(model: Extract<GameModel, { sport: 'tennis' }>, r: Random): Outcome {
  const day = DAY_SWING * r.normal()
  const h = holds(model.base, model.gap + day)
  const need = (model.bestOf + 1) / 2
  const [score, parts]: [Pair, Pair[]] = [[0, 0], []]
  let server = r.next() < 0.5 ? 0 : 1
  while (Math.max(...score) < need) {
    const set: Pair = [0, 0]
    while (!((Math.max(...set) >= 6 && Math.abs(set[0] - set[1]) >= 2) || Math.max(...set) === 7)) {
      const first = set[0] === 6 && set[1] === 6 ? r.next() < tiebreak(h) : server === 0 ? r.next() < h[0] : r.next() >= h[1]
      set[first ? 0 : 1]++
      server = 1 - server
    }
    parts.push(set)
    score[set[0] > set[1] ? 0 : 1]++
  }
  return { score, parts, players: {} }
}

export interface TennisState { elo: number; n: number; surface: Record<string, number>; form: string; name: string }
export const START = 1500
/** Share of a rating that comes from the surface being played on. */
const SURFACE = 0.25

export const rating = (s: TennisState | undefined, surface: string) => (s ? (1 - SURFACE) * s.elo + SURFACE * (s.surface[surface] ?? s.elo) : START)
export const eloChance = (a: number, b: number) => 1 / (1 + 10 ** ((b - a) / 400))

/** Moves both ratings after a match. A new player's rating moves most. */
export function rateTennis(players: Record<string, TennisState>, a: { id: number; name: string }, b: { id: number; name: string }, surface: string, firstWon: boolean) {
  const [x, y] = [a, b].map(({ id, name }) => (players[id] ??= { elo: START, n: 0, surface: {}, form: '', name })) as [TennisState, TennisState]
  const w = Number(firstWon)
  const steps = [x, y].map((s) => 180 / (s.n + 5) ** 0.4)
  const all = w - eloChance(x.elo, y.elo)
  const [sx, sy] = [x.surface[surface] ?? x.elo, y.surface[surface] ?? y.elo]
  const own = w - eloChance(sx, sy)
  const round = (n: number) => Math.round(n * 10) / 10
  ;([[x, sx, 1], [y, sy, -1]] as const).forEach(([s, was, sign], i) => {
    s.elo = round(s.elo + sign * steps[i]! * all)
    s.surface[surface] = round(was + sign * steps[i]! * own)
    s.n++
    s.form = (s.form + ((sign === 1) === firstWon ? 'W' : 'L')).slice(-10)
  })
}
