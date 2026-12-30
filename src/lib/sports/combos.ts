/** Safe and daring combinations for a day, made from the cards. */
import { together, priceOf, totalOf } from './price'
import type { SavedGame, SportCombo, SportPick } from './types'

type Mood = SportCombo['mood']
/** As in football: the likeliest set at or under this chance, so that each one pays something worth having. */
const CEILING: Record<Mood, number> = { safe: 0.72, daring: 0.2 }
const FLOOR = 0.05
/** Each pick has to lower the chance by this much, or it adds nothing. */
const EFFECT = 0.04
const round = (x: number) => Math.round(x * 1e4) / 1e4

const make = (id: string, mood: Mood, title: string | null, p: number, odds: number, picks: readonly { game: SavedGame; pick: SportPick }[]): SportCombo => ({
  id: `${mood}:${id}`, mood, title, p: round(p), odds: round(odds), picks: picks.map(({ game, pick }) => ({ game: game.id, id: pick.id, label: pick.label, p: pick.p })),
})

function oneGame(game: SavedGame, mood: Mood): SportCombo[] {
  // A player pick only holds if the player plays, so safe ones leave them out.
  const pool = mood === 'safe' ? game.card.filter((x) => x.p >= 0.6 && !x.id.startsWith('player')) : [...game.card, ...game.more].filter((x) => x.p >= 0.3 && x.p <= 0.72).slice(0, 14)
  let best: { p: number; picks: SportPick[] } | null = null
  const consider = (picks: SportPick[]) => {
    const p = together(game.model, picks)
    if (p > CEILING[mood] || p < FLOOR || p <= (best?.p ?? 0)) return
    if (picks.some((x) => together(game.model, picks.filter((y) => y !== x)) - p < EFFECT)) return
    best = { p, picks }
  }
  for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) {
    if (pool[i]!.event === pool[j]!.event) continue
    consider([pool[i]!, pool[j]!])
    for (let k = j + 1; k < pool.length; k++) if (pool[k]!.event !== pool[i]!.event && pool[k]!.event !== pool[j]!.event) consider([pool[i]!, pool[j]!, pool[k]!])
  }
  const found = best as { p: number; picks: SportPick[] } | null
  return found ? [make(String(game.id), mood, null, found.p, totalOf(game, found.picks)?.odds ?? 1 / found.p, found.picks.map((pick) => ({ game, pick })))] : []
}

/** The likeliest pick that passes, from each game, best first. */
const each = (games: readonly SavedGame[], test: (x: SportPick) => boolean) =>
  games.flatMap((game) => { const pick = game.card.filter(test).toSorted((a, b) => b.p - a.p)[0]; return pick ? [{ game, pick }] : [] }).toSorted((a, b) => b.pick.p - a.pick.p)

function across(id: string, title: string, mood: Mood, picks: { game: SavedGame; pick: SportPick }[], size: number): SportCombo[] {
  const used = picks.slice(0, size)
  return used.length < size ? [] : [make(id, mood, title, used.reduce((a, x) => a * x.pick.p, 1), used.reduce((a, x) => a * priceOf(x.pick).odds, 1), used)]
}

export function combosFor(games: readonly SavedGame[]): SportCombo[] {
  const player = (x: SportPick) => x.id.startsWith('player')
  const win = (x: SportPick) => x.id.startsWith('win:') && !x.id.includes('&')
  const doubles = each(games, (x) => win(x) && x.p >= 0.65 && x.p <= 0.92)
  const used = new Set(doubles.slice(0, 2).map((x) => x.game.id))
  return [
    ...games.flatMap((g) => oneGame(g, 'safe')), ...games.flatMap((g) => oneGame(g, 'daring')),
    ...across('winners', 'Winners double', 'safe', doubles, 2),
    ...across('mixed', 'Mixed treble', 'safe', each(games.filter((g) => !used.has(g.id)), (x) => !win(x) && !player(x) && x.p >= 0.78 && x.p <= 0.92), 3),
    ...across('four', 'Four winners', 'daring', each(games, (x) => win(x) && x.p <= 0.8), 4),
    ...across('players', 'Player treble', 'daring', each(games, (x) => player(x) && x.p <= 0.78), 3),
  ]
}
