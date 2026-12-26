// Rebuilds src/lib/data/public/history.json from openfootball/football.json (public domain).
// Run: node scripts/build-history.mjs
import { writeFile } from 'node:fs/promises'
import { clubName, isKnownClub } from '../src/lib/data/public/clubs.ts'

const LEAGUES = { epl: 'en', laliga: 'es', seriea: 'it', bundesliga: 'de', ligue1: 'fr', ligaportugal: 'pt' }
const SEASONS = [2022, 2023, 2024, 2025]
const out = {}
for (const [league, code] of Object.entries(LEAGUES)) {
  out[league] = {}
  for (const season of SEASONS) {
    const url = `https://raw.githubusercontent.com/openfootball/football.json/master/${season}-${String(season + 1).slice(2)}/${code}.1.json`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${res.status} ${url}`)
    const { matches } = await res.json()
    out[league][season] = matches.flatMap((m) => {
      for (const t of [m.team1, m.team2]) if (!isKnownClub(league, t)) throw new Error(`Unknown club ${league}: ${t}`)
      return m.score?.ft ? [[m.date, clubName(league, m.team1), clubName(league, m.team2), ...m.score.ft, ...(m.score.ht ?? [])]] : []
    })
  }
}
await writeFile(new URL('../src/lib/data/public/history.json', import.meta.url), JSON.stringify(out))
