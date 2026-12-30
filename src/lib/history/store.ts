import 'server-only'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ConfirmedDay, ResultsDay, SavedDay } from './types'

type Kind = 'picks' | 'results' | 'scores'

/** Files in the repository. Predictions and results are kept apart so that marking a match never touches what was predicted. */
const folder = (kind: Kind) => join(process.cwd(), 'data', kind)

const dates = (kind: Kind) => {
  try {
    return readdirSync(folder(kind)).filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).map((f) => f.slice(0, 10)).sort()
  } catch {
    return []
  }
}
const read = <T>(kind: Kind, date: string): T | null => (dates(kind).includes(date) ? (JSON.parse(readFileSync(join(folder(kind), `${date}.json`), 'utf8')) as T) : null)
/** One match per line, which keeps the files small and their changes readable. */
function write(kind: Kind, date: string, matches: string, more = '') {
  mkdirSync(folder(kind), { recursive: true })
  writeFileSync(join(folder(kind), `${date}.json`), `{ "date": "${date}", ${more}"matches": ${matches} }\n`)
}

export const pickDates = () => dates('picks')
export const readPicks = (date: string) => read<SavedDay>('picks', date)
export const readResults = (date: string) => read<ResultsDay>('results', date)
export const readConfirmed = (date: string) => read<ConfirmedDay>('scores', date)
export const writePicks = (day: SavedDay) =>
  write('picks', day.date, `[\n${day.matches.map((m) => JSON.stringify(m)).join(',\n')}\n]`, day.combos ? `"combos": [\n${day.combos.map((c) => JSON.stringify(c)).join(',\n')}\n], ` : '')
export const writeResults = (day: ResultsDay) => write('results', day.date, `{\n${Object.entries(day.matches).map(([id, r]) => `${JSON.stringify(id)}: ${JSON.stringify(r)}`).join(',\n')}\n}`, day.postponed?.length ? `"postponed": ${JSON.stringify(day.postponed)}, ` : '')
