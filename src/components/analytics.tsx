'use client'

import { Check, Minus, X } from 'lucide-react'
import { useState } from 'react'
import { leagueName, type LeagueId } from '@/lib/data/types'
import { pct } from '@/lib/format'
import { BOTH_NEEDED, MIN_MATCHES, MIN_PICKS, MODERATE, MOSTLY_RIGHT, ONE_ENOUGH, type EventRecord, type Fault, type Report, type Verdict } from '@/lib/history/analytics'
import { Badge, PageTitle, Panel, Stat, Tip, cx, type Tone } from './ui'

const GROUPS = [
  { title: 'Mostly right', note: `${pct(MOSTLY_RIGHT, 0)} or more came in`, icon: Check, chip: 'bg-pos text-white', bar: 'bg-pos', from: MOSTLY_RIGHT, to: Infinity },
  { title: 'Moderate', note: `${pct(MODERATE, 0)} to ${pct(MOSTLY_RIGHT - 0.01, 0)} came in`, icon: Minus, chip: 'bg-sun text-night', bar: 'bg-amber', from: MODERATE, to: MOSTLY_RIGHT },
  { title: 'Mostly wrong', note: `Less than ${pct(MODERATE, 0)} came in`, icon: X, chip: 'bg-neg text-white', bar: 'bg-neg', from: -Infinity, to: MODERATE },
] as const

const VERDICT: Record<Exclude<Verdict, 'early'>, { text: string; tone: Tone }> = {
  fine: { text: 'On track', tone: 'pos' }, confident: { text: 'We are too confident', tone: 'neg' }, careful: { text: 'We are too careful', tone: 'warn' },
}
const KINDS: Record<Fault['kind'], { text: string; tone: Tone }> = { ours: { text: 'Our choice', tone: 'neg' }, misread: { text: 'We misjudged', tone: 'warn' }, mixed: { text: 'Part luck', tone: 'plain' } }

const rateOf = (r: EventRecord) => r.right / r.marked

const TICKS = [0, 25, 50, 75, 100]
const COLUMNS = 'grid grid-cols-[7.5rem_minmax(0,1fr)_2.75rem] items-center gap-x-2.5'

/** One bet type: a thick bar for what came in and a dark line for the chance we gave. Tapping it gives the figures. */
function Bar({ record, fill }: { record: EventRecord; fill: string }) {
  const rate = rateOf(record)
  return (
    <li>
      <Tip title={record.name} text={`${record.right} of ${record.marked} came in, which is ${pct(rate, 0)}. We said ${pct(record.expected, 0)} on average.`} className={cx(COLUMNS, 'relative w-full py-1.5 text-left')}>
        <span className="min-w-0 text-[0.8125rem] leading-tight font-semibold">
          {record.name}
          <span className="block text-xs font-normal text-mute">{record.right} of {record.marked}</span>
          {record.verdict !== 'early' && <Badge tone={VERDICT[record.verdict].tone}>{VERDICT[record.verdict].text}</Badge>}
        </span>
        <span className="relative block h-6">
          <span className={cx('block h-full rounded-r', fill)} style={{ width: `${rate * 100}%` }} />
          <span className="absolute -inset-y-1 w-[3px] -translate-x-1/2 bg-ink ring-1 ring-surface" style={{ left: `${record.expected * 100}%` }} />
        </span>
        <span className="num text-right text-sm font-semibold">{pct(rate, 0)}</span>
      </Tip>
    </li>
  )
}

/** Bars over a 0 to 100% scale. */
function BarChart({ records, fill }: { records: EventRecord[]; fill: string }) {
  return (
    <div className="relative">
      <div className={cx(COLUMNS, 'pointer-events-none absolute inset-0 items-stretch')} aria-hidden>
        <div className="relative col-start-2 mb-6">
          {TICKS.map((t) => <span key={t} className={cx('absolute inset-y-0 w-px -translate-x-1/2', t ? 'bg-line' : 'bg-edge')} style={{ left: `${t}%` }} />)}
        </div>
      </div>
      <ul>{records.map((r) => <Bar key={r.name} record={r} fill={fill} />)}</ul>
      <div className={cx(COLUMNS, 'h-6')} aria-hidden>
        <div className="num relative col-start-2 h-4 text-[0.6875rem] text-mute">
          {TICKS.map((t) => <span key={t} className="absolute -translate-x-1/2" style={{ left: `${t}%` }}>{t}</span>)}
        </div>
      </div>
    </div>
  )
}

/** A column per league on wider screens, with a dark line at the chance we gave. */
function LeagueColumns({ leagues }: { leagues: Report['leagues'] }) {
  return (
    <ul className="hidden gap-4 sm:flex">
      {leagues.map((l) => (
        <li key={l.id} className="min-w-0 flex-1">
          <Tip title={l.name} text={`${l.right} of ${l.marked} came in, which is ${pct(rateOf(l), 0)}. We said ${pct(l.expected, 0)} on average.`} className="block w-full text-center">
            <span className="num block pb-1.5 text-sm font-semibold">{pct(rateOf(l), 0)}</span>
            <span className="relative flex h-44 items-end justify-center border-b border-edge">
              <span className="block w-full max-w-14 rounded-t bg-info" style={{ height: `${rateOf(l) * 100}%` }} />
              <span className="absolute left-1/2 h-[3px] w-full max-w-16 -translate-x-1/2 translate-y-1/2 bg-ink ring-1 ring-surface" style={{ bottom: `${l.expected * 100}%` }} />
            </span>
            <span className="mt-1.5 block text-xs leading-tight font-semibold">{l.name}</span>
            <span className="num block text-[0.6875rem] text-mute">{l.right}/{l.marked}</span>
          </Tip>
        </li>
      ))}
    </ul>
  )
}

const Said = () => <span className="inline-flex items-center gap-1.5 align-bottom"><span className="h-4 w-[3px] bg-ink" aria-hidden />The chance we gave</span>

export function Analytics({ reports }: { reports: (Report & { id: LeagueId | 'all' })[] }) {
  const [league, setLeague] = useState<LeagueId | 'all'>('all')
  const shown = reports.find((r) => r.id === league) ?? reports[0]
  if (!shown) return <><PageTitle title="Analytics" /><div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">No results yet</div></>
  const { total, events, leagues, faults } = shown
  const sorted = events.filter((e) => e.marked >= MIN_PICKS)
  const few = events.filter((e) => e.marked < MIN_PICKS)
  const twoPart = sorted.some((e) => e.name === ONE_ENOUGH || e.name === BOTH_NEEDED)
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
          <div className="num mt-4 flex h-9 gap-0.5 overflow-hidden rounded-lg text-sm font-semibold text-white" role="img" aria-label={`${total.right} picks right and ${total.marked - total.right} wrong`}>
            {([[total.right, 'right', 'bg-pos'], [total.marked - total.right, 'wrong', 'bg-neg']] as const).map(([n, word, fill]) => n > 0 && <span key={word} className={cx('flex min-w-fit items-center px-2.5', fill)} style={{ flex: `${n} 1 0` }}>{n} {word}</span>)}
          </div>
        </Panel>

        <Panel title="How often each bet type came in" note={<>Shown in percent. Tap a bar for its figures. <Said /></>}>
          <div className="grid items-start gap-x-8 gap-y-6 xl:grid-cols-3">
            {GROUPS.map(({ title, note, icon: Icon, chip, bar, from, to }) => {
              const rows = sorted.filter((e) => rateOf(e) >= from && rateOf(e) < to).sort((a, b) => rateOf(b) - rateOf(a) || b.marked - a.marked)
              return (
                <section key={title} className="min-w-0">
                  <h3 className="flex items-center gap-2 text-lg leading-tight"><span className={cx('grid size-6 place-items-center rounded-full', chip)}><Icon size={15} strokeWidth={3} aria-hidden /></span>{title}</h3>
                  <p className="mt-0.5 mb-2 text-sm text-mute">{note}</p>
                  {rows.length ? <BarChart records={rows} fill={bar} /> : <p className="text-sm text-mute">Nothing here yet.</p>}
                </section>
              )
            })}
          </div>
          {twoPart && (
            <div className="mt-5 border-t border-line pt-4 text-sm text-mute">
              <h3 className="text-lg leading-tight text-ink">Picks with two parts</h3>
              <p className="mt-1 max-w-prose">Each of these is one pick, not two bets. Take Barry Town 0:2 Penybont on 26 December.</p>
              <ul className="mt-2 max-w-prose space-y-2">
                <li><span className="font-semibold text-ink">One is enough:</span> “Penybont or over 2.5 goals” was right. There were only 2 goals, but Penybont won.</li>
                <li><span className="font-semibold text-ink">Both must happen:</span> “Barry Town or Penybont &amp; over 1.5 goals” was right. One of the teams won, and there were 2 goals. With only 1 goal it would have been wrong.</li>
              </ul>
            </div>
          )}
        </Panel>

        {leagues.length > 1 && <Panel title="How often each league came in" note={<Said />}><div className="sm:hidden"><BarChart records={[...leagues].sort((a, b) => rateOf(b) - rateOf(a))} fill="bg-info" /></div><LeagueColumns leagues={leagues} /></Panel>}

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

        {few.length > 0 && (
          <Panel title="Too few to sort" note={`Fewer than ${MIN_PICKS} marked picks so far.`}>
            <ul className="divide-y divide-line text-sm">{few.map((e) => <li key={e.name} className="flex justify-between gap-3 py-2"><span>{e.name}</span><span className="num text-mute">{e.right} of {e.marked} right</span></li>)}</ul>
          </Panel>
        )}
      </div>
    </>
  )
}
