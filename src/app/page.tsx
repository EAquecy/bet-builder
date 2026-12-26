import { MatchCenter } from '@/components/match/match-center'
import { recentCards } from '@/lib/history/recent'

export default function Page() {
  return <MatchCenter saved={recentCards()} />
}
