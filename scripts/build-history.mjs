// Rebuilds src/lib/data/public/history.json from openfootball/football.json (public domain).
// Run: node scripts/build-history.mjs
import { writeFile } from 'node:fs/promises'
import { clubName, isKnownClub } from '../src/lib/data/public/clubs.ts'

const LEAGUES = { epl: 'en.1', championship: 'en.2', laliga: 'es.1', seriea: 'it.1', bundesliga: 'de.1', ligue1: 'fr.1', ligaportugal: 'pt.1', eredivisie: 'nl.1', superlig: 'tr.1', scotland: 'sco.1' }
const SEASONS = [2022, 2023, 2024, 2025]
/** The source has only one complete Scottish and one nearly complete Turkish season. */
const ONLY = { superlig: [2024], scotland: [2024] }
const out = {}
for (const [league, code] of Object.entries(LEAGUES)) {
  out[league] = {}
  for (const season of ONLY[league] ?? SEASONS) {
    const url = `https://raw.githubusercontent.com/openfootball/football.json/master/${season}-${String(season + 1).slice(2)}/${code}.json`
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${res.status} ${url}`)
    const { matches } = await res.json()
    out[league][season] = matches.flatMap((m) => {
      for (const t of [m.team1, m.team2]) if (!isKnownClub(league, t)) throw new Error(`Unknown club ${league}: ${t}`)
      // Playoffs are left out: they are not part of the league season.
      return m.score?.ft && !/play|semi|final/i.test(m.stage ?? m.round) ? [[m.date, clubName(league, m.team1), clubName(league, m.team2), ...m.score.ft, ...(m.score.ht ?? [])]] : []
    })
  }
}
await writeFile(new URL('../src/lib/data/public/history.json', import.meta.url), JSON.stringify(out))
