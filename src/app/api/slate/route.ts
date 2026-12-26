import { isTimeZone } from '@/lib/data/dates'
import { ProviderError } from '@/lib/data/live/client'
import { getTodaySlate } from '@/lib/data/service'

/** Always today's matches, in the caller's timezone. There is deliberately no date parameter. */
export async function GET(request: Request) {
  const tz = new URL(request.url).searchParams.get('tz') ?? 'UTC'
  if (!isTimeZone(tz)) return Response.json({ error: 'Unknown timezone.' }, { status: 400 })
  try {
    return Response.json(await getTodaySlate(tz), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error(error)
    const message = error instanceof ProviderError ? error.message : 'The match feed could not be loaded.'
    return Response.json({ error: message }, { status: 502 })
  }
}
