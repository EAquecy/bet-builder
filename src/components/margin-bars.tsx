'use client'

import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { pct } from '@/lib/format'
import { comboMarginKept, type ComboLeg } from '@/lib/quant/edge'
import { COLORS, TooltipBox, axis } from './chart'

interface Point {
  n: number
  kept: number
  projected: boolean
}

/** Margin kept as legs are added. Beyond the entered legs, the average leg is repeated. */
export function MarginBars({ legs, upTo = legs.length }: { legs: ComboLeg[]; upTo?: number }) {
  const average = Math.exp(legs.reduce((a, l) => a + Math.log(l.p * l.d), 0) / legs.length)
  const data: Point[] = Array.from({ length: Math.max(upTo, legs.length) }, (_, i) => {
    const n = i + 1
    const extra = Math.max(0, n - legs.length)
    return { n, kept: 1 - (1 - comboMarginKept(legs.slice(0, n))) * average ** extra, projected: extra > 0 }
  })
  const small = Math.max(...data.map((d) => Math.abs(d.kept))) < 0.05
  return (
    <figure>
      <figcaption className="mb-2 text-sm text-mute">
        Margin kept by the bookmaker, by number of legs{upTo > legs.length && '. Faded bars repeat your average leg'}
      </figcaption>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 22, right: 8, left: 0, bottom: 4 }}>
            <CartesianGrid vertical={false} stroke={COLORS.grid} />
            <XAxis dataKey="n" {...axis} tickFormatter={(n: number) => `${n} leg${n > 1 ? 's' : ''}`} />
            <YAxis {...axis} axisLine={false} width={44} tickFormatter={(v: number) => pct(v, small ? 1 : 0)} />
            <Tooltip cursor={{ fill: COLORS.hover }} content={({ active, payload }) => {
              const d = payload?.[0]?.payload as Point | undefined
              return active && d ? <TooltipBox title={`${d.n} leg${d.n > 1 ? 's' : ''}${d.projected ? ' (projected)' : ''}`} rows={[{ label: 'Margin kept', value: pct(d.kept, 2) }]} /> : null
            }} />
            <ReferenceLine y={0} stroke={COLORS.axis} />
            <Bar dataKey="kept" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.n} fill={d.kept > 0 ? COLORS.neg : COLORS.pos} fillOpacity={d.projected ? 0.45 : 1} />)}
              <LabelList dataKey="kept" position="top" formatter={(v) => pct(Number(v))} fill={COLORS.ink} fontSize={11} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  )
}
