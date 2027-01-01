'use client'

import { ChevronDown, ChevronRight, Info, Users } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { kickoffTime } from '@/lib/data/dates'
import { leagueName, type Match } from '@/lib/data/types'
import { timesUsual, type Analysis } from '@/lib/model/analyse'
import { priceCard, type CardPrices } from '@/lib/model/price-card'
import { matchKits } from '@/lib/kits'
import { pct } from '@/lib/format'
import { meaning } from '@/lib/model/meaning'
import { onSportyBet } from '@/lib/sportybet'
import { Odds, box } from '../odds'
import { Badge, Chance, Modal, Tip, cx } from '../ui'
import { Shirt } from '../kit'
import { LineupsView, notStarting } from './lineups'
import { LiveSummary, StandingLine } from './standing'
import type { SavedCard } from './use-slate'

const STATUS = { scheduled: null, started: 'In play', finished: 'Finished', postponed: 'Postponed' } as const

/** The result, total goals, a side's goals and corners, which most people look for first. The rest open on request, which keeps a full Saturday short enough to scan. */
const FIRST = 4

/** Says what a two-part pick needs, and where the same bet is on SportyBet. */
function Where({ id, label, why, match }: { id: string; label: string; why?: string; match: Match }) {
  const usual = onSportyBet(id, match.home.short, match.away.short)
  const scorer = id.startsWith('player:') && id.endsWith(':goals1') && match.offer?.scorer
  const at = scorer ? { path: ['Markets', 'Players', scorer, id.split(':')[2]!], note: undefined } : usual
  const place = at ? (
    <>
      <span className="block">{at.path.slice(0, -1).join(' › ')}</span>
      <span className="block font-semibold text-ink">{at.path.at(-1)}</span>
      {at.note && <span className="mt-1 block">{at.note}</span>}
    </>
  ) : 'We have not seen this bet on SportyBet yet.'
  const means = meaning(id, label)
  const found = why ? <>{place}<span className="mt-1.5 block border-t border-edge pt-1.5">{why}</span></> : place
  const text = means ? <>{means}<span className="mt-1.5 mb-0.5 block border-t border-edge pt-1.5 font-semibold text-ink">On SportyBet</span>{found}</> : found
  return (
    <Tip title={means ? 'What it means' : 'On SportyBet'} text={text} label={`${means ? `What ${label} means, and where` : `Where`} to find ${means ? 'it' : label} on SportyBet`} className="grid w-6 shrink-0 cursor-help place-items-center text-faint hover:text-pos">
      <Info size={14} aria-hidden />
    </Tip>
  )
}

/** True for a player pick when the announced lineup leaves the player out. */
function benched(match: Match, id: string): boolean {
  const [kind, team, name] = id.split(':')
  return kind === 'player' && notStarting(match, team!, name!)
}

/** Says when the picks were worked out again from the real lineups, or that they are about to be. */
function Basis({ match, saved, tz }: { match: Match; saved?: SavedCard; tz: string }) {
  const text = saved?.basis === 'real' ? <>Picks updated from the real lineups at <span className="num">{kickoffTime(saved.savedAt, tz)}</span></>
    : saved && match.lineups && match.status === 'scheduled' ? 'Lineups are out. New picks are on the way.' : null
  return text && <p className="border-b border-line bg-pos/10 px-4 py-1.5 text-xs font-medium text-ink">{text}</p>
}

function Picks({ match, analysis, ticked, onTick }: { match: Match; analysis: Analysis; ticked: string[]; onTick: (ids: string[]) => void }) {
  const { card } = analysis
  const [open, setOpen] = useState(false)
  const id = useId()
  const { prices } = pricesOf(analysis)
  const hidden = card.slice(FIRST)
  const value = analysis.action !== 'PASS' && analysis.best?.odds ? { ...analysis.best, odds: analysis.best.odds.toFixed(2) } : null
  const hiddenTicks = hidden.filter((c) => ticked.includes(c.id)).length
  return (
    <>
      <ul id={id} className="px-1.5 pt-1.5">
        {(open ? card : card.slice(0, FIRST)).map((line, i) => {
          const on = ticked.includes(line.id)
          return (
            <li key={line.id}>
              <div className={cx('flex min-h-8 items-stretch rounded-lg text-sm leading-tight', on ? 'bg-pos/10' : 'hover:bg-canvas')}>
                <label htmlFor={`${id}${line.id}`} className="flex min-w-0 cursor-pointer items-center gap-2.5 py-1 pl-2.5">
                  <input id={`${id}${line.id}`} type="checkbox" className={box} checked={on} onChange={() => onTick(on ? ticked.filter((x) => x !== line.id) : [...ticked, line.id])} />
                  <span className={cx('min-w-0 font-medium', line.label.length + (line.note ? line.note.length + 3 : 0) > 26 && 'text-[0.8125rem] tracking-tight')}>{line.label}{line.note && <span className="font-normal text-mute"> ({line.note})</span>}{benched(match, line.id) && <span className="block text-xs font-semibold text-neg">Not in the starting lineup</span>}<StandingLine match={match} id={line.id} /></span>
                </label>
                <Where id={line.id} label={line.label} why={line.why} match={match} />
                <label htmlFor={`${id}${line.id}`} className="flex flex-1 cursor-pointer items-center justify-end gap-1 py-1 pr-2.5">
                  <Chance p={line.p} />
                  <Odds price={prices[i]!} className="w-12 text-right font-semibold" />
                </label>
              </div>
            </li>
          )
        })}
      </ul>
      {hidden.length > 0 && (
        <>
        {open && value && (
          <p className="mx-4 mt-1.5 mb-1 text-sm text-mute">
            <span className="font-semibold text-ink">Value bet: {value.label} at <span className="num">{value.odds}</span>.</span> We give it a {pct(value.model, 0)} chance{value.model < 0.5 ? ', so it will probably lose' : ''}, but the odds pay more than we think they should.{analysis.action === 'WAIT FOR LINEUPS' && ' Wait for the lineups first.'}
          </p>
        )}
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="mx-1.5 mb-1.5 flex min-h-8 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium text-pos hover:bg-canvas">
          <ChevronDown size={16} className={cx('shrink-0 transition-transform', open && 'rotate-180')} aria-hidden />
          <span className="whitespace-nowrap">{open ? 'Show fewer' : `${hidden.length} more picks`}</span>{!open && hiddenTicks > 0 && <span className="font-normal text-mute">{hiddenTicks} ticked</span>}
          {!open && value && <span className="ml-auto min-w-0 truncate text-xs font-normal text-mute">Value bet: {value.label} <span className="num font-semibold text-ink">{value.odds}</span></span>}
        </button>
        </>
      )}
    </>
  )
}

const priced = new WeakMap<Analysis, CardPrices>()
/** Prices for a card, worked out once and shared with the floating total. */
export function pricesOf(analysis: Analysis): CardPrices {
  const found = priced.get(analysis) ?? priceCard(analysis, analysis.card)
  priced.set(analysis, found)
  return found
}

/** Total odds for the ticked picks, or for all of them while none is ticked. */
function Slip({ analysis, ticked, onTick, children }: { analysis: Analysis; ticked: string[]; onTick: (ids: string[]) => void; children: ReactNode }) {
  const { card } = analysis
  const ids = card.map((c) => c.id)
  const n = ids.filter((x) => ticked.includes(x)).length
  const full = n === ids.length
  const total = pricesOf(analysis).total(n ? ticked : ids)
  return (
    <div className={cx('flex min-h-12 items-center gap-3 border-t px-4 py-2 text-sm', n ? 'on-grass border-transparent bg-night' : 'border-line bg-canvas')}>
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
        <input type="checkbox" className={box} aria-label={full ? 'Untick all picks' : `Tick all ${ids.length} picks`} checked={full} ref={(el) => { if (el) el.indeterminate = n > 0 && !full }} onChange={() => onTick(full ? [] : ids)} />
        <span aria-live="polite" className="min-w-0 leading-tight">
          <span className="font-semibold">{!n || full ? `All ${ids.length}` : `${n} ${n === 1 ? 'pick' : 'picks'}`}</span>{' '}
          {total ? <Odds price={total} className={cx('font-bold', n ? 'text-lg text-sun' : '')} /> : <span>cannot all land</span>}
          {total && n > 0 && <span className="ml-2 whitespace-nowrap text-mute"><span className="num">{pct(total.p, total.p < 0.1 ? 1 : 0)}</span> chance</span>}
        </span>
      </label>
      {children}
    </div>
  )
}

/** Opens both teams, or says when to expect them. */
function LineupsRow({ match }: { match: Match }) {
  const [open, setOpen] = useState(false)
  const out = match.lineups !== undefined
  const likely = match.status === 'scheduled' && match.likely?.home && match.likely.away
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Lineups for ${match.home.short} vs ${match.away.short}, ${out ? 'out now' : likely ? 'likely ones' : 'not out yet'}`} className="mt-auto flex min-h-10 items-center gap-2.5 border-t border-line px-4 text-left text-sm hover:bg-canvas">
        <Users size={16} className="shrink-0 text-pos" aria-hidden />
        <span className="font-semibold">Lineups</span>
        <span className={cx('ml-auto text-xs', out ? 'rounded bg-sun px-1.5 py-0.5 font-semibold text-night' : 'text-mute')}>{out ? 'Out now' : likely ? 'Likely ones' : match.league !== 'cymru' && match.status === 'scheduled' ? 'Not out yet' : 'Not available'}</span>
        <ChevronRight size={16} className="shrink-0 text-pos" aria-hidden />
      </button>
      {open && <Modal title={`${match.home.short} vs ${match.away.short}`} onClose={() => setOpen(false)}><LineupsView match={match} /></Modal>}
    </>
  )
}

/** Who referees and how many yellow cards they show. Left out until they are named. */
function RefereeRow({ match }: { match: Match }) {
  const { referee } = match
  return referee && (
    <p className="flex min-h-9 items-center gap-2.5 border-t border-line px-4 text-sm">
      <span className="mx-0.5 h-4 w-3 shrink-0 rounded-[2px] border border-edge bg-sun" aria-hidden />
      <span className="min-w-0 truncate"><span className="sr-only">Referee: </span>{referee.name}</span>
      {referee.record && <span className="ml-auto shrink-0 text-xs text-mute"><span className="num font-semibold text-ink">{referee.record.own.yellows.toFixed(1)}</span> yellows a match</span>}
    </p>
  )
}

interface Props {
  match: Match
  analysis: Analysis
  saved?: SavedCard
  tz: string
  onOpen: () => void
  /** Ids of the ticked picks. */
  ticked: string[]
  onTick: (ids: string[]) => void
}

export function MatchCard({ match, analysis, saved, tz, onOpen, ticked, onTick }: Props) {
  const { scores } = analysis
  const shown = scores.top ?? [...scores.wins.slice(0, 2), scores.draw]
  const clearest = shown.reduce((a, s) => (timesUsual(s) > timesUsual(a) ? s : a))
  const kits = matchKits(match.home.short, match.away.short)
  const sides = [match.home, match.away].map((team, i) => (
    <span key={team.id} className={cx('flex min-w-0 flex-col items-center gap-0.5', i === 1 && 'order-last')}>
      <Shirt kit={kits[i]!} className="h-11" />
      <span className="w-full truncate text-center font-display text-lg leading-tight font-bold">{team.short}</span>
    </span>
  ))
  return (
    <article className="flex w-full min-w-0 flex-col overflow-hidden rounded-2xl bg-surface shadow-[0_3px_0_rgb(5_34_18/0.4)]">
      <h2 className="relative bg-[#104a26] text-white">
        <svg viewBox="0 0 400 88" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
          <path d="M0 0h50v88H0zM100 0h50v88h-50zM200 0h50v88h-50zM300 0h50v88h-50z" fill="#14572d" />
          <path d="M200 0v88" stroke="#fff" strokeWidth="1.5" opacity="0.35" />
        </svg>
        <span className="sr-only">{match.home.short} vs {match.away.short}{match.live?.score && `, score ${match.live.score.join(' to ')}`}</span>
        <span className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 px-2 pt-2.5 pb-2" aria-hidden>
          {sides}
          <span className="num grid size-15 place-items-center rounded-full border-[1.5px] border-white/60 bg-night text-base font-bold text-sun">{match.live?.score ? match.live.score.join(':') : kickoffTime(match.kickoff, tz)}</span>
        </span>
      </h2>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2 text-xs text-mute">
        <span className="font-medium">{leagueName(match.league)}</span>
        {STATUS[match.status] && <Badge tone={match.status === 'started' ? 'warn' : 'plain'}>{match.status === 'started' && match.live?.minute ? `Live ${match.live.minute}’` : STATUS[match.status]}</Badge>}
        <span className="num ml-auto flex gap-x-2.5">
          <span className="sr-only">Scores that fit this match: </span>
          {shown.map((s) => <span key={`${s.h}:${s.a}`}><span className="font-semibold text-ink">{s.h}:{s.a}</span> {pct(s.p, 0)}</span>)}
          <Tip title="Goals we expect" label={`Goals we expect in ${match.home.short} vs ${match.away.short}`} className="-mx-1.5 -my-2 grid w-6 cursor-help place-items-center text-faint hover:text-pos" text={
            <>
              <span className="block">{match.home.short} <span className="num font-semibold text-ink">{scores.goals[0].toFixed(1)}</span>, {match.away.short} <span className="num font-semibold text-ink">{scores.goals[1].toFixed(1)}</span></span>
              <span className="mt-1 block">The chance of {clearest.h}:{clearest.a} is {pct(clearest.p, 0)}{timesUsual(clearest) >= 1.15 ? `, ${timesUsual(clearest).toFixed(1)} times that of an ordinary match` : ', about the same as in an ordinary match'}.</span>
            </>
          }>
            <Info size={14} aria-hidden />
          </Tip>
        </span>
      </div>
      {match.live?.detail ? <LiveSummary match={match} ids={analysis.card.map((c) => c.id)} /> : <Basis match={match} saved={saved} tz={tz} />}
      <Picks match={match} analysis={analysis} ticked={ticked} onTick={onTick} />
      <LineupsRow match={match} />
      <RefereeRow match={match} />
      <Slip analysis={analysis} ticked={ticked} onTick={onTick}>
        <button type="button" onClick={onOpen} aria-label={`Analysis of ${match.home.short} vs ${match.away.short}`} className="flex shrink-0 items-center gap-0.5 py-1 font-semibold text-pos hover:underline">Analysis<ChevronRight size={16} aria-hidden /></button>
      </Slip>
    </article>
  )
}
