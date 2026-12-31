import { isOther, LASTS } from '@/lib/sports/config'
import { liveGames } from '@/lib/sports/feed'
import { openSlates } from '@/lib/sports/store'

/** Scores of the NBA or tennis games being played now, by game id. The source is only asked while one of our games can be on. */
export async function GET(_: Request, { params }: { params: Promise<{ sport: string }> }) {
  const { sport } = await params
  if (!isOther(sport)) return Response.json({}, { status: 404 })
  const now = Date.now()
  const on = openSlates(sport).some((d) => d.games.some((g) => Date.parse(g.start) <= now && now < Date.parse(g.start) + LASTS[sport]))
  const scores = on ? await liveGames(sport).catch(() => ({})) : {}
  return Response.json(scores, { headers: { 'Cache-Control': 'no-store' } })
}
