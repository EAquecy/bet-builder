/** What the NBA and tennis pages need, read from the saved files when the site is built. Each new save builds the site again. */
import 'server-only'
import type { Total } from '../model/price-card'
import type { OtherSport } from './config'
import { reviewSlate, type ReviewedSlate } from './history'
import { totalOf } from './price'
import { openSlates, readSlate, readSlateResults, slateDates } from './store'
import type { SavedGame, SavedSlate, SlateResults } from './types'

export interface OpenGame extends SavedGame { /** Total odds for the whole card, worked out ahead because it takes thousands of simulated games. */ all: Total | null }
export interface OpenDay extends Omit<SavedSlate, 'games'> { games: OpenGame[]; results: SlateResults | null }

export const openDays = (sport: OtherSport): OpenDay[] =>
  openSlates(sport).map((s) => ({ ...s, games: s.games.map((g) => ({ ...g, all: totalOf(g, g.card) })), results: readSlateResults(sport, s.date) }))

/** Leaves out what the history does not show, which keeps the page small. */
const slim = (g: SavedGame): SavedGame => ({ ...g, more: [], facts: {}, model: g.model.sport === 'nba' ? { ...g.model, players: [] } : g.model })

export const reviewedDays = (sport: OtherSport, last?: number): ReviewedSlate[] =>
  slateDates(sport).toReversed().slice(0, last).map((date) => {
    const day = reviewSlate(readSlate(sport, date)!, readSlateResults(sport, date))
    const games = new Map(day.games.map((g) => [g.game.id, { ...g, game: slim(g.game) }]))
    return { ...day, games: [...games.values()], combos: day.combos.map((c) => ({ ...c, games: c.games.map((x) => ({ ...x, game: games.get(x.game.game.id)! })) })) }
  })
