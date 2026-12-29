/**
 * Plays past match days again with only what was known before each one: rates the teams, builds every card and marks its picks.
 * Writes one line per marked pick, which scripts/backtest-learning.ts uses to test how the app learns.
 * Run: npx tsx --conditions=react-server scripts/replay.ts <folder> <league id> > picks.jsonl
 * The folder holds football-data.co.uk files named <season>-<division>.csv and open-matchday files named <kind>_<season>_<folder>.csv.
 */
import { existsSync, readFileSync } from 'node:fs'
import type { LeagueId } from '../src/lib/data/types'
import { leagueSlate } from '../src/lib/data/public/build'
import { FOLDERS } from '../src/lib/data/public/client'
import { positionRates, regularPlayers } from '../src/lib/data/public/players'
import { DIVISION_CODES, fromCsv, matchdayExtras, matchdayPlayers, mergeRecords } from '../src/lib/data/public/records'
import { setLessons } from '../src/lib/model/learn'
import { finalRows, findFinal, savePrediction, settle } from '../src/lib/history/settle'

// Chances as the model gives them, so that lessons are never drawn from chances already adjusted.
setLessons({})

const [folder, league] = process.argv.slice(2) as [string, LeagueId]
const SEASONS = ['2425', '2526', '2627']
const file = (name: string) => (existsSync(`${folder}/${name}.csv`) ? readFileSync(`${folder}/${name}.csv`, 'latin1').replace(/^\u00ef\u00bb\u00bf/, '') : '')
const utf8 = (name: string) => (existsSync(`${folder}/${name}.csv`) ? readFileSync(`${folder}/${name}.csv`, 'utf8') : '')

const csv = Object.fromEntries(SEASONS.map((s) => [s, file(`${s}-${DIVISION_CODES[league]}`)]))
const records = mergeRecords(...SEASONS.map((s) => fromCsv(csv[s]!)))
const matchday = utf8(`results_2627_${FOLDERS[league]}`)
const extras = matchdayExtras(league, matchday)
const players = matchdayPlayers(league, utf8(`players_2627_${FOLDERS[league]}`))
const finals = [...SEASONS.flatMap((s) => finalRows(league, csv[s]!, 'csv')), ...finalRows(league, matchday, 'matchday', utf8(`goals_2627_${FOLDERS[league]}`))]

for (const date of [...new Set(records.filter((r) => r.ft && r.season >= 2025).map((r) => r.date))].sort()) {
  const now = new Date(`${date}T07:30:00Z`)
  const { matches } = leagueSlate(league, league, records, null, 'UTC', now, undefined, extras)
  const before = players.filter((r) => r.date < date)
  const ordinary = date >= '2026-08' && before.length ? positionRates(before) : null
  for (const match of matches) {
    // In the first weeks there is too little to go on, for the app as well.
    if (!match.stats?.corners) continue
    if (ordinary) for (const team of [match.home, match.away]) { const own = regularPlayers(before, team.name, ordinary); if (own.length) team.players = own }
    const saved = savePrediction(match, now)
    const final = findFinal(saved, finals)
    if (!final) continue
    const { marks } = settle(saved, final, players)
    saved.card.forEach((c, i) => { if (marks[i] === 'right' || marks[i] === 'wrong') console.log(JSON.stringify({ date, league, match: match.id, home: saved.home, away: saved.away, id: c.id, p: c.p, hit: marks[i] === 'right' ? 1 : 0 })) })
  }
}
