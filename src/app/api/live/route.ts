import { liveScores } from '@/lib/data/service'

/** Scores of the matches being played today, by match id. Empty when no source has them. The server shares one copy a minute, however many people are watching. */
export async function GET() {
  return Response.json(await liveScores(), { headers: { 'Cache-Control': 'no-store' } })
}
