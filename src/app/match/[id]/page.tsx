import type { Metadata } from 'next'
import { MatchPage } from '@/components/match/match-page'

export const metadata: Metadata = { title: 'Match analysis' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <MatchPage id={(await params).id} />
}
