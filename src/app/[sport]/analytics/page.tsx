import type { Metadata } from 'next'
import { Analytics } from '@/components/analytics'
import { biggest } from '@/lib/model/learn'
import { WORDS, type OtherSport } from '@/lib/sports/config'
import { sportReports } from '@/lib/sports/history'
import { reviewedDays } from '@/lib/sports/pages'
import { readLearned } from '@/lib/sports/store'

export const metadata: Metadata = { title: 'Analytics' }

export default async function Page({ params }: { params: Promise<{ sport: OtherSport }> }) {
  const { sport } = await params
  const { own, practice, lessons } = readLearned(sport)
  return <Analytics key={sport} reports={sportReports(sport, reviewedDays(sport))} learning={{ own, practice, lessons: biggest(lessons) }} group={sport === 'nba' ? 'league' : 'tournament'} names="The usual names for these bets" empty={`No results yet. They come after the first ${WORDS[sport].games} we saved picks for.`} />
}
