/**
 * Reads a full list of SportyBet's bets on NBA games (a JSON file the user sent) and writes what the app needs from it to data/nba/sportybet.json.
 * Run with `npm run sportybet-nba -- <file> [more files]`. It needs no network. Keep the file itself, and any price in it, out of the repository.
 */
import { readFileSync } from 'node:fs'
import { devigPower } from '../src/lib/quant/odds'
import { findPlayer } from '../src/lib/data/names'
import { MARGIN_SD, meanFor, probit, TOTAL_SD } from '../src/lib/sports/nba/model'
import type { ListedGame, NbaListed } from '../src/lib/sports/nba/listed'
import type { NbaState } from '../src/lib/sports/state'
import { readJson, writeJson } from '../src/lib/sports/store'
import type { PlayerStat } from '../src/lib/sports/types'

interface Quote { selection: string; odds: number; available: boolean }
interface Listed { league: string; odds_last_changed_utc: string; matches: { match: string; home: string; away: string; kickoff_utc: string; markets: { market: string; specifier: string | null; selections: Quote[] }[] }[] }

const FILE = 'sportybet.json'
const lists = process.argv.slice(2).map((file) => JSON.parse(readFileSync(file, 'utf8')) as Listed)
if (!lists.length || lists.some((l) => l.league !== 'NBA')) throw new Error('Give one or more NBA files.')
const state = readJson<NbaState>('nba', 'state.json')!
const teams = Object.entries(state.teams).map(([id, t]) => ({ id: Number(id), ...t }))
const teamOf = (name: string) => teams.find((t) => name === t.name || name.endsWith(` ${t.short}`))

const middle = (xs: number[]) => { const s = xs.toSorted((a, b) => a - b); return s.length ? Math.round(((s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2) * 100) / 100 : null }
/** The ladder of each figure, such as "Wembanyama, Victor 27+", and the end of the names of its over and under markets. */
const LADDERS: Record<string, PlayerStat> = { 'Player points (incl. overtime)': 'pts', 'Player rebounds (incl. overtime)': 'reb', 'Player assists (incl. Overtime)': 'ast', 'Player 3-point field goals (incl. overtime)': 'th' }
const LINES: Record<string, PlayerStat> = { points: 'pts', rebounds: 'reb', assists: 'ast', '3-point field goals': 'th' }
const forward = (name: string) => name.split(', ').reverse().join(' ')

function read(m: Listed['matches'][number]): ListedGame | null {
  const [home, away] = [teamOf(m.home), teamOf(m.away)]
  if (!home || !away) { console.warn('Unknown team in', m.match); return null }
  const roster = Object.values(state.players).filter((p) => p.team === home.id || p.team === away.id)
  const bets = new Set<string>()
  const [margins, totals]: [number[], number[]] = [[], []]
  const players: ListedGame['players'] = {}
  const missing = new Set<string>()
  const who = (name: string) => { const p = findPlayer(forward(name), roster, (x) => [x.name]); if (!p) missing.add(forward(name)); return p }

  for (const { market, specifier, selections } of m.markets) {
    const open = selections.filter((s) => s.available)
    /** The two sides of a line at a half point, both open. */
    const pair = open.length === 2 ? devigPower([open[0]!.odds, open[1]!.odds]).p[0]! : null
    const line = Number(/(?:total|hcp)=(-?[\d.]+)/.exec(specifier ?? '')?.[1])
    const half = Math.abs(line % 1) === 0.5
    const over = (id: string) => { if (half) for (const s of open) bets.add(`${id}${s.selection.startsWith('Over') ? 'o' : 'u'}${line}`) }
    const spread = (id: string) => { if (half) for (const s of open) bets.add(s.selection.startsWith('Home') ? `${id}:0:${line}` : `${id}:1:${-line}`) }
    const even = half && pair !== null && pair >= 0.35 && pair <= 0.65

    if (market === 'Winner (incl. overtime)') {
      for (const s of open) bets.add(s.selection === 'Home' ? 'win:0' : 'win:1')
    } else if (market.startsWith('Handicap (incl. overtime)')) {
      spread('hcp')
      if (even) margins.push(-line + MARGIN_SD * probit(pair!))
    } else if (market.startsWith('Over/Under (incl. overtime)')) {
      over('total:')
      if (even) totals.push(line + TOTAL_SD * probit(pair!))
    } else if (market.startsWith(`${m.home} Over/Under (incl. overtime)`)) over('team:0:')
    else if (market.startsWith(`${m.away} Over/Under (incl. overtime)`)) over('team:1:')
    else if (market === '1st Half - Over/Under') over('half:')
    else if (market === '1st Half - Asian Handicap') spread('halfhcp')
    else if (market === '1st quarter - Over/Under') over('quarter:')
    else if (market === '1st quarter - handicap') spread('quarterhcp')
    else if (LADDERS[market]) {
      for (const s of open) {
        const [, name, from] = /^(.*) (\d+)\+$/.exec(s.selection) ?? []
        const p = name && who(name)
        if (p) bets.add(`player:${p.id}:${LADDERS[market]}:o${Number(from) - 0.5}`)
      }
    } else {
      const [, name, what] = /^(.*) total (points|rebounds|assists|3-point field goals) \(incl\. overtime\)$/.exec(market) ?? []
      const p = name && half && pair !== null && who(name)
      if (p) (players[p.id] ??= {})[LINES[what!]!] = meanFor(LINES[what!]!, line, open[0]!.selection.startsWith('Over') ? pair! : 1 - pair!)
    }
  }
  console.log(`${m.match}: margin ${middle(margins)}, total ${middle(totals)}, ${bets.size} bets, ${Object.keys(players).length} players${missing.size ? `. Not known to us: ${[...missing].join(', ')}` : ''}`)
  return { start: m.kickoff_utc, teams: [home.id, away.id], margin: middle(margins), total: middle(totals), bets: [...bets].sort(), players }
}

const fresh = lists.flatMap((l) => l.matches.flatMap((m) => read(m) ?? []))
const same = (a: ListedGame, b: ListedGame) => a.teams.join() === b.teams.join() && a.start.slice(0, 10) === b.start.slice(0, 10)
// Games already read stay in until they are two days old.
const kept = (readJson<NbaListed>('nba', FILE)?.games ?? []).filter((g) => Date.now() - Date.parse(g.start) < 48 * 3_600_000 && !fresh.some((x) => same(x, g)))
const games = [...kept, ...fresh].sort((a, b) => a.start.localeCompare(b.start))
writeJson('nba', FILE, `{ "checkedAt": "${lists.map((l) => l.odds_last_changed_utc).sort().at(-1)}", "games": [\n${games.map((g) => JSON.stringify(g)).join(',\n')}\n] }\n`)
