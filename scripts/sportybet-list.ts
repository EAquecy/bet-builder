/**
 * Reads a full list of SportyBet's bets for a day's matches (a JSON file a user sent) and writes what the app needs from it to data/sportybet.json.
 * Run with `npm run sportybet -- <file> [more files]`. A file for several days needs the day too, as `-- 2027-01-02 <file>`. Matches already read for the same day stay in. Keep the file itself, and any price in it, out of the repository.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { LEAGUES } from '../src/lib/data/types'
import { publicSlate } from '../src/lib/data/public/client'
import { clubName, isKnownClub } from '../src/lib/data/public/clubs'
import { withOffer, type Offer, type OfferDay } from '../src/lib/data/public/offered'
import { PLAYER_LINES, type PlayerLineId } from '../src/lib/data/public/players'
import type { StatKey } from '../src/lib/data/public/team-stats'
import { findPlayer } from '../src/lib/data/names'
import { countGrid, probability, scoreGrid, type Event, type Grid } from '../src/lib/model/distributions'
import { buildLegs, countModel, matchStates } from '../src/lib/model/markets'
import { devigPower } from '../src/lib/quant/odds'
import { listedClub, onSportyBet } from '../src/lib/sportybet'

interface Listed { match: string; home: string; away: string; kickoff_utc: string; markets: { group: string; market: string; specifier: string | null; selections: { selection: string; odds: number; available: boolean }[] }[] }
const OUT = 'data/sportybet.json'
const DAY = /^\d{4}-\d\d-\d\d$/
const asked = process.argv.slice(2)
const files = asked.filter((x) => !DAY.test(x)).map((file) => JSON.parse(readFileSync(file, 'utf8')) as { date: string; odds_last_changed_utc: string; matches: Listed[] })
const date = asked.find((x) => DAY.test(x)) ?? files[0]?.date ?? ''
if (!DAY.test(date) || (!asked.includes(date) && files.some((l) => l.date !== date))) throw new Error('Give one or more files, all for the same day, or the day first and then the files.')
const lists = files.map((l) => ({ ...l, matches: l.matches.filter((m) => m.kickoff_utc.startsWith(date)) })).filter((l) => l.matches.length)
if (!lists.length) throw new Error(`No matches on ${date} in these files.`)

const logit = (p: number) => Math.log(p / (1 - p))
const round = (x: number) => Math.round(x * 1000) / 1000
type Target = [event: Event, p: number]

/** The two averages whose grid fits every fair price best. */
function fit(targets: readonly Target[], grid: (h: number, a: number) => Grid, start: [number, number]) {
  const miss = (h: number, a: number) => {
    const g = grid(h, a)
    return targets.reduce((sum, [event, p]) => sum + (logit(Math.min(0.999, Math.max(0.001, probability(g, event)))) - logit(p)) ** 2, 0)
  }
  let [h, a] = start
  let best = miss(h, a)
  for (let step = 0.2; step > 0.002; ) {
    const near = [[1 + step, 1], [1 - step, 1], [1, 1 + step], [1, 1 - step]].map(([x, y]) => [h * x!, a * y!] as const)
    const next = near.map(([x, y]) => ({ x, y, m: miss(x, y) })).sort((x, y) => x.m - y.m)[0]!
    if (next.m < best) [h, a, best] = [next.x, next.y, next.m]
    else step /= 2
  }
  return { home: h, away: a, error: Math.sqrt(best / targets.length) }
}

type Markets = Map<string, Map<string, { odds: number; available: boolean }>>
/** Several lines share one market name, so their options go together. The handicap markets also carry the line in the name. */
function index(m: Listed): Markets {
  const out: Markets = new Map()
  for (const { market, selections } of m.markets) {
    const name = market.trim().replace(/^((?:.* )?Handicap) [-\d.]+$/, '$1')
    const at = out.get(name) ?? new Map()
    out.set(name, at)
    for (const s of selections) at.set(s.selection.replace(/([+-]\d)\.0\)/, '$1)'), s)
  }
  return out
}

function twoWay(markets: Markets, name: string, value: (h: number, a: number) => number): Target[] {
  const at = markets.get(name)
  if (!at) return []
  return [...at].flatMap(([option, over]): Target[] => {
    const line = /^Over (\d+\.5)$/.exec(option)?.[1]
    const under = line && at.get(`Under ${line}`)
    return under && over.available && under.available ? [[(h, a) => value(h, a) > Number(line), devigPower([over.odds, under.odds]).p[0]!]] : []
  })
}
/** Half-goal handicaps, which say who is stronger when a one-sided match has no bet on the winner. */
function handicaps(markets: Markets): Target[] {
  const at = markets.get('Asian Handicap')
  return [...(at ?? [])].flatMap(([option, home]): Target[] => {
    const by = /^Home \(([+-]\d+\.5)\)$/.exec(option)?.[1]
    const away = by && at!.get(`Away (${by.startsWith('-') ? '+' : '-'}${by.slice(1)})`)
    return away && home.available && away.available ? [[(h, a) => h - a + Number(by) > 0, devigPower([home.odds, away.odds]).p[0]!]] : []
  })
}
function several(markets: Markets, name: string, options: [string, Event][]): Target[] {
  const quotes = options.map(([o]) => markets.get(name)?.get(o))
  if (!quotes.every((q) => q?.available)) return []
  const fair = devigPower(quotes.map((q) => q!.odds)).p
  return options.map(([, event], i) => [event, fair[i]!])
}
const SIDES: [string, Event][] = [['Home', (h, a) => h > a], ['Draw', (h, a) => h === a], ['Away', (h, a) => h < a]]

const both = (h: number, a: number) => h + a
const STAT_MARKETS: [StatKey, total: string, home: string, away: string, most: string][] = [
  ['corners', 'Corners - Over/Under', 'Home Team Total Corners', 'Away Team Total Corners', 'Corners - 1X2'],
  ['cards', 'Bookings - Over/Under', 'Home Team Total Bookings', 'Away Team Total Bookings', 'Bookings 1X2'],
  ...(['Shots', 'Shots on Target', 'Offsides'] as const).map((n) => [({ Shots: 'shots', 'Shots on Target': 'shotsOnTarget', Offsides: 'offsides' } as const)[n], `${n} Over/Under`, `Home Team ${n} Over/Under`, `Away Team ${n} Over/Under`, `${n} 1X2`] as [StatKey, string, string, string, string]),
]

const PLAYER_MARKETS: Record<string, string> = { goals: 'Player goals (incl. overtime)', involved: 'To Score or Assist', assists: 'Player assists (incl. Overtime)', shots: 'Player shots (incl. overtime)', onTarget: 'Player shots on goal (incl. overtime)', fouls: 'Player Fouls', cards: 'Player to be carded (incl. overtime)' }
/** "Grealish, Jack (Everton) 1+" and "Jack Grealish (Everton) 1+" both give the player, the club and the number. */
function person(option: string) {
  const [, raw, club, from = '1'] = /^(.*) \(([^)]*)\)(?: (\d+)\+)?$/.exec(option) ?? []
  return raw ? { name: raw.includes(', ') ? raw.split(', ').reverse().join(' ') : raw, club: club!, from: Number(from) } : null
}

/** Most player bets are priced one way only. "To score" and "not to score" are both priced, so they show how much to take off. */
function playerPower(markets: Markets): number {
  const nots = [...(markets.get('Player Not to Score') ?? [])].flatMap(([o, q]) => { const p = person(o); return p && q.available ? [{ ...p, odds: q.odds }] : [] })
  const powers = [...(markets.get('Anytime Goalscorer') ?? [])].flatMap(([o, q]) => {
    const p = person(o)
    const not = p && q.available && q.odds < 6 ? findPlayer(p.name, nots, (x) => [x.name]) : null
    return not ? [devigPower([q.odds, not.odds]).k] : []
  }).sort((a, b) => a - b)
  return powers[Math.floor(powers.length / 2)] ?? 1.15
}

const before = JSON.parse(readFileSync(OUT, 'utf8')) as OfferDay
// A list can arrive the evening before.
const slate = (await publicSlate('UTC', new Date(), Math.round((Date.parse(date) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000), false)).matches
const day: OfferDay = { date, checkedAt: lists.map((l) => l.odds_last_changed_utc).sort().at(-1)!, matches: before.date === date ? before.matches : {} }
for (const m of lists.flatMap((l) => l.matches)) {
  const match = slate.find((x) => LEAGUES.some(({ id }) => id === x.league && isKnownClub(id, m.home) && clubName(id, m.home) === x.home.name && clubName(id, m.away) === x.away.name))
  if (!match) { console.warn('Not found among that day’s matches:', m.match); continue }
  const markets = index(m)
  const goals = fit([
    ...several(markets, '1X2', SIDES), ...(markets.has('1X2') ? [] : handicaps(markets)), ...twoWay(markets, 'Over/Under', both), ...twoWay(markets, `${listedClub(match.home.short)} Over/Under`, (h) => h), ...twoWay(markets, `${listedClub(match.away.short)} Over/Under`, (_, a) => a),
    ...several(markets, 'GG/NG', [['Yes', (h, a) => h > 0 && a > 0], ['No', (h, a) => h === 0 || a === 0]]),
  ], scoreGrid, [1.4, 1.2])
  const report = [`goals ${goals.home.toFixed(2)} ${goals.away.toFixed(2)} (off by ${goals.error.toFixed(2)})`]
  const stats: Offer['stats'] = {}
  for (const [key, total, home, away, most] of STAT_MARKETS) {
    const own = match.stats?.[key]
    if (!own) continue
    const targets = [...twoWay(markets, total, both), ...twoWay(markets, home, (h) => h), ...twoWay(markets, away, (_, a) => a), ...several(markets, most, SIDES)]
    if (targets.length < 4) continue
    const found = fit(targets, (h, a) => countGrid(h, a, own.spread), [own.home, own.away])
    stats[key] = { home: round(found.home), away: round(found.away) }
    report.push(`${key} ${found.home.toFixed(2)} ${found.away.toFixed(2)} against our ${own.home.toFixed(2)} ${own.away.toFixed(2)} (off by ${found.error.toFixed(2)})`)
  }

  const power = playerPower(markets)
  const players: Offer['players'] = {}
  const picks = new Set<string>()
  // Smaller leagues have no "Player goals", only "Anytime Goalscorer", which is the same bet for one goal.
  const scorer = markets.has(PLAYER_MARKETS.goals!) ? undefined : 'Anytime Goalscorer'
  for (const team of [match.home, match.away]) for (const form of team.players ?? [])
    for (const { id, key, from } of PLAYER_LINES) {
      const options = [...(markets.get(key === 'goals' && scorer ? scorer : PLAYER_MARKETS[key]!) ?? [])].flatMap(([o, q]) => { const p = person(o); return p && p.from === from && clubName(match.league, p.club) === team.name ? [{ ...p, ...q }] : [] })
      const at = findPlayer(form.name, options, (x) => [x.name])
      if (!at?.available) continue
      picks.add(`player:${team.short}:${form.name}:${id}`)
      const line: Partial<Record<PlayerLineId, number>> = (players[`${team.short}:${form.name}`] ??= {})
      line[id] = round((1 / at.odds) ** power)
    }

  const offer: Offer = { kickoff: match.kickoff, goals: { home: round(goals.home), away: round(goals.away) }, stats, picks: [], players, ...(scorer ? { scorer } : {}) }
  const unknown = new Map<string, string>()
  const seen = withOffer(match, { ...day, matches: { [match.id]: offer } })
  // Lines for one side follow its average, so a few averages around today's are tried, in case the forecast moves before kickoff.
  for (const shift of [-2, -1, 0, 1, 2]) {
    const counts = Object.fromEntries(Object.entries(seen.stats ?? {}).map(([k, f]) => [k, countModel({ ...f, home: Math.max(0.5, f.home + shift), away: Math.max(0.5, f.away + shift) })]))
    for (const leg of buildLegs({ home: match.home.short, away: match.away.short, states: matchStates(scoreGrid(1.4, 1.2)), market: null, counts, marketCorners: null, odds: null })) {
      const path = onSportyBet(leg.id, match.home.short, match.away.short)?.path
      if (!path) continue
      const [market, option] = [path.at(-2)!, path.at(-1)!.replace(/ \((?![+-]).*\)$/, '')]
      const at = markets.get(market)
      const keeper = leg.group === 'saves' ? /(\d+)\+$/.exec(option)?.[1] : undefined
      const side = leg.id.startsWith(`saves:${match.home.short}`) ? match.home : match.away
      const quote = keeper ? [...(at ?? [])].flatMap(([o, q]) => { const p = person(o); return p && q.available && p.from === Number(keeper) && clubName(match.league, p.club) === side.name ? [q] : [] })[0] : at?.get(option)
      if (quote?.available) picks.add(leg.id)
      else if (!at) unknown.set(market, 'no such market')
      else if (!quote && !/[\d.]/.test(option)) unknown.set(`${market}: ${option}`, 'no such option')
    }
  }
  offer.picks = [...picks].sort()
  day.matches[match.id] = offer
  console.log(`${m.match}: ${picks.size} of our picks are offered, player margin power ${power.toFixed(2)}\n  ${report.join('\n  ')}`)
  for (const [what, why] of unknown) console.warn('  ', what, '-', why)
}
writeFileSync(OUT, `${JSON.stringify(day)}\n`)
