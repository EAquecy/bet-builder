'use client'

import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { dateIn } from '@/lib/data/dates'
import { sampleJournal } from '@/lib/data/sample/journal'
import { money, pct, points, shortDate } from '@/lib/format'
import { CRITICAL_VALUES, cumulative, priceRatio, probabilityShift, profit, requiredSample, trackRecord, type BetResult, type TrackRecord } from '@/lib/quant/clv'
import type { JournalEntry } from '@/lib/storage'
import { SPORTS, type Sport } from '@/lib/sports/config'
import { useApp } from './app-state'
import { COLORS, SERIES, TooltipBox, axis } from './chart'
import { PositionDialog } from './position-dialog'
import { Badge, Button, Field, Modal, Notice, PageTitle, Panel, Segmented, Stat, Term, cx, td, th, toneOf, toneText, type Tone } from './ui'

const CURRENCIES = ['£', '€', '$', 'R$', 'CHF ', '₦', 'GH₵', 'KSh ']

const RESULT: Record<BetResult, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'plain' }, win: { label: 'Win', tone: 'pos' }, loss: { label: 'Loss', tone: 'neg' }, push: { label: 'Push', tone: 'plain' },
}

function Charts({ entries, currency }: { entries: JournalEntry[]; currency: string }) {
  const pnl = useMemo(() => {
    const settled = entries.filter((e) => e.result !== 'open')
    return cumulative(settled.map(profit)).map((total, i) => ({ n: i + 1, date: settled[i]!.date, total }))
  }, [entries])
  const clv = useMemo(() => {
    const closed = entries.flatMap((e) => (e.closeOdds ? [{ date: e.date, shift: probabilityShift(e.entryOdds, e.closeOdds) }] : []))
    return cumulative(closed.map((c) => c.shift)).map((total, i) => ({ n: i + 1, date: closed[i]!.date, average: total / (i + 1) }))
  }, [entries])
  const empty = (what: string) => <p className="py-16 text-center text-sm text-mute">{what}</p>
  const x = <XAxis dataKey="n" type="number" domain={[1, 'dataMax']} allowDecimals={false} minTickGap={32} {...axis} label={{ value: 'Position', position: 'insideBottom', offset: -12, fill: COLORS.axis, fontSize: 11 }} />
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Cumulative profit and loss">
        {pnl.length < 2 ? empty('Settle two positions to see the curve.') : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={pnl} margin={{ top: 8, right: 12, left: 4, bottom: 20 }}>
                <CartesianGrid vertical={false} stroke={COLORS.grid} />
                {x}
                <YAxis {...axis} axisLine={false} width={56} tickFormatter={(v: number) => `${v < 0 ? '−' : ''}${currency}${Math.abs(v)}`} />
                <Tooltip content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as (typeof pnl)[number] | undefined
                  return active && point ? <TooltipBox title={`Position ${point.n}, ${shortDate(point.date)}`} rows={[{ label: 'Total', value: money(point.total, currency, true) }]} /> : null
                }} />
                <ReferenceLine y={0} stroke={COLORS.ref} strokeWidth={1.5} strokeDasharray="6 4" />
                <Area dataKey="total" stroke={SERIES} strokeWidth={2} fill={SERIES} fillOpacity={0.1} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
      <Panel title={<Term k="clv">Average closing-line shift</Term>}>
        {clv.length < 2 ? empty('Add closing odds to two positions to see the trend.') : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={clv} margin={{ top: 8, right: 12, left: 4, bottom: 20 }}>
                <CartesianGrid vertical={false} stroke={COLORS.grid} />
                {x}
                <YAxis {...axis} axisLine={false} width={58} tickFormatter={(v: number) => points(v)} />
                <Tooltip content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as (typeof clv)[number] | undefined
                  return active && point ? <TooltipBox title={`Position ${point.n}, ${shortDate(point.date)}`} rows={[{ label: 'Running average', value: points(point.average, 2) }]} /> : null
                }} />
                <ReferenceLine y={0} stroke={COLORS.ref} strokeWidth={1.5} strokeDasharray="6 4" />
                <Line dataKey="average" stroke={SERIES} strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>
    </div>
  )
}

function Significance({ record }: { record: TrackRecord }) {
  const [t, setT] = useState<number>(2.33)
  const [basis, setBasis] = useState<'return' | 'clv'>('return')
  const edge = basis === 'return' ? record.meanReturn : record.avgPriceRatio
  const needed = requiredSample(record.sigma, edge, t)
  const passes = needed !== null && record.settled >= needed
  return (
    <Panel title="Skill or luck?" note="How many settled positions it takes before an edge this size stands out from chance: n = (t·σ / edge)².">
      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div>
          <p className="mb-1.5 text-xs text-mute">Edge measured by</p>
          <Segmented label="Edge measured by" value={basis} onChange={setBasis} options={[{ value: 'return', label: 'Average return' }, { value: 'clv', label: 'Closing line' }]} />
        </div>
        <div className="w-56">
          <Field label="Critical value (t)">
            {(id) => <select id={id} className="field" value={t} onChange={(e) => setT(Number(e.target.value))}>{CRITICAL_VALUES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>}
          </Field>
        </div>
      </div>
      {record.settled < 2 || record.sigma === 0 ? (
        <p className="text-sm text-mute">Settle at least two positions with different results to run this test.</p>
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Edge per bet" value={pct(edge, 2, true)} tone={toneOf(edge)} />
            <Stat label={<Term k="sigma" />} value={record.sigma.toFixed(2)} />
            <Stat label={<Term k="tstat" />} value={record.tStat.toFixed(2)} note="From actual returns" />
            <Stat label="Positions needed" value={needed?.toLocaleString('en-GB') ?? '–'} note={`${record.settled} settled so far`} />
          </div>
          {needed === null ? (
            <Notice tone="neg" title="No positive edge to confirm">The average edge on this basis is zero or negative.</Notice>
          ) : passes ? (
            <Notice tone="pos" title={basis === 'return' ? 'Distinguishable from luck' : 'Enough positions for an edge this size'}>
              {basis === 'return' ? 'Your average return is larger than chance would usually produce at this level.' : 'Your sample is large enough to detect the edge your closing-line record implies.'}
            </Notice>
          ) : (
            <Notice tone="warn" title="Not distinguishable from luck yet">About {(needed - record.settled).toLocaleString('en-GB')} more settled positions are needed to confirm this average edge.</Notice>
          )}
        </>
      )}
    </Panel>
  )
}

export function Journal({ sport = 'football' }: { sport?: Sport }) {
  const { ready, journal: all, removeEntry, settings, updateSettings, timezone } = useApp()
  const [editing, setEditing] = useState<Partial<JournalEntry> | null>(null)
  const [deleting, setDeleting] = useState<JournalEntry | null>(null)
  const today = dateIn(timezone)
  const journal = useMemo(() => all.filter((e) => (e.sport ?? 'football') === sport), [all, sport])
  const isSample = sport === 'football' && journal.length === 0
  const fresh = { date: today, ...(sport !== 'football' && { sport }) }
  const entries = useMemo(() => (isSample ? sampleJournal(today) : [...journal].sort((a, b) => a.date.localeCompare(b.date))), [isSample, journal, today])
  const record = useMemo(() => trackRecord(entries), [entries])
  const { currency } = settings
  if (!ready) return <div aria-busy="true" aria-label="Loading journal" className="h-96 animate-pulse rounded-lg bg-surface" />

  return (
    <>
      <PageTitle title="Bet Journal" action={
        <div className="flex items-center gap-2">
          <select aria-label="Currency" className="field w-24" value={currency} onChange={(e) => updateSettings({ currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c.trim()}</option>)}
          </select>
          <Button variant="primary" onClick={() => setEditing(fresh)}><Plus size={16} />Log position</Button>
        </div>
      }>
        {sport === 'football' ? 'Track the price you took against the price at kickoff.' : `Your ${SPORTS.find((s) => s.id === sport)!.name} positions. Track the price you took against the last price before the start.`}
      </PageTitle>
      {entries.length === 0 ? <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">No positions yet. Log your first one with the button above.</div> : <div className="space-y-5">
        {isSample && <Notice tone="warn" title="Sample positions">These entries are invented and disappear when you log your first position.</Notice>}
        <Panel>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label="Profit and loss" value={money(record.profit, currency, true)} tone={toneOf(record.profit)} />
            <Stat label={<Term k="roi">ROI</Term>} value={pct(record.roi, 1, true)} tone={toneOf(record.roi)} note={`${money(record.staked, currency)} staked`} />
            <Stat label="Settled positions" value={record.settled} note={`${entries.length - record.settled} open`} />
            <Stat label={<Term k="clv">Average probability shift</Term>} value={points(record.avgShift, 2)} tone={toneOf(record.avgShift)} />
            <Stat label={<Term k="priceRatio">Average price ratio</Term>} value={pct(record.avgPriceRatio, 2, true)} tone={toneOf(record.avgPriceRatio)} />
          </div>
        </Panel>
        <Charts entries={entries} currency={currency} />
        <Significance record={record} />
        <Panel title="Positions">
          <div className="max-h-[36rem] overflow-auto">
            <table className="w-full min-w-[940px] text-sm">
              <thead className="sticky top-0 border-b border-line bg-surface">
                <tr>
                  <th className={cx(th, 'pl-0')}>Date</th><th className={th}>Match and market</th>
                  <th className={cx(th, 'text-right')}>Stake</th><th className={cx(th, 'text-right')}>Entry</th><th className={cx(th, 'text-right')}>Close</th>
                  <th className={cx(th, 'text-right')}><Term k="priceRatio">Price ratio</Term></th><th className={cx(th, 'text-right')}><Term k="clv">CLV</Term></th>
                  <th className={th}>Result</th><th className={cx(th, 'text-right')}>P/L</th>
                  {!isSample && <th className={th}><span className="sr-only">Actions</span></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[...entries].reverse().map((e) => {
                  const ratio = e.closeOdds ? priceRatio(e.entryOdds, e.closeOdds) : null
                  const shift = e.closeOdds ? probabilityShift(e.entryOdds, e.closeOdds) : null
                  const pl = profit(e)
                  return (
                    <tr key={e.id}>
                      <td className={cx(td, 'num pl-0 whitespace-nowrap text-mute')}>{shortDate(e.date)}</td>
                      <td className={td}>{e.match}<span className="block text-xs text-mute">{e.market}</span></td>
                      <td className={cx(td, 'num text-right')}>{money(e.stake, currency)}</td>
                      <td className={cx(td, 'num text-right')}>{e.entryOdds.toFixed(2)}</td>
                      <td className={cx(td, 'num text-right')}>{e.closeOdds?.toFixed(2) ?? '–'}</td>
                      <td className={cx(td, 'num text-right', toneText[toneOf(ratio ?? 0)])}>{ratio === null ? '–' : pct(ratio, 1, true)}</td>
                      <td className={cx(td, 'num text-right', toneText[toneOf(shift ?? 0)])}>{shift === null ? '–' : points(shift)}</td>
                      <td className={td}><Badge tone={RESULT[e.result].tone}>{RESULT[e.result].label}</Badge></td>
                      <td className={cx(td, 'num text-right', toneText[toneOf(pl)])}>{e.result === 'open' ? '–' : money(pl, currency, true)}</td>
                      {!isSample && (
                        <td className={cx(td, 'pr-0 text-right whitespace-nowrap')}>
                          <button type="button" aria-label={`Edit ${e.match}`} className="rounded p-1.5 text-mute hover:text-ink" onClick={() => setEditing(e)}><Pencil size={15} /></button>
                          <button type="button" aria-label={`Delete ${e.match}`} className="rounded p-1.5 text-mute hover:text-neg" onClick={() => setDeleting(e)}><Trash2 size={15} /></button>
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>}
      {editing && <PositionDialog initial={editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <Modal title="Delete this position?" onClose={() => setDeleting(null)}>
          <p className="text-sm text-mute">{deleting.match}, {deleting.market}. This cannot be undone.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={() => setDeleting(null)}>Keep it</Button>
            <Button className="border-neg text-neg" onClick={async () => { await removeEntry(deleting.id); setDeleting(null) }}>Delete position</Button>
          </div>
        </Modal>
      )}
    </>
  )
}
