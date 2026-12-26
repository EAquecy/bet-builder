// Walk-forward test of the ratings: every match is predicted only from matches played before it.
// Run: node scripts/backtest.mjs [--tune]
import { readFile } from 'node:fs/promises'
import { RATING_OPTIONS, rateTeams } from '../src/lib/data/public/ratings.ts'
import { outcomes, probability, scoreGrid } from '../src/lib/model/distributions.ts'

const history = JSON.parse(await readFile(new URL('../src/lib/data/public/history.json', import.meta.url)))

export function evaluate(seasons, options, detail = false) {
  let n = 0, model = 0, base = 0, over = 0, overBase = 0
  const bins = Array.from({ length: 10 }, () => ({ n: 0, p: 0, hit: 0 }))
  for (const league of Object.values(history)) {
    for (const season of seasons) {
      const all = Object.entries(league).flatMap(([s, rows]) => (Number(s) <= season ? rows.map(([date, home, away, h, a]) => ({ date, home, away, ft: [h, a], s: Number(s) })) : []))
      const target = all.filter((m) => m.s === season)
      const past = all.filter((m) => m.s < season)
      const established = new Set(past.filter((m) => m.s === season - 1).flatMap((m) => [m.home, m.away]))
      const mean = (f) => past.filter(f).length / past.length
      const rate = [mean((m) => m.ft[0] > m.ft[1]), mean((m) => m.ft[0] === m.ft[1]), mean((m) => m.ft[0] < m.ft[1])]
      const overRate = mean((m) => m.ft[0] + m.ft[1] > 2.5)
      const cache = new Map()
      for (const m of target) {
        // Ratings refresh weekly, as results arrive in rounds.
        const week = new Date(Math.floor(Date.parse(m.date) / 6048e5) * 6048e5).toISOString().slice(0, 10)
        if (!cache.has(week)) cache.set(week, rateTeams(all, week, options, established))
        const r = cache.get(week)
        const fresh = (t) => r.teams.get(t) ?? (established.has(t) ? { attack: 1, defence: 1 } : options.newcomer)
        const [h, a] = [fresh(m.home), fresh(m.away)]
        const grid = scoreGrid(r.goals.home * h.attack * a.defence, r.goals.away * a.attack * h.defence)
        const p = outcomes(grid)
        const i = m.ft[0] > m.ft[1] ? 0 : m.ft[0] === m.ft[1] ? 1 : 2
        const po = probability(grid, (x, y) => x + y > 2.5)
        const isOver = m.ft[0] + m.ft[1] > 2.5
        n++
        model -= Math.log(p[i])
        base -= Math.log(rate[i])
        over -= Math.log(isOver ? po : 1 - po)
        overBase -= Math.log(isOver ? overRate : 1 - overRate)
        if (detail) p.forEach((x, k) => { const b = bins[Math.min(9, Math.floor(x * 10))]; b.n++; b.p += x; b.hit += k === i })
      }
    }
  }
  return { n, model: model / n, base: base / n, over: over / n, overBase: overBase / n, bins }
}

if (process.argv.includes('--tune')) {
  for (const halfLifeDays of [120, 240, 400, 700])
    for (const prior of [6, 12, 20])
      for (const newcomer of [{ attack: 0.85, defence: 1.15 }, { attack: 0.75, defence: 1.25 }]) {
        const r = evaluate([2023, 2024], { halfLifeDays, prior, newcomer })
        console.log(halfLifeDays, prior, newcomer.attack, r.model.toFixed(4), r.over.toFixed(4))
      }
} else {
  const r = evaluate([2025], RATING_OPTIONS, true)
  console.log(`${r.n} matches in 2025-26, never used for tuning`)
  console.log(`1X2 log loss       model ${r.model.toFixed(4)}   league averages ${r.base.toFixed(4)}`)
  console.log(`Over 2.5 log loss  model ${r.over.toFixed(4)}   league averages ${r.overBase.toFixed(4)}`)
  console.log('Predicted   Happened   Outcomes')
  for (const b of r.bins) if (b.n) console.log(`${(100 * b.p / b.n).toFixed(1).padStart(8)}%  ${(100 * b.hit / b.n).toFixed(1).padStart(7)}%  ${String(b.n).padStart(8)}`)
}
