/**
 * What SportyBet offers on tennis matches, worked out from a full list of its bets that the user sent. The list and its prices stay out of this repository.
 * Only our own readings are kept in data/tennis/sportybet.json: which of our bets it offers, and what its prices as a whole expect. Written by scripts/sportybet-tennis.ts.
 */
import { sameName } from '../../data/names'
import type { Lessons } from '../../model/learn'
import { devigPower } from '../../quant/odds'
import { drawCard, type Drawn } from '../markets'
import type { GameModel, SavedGame, SportPick } from '../types'
import { gapFor, holdBase, type Circuit } from './model'

/** Share of the serve strength that comes from SportyBet's total games. The same as for the other sports, a judgment that no free past prices could test. */
const LIST_WEIGHT = 0.85

export interface ListedMatch {
  start: string
  /** In SportyBet's order, where the first is "Home" and the second "Away". */
  players: [string, string]
  /** Chance that the first player wins. */
  win: number | null
  /** How often a server wins the game, from its lines on the total games. */
  hold: number | null
  /** Ids of our bets that it offers, in its order of players. */
  bets: string[]
}
export interface TennisListed { checkedAt: string; games: ListedMatch[] }

/** The same bet with the two players the other way round. */
export const turned = (id: string) => id.replace(/(^|&)(win|gamehcp|sethcp|set1hcp|own|set:\d):([01])/g, (_, start: string, kind: string, side: string) => `${start}${kind}:${1 - Number(side)}`)
const turnedOption = (option: string) => option.replace(/\b(Home|Away)\b/g, (side) => (side === 'Home' ? 'Away' : 'Home'))

/** The listed match between these players in our order, and whether SportyBet has them the other way round. */
export function listedMatch(list: TennisListed | null, home: string, away: string, start: string): (ListedMatch & { swapped: boolean }) | null {
  for (const g of list?.games ?? []) {
    if (Math.abs(Date.parse(g.start) - Date.parse(start)) > 18 * 3_600_000) continue
    const [a, b] = g.players
    if (sameName(a, home) && sameName(b, away)) return { ...g, swapped: false }
    if (sameName(b, home) && sameName(a, away)) return { ...g, players: [b, a], win: g.win === null ? null : 1 - g.win, bets: g.bets.map(turned), swapped: true }
  }
  return null
}

type Offer = ReturnType<typeof listedMatch>

/** The list counts as one more bookmaker beside the odds in the feed. */
export const marketWith = (odds: readonly [number, number] | null, offer: Offer): number | null => {
  const feed = odds && devigPower([...odds]).p[0]!
  const win = offer?.win ?? null
  return feed === null ? win : win === null ? feed : (feed + win) / 2
}

export function tennisModel(tour: Circuit, surface: string, win: number, bestOf: 3 | 5, offer: Offer): Extract<GameModel, { sport: 'tennis' }> {
  const usual = holdBase(tour, surface)
  const base = offer?.hold ? Math.round((LIST_WEIGHT * offer.hold + (1 - LIST_WEIGHT) * usual) * 1e4) / 1e4 : usual
  return { sport: 'tennis', base, gap: Math.round(gapFor(win, base, bestOf) * 1e4) / 1e4, bestOf }
}

/** The card with only what SportyBet offers, and "Home" and "Away" as it has them. */
export function drawTennis(model: GameModel, sides: Parameters<typeof drawCard>[1], prices: ReadonlyMap<string, number>, lessons: Lessons, offer: Offer): Drawn {
  const drawn = drawCard(model, sides, prices, lessons, offer && new Set(offer.bets))
  if (!offer?.swapped) return drawn
  const turn = (p: SportPick): SportPick => ({ ...p, option: turnedOption(p.option) })
  return { card: drawn.card.map(turn), more: drawn.more.map(turn) }
}

/** Works saved matches out again with SportyBet's list, without a request to the feed. Matches that are not on the list are left out of the answer. */
export function relistTennis(games: readonly SavedGame[], list: TennisListed, now: Date, lessons: Lessons): SavedGame[] {
  return games.flatMap((g) => {
    const offer = listedMatch(list, g.home.name, g.away.name, g.start)
    if (!offer || g.model.sport !== 'tennis') return []
    const odds = g.best as [number, number] | null
    const market = marketWith(odds, offer)
    const model = tennisModel(g.group.endsWith('(women)') ? 'WTA' : 'ATP', g.facts.tennis?.surface ?? 'hard', market ?? g.own, g.model.bestOf, offer)
    const prices = new Map((odds ?? []).map((o, i) => [`win:${i}`, o] as const))
    return [{ ...g, savedAt: now.toISOString(), model, market, ...drawTennis(model, [g.home, g.away], prices, lessons, offer) }]
  })
}
