'use client'

import { kickoffTime } from '@/lib/data/dates'
import { leagueName, type Match } from '@/lib/data/types'
import type { Analysis } from '@/lib/model/analyse'
import { matchKits } from '@/lib/kits'
import { pct } from '@/lib/format'
import { Badge, cx } from '../ui'
import { Shirt } from '../kit'
import { ActionBadge } from './badges'

const STATUS = { scheduled: null, started: 'In play', finished: 'Finished', postponed: 'Postponed' } as const

export function MatchCard({ match, analysis, tz, onOpen }: { match: Match; analysis: Analysis; tz: string; onOpen: () => void }) {
  const { scores } = analysis
  const [homeKit, awayKit] = matchKits(match.home.short, match.away.short)
  return (
    <button type="button" onClick={onOpen} className="group flex w-full flex-col overflow-hidden rounded-2xl bg-surface text-left shadow-[0_4px_0_rgb(5_34_18/0.4)] transition-transform hover:-translate-y-1">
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
      <span className="flex w-full flex-1 flex-col p-4">
        <span className="mb-1.5 flex w-full items-center gap-2 text-xs text-mute">
          <span className="truncate">{leagueName(match.league)}</span>
          <span className="ml-auto">{STATUS[match.status] ?? (match.odds ? <ActionBadge action={analysis.action} /> : <Badge>No odds</Badge>)}</span>
        </span>
        <span className="mb-2.5 font-display text-2xl leading-tight font-bold text-balance">{match.home.short} vs {match.away.short}</span>
        <span className="-mt-2 mb-3 text-sm text-mute">
          <span className="block">Likeliest {scores.favorite} wins:{scores.wins.map((s, i) => (
            <span key={`${s.h}:${s.a}`}> <span className="whitespace-nowrap"><span className={cx('num', i === 0 && 'font-semibold text-ink')}>{s.h}:{s.a}</span> ({pct(s.p, 0)}){i < scores.wins.length - 1 && ','}</span></span>
          ))}</span>
          <span className="block">Likeliest draw: <span className="num">{scores.draw.h}:{scores.draw.a}</span> ({pct(scores.draw.p, 0)})</span>
        </span>
        <span className="flex flex-col gap-0.5 text-[0.9375rem] leading-snug">
          {analysis.card.map((line) => (
            <span key={line.label} className={cx('-mx-2 flex items-baseline justify-between gap-2 rounded-md px-2 py-0.5', line.likely && 'bg-sun')}>
              <span className="font-semibold">{line.label}{line.note && <span className={cx('text-sm font-normal', line.likely ? 'text-ink' : 'text-mute')}> ({line.note})</span>}</span>
              <span className={cx('num text-sm', line.likely ? 'font-semibold' : 'text-mute')}><span className="sr-only">Chance </span>{pct(line.p, 0)}</span>
            </span>
          ))}
        </span>
        <span className="mt-auto pt-3.5 text-xs text-mute">
          {analysis.action !== 'PASS' && analysis.best?.odds && (
            <span className="mb-2 block rounded-md border border-pos/40 px-2 py-1.5 text-sm text-ink">
              Good value: <span className="font-semibold">{analysis.best.label}</span> at <span className="num font-semibold">{analysis.best.odds.toFixed(2)}</span>
            </span>
          )}
          <span className="font-semibold text-pos group-hover:underline">Open analysis</span>
        </span>
      </span>
    </button>
  )
}
