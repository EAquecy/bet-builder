import 'server-only'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Lessons } from '../model/learn'
import type { OtherSport } from './config'
import { currentDay } from './config'
import type { SavedSlate, SlateResults } from './types'

/** Files in the repository, one folder per sport, so that the sports never mix. */
const at = (sport: OtherSport, ...rest: string[]) => join(process.cwd(), 'data', sport, ...rest)

export function readJson<T>(sport: OtherSport, name: string): T | null {
  try {
    return JSON.parse(readFileSync(at(sport, name), 'utf8')) as T
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}
export const writeJson = (sport: OtherSport, name: string, text: string) => {
  mkdirSync(join(at(sport, name), '..'), { recursive: true })
  writeFileSync(at(sport, name), text)
}

export const slateDates = (sport: OtherSport): string[] => {
  try {
    return readdirSync(at(sport, 'picks')).filter((f) => /^\d{4}-\d\d-\d\d\.json$/.test(f)).map((f) => f.slice(0, 10)).sort()
  } catch {
    return []
  }
}
export const readSlate = (sport: OtherSport, date: string) => readJson<SavedSlate>(sport, `picks/${date}.json`)
export const readSlateResults = (sport: OtherSport, date: string) => readJson<SlateResults>(sport, `results/${date}.json`)

/** One game per line, which keeps changes readable. */
const rows = (xs: readonly unknown[]) => `[\n${xs.map((x) => JSON.stringify(x)).join(',\n')}\n]`
export const writeSlate = (sport: OtherSport, { date, games, combos }: SavedSlate) =>
  writeJson(sport, `picks/${date}.json`, `{ "date": "${date}", "combos": ${rows(combos)}, "games": ${rows(games)} }\n`)
export const writeSlateResults = (sport: OtherSport, { date, games, off }: SlateResults) =>
  writeJson(sport, `results/${date}.json`, `{ "date": "${date}", "off": ${JSON.stringify(off)}, "games": {\n${Object.entries(games).map(([id, g]) => `"${id}": ${JSON.stringify(g)}`).join(',\n')}\n} }\n`)

export interface SportLearned { practice: number; own: number; lessons: Lessons }
export const readLearned = (sport: OtherSport): SportLearned => readJson<SportLearned>(sport, 'learned.json') ?? { practice: 0, own: 0, lessons: {} }

/** The days a page may still need: yesterday's, for games that run past midnight, up to the last one saved. */
export const openSlates = (sport: OtherSport, now = new Date()): SavedSlate[] => {
  const from = new Date(Date.parse(`${currentDay(sport, now)}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
  return slateDates(sport).filter((d) => d >= from).map((d) => readSlate(sport, d)!)
}
