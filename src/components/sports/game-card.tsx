'use client'

import { ChevronDown, ChevronRight, Info, Users } from 'lucide-react'
import { useId, useState } from 'react'
import { kickoffTime } from '@/lib/data/dates'
import { pct } from '@/lib/format'
import type { OtherSport } from '@/lib/sports/config'
import { LEADS } from '@/lib/sports/markets'
import { priceOf, totalOf } from '@/lib/sports/price'
import type { SportPick } from '@/lib/sports/types'
import { Odds, box } from '../odds'
import { Chance, Modal, Tip, cx } from '../ui'
import { Fives } from './fives'
import { Emblem, PickInfo, StateBadge, vs } from './parts'
import type { SportRow } from './use-sport'

/** The floor or the court behind the two names. */
const FLOORS = {
  nba: <><path d="M0 0h400v88H0z" fill="#8a4a1c" /><path d="M0 0h50v88H0zM100 0h50v88h-50zM200 0h50v88h-50zM300 0h50v88h-50z" fill="#7f4319" /><path d="M200 0v88M0 14q64 30 0 60M400 14q-64 30 0 60" fill="none" stroke="#fff" strokeWidth="1.500" opacity="0.45" /></>,
  tennis: <><path d="M0 0h400v88H0z" fill="#1c4f91" /><path d="M22 10h356v68H22z" fill="#2866b4" /><path d="M22 10h356v68H22zM110 10v68M290 10v68M110 44h180" fill="none" stroke="#fff" strokeWidth="1.500" opacity="0.18" /><path d="M200 2v84" stroke="#fff" strokeWidth="2" opacity="0.7" /></>,
}

const SURFACES: Record<string, string> = { hard: 'Hard court', clay: 'Clay', grass: 'Grass', carpet: 'Carpet' }
export const surfaceName = (s: string) => SURFACES[s.split(/[_ ]/)[0]!.toLowerCase()] ?? 'Hard court'

function Expected({ row }: { row: SportRow }) {
  const { model, home, away, facts } = row.game
  if (model.sport === 'tennis') return <span className="ml-auto">{surfaceName(facts.tennis?.surface ?? '')}{model.bestOf === 5 && ', best of 5'}</span>
  return (
    <span className="num ml-auto flex items-center">
      <span className="sr-only">Points we expect: </span><span className="font-semibold text-ink">{model.points.map((x) => Math.round(x)).join('–')}</span><span className="ml-1">expected</span>
      <Tip title="Points we expect" label={`Points we expect in ${vs(row.game)}`} className="-my-2 -mr-1.5 grid w-6 cursor-help place-items-center text-faint hover:text-accent" text={<>{home.short} <span className="num font-semibold text-ink">{model.points[0].toFixed(1)}</span>, {away.short} <span className="num font-semibold text-ink">{model.points[1].toFixed(1)}</span>. An average from thousands of simulated games. NBA totals usually land within about 19 points of it.</>}><Info size={14} aria-hidden /></Tip>
    </span>
  )
}

function Picks({ row, ticked, onTick }: { row: SportRow; ticked: string[]; onTick: (ids: string[]) => void }) {
  const { card } = row.game
  const [open, setOpen] = useState(false)
  const id = useId()
  const hidden = card.slice(LEADS)
  const hiddenTicks = hidden.filter((c) => ticked.includes(c.id)).length
  return (
    <>
      <ul id={id} className="px-1.5 pt-1.5">
        {(open ? card : card.slice(0, LEADS)).map((pick: SportPick) => {
          const on = ticked.includes(pick.id)
          return (
            <li key={pick.id}>
              <div className={cx('flex min-h-8 items-stretch rounded-lg text-sm leading-tight', on ? 'bg-accent/15' : 'hover:bg-canvas')}>
                <label htmlFor={`${id}${pick.id}`} className="flex min-w-0 cursor-pointer items-center gap-2.5 py-1 pl-2.5">
                  <input id={`${id}${pick.id}`} type="checkbox" className={box} checked={on} onChange={() => onTick(on ? ticked.filter((x) => x !== pick.id) : [...ticked, pick.id])} />
                  <span className={cx('min-w-0 font-medium', pick.label.length > 26 && 'text-[0.8125rem] tracking-tight')}>{pick.label}</span>
                </label>
                <PickInfo pick={pick} game={row.game} />
                <label htmlFor={`${id}${pick.id}`} className="flex flex-1 cursor-pointer items-center justify-end gap-1 py-1 pr-2.5"><Chance p={pick.p} /><Odds price={priceOf(pick)} className="w-12 text-right font-semibold" /></label>
              </div>
            </li>
          )
        })}
      </ul>
      {hidden.length > 0 && (
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="mx-1.5 mb-1.5 flex min-h-8 items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-medium text-accent hover:bg-canvas">
          <ChevronDown size={16} className={cx('shrink-0 transition-transform', open && 'rotate-180')} aria-hidden />
          {open ? 'Show fewer' : `${hidden.length} more picks`}{!open && hiddenTicks > 0 && <span className="font-normal text-mute">{hiddenTicks} ticked</span>}
        </button>
      )}
    </>
  )
}

/** The likely fives of an NBA game, with who is out. */
function FivesRow({ row }: { row: SportRow }) {
  const [open, setOpen] = useState(false)
  const nba = row.game.facts.nba
  if (!nba) return null
  const out = nba.absent.flat().filter((x) => x.status === 'out').length
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Likely lineups for ${vs(row.game)}`} className="mt-auto flex min-h-10 items-center gap-2.5 border-t border-line px-4 text-left text-sm hover:bg-canvas">
        <Users size={16} className="shrink-0 text-accent" aria-hidden /><span className="font-semibold">Lineups</span>
        <span className="ml-auto text-xs text-mute">Likely ones{nba.newsAt && `, ${out} out`}</span><ChevronRight size={16} className="shrink-0 text-accent" aria-hidden />
      </button>
      {open && <Modal title={vs(row.game)} onClose={() => setOpen(false)}><Fives game={row.game} /></Modal>}
    </>
  )
}

interface Props { sport: OtherSport; row: SportRow; tz: string; ticked: string[]; onTick: (ids: string[]) => void; onOpen: () => void }

export function GameCard({ sport, row, tz, ticked, onTick, onOpen }: Props) {
  const { game, live, state } = row
  const ids = game.card.map((c) => c.id)
  const chosen = game.card.filter((c) => ticked.includes(c.id))
  const [n, full] = [chosen.length, chosen.length === ids.length]
  const total = !n || full ? game.all : totalOf(game, chosen)
  return (
    <article className="flex w-full min-w-0 flex-col overflow-hidden rounded-2xl bg-surface shadow-[0_3px_0_rgb(0_0_0/0.35)]">
      <h2 className="relative text-white">
        <svg viewBox="0 0 400 88" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>{FLOORS[sport]}</svg>
        <span className="sr-only">{vs(game)}{live && `, score ${live.score.join(' to ')}`}</span>
        <span className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 px-2 pt-2.5 pb-2" aria-hidden>
          {[game.home, game.away].map((side, i) => (
            <span key={side.id} className={cx('flex min-w-0 flex-col items-center gap-0.5', i === 1 && 'order-last')}>
              <span className="grid h-11 place-items-center"><Emblem sport={sport} side={side} className="h-11" /></span>
              <span className="w-full truncate text-center font-display text-lg leading-tight font-bold">{side.short}{side.rank && <span className="num ml-1 text-xs font-normal">#{side.rank}</span>}</span>
            </span>
          ))}
          <span className={cx('num grid size-15 place-items-center text-base font-bold', sport === 'nba' ? 'rounded-lg border-[1.5px] border-white/50 bg-night text-sun' : 'rounded-full bg-sun text-night shadow-[inset_-4px_-4px_0_rgb(0_0_0/0.12)]')}>{live ? live.score.join(':') : kickoffTime(game.start, tz)}</span>
        </span>
      </h2>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2 text-xs text-mute">
        <span className="font-medium">{game.group}</span>{state !== 'before' && <StateBadge state={state} />}<Expected row={row} />
      </div>
      <Picks row={row} ticked={ticked} onTick={onTick} />
      <FivesRow row={row} />
      <div className={cx('flex min-h-12 items-center gap-3 border-t px-4 py-2 text-sm', n ? 'on-grass border-transparent bg-night' : 'border-line bg-canvas')}>
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
          <input type="checkbox" className={box} aria-label={full ? 'Untick all picks' : `Tick all ${ids.length} picks`} checked={full} ref={(el) => { if (el) el.indeterminate = n > 0 && !full }} onChange={() => onTick(full ? [] : ids)} />
          <span aria-live="polite" className="min-w-0 leading-tight">
            <span className="font-semibold">{!n || full ? `All ${ids.length}` : `${n} ${n === 1 ? 'pick' : 'picks'}`}</span>{' '}
            {total ? <Odds price={total} className={cx('font-bold', n > 0 && 'text-lg text-sun')} /> : <span>cannot all land</span>}
            {total && n > 0 && <span className="ml-2 whitespace-nowrap text-mute"><span className="num">{pct(total.p, total.p < 0.1 ? 1 : 0)}</span> chance</span>}
          </span>
        </label>
        <button type="button" onClick={onOpen} aria-label={`Analysis of ${vs(game)}`} className="flex shrink-0 items-center gap-0.5 py-1 font-semibold text-accent hover:underline">Analysis<ChevronRight size={16} aria-hidden /></button>
      </div>
    </article>
  )
}
