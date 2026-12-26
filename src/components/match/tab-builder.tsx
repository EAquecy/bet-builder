'use client'

import { useMemo, useState } from 'react'
import { dateIn } from '@/lib/data/dates'
import type { Match } from '@/lib/data/types'
import { pct } from '@/lib/format'
import { priceBuilder, type Analysis, type LegGroup } from '@/lib/model/analyse'
import { expectedValue } from '@/lib/quant/edge'
import { fullKelly } from '@/lib/quant/kelly'
import { useApp } from '../app-state'
import { MarginBars } from '../margin-bars'
import { PositionDialog } from '../position-dialog'
import { Suggestions } from './suggestions'
import { Button, Notice, NumberField, Panel, Stat, Term, cx, toneOf } from '../ui'

const GROUPS: { key: LegGroup; title: string }[] = [
  { key: 'result', title: 'Full-time result' },
  { key: 'goals', title: 'Full match goals' },
  { key: 'homeGoals', title: 'Home team goals' },
  { key: 'awayGoals', title: 'Away team goals' },
  { key: 'corners', title: 'Match corners' },
  { key: 'homeCorners', title: 'Home team corners' },
  { key: 'awayCorners', title: 'Away team corners' },
]
const MAX_LEGS = 3

export function BuilderTab({ match, analysis }: { match: Match; analysis: Analysis }) {
  const { timezone, bankroll } = useApp()
  const [picked, setPicked] = useState<string[]>([])
  const [typedQuote, setTypedQuote] = useState<number | null>(null)
  const [logging, setLogging] = useState(false)
  const legs = analysis.legs.filter((l) => picked.includes(l.id))
  const quote = legs.length ? priceBuilder(analysis, legs) : null
  const offered = typedQuote ?? (quote?.estimatedQuote ? Number(quote.estimatedQuote.toFixed(2)) : null)
  const ev = quote && offered ? expectedValue(quote.jointModel, offered) : null
  const impossible = quote !== null && quote.jointModel < 1e-9

  const toggle = (id: string, group: LegGroup) => {
    setTypedQuote(null)
    setPicked((now) => {
      if (now.includes(id)) return now.filter((x) => x !== id)
      // One leg per market: a second choice in the same market replaces the first.
      const others = now.filter((x) => analysis.legs.find((l) => l.id === x)!.group !== group)
      return others.length >= MAX_LEGS ? now : [...others, id]
    })
  }
  const { handicap } = analysis
  const rows = useMemo(() => [{ match, analysis }], [match, analysis])

  return (
    <div className="space-y-5">
      <Suggestions rows={rows} single />
      <Panel title="Predictions" note="Model probability first, then the offered price. Choose up to three legs to build a combination.">
        <div className="space-y-5">
          {GROUPS.map((g) => (
            <fieldset key={g.key}>
              <legend className="mb-2 text-xs text-mute">{g.title}</legend>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {analysis.legs.filter((l) => l.group === g.key).map((l) => {
                  const on = picked.includes(l.id)
                  const full = !on && legs.length >= MAX_LEGS && !legs.some((x) => x.group === g.key)
                  return (
                    <button key={l.id} type="button" aria-pressed={on} disabled={full} onClick={() => toggle(l.id, g.key)}
                      className={cx('flex items-center gap-3 rounded-md border px-3 py-2 text-left text-sm disabled:opacity-40', on ? 'border-pos bg-pos/10' : 'border-line bg-canvas enabled:hover:border-faint')}>
                      <span className="min-w-0 flex-1">{l.label}</span>
                      <span className="num">{pct(l.model, 0)}</span>
                      <span className="num w-11 text-right text-mute">{l.odds?.toFixed(2) ?? '–'}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <p className="mt-5 border-t border-line pt-4 text-sm text-mute">
          Fair <Term k="handicap">Asian handicap</Term>: <span className="num text-ink">{match.home.short} {handicap.line > 0 ? '+' : ''}{handicap.line.toFixed(1).replace('-', '−')}</span> at <span className="num text-ink">{handicap.fairOdds.toFixed(2)}</span> with no margin.
          {analysis.corners.estimated && ' Corner lines use league averages because team corner data is missing.'}
        </p>
      </Panel>

      <Panel
        title="Correlated bet builder"
        action={legs.length > 0 && <Button onClick={() => { setPicked([]); setTypedQuote(null) }}>Clear</Button>}
      >
        {!quote ? (
          <p className="text-sm text-mute">Choose two or three legs above to price them together.</p>
        ) : impossible ? (
          <Notice tone="neg" title="These legs cannot all win">Remove one of them.</Notice>
        ) : (
          <div className="space-y-5">
            <p className="text-sm">{legs.map((l) => l.label).join(' + ')}</p>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label={<Term k="correlated">True joint probability</Term>} value={pct(quote.jointModel)} note={`Fair odds ${(1 / quote.jointModel).toFixed(2)}`} />
              <Stat label="If legs were unrelated" value={pct(quote.independent)} />
              <Stat label={<Term k="marginKept" />} value={quote.marginKept === null ? '–' : pct(quote.marginKept)} tone={quote.marginKept === null ? 'plain' : toneOf(-quote.marginKept)} />
              <Stat label={<Term k="ev" />} value={ev === null ? '–' : pct(ev, 1, true)} tone={toneOf(ev ?? 0)} />
            </div>
            <div className="max-w-xs">
              <NumberField key={picked.join()} label="Bookmaker’s combined odds" value={offered ?? 2} min={1.01} onChange={setTypedQuote}
                hint={typedQuote === null ? (offered ? 'Estimated from the leg margins. Enter the real quote.' : 'Enter the quote to see the expected value.') : undefined} />
            </div>
            {ev !== null && (
              ev <= 0 ? (
                <Notice tone="neg" title="Compounding margin warning">
                  At {offered!.toFixed(2)} this combination loses {pct(-ev)} of the stake on average.
                </Notice>
              ) : legs.length > 1 ? (
                <Notice tone="warn" title="Compounding margin warning">
                  The model shows a positive return, but any error in the legs multiplies together. Check it against the single-leg prices first.
                </Notice>
              ) : null
            )}
            {quote.marginKept !== null && legs.length > 1 && (
              <MarginBars legs={legs.map((l) => ({ p: l.market!, d: l.odds! }))} />
            )}
            {offered && <Button onClick={() => setLogging(true)}>Log position</Button>}
          </div>
        )}
      </Panel>

      {logging && quote && offered && (
        <PositionDialog
          onClose={() => setLogging(false)}
          initial={{
            date: dateIn(timezone, match.kickoff),
            match: `${match.home.short} vs ${match.away.short}`,
            market: legs.map((l) => l.label).join(' + '),
            stake: Number((Math.max(0, Math.min(0.05, 0.25 * fullKelly(quote.jointModel, offered))) * bankroll).toFixed(2)),
            entryOdds: offered,
          }}
        />
      )}
    </div>
  )
}
