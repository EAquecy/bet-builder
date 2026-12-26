'use client'

import { kickoffTime } from '@/lib/data/dates'
import { leagueName, type Match } from '@/lib/data/types'
import type { Analysis } from '@/lib/model/analyse'
import { ActionBadge } from './badges'

const STATUS = { scheduled: null, started: 'In play', finished: 'Finished', postponed: 'Postponed' } as const

export function MatchCard({ match, analysis, tz, onOpen }: { match: Match; analysis: Analysis; tz: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="group flex w-full flex-col rounded-lg border border-line bg-surface p-4 text-left transition-colors hover:border-faint">
      <span className="mb-3 flex w-full items-center gap-2 text-xs text-mute">
        <span className="num text-sm text-ink">{kickoffTime(match.kickoff, tz)}</span>
        <span className="truncate">{leagueName(match.league)}</span>
        <span className="ml-auto">{STATUS[match.status] ?? <ActionBadge action={analysis.action} />}</span>
      </span>
      <span className="mb-2.5 text-lg leading-snug font-semibold text-balance">{match.home.short} vs {match.away.short}</span>
      <span className="flex flex-col gap-1.5 text-[0.9375rem] leading-snug">
        {analysis.card.map((line) => (
          <span key={line.label}>
            <span className="text-mute">{line.label}:</span> <span className="font-medium">{line.value}</span>
          </span>
        ))}
      </span>
      <span className="mt-3.5 text-xs text-faint group-hover:text-ink">
        {analysis.action !== 'PASS' && analysis.best?.odds ? `Price edge: ${analysis.best.label} at ${analysis.best.odds.toFixed(2)}. ` : ''}Open analysis
      </span>
    </button>
  )
}
