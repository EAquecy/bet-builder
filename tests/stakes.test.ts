import { describe, expect, it } from 'vitest'
import { bsdEvents, standingsBefore, type RawStandings } from '@/lib/data/public/bsd'
import type { ScheduleEntry, Standings, TeamContext } from '@/lib/data/types'
import { siteDay } from '@/lib/data/dates'
import { stakesOf } from '@/lib/model/stakes'

const zones = [{ label: 'Promotion', type: 'promotion', from: 1, to: 2 }, { label: 'Qualification Playoffs', type: 'playoff', from: 3, to: 6 }, { label: 'Relegation', type: 'relegation', from: 10, to: 12 }]
const table = (points: number[], played = 23, rounds = 46): Standings => ({ zones, rounds, rows: points.map((p, i) => ({ team: `T${i + 1}`, played, points: p })) })
const league: ScheduleEntry = { label: 'T2 (H)', tag: 'League', days: 3 }
const team = (n: number, next: ScheduleEntry[] = []) => ({ name: `T${n}`, short: `T${n}`, next }) as unknown as TeamContext
const POINTS = [48, 45, 43, 42, 41, 40, 34, 33, 28, 20, 20, 19]

describe('what is at stake', () => {
  it('sees a top side that can afford a defeat against one fighting relegation', () => {
    const s = stakesOf({ home: team(3, [league]), away: team(12) }, table(POINTS))
    expect(s.verdict).toBe('T12 need the win more than T3.')
    expect(s.home.loss!.answer).toBe('yes')
    expect(s.home.next!.crucial).toBe(true)
    expect(s.home.saving).toBe('They could afford to save energy for T2 in 3 days.')
    expect(s.away.loss!.answer).toBe('no')
    expect(s.away.saving).toContain('no confirmed next match')
  })
  it('counts what teams below can gain', () => {
    const at = (gap: number) => stakesOf({ home: team(6, [league]), away: team(8) }, table([48, 45, 43, 42, 41, 34 + gap, 34, 33, 28, 20, 20, 19])).home
    expect([at(4), at(3), at(2), at(1)].map((s) => [s.draw!.answer, s.loss!.answer])).toEqual([['yes', 'yes'], ['yes', 'unsure'], ['unsure', 'no'], ['no', 'no']])
    expect(at(1).saving).toBe('They have T2 in 3 days, but they cannot afford to hold back today.')
  })
  it('knows when nothing can change', () => {
    const s = stakesOf({ home: team(8), away: team(9) }, table([90, 80, 76, 75, 74, 73, 60, 58, 56, 40, 39, 38], 45))
    expect(s.verdict).toBe('Neither side has anything left to play for in the table.')
  })
  it('says so without a table or early in a season', () => {
    expect(stakesOf({ home: team(1), away: team(2) }, null).verdict).toContain('no reliable table')
    expect(stakesOf({ home: team(1), away: team(2) }, table(POINTS, 4)).verdict).toContain('too early')
  })
})

describe('the table before a day', () => {
  const raw: RawStandings = { season: { stages: [{ stage: 'regular-season', rounds: 46 }] }, zones, standings: [
    { team_name: 'Preston North End', played: 24, pts: 19, gf: 20, ga: 40, live: false }, { team_name: 'West Bromwich Albion', played: 24, pts: 18, gf: 30, ga: 30, live: false },
  ] }
  const event = { id: 1, league_id: 12, home_team: 'West Bromwich Albion', away_team: 'Preston North End', event_date: '2026-12-29T19:45:00Z', status: 'finished', replaced_by: null, current_minute: null, period: null, home_score: 0, away_score: 6, home_score_ht: 0, away_score_ht: 3 }
  it('takes the results of that day back out', () => {
    expect(standingsBefore(raw, bsdEvents({ results: [event] }), 'championship', '2026-12-29')!.rows).toEqual([{ team: 'West Brom', played: 23, points: 18 }, { team: 'Preston', played: 23, points: 16 }])
    expect(standingsBefore(raw, bsdEvents({ results: [event] }), 'championship', '2026-12-30')!.rows[0]).toEqual({ team: 'Preston', played: 24, points: 19 })
  })
})

describe('a day put up early', () => {
  it('replaces the evening before, and nothing else', () => {
    const at = (iso: string) => siteDay('UTC', new Date(iso))
    expect([at('2026-12-29T22:00:00Z'), at('2026-12-29T23:00:00Z'), at('2026-12-30T12:00:00Z'), at('2026-12-31T00:00:00Z')]).toEqual(['2026-12-29', '2026-12-30', '2026-12-30', '2026-12-31'])
  })
})
