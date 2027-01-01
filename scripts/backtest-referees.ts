// Tests whether knowing the referee improves the booking forecasts. Every match is forecast only from matches played before it, in this season and the last.
// Run: PITCHQUANT_SCRIPT=1 NODE_USE_ENV_PROXY=1 npx tsx --conditions=react-server scripts/backtest-referees.ts <folder of football-data.co.uk files named 2425-E0.csv, 2526-E0.csv, ...> [--tune]
// The referees come from Bzzoiro as it runs, because its files must not be stored here.
import { readFileSync } from 'node:fs'
import { refereeLog } from '../src/lib/data/public/client'
import { DIVISION_CODES, fromCsv } from '../src/lib/data/public/records'
import { REFEREE_PRIOR, refereeRecord, withReferees, type RefereedRow } from '../src/lib/data/public/referees'
import { forecastStat } from '../src/lib/data/public/team-stats'
import type { LeagueId } from '../src/lib/data/types'
import { countGrid, probability } from '../src/lib/model/distributions'

const LINES = [2.5, 3.5, 4.5, 5.5]
const ENGLISH = ['epl', 'championship']
type Row = RefereedRow & { season: number }
const leagues = new Map<string, Row[]>()
for (const [league, code] of Object.entries(DIVISION_CODES) as [LeagueId, string][]) {
  const seasons = await Promise.all([2024, 2025, 2026].map(async (season) => {
    const rows = fromCsv(readFileSync(`${process.argv[2]}/${season - 2000}${season - 1999}-${code}.csv`, 'utf8')).filter((m) => m.ft && m.stats?.cards)
    const log = await refereeLog(league, season, true)
    if (!log) throw new Error(`No referees for ${league} ${season}`)
    return withReferees(rows.map((m) => ({ ...m, stats: m.stats ?? null })), log).map((r) => ({ ...r, season }))
  }))
  leagues.set(league, seasons.flat().sort((a, b) => a.date.localeCompare(b.date)))
}

for (const season of [2025, 2026]) {
  const matches = [...leagues].flatMap(([league, rows]) => rows.filter((m) => m.season === season && m.referee).flatMap((m) => {
    const before = (name: string) => leagues.get(name)!.filter((r) => r.date < m.date && r.season >= season - 1)
    const f = forecastStat(before(league), 'cards', m.home, m.away)
    return f ? [{ m, f, past: (ENGLISH.includes(league) ? ENGLISH : [league]).map(before) }] : []
  }))
  for (const prior of process.argv.includes('--tune') && season === 2025 ? [5, 10, 20, 30, 50] : [REFEREE_PRIOR]) {
    const loss = [0, 0]
    const sure = [0, 1].map(() => ({ n: 0, p: 0, hit: 0 }))
    const gains = matches.map(({ m, f, past }) => {
      const k = refereeRecord(past, m.referee!, prior)?.strictness ?? 1
      const total = m.stats!.cards![0] + m.stats!.cards![1]
      const own = [1, k].map((x, i) => {
        const grid = countGrid(f.home * x, f.away * x, f.spread)
        return LINES.reduce((sum, line) => {
          const p = probability(grid, (h, a) => h + a > line)
          const chance = Math.max(p, 1 - p)
          if (chance >= 0.6) { sure[i]!.n++; sure[i]!.p += chance; sure[i]!.hit += Number(p > 0.5 === total > line) }
          return sum - Math.log(total > line ? p : 1 - p)
        }, 0)
      })
      loss[0]! += own[0]!
      loss[1]! += own[1]!
      return own[1]! - own[0]!
    })
    const mean = gains.reduce((a, x) => a + x, 0) / gains.length
    const z = (mean / Math.sqrt(gains.reduce((a, x) => a + (x - mean) ** 2, 0) / gains.length)) * Math.sqrt(gains.length)
    const say = (i: number) => `log loss ${(loss[i]! / gains.length / LINES.length).toFixed(4)}, rated 60%+: ${(100 * sure[i]!.p / sure[i]!.n).toFixed(1)}% expected, ${(100 * sure[i]!.hit / sure[i]!.n).toFixed(1)}% happened of ${sure[i]!.n}`
    console.log(`${season}-${season - 1999}, ${gains.length} matches, prior ${prior}\n  teams only    ${say(0)}\n  with referee  ${say(1)}\n  z ${z.toFixed(1)}`)
  }
}
