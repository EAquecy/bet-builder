// Walk-forward test of the ratings: every match is predicted only from matches played before it.
// Run: node scripts/backtest.mjs [--tune | --tune-championship]
import { readFile } from 'node:fs/promises'
import { RATING_OPTIONS, SECOND_TIER_OPTIONS, rateTeams, startingRatings } from '../src/lib/data/public/ratings.ts'
import { outcomes, probability, scoreGrid } from '../src/lib/model/distributions.ts'

const history = JSON.parse(await readFile(new URL('../src/lib/data/public/history.json', import.meta.url)))

export function evaluate(seasons, chosen, detail = false, only = null, onMatch = null) {
  let n = 0, model = 0, base = 0, over = 0, overBase = 0
  const likely = { n: 0, p: 0, hit: 0 }
  const bins = Array.from({ length: 10 }, () => ({ n: 0, p: 0, hit: 0 }))
  for (const [id, league] of Object.entries(history)) {
    if (only && id !== only) continue
    const options = chosen ?? (id === 'championship' ? SECOND_TIER_OPTIONS : RATING_OPTIONS)
    for (const season of seasons) {
      if (!league[season] || !league[season - 1]) continue
      const all = Object.entries(league).flatMap(([s, rows]) => (Number(s) <= season ? rows.map(([date, home, away, h, a, hh, ha]) => ({ date, home, away, ft: [h, a], ht: ha === undefined ? null : [hh, ha], s: Number(s) })) : []))
      const target = all.filter((m) => m.s === season)
      const past = all.filter((m) => m.s < season)
      const established = new Set(past.filter((m) => m.s === season - 1).flatMap((m) => [m.home, m.away]))
      const above = new Set(id === 'championship' ? history.epl[season - 1].flatMap((m) => [m[1], m[2]]) : [])
      const starts = startingRatings(new Set(target.flatMap((m) => [m.home, m.away])), established, above, options)
      const mean = (f) => past.filter(f).length / past.length
      const rate = [mean((m) => m.ft[0] > m.ft[1]), mean((m) => m.ft[0] === m.ft[1]), mean((m) => m.ft[0] < m.ft[1])]
      const overRate = mean((m) => m.ft[0] + m.ft[1] > 2.5)
      const cache = new Map()
      for (const m of target) {
        // Ratings refresh weekly, as results arrive in rounds.
        const week = new Date(Math.floor(Date.parse(m.date) / 6048e5) * 6048e5).toISOString().slice(0, 10)
        if (!cache.has(week)) cache.set(week, rateTeams(all, week, options, starts))
        const r = cache.get(week)
        const fresh = (t) => r.teams.get(t) ?? starts.get(t) ?? { attack: 1, defence: 1 }
        const [h, a] = [fresh(m.home), fresh(m.away)]
        const grid = scoreGrid(r.goals.home * h.attack * a.defence, r.goals.away * a.attack * h.defence)
        onMatch?.(grid, m)
        const p = outcomes(grid)
        const i = m.ft[0] > m.ft[1] ? 0 : m.ft[0] === m.ft[1] ? 1 : 2
        const po = probability(grid, (x, y) => x + y > 2.5)
        const isOver = m.ft[0] + m.ft[1] > 2.5
        n++
        model -= Math.log(p[i])
        base -= Math.log(rate[i])
        over -= Math.log(isOver ? po : 1 - po)
        overBase -= Math.log(isOver ? overRate : 1 - overRate)
        // The kinds of line the match card can highlight, scored when the ratings give them 75% or more.
        const events = [(x, y) => x + y > 1.5, (x, y) => x + y > 2.5, (x) => x > 0.5, (_, y) => y > 0.5, (x) => x > 1.5, (_, y) => y > 1.5, (x, y) => x >= y, (x, y) => x <= y]
        for (const e of events) { const q = probability(grid, e); if (q >= 0.75) { likely.n++; likely.p += q; likely.hit += e(...m.ft) } }
        if (detail) p.forEach((x, k) => { const b = bins[Math.min(9, Math.floor(x * 10))]; b.n++; b.p += x; b.hit += k === i })
      }
    }
  }
  return { n, model: model / n, base: base / n, over: over / n, overBase: overBase / n, bins, likely }
}

if (!process.argv[1]?.endsWith('backtest.mjs')) {
  // Imported by the bet builder backtest, which only needs evaluate().
} else if (process.argv.includes('--tune-championship')) {
  for (const newcomer of [{ attack: 0.75, defence: 1.25 }, { attack: 0.85, defence: 1.15 }, { attack: 0.95, defence: 1.05 }])
    for (const relegated of [{ attack: 1, defence: 1 }, { attack: 1.1, defence: 0.9 }, { attack: 1.2, defence: 0.85 }, { attack: 1.35, defence: 0.75 }]) {
      const r = evaluate([2023, 2024], { ...RATING_OPTIONS, newcomer, relegated }, false, 'championship')
      console.log(newcomer.attack, relegated.attack, r.model.toFixed(4), r.base.toFixed(4), r.over.toFixed(4))
    }
} else if (process.argv.includes('--tune')) {
  for (const halfLifeDays of [120, 240, 400, 700])
    for (const prior of [6, 12, 20])
      for (const newcomer of [{ attack: 0.85, defence: 1.15 }, { attack: 0.75, defence: 1.25 }]) {
        const r = evaluate([2023, 2024], { ...RATING_OPTIONS, halfLifeDays, prior, newcomer })
        console.log(halfLifeDays, prior, newcomer.attack, r.model.toFixed(4), r.over.toFixed(4))
      }
} else {
  for (const [title, only] of [['All leagues with history', null], ['Championship only', 'championship']]) {
    const r = evaluate([2025], null, true, only)
    console.log(`\n${title}: ${r.n} matches in 2025-26, never used for tuning`)
    console.log(`1X2 log loss       model ${r.model.toFixed(4)}   league averages ${r.base.toFixed(4)}`)
    console.log(`Over 2.5 log loss  model ${r.over.toFixed(4)}   league averages ${r.overBase.toFixed(4)}`)
    console.log(`Lines rated 75% or more: predicted ${(100 * r.likely.p / r.likely.n).toFixed(1)}%, happened ${(100 * r.likely.hit / r.likely.n).toFixed(1)}% of ${r.likely.n}`)
    console.log('Predicted   Happened   Outcomes')
    for (const b of r.bins) if (b.n) console.log(`${(100 * b.p / b.n).toFixed(1).padStart(8)}%  ${(100 * b.hit / b.n).toFixed(1).padStart(7)}%  ${String(b.n).padStart(8)}`)
  }
}
