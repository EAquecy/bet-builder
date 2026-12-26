import type { Metadata } from 'next'
import { ReadyBuilders } from '@/components/match/ready-builders'
import { recentCards } from '@/lib/history/recent'

export const metadata: Metadata = { title: 'Bet Builder' }

export default function Page() {
  return <ReadyBuilders saved={recentCards()} />
}
