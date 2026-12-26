import { isTimeZone } from '@/lib/data/dates'
import { ProviderError } from '@/lib/data/live/client'
import { getSlate } from '@/lib/data/service'

/** Today's matches in the caller's timezone, or tomorrow's with `tomorrow=1`. There is deliberately no date parameter. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const tz = query.get('tz') ?? 'UTC'
  if (!isTimeZone(tz)) return Response.json({ error: 'Unknown timezone.' }, { status: 400 })
  try {
    return Response.json(await getSlate(tz, query.get('tomorrow') === '1' ? 1 : 0), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error(error)
    const message = error instanceof ProviderError ? error.message : 'The match feed could not be loaded.'
    return Response.json({ error: message }, { status: 502 })
  }
}
