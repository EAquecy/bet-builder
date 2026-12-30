/** How the color slips and the safe and daring combinations did. */
import { bandOf, type Band } from '../bands'
import { LEAGUES, type LeagueId } from '../data/types'
import { singlePick } from '../model/ready'
import type { ReviewedDay, ReviewedMatch, ReviewedPick } from './review'
import type { Mark, SavedCombo } from './types'

/** The color slips went up on this day, and each one follows exactly from the saved cards. */
export const COLORS_FROM = '2026-12-30'

export type Outcome = 'landed' | 'lost' | 'void' | 'open'
/** One miss loses it. A pick that did not count drops out, as at a bookmaker. */
export const outcome = (marks: readonly Mark[]): Outcome =>
  marks.includes('wrong') ? 'lost' : marks.includes(null) ? 'open' : marks.includes('right') ? 'landed' : 'void'

export interface SlipGame {
  match: ReviewedMatch
  pick: ReviewedPick
}
export interface ReviewedSlip {
  key: string
  league: LeagueId | 'all'
  title: string
  games: SlipGame[]
  outcome: Outcome
  /** Chance that all of it lands. */
  p: number
}

const markOf = ({ match, pick }: SlipGame): Mark => (match.postponed ? 'void' : pick.mark)

/** The Bet Builder slip of one color for each league that day. */
export const colorSlips = (day: ReviewedDay, color: Band): ReviewedSlip[] =>
  day.date < COLORS_FROM ? [] : LEAGUES.flatMap(({ id, name }): ReviewedSlip[] => {
    const games = day.matches.filter((m) => m.saved.league === id).flatMap((match): SlipGame[] => {
      const found = singlePick(match.saved.card, match.saved.home, match.saved.away, color)
      const pick = found && match.picks.find((p) => p.id === found.id)
      return pick ? [{ match, pick }] : []
    })
    return games.length ? [{ key: `${day.date}${id}`, league: id, title: name, games, outcome: outcome(games.map(markOf)), p: games.reduce((a, g) => a * g.pick.p, 1) }] : []
  })

/** Every pick of a color on that day's cards, on a slip or not. */
export const colorPicks = (day: ReviewedDay, color: Band): SlipGame[] =>
  day.date < COLORS_FROM ? [] : day.matches.flatMap((match) => match.picks.filter((p) => bandOf(p.p) === color).map((pick) => ({ match, pick })))

/** The day's combinations of one kind. One that is listed both for a league and for all leagues together counts once. */
export function comboSlips(day: ReviewedDay, mood: SavedCombo['mood']): ReviewedSlip[] {
  const seen = new Set<string>()
  return day.combos.flatMap(({ combo, games }): ReviewedSlip[] => {
    const same = combo.picks.map((x) => `${x.match} ${x.id}`).sort().join('|')
    if (combo.mood !== mood || seen.has(same)) return []
    seen.add(same)
    const { saved } = games[0]!.match
    const title = combo.title ? `${combo.title}, ${combo.scope === 'all' ? 'all leagues' : LEAGUES.find((l) => l.id === combo.scope)!.name}` : `${saved.home} vs ${saved.away}`
    return [{ key: `${day.date}${combo.scope}${combo.id}${combo.savedAt}`, league: combo.scope, title, games, outcome: outcome(games.map(markOf)), p: combo.p }]
  })
}

export interface Score {
  /** Whole slips. */
  landed: number
  decided: number
  /** How many of the decided ones our own chances said would land. */
  expected: number
  right: number
  marked: number
  /** Average chance we gave the marked picks. */
  said: number
}
export function scoreOf(slips: readonly ReviewedSlip[], picks: readonly SlipGame[] = slips.flatMap((s) => s.games)): Score {
  const decided = slips.filter((s) => s.outcome === 'landed' || s.outcome === 'lost')
  const marked = picks.filter((g) => markOf(g) === 'right' || markOf(g) === 'wrong')
  return {
    landed: decided.filter((s) => s.outcome === 'landed').length, decided: decided.length, expected: decided.reduce((a, s) => a + s.p, 0),
    right: marked.filter((g) => g.pick.mark === 'right').length, marked: marked.length, said: marked.reduce((a, g) => a + g.pick.p, 0) / (marked.length || 1),
  }
}
