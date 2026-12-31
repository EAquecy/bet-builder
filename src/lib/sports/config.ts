/** The sports the app covers. Football has its own screens at the root; the others share theirs under their own path. */
import { dateIn, shiftDate, slateTitle } from '../data/dates'

export type OtherSport = 'nba' | 'tennis'
export type Sport = 'football' | OtherSport

export const SPORTS: readonly { id: Sport; name: string; emoji: string; path: string }[] = [
  { id: 'football', name: 'Football', emoji: '⚽', path: '' },
  { id: 'nba', name: 'NBA', emoji: '🏀', path: '/nba' },
  { id: 'tennis', name: 'Tennis', emoji: '🎾', path: '/tennis' },
]
export const OTHER_SPORTS: readonly OtherSport[] = ['nba', 'tennis']
export const isOther = (x: string | undefined): x is OtherSport => x === 'nba' || x === 'tennis'

/** The sport a page belongs to, from its address. */
export const sportOf = (path: string): Sport => { const first = path.split('/')[1]; return isOther(first) ? first : 'football' }

/** While the NBA and tennis are being tested, their pages say so, and show the next day's picks when today has none. Turn off once the picks count. */
export const TESTING = true

/** The words that differ between the screens. */
export const WORDS: Record<OtherSport, { game: string; games: string; yesterday: string; today: string; tomorrow: string; group: string; start: string }> = {
  nba: { game: 'game', games: 'games', yesterday: 'Last night', today: 'Tonight', tomorrow: 'Tomorrow night', group: 'NBA', start: 'tip-off' },
  tennis: { game: 'match', games: 'matches', yesterday: 'Yesterday', today: 'Today', tomorrow: 'Tomorrow', group: 'All tournaments', start: 'the first serve' },
}

const NBA_CLOCK = 'America/New_York'
/** NBA nights run past midnight in Europe and Africa, so a game counts for its date in New York, as the NBA has it. Tennis goes by the calendar in UTC. */
export const dayOf = (sport: OtherSport, start: string) => dateIn(sport === 'nba' ? NBA_CLOCK : 'UTC', start)

/** The last games of an NBA night end around 06:00 UTC. The next night's games go up a few hours after that. */
export const currentDay = (sport: OtherSport, at: Date) => (sport === 'nba' ? dateIn(NBA_CLOCK, new Date(at.getTime() - 4 * 3_600_000)) : dateIn('UTC', at))
export const nextDay = (sport: OtherSport, at: Date) => shiftDate(currentDay(sport, at), 1)

/** What to call a day of games by the reader's own calendar, which can be ahead of the NBA's. */
export const dayWord = (sport: OtherSport, date: string, own: string) => {
  const { yesterday, today, tomorrow } = WORDS[sport]
  return date === own ? today : date === shiftDate(own, 1) ? tomorrow : date === shiftDate(own, -1) ? yesterday : slateTitle(date)
}

/** Long enough for overtime, or a five-set match after a late start. */
export const LASTS: Record<OtherSport, number> = { nba: 3.25 * 3_600_000, tennis: 6 * 3_600_000 }
