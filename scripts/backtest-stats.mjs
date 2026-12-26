// Walk-forward test of corners, shots, cards and fouls. Every match is forecast only from matches played before it.
// Run: node scripts/backtest-stats.mjs <folder of football-data.co.uk files named 2526-E0.csv, 2627-E0.csv, ...> [--tune]
import { readFile, readdir } from 'node:fs/promises'
import { STATS, STAT_PRIOR, forecastStat } from '../src/lib/data/public/team-stats.ts'
import { countGrid, probability } from '../src/lib/model/distributions.ts'

const dir = process.argv[2]
const LINES = { corners: [8.5, 9.5, 10.5], shots: [22.5, 24.5, 26.5], shotsOnTarget: [7.5, 8.5, 9.5], cards: [2.5, 3.5, 4.5, 5.5], fouls: [19.5, 21.5, 23.5] }
const COLUMNS = { corners: ['HC', 'AC'], shots: ['HS', 'AS'], shotsOnTarget: ['HST', 'AST'], fouls: ['HF', 'AF'] }

const leagues = {}
for (const file of (await readdir(dir)).filter((f) => /^\d{4}-\w+\.csv$/.test(f)).sort()) {
  const [head, ...lines] = (await readFile(`${dir}/${file}`, 'utf8')).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean)
  const names = head.split(',')
  for (const line of lines) {
    const r = Object.fromEntries(line.split(',').map((v, i) => [names[i], v]))
    if (!r.FTHG) continue
    const [d, m, y] = r.Date.split('/')
    const pair = ([h, a]) => (r[h] && r[a] ? [Number(r[h]), Number(r[a])] : undefined)
    const cards = r.HY && r.AY ? [Number(r.HY) + 2 * Number(r.HR), Number(r.AY) + 2 * Number(r.AR)] : undefined
    const stats = { ...Object.fromEntries(Object.entries(COLUMNS).map(([k, c]) => [k, pair(c)])), cards }
    ;(leagues[file.slice(5)] ??= []).push({ season: file.slice(0, 4), date: `${y.length === 2 ? `20${y}` : y}-${m}-${d}`, home: r.HomeTeam, away: r.AwayTeam, stats })
  }
}

function test(key, season, prior) {
  let n = 0, model = 0, base = 0
  const likely = { n: 0, p: 0, hit: 0 }
  for (const rows of Object.values(leagues)) {
    rows.sort((a, b) => a.date.localeCompare(b.date))
    rows.forEach((m) => {
      if (m.season !== season || !m.stats[key]) return
      const f = forecastStat(rows.filter((r) => r.date < m.date), key, m.home, m.away, prior)
      if (!f) return
      const [grid, usual] = [countGrid(f.home, f.away, f.spread), countGrid(f.average.home, f.average.away, f.spread)]
      const actual = m.stats[key]
      const side = Math.round((f.home + f.away) / 2) - 0.5
      const events = [...LINES[key].map((l) => (h, a) => h + a > l), (h) => h > side, (_, a) => a > side, (h, a) => h > a]
      for (const e of events) {
        const [p, q, y] = [probability(grid, e), probability(usual, e), e(...actual)]
        n++
        model -= Math.log(y ? p : 1 - p)
        base -= Math.log(y ? q : 1 - q)
        const sure = Math.max(p, 1 - p)
        if (sure >= 0.6) { likely.n++; likely.p += sure; likely.hit += (p > 0.5) === y }
      }
    })
  }
  return `${key} prior ${prior}: log loss ${(model / n).toFixed(4)} vs ${(base / n).toFixed(4)} for league averages; rated 60%+: predicted ${(100 * likely.p / likely.n).toFixed(1)}%, happened ${(100 * likely.hit / likely.n).toFixed(1)}% of ${likely.n}`
}

// Offsides, saves and red cards were tested the same way on the open-matchday results of 2026-27, which this script does not read.
for (const key of STATS.filter((k) => LINES[k]))
  if (process.argv.includes('--tune')) for (const prior of [4, 8, 16, 30]) console.log(test(key, '2526', prior))
  else console.log(test(key, '2627', STAT_PRIOR[key]))
