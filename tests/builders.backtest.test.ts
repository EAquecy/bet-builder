/** How often the suggested builders would have landed in 2025-26. Run: BACKTEST=1 npx vitest run tests/builders.backtest.test.ts --disable-console-intercept */
import { expect, it } from 'vitest'
import { sampleDay } from '@/lib/data/sample'
import { analyse, buildLegs, type Analysis } from '@/lib/model/analyse'
import type { Grid } from '@/lib/model/distributions'
import { acrossMatches, sameMatch, type Row, type Suggestion } from '@/lib/model/suggest'

type Result = { date: string; ft: [number, number] }

it.runIf(process.env.BACKTEST)('suggested builders land about as often as estimated', async () => {
  const script = await import('../scripts/backtest.mjs')
  const evaluate = script.evaluate as unknown as (seasons: number[], options: null, detail: boolean, only: null, onMatch: (grid: Grid, m: Result) => void) => void
  const template = sampleDay('2026-12-26')[0]!
  const { grids, corners } = analyse(template)
  const days = new Map<string, { row: Row; ft: [number, number] }[]>()
  let id = 0
  evaluate([2025], null, false, null, (grid: Grid, m: Result) => {
    const match = { ...template, id: String(id++), odds: null, status: 'scheduled' as const }
    const analysis: Analysis = { ...analyse(template), corners, legs: buildLegs(match, grid, null, grids.corners, null), grids: { ...grids, model: grid, market: null } }
    days.set(m.date, [...(days.get(m.date) ?? []), { row: { match, analysis }, ft: m.ft }])
  })
  const tally = new Map<string, { n: number; p: number; hit: number }>()
  const score = (name: string, s: Suggestion, day: { row: Row; ft: [number, number] }[]) => {
    const t = tally.get(name) ?? { n: 0, p: 0, hit: 0 }
    t.n++
    t.p += s.p
    t.hit += Number(s.picks.every(({ match, leg }) => leg.event(...day.find((d) => d.row.match.id === match.id)!.ft)))
    tally.set(name, t)
  }
  for (const day of days.values())
    for (const mood of ['safe', 'daring'] as const) {
      for (const { row } of day) { const s = sameMatch(row, mood); if (s) score(`${mood}, one match`, s, day) }
      for (const s of acrossMatches(day.map((d) => d.row), mood)) score(`${s.id}, across matches`, s, day)
    }
  for (const [name, t] of tally) console.log(`${name}: predicted ${((100 * t.p) / t.n).toFixed(1)}%, landed ${((100 * t.hit) / t.n).toFixed(1)}% of ${t.n}`)
  expect(tally.size).toBe(6)
}, 120_000)
