/**
 * The daily NBA and tennis run: reads the last days' results, marks our picks, learns from the marks, then saves the next picks.
 * `npm run sports` does both sports; `npm run sports -- nba` or `-- tennis` does one. Commit data/nba and data/tennis afterwards.
 * `npm run sports -- --list` only works saved games out again with SportyBet's lists, after `npm run sportybet-nba` or `npm run sportybet-tennis`, and uses no requests.
 * Safe to run again. Picks of a game that has not started are worked out anew each time, and stay as they are from two minutes before it starts.
 */
import { lessonFrom, type Counted, type Lessons } from '../src/lib/model/learn'
import { isOther, dayOf, OTHER_SPORTS, type OtherSport } from '../src/lib/sports/config'
import { combosFor } from '../src/lib/sports/combos'
import { requestsLeft } from '../src/lib/sports/feed'
import { settle, withGames } from '../src/lib/sports/history'
import { kindOf } from '../src/lib/sports/markets'
import { relist, type NbaListed } from '../src/lib/sports/nba/listed'
import { nbaGames, nbaResults, type Finals } from '../src/lib/sports/nba/run'
import { readJson, readLearned, readSlate, readSlateResults, slateDates, writeJson, writeSlate, writeSlateResults } from '../src/lib/sports/store'
import { relistTennis, type TennisListed } from '../src/lib/sports/tennis/listed'
import { tennisGames, tennisResults } from '../src/lib/sports/tennis/run'
import type { NbaState } from '../src/lib/sports/state'
import type { SavedGame } from '../src/lib/sports/types'
import { shiftDate } from '../src/lib/data/dates'

const now = new Date()
const KEEP_TRYING_DAYS = 14

/** Every day whose picks may still need marks, newest last. */
const recent = (sport: OtherSport) => slateDates(sport).filter((d) => d >= shiftDate(now.toISOString().slice(0, 10), -KEEP_TRYING_DAYS))

function openGames(sport: OtherSport): Set<number> {
  return new Set(recent(sport).flatMap((d) => { const done = readSlateResults(sport, d); return readSlate(sport, d)!.games.filter((g) => !done?.games[g.id]).map((g) => g.id) }))
}

function markAll(sport: OtherSport, { finals, off }: Finals) {
  for (const date of recent(sport)) {
    const day = readSlate(sport, date)!
    const results = readSlateResults(sport, date) ?? { date, games: {}, off: [] }
    const next = settle(day, results, finals, off)
    if (next) { writeSlateResults(sport, next); console.log(`${sport} ${date}: ${Object.keys(next.games).length} of ${day.games.length} have a result.`) }
  }
}

function study(sport: OtherSport): Lessons {
  const practice = readJson<{ matches: number; kinds: Record<string, Counted[]> }>(sport, 'practice.json') ?? { matches: 0, kinds: {} }
  const marked = slateDates(sport).flatMap((date) => {
    const results = readSlateResults(sport, date)
    return readSlate(sport, date)!.games.flatMap((g) => g.card.flatMap((c, i) => { const m = results?.games[g.id]?.marks[i]; return m === 'right' || m === 'wrong' ? [{ kind: kindOf(c), row: [c.raw ?? c.p, 1, Number(m === 'right')] as Counted }] : [] }))
  })
  const own = Map.groupBy(marked, (m) => m.kind)
  const lessons = Object.fromEntries([...new Set([...Object.keys(practice.kinds), ...own.keys()])].sort().map((k) => [k, lessonFrom([...(practice.kinds[k] ?? []), ...(own.get(k) ?? []).map((m) => m.row)])]))
  writeJson(sport, 'learned.json', `{ "practice": ${practice.matches}, "own": ${marked.length}, "lessons": {\n${Object.entries(lessons).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n} }\n`)
  return lessons
}

function save(sport: OtherSport, fresh: readonly SavedGame[], moved: ReadonlyMap<number, string>) {
  const dates = [...new Set([...fresh.map((g) => dayOf(sport, g.start)), ...recent(sport)])].sort()
  for (const date of dates) {
    const was = readSlate(sport, date) ?? { date, games: [], combos: [] }
    const off = readSlateResults(sport, date)?.off ?? []
    const next = withGames(sport, was, fresh, moved, now, (games) => combosFor(games.filter((g) => !off.includes(g.id))))
    if (next) { writeSlate(sport, next); console.log(`${sport} ${date}: ${next.games.length} games saved, ${next.combos.length} combinations.`) }
  }
}

async function run(sport: OtherSport) {
  const saved = new Map(recent(sport).flatMap((d) => readSlate(sport, d)!.games.map((g) => [g.id, g] as const)))
  const open = openGames(sport)
  if (sport === 'nba') {
    const day = await nbaResults(now, open)
    markAll(sport, day.results)
    save(sport, await nbaGames(day, now, study(sport), saved), day.results.moved)
  } else {
    const day = await tennisResults(now, open)
    markAll(sport, day.results)
    save(sport, await tennisGames(day, now, study(sport), saved), day.results.moved)
  }
  console.log(`${sport}: ${requestsLeft(sport)} requests left today.`)
}

const asked = process.argv.slice(2)
if (asked.includes('--list')) {
  const list = readJson<NbaListed>('nba', 'sportybet.json')
  const saved = recent('nba').flatMap((d) => readSlate('nba', d)!.games).filter((g) => Date.parse(g.start) > now.getTime())
  if (list) save('nba', relist(saved, readJson<NbaState>('nba', 'state.json')!, list, now, readLearned('nba').lessons), new Map())
  const tennis = readJson<TennisListed>('tennis', 'sportybet.json')
  const matches = recent('tennis').flatMap((d) => readSlate('tennis', d)!.games).filter((g) => Date.parse(g.start) > now.getTime())
  if (tennis) save('tennis', relistTennis(matches, tennis, now, readLearned('tennis').lessons), new Map())
  process.exit()
}
const unknown = asked.filter((x) => !isOther(x))
if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. Use nba, tennis or nothing.`)
// One sport failing must not stop the other.
for (const sport of OTHER_SPORTS) if (!asked.length || asked.includes(sport)) await run(sport).catch((error: unknown) => { console.error(sport, error); process.exitCode = 1 })
