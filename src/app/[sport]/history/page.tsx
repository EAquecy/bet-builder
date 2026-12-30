import type { Metadata } from 'next'
import { SportHistory } from '@/components/sports/sport-history'
import type { OtherSport } from '@/lib/sports/config'
import { reviewedDays } from '@/lib/sports/pages'

export const metadata: Metadata = { title: 'Prediction History' }

/** Older days stay in the record and in Analytics, but are not sent to the page. */
const DAYS_SHOWN = 14

export default async function Page({ params }: { params: Promise<{ sport: OtherSport }> }) {
  const { sport } = await params
  return <SportHistory key={sport} sport={sport} days={reviewedDays(sport, DAYS_SHOWN)} />
}
