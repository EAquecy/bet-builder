'use client'

import { useMemo, useState } from 'react'
import { kickoffTime, slateTitle } from '@/lib/data/dates'
import { liveFor, statusNow } from '@/lib/data/status'
import { LEAGUES, leagueName, type LiveScore, type LiveScores } from '@/lib/data/types'
import { pct } from '@/lib/format'
import { meaning } from '@/lib/model/meaning'
import { tally, type ReviewedDay, type ReviewedMatch, type ReviewedPick } from '@/lib/history/review'
import { useApp, type LeagueFilter } from './app-state'
import { useLive } from './use-live'
import { useNow } from './use-now'
import { MarkIcon } from './history-mark'
import { SlipSection, type SlipTab } from './history-slips'
import { Badge, Chance, PageTitle, Tabs, type Tone } from './ui'

function Pick({ pick }: { pick: ReviewedPick }) {
  const means = meaning(pick.id, pick.label)
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      <MarkIcon mark={pick.mark} />
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block text-[0.9375rem] font-semibold">{pick.label}</span>
        {means && <span className="block text-xs text-mute">{means}</span>}
        {pick.actual && <span className="block text-xs text-mute">{pick.actual[0]!.toUpperCase() + pick.actual.slice(1)}</span>}
      </span>
      <span className="mt-0.5"><Chance p={pick.p} says="We said" quiet /></span>
    </li>
  )
}

type State = 'upcoming' | 'playing' | 'waiting' | 'postponed' | 'marked'
const STATES: Record<Exclude<State, 'marked'>, { text: string; tone: Tone }> = {
  upcoming: { text: 'Not started', tone: 'plain' }, playing: { text: 'In play', tone: 'warn' }, waiting: { text: 'Waiting for the result', tone: 'plain' }, postponed: { text: 'Postponed', tone: 'warn' },
}
function stateOf({ saved, result, postponed }: ReviewedMatch, now: number, live?: LiveScore): State {
  if (postponed) return 'postponed'
  if (result) return 'marked'
  const status = statusNow({ kickoff: saved.kickoff, status: 'scheduled' }, live, now)
  return status === 'postponed' ? 'postponed' : status === 'scheduled' ? 'upcoming' : status === 'started' ? 'playing' : 'waiting'
}

function MatchReview({ match, now, tz, live }: { match: ReviewedMatch; now: number; tz: string; live?: LiveScore }) {
  const { saved, result, picks, lessons } = match
  const { right, marked } = tally([match])
  const state = stateOf(match, now, live)
  const score = result?.ft ?? live?.score
  const open = picks.filter((p) => p.mark === null).length
  return (
    <article className="flex min-w-0 flex-col rounded-2xl bg-surface p-4 shadow-[0_4px_0_rgb(5_34_18/0.4)]">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-mute">
        <span className="truncate">{leagueName(saved.league)}{!result && <span className="num">, {kickoffTime(saved.kickoff, tz)}</span>}</span>
        {state === 'marked' ? <span className="num font-semibold text-ink">{right} of {marked} right{open > 0 && <span className="font-normal text-mute">, {open} waiting</span>}</span> : <Badge tone={STATES[state].tone}>{state === 'waiting' && live ? 'Full time' : state === 'playing' && live?.minute ? `Live ${live.minute}’` : STATES[state].text}</Badge>}
      </div>
      <h3 className="mb-2 flex items-baseline justify-between gap-3 text-2xl leading-tight">
        <span className="text-balance">{saved.home} vs {saved.away}</span>
        {score && <span className="num shrink-0">{score[0]}:{score[1]}</span>}
      </h3>
      {saved.basis === 'real' && <p className="mb-1 text-xs text-mute">Picks from the real lineups, saved at <span className="num">{kickoffTime(saved.savedAt, tz)}</span></p>}
      <ul className="divide-y divide-line">{picks.map((p) => <Pick key={p.id} pick={p} />)}</ul>
      {lessons.length > 0 && (
        <details className="mt-3 rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm">
          <summary className="font-semibold">What went wrong</summary>
          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-ink">{lessons.map((l) => <li key={l}>{l}</li>)}</ul>
        </details>
      )}
      {result && marked > 0 && right === marked && <p className="mt-3 text-sm font-semibold text-pos">Every marked pick was right.</p>}
    </article>
  )
}

function Day({ day, open, now, tz, scores }: { day: ReviewedDay; open: boolean; now: number; tz: string; scores: LiveScores }) {
  const { right, marked } = tally(day.matches)
  return (
    <details open={open} className="mb-6">
      <summary className="mb-4 rounded-xl bg-night px-4 py-3 text-white">
        <h2 className="inline text-2xl">{slateTitle(day.date)}</h2>
        <span className="num ml-3 text-sm">{marked ? `${right} of ${marked} right (${pct(right / marked, 0)})` : day.matches.some((m) => stateOf(m, now) === 'waiting') ? 'Waiting for results' : `${day.matches.length} ${day.matches.length === 1 ? 'game' : 'games'}, no results yet`}</span>
      </summary>
      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">{day.matches.map((m) => <MatchReview key={m.saved.id} match={m} now={now} tz={tz} live={liveFor(scores, m.saved.id, m.saved.kickoff)} />)}</div>
    </details>
  )
}

type Section = 'games' | 'colors' | 'risk'
const COLORS: readonly SlipTab[] = [{ kind: 'color', value: 'green', name: 'Deep green' }, { kind: 'color', value: 'light', name: 'Light green' }, { kind: 'color', value: 'amber', name: 'Amber' }]
const RISKS: readonly SlipTab[] = [{ kind: 'combo', value: 'safe', name: 'Safe' }, { kind: 'combo', value: 'daring', name: 'Daring' }]

export function History({ days }: { days: ReviewedDay[] }) {
  const { ready, timezone } = useApp()
  const now = useNow()
  const [section, setSection] = useState<Section>('games')
  const [league, setLeague] = useState<LeagueFilter>('all')
  const scores = useLive(useMemo(() => days.slice(0, 2).flatMap((d) => d.matches.map((m) => m.saved.kickoff)), [days]), now)
  if (!ready) return <div aria-busy="true" aria-label="Loading prediction history" className="h-96 animate-pulse rounded-2xl bg-surface" />
  const shown = days.map((d) => ({ ...d, matches: d.matches.filter((m) => league === 'all' || m.saved.league === league), combos: d.combos.filter((c) => league === 'all' || c.combo.scope === league) })).filter((d) => d.matches.length)
  const present = LEAGUES.filter((l) => days.some((d) => d.matches.some((m) => m.saved.league === l.id)))
  /** The newest day, and the newest one with results. */
  const latest = shown.findIndex((d) => tally(d.matches).marked > 0)
  return (
    <>
      <PageTitle
        title="Prediction History"
        action={present.length > 1 && (
          <select aria-label="League" className="field w-44" value={league} onChange={(e) => setLeague(e.target.value as LeagueFilter)}>
            <option value="all">All leagues</option>
            {present.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        )}
      >
        Today’s games and their picks, then every earlier day. Picks are saved in the morning, worked out again when the real lineups come out, and never changed after kickoff. They get a tick or a cross once the result is in, usually the same night. The percentage is the chance we gave a pick.
      </PageTitle>
      <Tabs label="Kind of prediction" value={section} onChange={setSection} tabs={[{ value: 'games', label: 'All games' }, { value: 'colors', label: 'Traffic Lights' }, { value: 'risk', label: 'Risk level' }]}>
      {section !== 'games' ? <SlipSection key={section} tabs={section === 'colors' ? COLORS : RISKS} days={shown} tz={timezone} /> : shown.length > 0 ? shown.map((d, i) => <Day key={d.date} day={d} open={i === 0 || i === latest} now={now} tz={timezone} scores={scores} />) : (
        <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center">
          <p className="font-medium">No saved picks yet</p>
        </div>
      )}
      </Tabs>
    </>
  )
}
