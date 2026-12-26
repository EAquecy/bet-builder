'use client'

import { ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { dateIn, slateTitle } from '@/lib/data/dates'
import type { SlateResponse } from '@/lib/data/types'
import { pct } from '@/lib/format'
import type { SavedMatch } from '@/lib/history/types'
import { LIKELY, analyse, markLikely } from '@/lib/model/analyse'
import type { RotationRisk } from '@/lib/model/schedule'
import { useApp } from '../app-state'
import { Button, Modal, Notice, Segmented } from '../ui'
import { Stadium } from '../stadium'
import { useJson } from '../use-json'
import { MatchCard } from './match-card'
import { MatchLoader } from './match-page'
import { Scanner } from './scanner'
import { Suggestions } from './suggestions'

const NONE: string[] = []

/** Today's date in a timezone, re-checked every minute so the slate rolls over at midnight. */
function useToday(tz: string) {
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 60_000)
    return () => clearInterval(id)
  }, [])
  return dateIn(tz)
}

/** The picks saved this morning. Cards show these all day, so the history marks exactly what was on screen. */
export type SavedCard = Pick<SavedMatch, 'id' | 'kickoff' | 'card' | 'scores'>

export function MatchCenter({ saved }: { saved: SavedCard[] }) {
  const { ready } = useApp()
  return ready ? <Slate saved={saved} /> : <Skeleton />
}

function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading today’s matches">
      <div className="mb-6 h-8 w-72 animate-pulse rounded bg-surface" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-96 animate-pulse rounded-2xl bg-surface" />)}
      </div>
    </div>
  )
}

function Slate({ saved }: { saved: SavedCard[] }) {
  const { timezone, league, setLeague } = useApp()
  const today = useToday(timezone)
  const [view, setView] = useState<'cards' | 'risk' | 'scanner'>('cards')
  const [edge, setEdge] = useState<'all' | 'ev'>('all')
  const [risk, setRisk] = useState<'all' | RotationRisk>('all')
  /** Ticked picks per match, kept here so that switching views or filters does not lose them. */
  const [ticked, setTicked] = useState<Record<string, string[]>>({})
  const [openId, setOpenId] = useState<string | null>(null)
  // The date is part of the URL only so that a new day triggers a new request. The server ignores it.
  const { data, error, retry } = useJson<SlateResponse>(`/api/slate?tz=${encodeURIComponent(timezone)}&day=${today}`)

  // The price filter judges the win, draw and loss odds, which the Risk level combinations do not depend on.
  const valueOnly = edge === 'ev' && view !== 'risk'
  const rows = useMemo(() => data?.matches.map((match) => {
    const analysis = analyse(match)
    const kept = saved.find((s) => s.id === match.id && s.kickoff.slice(0, 10) === match.kickoff.slice(0, 10))
    return { match, analysis: kept ? { ...analysis, card: markLikely(kept.card), scores: kept.scores } : analysis }
  }) ?? [], [data, saved])
  const shown = rows.filter(
    ({ match, analysis }) =>
      (league === 'all' || match.league === league) &&
      (!valueOnly || analysis.action !== 'PASS') &&
      (risk === 'all' || analysis.rotation.worst === risk),
  )
  const open = rows.find((r) => r.match.id === openId)
  const filtered = league !== 'all' || valueOnly || risk !== 'all'

  return (
    <>
      <div className="relative -mx-4 -mt-6 mb-5 flex h-52 items-end overflow-hidden sm:-mx-6 sm:h-60">
        <Stadium />
        <h1 className="relative m-4 max-w-[calc(100%-2rem)] rounded-xl bg-night px-4 py-2 text-2xl font-extrabold text-balance text-white sm:mx-6 sm:text-4xl">Today’s Slate — {slateTitle(today)}</h1>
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
        <Segmented label="View" value={view} onChange={setView} options={[{ value: 'cards', label: 'Cards' }, { value: 'risk', label: 'Risk level' }, { value: 'scanner', label: 'Scanner' }]} />
        {view !== 'risk' && <Segmented label="Prices" value={edge} onChange={setEdge} options={[{ value: 'all', label: 'All prices' }, { value: 'ev', label: 'Good value only (+EV)' }]} />}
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

      {valueOnly && shown.length > 0 && (
        <div className="mb-4">
          <Notice tone="pos" title={`${shown.length} of ${rows.length} matches ${shown.length === 1 ? 'has' : 'have'} good value`}>
            The odds on one result pay clearly more than the model thinks they should. These are often outsiders that still usually lose, and the model tends to underrate big favorites, so treat these with care.
          </Notice>
        </div>
      )}

      {shown.length > 0 && view === 'cards' && (
        <>
        <p className="mb-2 flex items-start gap-2 text-sm text-mute">
          <span className="mt-1 h-3 w-6 shrink-0 rounded bg-sun" aria-hidden />
          Each card has the eight picks that set that match apart, chosen from about 200. Highlighted ones are the likeliest, at {pct(LIKELY, 0)} or more. Likely does not mean certain, or good value at the price. Goalscorer chances assume the player starts.
        </p>
        <p className="mb-4 flex items-start gap-2 text-sm text-mute">
          <span className="num w-6 shrink-0 text-center font-bold text-ink" aria-hidden>~</span>
          Tick picks to add up their odds. Odds with ~ are our estimate of what a bookmaker would pay. Odds without it are the best bookmaker price we found, usually a day old. Neither is SportyBet’s own price. Picks in one match affect each other, so the total is not just the odds multiplied, and a bookmaker may not let you combine them all.
        </p>
        </>
      )}

      {error ? (
        <Notice tone="neg" title="Today’s matches could not be loaded">
          <p>{error}</p>
          <Button className="mt-3" onClick={retry}>Try again</Button>
        </Notice>
      ) : !data ? (
        <Skeleton />
      ) : shown.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center">
          <p className="font-medium">{!rows.length ? 'No matches today in these leagues' : valueOnly ? 'No good value here right now' : 'No matches fit these filters'}</p>
          {valueOnly && <p className="mt-1 text-sm text-mute">No odds pay clearly more than the model thinks they should.</p>}
          {filtered && rows.length > 0 && (
            <Button className="mt-4" onClick={() => { setLeague('all'); setEdge('all'); setRisk('all') }}>Clear filters</Button>
          )}
        </div>
      ) : view === 'risk' ? (
        <Suggestions rows={shown} />
      ) : view === 'cards' ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {shown.map(({ match, analysis }) => (
            <MatchCard key={match.id} match={match} analysis={analysis} tz={timezone} onOpen={() => setOpenId(match.id)} ticked={ticked[match.id] ?? NONE} onTick={(ids) => setTicked((now) => ({ ...now, [match.id]: ids }))} />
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
