'use client'

import { Check, Clock, Minus, X } from 'lucide-react'
import { useState } from 'react'
import { kickoffTime, slateTitle } from '@/lib/data/dates'
import { statusAt } from '@/lib/data/status'
import { LEAGUES, leagueName } from '@/lib/data/types'
import { pct } from '@/lib/format'
import { MIN_MATCHES, tally, type ReviewedDay, type ReviewedMatch, type ReviewedPick, type TypeRecord } from '@/lib/history/review'
import { useApp, type LeagueFilter } from './app-state'
import { useNow } from './use-now'
import { Badge, PageTitle, Panel, cx, td, th, type Tone } from './ui'

const MARKS = {
  right: { icon: Check, text: 'Right', className: 'bg-pos text-white' },
  wrong: { icon: X, text: 'Wrong', className: 'bg-neg text-white' },
  void: { icon: Minus, text: 'Did not count', className: 'bg-raised text-mute' },
  open: { icon: Clock, text: 'No answer yet', className: 'bg-raised text-mute' },
} as const

function Pick({ pick }: { pick: ReviewedPick }) {
  const { icon: Icon, text, className } = MARKS[pick.mark ?? 'open']
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      <span className={cx('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', className)} title={text}>
        <Icon size={13} strokeWidth={3} aria-hidden /><span className="sr-only">{text}:</span>
      </span>
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block text-[0.9375rem] font-semibold">{pick.label}</span>
        {pick.actual && <span className="block text-xs text-mute">{pick.actual[0]!.toUpperCase() + pick.actual.slice(1)}</span>}
      </span>
      <span className="num mt-0.5 text-sm text-mute"><span className="sr-only">We said </span>{pct(pick.p, 0)}</span>
    </li>
  )
}

type State = 'upcoming' | 'playing' | 'waiting' | 'postponed' | 'marked'
const STATES: Record<Exclude<State, 'marked'>, { text: string; tone: Tone }> = {
  upcoming: { text: 'Not started', tone: 'plain' }, playing: { text: 'In play', tone: 'warn' }, waiting: { text: 'Waiting for the result', tone: 'plain' }, postponed: { text: 'Postponed', tone: 'warn' },
}
function stateOf({ saved, result, postponed }: ReviewedMatch, now: number): State {
  if (postponed) return 'postponed'
  if (result) return 'marked'
  const status = statusAt({ kickoff: saved.kickoff, status: 'scheduled' }, now)
  return status === 'scheduled' ? 'upcoming' : status === 'started' ? 'playing' : 'waiting'
}

function MatchReview({ match, now, tz }: { match: ReviewedMatch; now: number; tz: string }) {
  const { saved, result, picks, lessons } = match
  const { right, marked } = tally([match])
  const state = stateOf(match, now)
  const open = picks.filter((p) => p.mark === null).length
  return (
    <article className="flex min-w-0 flex-col rounded-2xl bg-surface p-4 shadow-[0_4px_0_rgb(5_34_18/0.4)]">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-mute">
        <span className="truncate">{leagueName(saved.league)}{!result && <span className="num">, {kickoffTime(saved.kickoff, tz)}</span>}</span>
        {state === 'marked' ? <span className="num font-semibold text-ink">{right} of {marked} right{open > 0 && <span className="font-normal text-mute">, {open} waiting</span>}</span> : <Badge tone={STATES[state].tone}>{STATES[state].text}</Badge>}
      </div>
      <h3 className="mb-2 flex items-baseline justify-between gap-3 text-2xl leading-tight">
        <span className="text-balance">{saved.home} vs {saved.away}</span>
        {result && <span className="num shrink-0">{result.ft[0]}:{result.ft[1]}</span>}
      </h3>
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

const VERDICT: Record<TypeRecord['verdict'], { text: string; tone: Tone }> = {
  early: { text: 'Too early to say', tone: 'plain' }, fine: { text: 'On track', tone: 'pos' }, confident: { text: 'We are too confident', tone: 'neg' }, careful: { text: 'We are too careful', tone: 'warn' },
}

function Learning({ types }: { types: readonly TypeRecord[] }) {
  return (
    <Panel title="What we are learning" note={`“We said” is the average chance we gave. “Came in” is how often it happened. The closer they are, the better the model. A kind of pick is judged only after ${MIN_MATCHES} matches, because a few days can be luck.`} className="mb-6">
      <div className="-mx-1 overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line"><th className={th}>Kind of pick</th><th className={cx(th, 'text-right')}>We said</th><th className={cx(th, 'text-right')}>Came in</th><th className={cx(th, 'text-right')}>Right</th><th className={th}>Verdict</th></tr></thead>
          <tbody>
            {types.map((t) => (
              <tr key={t.name} className="border-b border-line last:border-0">
                <td className={cx(td, 'font-medium')}>{t.name}</td>
                <td className={cx(td, 'num text-right')}>{pct(t.expected, 0)}</td>
                <td className={cx(td, 'num text-right')}>{pct(t.right / t.marked, 0)}</td>
                <td className={cx(td, 'num text-right whitespace-nowrap')}>{t.right} of {t.marked}</td>
                <td className={td}><Badge tone={VERDICT[t.verdict].tone}>{VERDICT[t.verdict].text}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function Day({ day, open, now, tz }: { day: ReviewedDay; open: boolean; now: number; tz: string }) {
  const { right, marked } = tally(day.matches)
  return (
    <details open={open} className="mb-6">
      <summary className="mb-4 rounded-xl bg-night px-4 py-3 text-white">
        <h2 className="inline text-2xl">{slateTitle(day.date)}</h2>
        <span className="num ml-3 text-sm">{marked ? `${right} of ${marked} right (${pct(right / marked, 0)})` : day.matches.some((m) => stateOf(m, now) === 'waiting') ? 'Waiting for results' : `${day.matches.length} ${day.matches.length === 1 ? 'game' : 'games'}, no results yet`}</span>
      </summary>
      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">{day.matches.map((m) => <MatchReview key={m.saved.id} match={m} now={now} tz={tz} />)}</div>
    </details>
  )
}

export function History({ days, types }: { days: ReviewedDay[]; types: TypeRecord[] }) {
  const { ready, timezone } = useApp()
  const now = useNow()
  const [league, setLeague] = useState<LeagueFilter>('all')
  if (!ready) return <div aria-busy="true" aria-label="Loading prediction history" className="h-96 animate-pulse rounded-2xl bg-surface" />
  const shown = days.map((d) => ({ ...d, matches: d.matches.filter((m) => league === 'all' || m.saved.league === league) })).filter((d) => d.matches.length)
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
        Today’s games and their picks, then every earlier day. Picks are saved before kickoff and never changed. They get a tick or a cross once the result is in, usually the next morning. The percentage is the chance we gave a pick.
      </PageTitle>
      {types.length > 0 && <Learning types={types} />}
      {shown.length > 0 ? shown.map((d, i) => <Day key={d.date} day={d} open={i === 0 || i === latest} now={now} tz={timezone} />) : (
        <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center">
          <p className="font-medium">No saved picks yet</p>
        </div>
      )}
    </>
  )
}
