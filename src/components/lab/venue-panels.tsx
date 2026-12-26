'use client'

import { useState } from 'react'
import { money, pct, points } from '@/lib/format'
import { probability, scoreGrid } from '@/lib/model/distributions'
import { arbitrage, expectedValue, middle, probabilityGap } from '@/lib/quant/edge'
import { devigPower, parseOdds } from '@/lib/quant/odds'
import { useApp } from '../app-state'
import { Field, Notice, NumberField, Panel, Stat, Term, cx, td, th, toneOf } from '../ui'

const OUTCOMES = ['Home', 'Draw', 'Away']

function Arbitrage() {
  const { settings } = useApp()
  const [total, setTotal] = useState(100)
  const [venues, setVenues] = useState(['Book A', 'Book B', 'Exchange'])
  const [quotes, setQuotes] = useState([['2.60', '2.72', '2.66'], ['3.30', '3.25', '3.55'], ['2.95', '2.80', '2.90']])
  // An empty cell means that venue has no price for the outcome.
  const parsed = quotes.map((row) => row.map((q) => (q.trim() ? parseOdds(q, 'decimal') : null)))
  const best = parsed.map((row) => {
    const top = Math.max(...row.map((d) => d ?? 0))
    return top > 0 ? { odds: top, venue: row.indexOf(top) } : null
  })
  const complete = best.every((b) => b !== null)
  const result = complete ? arbitrage(best.map((b) => b.odds)) : null

  return (
    <Panel title={<Term k="lock">Cross-venue arbitrage</Term>} note="Enter each venue’s decimal odds. The best price in every row is used.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="border-b border-line">
            <tr>
              <th className={cx(th, 'pl-0')}>Outcome</th>
              {venues.map((v, j) => (
                <th key={j} className="p-1.5"><input aria-label={`Venue ${j + 1} name`} className="field text-xs font-normal" value={v} onChange={(e) => setVenues((vs) => vs.with(j, e.target.value))} /></th>
              ))}
              <th className={cx(th, 'text-right')}>Stake share</th>
              <th className={cx(th, 'pr-0 text-right')}>Stake</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {OUTCOMES.map((name, i) => (
              <tr key={name}>
                <td className={cx(td, 'pl-0 align-middle!')}>{name}</td>
                {quotes[i]!.map((q, j) => (
                  <td key={j} className="p-1.5">
                    <input aria-label={`${name} at ${venues[j]}`} inputMode="decimal" value={q}
                      className={cx('field num', q.trim() && !parsed[i]![j] ? 'border-neg' : best[i]?.venue === j && 'border-pos bg-pos/10')}
                      onChange={(e) => setQuotes((qs) => qs.with(i, qs[i]!.with(j, e.target.value)))} />
                  </td>
                ))}
                <td className={cx(td, 'num text-right align-middle!')}>{result ? pct(result.shares[i]!, 2) : '–'}</td>
                <td className={cx(td, 'num pr-0 text-right align-middle!')}>{result ? money(result.shares[i]! * total, settings.currency) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-5 grid grid-cols-2 items-start gap-4 sm:grid-cols-4">
        <NumberField label="Total stake" value={total} min={1} onChange={setTotal} />
        <Stat label="A = Σ (1/dᵢ)" value={result ? result.a.toFixed(4) : '–'} />
        <Stat label={result?.isLock === false ? 'Return if you covered everything' : 'Locked return'} value={result ? pct(result.lockedReturn, 2, true) : '–'} tone={toneOf(result?.lockedReturn ?? 0)} />
        <Stat label="Profit whatever happens" value={result ? money(result.lockedReturn * total, settings.currency, true) : '–'} tone={toneOf(result?.lockedReturn ?? 0)} />
      </div>
      <div className="mt-5">
        {!result ? <Notice tone="neg" title="Every outcome needs at least one valid price" /> : result.isLock ? (
          <Notice tone="pos" title="Lock available">A is below 1. Prices can move and stakes can be limited before every leg is placed.</Notice>
        ) : (
          <Notice tone="plain" title="No lock">A is 1 or more, so covering every outcome does not make a profit.</Notice>
        )}
      </div>
    </Panel>
  )
}

function Lagging() {
  const [soft, setSoft] = useState(2.3)
  const [target, setTarget] = useState(0)
  const [reference, setReference] = useState([2.08, 3.55, 3.75])
  const fair = devigPower(reference).p[target]!
  const gap = probabilityGap(fair, soft)
  return (
    <Panel title={<Term k="lagging">Lagging quote checker</Term>} note="Compares a soft bookmaker’s price with a sharp market after its margin is removed by the power method.">
      <div className="grid grid-cols-2 gap-4">
        <NumberField label="Soft bookmaker odds" value={soft} min={1.01} onChange={setSoft} />
        <Field label="Outcome">{(id) => <select id={id} className="field" value={target} onChange={(e) => setTarget(Number(e.target.value))}>{OUTCOMES.map((o, i) => <option key={o} value={i}>{o}</option>)}</select>}</Field>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-4">
        {OUTCOMES.map((o, i) => <NumberField key={o} label={`Sharp ${o.toLowerCase()}`} value={reference[i]!} min={1.01} onChange={(v) => setReference((r) => r.with(i, v))} />)}
      </div>
      <div className="mt-5 grid grid-cols-3 gap-4 border-t border-line pt-5">
        <Stat label="Fair odds" value={(1 / fair).toFixed(2)} note={pct(fair)} />
        <Stat label={<Term k="gap">Gap</Term>} value={points(gap)} tone={toneOf(gap)} />
        <Stat label={<Term k="ev">EV</Term>} value={pct(expectedValue(fair, soft), 1, true)} tone={toneOf(gap)} />
      </div>
      <p className="mt-4 text-sm text-mute">{gap > 0 ? 'The soft price is longer than the sharp market’s fair price. It may be lagging, or it may know something you do not.' : 'The soft price is not better than the sharp market’s fair price.'}</p>
    </Panel>
  )
}

const LINES = Array.from({ length: 14 }, (_, i) => i + 0.5)

function Middle() {
  const [overLine, setOverLine] = useState(2.5)
  const [overOdds, setOverOdds] = useState(2.02)
  const [underLine, setUnderLine] = useState(3.5)
  const [underOdds, setUnderOdds] = useState(1.88)
  const [home, setHome] = useState(1.6)
  const [away, setAway] = useState(1.2)
  const valid = underLine > overLine
  const m = middle(overLine, overOdds, underLine, underOdds)
  const hit = probability(scoreGrid(home, away), (h, a) => h + a > overLine && h + a < underLine)
  const value = m.outside + hit * (m.inside - m.outside)
  const line = (label: string, v: number, set: (n: number) => void) => (
    <Field label={label}>{(id) => <select id={id} className="field num" value={v} onChange={(e) => set(Number(e.target.value))}>{LINES.map((l) => <option key={l}>{l}</option>)}</select>}</Field>
  )
  return (
    <Panel title={<Term k="middle">Overlapping totals (middle)</Term>} note="Over the low line at one venue and under the high line at another.">
      <div className="grid grid-cols-2 gap-4">
        {line('Over line', overLine, setOverLine)}
        <NumberField label="Over odds" value={overOdds} min={1.01} onChange={setOverOdds} />
        {line('Under line', underLine, setUnderLine)}
        <NumberField label="Under odds" value={underOdds} min={1.01} onChange={setUnderOdds} />
      </div>
      {!valid ? <div className="mt-5"><Notice tone="neg" title="The under line must be higher than the over line" /></div> : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-5">
            <Stat label="Break-even frequency" value={pct(m.breakEvenFrequency, 2)} note={`Both win on ${m.window.join(', ')}`} />
            <Stat label="Stake split, over / under" value={`${pct(m.overShare, 0)} / ${pct(m.underShare, 0)}`} />
            <Stat label="Return if only one wins" value={pct(m.outside, 2, true)} tone={toneOf(m.outside)} />
            <Stat label="Return if both win" value={pct(m.inside, 2, true)} tone={toneOf(m.inside)} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-5">
            <NumberField label="Expected home goals" value={home} min={0.1} max={6} onChange={setHome} />
            <NumberField label="Expected away goals" value={away} min={0.1} max={6} onChange={setAway} />
          </div>
          <p className="mt-4 text-sm text-mute">
            With those goals the total lands in the window <span className="num text-ink">{pct(hit)}</span> of the time, for an expected return of <span className={cx('num', value > 0 ? 'text-pos' : 'text-neg')}>{pct(value, 2, true)}</span>.
          </p>
        </>
      )}
    </Panel>
  )
}

export function VenuePanels() {
  return (
    <div className="space-y-5">
      <Arbitrage />
      <div className="grid items-start gap-5 lg:grid-cols-2"><Lagging /><Middle /></div>
    </div>
  )
}
