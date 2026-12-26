'use client'

import { useState } from 'react'
import { pct, points } from '@/lib/format'
import { edgeVerdict, expectedValue, probabilityGap } from '@/lib/quant/edge'
import { EdgeRange } from '../edge-range'
import { Notice, NumberField, Panel, Stat, Term, toneOf } from '../ui'

export function EvPanel() {
  const [p, setP] = useState(54)
  const [e, setE] = useState(3)
  const [d, setD] = useState(1.95)
  const [cost, setCost] = useState(0.5)
  const [prob, band, fee] = [p / 100, e / 100, cost / 100]
  const ev = expectedValue(prob, d)
  const gap = probabilityGap(prob, d)
  const bet = edgeVerdict(gap, band, fee) === 'bet'
  return (
    <Panel title="Expected value against estimation error" note="An edge only counts when it is larger than the amount your own estimate could be wrong by.">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <NumberField slider label="Your probability (%)" value={p} min={1} max={99} step={0.5} onChange={setP} />
        <NumberField slider label={<Term k="errorBand">Error band (± pp)</Term>} name="Error band" value={e} min={0} max={15} step={0.25} onChange={setE} />
        <NumberField slider label="Offered decimal odds" value={d} min={1.01} max={15} step={0.01} onChange={setD} />
        <NumberField slider label={<Term k="cost">Execution cost (pp)</Term>} name="Execution cost" value={cost} min={0} max={5} step={0.1} onChange={setCost} />
      </div>
      <div className="my-7 grid grid-cols-2 gap-4 border-y border-line py-5 sm:grid-cols-4">
        <Stat label={<Term k="ev" />} value={pct(ev, 2, true)} tone={toneOf(ev)} />
        <Stat label={<Term k="gap" />} value={points(gap, 2)} tone={toneOf(gap)} />
        <Stat label="EV at the low end of your range" value={pct(expectedValue(Math.max(0, prob - band), d), 2, true)} tone={toneOf(expectedValue(Math.max(0, prob - band), d))} />
        <Stat label="Shortest odds worth taking" value={prob - band - fee > 0 ? (1 / (prob - band - fee)).toFixed(2) : 'None'} />
      </div>
      <EdgeRange p={prob} band={band} odds={d} cost={fee} />
      <div className="mt-5">
        {bet ? (
          <Notice tone="pos" title="Clears the rule">The gap is larger than the error band and costs combined.</Notice>
        ) : (
          <Notice tone="neg" title="RULE WARNING: PASS">
            {gap <= 0 ? 'The price is shorter than your own estimate supports.' : 'The edge is small enough to be a mistake in the estimate.'}
          </Notice>
        )}
      </div>
    </Panel>
  )
}
