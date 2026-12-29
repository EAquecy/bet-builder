import { announcedLineups } from '@/lib/data/service'

/** Announced lineups of the matches about to start or in play, by match id. The server shares one copy for a few minutes, however many people are watching. */
export async function GET() {
  return Response.json(await announcedLineups(), { headers: { 'Cache-Control': 'no-store' } })
}
