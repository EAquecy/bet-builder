/** One bet builder per match, made from the picks on its card that are highly likely. */
import type { Match } from '@/lib/data/types'
import { onSportyBet } from '@/lib/sportybet'
import { LIKELY, type CardPick } from './analyse'
import type { Total } from './price-card'

/** A bet builder needs two picks. Where fewer are highly likely, the next likeliest fill in. */
const FEWEST = 2
/** SportyBet's tabs in the order they appear, so the list can be followed from left to right. */
const TABS = ['Main', 'Goals', 'Corners', 'Half', 'Players', 'Bookings', 'All']

export interface ReadyPick extends CardPick {
  /** Where it is in SportyBet: tab, market and option in the Bet Builder, or market and option for an ordinary bet. */
  path: string[]
}

export function readyBuilder(card: readonly CardPick[], home: string, away: string): ReadyPick[] {
  const found = card.flatMap((c) => {
    const at = onSportyBet(c.id, home, away)
    return at?.path[0] === 'Bet Builder' ? [{ ...c, path: at.path.slice(1) }] : []
  }).sort((a, b) => b.p - a.p)
  const likely = found.filter((c) => c.p >= LIKELY).length
  return inTabOrder(found.slice(0, Math.max(FEWEST, likely)))
}

const inTabOrder = (picks: ReadyPick[]) => picks.sort((a, b) => TABS.indexOf(a.path[0]!) - TABS.indexOf(b.path[0]!) || b.p - a.p)

/** Each game adds this many picks at most to its league's slip. Every extra pick makes the whole slip less likely to land. */
const PER_GAME = 2

/** What one match adds to its league's slip: its likeliest picks, and a second one only when it is highly likely too, unless `least` asks for it. */
export function slipPicks(builder: readonly ReadyPick[], least = 1): ReadyPick[] {
  return inTabOrder([...builder].sort((a, b) => b.p - a.p).filter((x, i) => i < PER_GAME && (i < least || x.p >= LIKELY)))
}

/** Bets that SportyBet lists under Markets for an ordinary slip: 1X2, Double Chance, Over/Under, each side's goals and GG/NG. */
const ORDINARY = ['result', 'goals', 'btts', 'homeGoals', 'awayGoals']

/** The likeliest ordinary bet on a card, for a slip with one pick per game and no bet builder. The path is market, then option. */
export function singlePick(card: readonly CardPick[], home: string, away: string): ReadyPick[] {
  const best = card.filter((c) => ORDINARY.includes(c.id.slice(0, c.id.indexOf(':')))).sort((a, b) => b.p - a.p)[0]
  const at = best && onSportyBet(best.id, home, away)
  return at ? [{ ...best, path: at.path.slice(2) }] : []
}

/** A slip stays up, with every game on it, until all of them have been played. */
export const slipStays = (statuses: readonly Match['status'][]) => statuses.some((s) => s === 'scheduled' || s === 'started')

/** Odds and chance for picks across matches. Different matches do not affect each other, so both multiply. */
export function slipTotal(totals: readonly Total[]): Total | null {
  if (!totals.length) return null
  return totals.reduce((a, b) => ({ odds: a.odds * b.odds, p: a.p * b.p, estimated: a.estimated || b.estimated }))
}
