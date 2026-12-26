'use client'

import { useState } from 'react'
import { kickoffTime } from '@/lib/data/dates'
import { LEAGUES, type Match } from '@/lib/data/types'
import { pct, points } from '@/lib/format'
import type { Analysis, PricedOutcome } from '@/lib/model/analyse'
import { clashTag } from '@/lib/model/tactics'
import { Badge, Button, Term, cx, td, th, toneOf, toneText } from '../ui'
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

function FullTable({ rows, tz, onOpen }: { rows: Row[]; tz: string; onOpen: (id: string) => void }) {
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

/** One question per match: do the best odds pay more than the model thinks they should? */
function SimpleTable({ rows, tz, onOpen }: { rows: Row[]; tz: string; onOpen: (id: string) => void }) {
  const sorted = [...rows].sort((a, b) => (b.analysis.best?.gap ?? -1) - (a.analysis.best?.gap ?? -1))
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <table className="w-full text-sm">
        <thead className="border-b border-line">
          <tr>
            <th className={th}>Match</th>
            <th className={cx(th, 'max-sm:hidden')}>Best-priced result</th>
            <th className={cx(th, 'text-right')}>Must win</th>
            <th className={cx(th, 'text-right')}>Model says</th>
            <th className={cx(th, 'text-right max-sm:hidden')}>Difference</th>
            <th className={cx(th, 'max-sm:hidden')}>Verdict</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {sorted.map(({ match, analysis }) => {
            const { best } = analysis
            const verdict = match.odds ? <ActionBadge action={analysis.action} /> : <Badge>No odds</Badge>
            const pick = best?.odds ? <>{best.label} at <span className="num">{best.odds.toFixed(2)}</span></> : null
            return (
              <tr key={match.id} onClick={() => onOpen(match.id)} className="cursor-pointer hover:bg-raised/60">
                <td className={td}>
                  <button type="button" className="text-left font-medium hover:underline" onClick={(e) => { e.stopPropagation(); onOpen(match.id) }}>
                    {match.home.short} vs {match.away.short}
                  </button>
                  {pick && <div className="sm:hidden">{pick}</div>}
                  <div className="text-xs text-mute"><span className="num">{kickoffTime(match.kickoff, tz)}</span> {LEAGUES.find((l) => l.id === match.league)!.name}</div>
                  <div className="mt-1.5 sm:hidden">{verdict}</div>
                </td>
                <td className={cx(td, 'font-medium max-sm:hidden')}>{pick ?? '–'}</td>
                <td className={cx(td, 'num text-right')}>{best?.odds ? pct(1 / best.odds, 0) : '–'}</td>
                <td className={cx(td, 'num text-right')}>{best ? pct(best.model, 0) : '–'}</td>
                <td className={cx(td, 'num text-right max-sm:hidden', toneText[toneOf(best?.gap ?? 0)])}>{best ? points(best.gap!) : '–'}</td>
                <td className={cx(td, 'max-sm:hidden')}>{verdict}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export function Scanner(props: { rows: Row[]; tz: string; onOpen: (id: string) => void }) {
  const [full, setFull] = useState(false)
  const example = props.rows.reduce<PricedOutcome | null>((a, { analysis: { best } }) => (best?.odds && (best.gap ?? 0) > (a?.gap ?? 0) ? best : a), null)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl space-y-1.5 text-[0.9375rem]">
          <p>The scanner checks whether the odds pay enough. It takes the result with the best price in each match and compares two numbers.</p>
          {example && (
            <p className="text-mute">
              For example, {example.label} at <span className="num">{example.odds!.toFixed(2)}</span> must happen more than {pct(1 / example.odds!, 0)} of the time to make money. The model says {pct(example.model, 0)}.
            </p>
          )}
          <p className="text-mute">BET means the odds pay clearly more than they should. PASS means they don’t. WAIT FOR LINEUPS means the price looks good but key players are in doubt.</p>
        </div>
        <Button onClick={() => setFull(!full)}>{full ? 'Show the simple table' : 'Show every column'}</Button>
      </div>
      {full ? <FullTable {...props} /> : <SimpleTable {...props} />}
    </div>
  )
}
