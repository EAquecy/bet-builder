/** One bet builder per match, made from the picks on its card that are highly likely. */
import { onSportyBet } from '@/lib/sportybet'
import { LIKELY, type CardPick } from './analyse'
import type { Total } from './price-card'

/** A bet builder needs two picks. Where fewer are highly likely, the next likeliest fill in. */
const FEWEST = 2
/** SportyBet's tabs in the order they appear, so the list can be followed from left to right. */
const TABS = ['Main', 'Goals', 'Corners', 'Half', 'Players', 'Bookings', 'All']

export interface ReadyPick extends CardPick {
  /** Tab, market and option in SportyBet's Bet Builder. */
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

/** Odds and chance for picks across matches. Different matches do not affect each other, so both multiply. */
export function slipTotal(totals: readonly Total[]): Total | null {
  if (!totals.length) return null
  return totals.reduce((a, b) => ({ odds: a.odds * b.odds, p: a.p * b.p, estimated: a.estimated || b.estimated }))
}
