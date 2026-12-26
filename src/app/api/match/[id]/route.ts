import { ProviderError } from '@/lib/data/live/client'
import { getMatch } from '@/lib/data/service'

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    const match = await getMatch(id)
    if (!match) return Response.json({ error: 'This match is not on today’s slate.' }, { status: 404 })
    return Response.json(match, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error(error)
    const message = error instanceof ProviderError ? error.message : 'The match could not be loaded.'
    return Response.json({ error: message }, { status: 502 })
  }
}
