import type { Metadata } from 'next'
import { History } from '@/components/history'
import { reviewDay } from '@/lib/history/review'
import { pickDates, readPicks, readResults } from '@/lib/history/store'

export const metadata: Metadata = { title: 'Prediction History' }

/** Older days stay in the record and in Analytics, but are not sent to the page. */
const DAYS_SHOWN = 30

/** Built once per release. The daily run commits new predictions and results, which triggers one. */
export default function Page() {
  const days = pickDates().reverse().slice(0, DAYS_SHOWN).map((date) => reviewDay(readPicks(date)!, readResults(date)))
  return <History days={days} />
}
