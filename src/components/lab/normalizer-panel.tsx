'use client'

import { Plus, X } from 'lucide-react'
import { useState } from 'react'
import { pct } from '@/lib/format'
import { breakEven, devigPower, devigProportional, devigShin, formatOdds, overround, parseOdds, sum, type OddsFormat } from '@/lib/quant/odds'
import { Button, Notice, Panel, Segmented, Stat, Term, cx, td, th } from '../ui'

interface Row {
  id: number
  name: string
  quote: string
}

const FORMATS = [{ value: 'decimal', label: 'Decimal' }, { value: 'american', label: 'American' }, { value: 'fractional', label: 'Fractional' }] as const
const EXAMPLE = { decimal: '2.10', american: '+110', fractional: '11/10' }

export function NormalizerPanel() {
  const [format, setFormat] = useState<OddsFormat>('decimal')
  const [rows, setRows] = useState<Row[]>([
    { id: 1, name: 'Home', quote: '1.57' },
    { id: 2, name: 'Draw', quote: '4.30' },
    { id: 3, name: 'Away', quote: '6.00' },
  ])
  const prices = rows.map((r) => parseOdds(r.quote, format))
  const valid = prices.every((p): p is number => p !== null)
  const patch = (id: number, change: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...change } : r)))
  const convert = (next: OddsFormat) => {
    setRows((rs) => rs.map((r) => {
      const d = parseOdds(r.quote, format)
      return d ? { ...r, quote: formatOdds(d, next) } : r
    }))
    setFormat(next)
  }

  const margin = valid ? overround(prices) : 0
  const proportional = valid ? devigProportional(prices) : []
  const power = valid ? devigPower(prices) : null
  const shin = valid ? devigShin(prices) : null

  return (
    <Panel
      title="Quote converter and market normalizer"
      note="Enter every outcome of one market. The three methods remove the bookmaker’s margin in different ways."
      action={<Segmented label="Odds format" options={FORMATS} value={format} onChange={convert} />}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line">
            <tr>
              <th className={cx(th, 'w-36 pl-0')}>Outcome</th>
              <th className={cx(th, 'w-32')}>Quote</th>
              <th className={cx(th, 'text-right')}><Term k="breakEven">Break-even</Term></th>
              <th className={cx(th, 'text-right')}><Term k="proportional">Proportional</Term></th>
              <th className={cx(th, 'text-right')}><Term k="power">Power</Term></th>
              <th className={cx(th, 'text-right')}><Term k="shin">Shin</Term></th>
              <th className="w-8"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r, i) => (
              <tr key={r.id}>
                <td className="py-2 pr-3"><input aria-label={`Outcome ${i + 1} name`} className="field" value={r.name} onChange={(e) => patch(r.id, { name: e.target.value })} /></td>
                <td className="px-3 py-2">
                  <input aria-label={`${r.name || `Outcome ${i + 1}`} quote`} aria-invalid={prices[i] === null} className={cx('field num', prices[i] === null && 'border-neg')} value={r.quote} onChange={(e) => patch(r.id, { quote: e.target.value })} />
                </td>
                <td className={cx(td, 'num text-right align-middle!')}>{prices[i] ? pct(breakEven(prices[i]), 2) : '–'}</td>
                <td className={cx(td, 'num text-right align-middle!')}>{valid ? pct(proportional[i]!, 2) : '–'}</td>
                <td className={cx(td, 'num text-right align-middle!')}>{power ? pct(power.p[i]!, 2) : '–'}</td>
                <td className={cx(td, 'num text-right align-middle!')}>{shin ? pct(shin.p[i]!, 2) : '–'}</td>
                <td className="py-2 text-right">
                  {rows.length > 2 && <button type="button" aria-label={`Remove ${r.name}`} className="rounded p-1.5 text-mute hover:text-ink" onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}><X size={15} /></button>}
                </td>
              </tr>
            ))}
          </tbody>
          {valid && (
            <tfoot className="border-t border-edge text-mute">
              <tr>
                <td className={cx(td, 'pl-0')} colSpan={2}>Sum</td>
                {[sum(prices.map(breakEven)), sum(proportional), sum(power!.p), sum(shin!.p)].map((s, i) => <td key={i} className={cx(td, 'num text-right')}>{pct(s, 2)}</td>)}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <Button className="mt-4" onClick={() => setRows((rs) => [...rs, { id: Math.max(...rs.map((r) => r.id)) + 1, name: `Outcome ${rs.length + 1}`, quote: EXAMPLE[format] }])}><Plus size={15} />Add outcome</Button>

      <div className="mt-6 border-t border-line pt-5">
        {!valid ? (
          <Notice tone="neg" title="Check the highlighted quotes">In {format} format a quote looks like {EXAMPLE[format]}.</Notice>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label="Sum of break-evens (S)" value={(1 + margin).toFixed(4)} />
              <Stat label={<Term k="overround" />} value={pct(margin, 2)} tone={margin < 0 ? 'pos' : 'plain'} />
              <Stat label="Power exponent (k)" value={power!.k.toFixed(4)} />
              <Stat label="Shin insider share (z)" value={pct(shin!.z, 2)} />
            </div>
            {margin <= 0 && <p className="mt-4 text-sm text-mute">These quotes carry no margin, so there is nothing for Shin’s method to remove. It falls back to proportional scaling with z = 0, and the power exponent is at or below 1.</p>}
          </>
        )}
      </div>
    </Panel>
  )
}
