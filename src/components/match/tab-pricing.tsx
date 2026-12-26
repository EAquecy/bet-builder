'use client'

import { useState } from 'react'
import { dateIn } from '@/lib/data/dates'
import type { Match } from '@/lib/data/types'
import { money, pct, points } from '@/lib/format'
import { EXECUTION_COST, type Analysis } from '@/lib/model/analyse'
import { stakePlan } from '@/lib/quant/kelly'
import { useApp } from '../app-state'
import { OwnOddsPanel, type OwnOdds } from './own-odds'
import { EdgeRange } from '../edge-range'
import { PositionDialog } from '../position-dialog'
import { Button, Notice, Panel, Stat, Term, cx, td, th, toneOf, toneText } from '../ui'

export function PricingTab({ match, analysis, ownOdds, onOwnOdds }: { match: Match; analysis: Analysis; ownOdds: OwnOdds | null; onOwnOdds: (v: OwnOdds | null) => void }) {
  const { bankroll, settings, timezone } = useApp()
  const [logging, setLogging] = useState(false)
  const { best, outcomes, errorBand } = analysis
  const plan = best?.odds ? stakePlan(bankroll, best.model, best.odds, 0.25, 0.05) : null
  const tone = analysis.action === 'BET' ? 'pos' : analysis.action === 'PASS' ? 'neg' : 'warn'

  return (
    <div className="space-y-5">
      <Notice tone={match.odds ? tone : 'plain'} title={!match.odds ? 'No odds to compare' : analysis.action === 'PASS' ? 'RULE WARNING: PASS' : analysis.action === 'BET' ? 'Bet' : 'Wait for lineups'}>
        {analysis.actionReason}
      </Notice>

      {best?.odds && plan && (
        <Panel title={`Best price: ${best.label}`} action={<Button onClick={() => setLogging(true)}>Log position</Button>}>
          <div className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Offered odds" value={best.odds.toFixed(2)} />
            <Stat label={<Term k="gap" />} value={points(best.gap!)} tone={toneOf(best.gap!)} />
            <Stat label={<Term k="ev" />} value={pct(best.ev!, 1, true)} tone={toneOf(best.ev!)} />
            <Stat
              label={<Term k="kelly">Quarter Kelly stake</Term>}
              value={analysis.action === 'BET' ? money(plan.stake, settings.currency) : 'No stake'}
              note={analysis.action === 'BET' ? `${pct(plan.fraction, 2)} of bankroll` : undefined}
            />
          </div>
          <EdgeRange p={best.model} band={errorBand} odds={best.odds} cost={EXECUTION_COST} />
        </Panel>
      )}

      <Panel title="1X2 pricing" note={match.odds ? `Sharp view from ${match.odds.sharp.source}. Offered odds from ${match.odds.best.source}.` : 'No market prices are available.'}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-line">
              <tr>
                <th className={cx(th, 'pl-0')}>Outcome</th>
                <th className={cx(th, 'text-right')}>Odds</th>
                <th className={cx(th, 'text-right')}><Term k="sharp">Sharp</Term></th>
                <th className={cx(th, 'text-right')}>Model</th>
                <th className={cx(th, 'text-right')}><Term k="gap">Gap</Term></th>
                <th className={cx(th, 'pr-0 text-right')}><Term k="ev">EV</Term></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {outcomes.map((o) => (
                <tr key={o.side}>
                  <td className={cx(td, 'pl-0')}>{o.label}</td>
                  <td className={cx(td, 'num text-right')}>{o.odds?.toFixed(2) ?? '–'}</td>
                  <td className={cx(td, 'num text-right')}>{o.sharp === null ? '–' : pct(o.sharp)}</td>
                  <td className={cx(td, 'num text-right')}>{pct(o.model)}</td>
                  <td className={cx(td, 'num text-right', toneText[toneOf(o.gap ?? 0)])}>{o.gap === null ? '–' : points(o.gap)}</td>
                  <td className={cx(td, 'num pr-0 text-right', toneText[toneOf(o.ev ?? 0)])}>{o.ev === null ? '–' : pct(o.ev, 1, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <OwnOddsPanel match={match} value={ownOdds} onChange={onOwnOdds} />

      <Panel title="How the model got here" note="Each step multiplies a side’s expected goals. The result then counts for 15%, and the goals implied by the bookmakers’ odds for the rest.">
        <table className="w-full text-sm">
          <thead className="border-b border-line">
            <tr>
              <th className={cx(th, 'pl-0')}>Step</th>
              <th className={cx(th, 'text-right')}>{match.home.short}</th>
              <th className={cx(th, 'pr-0 text-right')}>{match.away.short}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {analysis.factors.map((f) => (
              <tr key={f.label}>
                <td className={cx(td, 'pl-0')}>{f.label}</td>
                <td className={cx(td, 'num text-right')}>×{f.home.toFixed(2)}</td>
                <td className={cx(td, 'num pr-0 text-right')}>×{f.away.toFixed(2)}</td>
              </tr>
            ))}
            {analysis.marketGoals && (
              <tr className="text-mute">
                <td className={cx(td, 'pl-0')}>Goals implied by the market</td>
                <td className={cx(td, 'num text-right')}>{analysis.marketGoals.home.toFixed(2)}</td>
                <td className={cx(td, 'num pr-0 text-right')}>{analysis.marketGoals.away.toFixed(2)}</td>
              </tr>
            )}
            <tr className="font-semibold">
              <td className={cx(td, 'pl-0')}>Final <Term k="xg">expected goals</Term></td>
              <td className={cx(td, 'num text-right')}>{analysis.goals.home.toFixed(2)}</td>
              <td className={cx(td, 'num pr-0 text-right')}>{analysis.goals.away.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      </Panel>

      {logging && best?.odds && plan && (
        <PositionDialog
          onClose={() => setLogging(false)}
          initial={{
            date: dateIn(timezone, match.kickoff),
            match: `${match.home.short} vs ${match.away.short}`,
            market: best.label,
            stake: Number(plan.stake.toFixed(2)),
            entryOdds: best.odds,
          }}
        />
      )}
    </div>
  )
}
