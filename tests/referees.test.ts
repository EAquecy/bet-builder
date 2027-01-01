import { describe, expect, it } from 'vitest'
import { bsdEvents } from '@/lib/data/public/bsd'
import { clubName } from '@/lib/data/public/clubs'
import { refereeRecord, withReferees } from '@/lib/data/public/referees'
import type { StatRow } from '@/lib/data/public/team-stats'

const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)
/** A league with four cards in every match, then ten matches of one referee with `cards` in each. */
const league = (cards: [number, number], id = 7) => {
  const rows = Array.from({ length: 80 }, (_, i): StatRow => ({ date: day(i), home: `H${i}`, away: `A${i}`, stats: { cards: i < 70 ? [2, 2] : cards, reds: [0, 0], fouls: [10, 10] } }))
  return withReferees(rows, rows.slice(70).map((r) => ({ date: r.date, home: r.home, away: r.away, referee: id })))
}

describe('referees', () => {
  it('compares a referee with the league and holds back while matches are few', () => {
    const strict = refereeRecord([league([4, 4])], 7)!
    expect(strict.matches).toBe(10)
    expect(strict.own).toEqual({ yellows: 8, reds: 0, fouls: 20 })
    // Twice the usual number of cards in ten matches, against twenty ordinary ones. The usual number rises a little as these are added.
    expect(strict.strictness).toBeGreaterThan(1.25)
    expect(strict.strictness).toBeLessThan(1.34)
    expect(refereeRecord([league([1, 1])], 7)!.strictness).toBeLessThan(0.9)
    expect(refereeRecord([league([2, 2])], 7)!.strictness).toBeCloseTo(1)
  })
  it('adds up the leagues a referee works in, and says nothing about a stranger', () => {
    expect(refereeRecord([league([4, 4]), league([4, 4])], 7)!.matches).toBe(20)
    expect(refereeRecord([league([4, 4])], 99)).toBeNull()
  })
  it('counts reds apart from yellows', () => {
    const rows = league([2, 2]).map((r) => (r.referee ? { ...r, stats: { ...r.stats, cards: [3, 2] as [number, number], reds: [1, 0] as [number, number] } } : r))
    expect(refereeRecord([rows], 7)!.own).toMatchObject({ yellows: 3, reds: 1 })
  })
  it('matches a game that was moved by a few days, but not the return match', () => {
    const row = { date: '2026-10-04', home: 'Hearts', away: 'Celtic', stats: null }
    const log = [{ date: '2026-10-06', home: 'Hearts', away: 'Celtic', referee: 1 }]
    expect(withReferees([row], log)[0]!.referee).toBe(1)
    expect(withReferees([{ ...row, date: '2027-03-01' }], log)[0]!.referee).toBeUndefined()
  })
  it('reads the referee and knows the clubs Bzzoiro spells differently', () => {
    const event = { id: 1, league_id: 5, home_team: "Borussia M'gladbach", away_team: '1. FC Heidenheim', event_date: '2026-12-26T15:00:00+00:00', status: 'notstarted', replaced_by: null, referee_id: 12, current_minute: null, period: '', home_score: null, away_score: null, home_score_ht: null, away_score_ht: null }
    expect(bsdEvents({ results: [event] })[0]).toMatchObject({ referee: 12, home: 'Mönchengladbach', away: 'Heidenheim' })
    expect([clubName('ligue1', 'Stade Brestois'), clubName('laliga', 'Real Racing Club'), clubName('laliga', 'Deportivo de A Coruña'), clubName('ligaportugal', 'Académico Viseu FC')]).toEqual(['Brest', 'Racing Santander', 'Deportivo La Coruña', 'Académico de Viseu'])
  })
})
