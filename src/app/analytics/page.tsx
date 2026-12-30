import type { Metadata } from 'next'
import { Analytics } from '@/components/analytics'
import { LEAGUES, leagueName } from '@/lib/data/types'
import { report } from '@/lib/history/analytics'
import { reviewDay } from '@/lib/history/review'
import { biggest } from '@/lib/model/learn'
import learned from '../../../data/learned.json'
import { pickDates, readPicks, readResults } from '@/lib/history/store'

export const metadata: Metadata = { title: 'Analytics' }

/** Built once per release, from every saved day. */
export default function Page() {
  const days = pickDates().map((date) => reviewDay(readPicks(date)!, readResults(date)))
  const reports = (['all', ...LEAGUES.map((l) => l.id)] as const).map((id) => ({ id, name: id === 'all' ? 'All leagues' : leagueName(id), ...report(days, id) })).filter((r) => r.total.marked > 0)
  return <Analytics reports={reports} learning={{ own: learned.own, practice: learned.practice, lessons: biggest(learned.lessons) }} />
}
