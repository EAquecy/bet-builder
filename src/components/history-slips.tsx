'use client'

import { useState } from 'react'
import { kickoffTime, slateTitle } from '@/lib/data/dates'
import type { Band } from '@/lib/bands'
import { pct } from '@/lib/format'
import type { ReviewedDay } from '@/lib/history/review'
import { colorPicks, colorSlips, comboSlips, scoreOf, type Outcome, type ReviewedSlip } from '@/lib/history/slips'
import { MarkIcon } from './history-mark'
import { Badge, Chance, Segmented, Stat, bandFill, cx, type Tone } from './ui'

export type SlipTab = { kind: 'color'; value: Extract<Band, 'green' | 'light' | 'amber'>; name: string } | { kind: 'combo'; value: 'safe' | 'daring'; name: string }

export const OUTCOMES: Record<Outcome, { text: string; tone: Tone }> = { landed: { text: 'Landed', tone: 'pos' }, lost: { text: 'Lost', tone: 'neg' }, void: { text: 'Did not count', tone: 'plain' }, open: { text: 'Waiting', tone: 'plain' } }
const share = (n: number, of: number) => (of ? `${n} of ${of}` : 'None yet')

function Slip({ slip, tz }: { slip: ReviewedSlip; tz: string }) {
  const { text, tone } = OUTCOMES[slip.outcome]
  const right = slip.games.filter((g) => g.pick.mark === 'right').length
  const several = new Set(slip.games.map((g) => g.match.saved.id)).size > 1
  return (
    <article className="min-w-0 rounded-2xl bg-surface p-4 shadow-[0_4px_0_rgb(5_34_18/0.4)]">
      <h3 className="flex items-start justify-between gap-3 text-xl leading-tight"><span className="text-balance">{slip.title}</span><span className="shrink-0 font-sans"><Badge tone={tone}>{text}</Badge></span></h3>
      <p className="mt-1 mb-1.5 text-xs text-mute">{right} of {slip.games.length} right{slip.games.some((g) => g.pick.mark === null) && ' so far'}. We gave all of it {slip.p < 0.01 ? 'under 1%' : pct(slip.p, 0)}.</p>
      <ul className="divide-y divide-line">
        {slip.games.map(({ match: { saved, result, postponed }, pick }) => (
          <li key={saved.id + pick.id} className="flex items-start gap-2.5 py-1.5">
            <MarkIcon mark={postponed ? 'void' : pick.mark} />
            <span className="min-w-0 flex-1 leading-snug">
              {(several || slip.league !== 'all') && <span className="block text-xs text-mute">{several && `${saved.home} vs ${saved.away}, `}{postponed ? 'postponed' : result ? result.ft.join(':') : kickoffTime(saved.kickoff, tz)}</span>}
              <span className="block text-[0.9375rem] font-semibold">{pick.label}</span>
              {pick.actual && !pick.actual.startsWith('final') && <span className="block text-xs text-mute">{pick.actual[0]!.toUpperCase() + pick.actual.slice(1)}</span>}
            </span>
            <span className="mt-0.5"><Chance p={pick.p} says="We said" quiet /></span>
          </li>
        ))}
      </ul>
    </article>
  )
}

/** One section of the history, with a choice between its kinds of slip. */
export function SlipSection({ tabs, days, tz }: { tabs: readonly SlipTab[]; days: ReviewedDay[]; tz: string }) {
  const [value, setValue] = useState(tabs[0]!.value)
  const tab = tabs.find((t) => t.value === value)!
  return (
    <>
      <div className="mb-5">
        <Segmented label="Kind" value={value} onChange={setValue} options={tabs.map((t) => ({ value: t.value, label: <>{t.kind === 'color' && <span className={cx('size-3 shrink-0 rounded-[3px] ring-1 ring-white/60', bandFill[t.value])} aria-hidden />}{t.name}</> }))} />
        <p className="mt-1.5 max-w-prose text-sm text-mute">{tab.kind === 'color' ? 'The Bet Builder slip of this color for each league, as it stood at kickoff, since 30 December 2026.' : 'The combinations from Risk level, as they stood when their first game kicked off.'} One wrong pick loses the whole slip.</p>
      </div>
      <SlipHistory key={value} tab={tab} days={days} tz={tz} />
    </>
  )
}

/** How one kind of slip did overall, then every slip by day. */
function SlipHistory({ tab, days, tz }: { tab: SlipTab; days: ReviewedDay[]; tz: string }) {
  const color = tab.kind === 'color'
  const list = days.map((d) => ({ date: d.date, slips: tab.kind === 'color' ? colorSlips(d, tab.value) : comboSlips(d, tab.value) })).filter((d) => d.slips.length)
  if (!list.length)
    return (
      <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center">
        <p className="font-medium">No {tab.name.toLowerCase()} {color ? 'slips' : 'combinations'} here yet</p>
        {!color && <p className="mx-auto mt-1 max-w-prose text-sm text-mute">They are saved before kickoff from 31 December 2026. Earlier ones were not saved, so we can’t show fairly how they did.</p>}
      </div>
    )
  const slips = list.flatMap((d) => d.slips)
  const all = scoreOf(slips)
  const onCards = tab.kind === 'color' ? scoreOf([], days.flatMap((d) => colorPicks(d, tab.value))) : null
  const said = (s: { marked: number; said: number }) => (s.marked ? `We said ${pct(s.said, 0)} on average` : 'Waiting for results')
  const rate = (n: number, of: number) => (of ? <>{share(n, of)} <span className="text-base font-normal text-mute">({pct(n / of, 0)})</span></> : share(n, of))
  return (
    <>
      <div className={cx('mb-6 grid gap-4 rounded-2xl bg-surface p-4', onCards ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
        <Stat label={color ? 'Whole slips that landed' : 'Combinations that landed'} value={rate(all.landed, all.decided)} note={all.decided ? `By our chances, about ${all.expected.toFixed(1)} should have` : 'Waiting for results'} />
        <Stat label={color ? 'Picks right on the slips' : 'Single picks right'} value={rate(all.right, all.marked)} note={said(all)} />
        {onCards && <Stat label={`All ${tab.name.toLowerCase()} picks on the cards`} value={rate(onCards.right, onCards.marked)} note={said(onCards)} />}
      </div>
      {list.map((d, i) => {
        const day = scoreOf(d.slips)
        return (
          <details key={d.date} open={i < 2} className="mb-6">
            <summary className="mb-4 rounded-xl bg-night px-4 py-3 text-white">
              <h2 className="inline text-2xl">{slateTitle(d.date)}</h2>
              <span className="num ml-3 text-sm">{day.decided ? `${day.landed} of ${day.decided} landed` : 'Waiting for results'}</span>
            </summary>
            <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">{d.slips.map((s) => <Slip key={s.key} slip={s} tz={tz} />)}</div>
          </details>
        )
      })}
    </>
  )
}
