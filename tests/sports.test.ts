import { describe, expect, it } from 'vitest'
import { currentDay, dayOf, sportOf } from '@/lib/sports/config'
import { combosFor } from '@/lib/sports/combos'
import { colorSlips, reviewSlate, settle, shownDays, sportReports, stateOf, withGames } from '@/lib/sports/history'
import { CARD, drawCard, lands, mark } from '@/lib/sports/markets'
import { eventName, meaningOf } from '@/lib/sports/meaning'
import { listedGame, playersWith, relist, withListed, type NbaListed } from '@/lib/sports/nba/listed'
import { meanFor } from '@/lib/sports/nba/model'
import list from '../data/nba/sportybet.json'
import { together, totalOf } from '@/lib/sports/price'
import type { GameModel, Outcome, SavedGame } from '@/lib/sports/types'

const [home, away] = [{ id: 1, name: 'San Antonio Spurs', short: 'Spurs' }, { id: 2, name: 'Utah Jazz', short: 'Jazz' }]
const star = { id: 9, name: 'Big Star', side: 0 as const, min: 34, pts: 26, reb: 9, ast: 6, th: 2.4 }
const NBA: GameModel = { sport: 'nba', points: [118, 110], players: [star] }
const TENNIS: GameModel = { sport: 'tennis', base: 0.8, gap: 0.6, bestOf: 3 }
const make = (id: number, model: GameModel, start: string): SavedGame => ({
  id, group: model.sport === 'nba' ? 'NBA' : 'United Cup (men)', home, away, start, savedAt: start, model, market: 0.7, own: 0.7, best: null, facts: {}, ...drawCard(model, [home, away], new Map(), {}, null, 4000),
})
const final: Outcome = { score: [121, 109], parts: [[30, 25], [31, 28], [30, 26], [30, 30]], players: { 9: { min: 35, pts: 25, reb: 9, ast: 4, th: 3 } } }
const sets: Outcome = { score: [2, 1], parts: [[6, 4], [3, 6], [7, 6]], players: {} }

describe('settling', () => {
  it.each([['win:0', true], ['hcp:1:12.5', true], ['hcp:1:11.5', false], ['total:o229.5', true], ['total:u229.5', false], ['team:1:u109.5', true], ['half:o113.5', true], ['halfhcp:0:-8.5', false], ['quarter:o54.5', true], ['quarterhcp:1:4.5', false], ['player:9:pts:o24.5', true], ['player:9:pts:o25.5', false]])('NBA %s', (id, yes) => expect(lands(id, final)).toBe(yes))
  it.each([['win:0', true], ['games:o31.5', true], ['set:2:1', true], ['gamehcp:0:-0.5', false], ['gamehcp:0:0.5', true], ['sethcp:0:-1.5', false], ['sets:o2.5', true], ['own:1:o15.5', true], ['setgames:o9.5', true], ['tiebreak:yes', true], ['win:0&games:o22.5', true]])('tennis %s', (id, yes) => expect(lands(id, sets)).toBe(yes))
  it('leaves out what cannot be judged', () => {
    expect(mark('player:7:pts:o9.5', final)).toBe('void')
    expect(mark('win:0', sets, true)).toBe('void')
    expect(mark('half:o100.5', { ...final, parts: null })).toBe('void')
  })
})

describe('cards', () => {
  it.each([[NBA, ['win', 'total', 'team', 'hcp']], [TENNIS, ['win', 'games', 'set', 'gamehcp']]] as const)('has twelve different picks led by the usual four', (model, leads) => {
    const { card } = drawCard(model, [home, away], new Map(), {}, null, 4000)
    expect(card).toHaveLength(CARD)
    expect(new Set(card.map((c) => c.id)).size).toBe(CARD)
    expect(card.slice(0, 4).map((c) => c.id.split(':')[0])).toEqual(leads)
    expect(card.every((c) => c.p > 0.45 && c.p <= 0.95)).toBe(true)
  })
  it('counts linked picks together, and gives no total when they exclude each other', () => {
    const game = make(1, NBA, '2026-12-31T20:00:00Z')
    const [a, b] = [game.card[0]!, game.card.find((c) => c.id.startsWith('hcp'))!]
    expect(together(NBA, [a, b])).toBeGreaterThan(a.p * b.p)
    const pick = (id: string, p: number) => ({ id, p, event: '', option: '', label: '' })
    expect(totalOf(game, [pick('win:0', 0.7), pick('win:1', 0.3)])).toBeNull()
  })
})

describe('what SportyBet offers on the NBA', () => {
  const all = [...make(1, NBA, '2026-12-31T20:00:00Z').card, ...make(1, NBA, '2026-12-31T20:00:00Z').more].map((c) => c.id)
  const offer = { start: '2026-12-31T20:00:00Z', teams: [1, 2] as [number, number], margin: 2, total: 220, bets: all, players: { 9: { pts: 20 } } }
  it('puts only offered bets on the card, and the usual twelve when the list is too short', () => {
    const first = drawCard(NBA, [home, away], new Map(), {}, null, 4000).card[1]!.id
    const { card, more } = drawCard(NBA, [home, away], new Map(), {}, new Set(Array.from({ length: 60 }, (_, i) => [`total:o${200.5 + i}`, `total:u${200.5 + i}`, `half:o${90.5 + i}`, `half:u${90.5 + i}`, `team:0:o${100.5 + i}`, `team:1:o${95.5 + i}`, `hcp:0:${i - 24.5}`, `quarter:o${40.5 + i}`, `halfhcp:0:${i - 12.5}`, `quarterhcp:0:${i - 6.5}`, 'win:0', 'win:1']).flat().filter((x) => x !== first)), 4000)
    expect(card).toHaveLength(CARD)
    expect([...card, ...more].some((c) => c.id === first || c.id.startsWith('player'))).toBe(false)
    expect(drawCard(NBA, [home, away], new Map(), {}, new Set(['win:0', 'win:1']), 4000).card).toHaveLength(CARD)
  })
  it('finds the game by its teams and day', () => {
    const listed: NbaListed = { checkedAt: '', games: [offer] }
    expect(listedGame(listed, 1, 2, '2026-12-31T20:10:00Z')).toBe(offer)
    expect(listedGame(listed, 2, 1, '2026-12-31T20:00:00Z')).toBeNull()
    expect(listedGame(listed, 1, 2, '2027-01-02T20:00:00Z')).toBeNull()
  })
  it('counts as odds, and moves players toward their lines', () => {
    const none = { margin: null, total: null, best: null, win: null, prices: new Map<string, number>() }
    expect(withListed(none, offer)).toMatchObject({ margin: 2, total: 220 })
    expect(withListed({ ...none, margin: 6, total: 230, win: 0.7 }, offer)).toMatchObject({ margin: 4, total: 225, win: 0.7 })
    const [p] = playersWith([star], offer)
    expect(p).toMatchObject({ pts: 20.9, reb: 9, own: { pts: 26 } })
    expect(meanFor('pts', 20.5, 0.5)).toBeGreaterThan(19)
    expect(meanFor('pts', 20.5, 0.5)).toBeLessThan(24)
  })
  it('works a saved game out again without the feed', () => {
    const state = { through: '', ratings: { average: 114, teams: {} }, teams: {}, players: {}, rated: [], boxes: [] }
    const game = make(1, NBA, offer.start)
    const listed: NbaListed = { checkedAt: '', games: [offer] }
    const [next] = relist([game, make(2, NBA, '2027-01-05T20:00:00Z')], state, listed, new Date('2026-12-31T10:00:00Z'), {})
    const [again] = relist([next!], state, listed, new Date('2026-12-31T11:00:00Z'), {})
    const margin = (g: SavedGame) => { const m = g.model as Extract<GameModel, { sport: 'nba' }>; return m.points[0] - m.points[1] }
    expect(margin(next!)).toBeLessThan(8)
    expect(margin(next!)).toBeGreaterThan(2)
    expect(next!.model).toMatchObject({ players: [{ pts: 20.9, own: { pts: 26 } }] })
    expect(again!.model).toMatchObject({ players: [{ pts: 20.9, own: { pts: 26 } }] })
    expect(next!.card).toHaveLength(CARD)
  }, 30_000)
  it('keeps no prices in the repository', () => {
    expect(JSON.stringify(list)).not.toMatch(/odds|price/i)
    for (const g of list.games) expect(Object.keys(g).sort()).toEqual(['bets', 'margin', 'players', 'start', 'teams', 'total'])
  })
  it('names one team’s points as SportyBet does', () => expect(eventName('Away Team Over/Under (incl. overtime)', { home, away: { id: 3, name: 'Los Angeles Clippers', short: 'Clippers' } })).toBe('LA Clippers Over/Under (incl. overtime)'))
})

describe('days', () => {
  it('keeps an NBA night together past midnight in UTC', () => {
    expect(dayOf('nba', '2027-01-01T02:00:00Z')).toBe('2026-12-31')
    expect(currentDay('nba', new Date('2027-01-01T06:00:00Z'))).toBe('2026-12-31')
    expect(currentDay('nba', new Date('2027-01-01T10:00:00Z'))).toBe('2027-01-01')
    expect(dayOf('tennis', '2027-01-01T02:00:00Z')).toBe('2027-01-01')
  })
  it('knows the sport from the address', () => expect(['/', '/nba/history', '/tennis', '/history'].map(sportOf)).toEqual(['football', 'nba', 'tennis', 'football']))
  it('moves through a game', () => {
    const g = make(1, NBA, '2026-12-31T20:00:00Z')
    const at = (t: string, live = false) => stateOf('nba', g, Date.parse(t), null, false, live)
    expect([at('2026-12-31T19:00:00Z'), at('2026-12-31T21:00:00Z'), at('2027-01-01T01:00:00Z'), at('2027-01-01T01:00:00Z', true)]).toEqual(['before', 'live', 'waiting', 'live'])
  })
})

describe('the days on screen', () => {
  const day = (date: string, start: string) => ({ date, games: [make(1, NBA, start)], results: null })
  const days = [day('2026-12-30', '2026-12-31T03:00:00Z'), day('2026-12-31', '2027-01-01T01:00:00Z')]
  const at = (t: string, own: string, saved = days) => shownDays('nba', saved, Date.parse(t), own)
  it('keeps an NBA night past midnight until its last game is over, beside the new day', () => {
    expect(at('2026-12-31T00:30:00Z', '2026-12-31')).toEqual(['2026-12-30', '2026-12-31'])
    expect(at('2026-12-31T06:00:00Z', '2026-12-31')).toEqual(['2026-12-30', '2026-12-31'])
    expect(at('2026-12-31T06:30:00Z', '2026-12-31')).toEqual(['2026-12-31'])
    expect(at('2026-12-31T00:30:00Z', '2026-12-31', days.slice(1))).toEqual(['2026-12-31'])
  })
  it('never shows the next day before the reader’s own midnight', () => {
    expect(at('2027-01-01T04:30:00Z', '2026-12-31')).toEqual(['2026-12-31'])
    expect(shownDays('tennis', [{ date: '2027-01-01', games: [make(1, TENNIS, '2027-01-01T09:00:00Z')], results: null }], Date.parse('2026-12-31T12:00:00Z'), '2026-12-31')).toEqual(['2026-12-31'])
  })
})

describe('saving and marking', () => {
  const games = [make(1, NBA, '2026-12-31T20:00:00Z'), make(2, NBA, '2027-01-01T01:00:00Z')]
  const day = { date: '2026-12-31', games, combos: combosFor(games) }
  it('makes safe combinations only from the cards', () => {
    expect(day.combos.some((c) => c.mood === 'safe')).toBe(true)
    for (const c of day.combos.filter((x) => x.mood === 'safe')) for (const p of c.picks) expect(games.find((g) => g.id === p.game)!.card.some((x) => x.id === p.id)).toBe(true)
  })
  it('never changes a game that is on, and renews the others', () => {
    const fresh = games.map((g) => ({ ...g, own: 0.1 }))
    const next = withGames('nba', day, fresh, new Map(), new Date('2026-12-31T21:00:00Z'), () => [])!
    expect(next.games.map((g) => g.own)).toEqual([0.7, 0.1])
  })
  it('marks once, reviews and reports', () => {
    const empty = { date: day.date, games: {}, off: [] }
    const done = settle(day, empty, new Map([[1, { final }]]), [])!
    expect(settle(day, done, new Map([[1, { final: { ...final, score: [90, 120] } }]]), [])).toBeNull()
    const review = reviewSlate(day, done)
    expect(review.games[0]!.picks[0]!.mark).toBe('right')
    expect(review.games[1]!.picks[0]!.mark).toBeNull()
    expect(colorSlips(review, 'green').length).toBeGreaterThan(0)
    const [report] = sportReports('nba', [review])
    expect(report!.total.matches).toBe(1)
    expect(report!.total.marked).toBe(CARD)
  })
})

describe('plain words', () => {
  it('explains handicaps', () => {
    const g = { home, away }
    expect(meaningOf('hcp:0:9.5', g)).toContain('behind by up to 9')
    expect(meaningOf('hcp:1:-7.5', g)).toContain('ahead by 8 points')
    expect(meaningOf('halfhcp:0:0.5', g)).toBe('Spurs must be ahead or level at half-time.')
  })
  it('agrees with the settling', () => {
    const lose = (by: number): Outcome => ({ score: [100, 100 + by], parts: null, players: {} })
    expect([lands('hcp:0:9.5', lose(9)), lands('hcp:0:9.5', lose(10))]).toEqual([true, false])
  })
})
