'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { money, multiple, pct } from '@/lib/format'
import { KELLY_MULTIPLES, fullKelly, growthRate, simulateBankrolls, stakePlan, zeroGrowthFraction, type SimulationInput, type SimulationResult } from '@/lib/quant/kelly'
import { useApp } from './app-state'
import { COLORS, Legend, SERIES, TooltipBox, axis } from './chart'
import { Badge, Button, Notice, NumberField, PageTitle, Panel, Term, cx, td, th } from './ui'

/** Runs the simulation off the main thread, or on it when workers are unavailable. */
function useSimulation(input: SimulationInput) {
  const [state, setState] = useState<{ key: string; result: SimulationResult } | null>(null)
  const worker = useRef<Worker | null>(null)
  const key = JSON.stringify(input)

  useEffect(() => () => {
    worker.current?.terminate()
    worker.current = null
  }, [])

  useEffect(() => {
    const parsed = JSON.parse(key) as SimulationInput
    let current = true
    const finish = (result: SimulationResult) => current && setState({ key, result })
    const timer = setTimeout(() => {
      try {
        worker.current ??= new Worker(new URL('../lib/quant/kelly.worker.ts', import.meta.url), { type: 'module' })
        worker.current.onmessage = (e: MessageEvent<{ id: number; result: SimulationResult }>) => finish(e.data.result)
        worker.current.onerror = () => finish(simulateBankrolls(parsed))
        worker.current.postMessage({ id: 0, input: parsed })
      } catch {
        finish(simulateBankrolls(parsed))
      }
    }, 200)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [key])

  return { result: state?.result ?? null, stale: state?.key !== key }
}

function GrowthCurve({ p, d }: { p: number; d: number }) {
  const f = fullKelly(p, d)
  const zero = zeroGrowthFraction(p, d)
  const end = Math.min(0.98, f * 2.4)
  const step = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2].find((s) => end / s <= 8) ?? 0.2
  const ticks = Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => i * step)
  const data = useMemo(() => Array.from({ length: 121 }, (_, i) => ({ f: (end * i) / 120, g: growthRate(p, d, (end * i) / 120) })), [p, d, end])
  const marks = [
    { x: f * 0.25, label: 'Quarter', color: SERIES.quarter },
    { x: f * 0.5, label: 'Half', color: SERIES.half },
    { x: f, label: 'Full (peak)', color: SERIES.full },
    { x: f * 2, label: 'Twice', color: SERIES.twice },
  ].filter((m) => m.x <= end)
  return (
    <>
      <Legend items={marks.map((m) => ({ label: m.label, color: m.color }))} />
      <div className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 16, right: 16, left: 4, bottom: 20 }}>
            <CartesianGrid vertical={false} stroke={COLORS.grid} />
            <XAxis dataKey="f" type="number" domain={[0, end]} ticks={ticks} {...axis} tickFormatter={(v: number) => pct(v, step < 0.01 ? 1 : 0)} label={{ value: 'Stake, % of bankroll', position: 'insideBottom', offset: -12, fill: COLORS.axis, fontSize: 11 }} />
            <YAxis {...axis} axisLine={false} width={58} tickFormatter={(v: number) => pct(v, 2)} />
            <Tooltip content={({ active, payload }) => {
              const point = payload?.[0]?.payload as { f: number; g: number } | undefined
              return active && point ? <TooltipBox title={`Stake ${pct(point.f, 2)}`} rows={[{ label: 'Growth per bet', value: pct(point.g, 3, true) }]} /> : null
            }} />
            <ReferenceLine y={0} stroke={COLORS.ref} strokeWidth={1.5} strokeDasharray="6 4" />
            <Line dataKey="g" stroke={COLORS.ink} strokeWidth={2} dot={false} isAnimationActive={false} activeDot={{ r: 4 }} />
            {marks.map((m) => <ReferenceDot key={m.label} x={m.x} y={growthRate(p, d, m.x)} r={5.5} fill={m.color} stroke={COLORS.surface} strokeWidth={2} />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-3 text-sm text-mute">
        Growth per bet peaks at <span className="num text-ink">{pct(growthRate(p, d, f), 3, true)}</span> with a full Kelly stake of <span className="num text-ink">{pct(f, 2)}</span>.
        {zero !== null && <> It is back to zero at <span className="num text-ink">{pct(zero, 2)}</span>, close to twice Kelly at <span className="num text-ink">{pct(f * 2, 2)}</span>, and negative beyond that.</>}
      </p>
    </>
  )
}

function Simulator({ p, d }: { p: number; d: number }) {
  const [bets, setBets] = useState(500)
  const [paths, setPaths] = useState(2000)
  const [seed, setSeed] = useState(1)
  const { result, stale } = useSimulation({ p, d, bets, paths, seed })
  return (
    <Panel
      title="Monte Carlo drawdown simulator"
      note="Every strategy faces the same simulated wins and losses. It assumes your probability is exactly right, so real results will be worse."
      action={<Button onClick={() => setSeed((s) => s + 1)}>Run again</Button>}
    >
      <div className="mb-6 grid max-w-lg grid-cols-2 gap-5">
        <NumberField slider label="Bets per path" value={bets} min={50} max={2000} step={50} onChange={(v) => setBets(Math.round(v))} />
        <NumberField slider label="Simulated paths" value={paths} min={1000} max={5000} step={500} onChange={(v) => setPaths(Math.round(v))} />
      </div>
      {!result ? <div aria-busy="true" aria-label="Running simulation" className="h-96 animate-pulse rounded bg-raised" /> : (
        <div className={cx('transition-opacity', stale && 'opacity-50')} aria-busy={stale}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="border-b border-line">
                <tr>
                  <th className={cx(th, 'pl-0')}>Strategy</th><th className={cx(th, 'text-right')}>Stake</th>
                  <th className={cx(th, 'text-right')}>5th percentile</th><th className={cx(th, 'text-right')}>Median bankroll</th>
                  <th className={cx(th, 'pr-0 text-right')}><Term k="drawdown">Median worst drawdown</Term></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {result.outcomes.map((o) => (
                  <tr key={o.key}>
                    <td className={cx(td, 'pl-0 whitespace-nowrap')}><span className="mr-2 inline-block h-0.5 w-4 rounded align-middle" style={{ background: SERIES[o.key] }} />{o.label}</td>
                    <td className={cx(td, 'num text-right')}>{pct(o.fraction, 2)}</td>
                    <td className={cx(td, 'num text-right', o.p5 < 1 && 'text-neg')}>{multiple(o.p5)}</td>
                    <td className={cx(td, 'num text-right', o.median < 1 && 'text-neg')}>{multiple(o.median)}</td>
                    <td className={cx(td, 'num pr-0 text-right')}>{pct(-o.medianMaxDrawdown, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="mt-7 mb-2 text-sm font-medium">Median bankroll multiple over time, log scale</h3>
          <Legend items={KELLY_MULTIPLES.map((k) => ({ label: k.label, color: SERIES[k.key] }))} />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.medianPaths} margin={{ top: 8, right: 16, left: 4, bottom: 20 }}>
                <CartesianGrid vertical={false} stroke={COLORS.grid} />
                <XAxis dataKey="bet" type="number" domain={[0, bets]} {...axis} label={{ value: 'Bets placed', position: 'insideBottom', offset: -12, fill: COLORS.axis, fontSize: 11 }} />
                <YAxis scale="log" domain={['auto', 'auto']} {...axis} axisLine={false} width={58} tickFormatter={multiple} />
                <Tooltip content={({ active, payload, label }) => active && payload?.length ? (
                  <TooltipBox title={`After ${label} bets`} rows={KELLY_MULTIPLES.map((k) => ({ label: k.label, color: SERIES[k.key], value: multiple(Number((payload[0]!.payload as Record<string, number>)[k.key])) }))} />
                ) : null} />
                <ReferenceLine y={1} stroke={COLORS.ref} strokeWidth={1.5} strokeDasharray="6 4" />
                {KELLY_MULTIPLES.map((k) => <Line key={k.key} dataKey={k.key} stroke={SERIES[k.key]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </Panel>
  )
}

export function Staking() {
  const { ready, bankroll: balance, settings } = useApp()
  const [override, setOverride] = useState<number | null>(null)
  const [p, setP] = useState(55)
  const [d, setD] = useState(2)
  const [cap, setCap] = useState(5)
  const [open, setOpen] = useState(0)
  const bankroll = override ?? Math.max(1, balance)
  const prob = p / 100
  const f = fullKelly(prob, d)
  const plans = KELLY_MULTIPLES.filter((k) => k.key !== 'twice').map((k) => ({ ...k, plan: stakePlan(bankroll, prob, d, k.multiple, cap / 100, open / 100) }))

  return (
    <>
      <PageTitle title="Staking">Size a bet from its edge, then see what that size does to a bankroll over hundreds of bets.</PageTitle>
      <div className="space-y-5">
        <Panel title="Kelly calculator">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            <NumberField label={`Bankroll (${settings.currency.trim()})`} value={ready ? bankroll : 1000} min={1} onChange={setOverride} />
            <NumberField slider label="Your probability (%)" value={p} min={1} max={99} step={0.5} onChange={setP} />
            <NumberField slider label="Decimal odds" value={d} min={1.05} max={15} step={0.05} onChange={setD} />
            <NumberField slider label={<Term k="cap">Correlated exposure cap (%)</Term>} name="Correlated exposure cap" value={cap} min={0.5} max={25} step={0.5} onChange={setCap} />
            <NumberField label="Already open on linked bets (%)" value={open} min={0} max={100} onChange={setOpen} />
          </div>
          <div className="mt-6 border-t border-line pt-5">
            {f <= 0 ? (
              <Notice tone="neg" title="No edge, no stake">At {d.toFixed(2)} you need to win more than {pct(1 / d)} of the time. Kelly is {pct(f, 2)}.</Notice>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  {plans.map(({ key, label, plan }) => (
                    <div key={key} className={cx('rounded-md border p-4', key === 'full' ? 'border-line' : 'border-pos/50 bg-pos/5')}>
                      <div className="flex items-center justify-between gap-2 text-sm text-mute">{key === 'full' ? <Term k="kelly">{label}</Term> : label}{key !== 'full' && <Badge tone="pos">Recommended</Badge>}</div>
                      <p className="num mt-2 text-2xl font-semibold">{money(plan.stake, settings.currency)}</p>
                      <p className="num mt-1 text-sm text-mute">{pct(plan.fraction, 2)}{plan.capped && <span className="ml-2 font-sans text-warn">Limited by cap</span>}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 text-sm text-mute">Stay between Quarter and Half Kelly. If your probability is a little too high, a full Kelly stake is already an overbet.</p>
              </>
            )}
          </div>
        </Panel>
        {f > 0 && (
          <>
            <Panel title="Growth by stake size" note="Expected compound growth per bet."><GrowthCurve p={prob} d={d} /></Panel>
            <Simulator p={prob} d={d} />
          </>
        )}
      </div>
    </>
  )
}
