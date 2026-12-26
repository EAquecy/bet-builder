import { describe, expect, it } from 'vitest'
import type { RecentMatch, TeamContext } from '@/lib/data/types'
import { scoreGrid } from '@/lib/model/distributions'
import { agrees, legEvidence, playerEvidence, replay } from '@/lib/model/evidence'
import { buildLegs, countModel, matchStates } from '@/lib/model/markets'

const forecast = { home: 6, away: 4, spread: 1.2, average: { home: 5.5, away: 4.5 } }
const legs = buildLegs({ home: 'Hull', away: 'Leeds', states: matchStates(scoreGrid(1.5, 1.2)), market: null, counts: { corners: countModel(forecast) }, marketCorners: null, odds: null })
const leg = (id: string) => legs.find((l) => l.id === id)!
const recent = (ft: [number, number], corners: [number, number], ht: [number, number] | null = [0, 0]): RecentMatch[] => Array.from({ length: 10 }, () => ({ ft, ht, stats: { corners } }))
const team = (short: string, matches: RecentMatch[]) => ({ short, recent: matches }) as unknown as TeamContext

describe('evidence', () => {
  const [hull, leeds] = [team('Hull', recent([2, 0], [7, 3])), team('Leeds', recent([1, 0], [6, 2]))]
  it('puts each team in the place it has today', () => {
    expect(replay(leg('result:Hull win'), hull.recent!, 'home')).toEqual({ hits: 10, of: 10 })
    expect(replay(leg('result:Hull win'), leeds.recent!, 'away')).toEqual({ hits: 0, of: 10 })
    expect(replay(leg('homeCorners:Hull corners o5.5'), leeds.recent!, 'away').hits).toBe(0)
  })
  it('gives the record in words', () => {
    expect(legEvidence(leg('goals:o1.5'), hull, leeds)!.text).toBe('Happened in 10 of Hull’s last 10 matches and 0 of Leeds’ last 10.')
    expect(legEvidence(leg('awayCorners:Leeds corners o4.5'), hull, leeds)!.text).toBe('Happened in 10 of Leeds’ last 10 matches. For Hull’s opponents, it was 0 of 10. Average corners a match: Hull 7.0, Leeds 6.0.')
  })
  it('does not count a record that only one team has', () => {
    expect(agrees(legEvidence(leg('awayCorners:Leeds corners o4.5'), hull, leeds)!)).toBe(false)
    expect(agrees(legEvidence(leg('corners:Corners o7.5'), hull, leeds)!)).toBe(true)
  })
  it('says nothing without enough matches or half-time scores', () => {
    expect(legEvidence(leg('goals:o1.5'), team('Hull', hull.recent!.slice(0, 4)), leeds)).toBeNull()
    expect(legEvidence(leg('half1Goals:1st half: goals o0.5'), team('Hull', recent([2, 0], [7, 3], null)), leeds)).toBeNull()
  })
  it('counts a player’s last starts', () => {
    const start = { goals: 0, shots: 2, onTarget: 1, assists: 0, fouls: 0, cards: 0 }
    const form = { lastStarts: [...Array.from({ length: 7 }, () => start), { ...start, shots: 0 }] } as unknown as Parameters<typeof playerEvidence>[0]
    expect(playerEvidence(form, 'shots', 1)!.text).toBe('Had at least one shot in 7 of the last 8 starts, with 14 in all.')
  })
})
