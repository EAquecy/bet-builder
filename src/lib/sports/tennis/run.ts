/** The daily tennis run: counts finished matches, marks our picks, and makes the next ones. */
import 'server-only'
import { currentDay, dayOf, nextDay } from '../config'
import { feed, pages, requestsLeft, type RawMatch, type RawPlayer } from '../feed'
import { drawCard } from '../markets'
import type { Finals } from '../nba/run'
import { writeTennis } from '../save'
import type { TennisMemory, Tournaments } from '../state'
import { readJson } from '../store'
import type { Outcome, Pair, SavedGame, Side } from '../types'
import type { Lessons } from '../../model/learn'
import { shiftDate } from '../../data/dates'
import { devigPower } from '../../quant/odds'
import { eloChance, gapFor, holdBase, rateTennis, rating } from './model'

/** Left over for the live scores on the site. */
const RESERVE = 50
/** Earlier meetings cost a request per match, so the highest ranked matches go first. */
const MEETINGS = 20
/** With fewer matches than this behind a rating, and no odds, there is too little to go on. */
const KNOWN = 5

/** Men play best of five at the four Grand Slams, though not in qualifying. */
export const bestOf = (circuit: string, level: string, round: string): 3 | 5 => (circuit === 'ATP' && level === 'grand_slam' && !/qualif/i.test(round) ? 5 : 3)

/** The sets of a match that was played to the end. Null when a set is unfinished. */
export function finalOf(m: Pick<RawMatch, 'sets_detail' | 'player1_sets' | 'player2_sets'>): Outcome | null {
  const parts = (m.sets_detail ?? []).map((s): Pair => [s.p1, s.p2])
  const whole = (s: Pair) => { const [hi, lo] = [Math.max(...s), Math.min(...s)]; return (hi === 6 && lo <= 4) || (hi === 7 && (lo === 5 || lo === 6)) }
  const score = parts.reduce((a, s): Pair => (s[0] > s[1] ? [a[0] + 1, a[1]] : [a[0], a[1] + 1]), [0, 0] as Pair)
  return parts.length >= 2 && parts.every(whole) && Math.max(...score) >= 2 && score[0] === m.player1_sets && score[1] === m.player2_sets ? { score, parts, players: {} } : null
}

export interface TennisDay { state: TennisMemory; listed: RawMatch[]; tournaments: Tournaments; results: Finals }

export async function tennisResults(now: Date, open: ReadonlySet<number>): Promise<TennisDay> {
  const state = readJson<TennisMemory>('tennis', 'state.json')!
  const tournaments = readJson<Tournaments>('tennis', 'tournaments.json')!
  const today = currentDay('tennis', now)
  const listed = (await pages<RawMatch>('tennis', `/matches/?date_from=${shiftDate(today, -3)}&date_to=${shiftDate(today, 2)}`)).filter((m) => !m.is_doubles && m.tournament && m.player1 && m.player2).toSorted((a, b) => a.match_date.localeCompare(b.match_date))
  const results: Finals = { finals: new Map(), off: [], moved: new Map() }
  for (const m of listed) {
    if (open.has(m.id)) {
      results.moved.set(m.id, m.match_date)
      if (m.status === 'cancelled') results.off.push(m.id)
      const final = finalOf(m)
      if (m.status === 'retired' || m.status === 'walkover') results.finals.set(m.id, { final: { score: [m.player1_sets ?? 0, m.player2_sets ?? 0], parts: (m.sets_detail ?? []).map((s): Pair => [s.p1, s.p2]), players: {} }, stopped: true })
      else if (m.status === 'finished' && final) results.finals.set(m.id, { final })
      // Listed as finished with a set cut short means that someone gave up.
      else if (m.status === 'finished' && m.sets_detail?.length) results.finals.set(m.id, { final: { score: [m.player1_sets ?? 0, m.player2_sets ?? 0], parts: m.sets_detail.map((s): Pair => [s.p1, s.p2]), players: {} }, stopped: true })
    }
    // Tour matches and Challengers say something about tour players. The small UTR events do not.
    if (m.status !== 'finished' || !m.winner_id || state.rated.includes(m.id) || (!tournaments[m.tournament!.id] && m.tournament!.category !== 'challenger')) continue
    rateTennis(state.players, m.player1!, m.player2!, m.tournament!.surface || 'hard', m.winner_id === m.player1!.id)
    state.rated = [...state.rated, m.id].slice(-1500)
    state.through = m.match_date
  }
  writeTennis(state)
  return { state, listed, tournaments, results }
}

const side = (p: RawPlayer): Side => ({ id: p.id, name: p.name, short: p.short_name, rank: p.current_ranking?.position ?? null, country: p.country_code })

/** Earlier meetings won by each. The answer lists them with the same fields as a match. */
async function meetings(m: RawMatch): Promise<Pair | null> {
  const raw = await feed<Record<string, unknown>>('tennis', `/matches/${m.id}/h2h/`)
  const list = Object.values(raw).find((x): x is RawMatch[] => Array.isArray(x)) ?? (raw.h2h as { matches?: RawMatch[] } | undefined)?.matches
  if (!list) return null
  const won = (id: number) => list.filter((x) => x.winner_id === id).length
  return [won(m.player1!.id), won(m.player2!.id)]
}

export async function tennisGames({ state, listed, tournaments }: TennisDay, now: Date, lessons: Lessons, saved: ReadonlyMap<number, SavedGame>): Promise<SavedGame[]> {
  const days = [currentDay('tennis', now), nextDay('tennis', now)]
  const rank = (m: RawMatch) => Math.min(m.player1!.current_ranking?.position ?? 9999, m.player2!.current_ranking?.position ?? 9999)
  const matches = listed.filter((m) => m.status === 'scheduled' && tournaments[m.tournament!.id] && !/qualif/i.test(m.round_name) && days.includes(dayOf('tennis', m.match_date)) && Date.parse(m.match_date) - now.getTime() > 120_000).toSorted((a, b) => rank(a) - rank(b))
  let asked = 0
  const out: SavedGame[] = []
  for (const m of matches) {
    const t = tournaments[m.tournament!.id]!
    const surface = m.tournament!.surface || t.surface || 'hard'
    const [a, b] = [state.players[m.player1!.id], state.players[m.player2!.id]]
    // The United Cup also lists its country ties, such as Croatia v Kazakhstan. Those are not matches between two players.
    if (!a && !b && !m.player1!.current_ranking && !m.player2!.current_ranking) continue
    const priced = m.odds_player1 && m.odds_player2 && m.odds_player1 > 1 && m.odds_player2 > 1 ? ([m.odds_player1, m.odds_player2] as [number, number]) : null
    if (!priced && Math.min(a?.n ?? 0, b?.n ?? 0) < KNOWN) continue
    const own = eloChance(rating(a, surface), rating(b, surface))
    const market = priced && devigPower(priced).p[0]!
    const tour = m.player1!.name && t.name === 'United Cup' ? ((m.player1 as RawPlayer & { gender?: string }).gender === 'F' ? 'WTA' : 'ATP') : t.tour
    const [base, best] = [holdBase(tour, surface), bestOf(tour, t.level, m.round_name)]
    // On 5,491 matches our own ratings added nothing to the odds, so they only count where there are none.
    const model = { sport: 'tennis' as const, base, gap: Math.round(gapFor(market ?? own, base, best) * 1e4) / 1e4, bestOf: best }
    const sides = [side(m.player1!), side(m.player2!)] as [Side, Side]
    let h2h = saved.get(m.id)?.facts.tennis?.h2h ?? null
    if (!h2h && asked < MEETINGS && requestsLeft('tennis') > RESERVE) { asked++; h2h = await meetings(m).catch(() => null) }
    const prices = new Map(priced ? [['win:0', priced[0]], ['win:1', priced[1]]] as const : [])
    out.push({
      id: m.id, group: `${t.name} (${tour === 'ATP' ? 'men' : 'women'})`, home: sides[0], away: sides[1], start: m.match_date, savedAt: now.toISOString(), model, market, own, best: priced, ...drawCard(model, sides, prices, lessons),
      facts: { tennis: { surface, round: m.round_name, form: [a?.form ?? '', b?.form ?? ''], rating: [Math.round(rating(a, surface)), Math.round(rating(b, surface))], played: [a?.n ?? 0, b?.n ?? 0], h2h } },
    })
  }
  return out
}
