import { describe, expect, it, vi } from 'vitest'
import learned from '../data/learned.json'
import { sampleDay } from '@/lib/data/sample'
import { SCORER, byEvent, report } from '@/lib/history/analytics'
import { markedPicks, readPractice } from '@/lib/history/lessons'
import { missingPlayers } from '@/lib/model/analyse'
import { adjust, eventOf, kindOf, learn, lessonFrom } from '@/lib/model/learn'
import { reviewDay, reviewMatch, tally } from '@/lib/history/review'
import { finalRows, findFinal, fromLineups, legsFor, savePrediction, settle } from '@/lib/history/settle'
import { pickDates, readPicks, readResults } from '@/lib/history/store'
import type { FinalScore, SavedMatch } from '@/lib/history/types'

vi.mock('server-only', () => ({}))

const at = new Date('2026-12-26T07:00:00Z')
const base = savePrediction(sampleDay('2026-12-26')[0]!, at)
const { home, away } = base
const pick = (id: string, p = 0.6) => ({ id, label: id, p })
const saved: SavedMatch = {
  ...base, league: 'epl', kickoff: '2026-12-26T15:00:00Z', chances: [0.6, 0.2, 0.2],
  card: [pick(`result:${home} win`), pick('goals:o2.5'), pick('half1Goals:1st half: goals o0.5'), pick('corners:Corners o9.5'), pick(`awayCorners:${away} corners o3.5`), pick(`player:${home}:A Striker`, 0.4)],
}
const final: FinalScore = { ft: [0, 1], ht: null, xg: null, reds: null, stats: {} }
const row = { date: '2026-12-26', team: home, name: 'A Striker', position: 'F', starter: true, minutes: 90, goals: 1, assists: 0, shots: 3, onTarget: 2, fouls: 1, cards: 0 }

describe('picks from the real lineups', () => {
  const match = sampleDay('2026-12-26')[0]!
  const eleven = (names: string[]) => ({ formation: null, substitutes: [], starters: names.map((name) => ({ name, short: name, number: null, position: null })) })
  const regular = (match.home.players ?? [])[0]
  const known = { ...match, lineups: { home: eleven(['Nobody Known']), away: eleven(['Nobody Else']) } }
  const before = new Date(Date.parse(match.kickoff) - 3_600_000)
  it('replaces the morning picks once, before kickoff, and keeps the first ones', () => {
    const next = fromLineups(base, known, before)!
    expect(next).toMatchObject({ basis: 'real', savedAt: before.toISOString(), first: { savedAt: base.savedAt, card: base.card } })
    expect(fromLineups(next, known, before)).toBeNull()
    expect(fromLineups(base, match, before)).toBeNull()
    expect(fromLineups(base, known, new Date(match.kickoff))).toBeNull()
  })
  it('counts a regular who is left out as missing, and one who starts as fit', () => {
    const home = { ...match.home, absences: [{ player: 'Doubt Ful', position: null, status: 'doubtful' as const, reason: 'Knee', severity: 'Starter' as const }], players: [{ ...(regular ?? { goals: 0, appearances: 0, starts: 0, scoredInLastFive: 0, goalRate: 0.2, rates: { shots: 1, onTarget: 1, assists: 0, fouls: 1, cards: 0 }, usual: { shots: 1, onTarget: 1, assists: 0, fouls: 1, cards: 0 } }), name: 'Left Out' }] }
    expect(missingPlayers({ ...known, home }, 'home').map((a) => [a.player, a.status])).toEqual([['Doubt Ful', 'out'], ['Left Out', 'out']])
    expect(missingPlayers({ ...known, home, lineups: { ...known.lineups, home: eleven(['Doubt Ful', 'Left Out']) } }, 'home')).toEqual([])
    expect(missingPlayers({ ...match, home, likely: { home: eleven(['Someone']), away: null } }, 'home').map((a) => a.status)).toEqual(['doubtful', 'doubtful'])
  })
})

describe('marking', () => {
  it('knows how to decide every pick the app can save', () => {
    for (const match of [...sampleDay('2026-12-26').map((m) => savePrediction(m, at)), ...pickDates().flatMap((d) => readPicks(d)!.matches)]) {
      const ids = new Set(legsFor(match).map((l) => l.id))
      for (const c of match.card) if (!c.id.startsWith('player:')) expect(ids, `${match.id} ${c.id}`).toContain(c.id)
    }
  })
  it('leaves picks open until their figures arrive, then keeps the marks', () => {
    const early = settle(saved, final, [])
    expect(early.marks).toEqual(['wrong', 'wrong', null, null, null, null])
    const later = settle(saved, { ...final, ft: [3, 0], ht: [0, 0], stats: { corners: [7, 3] } }, [row], early)
    expect(later.marks).toEqual(['wrong', 'wrong', 'wrong', 'right', 'wrong', 'right'])
  })
  it('does not count a scorer who never played', () => {
    expect(settle(saved, final, [{ ...row, name: 'Someone Else' }]).marks[5]).toBe('void')
    expect(settle(saved, final, [{ ...row, minutes: 20, goals: 0 }]).marks[5]).toBe('wrong')
  })
  it('reads both result sources and ignores a match played on another date', () => {
    const csv = finalRows('epl', 'Div,Date,HomeTeam,AwayTeam,FTHG,FTAG,HTHG,HTAG,HY,AY,HR,AR,HC,AC\nE0,26/12/2026,Man United,Tottenham,2,1,1,0,1,2,0,1,5,6', 'csv')
    const other = finalRows('epl', 'date,home,away,ft_home,ft_away,ht_home,ht_away,home_corners,away_corners,home_xg,away_xg\n2026-12-26,Man Utd,Spurs,2,1,1,0,9,9,1.5,0.7', 'matchday')
    const m = { ...saved, home: 'Man United', away: 'Tottenham' }
    expect(findFinal(m, [...csv, ...other])).toEqual({ ft: [2, 1], ht: [1, 0], xg: [1.5, 0.7], reds: [0, 1], yellows: [[1, 2], [1, 1]], stats: { corners: [5, 6], cards: [1, 4], reds: [0, 1] } })
    expect(findFinal({ ...m, kickoff: '2027-01-20T15:00:00Z' }, csv)).toBeNull()
  })
  it('leaves a second yellow out of booking points, as SportyBet does', () => {
    const m = { ...saved, home: 'Man United', away: 'Tottenham', card: ['points:o35.5', 'points:o45.5', 'points:u65.5'].map((id) => pick(id)) }
    const csv = finalRows('epl', 'Div,Date,HomeTeam,AwayTeam,FTHG,FTAG,HY,AY,HR,AR\nE0,26/12/2026,Man United,Tottenham,2,1,1,2,0,1', 'csv')
    const other = (yellows: number) => finalRows('epl', `date,home,away,ft_home,ft_away,home_yellow,away_yellow,home_red,away_red\n2026-12-26,Man Utd,Spurs,2,1,1,${yellows},0,1`, 'matchday')
    const marks = (rows: typeof csv) => settle(m, findFinal(m, rows)!, []).marks
    // 55 points for a straight red, 45 for two yellows. One source cannot tell which.
    expect(marks(csv)).toEqual(['right', null, 'right'])
    expect(marks([...csv, ...other(0)])).toEqual(['right', 'wrong', 'right'])
    expect(marks([...csv, ...other(2)])).toEqual(['right', 'right', 'right'])
  })
  it('marks each kind of player bet', () => {
    const m = { ...saved, card: ['shots2', 'onTarget2', 'fouls2', 'assists1', 'involved1'].map((line) => pick(`player:${home}:A Striker:${line}`)) }
    expect(settle(m, final, [row]).marks).toEqual(['right', 'right', 'wrong', 'wrong', 'right'])
  })
  it('marks goal order bets only when every possible order agrees', () => {
    const m = { ...saved, card: ['firstGoal:home', 'firstGoal:away', 'lead:home1', 'lead:away2up'].map((id) => pick(id)) }
    const marks = (f: Partial<FinalScore>) => settle(m, { ...final, ...f }, []).marks
    expect(marks({ ft: [0, 2] })).toEqual(['wrong', 'right', 'wrong', 'right'])
    expect(marks({ ft: [2, 1] })).toEqual([null, null, 'right', 'wrong'])
    expect(marks({ ft: [2, 1], ht: [0, 1] })).toEqual(['wrong', 'right', 'right', 'wrong'])
    expect(marks({ ft: [2, 1], run: [[1, 0]] })).toEqual(['right', 'wrong', 'right', 'wrong'])
  })
})

describe('review', () => {
  it('uses the chances created to tell bad luck from a bad read', () => {
    const text = (xg: [number, number]) => { const f = { ...final, xg }; return reviewMatch(saved, settle(saved, f, [])).lessons.join(' ') }
    expect(text([2.1, 0.6])).toContain('poor finishing')
    expect(text([0.6, 2.1])).toContain('too high')
  })
  it('has nothing to explain when every pick was right', () => {
    const m = { ...saved, card: [pick(`result:${away} win`)] }
    const r = reviewMatch(m, settle(m, final, []))
    expect(r.lessons).toEqual([])
    expect(tally([r])).toEqual({ right: 1, marked: 1 })
  })
  it('judges a kind of pick only after enough matches', () => {
    const m = { ...saved, card: [pick(`result:${home} win`)] }
    const many = (n: number) => byEvent(Array.from({ length: n }, () => reviewMatch(m, settle(m, final, []))))[0]!.verdict
    expect(many(49)).toBe('early')
    expect(many(50)).toBe('confident')
  })
})

describe('analytics', () => {
  it('names every saved kind of pick', () => {
    for (const m of pickDates().flatMap((d) => readPicks(d)!.matches)) for (const c of m.card) expect(eventOf(c.id, m.home, m.away), c.id).not.toBe('Not seen on SportyBet')
    expect(['goals:o1.5', 'goals:u3.5', 'result:Leeds win', 'result:Leeds or draw', 'homeGoals:Leeds goals u1.5', 'player:Leeds:A Striker', 'player:Leeds:A Striker:fouls1', 'mix:Leedso'].map((id) => eventOf(id, 'Leeds', 'Everton'))).toEqual(['Over/Under', 'Over/Under', '1X2', 'Double Chance', 'Home Team Over/Under', SCORER, 'Player Fouls', 'Home Team or Over 2.5'])
  })
  it('counts each marked pick once', () => {
    const days = pickDates().map((d) => reviewDay(readPicks(d)!, readResults(d)))
    const { total, events, leagues } = report(days, 'all')
    const { right, marked } = tally(days.flatMap((d) => d.matches))
    for (const rows of [[total], events, leagues]) {
      expect(rows.reduce((a, r) => a + r.marked, 0)).toBe(marked)
      expect(rows.reduce((a, r) => a + r.right, 0)).toBe(right)
    }
  })
  it('owns up to unlikely picks only when they mostly miss', () => {
    const m = { ...saved, card: [pick(`player:${home}:A Striker`, 0.4)] }
    const titles = (goals: number) => report([{ date: '2026-12-26', matches: Array.from({ length: 6 }, () => reviewMatch(m, settle(m, final, [{ ...row, goals }]))), combos: [] }], 'all').faults.map((f) => f.title)
    expect(titles(0)).toContain('We put unlikely picks beside likely ones')
    expect(titles(1)).toEqual([])
  })
})

describe('learning', () => {
  it('moves little on a few picks and further on many', () => {
    const few = lessonFrom([[0.75, 10, 5]])
    const many = lessonFrom([[0.75, 1000, 500]])
    expect(few.shift).toBeLessThan(0)
    expect(few.shift).toBeGreaterThan(-0.03)
    expect(many.shift).toBeLessThan(-0.5)
    expect(lessonFrom([[0.75, 1000, 750]]).shift).toBeCloseTo(0)
    expect(adjust(0.75, 'x', { x: many })).toBeLessThan(0.65)
  })
  it('keeps overs and unders apart', () => {
    expect(kindOf('homeGoals:Leeds goals u1.5', 'Leeds', 'Everton')).toBe('Home Team Over/Under: Under')
    expect(kindOf('result:Leeds win', 'Leeds', 'Everton')).toBe('1X2')
  })
  it('has learned from every marked pick so far', () => {
    const own = markedPicks()
    expect(learned.own).toBe(own.length)
    expect(JSON.parse(JSON.stringify(learn(readPractice().kinds, own)))).toEqual(learned.lessons)
  })
})
