'use client'

import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import type { Match } from '@/lib/data/types'
import { matchKits } from '@/lib/kits'
import { Shirt } from '../kit'
import { Button, Notice } from '../ui'
import { useJson } from '../use-json'
import { useLineups } from '../use-lineups'
import { useNow } from '../use-now'
import { MatchAnalysis } from './match-analysis'

/** Loads the full tactical file for one match when it is opened. */
export function MatchLoader({ id, heading }: { id: string; heading?: boolean }) {
  const { data: loaded, error, retry } = useJson<Match>(`/api/match/${encodeURIComponent(id)}`)
  const [data] = useLineups(useMemo(() => (loaded ? [loaded] : []), [loaded]), useNow())
  if (error)
    return (
      <Notice tone="neg" title="This match could not be loaded">
        <p>{error}</p>
        <Button className="mt-3" onClick={retry}>Try again</Button>
      </Notice>
    )
  if (!data) return <div aria-busy="true" aria-label="Loading match" className="h-96 animate-pulse rounded-lg bg-surface" />
  const [homeKit, awayKit] = matchKits(data.home.short, data.away.short)
  return (
    <>
      {heading && (
        <div className="mb-5 flex items-center gap-4">
          <Shirt kit={homeKit} className="h-16 shrink-0" />
          <h1 className="text-4xl font-extrabold text-balance">{data.home.name} vs {data.away.name}</h1>
          <Shirt kit={awayKit} className="h-16 shrink-0" />
        </div>
      )}
      <MatchAnalysis match={data} />
    </>
  )
}

export function MatchPage({ id }: { id: string }) {
  return (
    <div className="mx-auto max-w-5xl">
      <Link href="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-mute hover:text-ink"><ArrowLeft size={15} />Today’s matches</Link>
      <MatchLoader id={id} heading />
    </div>
  )
}
