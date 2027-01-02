/**
 * Reads a full list of SportyBet's bets on tennis matches (a JSON file the user sent) and writes what the app needs from it to data/tennis/sportybet.json.
 * Run with `npm run sportybet-tennis -- <file> [more files]`. It needs no network. Keep the file itself, and any price in it, out of the repository.
 */
import { readFileSync } from 'node:fs'
import { devigPower } from '../src/lib/quant/odds'
import { lands, play } from '../src/lib/sports/markets'
import { readJson, writeJson } from '../src/lib/sports/store'
import type { ListedMatch, TennisListed } from '../src/lib/sports/tennis/listed'
import { gapFor } from '../src/lib/sports/tennis/model'

interface Quote { selection: string; odds: number; available: boolean }
interface Listed { league: string; odds_last_changed_utc: string; matches: { match: string; home: string; away: string; kickoff_utc: string; markets: { market: string; specifier: string | null; selections: Quote[] }[] }[] }

const FILE = 'sportybet.json'
const lists = process.argv.slice(2).map((file) => JSON.parse(readFileSync(file, 'utf8')) as Listed)
const shaped = (m: Listed['matches'][number]) => m.home.includes(', ') && m.away.includes(', ') && m.markets.some((k) => k.market === '1st set - winner')
if (!lists.length || lists.some((l) => !l.matches.some(shaped))) throw new Error('Give one or more files with singles matches.')
const forward = (name: string) => name.split(', ').reverse().join(' ')

/** The serve strength with which a match of this kind goes over its lines as often as the prices say. More games are held, more games are played. */
function holdFrom(win: number, lines: readonly (readonly [line: number, over: number])[], bestOf: 3 | 5): number {
  const wanted = lines.reduce((a, [, p]) => a + p, 0) / lines.length
  let [lo, hi] = [0.5, 0.95]
  for (let i = 0; i < 9; i++) {
    const base = (lo + hi) / 2
    const games = play({ sport: 'tennis', base, gap: gapFor(win, base, bestOf), bestOf }, 6000)
    const got = lines.reduce((a, [line]) => a + games.filter((o) => lands(`games:o${line}`, o)).length / games.length, 0) / lines.length
    if (got < wanted) lo = base; else hi = base
  }
  return Math.round(((lo + hi) / 2) * 1000) / 1000
}

function read(m: Listed['matches'][number]): ListedMatch | null {
  if (!shaped(m)) { console.warn('Left out', m.match); return null }
  const bets = new Set<string>()
  const totals: [number, number][] = []
  let win: number | null = null
  let bestOf: 3 | 5 = 3
  for (const { market, specifier, selections } of m.markets) {
    if (/bestof:5/.test(specifier ?? '')) bestOf = 5
    const open = selections.filter((s) => s.available)
    const line = Number(/(?:total|hcp)=(-?[\d.]+)/.exec(specifier ?? '')?.[1])
    const half = Math.abs(line % 1) === 0.5
    const winner = (id: string) => { for (const s of open) bets.add(`${id}:${s.selection === 'Home' ? 0 : 1}`) }
    const over = (id: string) => { if (half) for (const s of open) bets.add(`${id}${s.selection.startsWith('Over') ? 'o' : 'u'}${line}`) }
    const spread = (id: string) => { if (half) for (const s of open) bets.add(s.selection.startsWith('Home') ? `${id}:0:${line}` : `${id}:1:${-line}`) }

    if (market === 'Winner') {
      winner('win')
      if (open.length === 2) win = Math.round(devigPower([open[0]!.odds, open[1]!.odds]).p[open[0]!.selection === 'Home' ? 0 : 1]! * 1000) / 1000
    } else if (market === '1st set - winner') winner('set:1')
    else if (market === '2nd set - winner') winner('set:2')
    else if (market.startsWith('Set handicap')) spread('sethcp')
    else if (market.startsWith('Game handicap')) spread('gamehcp')
    else if (market.startsWith('1st set - game handicap')) spread('set1hcp')
    else if (market === 'Any set to nil') for (const s of open) bets.add(`nil:${s.selection.toLowerCase()}`)
    else if (market === 'Double result (1st set/match)') {
      if (open.some((s) => s.selection === 'Home/Home')) bets.add('set:1:0&win:0')
      if (open.some((s) => s.selection === 'Away/Away')) bets.add('set:1:1&win:1')
    }
    else if (/^Total games/.test(market)) {
      over('games:')
      if (half && open.length === 2) totals.push([line, devigPower([open[0]!.odds, open[1]!.odds]).p[open[0]!.selection.startsWith('Over') ? 0 : 1]!])
    } else if (market === `${m.home} total games`) over('own:0:')
    else if (market === `${m.away} total games`) over('own:1:')
    else if (market === 'Total sets') over('sets:')
    else if (market === '1st set - total games') over('setgames:')
    else if (market === 'Winner & total' && half) for (const s of open) bets.add(`win:${s.selection.startsWith('Home') ? 0 : 1}&games:${s.selection.includes('over') ? 'o' : 'u'}${line}`)
  }
  const hold = win !== null && totals.length ? holdFrom(win, totals, bestOf) : null
  console.log(`${m.match}: first wins ${win}, serve ${hold}, ${bets.size} bets`)
  return { start: m.kickoff_utc, players: [forward(m.home), forward(m.away)], win, hold, bets: [...bets].sort() }
}

const fresh = lists.flatMap((l) => l.matches.flatMap((m) => read(m) ?? []))
const same = (a: ListedMatch, b: ListedMatch) => a.players.join() === b.players.join() && Math.abs(Date.parse(a.start) - Date.parse(b.start)) < 18 * 3_600_000
// Matches already read stay in until they are two days old.
const kept = (readJson<TennisListed>('tennis', FILE)?.games ?? []).filter((g) => Date.now() - Date.parse(g.start) < 48 * 3_600_000 && !fresh.some((x) => same(x, g)))
const games = [...kept, ...fresh].sort((a, b) => a.start.localeCompare(b.start))
writeJson('tennis', FILE, `{ "checkedAt": "${lists.map((l) => l.odds_last_changed_utc).sort().at(-1)}", "games": [\n${games.map((g) => JSON.stringify(g)).join(',\n')}\n] }\n`)
