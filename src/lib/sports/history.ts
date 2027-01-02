/** Marks saved picks, keeps a day's picks up to date, and sums up how they did. No file or network access here. */
import { bandOf, type Band } from '../bands'
import type { Mark } from '../history/types'
import { outcome, type Outcome as SlipOutcome } from '../history/slips'
import { record, type EventRecord, type Fault } from '../history/analytics'
import { dayOf, LASTS, WORDS, type OtherSport } from './config'
import { nowNamed } from './meaning'
import { mark, STAT_WORDS } from './markets'
import type { GameResult, Outcome, PlayerStat, SavedGame, SavedSlate, SlateResults, SportCombo, SportPick } from './types'

/** Leaves time to publish before a game starts. */
const PUBLISH = 120_000

/** Picks of a game that are in a combination but not on its card. */
const extraPicks = (day: SavedSlate, game: SavedGame) => [...new Set(day.combos.flatMap((c) => c.picks.filter((x) => x.game === game.id && !game.card.some((y) => y.id === x.id)).map((x) => x.id)))]

/** The day's results with the new ones added, or null when there is nothing new. */
export function settle(day: SavedSlate, was: SlateResults, finals: ReadonlyMap<number, { final: Outcome; stopped?: boolean }>, off: readonly number[]): SlateResults | null {
  const games = { ...was.games }
  for (const g of day.games) {
    const found = finals.get(g.id)
    if (!found || games[g.id]) continue
    const extra = extraPicks(day, g)
    // Only the picked players' figures are kept.
    const picked = new Set([...g.card.map((c) => c.id), ...extra].flatMap((id) => (id.startsWith('player:') ? [id.split(':')[1]!] : [])))
    const final = { ...found.final, players: Object.fromEntries(Object.entries(found.final.players).filter(([id]) => picked.has(id))) }
    games[g.id] = {
      final, ...(found.stopped && { stopped: true }), marks: g.card.map((c) => mark(c.id, found.final, found.stopped)),
      ...(extra.length && { extra: Object.fromEntries(extra.map((id) => [id, mark(id, found.final, found.stopped)])) }),
    }
  }
  const gone = [...new Set([...was.off, ...off.filter((id) => day.games.some((g) => g.id === id))])]
  return Object.keys(games).length === Object.keys(was.games).length && gone.length === was.off.length ? null : { ...was, games, off: gone }
}

/**
 * A day with its open games worked out again. A game about to start, or already on, keeps its picks. A combination stays once one of its games
 * is about to start, and the others are made anew. Null when nothing changed.
 */
export function withGames(sport: OtherSport, day: SavedSlate, fresh: readonly SavedGame[], moved: ReadonlyMap<number, string>, now: Date, combos: (games: readonly SavedGame[]) => SportCombo[]): SavedSlate | null {
  const mine = fresh.filter((g) => dayOf(sport, g.start) === day.date)
  const locked = (g: SavedGame) => Date.parse(g.start) - now.getTime() <= PUBLISH
  // A game put off to another day before it began moves to that day's list.
  const stays = day.games.filter((g) => { const to = moved.get(g.id); return locked(g) || to === undefined || dayOf(sport, to) === day.date })
  const kept = stays.filter((g) => locked(g) || !mine.some((x) => x.id === g.id))
  const added = mine.filter((g) => !kept.some((x) => x.id === g.id))
  if (!added.length && stays.length === day.games.length) return null
  const games = [...kept, ...added].toSorted((a, b) => a.start.localeCompare(b.start) || a.id - b.id)
  const open = games.filter((g) => !locked(g))
  const begun = new Set(games.filter(locked).map((g) => g.id))
  return { date: day.date, games, combos: [...day.combos.filter((c) => c.picks.some((x) => begun.has(x.game))), ...combos(open)] }
}

export type GameState = 'before' | 'live' | 'waiting' | 'done' | 'off'
/** Where a game stands. A live score says more than the clock. */
export function stateOf(sport: OtherSport, g: SavedGame, now: number, result: GameResult | null, off: boolean, live: boolean): GameState {
  if (off) return 'off'
  if (result) return 'done'
  const start = Date.parse(g.start)
  return live ? 'live' : now < start ? 'before' : now < start + LASTS[sport] ? 'live' : 'waiting'
}

type Day = { date: string; games: SavedGame[]; results: SlateResults | null }
const stateIn = (sport: OtherSport, d: Day, g: SavedGame, now: number, live = false) => stateOf(sport, g, now, d.results?.games[g.id] ?? null, d.results?.off.includes(g.id) ?? false, live)

/** The days on screen: the reader's own, from their midnight on, after any earlier day whose games are not over yet. Never a later one. */
export const shownDays = (sport: OtherSport, days: readonly Day[], now: number, own: string): string[] =>
  [...days.filter((d) => d.date < own && d.games.some((g) => ['before', 'live'].includes(stateIn(sport, d, g, now)))).map((d) => d.date), own]

export interface ReviewedPick extends SportPick { mark: Mark; actual: string | null }
export interface ReviewedGame { game: SavedGame; result: GameResult | null; off: boolean; picks: ReviewedPick[]; lessons: string[] }
export interface ReviewedSlip { key: string; title: string; p: number; outcome: SlipOutcome; games: { game: ReviewedGame; pick: ReviewedPick }[] }
export interface ReviewedSlate { date: string; games: ReviewedGame[]; combos: (ReviewedSlip & { mood: SportCombo['mood'] })[] }

export const scoreText = (g: SavedGame, o: Outcome) => (g.model.sport === 'nba' ? o.score.join('–') : (o.parts ?? []).map((s) => s.join('–')).join(', ') || o.score.join('–'))

function actual(id: string, g: SavedGame, o: Outcome): string | null {
  const [kind, who = '', key = ''] = id.split(':')
  if (kind === 'player') {
    const did = o.players[Number(who)]
    if (!did || !did.min) return 'did not play'
    const n = did[key as PlayerStat]
    return `${n} ${STAT_WORDS[key as PlayerStat][n === 1 ? 1 : 2]} in ${Math.round(did.min)} min`
  }
  const parts = o.parts ?? []
  const add = (xs: readonly (readonly [number, number])[]) => xs.reduce((a, x) => a + x[0] + x[1], 0)
  if (kind === 'half' || kind === 'halfhcp') return parts.length ? `${parts[0]![0] + parts[1]![0]}–${parts[0]![1] + parts[1]![1]} at half-time` : null
  if (kind === 'quarter' || kind === 'quarterhcp') return parts.length ? `${parts[0]!.join('–')} after the 1st quarter` : null
  if (kind === 'total') return `${add([o.score])} points`
  if (kind === 'team') return `${o.score[Number(who) as 0 | 1]} points`
  if (kind === 'games' || kind === 'win' && id.includes('games')) return `${add(parts)} games, ${scoreText(g, o)}`
  if (kind === 'own') return `${parts.reduce((a, s) => a + s[Number(who) as 0 | 1], 0)} games`
  return scoreText(g, o)
}

const pct = (x: number) => `${Math.round(x * 100)}%`

function lessonsOf(g: SavedGame, r: GameResult, picks: readonly ReviewedPick[]): string[] {
  const missed = picks.filter((p) => p.mark === 'wrong')
  if (!missed.length) return []
  const out: string[] = []
  const o = r.final
  const win = g.card.find((c) => c.id === 'win:0' || c.id === 'win:1')
  if (win && missed.some((m) => m.id === win.id)) {
    const [us, them] = win.id === 'win:0' ? [g.home, g.away] : [g.away, g.home]
    const agreed = g.market !== null && (g.market >= 0.5) === (win.id === 'win:0')
    out.push(`We backed ${us.short} at ${pct(win.p)}${win.p < 0.57 ? ', little better than a coin flip,' : ''} and ${them.short} won. ${agreed ? 'The bookmakers had the same favorite.' : 'We had no odds to check ourselves against, or went against them.'}`)
  }
  if (g.model.sport === 'nba') {
    const [said, was] = [g.model.points[0] + g.model.points[1], o.score[0] + o.score[1]]
    if (Math.abs(said - was) >= 12) out.push(`We expected about ${Math.round(said)} points and there were ${was}.`)
    for (const m of missed) {
      const [kind, id] = m.id.split(':')
      const [did, usual] = [o.players[Number(id)], g.model.players.find((p) => p.id === Number(id))]
      if (kind === 'player' && did && usual && did.min < usual.min * 0.75) out.push(`${usual.name} played ${Math.round(did.min)} minutes, well under the usual ${Math.round(usual.min)}. Our chance assumed a full part.`)
    }
    if (!g.facts.nba?.newsAt) out.push('We had no injury news for this game.')
  } else if (o.parts) {
    const sets = o.parts.length
    if (missed.some((m) => /^(sets|games|own)/.test(m.id))) out.push(sets === (g.model.bestOf + 1) / 2 ? 'It ended in straight sets, so it was shorter than a close match would be.' : `It went to ${sets} sets, so it was longer than we thought likeliest.`)
  }
  const marked = picks.filter((p) => p.mark === 'right' || p.mark === 'wrong')
  out.push(`${missed.length} of ${marked.length} missed. By our own chances it should have been about ${marked.reduce((a, p) => a + 1 - p.p, 0).toFixed(1)}.`)
  return out
}

export function reviewSlate(day: SavedSlate, results: SlateResults | null): ReviewedSlate {
  const games = day.games.map((game): ReviewedGame => {
    const result = results?.games[game.id] ?? null
    const picks = game.card.map((c, i): ReviewedPick => ({ ...c, mark: result?.marks[i] ?? null, actual: result && !result.stopped ? actual(c.id, game, result.final) : null }))
    return { game, result, off: results?.off.includes(game.id) ?? false, picks, lessons: result && !result.stopped ? lessonsOf(game, result, picks) : [] }
  })
  const combos = day.combos.map((c, i) => {
    const slip = c.picks.flatMap((x) => {
      const game = games.find((g) => g.game.id === x.game)
      if (!game) return []
      const pick = game.picks.find((y) => y.id === x.id) ?? { id: x.id, label: x.label, p: x.p, event: '', option: '', mark: game.result?.extra?.[x.id] ?? null, actual: game.result && !game.result.stopped ? actual(x.id, game.game, game.result.final) : null }
      return [{ game, pick }]
    })
    const first = slip[0]!.game.game
    return { key: `${day.date}${c.id}${i}`, mood: c.mood, title: c.title ?? `${first.home.short} vs ${first.away.short}`, p: c.p, games: slip, outcome: outcome(slip.map(markIn)) }
  })
  return { date: day.date, games, combos }
}

const markIn = ({ game, pick }: ReviewedSlip['games'][number]): Mark => (game.off ? 'void' : pick.mark)

/** The likeliest pick of a color on a card. Player picks are left out, because their chance only holds if the player plays. */
/** The picks of a card that can go on a slip. */
export const onSlips = <T extends SportPick>(card: readonly T[]) => card.filter((c) => !c.id.startsWith('player:'))
export const slipPick = <T extends SportPick>(card: readonly T[], color: Band): T | null =>
  card.filter((c) => !c.id.startsWith('player:') && bandOf(c.p) === color).toSorted((a, b) => b.p - a.p)[0] ?? null

/** The Bet Builder slips of one color that day, one for each tournament, or one for the NBA. */
export const colorSlips = (day: ReviewedSlate, color: Band): ReviewedSlip[] =>
  [...Map.groupBy(day.games, (g) => g.game.group)].flatMap(([title, all]): ReviewedSlip[] => {
    const games = all.flatMap((game) => { const pick = slipPick(game.picks, color); return pick ? [{ game, pick }] : [] })
    return games.length ? [{ key: day.date + title, title, games, p: games.reduce((a, g) => a * g.pick.p, 1), outcome: outcome(games.map(markIn)) }] : []
  })

export interface Score { landed: number; decided: number; expected: number; right: number; marked: number; said: number }
export function scoreOf(slips: readonly ReviewedSlip[], picks: readonly { mark: Mark; p: number }[] = slips.flatMap((s) => s.games.map((g) => ({ p: g.pick.p, mark: markIn(g) })))): Score {
  const decided = slips.filter((s) => s.outcome === 'landed' || s.outcome === 'lost')
  const marked = picks.filter((p) => p.mark === 'right' || p.mark === 'wrong')
  return {
    landed: decided.filter((s) => s.outcome === 'landed').length, decided: decided.length, expected: decided.reduce((a, s) => a + s.p, 0),
    right: marked.filter((p) => p.mark === 'right').length, marked: marked.length, said: marked.reduce((a, p) => a + p.p, 0) / (marked.length || 1),
  }
}

export interface SportReport { id: string; name: string; total: EventRecord; events: EventRecord[]; leagues: (EventRecord & { id: string })[]; faults: Fault[] }

/** The same report as in football, by bet type and by tournament. */
export function sportReports(sport: OtherSport, days: readonly ReviewedSlate[]): SportReport[] {
  const games = days.flatMap((d) => d.games).filter((g) => g.picks.some((p) => p.mark === 'right' || p.mark === 'wrong'))
  if (!games.length) return []
  const one = (id: string, name: string, own: readonly ReviewedGame[]): SportReport => {
    const counted = own.map((g) => g.picks.filter((p) => p.mark === 'right' || p.mark === 'wrong').map((p) => ({ ...p, event: nowNamed(p.event) })))
    const events = [...new Set(counted.flat().map((p) => p.event))].map((event) => {
      const options = Map.groupBy(counted.flat().filter((p) => p.event === event), (p) => p.option)
      return { ...record(event, counted.map((ps) => ps.filter((p) => p.event === event))), options: [...options].map(([o, ps]) => ({ name: o, marked: ps.length, right: ps.filter((p) => p.mark === 'right').length })).toSorted((a, b) => b.marked - a.marked) }
    }).toSorted((a, b) => b.right - a.right)
    const groups = [...Map.groupBy(own, (g) => g.game.group)].map(([group, gs]) => ({ id: group, ...record(group, gs.map((g) => g.picks.filter((p) => p.mark === 'right' || p.mark === 'wrong'))) })).toSorted((a, b) => b.right / b.marked - a.right / a.marked)
    const faults = events.filter((e) => e.marked >= 10 && e.expected - e.right / e.marked >= 0.05).toSorted((a, b) => b.expected * b.marked - b.right - (a.expected * a.marked - a.right)).slice(0, 3)
      .map((e): Fault => ({ kind: 'misread', title: `Too sure about ${e.name}`, text: `We said ${pct(e.expected)} on average. ${e.right} of ${e.marked} came in, which is ${pct(e.right / e.marked)}.` }))
    const sunk = counted.filter((ps) => ps.filter((p) => p.mark === 'wrong').length >= 5).length
    if (sunk >= 2) faults.push({ kind: 'ours', title: 'One wrong idea sank whole cards', text: `${sunk} ${WORDS[sport].games} had 5 or more misses. Many picks on a card need the same thing to happen, so they fail together.` })
    return { id, name, total: record('All picks', counted), events, leagues: groups, faults }
  }
  const groups = [...Map.groupBy(games, (g) => g.game.group)]
  return [one('all', WORDS[sport].group, games), ...(groups.length > 1 ? groups.map(([g, own]) => one(g, g, own)) : [])]
}
