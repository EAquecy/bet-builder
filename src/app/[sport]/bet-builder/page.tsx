import type { Metadata } from 'next'
import { SportBuilder } from '@/components/sports/sport-builder'
import type { OtherSport } from '@/lib/sports/config'
import { openDays } from '@/lib/sports/pages'

export const metadata: Metadata = { title: 'Bet Builder' }

export default async function Page({ params }: { params: Promise<{ sport: OtherSport }> }) {
  const { sport } = await params
  return <SportBuilder key={sport} sport={sport} days={openDays(sport)} />
}
