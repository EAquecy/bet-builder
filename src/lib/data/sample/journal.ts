import { mulberry32 } from '@/lib/quant/random'
import type { JournalEntry } from '@/lib/storage/types'
import { shiftDate } from '../dates'
import { TEAMS, type SampleTeam } from './teams'

/** Invented positions, shown only until the user logs one of their own. */
export function sampleJournal(today: string): JournalEntry[] {
  const rand = mulberry32(20)
  const teams: SampleTeam[] = Object.values(TEAMS)
  return Array.from({ length: 48 }, (_, i) => {
    const home = teams[Math.floor(rand() * 12) * 2]!
    const away = teams[Math.floor(rand() * 12) * 2 + 1]!
    const fair = 0.34 + rand() * 0.3
    const entryOdds = Number(((1 / fair) * (1.015 + (rand() - 0.5) * 0.1)).toFixed(2))
    const roll = rand()
    return {
      id: `sample-${i}`,
      date: shiftDate(today, -100 + i * 2),
      match: `${home.short} vs ${away.short}`,
      market: [`${home.short} win`, 'Over 2.5 goals', `${away.short} or draw`, `${home.short} win + over 1.5`][Math.floor(rand() * 4)]!,
      stake: 10 + Math.floor(rand() * 4) * 5,
      entryOdds,
      closeOdds: Number((1 / fair).toFixed(2)),
      result: roll < 0.04 ? 'push' : roll < 0.04 + fair * 0.98 ? 'win' : 'loss',
    }
  })
}
