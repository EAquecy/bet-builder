/** Reads and writes what the app learns from. Our own marked picks are the lessons, on top of practice on earlier matches. */
import 'server-only'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { rawChance, type Counted, type Lessons } from '../model/learn'
import { pickDates, readPicks, readResults } from './store'

/** Card picks for matches before our first saved day, replayed with only what was known at the time. Made by scripts/backtest-learning.ts. */
export const readPractice = () => JSON.parse(readFileSync(join(process.cwd(), 'data', 'practice.json'), 'utf8')) as { before: string; matches: number; kinds: Record<string, Counted[]> }

/** Every pick we saved before kickoff and have marked right or wrong, oldest first. */
export const markedPicks = () =>
  pickDates().flatMap((date) => {
    const results = readResults(date)
    return readPicks(date)!.matches.flatMap((m) => m.card.flatMap((c, i) => {
      const mark = results?.matches[m.id]?.marks[i]
      return mark === 'right' || mark === 'wrong' ? [{ date, id: c.id, home: m.home, away: m.away, p: rawChance(c), right: mark === 'right' }] : []
    }))
  })

export interface Learned {
  /** The latest day with a marked pick. */
  through: string
  /** Practice matches and our own marked picks behind the lessons. */
  practice: number
  own: number
  lessons: Lessons
}
export const writeLearned = ({ lessons, ...rest }: Learned) =>
  writeFileSync(join(process.cwd(), 'data', 'learned.json'), `${JSON.stringify(rest).slice(0, -1)}, "lessons": {\n${Object.entries(lessons).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n} }\n`)
