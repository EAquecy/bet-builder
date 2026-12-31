/** Single picks for the long slips: the likeliest bet on each match's card. */
import type { Match } from '@/lib/data/types'
import { bandOf, type Band } from '@/lib/bands'
import { onSportyBet } from '@/lib/sportybet'
import type { CardPick } from './analyse'
import type { Total } from './price-card'

export interface SinglePick extends CardPick {
  /** Where it is on SportyBet's match page: market, then option. */
  path: string[]
}

/**
 * The likeliest bet on a card that SportyBet takes as a single event. Player picks are left out: their chance only holds if the player starts,
 * which is not known when the slip is made. With a color, only bets whose chance has that color count.
 */
export function singlePick(card: readonly CardPick[], home: string, away: string, color: Band | null = null): SinglePick | null {
  return singles(card, home, away).filter((c) => !color || bandOf(c.p) === color).sort((a, b) => b.p - a.p)[0] ?? null
}

/** Every bet on a card that can go on a slip. */
export const singles = (card: readonly CardPick[], home: string, away: string): SinglePick[] =>
  card.flatMap((c) => {
    const at = c.id.startsWith('player:') ? null : onSportyBet(c.id, home, away)
    // The same markets are in the Bet Builder and on the match page, where they have no tab to choose first.
    return at ? [{ ...c, path: at.path.slice(2) }] : []
  })

/** A slip stays up, with every game on it, until all of them have been played. */
export const slipStays = (statuses: readonly Match['status'][]) => statuses.some((s) => s === 'scheduled' || s === 'started')

/** Odds and chance for picks across matches. Different matches do not affect each other, so both multiply. */
export function slipTotal(totals: readonly Total[]): Total | null {
  if (!totals.length) return null
  return totals.reduce((a, b) => ({ odds: a.odds * b.odds, p: a.p * b.p, estimated: a.estimated || b.estimated }))
}
