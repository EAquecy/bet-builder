import type { Metadata } from 'next'
import { Journal } from '@/components/journal'
import type { OtherSport } from '@/lib/sports/config'

export const metadata: Metadata = { title: 'Bet Journal' }

export default async function Page({ params }: { params: Promise<{ sport: OtherSport }> }) {
  const { sport } = await params
  return <Journal key={sport} sport={sport} />
}
