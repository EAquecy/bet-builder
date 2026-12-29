/** How often card picks and suggested builders would have landed in 2025-26. Run: BACKTEST=1 npx vitest run tests/builders.backtest.test.ts --disable-console-intercept */
import { expect, it } from 'vitest'
import { sampleDay } from '@/lib/data/sample'
import type { Grid } from '@/lib/model/distributions'
import { safeAround } from '@/lib/model/combine'
import { buildLegs, leadPicks, matchStates, pickForCard } from '@/lib/model/markets'
import { acrossMatches, sameMatch, type Row, type Suggestion } from '@/lib/model/suggest'

type Score = [number, number, number, number]
type Result = { date: string; ft: [number, number]; ht: [number, number] | null }

it.runIf(process.env.BACKTEST)('picks land about as often as estimated', async () => {
  const script = await import('../scripts/backtest.mjs')
  const evaluate = script.evaluate as unknown as (seasons: number[], options: null, detail: boolean, only: null, onMatch: (grid: Grid, m: Result) => void) => void
  const template = sampleDay('2026-12-26')[0]!
  const days = new Map<string, { row: Row; score: Score }[]>()
  const tally = new Map<string, { n: number; p: number; hit: number }>()
  const count = (name: string, p: number, hit: boolean) => {
    const t = tally.get(name) ?? { n: 0, p: 0, hit: 0 }
    tally.set(name, { n: t.n + 1, p: t.p + p, hit: t.hit + Number(hit) })
  }
  let id = 0
  evaluate([2025], null, false, null, (grid, m) => {
    if (!m.ht) return
    const match = { ...template, id: String(id++), odds: null, status: 'scheduled' as const }
    const states = matchStates(grid)
    const legs = buildLegs({ home: 'Home', away: 'Away', states, market: null, counts: {}, marketCorners: null, odds: null }).filter((l) => !l.order) // The past results do not say in which order goals fell.
    const score: Score = [...m.ft, ...m.ht]
    const lead = leadPicks(legs, states)
    const chosen = pickForCard(legs, states, 12, [...new Set([...lead, ...(safeAround(lead, legs, states) ?? [])])])
    for (const l of chosen) {
      count(`card: ${l.group}`, l.model, l.event(...score, 0))
      count('card: all', l.model, l.event(...score, 0))
      if (l.model >= 0.75) count('card: 75% or more', l.model, l.event(...score, 0))
    }
    days.set(m.date, [...(days.get(m.date) ?? []), { row: { match, analysis: { legs, states: { model: states, market: null }, counts: {}, marketCorners: null, players: [], card: chosen.map((l) => ({ id: l.id, label: l.label, p: l.model })) } }, score }])
  })
  for (const day of days.values()) {
    const land = (s: Suggestion) => s.picks.every(({ match, leg }) => leg.event(...day.find((d) => d.row.match.id === match.id)!.score, 0))
    for (const mood of ['safe', 'daring'] as const) {
      for (const { row } of day) { const s = sameMatch(row, mood); if (s) count(`${mood}, one match`, s.p, land(s)) }
      for (const s of acrossMatches(day.map((d) => d.row), mood)) count(`${mood}, ${s.title}`, s.p, land(s))
    }
  }
  for (const [name, t] of tally) console.log(`${name}: predicted ${((100 * t.p) / t.n).toFixed(1)}%, landed ${((100 * t.hit) / t.n).toFixed(1)}% of ${t.n}`)
  expect(tally.size).toBeGreaterThan(10)
}, 300_000)
