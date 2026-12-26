'use client'

import { kickoffTime } from '@/lib/data/dates'
import { LEAGUES, type Match } from '@/lib/data/types'
import { pct, points } from '@/lib/format'
import type { Analysis, PricedOutcome } from '@/lib/model/analyse'
import { clashTag } from '@/lib/model/tactics'
import { Badge, Term, cx, td, th, toneOf, toneText } from '../ui'
import { ActionBadge, RiskBadge } from './badges'

export interface Row {
  match: Match
  analysis: Analysis
}

function Triple({ outcomes, best, value }: { outcomes: PricedOutcome[]; best: PricedOutcome | null; value: (o: PricedOutcome) => string }) {
  return (
    <span className="num inline-grid grid-cols-3 gap-x-3 text-right">
      {outcomes.map((o) => <span key={o.side} className={o.side === best?.side ? 'font-semibold text-ink' : 'text-mute'}>{value(o)}</span>)}
    </span>
  )
}

export function Scanner({ rows, tz, onOpen }: { rows: Row[]; tz: string; onOpen: (id: string) => void }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
      <table className="w-full min-w-[1180px] text-sm">
        <thead className="border-b border-line">
          <tr>
            <th className={th}>Kickoff</th>
            <th className={th}>Matchup</th>
            <th className={th}>Formation clash</th>
            <th className={th}>Odds (H / D / A)</th>
            <th className={th}><Term k="sharp">Sharp probability</Term></th>
            <th className={th}>Model probability</th>
            <th className={cx(th, 'text-right')}><Term k="gap">Gap</Term></th>
            <th className={cx(th, 'text-right')}><Term k="ev">EV</Term></th>
            <th className={th}><Term k="rotation">Rotation</Term></th>
            <th className={th}>Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map(({ match, analysis }) => {
            const { best } = analysis
            return (
              <tr key={match.id} onClick={() => onOpen(match.id)} className="cursor-pointer hover:bg-raised/60">
                <td className={cx(td, 'num')}>{kickoffTime(match.kickoff, tz)}</td>
                <td className={td}>
                  <button type="button" className="text-left font-medium whitespace-nowrap hover:underline" onClick={(e) => { e.stopPropagation(); onOpen(match.id) }}>
                    {match.home.short} vs {match.away.short}
                  </button>
                  <div className="text-xs text-faint">{LEAGUES.find((l) => l.id === match.league)!.name}</div>
                </td>
                <td className={cx(td, 'whitespace-nowrap')}>
                  <span className="num">{clashTag(match.home.coach, match.away.coach)}</span>
                  <div className="text-xs text-faint">{match.home.coach?.name.split(' ').slice(1).join(' ') ?? '?'} v {match.away.coach?.name.split(' ').slice(1).join(' ') ?? '?'}</div>
                </td>
                <td className={td}><Triple outcomes={analysis.outcomes} best={best} value={(o) => o.odds?.toFixed(2) ?? '–'} /></td>
                <td className={td}><Triple outcomes={analysis.outcomes} best={best} value={(o) => (o.sharp === null ? '–' : pct(o.sharp, 0))} /></td>
                <td className={td}><Triple outcomes={analysis.outcomes} best={best} value={(o) => pct(o.model, 0)} /></td>
                <td className={cx(td, 'num text-right', toneText[toneOf(best?.gap ?? 0)])}>{best ? points(best.gap!) : '–'}</td>
                <td className={cx(td, 'num text-right', toneText[toneOf(best?.ev ?? 0)])}>{best ? pct(best.ev!, 1, true) : '–'}</td>
                <td className={td}><RiskBadge risk={analysis.rotation.worst} /></td>
                <td className={td}>{match.odds ? <ActionBadge action={analysis.action} /> : <Badge>No odds</Badge>}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
