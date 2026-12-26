// Compares blends of the ratings and the bookmakers' average odds on past matches.
// Run: npx tsx scripts/backtest-odds.mjs <folder>
// The folder holds files from football-data.co.uk/mmz4281/<season>/<division>.csv saved as <season>-<division>.csv, from 2122 to 2627.
import { readFileSync } from 'node:fs'
import { RATING_OPTIONS, SECOND_TIER_OPTIONS, rateTeams, startingRatings } from '../src/lib/data/public/ratings.ts'
import { impliedGoalMeans, outcomes, probability, scoreGrid } from '../src/lib/model/distributions.ts'
import { devigPower } from '../src/lib/quant/odds.ts'

const SEASONS = ['2122', '2223', '2324', '2425', '2526', '2627']
const DIVISIONS = ['E0', 'E1', 'SP1', 'P1', 'D1', 'I1', 'F1', 'SC0']

function load(season, division) {
  const [head, ...rows] = readFileSync(`${process.argv[2]}/${season}-${division}.csv`, 'latin1').replace(/^\W+/, '').split(/\r?\n/).map((r) => r.split(','))
  return rows.flatMap((row) => {
    const get = (k) => row[head.indexOf(k)]
    if (!get('HomeTeam') || !get('FTHG')) return []
    const [d, m, y] = get('Date').split('/')
    const numbers = (...keys) => keys.map((k) => Number(get(k) || NaN))
    return [{ season, date: `${y.length === 2 ? `20${y}` : y}-${m}-${d}`, home: get('HomeTeam'), away: get('AwayTeam'), ft: numbers('FTHG', 'FTAG'), h2h: numbers('AvgH', 'AvgD', 'AvgA'), total: numbers('Avg>2.5', 'Avg<2.5') }]
  })
}

const teams = (rows) => new Set(rows.flatMap((m) => [m.home, m.away]))
const matches = []
for (const division of DIVISIONS) {
  const all = SEASONS.flatMap((s) => load(s, division))
  const options = division === 'E1' ? SECOND_TIER_OPTIONS : RATING_OPTIONS
  SEASONS.slice(1).forEach((season, i) => {
    const last = SEASONS[i]
    const target = all.filter((m) => m.season === season)
    const starts = startingRatings(teams(target), teams(all.filter((m) => m.season === last)), division === 'E1' ? teams(load(last, 'E0')) : new Set(), options)
    const cache = new Map()
    for (const m of target) {
      if (![...m.h2h, ...m.total].every((x) => x > 1)) continue
      const week = new Date(Math.floor(Date.parse(m.date) / 6048e5) * 6048e5).toISOString().slice(0, 10)
      if (!cache.has(week)) cache.set(week, rateTeams(all, week, options, starts))
      const r = cache.get(week)
      const [h, a] = [m.home, m.away].map((t) => r.teams.get(t) ?? starts.get(t) ?? { attack: 1, defence: 1 })
      const odds = impliedGoalMeans(devigPower(m.h2h).p, { line: 2.5, over: devigPower(m.total).p[0] })
      matches.push({ season, ft: m.ft, ratings: [r.goals.home * h.attack * a.defence, r.goals.away * a.attack * h.defence], odds: [odds.home, odds.away] })
    }
  })
}

for (const [title, seasons] of [['Used to choose the weight', SEASONS.slice(1, 4)], ['Kept back for the check', SEASONS.slice(4)]]) {
  const set = matches.filter((m) => seasons.includes(m.season))
  console.log(`\n${title}: ${set.length} matches\nWeight on odds   exact score   win/draw/loss   over 2.5   (log loss)`)
  for (const w of [0, 0.25, 0.5, 0.75, 0.85, 1]) {
    const sum = [0, 0, 0]
    for (const { ft: [h, a], ratings, odds } of set) {
      const grid = scoreGrid(...ratings.map((r, i) => r ** (1 - w) * odds[i] ** w))
      const over = probability(grid, (x, y) => x + y > 2.5)
      ;[grid[h][a], outcomes(grid)[h > a ? 0 : h === a ? 1 : 2], h + a > 2.5 ? over : 1 - over].forEach((p, i) => { sum[i] -= Math.log(p) })
    }
    console.log(String(w).padEnd(16), ...sum.map((x) => (x / set.length).toFixed(4).padEnd(14)))
  }
}
