import { describe, expect, it } from 'vitest'
import briefingFile from '../data/briefing.json'
import { parseBriefing, type Briefing } from '@/lib/data/public/briefing'
import { leagueSlate } from '@/lib/data/public/build'
import { cupMatches } from '@/lib/data/public/cups'
import { isKnownClub, knownClubs } from '@/lib/data/public/clubs'
import { fromCsv, fromMatchday, fromOpenFootball, matchdayExtras, mergeRecords, zonedTime, type MatchRecord } from '@/lib/data/public/records'
import { startingRatings } from '@/lib/data/public/ratings'
import { hasKit, matchKits } from '@/lib/kits'
import { analyse } from '@/lib/model/analyse'

const now = new Date('2026-12-26T08:00:00Z')
const schedule = fromOpenFootball('epl', 2026, [
  { date: '2026-12-26', time: '15:00', team1: 'Everton FC', team2: 'Sunderland AFC' },
  { date: '2026-12-26', team1: 'Chelsea FC', team2: 'Arsenal FC' },
  { date: '2026-12-27', time: '16:30', team1: 'Manchester United FC', team2: 'Nottingham Forest FC' },
  { date: '2026-12-19', time: '15:00', team1: 'Arsenal FC', team2: 'Everton FC', score: { ft: [2, 1], ht: [1, 0] } },
])
const csv = '\uFEFFDiv,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG,FTR,HTHG,HTAG,HC,AC,HxG,AxG,MaxH,MaxD,MaxA,AvgH,AvgD,AvgA,Max>2.5,Max<2.5,Avg>2.5,Avg<2.5\r\nE0,26/12/2026,15:00,Everton,Sunderland,,,,,,,,,,1.9,3.6,4.8,1.85,3.45,4.5,2.1,1.85,2.02,1.8\r\nE0,19/12/2026,15:00,Arsenal,Everton,2,1,H,1,0,7,3,1.8,0.9,,,,,,,,,,\r\n,,,\r\nXX,19/12/2026,15:00,A,B,1,0\r\n'

const slate = (records: MatchRecord[], briefing: Briefing | null = null, tz = 'UTC') => leagueSlate('epl', 'Premier League', records, briefing, tz, now)

describe('free sources', () => {
  it('converts league time to UTC in winter and summer', () => {
    expect(zonedTime('2026-12-26', '21:00', 'Europe/Madrid')).toBe('2026-12-26T20:00:00.000Z')
    expect(zonedTime('2026-08-22', '9:30', 'Europe/London')).toBe('2026-08-22T08:30:00.000Z')
  })
  it('reads results, corners and prices from the CSV and skips other divisions', () => {
    const [next, past, ...rest] = fromCsv(csv)
    expect(rest).toEqual([])
    expect(next).toMatchObject({ league: 'epl', season: 2026, date: '2026-12-26', kickoff: '2026-12-26T15:00:00.000Z', ft: null, corners: null })
    expect(next!.odds!.best.h2h).toEqual([1.9, 3.6, 4.8])
    expect(next!.odds!.sharp.totals).toEqual([{ line: 2.5, over: 2.02, under: 1.8 }])
    expect(past).toMatchObject({ ft: [2, 1], ht: [1, 0], corners: [7, 3], xg: [1.8, 0.9], odds: null })
  })
  it('merges both sources without losing a field', () => {
    const merged = mergeRecords(schedule, fromCsv(csv))
    expect(merged).toHaveLength(4)
    expect(merged.find((m) => m.home === 'Arsenal')).toMatchObject({ ft: [2, 1], corners: [7, 3] })
  })
  it('shows tomorrow’s matches when asked for a day ahead', () => {
    const { matches } = leagueSlate('epl', 'Premier League', schedule, null, 'UTC', now, undefined, undefined, 1)
    expect(matches.map((m) => m.home.name)).toEqual(['Man United'])
  })
  it('shows only today’s matches that have a confirmed time', () => {
    const { matches } = slate(schedule)
    expect(matches.map((m) => `${m.home.name} ${m.away.name}`)).toEqual(['Everton Sunderland'])
    expect(matches[0]!.home.previous).toMatchObject({ label: 'Arsenal (A)', days: -7, result: 'L 1-2' })
    expect(matches[0]!.teamNews.checked).toBe(false)
    expect(analyse(matches[0]!).action).toBe('PASS')
  })
  it('follows the viewer’s timezone', () => {
    const late = fromOpenFootball('epl', 2026, [{ date: '2026-12-26', time: '20:00', team1: 'Newcastle United FC', team2: 'Manchester City FC' }])
    expect(slate(late, null, 'Asia/Tokyo').matches).toEqual([])
  })
  it('adds team news and its prices to the right match', () => {
    const briefing: Briefing = {
      date: '2026-12-26', checkedAt: '2026-12-26T07:00:00Z',
      matches: [{
        league: 'epl', home: 'Everton', away: 'Sunderland', kickoff: '2026-12-26T15:00:00Z', coaches: { home: null }, sources: ['https://example.com/a'],
        teamNews: { home: [{ player: 'X', position: null, status: 'out', reason: 'Suspended', severity: 'Starter' }], away: [] },
        odds: { source: 'Book', published: '2026-12-24', h2h: [1.87, 3.45, 4.5] },
      }],
    }
    const match = slate(schedule, briefing).matches[0]!
    expect(match.home.absences).toHaveLength(1)
    expect(match.home.coach).toBeNull()
    expect(match.teamNews.checked).toBe(true)
    expect(match.odds!.best.source).toBe('Book, 24 December')
    // A fuller price from the feed wins over the briefing's.
    expect(slate(mergeRecords(schedule, fromCsv(csv)), briefing).matches[0]!.odds!.best.h2h[0]).toBe(1.9)
  })
  it('warns when results are old and hides the table', () => {
    const { matches, warnings } = slate(schedule.filter((m) => !m.ft))
    expect(warnings).toHaveLength(1)
    expect(matches[0]!.home.position).toBeNull()
  })
})

describe('how far each side was ahead', () => {
  const head = 'date,home,away,score_home,score_away\n'
  const lead = (ft: string, goals: string) => matchdayExtras('epl', `date,home,away,ft_home,ft_away\n2026-12-01,Hull,Leeds,${ft}`, head + goals.split(' ').filter(Boolean).map((g) => `2026-12-01,Hull,Leeds,${g}\n`).join(''))[0]?.lead
  it('follows the goals', () => {
    expect(lead('2,2', '1,0 2,0 2,1 2,2')).toEqual([2, 0])
    expect(lead('0,0', '')).toEqual([0, 0])
  })
  it('says nothing when a goal is missing', () => expect(lead('2,1', '1,0 2,1')).toBeUndefined())
})

describe('the stored briefing', () => {
  it('is well formed and uses known club names', () => {
    const briefing = parseBriefing(briefingFile)
    expect(briefing).not.toBeNull()
    for (const m of briefing!.matches) for (const club of [m.home, m.away]) expect(isKnownClub(m.league, club), club).toBe(true)
  })
  it('is rejected when an entry is malformed', () => {
    // A made-up match, because the stored file is empty on days without games.
    const first = { league: 'epl', home: 'Fulham', away: 'Arsenal', kickoff: '2026-12-30T19:30:00Z', teamNews: null, sources: ['https://example.com/preview'] }
    expect(parseBriefing({ ...briefingFile, matches: [first] })).not.toBeNull()
    expect(parseBriefing({ ...briefingFile, matches: [{ ...first, sources: [] }] })).toBeNull()
    expect(parseBriefing({ ...briefingFile, matches: [{ ...first, kickoff: '15:00' }] })).toBeNull()
  })
})

describe('shirts', () => {
  it('covers every known club and avoids clashes', () => {
    expect(knownClubs().filter((c) => !hasKit(c) && !isKnownClub('cymru', c))).toEqual([])
    const [home, away] = matchKits('Liverpool', 'Arsenal')
    expect(away.shirt).not.toBe(home.shirt)
  })
})

describe('more leagues', () => {
  it('counts cups for rest days and Europe for the record too', () => {
    const file = (rows: string) => `date,time,home,away,ft_home,ft_away,home_corners,away_corners\n${rows}`
    const cups = [
      ...cupMatches('epl', 'Champions League', file('2026-12-09,21:00,Slavia Prague,Arsenal,0,2,3,8\n2026-12-09,21:00,Slavia Praha,Arsenal,0,2,3,8\n2026-12-09,21:00,PSV,Inter,1,1,4,4')),
      ...cupMatches('epl', 'Cup', file('2026-12-23,20:45,Everton,Tranmere Rovers,3,2,9,1\n2026-12-29,20:45,Everton,Arsenal,,,,')),
    ]
    expect(cups.map((c) => `${c.home}-${c.away}`)).toEqual(['Slavia Prague-Arsenal', 'Everton-Tranmere Rovers', 'Everton-Arsenal'])
    const today = [...schedule, ...fromOpenFootball('epl', 2026, [{ date: '2026-12-26', time: '17:30', team1: 'Arsenal FC', team2: 'Chelsea FC' }])]
    const { matches } = leagueSlate('epl', 'Premier League', today, null, 'UTC', now, undefined, [], 0, cups)
    const [everton, arsenal] = [matches.find((m) => m.home.name === 'Everton')!.home, matches.find((m) => m.home.name === 'Arsenal')!.home]
    expect(everton.previous).toMatchObject({ tag: 'Cup', days: -3, result: 'W 3-2' })
    expect(everton.next[0]).toMatchObject({ tag: 'Cup', days: 3 })
    expect(everton.recent!.some((m) => m.opponent === 'Tranmere Rovers')).toBe(false)
    expect(arsenal.recent![0]).toMatchObject({ competition: 'Champions League', ft: [2, 0], home: false, stats: { corners: [8, 3] } })
  })
  it('reads Welsh fixtures, which are listed in Central European time', () => {
    const [played, next] = fromMatchday('cymru', 'gw,date,time,home,away,ft_home,ft_away\n20,2026-12-18,20:45,Colwyn Bay,TNS,0,4\n21,2026-12-26,13:00,Barry,Penybont,,\n')
    expect(played).toMatchObject({ away: 'The New Saints', ft: [0, 4], kickoff: null })
    expect(next).toMatchObject({ home: 'Barry Town', kickoff: '2026-12-26T12:00:00.000Z', ft: null })
  })
  it('keeps both meetings when a side hosts the same opponent twice', () => {
    const row = (date: string) => `SC0,${date},15:00,Celtic,Motherwell,1,0`
    expect(mergeRecords(fromCsv(`Div,Date,Time,HomeTeam,AwayTeam,FTHG,FTAG\n${row('01/09/2026')}\n${row('10/04/2027')}`))).toHaveLength(2)
  })
  it('gives relegated clubs a stronger start than promoted ones', () => {
    const starts = startingRatings(['Wolves', 'Lincoln', 'Stoke'], new Set(['Stoke']), new Set(['Wolves']))
    expect(starts.get('Wolves')!.attack).toBeGreaterThan(starts.get('Lincoln')!.attack)
    expect(starts.has('Stoke')).toBe(false)
  })
})
