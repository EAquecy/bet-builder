'use client'

import { Check, Minus, X } from 'lucide-react'
import { useState } from 'react'
import { leagueName, type LeagueId } from '@/lib/data/types'
import { pct } from '@/lib/format'
import { MIN_MATCHES, MIN_PICKS, MODERATE, MOSTLY_RIGHT, type EventRecord, type Fault, type Report, type Verdict } from '@/lib/history/analytics'
import { Badge, PageTitle, Panel, Stat, cx, type Tone } from './ui'

const GROUPS = [
  { title: 'Mostly right', note: `${pct(MOSTLY_RIGHT, 0)} or more came in`, icon: Check, chip: 'bg-pos text-white', bar: 'bg-pos', from: MOSTLY_RIGHT, to: Infinity },
  { title: 'Moderate', note: `${pct(MODERATE, 0)} to ${pct(MOSTLY_RIGHT - 0.01, 0)} came in`, icon: Minus, chip: 'bg-sun text-night', bar: 'bg-warn', from: MODERATE, to: MOSTLY_RIGHT },
  { title: 'Mostly wrong', note: `Less than ${pct(MODERATE, 0)} came in`, icon: X, chip: 'bg-neg text-white', bar: 'bg-neg', from: -Infinity, to: MODERATE },
] as const

const VERDICT: Record<Exclude<Verdict, 'early'>, { text: string; tone: Tone }> = {
  fine: { text: 'On track', tone: 'pos' }, confident: { text: 'We are too confident', tone: 'neg' }, careful: { text: 'We are too careful', tone: 'warn' },
}
const KINDS: Record<Fault['kind'], { text: string; tone: Tone }> = { ours: { text: 'Our choice', tone: 'neg' }, misread: { text: 'We misjudged', tone: 'warn' }, mixed: { text: 'Part luck', tone: 'plain' } }

const rateOf = (r: EventRecord) => r.right / r.marked

/** The bar is what came in, the dark line is the chance we gave. */
function Row({ record, bar }: { record: EventRecord; bar: string }) {
  const rate = rateOf(record)
  return (
    <li className="py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-[0.9375rem] font-semibold">{record.name}</span>
        <span className="num shrink-0 font-semibold">{pct(rate, 0)}</span>
      </div>
      <div className="relative my-1.5 h-2 rounded-full bg-raised" aria-hidden>
        <div className={cx('h-full rounded-full', bar)} style={{ width: `${rate * 100}%` }} />
        <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-ink ring-2 ring-surface" style={{ left: `${record.expected * 100}%` }} />
      </div>
      <p className="num flex flex-wrap items-center justify-between gap-x-3 text-xs text-mute">
        <span>{record.right} of {record.marked} right</span>
        <span>We said {pct(record.expected, 0)}</span>
      </p>
      {record.verdict !== 'early' && <Badge tone={VERDICT[record.verdict].tone}>{VERDICT[record.verdict].text}</Badge>}
    </li>
  )
}

export function Analytics({ reports }: { reports: (Report & { id: LeagueId | 'all' })[] }) {
  const [league, setLeague] = useState<LeagueId | 'all'>('all')
  const shown = reports.find((r) => r.id === league) ?? reports[0]
  if (!shown) return <><PageTitle title="Analytics" /><div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">No results yet</div></>
  const { total, events, leagues, faults } = shown
  const sorted = events.filter((e) => e.marked >= MIN_PICKS)
  const few = events.filter((e) => e.marked < MIN_PICKS)
  return (
    <>
      <PageTitle
        title="Analytics"
        action={reports.length > 2 && (
          <select aria-label="League" className="field w-44" value={league} onChange={(e) => setLeague(e.target.value as LeagueId | 'all')}>
            {reports.map(({ id }) => <option key={id} value={id}>{id === 'all' ? 'All leagues' : leagueName(id)}</option>)}
          </select>
        )}
      >
        Which kinds of pick we get right, and which we get wrong, from every marked pick in Prediction History.
      </PageTitle>
      <div className="space-y-5">
        <Panel>
          <div className="grid grid-cols-3 gap-4">
            <Stat label="Came in" value={pct(rateOf(total), 0)} note={`${total.right} of ${total.marked} picks`} />
            <Stat label="We said" value={pct(total.expected, 0)} note="on average" />
            <Stat label="Games" value={total.matches} />
          </div>
        </Panel>

        <div className="grid items-start gap-5 lg:grid-cols-3">
          {GROUPS.map(({ title, note, icon: Icon, chip, bar, from, to }) => {
            const rows = sorted.filter((e) => rateOf(e) >= from && rateOf(e) < to)
            return (
              <Panel key={title} title={<span className="flex items-center gap-2"><span className={cx('grid size-6 place-items-center rounded-full', chip)}><Icon size={15} strokeWidth={3} aria-hidden /></span>{title}</span>} note={note}>
                {rows.length ? <ul className="-my-2.5 divide-y divide-line">{rows.map((r) => <Row key={r.name} record={r} bar={bar} />)}</ul> : <p className="text-sm text-mute">Nothing here yet.</p>}
              </Panel>
            )
          })}
        </div>
        <p className="text-sm text-mute">The bar shows how many came in. The dark line on it is the chance we gave. The kinds with the most right picks come first.</p>

        {faults.length > 0 && (
          <Panel title="Where we fell short" note={total.matches < MIN_MATCHES ? `Early figures. With only ${total.matches} games, some of this can still be luck.` : undefined}>
            <ul className="grid gap-x-10 gap-y-5 md:grid-cols-2">
              {faults.map((f) => (
                <li key={f.title}>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1"><h3 className="text-lg leading-tight">{f.title}</h3><Badge tone={KINDS[f.kind].tone}>{KINDS[f.kind].text}</Badge></div>
                  <p className="mt-1 max-w-prose text-sm text-mute">{f.text}</p>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-2">
          {leagues.length > 1 && <Panel title="By league"><ul className="-my-2.5 divide-y divide-line">{leagues.map((l) => <Row key={l.id} record={l} bar="bg-info" />)}</ul></Panel>}
          {few.length > 0 && (
            <Panel title="Too few to sort" note={`Fewer than ${MIN_PICKS} marked picks so far.`}>
              <ul className="divide-y divide-line text-sm">{few.map((e) => <li key={e.name} className="flex justify-between gap-3 py-2"><span>{e.name}</span><span className="num text-mute">{e.right} of {e.marked} right</span></li>)}</ul>
            </Panel>
          )}
        </div>
      </div>
    </>
  )
}
