import { describe, expect, it } from 'vitest'
import { statusAt } from '@/lib/data/status'

const kickoff = '2026-12-26T15:00:00Z'
const at = (time: string, status: 'scheduled' | 'finished' | 'postponed' = 'scheduled') => statusAt({ kickoff, status }, Date.parse(`2026-12-26T${time}:00Z`))

describe('match status by the clock', () => {
  it('goes from open to in play to finished', () => {
    expect([at('14:59'), at('15:00'), at('17:14'), at('17:15')]).toEqual(['scheduled', 'started', 'started', 'finished'])
  })
  it('keeps what the feed already knows', () => {
    expect([at('16:30', 'finished'), at('20:00', 'postponed')]).toEqual(['finished', 'postponed'])
  })
})
