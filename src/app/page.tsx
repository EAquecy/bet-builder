import { MatchCenter, type SavedCard } from '@/components/match/match-center'
import { pickDates, readPicks } from '@/lib/history/store'

/** The latest two days cover "today" in every timezone. */
function recentCards(): SavedCard[] {
  return pickDates().slice(-2).flatMap((d) => readPicks(d)!.matches.map(({ id, kickoff, card, scores, goals }) => ({ id, kickoff, card, scores, goals })))
}

export default function Page() {
  return <MatchCenter saved={recentCards()} />
}
