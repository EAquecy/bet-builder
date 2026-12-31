/** NBA team ratings, the bookmakers' view, and a simulation of the game and its players. */
import { devigPower } from '../../quant/odds'
import { random, type Random } from '../random'
import type { GameModel, Outcome, Pair, PlayerMeans, PlayerStat } from '../types'

export interface TeamRating { off: number; def: number }
export interface Ratings { average: number; teams: Record<string, TeamRating> }

/**
 * Tested on 1,813 games from October 2025 to December 2026, each predicted from earlier games only. These settings gave a log loss of 0.607 on
 * the winner, against 0.693 for a coin flip, and missed the margin by 14.5 points (standard deviation).
 */
const LEARN = 0.045
const HOME = 1.6
const KEEP = 0.5
const TIRED = 2
const CLIP = 25

export const seasonOf = (start: string) => Number(start.slice(0, 4)) - (Number(start.slice(5, 7)) >= 8 ? 0 : 1)
const of = (r: Ratings, id: number) => (r.teams[id] ??= { off: 0, def: 0 })

/** Points expected for each side. `tired` marks a side that also played the day before. */
export function expected(r: Ratings, home: number, away: number, tired: readonly [boolean, boolean] = [false, false]): Pair {
  const [h, a] = [of(r, home), of(r, away)]
  const swing = (HOME + (tired[1] ? TIRED : 0) - (tired[0] ? TIRED : 0)) / 2
  return [r.average + h.off - a.def + swing, r.average + a.off - h.def - swing]
}

/** Moves the ratings after a game. */
export function rate(r: Ratings, home: number, away: number, score: Pair, tired: readonly [boolean, boolean]) {
  const e = expected(r, home, away, tired)
  const miss = score.map((x, i) => Math.max(-CLIP, Math.min(CLIP, x - e[i]!))) as Pair
  const [h, a] = [of(r, home), of(r, away)]
  h.off += LEARN * miss[0]; a.def -= LEARN * miss[0]
  a.off += LEARN * miss[1]; h.def -= LEARN * miss[1]
  r.average += 0.005 * (miss[0] + miss[1])
}
/** Squads change over the summer, so a new season starts closer to average. */
export const newSeason = (r: Ratings) => { for (const t of Object.values(r.teams)) { t.off *= KEEP; t.def *= KEEP } }

/** How far a margin and a total usually land from what the bookmakers expect. */
export const MARGIN_SD = 13.2
export const TOTAL_SD = 18.5

export function phi(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z))
  const d = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))))
  return z > 0 ? 1 - d : d
}
export function probit(p: number): number {
  let [lo, hi] = [-6, 6]
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (phi(m) < p) lo = m; else hi = m }
  return (lo + hi) / 2
}

export interface RawOdds {
  bookmakers: { odds_home: number | null; odds_away: number | null }[]
  markets: { market_kind: string; market_line: number | null; market_period: string; bookmakers: { prices: Record<string, { price: number | null } | undefined> }[] }[]
}

export interface Market { margin: number | null; total: number | null; best: [number, number] | null; win: number | null; prices: Map<string, number> }

const middle = (xs: number[]) => { const s = xs.toSorted((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2 : null }

/** The margin and total the bookmakers' prices expect, and the best price for each line. */
export function readMarket(raw: RawOdds | null): Market {
  const prices = new Map<string, number>()
  const [margins, totals]: [number[], number[]] = [[], []]
  const winners = (raw?.bookmakers ?? []).flatMap((b) => (b.odds_home && b.odds_away && b.odds_home > 1 && b.odds_away > 1 ? [[b.odds_home, b.odds_away] as [number, number]] : []))
  const wins = winners.map((w) => devigPower(w).p[0]!)
  for (const m of raw?.markets ?? []) {
    if (m.market_line === null || m.market_period !== 'FT' || m.market_line % 1 === 0) continue
    const spread = m.market_kind === 'AH'
    if (!spread && m.market_kind !== 'OU') continue
    const [one, two] = spread ? ['HOME', 'AWAY'] : ['OVER', 'UNDER']
    for (const b of m.bookmakers) {
      const [x, y] = [b.prices[one]?.price, b.prices[two]?.price]
      if (!x || !y || x <= 1 || y <= 1) continue
      const ids = spread ? [`hcp:0:${m.market_line}`, `hcp:1:${-m.market_line}`] : [`total:o${m.market_line}`, `total:u${m.market_line}`]
      ids.forEach((id, i) => prices.set(id, Math.max(prices.get(id) ?? 0, i ? y : x)))
      const p = devigPower([x, y]).p[0]!
      if (p < 0.35 || p > 0.65) continue
      if (spread) margins.push(-m.market_line + MARGIN_SD * probit(p))
      else totals.push(m.market_line + TOTAL_SD * probit(p))
    }
  }
  const win = middle(wins)
  if (win !== null && !margins.length) margins.push(MARGIN_SD * probit(win))
  const best = winners.length ? ([0, 1].map((i) => Math.max(...winners.map((w) => w[i as 0 | 1]))) as [number, number]) : null
  best?.forEach((o, i) => prices.set(`win:${i}`, o))
  return { margin: middle(margins), total: middle(totals), best, win, prices }
}

/** Bookmakers count for this share, as in football. No past NBA prices were free to test it on, so it is a judgment. */
export const MARKET_WEIGHT = 0.85

export function blend(own: Pair, market: Pick<Market, 'margin' | 'total'>): Pair {
  const mix = (mine: number, theirs: number | null) => (theirs === null ? mine : (1 - MARKET_WEIGHT) * mine + MARKET_WEIGHT * theirs)
  const [margin, total] = [mix(own[0] - own[1], market.margin), mix(own[0] + own[1], market.total)]
  return [(total + margin) / 2, (total - margin) / 2]
}

/** Shares of the points by quarter. */
const QUARTERS = [0.254, 0.252, 0.25, 0.244]
/** How much a player's figures scatter around their average: spread beyond pure chance, by figure, and swings in minutes that move all of them. */
export const SPREAD: Record<PlayerStat, number> = { pts: 2.7, reb: 1.22, ast: 1.17, th: 1.2 }
export const MINUTES_SWING = 0.19
/** Players picked for a big part lately fall back a little on average. All three were measured on 334 player games of December 2026. */
export const FALL_BACK: Record<PlayerStat, number> = { pts: 0.97, reb: 0.99, ast: 0.98, th: 0.95 }

const count = (r: Random, mean: number, spread: number) => (mean <= 0 ? 0 : r.poisson(r.gamma(mean / (spread - 1)) * (spread - 1)))

const figure = (r: Random, k: PlayerStat, mean: number, swing: number) => count(r, mean * swing * FALL_BACK[k], SPREAD[k])
const swingOf = (r: Random) => Math.max(0.3, 1 + MINUTES_SWING * r.normal())

/** The average at which our simulation goes over a line as often as the odds say. */
export function meanFor(k: PlayerStat, line: number, p: number): number {
  const over = (mean: number) => { const r = random(7); let n = 0; for (let i = 0; i < 4000; i++) if (figure(r, k, mean, swingOf(r)) > line) n++; return n / 4000 }
  let [lo, hi] = [0.05, line * 2 + 4]
  for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2; if (over(m) < p) lo = m; else hi = m }
  return Math.round(((lo + hi) / 2) * 100) / 100
}

export function simulateNba(model: Extract<GameModel, { sport: 'nba' }>, r: Random): Outcome {
  const [margin, total] = [model.points[0] - model.points[1], model.points[0] + model.points[1]]
  const parts = QUARTERS.map((share): Pair => {
    const m = margin / 4 + (MARGIN_SD / 2) * r.normal()
    const t = total * share + (TOTAL_SD / 2) * r.normal()
    return [Math.max(5, Math.round((t + m) / 2)), Math.max(5, Math.round((t - m) / 2))]
  })
  const score = parts.reduce((a, q): Pair => [a[0] + q[0], a[1] + q[1]], [0, 0] as Pair)
  while (score[0] === score[1]) { score[0] += Math.max(0, Math.round(11 + margin / 16 + 3.5 * r.normal())); score[1] += Math.max(0, Math.round(11 - margin / 16 + 3.5 * r.normal())) }
  const players: Outcome['players'] = {}
  for (const p of model.players) {
    const swing = swingOf(r)
    const did = (k: PlayerStat) => figure(r, k, p[k], swing)
    players[p.id] = { min: p.min * swing, pts: did('pts'), reb: did('reb'), ast: did('ast'), th: did('th') }
  }
  return { score, parts, players }
}

/** A player's running averages. Recent games count more. */
export interface PlayerState extends Omit<PlayerMeans, 'side'> { team: number; games: number; starts: number; last: string }
/** The share of a running average that each new game replaces, once there are enough of them. */
export const PLAYER_LEARN = 0.12

export function trackPlayer(was: PlayerState | undefined, now: Omit<PlayerState, 'games' | 'starts'> & { started: boolean }): PlayerState {
  const { started, ...line } = now
  const n = (was?.games ?? 0) + 1
  const k = Math.max(PLAYER_LEARN, 1 / n)
  const mix = (key: 'min' | PlayerStat) => { const old = was?.[key] ?? line[key]; return Math.round((old + k * (line[key] - old)) * 1000) / 1000 }
  return { ...line, min: mix('min'), pts: mix('pts'), reb: mix('reb'), ast: mix('ast'), th: mix('th'), games: n, starts: Math.round(((was?.starts ?? Number(started)) * 0.75 + (started ? 0.25 : 0)) * 1000) / 1000 }
}
