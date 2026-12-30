/**
 * Marks earlier predictions against the results, learns from the marks, then saves today's predictions before kickoff.
 * Run with `npm run predictions`, then commit data/picks, data/results and data/learned.json. Safe to run again: saved predictions stay as they are.
 * After a change to the app, `npm run predictions -- --renew` saves today's matches again in each league whose first game is still well before kickoff.
 * `npm run predictions -- --lineups` works a match's saved picks out again once its lineups are announced, until it kicks off. A match is only updated once. With SLATE_URL it reads the matches from the live app, which needs no key.
 * `npm run predictions -- --results` only marks results and learns (from data/scores too, where scores confirmed in two news reports can be entered before the feeds have them), so that today's predictions can wait for the morning's team news.
 */
import { LEAGUES, type LeagueId, type SlateResponse } from '../src/lib/data/types'
import { csvSeasons } from '../src/lib/data/public/build'
import { CSV, FOLDERS, MATCHDAY, bsdDays, bsdMatch, findEvent, load, publicSlate } from '../src/lib/data/public/client'
import { bsdFinal, bsdPlayers, type BsdEvent } from '../src/lib/data/public/bsd'
import { DIVISION_CODES, matchdayPlayers } from '../src/lib/data/public/records'
import { shiftDate } from '../src/lib/data/dates'
import { bsdRow, confirmedRows, finalRows, findFinal, fromLineups, pickedPlayers, savePrediction, settle } from '../src/lib/history/settle'
import type { MatchResult, SavedMatch } from '../src/lib/history/types'
import { extraPicks, withCombos } from '../src/lib/history/combos'
import { learn, setLessons } from '../src/lib/model/learn'
import { markedPicks, readPractice, writeLearned } from '../src/lib/history/lessons'
import { pickDates, readConfirmed, readPicks, readResults, writePicks, writeResults } from '../src/lib/history/store'

const now = new Date()
const today = now.toISOString().slice(0, 10)
/** Matches are over by then, even with a long stoppage. */
const FULL_TIME = 2.5 * 3_600_000
const KEEP_TRYING_DAYS = 14
const renew = process.argv.includes('--renew')
/** Leaves time to publish the new picks before the match starts. */
const RENEW_BEFORE = 10 * 60_000

async function save() {
  const slate = await publicSlate('UTC', now)
  if (slate.mode !== 'public') throw new Error('Only real matches are saved.')
  for (const w of slate.warnings) console.warn('Warning:', w)
  const day = readPicks(today) ?? { date: today, matches: [] }
  // Once a league's first game is close, its long slip on the Bet Builder page may be in use, so the whole league stays as it is.
  const begun = new Set(day.matches.filter((m) => Date.parse(m.kickoff) - RENEW_BEFORE <= now.getTime()).map((m) => m.league))
  const kept = day.matches.filter((m) => !renew || begun.has(m.league) || !slate.matches.some((x) => x.id === m.id))
  const known = new Set(kept.map((m) => m.id))
  const fresh = slate.matches.filter((m) => !known.has(m.id) && Date.parse(m.kickoff) > now.getTime()).map((m) => savePrediction(m, now))
  if (fresh.length || !day.combos) writePicks(withCombos({ ...day, matches: [...kept, ...fresh].sort((a, b) => a.kickoff.localeCompare(b.kickoff)) }, slate.matches, now))
  const late = slate.matches.filter((m) => !known.has(m.id) && Date.parse(m.kickoff) <= now.getTime()).length
  console.log(`${today}: saved ${fresh.length} matches, ${known.size} were already saved, ${late} had kicked off and were left out.`)
}

/** Picks from the real lineups. Those of matches in play stay as they are. */
async function update() {
  const day = readPicks(today)
  if (!day) return console.log('No picks are saved for today.')
  const url = process.env.SLATE_URL
  const slate = url ? ((await (await fetch(url, { signal: AbortSignal.timeout(60_000) })).json()) as SlateResponse) : await publicSlate('UTC', now)
  if (slate.mode !== 'public') throw new Error('Only real matches are saved.')
  // Reading the matches takes a while, so the clock is read again. The last two minutes are left for publishing.
  const at = new Date()
  const changed: string[] = []
  const matches = day.matches.map((m) => {
    const match = slate.matches.find((x) => x.id === m.id)
    const next = match && Date.parse(m.kickoff) - at.getTime() > 120_000 && fromLineups(m, match, at)
    if (!next) return m
    const swaps = next.card.filter((c) => !m.card.some((x) => x.id === c.id)).map((c) => c.label)
    changed.push(`${m.home} v ${m.away}: ${swaps.length ? `new ${swaps.join(', ')}` : 'same picks'}`)
    return next
  })
  // The combinations are worked out again each time, because the real lineups change the cards they are made from.
  writePicks(withCombos({ ...day, matches }, slate.matches, at))
  console.log(changed.length ? changed.join('\n') : 'No new lineups.')
}

async function text(url: string) {
  try {
    return await (await load(url)).text()
  } catch (error) {
    console.warn('Skipped', url, error instanceof Error ? error.message : error)
    return ''
  }
}

/** The match as Bzzoiro has it. Its figures are complete soon after full time, hours before the other sources. */
async function fromBsd(m: SavedMatch, events: readonly BsdEvent[], extra: readonly string[]) {
  const event = findEvent(events, { ...m, home: { name: m.home }, away: { name: m.away } })
  if (event?.state !== 'finished' || !event.score) return null
  try {
    const files = await bsdMatch(event.event)
    const side = (team: string) => ({ team, names: pickedPlayers(m, team, extra) })
    return { row: bsdRow(event, event.score, bsdFinal(files, event.score)), players: bsdPlayers(files, m.kickoff.slice(0, 10), { home: side(m.home), away: side(m.away) }) }
  } catch (error) {
    console.warn('Skipped', m.id, 'at Bzzoiro:', error instanceof Error ? error.message : error)
    return null
  }
}

async function mark() {
  const open = pickDates().filter((d) => d >= shiftDate(today, -KEEP_TRYING_DAYS)).flatMap((date) => {
    const results = readResults(date) ?? { date, matches: {} }
    const confirmed = readConfirmed(date)
    const postponed = Object.keys(confirmed?.postponed ?? {})
    if (postponed.length) results.postponed = postponed
    const day = readPicks(date)!
    const done = (r?: MatchResult) => r !== undefined && r.marks.every(Boolean) && Object.values(r.extra ?? {}).every(Boolean)
    const matches = day.matches.filter((m) => !postponed.includes(m.id) && Date.parse(m.kickoff) + FULL_TIME < now.getTime() && !done(results.matches[m.id]))
    return matches.length ? [{ day, results, matches, confirmed: confirmedRows(matches, confirmed) }] : []
  })
  const leagues = new Set(open.flatMap((d) => d.matches.map((m) => m.league)))
  const sources = new Map<LeagueId, { rows: ReturnType<typeof finalRows>; players: ReturnType<typeof matchdayPlayers> }>()
  const season = csvSeasons(today).at(-1)!
  for (const { id } of LEAGUES) {
    if (!leagues.has(id)) continue
    const folder = `${MATCHDAY}/${FOLDERS[id]}`
    const [csv, matchday, goals, players] = await Promise.all([
      DIVISION_CODES[id] ? text(`${CSV}/mmz4281/${season}/${DIVISION_CODES[id]}.csv`) : '', text(`${folder}/results_${season}.csv`), id === 'cymru' ? '' : text(`${folder}/goals_${season}.csv`), id === 'cymru' ? '' : text(`${folder}/players_${season}.csv`),
    ])
    sources.set(id, { rows: [...finalRows(id, csv, 'csv'), ...finalRows(id, matchday, 'matchday', goals)], players: matchdayPlayers(id, players) })
  }
  for (const { day, results, matches, confirmed } of open) {
    const events = (await bsdDays(results.date, shiftDate(results.date, 1))) ?? []
    let found = 0
    for (const m of matches) {
      const { rows, players } = sources.get(m.league)!
      const extra = extraPicks(day, m.id)
      const bsd = await fromBsd(m, events, extra)
      const final = findFinal(m, [...rows, ...(bsd ? [bsd.row] : []), ...confirmed])
      if (!final) continue
      // The usual source names players as the picks do, so it goes first where it has the match.
      const known = players.some((p) => (p.team === m.home || p.team === m.away) && Math.abs(Date.parse(p.date) - Date.parse(m.kickoff.slice(0, 10))) <= 86_400_000)
      results.matches[m.id] = settle(m, final, known ? players : (bsd?.players ?? []), results.matches[m.id], extra)
      found++
    }
    if (found) writeResults(results)
    console.log(`${results.date}: ${found} of ${matches.length} open matches have a result.`)
  }
}

async function study() {
  const own = markedPicks()
  const lessons = learn(readPractice().kinds, own)
  setLessons(lessons)
  writeLearned({ through: own.at(-1)?.date ?? today, practice: readPractice().matches, own: own.length, lessons })
  console.log(`Learned from ${own.length} marked picks and ${readPractice().matches} practice matches.`)
}

// One part failing must not stop the others.
for (const step of process.argv.includes('--lineups') ? [update] : process.argv.includes('--results') ? [mark, study] : [mark, study, save]) await step().catch((error: unknown) => { console.error(error); process.exitCode = 1 })
