import { describe, expect, it, vi } from 'vitest'
import { pickDates, readPicks } from '@/lib/history/store'
import { legsFor } from '@/lib/history/settle'
import { meaning } from '@/lib/model/meaning'
import { onSportyBet } from '@/lib/sportybet'

vi.mock('server-only', () => ({}))

const path = (id: string) => onSportyBet(id, 'Hull', 'Liverpool')?.path.join(' > ')

describe('SportyBet locations', () => {
  it.each([
    ['result:Liverpool win', 'Bet Builder > Main > 1X2 > Away (Liverpool)'],
    ['result:Liverpool or draw', 'Bet Builder > Main > Double Chance > Draw or Away'],
    ['goals:o1.5', 'Bet Builder > Main > Over/Under > Over 1.5'],
    ['homeGoals:Hull goals u1.5', 'Bet Builder > Goals > Hull City Over/Under > Under 1.5'],
    ['corners:Corners o7.5', 'Bet Builder > Corners > Corners - Over/Under > Over 7.5'],
    ['cornerHandicap:Liverpool1.5', 'Bet Builder > Corners > Corner Handicap > Away (+1.5)'],
    ['handicap:Hull-1.5', 'Bet Builder > Main > Asian Handicap > Home (-1.5)'],
    ['half2:Liverpool or draw', 'Bet Builder > Half > 2nd Half - Double Chance > Draw or Away'],
    ['half2Team:2nd half: Liverpool goals o0.5', 'Bet Builder > Goals > 2nd Half - Liverpool Over/Under > Over 0.5'],
    ['mix:Liverpoolu', 'Bet Builder > All > Away or Under 2.5 > Yes'],
    ['mix:Drawo', 'Bet Builder > All > Draw or Over 2.5 > Yes'],
    ['dcGoals:Liverpool or drawo1.5', 'Bet Builder > All > Double Chance & Over/Under 1.5 > Draw/Away & Over 1.5'],
    ['shots:away', 'Bet Builder > All > Shots 1X2 > Away (Liverpool)'],
    ['offsides:Hull offsides o1.5', 'Bet Builder > All > Home Team Offsides Over/Under > Over 1.5'],
    ['saves:Hull saves o2.5', 'Bet Builder > Players > Player Saves > Hull’s goalkeeper, 3+'],
    ['player:Liverpool:Alexander Isak', 'Bet Builder > Players > Player goals (incl. overtime) > Alexander Isak, 1+'],
    ['player:Hull:Matt Crooks:fouls1', 'Bet Builder > Players > Player Fouls > Matt Crooks, 1+'],
    ['homeCards:Hull bookings o1.5', 'Markets > Bookings > Home Team Total Bookings > Over 1.5'],
    ['margin:Liverpool3', 'Bet Builder > Main > Winning Margin > Away by 3+'],
    ['resultBtts:Hull wingg', 'Bet Builder > All > 1X2 & GG/NG > Home & Yes'],
    ['points:u45.5', 'Bet Builder > Bookings > Booking Points-Over/Under > Under 45.5'],
    ['fouls:Fouls o21.5', 'Markets > Match > Fouls Over/Under > Over 21.5'],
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

describe('meaning', () => {
  it.each([
    ['mix:Leedso', 'Leeds or over 2.5 goals', 'Right if at least one happens: Leeds win, or there are 3 or more goals.'],
    ['mix:Drawcs', 'Draw or any clean sheet', 'Right if at least one happens: the match is a draw, or at least one team does not score.'],
    ['dcGoals:Leeds or drawu4.5', 'Leeds or draw & under 4.5 goals', 'Right only if both happen: Leeds win or draw, and there are 4 goals or fewer.'],
    ['dcGoals:Leeds or Villao1.5', 'Leeds or Villa & over 1.5 goals', 'Right only if both happen: there is a winner (no draw), and there are 2 or more goals.'],
    ['resultGoals:Leeds winu1.5', 'Leeds win & under 1.5 goals', 'Right only if both happen: Leeds win, and there is 1 goal or none.'],
    ['goalsBtts:overgg', 'Goals over 2.5 & GG', 'Right only if both happen: there are 3 or more goals, and both teams score.'],
    ['lead:away2up', 'Leeds win or lead by 2 (2UP)', 'Right as soon as Leeds are two goals ahead at any time, even if they don’t win. Also right if they win by any score. Extra time does not count.'],
  ])('%s', (id, label, text) => expect(meaning(id, label)).toBe(text))
  it('leaves picks with one part alone', () => expect(meaning('result:Leeds or draw', 'Leeds or draw')).toBeNull())
})
