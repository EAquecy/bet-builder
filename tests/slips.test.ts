import { describe, expect, it } from 'vitest'
import { sampleDay } from '@/lib/data/sample'
import { extraPicks, withCombos } from '@/lib/history/combos'
import { reviewDay } from '@/lib/history/review'
import { legsFor, savePrediction, settle } from '@/lib/history/settle'
import { colorPicks, colorSlips, comboSlips, outcome, scoreOf } from '@/lib/history/slips'
import type { FinalScore, SavedDay } from '@/lib/history/types'

const morning = new Date('2026-12-31T07:00:00Z')
const matches = sampleDay('2026-12-31')
const day: SavedDay = withCombos({ date: '2026-12-31', matches: matches.map((m) => savePrediction(m, morning)) }, matches, morning)
const final: FinalScore = { ft: [2, 1], ht: [1, 0], xg: null, reds: [0, 0], stats: {} }

describe('saved combinations', () => {
  it('saves what Risk level shows, with picks the results can decide', () => {
    expect(new Set(day.combos!.map((c) => c.mood))).toEqual(new Set(['safe', 'daring']))
    for (const c of day.combos!) for (const x of c.picks) {
      const saved = day.matches.find((m) => m.id === x.match)!
      if (c.mood === 'safe') expect(saved.card.map((p) => p.id)).toContain(x.id)
      if (!x.id.startsWith('player:')) expect(legsFor(saved).map((l) => l.id)).toContain(x.id)
    }
  })
  it('leaves a combination alone once one of its matches is about to start', () => {
    const first = Math.min(...matches.map((m) => Date.parse(m.kickoff)))
    const begun = new Set(matches.filter((m) => Date.parse(m.kickoff) - first <= 120_000).map((m) => m.id))
    const marked = { ...day, combos: day.combos!.map((c) => ({ ...c, savedAt: 'morning' })) }
    const later = withCombos(marked, matches, new Date(first))
    const old = marked.combos.filter((c) => c.picks.some((x) => begun.has(x.match)))
    expect(old.length).toBeGreaterThan(0)
    expect(later.combos!.filter((c) => c.savedAt === 'morning')).toEqual(old)
    expect(later.combos!.filter((c) => c.savedAt !== 'morning').flatMap((c) => c.picks).some((x) => begun.has(x.match))).toBe(false)
  })
  it('marks picks that are on no card, and the combination with them', () => {
    const results = { date: day.date, matches: Object.fromEntries(day.matches.map((m) => [m.id, settle(m, final, [], undefined, extraPicks(day, m.id))])) }
    const slips = comboSlips(reviewDay(day, results), 'daring').filter((s) => s.games.every((g) => !g.pick.id.startsWith('player:')))
    expect(slips.length).toBeGreaterThan(0)
    for (const s of slips) expect(['landed', 'lost']).toContain(s.outcome)
    expect(comboSlips(reviewDay(day, null), 'daring').every((s) => s.outcome === 'open')).toBe(true)
  })
})

describe('slip results', () => {
  it('loses on one miss, waits for the rest, and drops picks that did not count', () => {
    expect([outcome(['right', 'right']), outcome(['right', null]), outcome(['wrong', null]), outcome(['right', 'void']), outcome(['void'])]).toEqual(['landed', 'open', 'lost', 'landed', 'void'])
  })
  it('follows the color of each pick, from the first day of the color slips', () => {
    const reviewed = reviewDay(day, null)
    const slips = colorSlips(reviewed, 'light')
    expect(slips.length).toBeGreaterThan(0)
    for (const g of slips.flatMap((s) => s.games)) expect(colorPicks(reviewed, 'light').map((x) => x.pick)).toContain(g.pick)
    expect(colorSlips({ ...reviewed, date: '2026-12-29' }, 'light')).toEqual([])
    expect(scoreOf(slips)).toMatchObject({ decided: 0, marked: 0 })
  })
})
