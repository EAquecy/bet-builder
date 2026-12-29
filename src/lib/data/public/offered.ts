/**
 * What SportyBet offers on a match, worked out from a full list of its bets that a user sent. The list and its prices stay out of this repository.
 * Only our own readings of it are kept in data/sportybet.json: which of our picks it offers, and what its prices as a whole expect. Written by scripts/sportybet-list.ts.
 */
import type { Match } from '../types'
import type { PlayerLineId } from './players'
import type { StatKey } from './team-stats'

export interface Offer {
  kickoff: string
  /** Goals expected from each side. */
  goals: { home: number; away: number }
  /** Corners, shots and others expected from each side. */
  stats: Partial<Record<StatKey, { home: number; away: number }>>
  /** Ids of our picks that SportyBet offers, players' picks included. */
  picks: string[]
  /** Chances for players, by "team:name", then by line. */
  players: Record<string, Partial<Record<PlayerLineId, number>>>
  /** The market for a player to score, when it is not the usual one. */
  scorer?: string
}

export interface OfferDay {
  date: string
  checkedAt: string
  matches: Record<string, Offer>
}

/** How much its expected corners, shots and the like count beside our own forecast. Not tested on past matches, since no old prices are free, so both count the same. */
export const LIST_WEIGHT = 0.5

/** Adds the list to a match that has not been played on another day. */
export function withOffer(match: Match, day: OfferDay): Match {
  const offer = day.matches[match.id]
  if (!offer || Math.abs(Date.parse(offer.kickoff) - Date.parse(match.kickoff)) > 86_400_000 / 2) return match
  const mix = (own: number, listed: number) => own ** (1 - LIST_WEIGHT) * listed ** LIST_WEIGHT
  const stats = match.stats && Object.fromEntries(Object.entries(match.stats).map(([key, f]) => {
    const listed = offer.stats[key as StatKey]
    return [key, listed ? { ...f, home: mix(f.home, listed.home), away: mix(f.away, listed.away) } : f]
  }))
  return { ...match, offer, ...(stats ? { stats } : {}) }
}
