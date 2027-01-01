/** Turns today's analysis into a saved prediction, and marks saved predictions against results. No file or network access here. */
import type { LeagueId, Match } from '../data/types'
import type { BsdEvent, BsdFinal } from '../data/public/bsd'
import { clubName } from '../data/public/clubs'
import { PLAYER_LINES, type PlayerRow } from '../data/public/players'
import { number, pair, parseCsv } from '../data/public/records'
import { analyse } from '../model/analyse'
import { runsOf, type Leg } from '../model/markets'
import { allLegs } from '../model/standing'
import type { ConfirmedDay, FinalScore, Mark, MatchResult, Pair, PlayerLine, SavedMatch } from './types'

const round = (x: number) => Math.round(x * 1e4) / 1e4

export function savePrediction(match: Match, now: Date): SavedMatch {
  const a = analyse(match)
  const rating = a.factors.reduce((g, f) => ({ home: g.home * f.home, away: g.away * f.away }), match.leagueGoals)
  const pairOf = (g: { home: number; away: number }): [number, number] => [round(g.home), round(g.away)]
  const score = <T extends { p: number }>(s: T) => ({ ...s, p: round(s.p) })
  return {
    id: match.id, league: match.league, home: match.home.short, away: match.away.short, kickoff: match.kickoff, savedAt: now.toISOString(),
    ...(match.lineups ? { basis: 'real' as const } : match.likely ? { basis: 'likely' as const } : {}),
    card: a.card.map(({ id, label, p, raw, note, odds, why }) => ({ id, label, p: round(p), ...(raw ? { raw: round(raw) } : {}), ...(note ? { note } : {}), ...(why ? { why } : {}), ...(odds ? { odds } : {}) })),
    scores: { favorite: a.scores.favorite, wins: a.scores.wins.map(score), draw: score(a.scores.draw), top: a.scores.top?.map(score) },
    chances: a.outcomes.map((o) => round(o.model)) as [number, number, number],
    goals: pairOf(a.goals), ratingGoals: pairOf(rating), marketGoals: a.marketGoals && pairOf(a.marketGoals), odds: match.odds?.best.h2h ?? null,
    stats: Object.fromEntries(Object.entries(match.stats ?? {}).map(([k, f]) => [k, { home: round(f.home), away: round(f.away), spread: round(f.spread), average: { home: round(f.average.home), away: round(f.average.away) } }])),
    newsChecked: match.teamNews.checked,
    ...(match.referee ? { referee: { name: match.referee.name, ...(match.referee.record ? { strictness: round(match.referee.record.strictness) } : {}) } } : {}),
  }
}

/** The saved match with its picks worked out again from the announced lineups. Null when there is nothing new, or the match has kicked off. */
export function fromLineups(saved: SavedMatch, match: Match, now: Date): SavedMatch | null {
  if (!match.lineups || saved.basis === 'real' || Math.min(Date.parse(match.kickoff), Date.parse(saved.kickoff)) <= now.getTime()) return null
  return { ...savePrediction(match, now), first: { savedAt: saved.savedAt, card: saved.card } }
}

export interface FinalRow extends Omit<FinalScore, 'yellows'> {
  /** Yellow cards as this source counts them. */
  shown?: { source: keyof typeof COLUMNS; yellows: Pair }
  /** Yellow cards counted as SportyBet does. */
  counted?: Pair
  league: LeagueId
  date: string
  home: string
  away: string
}

const COLUMNS = {
  csv: { home: 'HomeTeam', away: 'AwayTeam', ft: ['FTHG', 'FTAG'], ht: ['HTHG', 'HTAG'], xg: ['HxG', 'AxG'], reds: ['HR', 'AR'], yellows: ['HY', 'AY'], corners: ['HC', 'AC'], shots: ['HS', 'AS'], shotsOnTarget: ['HST', 'AST'], fouls: ['HF', 'AF'], offsides: null, saves: null },
  matchday: { home: 'home', away: 'away', ft: ['ft_home', 'ft_away'], ht: ['ht_home', 'ht_away'], xg: ['home_xg', 'away_xg'], reds: ['home_red', 'away_red'], yellows: ['home_yellow', 'away_yellow'], corners: ['home_corners', 'away_corners'], shots: ['home_shots', 'away_shots'], shotsOnTarget: ['home_target', 'away_target'], fouls: ['home_fouls', 'away_fouls'], offsides: ['home_offsides', 'away_offsides'], saves: ['home_saves', 'away_saves'] },
} as const

/** Scorelines as goals went in, by "date|home|away" in the file's own spelling. */
function runs(text: string): Map<string, [number, number][]> {
  const rows = parseCsv(text).flatMap((row) => {
    const at = pair(row, 'score_home', 'score_away')
    return at ? [{ key: `${row.date}|${row.home}|${row.away}`, at }] : []
  })
  return new Map([...Map.groupBy(rows, (r) => r.key)].map(([key, own]) => [key, own.map((r) => r.at).sort((a, b) => a[0] + a[1] - b[0] - b[1])]))
}

/** Finished matches from football-data.co.uk ("csv") or open-matchday, which also has a file of goals. */
export function finalRows(league: LeagueId, text: string, source: keyof typeof COLUMNS, goals = ''): FinalRow[] {
  const goalRuns = runs(goals)
  const c = COLUMNS[source]
  return parseCsv(text).flatMap((row) => {
    const get = ([h, a]: readonly [string, string]) => pair(row, h, a)
    const ft = get(c.ft)
    const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(row.Date ?? '')
    const date = source === 'csv' ? d && `${d[3]}-${d[2]}-${d[1]}` : row.date
    if (!ft || !date) return []
    const [yellows, reds] = [get(c.yellows), get(c.reds)]
    const xg: [number, number] = [number(row, c.xg[0]), number(row, c.xg[1])]
    const run = goalRuns.get(`${row.date}|${row.home}|${row.away}`)
    return [{
      league, date, home: clubName(league, row[c.home]!), away: clubName(league, row[c.away]!), ft, ht: get(c.ht), xg: xg.every((x) => x >= 0) ? xg : null, reds, ...(yellows ? { shown: { source, yellows } } : {}), ...(run ? { run } : {}),
      stats: Object.fromEntries(Object.entries({
        corners: get(c.corners), shots: get(c.shots), shotsOnTarget: get(c.shotsOnTarget), fouls: get(c.fouls), offsides: c.offsides && get(c.offsides), saves: c.saves && get(c.saves), reds,
        // SportyBet counts a yellow card as one booking and a red as two.
        cards: yellows && reds && [yellows[0] + 2 * reds[0], yellows[1] + 2 * reds[1]],
      }).filter(([, v]) => v)),
    }]
  })
}

/** A finished match as Bzzoiro has it. Its cards come one by one, so a second yellow is already told apart. */
export const bsdRow = ({ league, home, away, kickoff, ht }: BsdEvent, ft: Pair, { run, yellows, ...final }: BsdFinal): FinalRow => ({
  league, home, away, date: kickoff.slice(0, 10), ft, ht, ...final, ...(run ? { run } : {}), ...(yellows ? { counted: yellows } : {}),
})

/** The names of the players picked for one side. */
export const pickedPlayers = (saved: SavedMatch, team: string, extra: readonly string[] = []) => [...new Set([...saved.card.map((c) => c.id), ...extra].flatMap((id) => { const p = playerPick(id); return p?.team === team ? [p.name] : [] }))]

/** Scores from news reports, for the feeds to add to. They come last, so a feed's own figures win. */
export const confirmedRows = (saved: readonly SavedMatch[], day: ConfirmedDay | null): FinalRow[] =>
  saved.flatMap(({ id, league, home, away, kickoff }) => {
    const found = day?.matches[id]
    return found ? [{ league, home, away, date: kickoff.slice(0, 10), ft: found.ft, ht: found.ht ?? null, xg: null, reds: null, stats: {} }] : []
  })

/** Sources can date a late kickoff a day apart. A match played later than that was postponed, so its picks stay open. */
const sameDay = (date: string, kickoff: string) => Math.abs(Date.parse(`${date}T12:00:00Z`) - Date.parse(kickoff)) <= 36 * 3_600_000

/**
 * SportyBet counts the first yellow of a player sent off for two, but not the second. football-data.co.uk counts both and open-matchday
 * neither, found by comparing 880 matches. Together they settle it. With one source, a red may or may not have come from two yellows.
 */
function possibleYellows(rows: readonly FinalRow[], reds: Pair): Pair[] {
  const seen = (source: keyof typeof COLUMNS) => rows.find((r) => r.shown?.source === source)?.shown!.yellows
  const [both, neither] = [seen('csv'), seen('matchday')]
  const options = ([0, 1] as const).map((i) => {
    const gap = both && neither ? both[i] - neither[i] : null
    if (gap === 0) return [both![i]]
    if (gap !== null && gap > 0 && gap % 2 === 0 && gap / 2 <= reds[i]) return [neither![i] + gap / 2]
    const from = both ?? neither
    return from ? Array.from({ length: reds[i] + 1 }, (_, n) => n).filter((n) => !both || from[i] >= 2 * n).map((n) => from[i] + (both ? -n : n)) : []
  })
  return options[0]!.flatMap((h) => options[1]!.map((a): Pair => [h, a]))
}

/** The first source that knows a figure wins. */
export function findFinal(saved: SavedMatch, rows: readonly FinalRow[]): FinalScore | null {
  const own = rows.filter((r) => r.league === saved.league && r.home === saved.home && r.away === saved.away && sameDay(r.date, saved.kickoff))
  if (!own.length) return null
  const first = <T,>(get: (r: FinalRow) => T | null) => own.map(get).find((x) => x !== null) ?? null
  const run = first((r) => r.run ?? null)
  const reds = first((r) => r.reds)
  const counted = first((r) => r.counted ?? null)
  const yellows = counted ? [counted] : reds ? possibleYellows(own, reds) : []
  return { ...(run ? { run } : {}), ...(yellows.length ? { yellows } : {}), ft: own[0]!.ft, ht: first((r) => r.ht), xg: first((r) => r.xg), reds, stats: Object.assign({}, ...own.map((r) => r.stats).reverse()) }
}

/** Every pick the model could have made for this match, to look up how a saved one is decided. */
export const legsFor = (m: SavedMatch): Leg[] => allLegs(m.home, m.away, m.stats)

function decide(leg: Leg, final: FinalScore): Mark {
  if (leg.kind === 'player') return null
  if (leg.kind === 'cards' && final.yellows && final.reds) {
    const count = (each: number, red: number) => final.yellows!.map((y): Pair => [y[0] * each + final.reds![0] * red, y[1] * each + final.reds![1] * red])
    const answers = new Set(leg.onPoints ? count(10, 25).map((n) => leg.onPoints!(...n)) : count(1, 2).map((n) => leg.event(...n, 0, 0, 0)))
    return answers.size > 1 ? null : answers.has(true) ? 'right' : 'wrong'
  }
  if (leg.kind !== 'score') {
    const n = final.stats[leg.kind]
    return n ? (leg.event(n[0], n[1], 0, 0, 0) ? 'right' : 'wrong') : null
  }
  const [h, a] = final.ft
  if (leg.refund?.(h, a, 0, 0, 0)) return 'void'
  // When the half-time score or the order of the goals is not known, a pick can still be marked if every possible one gives the same answer.
  const halves = final.ht ? [final.ht] : Array.from({ length: (h + 1) * (a + 1) }, (_, i): [number, number] => [i % (h + 1), Math.floor(i / (h + 1))])
  const all = new Set(halves.flatMap(([h1, a1]) => (leg.order ? [...runsOf(h, a, h1, a1, final.run).keys()] : [0]).map((run) => leg.event(h, a, h1, a1, run))))
  if (!all.size) return null
  return all.size > 1 ? null : all.has(true) ? 'right' : 'wrong'
}

/** The player, and what was predicted. An id without a line is a scorer. */
function playerPick(id: string) {
  const [kind, team, name, line = 'goals1'] = id.split(':')
  return kind === 'player' ? { team: team!, name: name!, line: PLAYER_LINES.find((l) => l.id === line)! } : null
}

/** Marks every pick. A mark already given is kept, so later corrections in a source cannot rewrite the record. */
export function settle(saved: SavedMatch, final: FinalScore, rows: readonly PlayerRow[], before?: MatchResult, extra: readonly string[] = []): MatchResult {
  const legs = new Map(legsFor(saved).map((l) => [l.id, l]))
  const today = rows.filter((r) => sameDay(r.date, saved.kickoff))
  const players: Record<string, PlayerLine> = { ...before?.players }
  for (const id of [...saved.card.map((c) => c.id), ...extra]) {
    const pick = playerPick(id)
    if (!pick || players[pick.name] || !today.some((r) => r.team === pick.team)) continue
    const row = today.find((r) => r.team === pick.team && r.name === pick.name)
    players[pick.name] = { minutes: row?.minutes ?? 0, goals: row?.goals ?? 0, assists: row?.assists ?? 0, shots: row?.shots ?? 0, onTarget: row?.onTarget ?? 0, fouls: row?.fouls ?? 0, cards: row?.cards ?? 0 }
  }
  const markOf = (id: string): Mark => {
    const pick = playerPick(id)
    if (pick) {
      const did = players[pick.name]
      if (!did) return null
      const { key, from } = pick.line
      return (key === 'involved' ? did.goals + did.assists : did[key]) >= from ? 'right' : did.minutes > 0 ? 'wrong' : 'void'
    }
    const leg = legs.get(id)
    return leg ? decide(leg, final) : null
  }
  const more = Object.fromEntries(extra.map((id) => [id, before?.extra?.[id] ?? markOf(id)]))
  return { ...final, players, marks: saved.card.map((c, i) => before?.marks[i] ?? markOf(c.id)), ...(extra.length ? { extra: more } : {}) }
}
