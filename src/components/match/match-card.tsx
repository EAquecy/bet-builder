'use client'

import { useMemo } from 'react'
import { kickoffTime } from '@/lib/data/dates'
import { leagueName, type Match } from '@/lib/data/types'
import type { Analysis } from '@/lib/model/analyse'
import { priceCard, type Price } from '@/lib/model/price-card'
import { matchKits } from '@/lib/kits'
import { pct } from '@/lib/format'
import { Badge, cx } from '../ui'
import { Shirt } from '../kit'
import { ActionBadge } from './badges'

const STATUS = { scheduled: null, started: 'In play', finished: 'Finished', postponed: 'Postponed' } as const

const oddsText = ({ odds, estimated }: Price) => `${estimated ? '~' : ''}${odds >= 100 ? odds.toFixed(0) : odds.toFixed(2)}`

function Odds({ price, className }: { price: Price; className?: string }) {
  return <span className={cx('num', className)} title={price.estimated ? 'Our estimate' : 'Best bookmaker price found'}><span className="sr-only">{price.estimated ? 'Estimated odds ' : 'Bookmaker odds '}</span>{oddsText(price)}</span>
}

const box = 'size-4.5 shrink-0 accent-pos'

function Picks({ analysis, ticked, onTick }: { analysis: Analysis; ticked: string[]; onTick: (ids: string[]) => void }) {
  const { card } = analysis
  const chosen = card.filter((c) => ticked.includes(c.id))
  const { prices, total: totalOf } = useMemo(() => priceCard(analysis, card), [analysis, card])
  const all = totalOf(card.map((c) => c.id))
  const total = totalOf(ticked)
  const full = chosen.length === card.length
  return (
    <>
      <ul className="flex flex-col gap-0.5 text-[0.9375rem] leading-snug">
        {card.map((line, i) => (
          <li key={line.id}>
            <label className={cx('-mx-2 flex cursor-pointer items-center gap-2 rounded-md px-2 py-1', line.likely ? 'bg-sun' : 'hover:bg-raised')}>
              <input type="checkbox" className={box} checked={ticked.includes(line.id)} onChange={(e) => onTick(e.target.checked ? [...ticked, line.id] : ticked.filter((x) => x !== line.id))} />
              <span className="min-w-0 flex-1 font-semibold">{line.label}{line.note && <span className={cx('text-sm font-normal', line.likely ? 'text-ink' : 'text-mute')}> ({line.note})</span>}</span>
              <span className={cx('num text-sm', line.likely ? 'text-ink' : 'text-mute')}><span className="sr-only">Chance </span>{pct(line.p, 0)}</span>
              <Odds price={prices[i]!} className="w-13 text-right text-sm font-semibold" />
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm">
        <label className="flex cursor-pointer items-center gap-2">
          <input type="checkbox" className={box} checked={full} ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && !full }} onChange={() => onTick(full ? [] : card.map((c) => c.id))} />
          <span className="flex-1 font-semibold">All {card.length} together</span>
          {all ? <Odds price={all} className="font-semibold" /> : <span className="text-mute">Cannot all land</span>}
        </label>
        <div aria-live="polite" className="mt-2 border-t border-line pt-2">
          {!chosen.length ? (
            <p className="text-mute">Tick picks to see their total odds.</p>
          ) : !total ? (
            <p className="text-neg">These picks cannot all land. Untick one.</p>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p><span className="font-semibold">Your {chosen.length} {chosen.length === 1 ? 'pick' : 'picks'}</span> <span className="block text-xs text-mute"><span className="num">{pct(total.p, total.p < 0.1 ? 1 : 0)}</span> chance {chosen.length === 1 ? 'it lands' : 'they all land'}</span></p>
              <Odds price={total} className="rounded-lg bg-night px-2.5 py-1 text-lg font-bold text-sun" />
            </div>
          )}
        </div>
      </div>
    </>
  )
}

interface Props {
  match: Match
  analysis: Analysis
  tz: string
  onOpen: () => void
  /** Ids of the ticked picks. */
  ticked: string[]
  onTick: (ids: string[]) => void
}

export function MatchCard({ match, analysis, tz, onOpen, ticked, onTick }: Props) {
  const { scores } = analysis
  const [homeKit, awayKit] = matchKits(match.home.short, match.away.short)
  return (
    <article className="flex w-full flex-col overflow-hidden rounded-2xl bg-surface shadow-[0_4px_0_rgb(5_34_18/0.4)]">
      <span className="relative block w-full bg-[#2f9c4c]">
        <svg viewBox="0 0 320 96" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden>
          <path d="M0 0h40v96H0zM80 0h40v96H80zM160 0h40v96h-40zM240 0h40v96h-40z" fill="#37a956" />
          <path d="M6 6h308v84H6zM160 6v84M6 24h34v48H6M314 24h-34v48h34" fill="none" stroke="#fff" strokeWidth="2" opacity="0.8" />
          <circle cx="160" cy="48" r="33" fill="#0d3b22" stroke="#fff" strokeWidth="2" />
        </svg>
        <span className="relative grid h-28 grid-cols-[1fr_auto_1fr] items-center">
          <Shirt kit={homeKit} className="shirt shirt-home h-19 justify-self-center" />
          <span className="num w-20 text-center text-lg font-bold text-sun">{kickoffTime(match.kickoff, tz)}</span>
          <Shirt kit={awayKit} className="shirt shirt-away h-19 justify-self-center" />
        </span>
      </span>
      <div className="flex w-full flex-1 flex-col p-4">
        <span className="mb-1.5 flex w-full items-center gap-2 text-xs text-mute">
          <span className="truncate">{leagueName(match.league)}</span>
          <span className="ml-auto">{STATUS[match.status] ?? (match.odds ? <ActionBadge action={analysis.action} /> : <Badge>No odds</Badge>)}</span>
        </span>
        <h2 className="mb-2.5 text-2xl leading-tight text-balance">{match.home.short} vs {match.away.short}</h2>
        <span className="-mt-2 mb-3 text-sm text-mute">
          <span className="block">Likeliest {scores.favorite} wins:{scores.wins.map((s, i) => (
            <span key={`${s.h}:${s.a}`}> <span className="whitespace-nowrap"><span className={cx('num', i === 0 && 'font-semibold text-ink')}>{s.h}:{s.a}</span> ({pct(s.p, 0)}){i < scores.wins.length - 1 && ','}</span></span>
          ))}</span>
          <span className="block">Likeliest draw: <span className="num">{scores.draw.h}:{scores.draw.a}</span> ({pct(scores.draw.p, 0)})</span>
        </span>
        <Picks analysis={analysis} ticked={ticked} onTick={onTick} />
        <div className="mt-auto pt-3.5">
          {analysis.action !== 'PASS' && analysis.best?.odds && (
            <p className="mb-2 rounded-md border border-pos/40 px-2 py-1.5 text-sm">
              Good value: <span className="font-semibold">{analysis.best.label}</span> at <span className="num font-semibold">{analysis.best.odds.toFixed(2)}</span>
            </p>
          )}
          <button type="button" onClick={onOpen} aria-label={`Open analysis of ${match.home.short} vs ${match.away.short}`} className="py-1 text-sm font-semibold text-pos hover:underline">Open analysis</button>
        </div>
      </div>
    </article>
  )
}
