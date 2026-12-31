/** Bzzoiro's NBA and tennis feeds. Each allows 100 requests a day, shared by the daily runs and the live scores. */
import 'server-only'
import type { RawOdds } from './nba/model'
import type { OtherSport } from './config'
import type { LiveGames, Pair } from './types'

const PATH: Record<OtherSport, string> = { nba: 'basketball', tennis: 'tennis' }
export const NBA = 1

const left: Partial<Record<OtherSport, number>> = {}
/** Requests left today, as the last answer said. */
export const requestsLeft = (sport: OtherSport) => left[sport] ?? 100

export async function feed<T>(sport: OtherSport, path: string, cache?: RequestInit & { next?: { revalidate: number } }): Promise<T> {
  const key = process.env.BSD_API_KEY?.trim().replace(/^Token\s+/i, '')
  const res = await fetch(`https://sports.bzzoiro.com/${PATH[sport]}/api/v2${path}`, { ...cache, signal: AbortSignal.timeout(20_000), headers: { ...(key && { Authorization: `Token ${key}` }) } })
  const rest = /r=(\d+)/.exec(res.headers.get('ratelimit') ?? '')?.[1]
  if (rest) left[sport] = Number(rest)
  if (!res.ok) throw new Error(`${path} answered ${res.status}`)
  return (await res.json()) as T
}

interface Listed<T> { count: number; results: T[] }
export async function pages<T>(sport: OtherSport, path: string): Promise<T[]> {
  const out: T[] = []
  for (let offset = 0; ; offset += 200) {
    const page = await feed<Listed<T>>(sport, `${path}&limit=200&offset=${offset}`)
    out.push(...page.results)
    if (out.length >= page.count || !page.results.length) return out
  }
}

export interface RawTeam { id: number; name: string; short_name: string }
export interface RawGame { id: number; league: { id: number }; home_team: RawTeam; away_team: RawTeam; event_date: string; status: string; home_score: number | null; away_score: number | null }
export interface RawLine { player_id: number; name: string; is_starter: boolean; minutes: number | null; points: number; rebounds: number; assists: number; three_pointers_made: number }
export interface RawBox { event_id: number; home_box: RawLine[]; away_box: RawLine[] }
interface RawItem { key: string; homeValue: number; awayValue: number }
export interface RawTeamStats { statistics: { period: string; groups: { statisticsItems: RawItem[] }[] }[] }
export type { RawOdds }

/** Points in each quarter, added up from the shots made. */
export function quarters(raw: RawTeamStats): Pair[] | null {
  const out = [1, 2, 3, 4].map((n): Pair | null => {
    const items = raw.statistics.find((s) => s.period === `${n}Q`)?.groups.flatMap((g) => g.statisticsItems)
    const made = (key: string) => items?.find((x) => x.key === key)
    const [one, two, three] = [made('freeThrowsScored'), made('twoPointersScored'), made('threePointersScored')]
    return one && two && three ? [one.homeValue + 2 * two.homeValue + 3 * three.homeValue, one.awayValue + 2 * two.awayValue + 3 * three.awayValue] : null
  })
  return out.every((x) => x !== null) ? out : null
}

/** Gender X marks a country, as in the United Cup's ties between nations. */
export interface RawPlayer { id: number; name: string; short_name: string; country_code: string; gender?: 'M' | 'F' | 'X'; current_ranking: { position: number } | null }
export interface RawMatch {
  id: number; tournament: { id: number; name: string; circuit: 'ATP' | 'WTA'; category: string; surface: string } | null
  player1: RawPlayer | null; player2: RawPlayer | null; is_doubles: boolean; match_date: string; status: string; round_name: string
  player1_sets: number | null; player2_sets: number | null; sets_detail: { p1: number; p2: number }[] | null; winner_id: number | null
  odds_player1: number | null; odds_player2: number | null
}

/** The server shares one copy for this long, which keeps a whole day of watching inside the free allowance. */
const LIVE_SECONDS: Record<OtherSport, number> = { nba: 900, tennis: 1800 }

export async function liveGames(sport: OtherSport): Promise<LiveGames> {
  const raw = await feed<Listed<RawGame | RawMatch> | (RawGame | RawMatch)[]>(sport, sport === 'nba' ? '/events/live/' : '/matches/live/', { next: { revalidate: LIVE_SECONDS[sport] } })
  return Object.fromEntries((Array.isArray(raw) ? raw : raw.results).flatMap((g) => {
    const score = 'home_score' in g ? [g.home_score, g.away_score] : [g.player1_sets, g.player2_sets]
    return score[0] === null || score[1] === null ? [] : [[g.id, { score: score as Pair }]]
  }))
}
