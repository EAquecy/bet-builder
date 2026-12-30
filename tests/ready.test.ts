import { describe, expect, it } from 'vitest'
import { singlePick, slipCard, slipStays, slipTotal } from '@/lib/model/ready'

const pick = (id: string, p: number) => ({ id, label: id, p })

describe('league slip', () => {
  it('takes the likeliest single bet of any kind, but no player picks', () => {
    const card = [pick('player:Hull:Matt Crooks:fouls1', 0.9), pick('result:Hull or draw', 0.7), pick('corners:Corners o7.5', 0.82), pick('goals:o1.5', 0.8)]
    expect(singlePick(card, 'Hull', 'Leeds')?.path).toEqual(['Corners - Over/Under', 'Over 7.5'])
    expect(singlePick([], 'Hull', 'Leeds')).toBeNull()
  })
  it('takes only bets of one color when asked', () => {
    const card = [pick('result:Hull or draw', 0.7), pick('corners:Corners o7.5', 0.82), pick('goals:o1.5', 0.8), pick('goals:o0.5', 0.854)]
    const label = (color: 'green' | 'light' | 'amber') => singlePick(card, 'Hull', 'Leeds', color)?.label ?? null
    expect([label('green'), label('light'), label('amber')]).toEqual([null, 'goals:o0.5', 'result:Hull or draw'])
  })
  it('follows the real lineups until its first game kicks off', () => {
    const [old, now] = [[pick('goals:o1.5', 0.8)], [pick('goals:o2.5', 0.7)]]
    const saved = { savedAt: '2026-12-31T14:10:00Z', first: { savedAt: '', card: old } }
    expect(slipCard(now, saved, Date.parse('2026-12-31T15:00:00Z'))).toBe(now)
    expect(slipCard(now, saved, Date.parse('2026-12-31T12:30:00Z'))).toBe(old)
    expect(slipCard(now, undefined, 0)).toBe(now)
  })
  it('stays until every game has been played', () => {
    expect(slipStays(['finished', 'started'])).toBe(true)
    expect(slipStays(['finished', 'scheduled'])).toBe(true)
    expect(slipStays(['finished', 'postponed', 'finished'])).toBe(false)
  })
  it('multiplies odds and chances across games', () => {
    expect(slipTotal([{ odds: 1.5, p: 0.6, estimated: false }, { odds: 2, p: 0.5, estimated: true }])).toEqual({ odds: 3, p: 0.3, estimated: true })
    expect(slipTotal([])).toBeNull()
  })
})
