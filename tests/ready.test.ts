import { describe, expect, it } from 'vitest'
import { singlePick, slipStays, slipTotal } from '@/lib/model/ready'

const pick = (id: string, p: number) => ({ id, label: id, p })

describe('league slip', () => {
  it('takes the likeliest single bet of any kind, but no player picks', () => {
    const card = [pick('player:Hull:Matt Crooks:fouls1', 0.9), pick('result:Hull or draw', 0.7), pick('corners:Corners o7.5', 0.82), pick('goals:o1.5', 0.8)]
    expect(singlePick(card, 'Hull', 'Leeds')?.path).toEqual(['Corners - Over/Under', 'Over 7.5'])
    expect(singlePick([], 'Hull', 'Leeds')).toBeNull()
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
