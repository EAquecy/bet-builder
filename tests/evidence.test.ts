import { describe, expect, it } from 'vitest'
import type { RecentMatch, TeamContext } from '@/lib/data/types'
import { scoreGrid } from '@/lib/model/distributions'
import { agrees, legEvidence, playerEvidence, replay } from '@/lib/model/evidence'
import { seasonOf } from '@/lib/model/season'
import { buildLegs, countModel, matchStates } from '@/lib/model/markets'

const forecast = { home: 6, away: 4, spread: 1.2, average: { home: 5.5, away: 4.5 } }
const legs = buildLegs({ home: 'Hull', away: 'Leeds', states: matchStates(scoreGrid(1.5, 1.2)), market: null, counts: { corners: countModel(forecast) }, marketCorners: null, odds: null })
const leg = (id: string) => legs.find((l) => l.id === id)!
const recent = (ft: [number, number], corners: [number, number], ht: [number, number] | null = [0, 0]): RecentMatch[] => Array.from({ length: 10 }, () => ({ date: '2026-12-01', opponent: 'Fulham', home: true, thisSeason: true, xg: null, ft, ht, stats: { corners } }))
const team = (short: string, matches: RecentMatch[]) => ({ short, recent: matches }) as unknown as TeamContext

describe('evidence', () => {
  const [hull, leeds] = [team('Hull', recent([2, 0], [7, 3])), team('Leeds', recent([1, 0], [6, 2]))]
  it('puts each team in the place it has today', () => {
    expect(replay(leg('result:Hull win'), hull.recent!, 'home')).toEqual({ hits: 10, of: 10 })
    expect(replay(leg('result:Hull win'), leeds.recent!, 'away')).toEqual({ hits: 0, of: 10 })
    expect(replay(leg('homeCorners:Hull corners o5.5'), leeds.recent!, 'away').hits).toBe(0)
  })
  it('gives the record in words', () => {
    expect(legEvidence(leg('goals:o1.5'), hull, leeds)!.text).toBe('Happened in 10 of Hull’s 10 matches this season and 0 of Leeds’ 10.')
    expect(legEvidence(leg('awayCorners:Leeds corners o4.5'), hull, leeds)!.text).toBe('Happened in 10 of Leeds’ 10 matches this season. For Hull’s opponents, it was 0 of 10. Average corners a match: Hull 7.0, Leeds 6.0.')
  })
  it('says so when last season’s matches make up the number', () => {
    const early = team('Hull', hull.recent!.map((m, i) => ({ ...m, thisSeason: i > 3 })))
    expect(legEvidence(leg('goals:o1.5'), early, leeds)!.text).toBe('Happened in 10 of Hull’s last 10 matches and 0 of Leeds’ last 10.')
  })
  it('counts 1UP and 2UP only in matches with every goal time known', () => {
    const drew = (lead?: [number, number]): RecentMatch[] => recent([2, 2], [6, 2]).map((m) => ({ ...m, ...(lead ? { lead } : {}) }))
    expect(replay(leg('lead:home1'), drew([1, 0]), 'home')).toEqual({ hits: 10, of: 10 })
    expect(replay(leg('lead:home2up'), drew([1, 0]), 'home').hits).toBe(0)
    expect(replay(leg('lead:away2up'), drew([2, 0]), 'away').hits).toBe(10)
    expect(replay(leg('lead:home1'), drew(), 'home').of).toBe(0)
  })
  it('adds up a season', () => {
    const [h, a] = [{ ...hull.recent![0]!, ft: [2, 0] as [number, number] }, { ...hull.recent![0]!, home: false, ft: [1, 1] as [number, number] }]
    const s = seasonOf([h, a, { ...h, thisSeason: false }])
    expect([s.played, s.won, s.drawn, s.lost, s.venue(true).won, s.venue(true).played]).toEqual([2, 1, 1, 0, 1, 1])
    expect(s.share((m) => m.ft[1] === 0)).toBe(0.5)
    expect(s.mean((m) => m.stats.corners)).toEqual([7, 3])
  })
  it('does not count a record that only one team has', () => {
    expect(agrees(legEvidence(leg('awayCorners:Leeds corners o4.5'), hull, leeds)!)).toBe(false)
    expect(agrees(legEvidence(leg('corners:Corners o7.5'), hull, leeds)!)).toBe(true)
  })
  it('says nothing without enough matches or half-time scores', () => {
    expect(legEvidence(leg('goals:o1.5'), team('Hull', hull.recent!.slice(0, 4)), leeds)).toBeNull()
    expect(legEvidence(leg('half1Goals:1st half: goals o0.5'), team('Hull', recent([2, 0], [7, 3], null)), leeds)).toBeNull()
  })
  it('counts a player’s starts', () => {
    const start = { goals: 0, shots: 2, onTarget: 1, assists: 0, fouls: 0, cards: 0 }
    const form = { seasonStarts: [...Array.from({ length: 7 }, () => start), { ...start, shots: 0 }] } as unknown as Parameters<typeof playerEvidence>[0]
    expect(playerEvidence(form, 'shots', 1)!.text).toBe('Had at least one shot in 7 of 8 starts this season, with 14 in all.')
  })
})
