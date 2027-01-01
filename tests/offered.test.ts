import { describe, expect, it } from 'vitest'
import offers from '../data/sportybet.json'
import { withOffer, type Offer, type OfferDay } from '@/lib/data/public/offered'
import { sampleDay } from '@/lib/data/sample'
import { analyse } from '@/lib/model/analyse'
import { eventOf } from '@/lib/model/learn'

const match = sampleDay('2026-12-26')[0]!
const plain = analyse(match)
const all = plain.legs.map((l) => l.id)
const day = (offer: Partial<Offer>): OfferDay => ({ date: '2026-12-26', checkedAt: '', matches: { [match.id]: { kickoff: match.kickoff, goals: { home: 0.6, away: 2.6 }, stats: {}, picks: all, players: {}, ...offer } } })

describe('what SportyBet offers', () => {
  it('leaves other matches, and the same fixture on another day, alone', () => {
    expect(withOffer(match, { ...day({}), matches: {} })).toBe(match)
    expect(withOffer(match, day({ kickoff: '2026-11-01T15:00:00Z' }))).toBe(match)
  })
  it('puts only picks it offers on the card', () => {
    const without = plain.card.filter((c) => !c.id.startsWith('player:')).slice(1).map((c) => c.id)
    const a = analyse(withOffer(match, day({ picks: all.filter((id) => !without.includes(id)) })))
    expect(a.card).toHaveLength(12)
    expect(a.card.filter((c) => without.includes(c.id) || c.id.startsWith('player:'))).toEqual([])
  })
  it('keeps the usual picks when nothing on the winner is offered', () => {
    const a = analyse(withOffer(match, day({ picks: ['goals:o4.5', 'goals:u4.5'] })))
    expect(a.card).toHaveLength(12)
    expect(a.card[0]!.id).toMatch(/^result:/)
  })
  it('suggests offsides in every league but the Championship, which has no VAR', () => {
    const offsides = { home: 2, away: 2, spread: 1.2, average: { home: 2, away: 2 } }
    const picked = (league: 'epl' | 'championship') => {
      const { legs, card } = analyse({ ...match, league, offer: undefined, stats: { ...match.stats, offsides } })
      return [...legs, ...card].filter((x) => x.id.startsWith('offsides:')).length
    }
    expect(picked('epl')).toBeGreaterThan(0)
    expect(picked('championship')).toBe(0)
  })
  it('puts 1UP and 2UP for the likelier side on the card, except in Wales', () => {
    const ups = (league: 'epl' | 'cymru') => analyse({ ...match, league, offer: undefined }).card.filter((x) => x.id.startsWith('lead:')).map((x) => x.id)
    expect(ups('epl')[0]).toMatch(/^lead:(home|away)(1|2up)$/)
    expect(new Set(ups('epl').map((id) => id.slice(5, 9))).size).toBe(1)
    expect(ups('cymru')).toEqual([])
  })
  it('never suggests goalkeeper saves', () => {
    const saves = { home: 3, away: 3, spread: 1.5, average: { home: 3, away: 3 } }
    const { legs, card } = analyse({ ...match, stats: { ...match.stats, saves } })
    expect([...legs, ...card].filter((x) => x.id.startsWith('saves:'))).toEqual([])
  })
  it('moves the expected goals toward its prices', () => {
    const { goals } = analyse(withOffer({ ...match, odds: null }, day({})))
    expect(goals.home).toBeLessThan(plain.goals.home)
    expect(goals.away).toBeGreaterThan(plain.goals.away)
  })
  it('keeps no prices in the repository', () => {
    expect(JSON.stringify(offers)).not.toMatch(/odds|price/i)
    for (const o of Object.values((offers as unknown as OfferDay).matches)) expect(Object.keys(o).filter((k) => k !== 'scorer').sort()).toEqual(['goals', 'kickoff', 'picks', 'players', 'stats'])
  })
  it('counts team bets together whatever SportyBet calls the club', () => {
    expect(eventOf('homeGoals:Hull goals u1.5', 'Hull', 'Leeds')).toBe('Home Team Over/Under')
    expect(eventOf('half2Team:2nd half: Leeds goals o0.5', 'Hull', 'Leeds')).toBe('2nd Half - Away Team Over/Under')
  })
})
