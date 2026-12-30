'use client'

import { ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { dateIn, slateTitle } from '@/lib/data/dates'
import { BANDS } from '@/lib/bands'
import { CARD_SIZE } from '@/lib/model/analyse'
import type { RotationRisk } from '@/lib/model/schedule'
import { useApp } from '../app-state'
import { Button, Modal, bandChip, cx, Notice, Segmented } from '../ui'
import { Stadium } from '../stadium'
import { MatchCard } from './match-card'
import { MatchLoader } from './match-page'
import { Scanner } from './scanner'
import { Suggestions } from './suggestions'
import { TotalCircle } from './total-circle'
import { usePlaying, useSlate, type SavedCard } from './use-slate'

const NONE: string[] = []

export function MatchCenter({ saved }: { saved: SavedCard[] }) {
  const { ready } = useApp()
  return ready ? <Slate saved={saved} /> : <Skeleton />
}

export function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading today’s matches">
      <div className="mb-6 h-8 w-72 animate-pulse rounded bg-surface" />
      <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,21.5rem),1fr))]">
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-72 animate-pulse rounded-2xl bg-surface" />)}
      </div>
    </div>
  )
}

function Slate({ saved }: { saved: SavedCard[] }) {
  const { timezone, league, setLeague } = useApp()
  const [view, setView] = useState<'cards' | 'risk' | 'scanner'>('cards')
  const [edge, setEdge] = useState<'all' | 'ev'>('all')
  const [risk, setRisk] = useState<'all' | RotationRisk>('all')
  /** Ticked picks per match, kept here so that switching views or filters does not lose them. */
  const [ticked, setTicked] = useState<Record<string, string[]>>({})
  const [openId, setOpenId] = useState<string | null>(null)
  const tick = (match: string, ids: string[]) => setTicked((now) => ({ ...now, [match]: ids }))
  const { today, rows: all, data, error, retry } = useSlate(saved)
  // A finished match moves to Prediction History, where its saved picks are. One without saved picks has nowhere to go.
  const moved = all.filter(({ match }) => match.status === 'finished' && saved.some((s) => s.id === match.id && s.kickoff.slice(0, 10) === match.kickoff.slice(0, 10)))
  const rows = all.filter((r) => !moved.includes(r))
  usePlaying(rows)

  // The price filter judges the win, draw and loss odds, which the Risk level combinations do not depend on.
  const valueOnly = edge === 'ev' && view !== 'risk'
  const shown = rows.filter(
    ({ match, analysis }) =>
      (league === 'all' || match.league === league) &&
      (!valueOnly || analysis.action !== 'PASS') &&
      (risk === 'all' || analysis.rotation.worst === risk),
  )
  const open = all.find((r) => r.match.id === openId)
  const filtered = league !== 'all' || valueOnly || risk !== 'all'

  return (
    <>
      <div className="relative -mx-4 -mt-6 mb-5 flex h-36 items-end overflow-hidden sm:-mx-6 sm:h-44">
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
      {data && today > dateIn(timezone) && (
        <div className="mb-5"><Notice tone="warn" title="Early look">These matches are up the evening before. Injuries, lineups and odds are not final, so the picks can change in the morning.</Notice></div>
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

      {moved.length > 0 && (
        <p className="mb-4 text-sm text-mute">{moved.length} finished {moved.length === 1 ? 'match has' : 'matches have'} moved to <Link href="/history" className="font-semibold text-ink underline">Prediction History</Link>.</p>
      )}

      {valueOnly && shown.length > 0 && (
        <div className="mb-4">
          <Notice tone="pos" title={`${shown.length} of ${rows.length} matches ${shown.length === 1 ? 'has' : 'have'} good value`}>
            The odds on one result pay clearly more than the model thinks they should. These are often outsiders that still usually lose, and the model tends to underrate big favorites, so treat these with care.
          </Notice>
        </div>
      )}

      {shown.length > 0 && view === 'cards' && (
        <details className="mb-4 text-sm text-mute">
          <summary className="w-fit">{BANDS.map(({ band, name, from }, i) => <span key={band} className={cx('num mr-1 rounded px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap', bandChip[band])}><span className="sr-only">{name} </span>{i ? `${from}–${BANDS[i - 1]!.from - 1}%` : `${from}%+`}</span>)} chance, <span className="num font-semibold text-ink">~</span> our odds. <span className="underline">How to read a card</span></summary>
          <ul className="mt-2 max-w-prose list-disc space-y-1 pl-5">
            <li>Each match has {CARD_SIZE} picks, chosen from about 300 bets, including corners, booking points, offsides, first goal and player shots. The first four are the result, total goals, one side’s goals and corners. The rest are what these teams and players have been doing lately. Player picks assume the player starts.</li>
            <li>The percentage is the chance we give a pick. Its color is {BANDS.map(({ name, range }, i) => `${i === BANDS.length - 1 ? 'and ' : ''}${name} for ${range}`).join(', ')}.</li>
            <li>The info sign beside a pick shows where that bet is on SportyBet and how often it came true lately. Hover over it, or tap it on a phone.</li>
            <li>Some picks have two parts. With “or” in “Leeds or over 2.5 goals”, one part is enough. With “&amp;” in “Leeds win &amp; over 1.5 goals”, both must happen. The info sign spells it out. GG means both teams score.</li>
            <li>The three scores next to the league are the ones that fit this match best: likely here, and more so than in an ordinary match. The percentage is the chance of that exact score. The info sign beside them gives the goals we expect from each side.</li>
            <li>Odds with ~ are our estimate of what a bookmaker would pay. Odds without it are the best bookmaker price we found, usually a day old. Neither is SportyBet’s own price.</li>
            <li>Tick picks to total their odds. The yellow circle adds up everything you ticked, across all matches. Tap it to see or remove picks, or drag it out of the way. Picks in one match affect each other, so the total is not just the odds multiplied, and a bookmaker may not let you combine them all.</li>
            <li>A value bet is a result whose odds pay more than we think they should. It is often an outsider that will probably lose, so it can differ from the card’s first pick.</li>
            <li>Likely does not mean certain, or good value at the price.</li>
          </ul>
        </details>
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
          <p className="font-medium">{moved.length > 0 && !rows.length ? 'Today’s matches have all finished' : !rows.length ? 'No matches today in these leagues' : valueOnly ? 'No good value here right now' : 'No matches fit these filters'}</p>
          {valueOnly && <p className="mt-1 text-sm text-mute">No odds pay clearly more than the model thinks they should.</p>}
          {filtered && rows.length > 0 && (
            <Button className="mt-4" onClick={() => { setLeague('all'); setEdge('all'); setRisk('all') }}>Clear filters</Button>
          )}
        </div>
      ) : view === 'risk' ? (
        <Suggestions rows={shown} />
      ) : view === 'cards' ? (
        <div className="grid items-start gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,21.5rem),1fr))]">
          {shown.map(({ match, analysis, saved: kept }) => (
            <MatchCard key={match.id} match={match} analysis={analysis} saved={kept} tz={timezone} onOpen={() => setOpenId(match.id)} ticked={ticked[match.id] ?? NONE} onTick={(ids) => tick(match.id, ids)} />
          ))}
        </div>
      ) : (
        <Scanner rows={shown} tz={timezone} onOpen={setOpenId} />
      )}

      <TotalCircle rows={rows} ticked={ticked} onTick={tick} onClear={() => setTicked({})} />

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
