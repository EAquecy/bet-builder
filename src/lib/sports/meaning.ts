/** What a pick needs, in plain words. Only for picks whose name does not say it. */
import type { SavedGame } from './types'

/** SportyBet puts the club's name in its bets on one team's points, where we keep one kind for all teams. */
const LISTED: Record<string, string> = { 'Los Angeles Clippers': 'LA Clippers' }
export const eventName = (event: string, game: Pick<SavedGame, 'home' | 'away'>) =>
  event.replace(/^(Home|Away) Team(?= Over\/Under)/, (_, side) => { const { name } = side === 'Home' ? game.home : game.away; return LISTED[name] ?? name })

const PARTS: Record<string, string> = { hcp: 'at the end', halfhcp: 'at half-time', quarterhcp: 'after the 1st quarter' }

export function meaningOf(id: string, game: Pick<SavedGame, 'home' | 'away'>): string | null {
  if (id.includes('&')) return 'Both parts must happen.'
  const [kind = '', a, b] = id.split(':')
  const side = [game.home.short, game.away.short][Number(a)]
  const line = Number(b)
  if (kind in PARTS) {
    const at = PARTS[kind]!
    if (line === -0.5) return `${side} must be ahead ${at}.`
    if (line === 0.5) return `${side} must be ahead or level ${at}.`
    return line < 0 ? `${side} must be ahead by ${Math.ceil(-line)} points or more ${at}.` : `${side} can be behind by up to ${Math.floor(line)} points ${at}, and it still lands.`
  }
  if (kind === 'gamehcp') return line < 0 ? `Counting all games in the match, ${side} must win at least ${Math.ceil(-line)} more than the opponent.` : `Counting all games in the match, ${side} can win up to ${Math.floor(line)} fewer than the opponent, and it still lands.`
  if (kind === 'sets') return a === 'o2.5' ? 'The match must go to a third set.' : a === 'u2.5' ? 'The match must end in two sets.' : null
  if (kind === 'games') return 'All games in all sets, added up. A tie-break counts as one game.'
  if (kind === 'tiebreak') return a === 'yes' ? 'At least one set must reach 6–6.' : 'No set may reach 6–6.'
  return null
}
