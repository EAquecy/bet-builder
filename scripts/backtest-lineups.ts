// Tests whether the announced eleven says anything the odds of the days before do not: do sides missing regular starters score less and concede more than expected?
// Run: npx tsx --conditions=react-server scripts/backtest-lineups.ts <folder>
// The folder holds football-data.co.uk files named 2627-<division>.csv and open-matchday files named players_2627_<folder>.csv.
import { readFileSync } from 'node:fs'
import type { LeagueId } from '../src/lib/data/types'
import { FOLDERS } from '../src/lib/data/public/client'
import type { PlayerRow } from '../src/lib/data/public/players'
import { DIVISION_CODES, fromCsv, matchdayPlayers } from '../src/lib/data/public/records'
import { impliedGoalMeans } from '../src/lib/model/distributions'
import { devigPower } from '../src/lib/quant/odds'

const folder = process.argv[2]!
interface Side { league: string; date: string; expected: number; goals: number; own: number; other: number }
const out: Side[] = []

/** Regulars, who started three of the side's last five, left out of this eleven. Null when there is too little to go on. */
function missing(rows: Map<string, PlayerRow[]>, date: string): number | null {
  const days = [...rows.keys()].sort()
  const at = days.indexOf(date)
  if (at < 5) return null
  const started = (d: string) => rows.get(d)!.filter((r) => r.starter).map((r) => r.name)
  const today = started(date)
  if (today.length !== 11) return null
  const count = new Map<string, number>()
  for (const d of days.slice(at - 5, at)) for (const n of started(d)) count.set(n, (count.get(n) ?? 0) + 1)
  return [...count].filter(([n, c]) => c >= 3 && !today.includes(n)).length
}

for (const [league, division] of Object.entries(DIVISION_CODES) as [LeagueId, string][]) {
  const players = matchdayPlayers(league, readFileSync(`${folder}/players_2627_${FOLDERS[league]}.csv`, 'utf8'))
  const teams = new Map([...Map.groupBy(players, (r) => r.team)].map(([t, rows]) => [t, Map.groupBy(rows, (r) => r.date)]))
  for (const m of fromCsv(readFileSync(`${folder}/2627-${division}.csv`, 'latin1').replace(/^\u00ef\u00bb\u00bf/, ''))) {
    const quote = m.odds?.sharp
    const total = quote?.totals.find((t) => t.line === 2.5)
    if (!m.ft || !quote || !total) continue
    const [home, away] = [m.home, m.away].map((t) => { const rows = teams.get(t); return rows ? missing(rows, m.date) : null })
    if (home == null || away == null) continue
    const goals = impliedGoalMeans(devigPower(quote.h2h).p as [number, number, number], { line: 2.5, over: devigPower([total.over, total.under]).p[0]! })
    out.push({ league, date: m.date, expected: goals.home, goals: m.ft[0], own: home, other: away }, { league, date: m.date, expected: goals.away, goals: m.ft[1], own: away, other: home })
  }
}
const mean = (rows: Side[], f: (r: Side) => number) => rows.reduce((a, r) => a + f(r), 0) / rows.length
console.log(`${out.length / 2} matches\nRegulars out   sides  expected goals  scored`)
for (const [name, test] of [['0', (n: number) => n === 0], ['1', (n: number) => n === 1], ['2', (n: number) => n === 2], ['3', (n: number) => n === 3], ['4 or more', (n: number) => n >= 4]] as const) {
  const [own, other] = [out.filter((r) => test(r.own)), out.filter((r) => test(r.other))]
  console.log(name.padEnd(12), String(own.length).padStart(6), mean(own, (r) => r.expected).toFixed(3).padStart(12), mean(own, (r) => r.goals).toFixed(3).padStart(10), '  conceded', mean(other, (r) => r.expected).toFixed(3), mean(other, (r) => r.goals).toFixed(3))
}
/** Poisson log loss when each missing regular takes `k` off a side's goals and adds `0.6k` to its opponent's. */
const loss = (rows: Side[], k: number) => mean(rows, (r) => { const g = r.expected * (1 - Math.min(0.2, k * r.own)) * (1 + 0.6 * Math.min(0.2, k * r.other)); return g - r.goals * Math.log(g) })
const cut = [...out].sort((a, b) => a.date.localeCompare(b.date))[Math.floor(out.length / 2)]!.date
console.log(`\nShare per regular   log loss, all   before ${cut}   from then`)
for (const k of [0, 0.0045, 0.01, 0.015, 0.02, 0.03, 0.045]) console.log(String(k).padEnd(18), ...[out, out.filter((r) => r.date < cut), out.filter((r) => r.date >= cut)].map((x) => loss(x, k).toFixed(5).padStart(12)))
const diffs = [...Map.groupBy(out, (r) => r.league + r.date)].map(([, rows]) => rows.reduce((a, r) => a + loss([r], 0) - loss([r], 0.015), 0))
console.log('gain of 0.015 over 0, in standard errors:', (diffs.reduce((a, x) => a + x, 0) / Math.sqrt(diffs.reduce((a, x) => a + x * x, 0))).toFixed(2))
