import type { Metadata } from 'next'
import { Analytics } from '@/components/analytics'
import { LEAGUES } from '@/lib/data/types'
import { report } from '@/lib/history/analytics'
import { reviewDay } from '@/lib/history/review'
import { pickDates, readPicks, readResults } from '@/lib/history/store'

export const metadata: Metadata = { title: 'Analytics' }

/** Built once per release, from every saved day. */
export default function Page() {
  const days = pickDates().map((date) => reviewDay(readPicks(date)!, readResults(date)))
  const reports = (['all', ...LEAGUES.map((l) => l.id)] as const).map((id) => ({ id, ...report(days, id) })).filter((r) => r.total.marked > 0)
  return <Analytics reports={reports} />
}
