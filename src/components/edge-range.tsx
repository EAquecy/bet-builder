'use client'

import { points, pct } from '@/lib/format'
import { probabilityGap } from '@/lib/quant/edge'
import { Term } from './ui'

/** Break-even point against the estimate and its error band, on one probability axis. */
export function EdgeRange({ p, band, odds, cost }: { p: number; band: number; odds: number; cost: number }) {
  const q = 1 / odds
  const gap = probabilityGap(p, odds)
  const passes = gap > band + cost
  const lowRaw = Math.min(p - band, q)
  const highRaw = Math.max(p + band, q)
  const pad = Math.max(0.02, (highRaw - lowRaw) * 0.25)
  const lo = Math.max(0, lowRaw - pad)
  const hi = Math.min(1, highRaw + pad)
  const at = (x: number) => `${((Math.min(hi, Math.max(lo, x)) - lo) / (hi - lo)) * 100}%`
  const label = (x: number) => ({ left: `clamp(3.25rem, ${at(x)}, calc(100% - 3.25rem))` })
  const summary = `Break-even ${pct(q)}. Estimate ${pct(p)}, range ${pct(Math.max(0, p - band))} to ${pct(Math.min(1, p + band))}.`

  return (
    <figure>
      <div role="img" aria-label={summary} className="relative h-24">
        <span className="absolute top-0 -translate-x-1/2 text-xs whitespace-nowrap text-mute" style={label(q)}>
          Break-even <span className="num text-ink">{pct(q)}</span>
        </span>
        <span className="absolute inset-x-0 top-[46px] h-px bg-edge" />
        <span
          className={`absolute top-[38px] h-4 rounded ${passes ? 'bg-pos/30' : 'bg-warn/30'}`}
          style={{ left: at(p - band), width: `calc(${at(p + band)} - ${at(p - band)})` }}
        />
        <span className={`absolute top-[41px] size-2.5 -translate-x-1/2 rounded-full ring-2 ring-surface ${passes ? 'bg-pos' : 'bg-warn'}`} style={{ left: at(p) }} />
        <span className="absolute top-5 h-[42px] w-0.5 -translate-x-1/2 bg-ink" style={{ left: at(q) }} />
        <span className="absolute bottom-0 -translate-x-1/2 text-xs whitespace-nowrap text-mute" style={label(p)}>
          Estimate <span className="num text-ink">{pct(p)} ± {(band * 100).toFixed(1)}</span>
        </span>
      </div>
      <figcaption className="mt-3 text-sm text-mute">
        {passes ? (
          <>The <Term k="gap">gap</Term> of <span className="num text-ink">{points(gap)}</span> clears the <Term k="errorBand">error band</Term> plus <Term k="cost">costs</Term> (<span className="num text-ink">{(100 * (band + cost)).toFixed(1)}pp</span>).</>
        ) : (
          <>The <Term k="gap">gap</Term> of <span className="num text-ink">{points(gap)}</span> does not clear the <Term k="errorBand">error band</Term> plus <Term k="cost">costs</Term> (<span className="num text-ink">{(100 * (band + cost)).toFixed(1)}pp</span>).</>
        )}
      </figcaption>
    </figure>
  )
}
