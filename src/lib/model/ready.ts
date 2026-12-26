/** One bet builder per match, made from the picks on its card that are highly likely. */
import { onSportyBet } from '@/lib/sportybet'
import { LIKELY, type CardPick } from './analyse'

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
  return found.slice(0, Math.max(FEWEST, likely)).sort((a, b) => TABS.indexOf(a.path[0]!) - TABS.indexOf(b.path[0]!) || b.p - a.p)
}
