import { describe, expect, it, vi } from 'vitest'
import { pickDates, readPicks } from '@/lib/history/store'
import { legsFor } from '@/lib/history/settle'
import { onSportyBet } from '@/lib/sportybet'

vi.mock('server-only', () => ({}))

const path = (id: string) => onSportyBet(id, 'Hull', 'Liverpool')?.path.join(' > ')

describe('SportyBet locations', () => {
  it.each([
    ['result:Liverpool win', 'Bet Builder > Main > 1X2 > Away (Liverpool)'],
    ['result:Liverpool or draw', 'Bet Builder > Main > Double Chance > Draw or Away'],
    ['goals:o1.5', 'Bet Builder > Main > Over/Under > Over 1.5'],
    ['homeGoals:Hull goals u1.5', 'Bet Builder > Goals > Hull Over/Under > Under 1.5'],
    ['corners:Corners o7.5', 'Bet Builder > Corners > Corners - Over/Under > Over 7.5'],
    ['cornerHandicap:Liverpool1.5', 'Bet Builder > Corners > Corner Handicap > Away +1.5'],
    ['handicap:Hull-1.5', 'Bet Builder > Main > Asian Handicap > Home -1.5'],
    ['half2:Liverpool or draw', 'Bet Builder > Half > 2nd Half - Double Chance > Draw or Away'],
    ['half2Team:2nd half: Liverpool goals o0.5', 'Bet Builder > Goals > 2nd Half - Liverpool Over/Under > Over 0.5'],
    ['mix:Liverpoolu', 'Bet Builder > All > Away or Under 2.5 > Yes'],
    ['mix:Drawo', 'Bet Builder > All > Draw or Over 2.5 > Yes'],
    ['dcGoals:Liverpool or drawo1.5', 'Bet Builder > All > Double Chance & Over/Under 1.5 > Draw or Away, Over 1.5'],
    ['shots:away', 'Bet Builder > All > Shots 1X2 > Away (Liverpool)'],
    ['offsides:Hull offsides o1.5', 'Bet Builder > All > Home Team Offsides Over/Under > Over 1.5'],
    ['saves:Hull saves o2.5', 'Bet Builder > All > Player Saves > Hull’s goalkeeper, 3+'],
    ['player:Liverpool:Alexander Isak', 'Bet Builder > Players > Player goals (incl. overtime) > Alexander Isak, 1+'],
    ['player:Hull:Matt Crooks:fouls1', 'Bet Builder > Players > Player Fouls > Matt Crooks, 1+'],
    ['points:u45.5', 'Bet Builder > Bookings > Booking Points-Over/Under > Under 45.5'],
    ['fouls:Fouls o21.5', 'Markets > All > Fouls Over/Under > Over 21.5'],
  ])('%s', (id, expected) => expect(path(id)).toBe(expected))

  it('knows every bet except saves that SportyBet was not seen to offer', () => {
    const day = readPicks(pickDates().at(-1)!)!
    const missing = day.matches.flatMap((m) => legsFor(m).flatMap((l) => {
      const at = onSportyBet(l.id, m.home, m.away)
      if (at) expect(at.path.every((x) => x && !/undefined|NaN/.test(x)), l.id).toBe(true)
      return at ? [] : [l.group]
    }))
    expect([...new Set(missing)]).toEqual(['saves'])
  })
})
