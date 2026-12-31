/** The daily NBA run: counts last night's games, marks our picks, and makes the next ones. */
import 'server-only'
import { currentDay, dayOf, nextDay } from '../config'
import { feed, NBA, pages, quarters, requestsLeft, type RawBox, type RawGame, type RawOdds, type RawTeamStats } from '../feed'
import { drawCard } from '../markets'
import { listedGame, playersWith, withListed, type NbaListed } from './listed'
import { writeNba } from '../save'
import type { NbaNews, NbaState } from '../state'
import { readJson } from '../store'
import type { Outcome, PlayerMeans, SavedGame, Side } from '../types'
import type { Lessons } from '../../model/learn'
import { shiftDate } from '../../data/dates'
import { blend, expected, MARGIN_SD, newSeason, phi, rate, readMarket, seasonOf, trackPlayer } from './model'

const HOUR = 3_600_000
/** Left over for the live scores on the site. */
const RESERVE = 26
/** Two games in two nights. */
const tired = (last: string | undefined, start: string) => last !== undefined && Date.parse(start) - Date.parse(last) < 30 * HOUR
/** Form shown on the Analysis. */
const FORM = 10

/** Adds a finished game to the ratings and to both teams' form. */
export function countGame(state: NbaState, g: RawGame) {
  const [h, a] = [g.home_team, g.away_team]
  const score: [number, number] = [g.home_score!, g.away_score!]
  rate(state.ratings, h.id, a.id, score, [tired(state.teams[h.id]?.last, g.event_date), tired(state.teams[a.id]?.last, g.event_date)])
  for (const [team, other, home] of [[h, a, true], [a, h, false]] as const) {
    const was = state.teams[team.id]?.form ?? []
    state.teams[team.id] = { name: team.name, short: team.short_name, last: g.event_date, form: [...was, { date: dayOf('nba', g.event_date), home, opponent: other.short_name, score: home ? score : ([score[1], score[0]] as [number, number]) }].slice(-FORM) }
  }
  state.rated = [...state.rated, g.id].slice(-150)
  state.through = g.event_date
}

const isDone = (g: RawGame) => g.status === 'finished' && g.home_score !== null && g.away_score !== null && g.home_score + g.away_score > 100

/** Players the app expects to take part: seen in the team's last game we have, and not reported missing. */
export function squad(state: NbaState, team: number, side: 0 | 1, missing: readonly string[]): (PlayerMeans & { starts: number })[] {
  const all = Object.values(state.players).filter((p) => p.team === team)
  const latest = all.reduce((a, p) => (p.last > a ? p.last : a), '')
  const plain = (name: string) => name.normalize('NFD').replace(/[^a-z ]/gi, '').toLowerCase()
  const gone = new Set(missing.map(plain))
  return all.filter((p) => p.last === latest && p.games >= 3 && !gone.has(plain(p.name))).map(({ id, name, min, pts, reb, ast, th, starts }) => ({ id, name, side, min, pts, reb, ast, th, starts }))
}
const plainPlayer = ({ id, name, side, min, pts, reb, ast, th }: PlayerMeans): PlayerMeans => ({ id, name, side, min, pts, reb, ast, th })
/** Bets are only made on players with a real part in the game. */
const PART = 24
const five = (players: ReturnType<typeof squad>): PlayerMeans[] => players.toSorted((a, b) => b.starts - a.starts || b.min - a.min).slice(0, 5).map(plainPlayer)

export interface Finals { finals: Map<number, { final: Outcome; stopped?: boolean }>; off: number[]; moved: Map<number, string> }

export interface NbaDay { state: NbaState; listed: RawGame[]; results: Finals }

/** Reads the last days, counts what is new, and gives the results of the games asked for. */
export async function nbaResults(now: Date, open: ReadonlySet<number>): Promise<NbaDay> {
  const state = readJson<NbaState>('nba', 'state.json')!
  const today = currentDay('nba', now)
  // Far enough back to catch up after days without a run.
  const from = [shiftDate(today, -3), state.through.slice(0, 10)].toSorted()[0]!
  const listed = (await pages<RawGame>('nba', `/events/?league=${NBA}&date_from=${from}&date_to=${shiftDate(today, 3)}`)).toSorted((a, b) => a.event_date.localeCompare(b.event_date))
  const results: Finals = { finals: new Map(), off: [], moved: new Map() }
  for (const g of listed) {
    if (open.has(g.id)) {
      if (g.status === 'cancelled' || g.status === 'postponed') results.off.push(g.id)
      results.moved.set(g.id, g.event_date)
    }
    if (!isDone(g)) continue
    if (!state.rated.includes(g.id)) {
      if (seasonOf(g.event_date) !== seasonOf(state.through)) newSeason(state.ratings)
      countGame(state, g)
    }
    const wanted = open.has(g.id)
    if ((state.boxes.includes(g.id) && !wanted) || requestsLeft('nba') <= RESERVE) continue
    try {
      const box = await feed<RawBox>('nba', `/events/${g.id}/box-score/`)
      if (box.home_box.length < 5 || box.away_box.length < 5) continue
      const players: Outcome['players'] = {}
      for (const [rows, team] of [[box.home_box, g.home_team.id], [box.away_box, g.away_team.id]] as const)
        for (const x of rows) {
          players[x.player_id] = { min: x.minutes ?? 0, pts: x.points, reb: x.rebounds, ast: x.assists, th: x.three_pointers_made }
          if (x.minutes && !state.boxes.includes(g.id)) state.players[x.player_id] = trackPlayer(state.players[x.player_id], { id: x.player_id, name: x.name, team, last: g.event_date, started: x.is_starter, min: x.minutes, pts: x.points, reb: x.rebounds, ast: x.assists, th: x.three_pointers_made })
        }
      if (!state.boxes.includes(g.id)) state.boxes = [...state.boxes, g.id].slice(-150)
      if (!wanted) continue
      const parts = quarters(await feed<RawTeamStats>('nba', `/events/${g.id}/team-stats/`))
      // Without the quarters some picks cannot be marked yet, so the game waits for the next run, up to two days.
      if (parts || now.getTime() - Date.parse(g.event_date) > 48 * HOUR) results.finals.set(g.id, { final: { score: [g.home_score!, g.away_score!], parts, players } })
    } catch (error) {
      console.warn('Skipped', g.id, error instanceof Error ? error.message : error)
    }
  }
  writeNba(state)
  return { state, listed, results }
}

interface RawStandings { standings: { team: { id: number }; position: number; wins: number; losses: number }[] }

export async function nbaGames({ state, listed }: NbaDay, now: Date, lessons: Lessons, saved: ReadonlyMap<number, SavedGame>): Promise<SavedGame[]> {
  const days = [currentDay('nba', now), nextDay('nba', now)]
  const games = listed.filter((g) => g.status === 'scheduled' && days.includes(dayOf('nba', g.event_date)) && Date.parse(g.event_date) - now.getTime() > 120_000)
  if (!games.length) return []
  const table = await feed<RawStandings>('nba', `/standings/?league=${NBA}`).catch(() => ({ standings: [] }))
  const place = (id: number) => table.standings.find((x) => x.team.id === id)
  const news = readJson<NbaNews>('nba', 'news.json')
  const list = readJson<NbaListed>('nba', 'sportybet.json')
  const out: SavedGame[] = []
  for (const g of games) {
    const day = dayOf('nba', g.event_date)
    const odds = requestsLeft('nba') > RESERVE ? await feed<RawOdds>('nba', `/events/${g.id}/odds/`).catch(() => null) : null
    const offer = listedGame(list, g.home_team.id, g.away_team.id, g.event_date)
    const market = offer ? withListed(readMarket(odds), offer) : readMarket(odds)
    // Picks made with odds are better than new ones without, so they stay when the odds cannot be read again.
    if (!odds && !offer && saved.get(g.id)?.market != null) continue
    const sides = [g.home_team, g.away_team].map((t): Side => ({ id: t.id, name: t.name, short: t.short_name })) as [Side, Side]
    // A second night in a row can come from a game that is still to be played.
    const before = (id: number) => listed.filter((x) => (x.home_team.id === id || x.away_team.id === id) && x.event_date < g.event_date && !['cancelled', 'postponed'].includes(x.status)).at(-1)?.event_date ?? state.teams[id]?.last
    const backToBack = [tired(before(sides[0].id), g.event_date), tired(before(sides[1].id), g.event_date)] as [boolean, boolean]
    const own = expected(state.ratings, sides[0].id, sides[1].id, backToBack)
    const points = blend(own, market)
    const today = news?.date === day ? news : null
    const absent = sides.map((s) => today?.teams[s.short] ?? []) as NonNullable<SavedGame['facts']['nba']>['absent']
    const squads = sides.map((s, i) => squad(state, s.id, i as 0 | 1, absent[i]!.map((x) => x.player)))
    const regulars = squads.flatMap((s) => s.filter((p) => p.min >= PART).map(plainPlayer))
    const model = { sport: 'nba' as const, points: points.map((x) => Math.round(x * 10) / 10) as [number, number], players: offer ? playersWith(regulars, offer) : regulars }
    out.push({
      id: g.id, group: 'NBA', home: sides[0], away: sides[1], start: g.event_date, savedAt: now.toISOString(), model,
      market: market.win, own: phi((own[0] - own[1]) / MARGIN_SD), best: market.best, ...drawCard(model, sides, market.prices, lessons, offer ? new Set(offer.bets) : null),
      facts: {
        nba: {
          record: sides.map((s) => [place(s.id)?.wins ?? 0, place(s.id)?.losses ?? 0]) as [[number, number], [number, number]], position: [place(sides[0].id)?.position ?? null, place(sides[1].id)?.position ?? null],
          form: [state.teams[sides[0].id]?.form ?? [], state.teams[sides[1].id]?.form ?? []], backToBack, absent, newsAt: today?.at ?? null, sources: today?.sources ?? [], five: [five(squads[0]!), five(squads[1]!)],
        },
      },
    })
  }
  return out
}
