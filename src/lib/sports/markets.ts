/** Every bet the app works out for a game, how each is settled, and which twelve go on the card. */
import type { Mark } from '../history/types'
import { adjust, type Lessons } from '../model/learn'
import { nowNamed } from './meaning'
import { simulateNba } from './nba/model'
import { random } from './random'
import { simulateTennis } from './tennis/model'
import type { GameModel, Outcome, Pair, PlayerMeans, PlayerStat, Side, SportPick } from './types'

export const CARD = 12
/** The first four are what most people look for. */
export const LEADS = 4

const sum = (x: Pair) => x[0] + x[1]
const add = (xs: readonly Pair[]): Pair => xs.reduce((a, x): Pair => [a[0] + x[0], a[1] + x[1]], [0, 0] as Pair)

const both = (a: boolean | null, b: boolean | null) => (a === null || b === null ? null : a && b)

type Test = (o: Outcome) => boolean | null
const tests = new Map<string, Test>()

/** Whether a bet lands. Null when this outcome does not say, for example when a player did not play. */
export function lands(id: string, o: Outcome): boolean | null {
  return testOf(id)(o)
}
/** Ids are read once, because each bet is checked against thousands of simulated games. */
function testOf(id: string): Test {
  const test = tests.get(id) ?? readTest(id)
  tests.set(id, test)
  return test
}

function readTest(id: string): Test {
  if (id.includes('&')) { const all = id.split('&').map(readTest); return (o) => all.map((t) => t(o)).reduce(both, true) }
  const [kind, a = '', b = '', c = ''] = id.split(':')
  const i = Number(a) as 0 | 1
  const lead = (x: Pair, k = i) => x[k] - x[1 - k]!
  const by = Number(b)
  const over = (text: string) => { const [up, at] = [text[0] === 'o', Number(text.slice(1))]; return (n: number) => (up ? n > at : n < at) }
  const [la, lb] = [over(a), over(b)]
  /** For bets on part of a game, which need the score by quarter or set. */
  const inParts = (get: (parts: readonly Pair[]) => boolean | null): Test => (o) => (o.parts?.length ? get(o.parts) : null)
  switch (kind) {
    case 'win': return (o) => lead(o.score) > 0
    case 'hcp': case 'sethcp': return (o) => lead(o.score) + by > 0
    case 'total': case 'sets': return (o) => la(sum(o.score))
    case 'team': return (o) => lb(o.score[i])
    case 'player': { const lc = over(c); return (o) => { const did = o.players[Number(a)]; return did && did.min > 0 ? lc(did[b as PlayerStat]) : null } }
    case 'half': return inParts((x) => la(sum(x[0]!) + sum(x[1]!)))
    case 'halfhcp': return inParts((x) => lead(x[0]!) + lead(x[1]!) + by > 0)
    case 'quarter': case 'setgames': return inParts((x) => la(sum(x[0]!)))
    case 'quarterhcp': case 'set1hcp': return inParts((x) => lead(x[0]!) + by > 0)
    case 'games': return inParts((x) => la(sum(add(x))))
    case 'own': return inParts((x) => lb(add(x)[i]))
    case 'gamehcp': return inParts((x) => lead(add(x)) + by > 0)
    case 'set': return inParts((x) => { const s = x[i - 1]; return s ? lead(s, by as 0 | 1) > 0 : null })
    case 'nil': return inParts((x) => x.some((s) => Math.min(...s) === 0) === (a === 'yes'))
    case 'tiebreak': return inParts((x) => x.some((s) => sum(s) === 13) === (a === 'yes'))
    default: return () => null
  }
}

export const mark = (id: string, o: Outcome, stopped = false): Mark => { const x = stopped ? null : lands(id, o); return x === null ? 'void' : x ? 'right' : 'wrong' }

/** Plays a game many times. The same model and count always give the same games. */
export function play(model: GameModel, n: number): Outcome[] {
  const r = random(20261230)
  return Array.from({ length: n }, () => (model.sport === 'nba' ? simulateNba(model, r) : simulateTennis(model, r)))
}

interface Bet { id: string; event: string; option: string; label: string; group: string; why?: string }
interface Priced extends Bet { p: number; raw: number; usual: number }

export const STAT_WORDS: Record<PlayerStat, [event: string, one: string, many: string]> = {
  pts: ['Player points (incl. overtime)', 'point', 'points'], reb: ['Player rebounds (incl. overtime)', 'rebound', 'rebounds'], ast: ['Player assists (incl. Overtime)', 'assist', 'assists'], th: ['Player 3-point field goals (incl. overtime)', '3-pointer', '3-pointers'],
}
const signed = (x: number) => (x > 0 ? `+${x}` : `−${Math.abs(x)}`)
/** As SportyBet writes it, such as "Home (-5.5)". */
const spread = (side: 0 | 1, x: number) => `${side ? 'Away' : 'Home'} (${x > 0 ? '+' : ''}${x})`
const lines = (from: number, to: number, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)
const near = (x: number) => Math.floor(x) + 0.5
const ou = (id: string, group: string, event: string, at: number, name: (side: 'Over' | 'Under', at: number) => string, why?: string): Bet[] =>
  (['Over', 'Under'] as const).map((s) => ({ id: `${id}${s === 'Over' ? 'o' : 'u'}${at}`, group, event, option: `${s} ${at}`, label: name(s, at), ...(why && { why }) }))

/** Players worth a bet: those who play a real part and do enough of it to have a line. */
const FLOOR: Record<PlayerStat, number> = { pts: 9, reb: 4.5, ast: 3.5, th: 1.6 }

function nbaBets(model: Extract<GameModel, { sport: 'nba' }>, sides: readonly [Side, Side]): Bet[] {
  const [h, a] = model.points
  const total = near(h + a)
  const both = [0, 1] as const
  return [
    ...both.map((i) => ({ id: `win:${i}`, group: 'win', event: 'Winner (incl. overtime)', option: i ? 'Away' : 'Home', label: `${sides[i].short} win` })),
    ...both.flatMap((i) => lines(-24.5, 24.5).filter((x) => Math.abs(x) > 1).map((x) => ({ id: `hcp:${i}:${x}`, group: 'hcp', event: 'Handicap (incl. overtime)', option: spread(i, x), label: `${sides[i].short} ${signed(x)}` }))),
    ...lines(total - 16, total + 16).flatMap((x) => ou('total:', 'total', 'Over/Under (incl. overtime)', x, (s, at) => `${s} ${at} points`)),
    ...both.flatMap((i) => lines(near(model.points[i]) - 12, near(model.points[i]) + 12).flatMap((x) => ou(`team:${i}:`, `team${i}`, `${i ? 'Away' : 'Home'} Team Over/Under (incl. overtime)`, x, (s, at) => `${sides[i].short} ${s.toLowerCase()} ${at} points`))),
    ...lines(near((h + a) / 2) - 10, near((h + a) / 2) + 10).flatMap((x) => ou('half:', 'half', '1st Half - Over/Under', x, (s, at) => `1st half ${s.toLowerCase()} ${at} points`)),
    ...both.flatMap((i) => lines(-12.5, 12.5).filter((x) => Math.abs(x) >= 0.5).map((x) => ({ id: `halfhcp:${i}:${x}`, group: 'halfhcp', event: '1st Half - Asian Handicap', option: spread(i, x), label: `${sides[i].short} ${signed(x)} in the 1st half` }))),
    ...lines(near((h + a) / 4) - 8, near((h + a) / 4) + 8).flatMap((x) => ou('quarter:', 'quarter', '1st quarter - Over/Under', x, (s, at) => `1st quarter ${s.toLowerCase()} ${at} points`)),
    ...both.flatMap((i) => lines(-6.5, 6.5).map((x) => ({ id: `quarterhcp:${i}:${x}`, group: 'quarterhcp', event: '1st quarter - handicap', option: spread(i, x), label: `${sides[i].short} ${signed(x)} in the 1st quarter` }))),
    ...model.players.flatMap((p) => (Object.keys(FLOOR) as PlayerStat[]).filter((k) => p[k] >= FLOOR[k]).flatMap((k) => {
      const [event, , many] = STAT_WORDS[k]
      const why = `${p.name} averages ${(p.own ?? p)[k].toFixed(1)} ${many} in ${p.min.toFixed(0)} minutes, recent games counting most.${p.own ? ' What SportyBet expects tonight counts more in our chance.' : ''}`
      // Player lines are only sold as overs in most builders.
      return lines(Math.max(0.5, near(p[k] * 0.45)), near(Math.max(p[k], p.own?.[k] ?? 0))).map((x): Bet => ({ id: `player:${p.id}:${k}:o${x}`, group: `${k}:${p.id}`, event, option: `${p.name} ${Math.ceil(x)}+`, label: `${p.name} ${Math.ceil(x)}+ ${Math.ceil(x) === 1 ? STAT_WORDS[k][1] : many}`, why }))
    })),
  ]
}

function tennisBets(model: Extract<GameModel, { sport: 'tennis' }>, sides: readonly [Side, Side]): Bet[] {
  const five = model.bestOf === 5
  const both = [0, 1] as const
  const middle = five ? 38.5 : 22.5
  const span = five ? 9 : 5
  const own = five ? 18.5 : 11.5
  return [
    ...both.map((i) => ({ id: `win:${i}`, group: 'win', event: 'Winner', option: i ? 'Away' : 'Home', label: `${sides[i].short} wins` })),
    ...lines(middle - span, middle + span).flatMap((x) => ou('games:', 'games', 'Total games', x, (s, at) => `${s} ${at} games`)),
    ...both.map((i) => ({ id: `set:1:${i}`, group: 'set1', event: '1st set - winner', option: i ? 'Away' : 'Home', label: `${sides[i].short} wins the 1st set` })),
    ...both.map((i) => ({ id: `set:2:${i}`, group: 'set2', event: '2nd set - winner', option: i ? 'Away' : 'Home', label: `${sides[i].short} wins the 2nd set` })),
    ...both.flatMap((i) => lines(five ? -9.5 : -6.5, five ? 9.5 : 6.5).filter((x) => Math.abs(x) > 1).map((x) => ({ id: `gamehcp:${i}:${x}`, group: 'gamehcp', event: 'Game handicap', option: spread(i, x), label: `${sides[i].short} ${signed(x)} games` }))),
    ...both.flatMap((i) => (five ? [-2.5, -1.5, 1.5, 2.5] : [-1.5, 1.5]).map((x) => ({
      id: `sethcp:${i}:${x}`, group: 'sethcp', event: 'Set handicap', option: spread(i, x),
      label: x === (five ? 2.5 : 1.5) ? `${sides[i].short} wins a set` : x === (five ? -2.5 : -1.5) ? `${sides[i].short} wins in straight sets` : `${sides[i].short} ${signed(x)} sets`,
    }))),
    ...(five ? [3.5, 4.5] : [2.5]).flatMap((x) => ou('sets:', 'sets', 'Total sets', x, (s, at) => `${s} ${at} sets`)),
    ...both.flatMap((i) => lines(own - 5, own + 5).flatMap((x) => ou(`own:${i}:`, `own${i}`, 'Player total games', x, (s, at) => `${sides[i].short} ${s.toLowerCase()} ${at} games`))),
    ...[8.5, 9.5, 10.5].flatMap((x) => ou('setgames:', 'setgames', '1st set - total games', x, (s, at) => `1st set ${s.toLowerCase()} ${at} games`)),
    ...both.flatMap((i) => lines(-3.5, 3.5).map((x) => ({ id: `set1hcp:${i}:${x}`, group: 'set1hcp', event: '1st set - game handicap', option: spread(i, x), label: `${sides[i].short} ${signed(x)} games in the 1st set` }))),
    ...both.map((i) => ({ id: `set:1:${i}&win:${i}`, group: 'double', event: 'Double result (1st set/match)', option: i ? 'Away/Away' : 'Home/Home', label: `${sides[i].short} wins the 1st set & the match` })),
    ...(['yes', 'no'] as const).map((x) => ({ id: `nil:${x}`, group: 'nil', event: 'Any set to nil', option: x === 'yes' ? 'Yes' : 'No', label: x === 'yes' ? 'A set ends 6–0' : 'No set ends 6–0' })),
    ...both.flatMap((i) => lines(middle - span + 1, middle + span - 1).flatMap((x) => ou(`win:${i}&games:`, 'wingames', 'Winner & total', x, (s, at) => `${sides[i].short} wins & ${s.toLowerCase()} ${at} games`).map((b) => ({ ...b, option: `${i ? 'Away' : 'Home'} & ${b.option.toLowerCase()}` })))),
  ]
}

const PLAYS = 24_000
/** The same bet in a game between two equal sides, to see what sets this one apart. */
const neutral = new Map<string, Outcome[]>()
function usualGames(model: GameModel): Outcome[] {
  const plain: GameModel = model.sport === 'nba' ? { sport: 'nba', points: [114, 114], players: [] } : { ...model, gap: 0 }
  const key = JSON.stringify(plain)
  const found = neutral.get(key) ?? play(plain, 6000)
  neutral.set(key, found)
  return found
}

const share = (id: string, games: readonly Outcome[]) => {
  let [n, yes] = [0, 0]
  const test = testOf(id)
  for (const o of games) { const x = test(o); if (x !== null) { n++; if (x) yes++ } }
  return n ? yes / n : 0
}
/** Overs and unders miss in opposite directions, so the app learns about them apart. */
export const kindOf = (pick: Pick<SportPick, 'event' | 'option'>) => {
  const side = /(?:^|& )(over|under) /i.exec(pick.option)?.[1]
  return `${nowNamed(pick.event)}${side ? `: ${side.toLowerCase() === 'over' ? 'Over' : 'Under'}` : ''}`
}

const logit = (p: number) => Math.log(p / (1 - p))

/** The likeliest chance a card shows. Beyond this a bet pays next to nothing. */
const TOP = 0.95

export interface Drawn { card: SportPick[]; more: SportPick[] }

/** Works out every bet for a game and picks the card. With `offered`, only bets on that list are used, unless it has nothing on the winner or is too short for a card. */
export function drawCard(model: GameModel, sides: readonly [Side, Side], prices: ReadonlyMap<string, number>, lessons: Lessons, offered: ReadonlySet<string> | null = null, count = PLAYS): Drawn {
  const games = play(model, count)
  const usual = usualGames(model)
  const every = model.sport === 'nba' ? nbaBets(model, sides) : tennisBets(model, sides)
  // SportyBet adds the players' bets late, so a list without any says nothing about them.
  const early = offered && ![...offered].some((id) => id.startsWith('player'))
  const all = every.filter((b) => !offered || offered.has(b.id) || (early && b.id.startsWith('player'))).map((b): Priced => {
    const raw = share(b.id, games)
    return { ...b, raw, p: raw > 0 && raw < 1 ? adjust(raw, kindOf(b), lessons) : raw, usual: b.id.startsWith('player') ? 0.5 : share(b.id, usual) }
  })
  const groups = Map.groupBy(all, (b) => b.group)
  const card: Priced[] = []
  /** The bet of a group whose chance is nearest to the target. */
  const nearest = (group: string, target: number, test: (b: Priced) => boolean = () => true) =>
    (groups.get(group) ?? []).filter((b) => b.p <= TOP && test(b)).toSorted((x, y) => Math.abs(x.p - target) - Math.abs(y.p - target))[0]
  const put = (b: Priced | undefined) => { if (b && card.length < CARD && !card.some((c) => c.id === b.id)) card.push(b) }
  const favorite = share('win:0', games) >= 0.5 ? 0 : 1

  put((groups.get('win') ?? []).toSorted((x, y) => y.p - x.p)[0])
  if (model.sport === 'nba') {
    put(nearest('total', 0.7))
    put(nearest(`team${favorite}`, 0.8, (b) => b.option.startsWith('Over')))
    put(nearest('hcp', 0.88, (b) => b.id.startsWith(`hcp:${favorite}:`)))
    // Players next: the leading scorers, then whoever stands out for something else, at most two bets each.
    const stars = model.players.toSorted((x, y) => y.pts - x.pts)
    const wanted: [PlayerMeans | undefined, PlayerStat, number][] = [
      [stars.find((p) => p.side === 0), 'pts', 0.8], [stars.find((p) => p.side === 1), 'pts', 0.7],
      [top(model.players, 'reb'), 'reb', 0.88], [top(model.players, 'ast'), 'ast', 0.8], [top(model.players, 'th'), 'th', 0.75],
    ]
    for (const [p, key, target] of wanted) if (p) put(nearest(`${key}:${p.id}`, target, (b) => b.p >= 0.5))
  } else {
    put(nearest('games', 0.7))
    put((groups.get('set1') ?? []).toSorted((x, y) => y.p - x.p)[0])
    put(nearest('gamehcp', 0.8, (b) => b.id.startsWith(`gamehcp:${favorite}:`)))
  }
  // The rest are the bets this game makes likelier than an even one would, one of each kind, at different levels of risk.
  const targets = [0.88, 0.8, 0.72]
  const left = [...groups.keys()].filter((g) => !card.some((c) => c.group === g) && !g.includes(':') && !['win', 'hcp', 'total'].includes(g))
  const rest = left.flatMap((g, i) => {
    const b = nearest(g, targets[i % 3]!, (x) => x.p >= 0.55)
    return b ? [{ b, lift: logit(Math.min(0.98, b.p)) - logit(Math.max(0.02, Math.min(0.98, b.usual))) }] : []
  }).toSorted((x, y) => y.lift - x.lift)
  for (const { b } of rest) put(b)
  // Short of twelve, a second line of a kind already there fills up, far enough from the first to say something else.
  for (const g of groups.keys()) for (const t of [0.9, 0.62]) if (card.length < CARD && !g.startsWith('win')) put(nearest(g, t, (x) => x.p >= 0.55 && !card.some((c) => c.group === g && (Math.abs(c.p - x.p) < 0.12))))
  // A close match has few offered lines that are likely. Then the best of what is left follows, still better than even.
  if (offered) for (const b of all.filter((x) => x.group !== 'win' && x.p >= 0.5 && x.p <= TOP).toSorted((x, y) => y.p - x.p)) if (!card.some((c) => c.group === b.group && Math.abs(c.p - b.p) < 0.03)) put(b)
  if (offered && (card.length < CARD || card[0]!.group !== 'win')) return drawCard(model, sides, prices, lessons, null, count)
  const out = ({ id, event, option, label, p, raw, why }: Priced): SportPick => ({
    id, event, option, label, p: Math.round(p * 1e4) / 1e4, ...(Math.abs(p - raw) > 5e-5 && { raw: Math.round(raw * 1e4) / 1e4 }), ...(prices.has(id) && { odds: prices.get(id)! }), ...(why && { why }),
  })
  // For the Analysis: the even line of each kind that is not on the card, and a second one that is likelier.
  const more = [...groups.keys()].flatMap((g) => [0.55, 0.75].flatMap((t) => { const b = nearest(g, t, (x) => x.p >= 0.3); return b && !card.some((c) => c.id === b.id) ? [b] : [] }))
  return { card: card.map(out), more: [...new Map(more.map((b) => [b.id, b])).values()].map(out) }
}

const top = (players: readonly PlayerMeans[], key: PlayerStat) => players.toSorted((x, y) => y[key] - x[key])[0]
