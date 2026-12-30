import type { Metadata } from 'next'
import { SportCenter } from '@/components/sports/sport-center'
import { SPORTS, type OtherSport } from '@/lib/sports/config'
import { openDays } from '@/lib/sports/pages'

type Props = { params: Promise<{ sport: OtherSport }> }
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { sport } = await params
  return { title: SPORTS.find((s) => s.id === sport)?.name }
}

export default async function Page({ params }: Props) {
  const { sport } = await params
  return <SportCenter key={sport} sport={sport} days={openDays(sport)} />
}
