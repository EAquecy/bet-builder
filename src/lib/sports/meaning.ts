/** What a pick needs, in plain words. Only for picks whose name does not say it. */
import type { SavedGame, Side, SportPick } from './types'

/** Tennis picks saved before 2 January 2027 carry the names from before SportyBet's list was seen. */
const OLD_NAMES: Record<string, string> = {
  'Total Games Over/Under': 'Total games', '1st Set - Winner': '1st set - winner', '2nd Set - Winner': '2nd set - winner', 'Game Handicap': 'Game handicap', 'Set Handicap': 'Set handicap',
  'Total Sets Over/Under': 'Total sets', 'Player Total Games Over/Under': 'Player total games', '1st Set - Total Games': '1st set - total games', 'Winner & Total Games': 'Winner & total',
}
export const nowNamed = (event: string) => OLD_NAMES[event] ?? event
/** As SportyBet writes a player, such as "Etcheverry, Tomas Martin". The short name is an initial and the surname. */
function surnameFirst({ name, short }: Side) {
  const last = short.replace(/^(\S+\.\s*)+/, '')
  return last !== short && name.endsWith(` ${last}`) ? `${last}, ${name.slice(0, -last.length - 1)}` : name
}

/** SportyBet puts the club's name in its bets on one team's points, where we keep one kind for all teams. */
const LISTED: Record<string, string> = { 'Los Angeles Clippers': 'LA Clippers' }
export const eventName = ({ id, event }: Pick<SportPick, 'id' | 'event'>, game: Pick<SavedGame, 'home' | 'away'>) =>
  id.startsWith('own:') ? `${surnameFirst(id[4] === '0' ? game.home : game.away)} total games` : nowNamed(event).replace(/^(Home|Away) Team(?= Over\/Under)/, (_, side) => { const { name } = side === 'Home' ? game.home : game.away; return LISTED[name] ?? name })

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
  if (kind === 'set1hcp') return line === -0.5 || line === 0.5 ? `${side} must win the 1st set.` : line < 0 ? `${side} must win the 1st set by ${Math.ceil(-line)} games or more.` : `${side} can lose the 1st set by up to ${Math.floor(line)} games, and it still lands.`
  if (kind === 'gamehcp') return line < 0 ? `Counting all games in the match, ${side} must win at least ${Math.ceil(-line)} more than the opponent.` : `Counting all games in the match, ${side} can win up to ${Math.floor(line)} fewer than the opponent, and it still lands.`
  if (kind === 'sets') return a === 'o2.5' ? 'The match must go to a third set.' : a === 'u2.5' ? 'The match must end in two sets.' : null
  if (kind === 'nil') return a === 'yes' ? 'At least one set must end 6–0.' : 'Nobody may win a set 6–0.'
  if (kind === 'games') return 'All games in all sets, added up. A tie-break counts as one game.'
  if (kind === 'tiebreak') return a === 'yes' ? 'At least one set must reach 6–6.' : 'No set may reach 6–6.'
  return null
}
