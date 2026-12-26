'use client'

import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { pct } from '@/lib/format'
import { comboMarginKept } from '@/lib/quant/edge'
import { MarginBars } from '../margin-bars'
import { Button, Notice, NumberField, Panel, Stat, Term, toneOf } from '../ui'

export function ComboPanel() {
  const [legs, setLegs] = useState([
    { id: 1, p: 52, d: 1.83 },
    { id: 2, p: 60, d: 1.6 },
    { id: 3, p: 48, d: 1.98 },
  ])
  const values = legs.map((l) => ({ p: l.p / 100, d: l.d }))
  const kept = comboMarginKept(values)
  const single = values.reduce((a, l) => a + 1 - l.p * l.d, 0) / values.length
  const odds = values.reduce((a, l) => a * l.d, 1)
  const patch = (id: number, change: Partial<{ p: number; d: number }>) => setLegs((ls) => ls.map((l) => (l.id === id ? { ...l, ...change } : l)))
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel title="Legs" note="Fair probability is your best estimate with no margin in it.">
        <ul className="space-y-4">
          {legs.map((l, i) => (
            <li key={l.id} className="grid grid-cols-[1fr_1fr_2rem] items-start gap-3">
              <NumberField label={`Leg ${i + 1} fair probability (%)`} value={l.p} min={1} max={99} onChange={(p) => patch(l.id, { p })} />
              <NumberField label={`Leg ${i + 1} odds`} value={l.d} min={1.01} onChange={(d) => patch(l.id, { d })} />
              {legs.length > 1 && <button type="button" aria-label={`Remove leg ${i + 1}`} className="mt-6 rounded p-1.5 text-mute hover:text-ink" onClick={() => setLegs((ls) => ls.filter((x) => x.id !== l.id))}><X size={15} /></button>}
            </li>
          ))}
        </ul>
        {legs.length < 8 && <Button className="mt-4" onClick={() => setLegs((ls) => [...ls, { id: Math.max(...ls.map((l) => l.id)) + 1, p: 50, d: 1.9 }])}><Plus size={15} />Add leg</Button>}
      </Panel>
      <Panel title="Margin compounding">
        <div className="mb-6 grid grid-cols-3 gap-4">
          <Stat label="Combined odds" value={odds.toFixed(2)} />
          <Stat label="Average per leg" value={pct(single)} tone={toneOf(-single)} />
          <Stat label={<Term k="marginKept" />} value={pct(kept)} tone={toneOf(-kept)} />
        </div>
        <MarginBars legs={values} upTo={8} />
        <div className="mt-5">
          {kept > 0 ? (
            <Notice tone="neg" title="This combination destroys expected value">The bookmaker expects to keep {pct(kept)} of every stake, against {pct(single)} on an average single leg.</Notice>
          ) : (
            <Notice tone="warn" title="Positive on these estimates">Small errors in each probability multiply in the same way that margin does.</Notice>
          )}
        </div>
        <p className="mt-4 text-sm text-mute">This formula treats legs as independent. For legs from the same match, use the <Term k="correlated">correlated</Term> builder in the match analysis.</p>
      </Panel>
    </div>
  )
}
