import { describe, expect, it } from 'vitest'
import { readyBuilder, singlePick, slipPicks, slipStays, slipTotal } from '@/lib/model/ready'

const pick = (id: string, p: number) => ({ id, label: id, p })

describe('ready-made bet builder', () => {
  it('keeps the highly likely picks, in the order of SportyBet’s tabs', () => {
    const card = [pick('offsides:Offsides u4.5', 0.8), pick('corners:Corners o7.5', 0.78), pick('goals:o1.5', 0.76), pick('result:Hull win', 0.6)]
    expect(readyBuilder(card, 'Hull', 'Leeds').map((x) => x.path[0])).toEqual(['Main', 'Corners', 'All'])
  })
  it('fills up to two picks when fewer are highly likely', () => {
    expect(readyBuilder([pick('result:Hull win', 0.6), pick('goals:o1.5', 0.7), pick('btts:yes', 0.5)], 'Hull', 'Leeds').map((x) => x.p)).toEqual([0.7, 0.6])
  })
  it('leaves out bets that are not in the Bet Builder', () => {
    expect(readyBuilder([pick('fouls:Fouls o19.5', 0.9), pick('goals:o1.5', 0.8), pick('btts:yes', 0.7)], 'Hull', 'Leeds').map((x) => x.id)).not.toContain('fouls:Fouls o19.5')
  })
})

describe('league slip', () => {
  const slip = (...card: ReturnType<typeof pick>[]) => slipPicks(readyBuilder(card, 'Hull', 'Leeds')).map((x) => x.p)
  it('takes the two likeliest picks from a game', () => {
    expect(slip(pick('result:Hull win', 0.76), pick('goals:o1.5', 0.8), pick('corners:Corners o7.5', 0.9))).toEqual([0.8, 0.9])
  })
  it('takes one pick when the next is not highly likely', () => {
    expect(slip(pick('result:Hull win', 0.6), pick('goals:o1.5', 0.8))).toEqual([0.8])
  })
  it('takes two picks from the only game of a slip', () => {
    expect(slipPicks(readyBuilder([pick('result:Hull win', 0.6), pick('goals:o1.5', 0.8)], 'Hull', 'Leeds'), 2)).toHaveLength(2)
  })
  it('takes the likeliest ordinary bet for a slip of single picks', () => {
    const card = [pick('player:Hull:Matt Crooks:fouls1', 0.9), pick('result:Hull or draw', 0.7), pick('goals:o1.5', 0.8)]
    expect(singlePick(card, 'Hull', 'Leeds').map((x) => x.path)).toEqual([['Over/Under', 'Over 1.5']])
    expect(singlePick([], 'Hull', 'Leeds')).toEqual([])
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
