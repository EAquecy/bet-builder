/**
 * What SportyBet offers on NBA games, worked out from a full list of its bets that the user sent. The list and its prices stay out of this repository.
 * Only our own readings are kept in data/nba/sportybet.json: which of our bets it offers, and what its prices as a whole expect. Written by scripts/sportybet-nba.ts.
 */
import type { PlayerMeans, PlayerStat } from '../types'
import { MARKET_WEIGHT, MARGIN_SD, phi, type Market } from './model'

export interface ListedGame {
  start: string
  /** Team ids, home side first. */
  teams: [number, number]
  /** Points the home side is expected to win by, and points in the game. */
  margin: number | null
  total: number | null
  /** Ids of our bets that it offers. */
  bets: string[]
  /** What each player is expected to average, by player id. */
  players: Record<string, Partial<Record<PlayerStat, number>>>
}
export interface NbaListed { checkedAt: string; games: ListedGame[] }

/** The listed game between these teams, unless the list is for another day. */
export const listedGame = (list: NbaListed | null, home: number, away: number, start: string) =>
  list?.games.find((g) => g.teams[0] === home && g.teams[1] === away && Math.abs(Date.parse(g.start) - Date.parse(start)) < 12 * 3_600_000) ?? null

/** Takes the list as one more set of bookmaker odds. */
export function withListed(market: Market, listed: ListedGame): Market {
  const mix = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : (a + b) / 2)
  const margin = mix(market.margin, listed.margin)
  return { ...market, margin, total: mix(market.total, listed.total), win: market.win ?? (margin === null ? null : phi(margin / MARGIN_SD)) }
}

/**
 * Players' averages moved toward what their lines expect, which know about injuries and new roles. The share is the same as for the teams, a judgment that
 * no free past prices could test. `own` keeps our average for the texts.
 */
export function playersWith(players: readonly PlayerMeans[], listed: ListedGame): PlayerMeans[] {
  return players.map((p) => {
    const seen = listed.players[p.id]
    if (!seen) return p
    const next = { ...p, own: { pts: p.pts, reb: p.reb, ast: p.ast, th: p.th } }
    for (const [key, mean] of Object.entries(seen) as [PlayerStat, number][]) next[key] = Math.round((MARKET_WEIGHT * mean + (1 - MARKET_WEIGHT) * p[key]) * 1000) / 1000
    return next
  })
}
