/** Turns today's analysis into a saved prediction, and marks saved predictions against results. No file or network access here. */
import type { LeagueId, Match } from '../data/types'
import { clubName } from '../data/public/clubs'
import type { PlayerRow } from '../data/public/players'
import { number, pair, parseCsv } from '../data/public/records'
import { STATS } from '../data/public/team-stats'
import { analyse } from '../model/analyse'
import { countModel, buildLegs, type Leg } from '../model/markets'
import type { FinalScore, Mark, MatchResult, SavedMatch } from './types'

const round = (x: number) => Math.round(x * 1e4) / 1e4

export function savePrediction(match: Match, now: Date): SavedMatch {
  const a = analyse(match)
  const rating = a.factors.reduce((g, f) => ({ home: g.home * f.home, away: g.away * f.away }), match.leagueGoals)
  const pairOf = (g: { home: number; away: number }): [number, number] => [round(g.home), round(g.away)]
  const score = <T extends { p: number }>(s: T) => ({ ...s, p: round(s.p) })
  return {
    id: match.id, league: match.league, home: match.home.short, away: match.away.short, kickoff: match.kickoff, savedAt: now.toISOString(),
    card: a.card.map(({ id, label, p, note, odds }) => ({ id, label, p: round(p), ...(note ? { note } : {}), ...(odds ? { odds } : {}) })),
    scores: { favorite: a.scores.favorite, wins: a.scores.wins.map(score), draw: score(a.scores.draw) },
    chances: a.outcomes.map((o) => round(o.model)) as [number, number, number],
    goals: pairOf(a.goals), ratingGoals: pairOf(rating), marketGoals: a.marketGoals && pairOf(a.marketGoals), odds: match.odds?.best.h2h ?? null,
    stats: Object.fromEntries(Object.entries(match.stats ?? {}).map(([k, f]) => [k, { home: round(f.home), away: round(f.away), spread: round(f.spread), average: { home: round(f.average.home), away: round(f.average.away) } }])),
    newsChecked: match.teamNews.checked,
  }
}

export interface FinalRow extends FinalScore {
  league: LeagueId
  date: string
  home: string
  away: string
}

const COLUMNS = {
  csv: { home: 'HomeTeam', away: 'AwayTeam', ft: ['FTHG', 'FTAG'], ht: ['HTHG', 'HTAG'], xg: ['HxG', 'AxG'], reds: ['HR', 'AR'], yellows: ['HY', 'AY'], corners: ['HC', 'AC'], shots: ['HS', 'AS'], shotsOnTarget: ['HST', 'AST'], fouls: ['HF', 'AF'] },
  matchday: { home: 'home', away: 'away', ft: ['ft_home', 'ft_away'], ht: ['ht_home', 'ht_away'], xg: ['home_xg', 'away_xg'], reds: ['home_red', 'away_red'], yellows: ['home_yellow', 'away_yellow'], corners: ['home_corners', 'away_corners'], shots: ['home_shots', 'away_shots'], shotsOnTarget: ['home_target', 'away_target'], fouls: ['home_fouls', 'away_fouls'] },
} as const

/** Finished matches from football-data.co.uk ("csv") or open-matchday. */
export function finalRows(league: LeagueId, text: string, source: keyof typeof COLUMNS): FinalRow[] {
  const c = COLUMNS[source]
  return parseCsv(text).flatMap((row) => {
    const get = ([h, a]: readonly [string, string]) => pair(row, h, a)
    const ft = get(c.ft)
    const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(row.Date ?? '')
    const date = source === 'csv' ? d && `${d[3]}-${d[2]}-${d[1]}` : row.date
    if (!ft || !date) return []
    const [yellows, reds] = [get(c.yellows), get(c.reds)]
    const xg: [number, number] = [number(row, c.xg[0]), number(row, c.xg[1])]
    return [{
      league, date, home: clubName(league, row[c.home]!), away: clubName(league, row[c.away]!), ft, ht: get(c.ht), xg: xg.every((x) => x >= 0) ? xg : null, reds,
      stats: Object.fromEntries(Object.entries({
        corners: get(c.corners), shots: get(c.shots), shotsOnTarget: get(c.shotsOnTarget), fouls: get(c.fouls),
        // SportyBet counts a yellow card as one booking and a red as two.
        cards: yellows && reds && [yellows[0] + 2 * reds[0], yellows[1] + 2 * reds[1]],
      }).filter(([, v]) => v)),
    }]
  })
}

/** Sources can date a late kickoff a day apart. A match played later than that was postponed, so its picks stay open. */
const sameDay = (date: string, kickoff: string) => Math.abs(Date.parse(`${date}T12:00:00Z`) - Date.parse(kickoff)) <= 36 * 3_600_000

/** The first source that knows a figure wins. */
export function findFinal(saved: SavedMatch, rows: readonly FinalRow[]): FinalScore | null {
  const own = rows.filter((r) => r.league === saved.league && r.home === saved.home && r.away === saved.away && sameDay(r.date, saved.kickoff))
  if (!own.length) return null
  const first = <T,>(get: (r: FinalRow) => T | null) => own.map(get).find((x) => x !== null) ?? null
  return { ft: own[0]!.ft, ht: first((r) => r.ht), xg: first((r) => r.xg), reds: first((r) => r.reds), stats: Object.assign({}, ...own.map((r) => r.stats).reverse()) }
}

const ORDINARY = { home: 5, away: 5, spread: 1.5, average: { home: 5, away: 5 } }

/** Every pick the model could have made for this match, to look up how a saved one is decided. */
export function legsFor(m: SavedMatch): Leg[] {
  const counts = Object.fromEntries(STATS.map((k) => [k, countModel(m.stats[k] ?? ORDINARY)]))
  return buildLegs({ home: m.home, away: m.away, states: [[0, 0, 0, 0, 1]], market: null, counts, marketCorners: null, odds: null })
}

function decide(leg: Leg, final: FinalScore): Mark {
  if (leg.kind === 'player') return null
  if (leg.kind !== 'score') {
    const n = final.stats[leg.kind]
    return n ? (leg.event(n[0], n[1], 0, 0) ? 'right' : 'wrong') : null
  }
  const [h, a] = final.ft
  if (leg.refund?.(h, a, 0, 0)) return 'void'
  if (final.ht) return leg.event(h, a, ...final.ht) ? 'right' : 'wrong'
  // Without a half-time score, a pick can still be marked when every possible one gives the same answer.
  const all = new Set<boolean>()
  for (let h1 = 0; h1 <= h; h1++) for (let a1 = 0; a1 <= a; a1++) all.add(leg.event(h, a, h1, a1))
  return all.size > 1 ? null : all.has(true) ? 'right' : 'wrong'
}

const isPlayer = (id: string) => id.startsWith('player:')

/** Marks every pick. A mark already given is kept, so later corrections in a source cannot rewrite the record. */
export function settle(saved: SavedMatch, final: FinalScore, players: readonly PlayerRow[], before?: MatchResult): MatchResult {
  const legs = new Map(legsFor(saved).map((l) => [l.id, l]))
  const pick = saved.card.find((c) => isPlayer(c.id))
  const [, team, name] = pick?.id.split(':') ?? []
  const squad = players.filter((r) => r.team === team && sameDay(r.date, saved.kickoff))
  const row = squad.find((r) => r.name === name)
  const scorer = before?.scorer ?? (pick && squad.length ? { minutes: row?.minutes ?? 0, goals: row?.goals ?? 0, onTarget: row?.onTarget ?? 0 } : null)
  const marks = saved.card.map((c, i): Mark => {
    if (before?.marks[i]) return before.marks[i]
    if (isPlayer(c.id)) return !scorer ? null : scorer.goals > 0 ? 'right' : scorer.minutes > 0 ? 'wrong' : 'void'
    const leg = legs.get(c.id)
    return leg ? decide(leg, final) : null
  })
  return { ...final, scorer, marks }
}
