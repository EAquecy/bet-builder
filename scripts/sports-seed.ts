/**
 * Builds the starting ratings for the NBA and tennis from a folder of saved feed answers. Used once, on 31 December 2026; the daily run keeps them up to date.
 * `npx tsx --conditions=react-server scripts/sports-seed.ts <folder> [nba|tennis|practice]`. The folder stays out of the repository.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { devigPower } from '../src/lib/quant/odds'
import { drawCard, kindOf, lands } from '../src/lib/sports/markets'
import type { RawBox, RawGame, RawMatch } from '../src/lib/sports/feed'
import { newSeason, seasonOf, trackPlayer } from '../src/lib/sports/nba/model'
import { countGame } from '../src/lib/sports/nba/run'
import type { NbaState, TennisMemory, Tournaments } from '../src/lib/sports/state'
import { writeJson } from '../src/lib/sports/store'
import { gapFor, holdBase, rateTennis } from '../src/lib/sports/tennis/model'
import { bestOf, finalOf } from '../src/lib/sports/tennis/run'
import { writeNba, writeTennis } from '../src/lib/sports/save'
import type { Counted } from '../src/lib/model/learn'

const [folder = '', what = 'nba'] = process.argv.slice(2)
const all = <T>(dir: string, test: RegExp) => readdirSync(join(folder, dir)).filter((f) => test.test(f)).flatMap((f): T[] => (JSON.parse(readFileSync(join(folder, dir, f), 'utf8')) as { results?: T[] }).results ?? [])

if (what === 'nba') {
  const games = [...new Map(all<RawGame>('nba', /^fin\d+\.json$/).map((g) => [g.id, g])).values()].filter((g) => (g.home_score ?? 0) > 60).toSorted((a, b) => a.event_date.localeCompare(b.event_date))
  const state: NbaState = { through: '', ratings: { average: 113.5, teams: {} }, teams: {}, players: {}, rated: [], boxes: [] }
  let season = 0
  for (const g of games) {
    if (season && seasonOf(g.event_date) !== season) { newSeason(state.ratings); for (const t of Object.values(state.teams)) t.form = [] }
    season = seasonOf(g.event_date)
    countGame(state, g)
  }
  const when = new Map(games.map((g) => [g.id, g]))
  const boxes = readdirSync(join(folder, 'nba/box')).map((f) => JSON.parse(readFileSync(join(folder, 'nba/box', f), 'utf8')) as RawBox).filter((b) => when.has(b.event_id)).toSorted((a, b) => when.get(a.event_id)!.event_date.localeCompare(when.get(b.event_id)!.event_date))
  for (const b of boxes) {
    const g = when.get(b.event_id)!
    for (const [rows, team] of [[b.home_box, g.home_team.id], [b.away_box, g.away_team.id]] as const)
      for (const x of rows) if (x.minutes) state.players[x.player_id] = trackPlayer(state.players[x.player_id], { id: x.player_id, name: x.name, team, last: g.event_date, started: x.is_starter, min: x.minutes, pts: x.points, reb: x.rebounds, ast: x.assists, th: x.three_pointers_made })
    state.boxes.push(b.event_id)
  }
  writeNba(state)
  console.log(games.length, 'games,', boxes.length, 'box scores,', Object.keys(state.players).length, 'players')
} else {
  const matches = [...new Map(all<RawMatch>('ten/m', /\.json$/).map((m) => [m.id, m])).values()].filter((m) => !m.is_doubles && m.player1 && m.player2 && m.winner_id).toSorted((a, b) => a.match_date.localeCompare(b.match_date))
  const tournaments: Tournaments = {}
  for (const t of [0, 1, 2, 3, 4].flatMap((i) => all<{ id: number; name: string; category: string; circuit: 'ATP' | 'WTA'; surface: string; winner_points: number }>('ten', new RegExp(`^tour${i}\\.json$`)))) {
    const out = /Boys|Girls|Wheelchair|Doubles|Quad|Juniors|Wildcard/.test(t.name)
    const tour = ['grand_slam', 'masters_1000', 'wta_1000', 'atp_500', 'wta_500', 'atp_250', 'wta_250'].includes(t.category) && t.winner_points >= 250
    if (!out && (tour || ['United Cup', 'ATP Finals', 'WTA Finals'].includes(t.name))) tournaments[t.id] = { name: t.name.replace(/^(WTA|ATP) (?!Finals)(1000 |250 )?/, '').replace(/,.*$/, '').replace(/ (Men )?Singles$| Masters$/, ''), tour: t.circuit, level: t.category, surface: t.surface }
  }
  if (what === 'tennis') {
    const state: TennisMemory = { through: matches.at(-1)!.match_date, players: {}, rated: matches.slice(-300).map((m) => m.id) }
    for (const m of matches) rateTennis(state.players, m.player1!, m.player2!, m.tournament!.surface || 'hard', m.winner_id === m.player1!.id)
    writeTennis(state)
    writeJson('tennis', 'tournaments.json', `{\n${Object.entries(tournaments).map(([id, t]) => `"${id}": ${JSON.stringify(t)}`).join(',\n')}\n}\n`)
    console.log(matches.length, 'matches,', Object.keys(state.players).length, 'players,', Object.keys(tournaments).length, 'tournaments')
  } else {
    // Practice: cards for past matches from the odds of the time, marked with what happened.
    const kinds: Record<string, Counted[]> = {}
    const bins = new Map<string, [number, number, number]>()
    const own = matches.filter((m) => m.odds_player1 && m.odds_player2 && finalOf(m)).filter((_, i) => i % Number(process.argv[4] ?? 4) === 0)
    for (const m of own) {
      const t = m.tournament!
      const base = holdBase(t.circuit, t.surface)
      const best = bestOf(t.circuit, t.category, m.round_name)
      const model = { sport: 'tennis', base, gap: gapFor(devigPower([m.odds_player1!, m.odds_player2!]).p[0]!, base, best), bestOf: best } as const
      const side = (p: typeof m.player1) => ({ id: p!.id, name: p!.name, short: p!.short_name })
      const { card } = drawCard(model, [side(m.player1), side(m.player2)], new Map(), {}, null, 2500)
      for (const c of card) {
        const right = lands(c.id, finalOf(m)!)
        if (right === null) continue
        const key = `${kindOf(c)}|${Math.round(c.p * 100)}`
        const was = bins.get(key) ?? [0, 0, 0]
        bins.set(key, [was[0] + c.p, was[1] + 1, was[2] + Number(right)])
      }
    }
    for (const [key, [p, n, right]] of bins) (kinds[key.split('|')[0]!] ??= []).push([Math.round((p / n) * 1e4) / 1e4, n, right])
    for (const [k, rows] of Object.entries(kinds)) { const [e, n, r] = rows.reduce((a, x) => [a[0]! + x[0] * x[1], a[1]! + x[1], a[2]! + x[2]], [0, 0, 0]) as [number, number, number]; console.log(k.padEnd(42), n, (e / n).toFixed(3), (r / n).toFixed(3), (Math.abs(r - e) / Math.sqrt(n * 0.2)).toFixed(1)) }
    writeJson('tennis', 'practice.json', `{ "matches": ${own.length}, "kinds": {\n${Object.entries(kinds).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n} }\n`)
  }
}
