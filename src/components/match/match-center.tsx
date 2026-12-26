'use client'

import { ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { dateIn, slateTitle } from '@/lib/data/dates'
import type { SlateResponse } from '@/lib/data/types'
import { analyse } from '@/lib/model/analyse'
import type { RotationRisk } from '@/lib/model/schedule'
import { useApp } from '../app-state'
import { Button, Modal, Notice, Segmented } from '../ui'
import { useJson } from '../use-json'
import { MatchCard } from './match-card'
import { MatchLoader } from './match-page'
import { Scanner } from './scanner'

/** Today's date in a timezone, re-checked every minute so the slate rolls over at midnight. */
function useToday(tz: string) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60_000)
    return () => clearInterval(id)
  }, [])
  return dateIn(tz)
}

export function MatchCenter() {
  const { ready } = useApp()
  return ready ? <Slate /> : <Skeleton />
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading today’s matches">
      <div className="mb-6 h-8 w-72 animate-pulse rounded bg-surface" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-72 animate-pulse rounded-lg bg-surface" />)}
      </div>
    </div>
  )
}

function Slate() {
  const { timezone, league, setLeague } = useApp()
  const today = useToday(timezone)
  const [view, setView] = useState<'cards' | 'scanner'>('cards')
  const [edge, setEdge] = useState<'all' | 'ev'>('all')
  const [risk, setRisk] = useState<'all' | RotationRisk>('all')
  const [openId, setOpenId] = useState<string | null>(null)
  // The date is part of the URL only so that a new day triggers a new request. The server ignores it.
  const { data, error, retry } = useJson<SlateResponse>(`/api/slate?tz=${encodeURIComponent(timezone)}&day=${today}`)

  const rows = useMemo(() => data?.matches.map((match) => ({ match, analysis: analyse(match) })) ?? [], [data])
  const shown = rows.filter(
    ({ match, analysis }) =>
      (league === 'all' || match.league === league) &&
      (edge === 'all' || (analysis.best?.ev ?? 0) > 0) &&
      (risk === 'all' || analysis.rotation.worst === risk),
  )
  const open = rows.find((r) => r.match.id === openId)
  const filtered = league !== 'all' || edge !== 'all' || risk !== 'all'

  return (
    <>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">Today’s Slate — {slateTitle(today)}</h1>
        <Segmented label="View" value={view} onChange={setView} options={[{ value: 'cards', label: 'Cards' }, { value: 'scanner', label: 'Scanner' }]} />
      </div>

      {data?.mode === 'sample' && (
        <div className="mb-5">
          <Notice tone="warn" title="Sample data">
            These pairings, players, injuries, results and prices are invented so you can try every screen. Do not use them to bet.
          </Notice>
        </div>
      )}
      {data?.warnings.map((w) => <div key={w} className="mb-3"><Notice tone="warn" title={w} /></div>)}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented label="Edge" value={edge} onChange={setEdge} options={[{ value: 'all', label: 'All prices' }, { value: 'ev', label: '+EV only' }]} />
        <label className="flex items-center gap-2 text-sm text-mute">
          Rotation risk
          <select className="field w-28 text-ink" value={risk} onChange={(e) => setRisk(e.target.value as typeof risk)}>
            <option value="all">Any</option>
            <option>Low</option>
            <option>Medium</option>
            <option>High</option>
          </select>
        </label>
        {data && <span className="num ml-auto text-sm text-mute">{shown.length} of {rows.length} matches</span>}
      </div>

      {error ? (
        <Notice tone="neg" title="Today’s matches could not be loaded">
          <p>{error}</p>
          <Button className="mt-3" onClick={retry}>Try again</Button>
        </Notice>
      ) : !data ? (
        <Skeleton />
      ) : shown.length === 0 ? (
        <div className="rounded-lg border border-line bg-surface px-5 py-14 text-center">
          <p className="font-medium">{rows.length ? 'No matches fit these filters' : 'No matches today in these six leagues'}</p>
          {filtered && rows.length > 0 && (
            <Button className="mt-4" onClick={() => { setLeague('all'); setEdge('all'); setRisk('all') }}>Clear filters</Button>
          )}
        </div>
      ) : view === 'cards' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map(({ match, analysis }) => (
            <MatchCard key={match.id} match={match} analysis={analysis} tz={timezone} onOpen={() => setOpenId(match.id)} />
          ))}
        </div>
      ) : (
        <Scanner rows={shown} tz={timezone} onOpen={setOpenId} />
      )}

      {open && (
        <Modal
          side
          title={`${open.match.home.name} vs ${open.match.away.name}`}
          onClose={() => setOpenId(null)}
          action={
            <Link href={`/match/${open.match.id}`} className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-sm text-mute hover:text-ink">
              <ExternalLink size={14} /><span className="max-sm:sr-only">Full page</span>
            </Link>
          }
        >
          <MatchLoader id={open.match.id} />
        </Modal>
      )}
    </>
  )
}
