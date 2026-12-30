'use client'

import { Check, Copy } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { kickoffTime, shiftDate, slateTitle } from '@/lib/data/dates'
import type { Band } from '@/lib/bands'
import { LEAGUES } from '@/lib/data/types'
import { pct } from '@/lib/format'
import { meaning } from '@/lib/model/meaning'
import type { CardPick } from '@/lib/model/analyse'
import { priceCard, type Price, type Total } from '@/lib/model/price-card'
import { singlePick, slipStays, slipTotal, type SinglePick } from '@/lib/model/ready'
import { repositories, type SlipMarks } from '@/lib/storage'
import { useApp } from '../app-state'
import { Badge, Button, Chance, Notice, Segmented, bandFill, cx } from '../ui'
import { Odds, box } from './match-card'
import { Skeleton } from './match-center'
import { StandingLine } from './standing'
import { usePlaying, useSlate, type SavedCard, type SlateRow } from './use-slate'

export function ReadyBuilders({ saved }: { saved: SavedCard[] }) {
  const { ready } = useApp()
  return ready ? <Builders saved={saved} /> : <Skeleton />
}

type Color = Band | 'any'
const COLORS = [{ value: 'green', name: 'Deep green', range: '86% and up' }, { value: 'light', name: 'Light green', range: '76 to 85%' }, { value: 'amber', name: 'Amber', range: '66 to 75%' }, { value: 'any', name: 'Mix', range: null }] as const satisfies readonly { value: Color; name: string; range: string | null }[]
type Choice = (typeof COLORS)[number]

function Builders({ saved }: { saved: SavedCard[] }) {
  const { timezone, league } = useApp()
  const [when, setWhen] = useState<'today' | 'tomorrow'>('today')
  const tomorrow = when === 'tomorrow'
  const [color, setColor] = useState<Choice['value']>('green')
  const choice = COLORS.find((c) => c.value === color)!
  const { today, rows, data, error, retry } = useSlate(saved, tomorrow)
  usePlaying(rows)
  // Only leagues with a match that day get a heading.
  const groups = LEAGUES.filter(({ id }) => league === 'all' || league === id).map(({ id, name }) => ({ id, name, rows: rows.filter((r) => r.match.league === id) })).filter((g) => g.rows.length)
  return (
    <>
      <h1 className="text-3xl font-extrabold">Bet Builder — {slateTitle(shiftDate(today, tomorrow ? 1 : 0))}</h1>
      <p className="mt-1 mb-4 max-w-prose text-sm text-mute">One slip per league and color, with the single likeliest pick of that color from each game’s card. A slip stays here until all the league’s games have been played. A game’s pick can change when its real lineups come out, but not after it kicks off. Untick any you don’t want: the more you keep, the less likely they are to all land. Odds with ~ are our estimates, not SportyBet’s prices.</p>
      <div className="mb-5"><Segmented label="Day" value={when} onChange={setWhen} options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }]} /></div>
      <div className="mb-5">
        <Segmented label="Color" value={color} onChange={setColor} options={COLORS.map((c) => ({ value: c.value, label: <>{c.value !== 'any' && <span className={cx('size-3 shrink-0 rounded-[3px] ring-1 ring-white/60', bandFill[c.value])} aria-hidden />}{c.name}</> }))} />
        <p className="mt-1.5 text-sm text-mute">{choice.range ? `Picks with a chance of ${choice.range}.` : 'The likeliest pick from every game, whatever its color.'} Player picks are left out, because they only count if the player starts.</p>
      </div>
      {tomorrow && rows.length > 0 && <div className="mb-5"><Notice tone="warn" title="Early picks">Tomorrow’s injuries, lineups and odds are not final, so these picks can change in the morning.</Notice></div>}
      {data?.mode === 'sample' && <div className="mb-5"><Notice tone="warn" title="Sample data">These matches and prices are invented. Do not use them to bet.</Notice></div>}
      {error ? (
        <Notice tone="neg" title="The matches could not be loaded"><p>{error}</p><Button className="mt-3" onClick={retry}>Try again</Button></Notice>
      ) : !data ? <Skeleton /> : groups.length ? groups.map((g) => <League key={`${g.id}${when}${color}`} choice={choice} slipId={`slip:${g.id}:${shiftDate(today, tomorrow ? 1 : 0)}${color === 'any' ? '' : `:${color}`}`} name={g.name} rows={g.rows} tz={timezone} />) : (
        <p className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">{league === 'all' ? `No matches ${when} in the leagues we cover` : `No matches ${when} in this league`}</p>
      )}
    </>
  )
}

const vs = ({ match }: SlateRow) => `${match.home.short} v ${match.away.short}`

function League({ choice, slipId, name, rows, tz }: { choice: Choice; slipId: string; name: string; rows: SlateRow[]; tz: string }) {
  const onSlip = useMemo(() => rows.filter((r) => Date.parse(r.match.kickoff) >= FIRST_SLIPS), [rows])
  const before = rows.filter((r) => !onSlip.includes(r))
  const show = slipStays(onSlip.map((r) => r.match.status))
  const games = useMemo(() => onSlip.flatMap((row): Game[] => {
    const { match, analysis, saved } = row
    const best = (card: readonly CardPick[]) => singlePick(card, match.home.short, match.away.short, choice.value === 'any' ? null : choice.value)
    // The card follows the real lineups and is fixed at the game's own kickoff, so the slip is too.
    const pick = best(analysis.card)
    if (!pick) return []
    const isNew = saved?.first !== undefined && best(saved.first.card)?.id !== pick.id
    const { prices, total } = priceCard(analysis, [pick])
    return [{ row, pick, price: prices[0]!, total: total([pick.id]), key: `${match.id}|${pick.id}`, isNew }]
  }), [onSlip, choice])
  const without = onSlip.filter((r) => !games.some((g) => g.row === r))
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-2xl font-bold">{name}</h2>
      {show ? games.length > 0 && <Slip key={slipId} id={slipId} title={`${name} bet slip${choice.value === 'any' ? '' : `, ${choice.name.toLowerCase()}`}`} games={games} tz={tz} /> : <p className="text-sm text-mute">All games have been played. Their picks are in <Link href="/history" className="font-semibold text-ink underline">Prediction History</Link>.</p>}
      {show && without.length > 0 && <p className={cx('max-w-2xl text-sm text-mute', games.length > 0 && 'mt-3')}>{games.length ? `No ${choice.name.toLowerCase()} pick in: ${without.map(vs).join(', ')}.` : `No game here has ${choice.value === 'amber' ? 'an' : 'a'} ${choice.name.toLowerCase()} pick.`}</p>}
      {show && before.length > 0 && <p className="mt-3 text-sm text-mute">Kicked off before this slip was made: {before.map(vs).join(', ')}.</p>}
    </section>
  )
}

/** The slips were first published at this time. Earlier games were never on one, so they are not added afterwards. */
const FIRST_SLIPS = Date.parse('2026-12-26T13:03:00Z')

/** SportyBet Ghana's front page. No address opens a slip with picks in it, short of a booking code. */
const SPORTYBET = 'https://www.sportybet.com/gh/'

const toggled = (off: string[], id: string) => (off.includes(id) ? off.filter((x) => x !== id) : [...off, id])
const pickLine = (row: SlateRow, x: SinglePick) => `${vs(row)}\n${x.label}: ${x.path.join(' › ')}`

interface Game { row: SlateRow; pick: SinglePick; price: Price; total: Total | null; key: string; isNew: boolean }

/** One long slip for a league. It stays whole until every game has been played. */
function Slip({ id, title, games, tz }: { id: string; title: string; games: Game[]; tz: string }) {
  const [{ off, added }, setMarks] = useState<SlipMarks>({ off: [], added: [] })
  const [adding, setAdding] = useState(false)
  // Phones often reload the page after a visit to another app, so ticks are saved.
  useEffect(() => {
    repositories.slips.load(id).then((marks) => {
      setMarks(marks)
      setAdding(marks.added.length > 0)
    }).catch(console.error)
  }, [id])
  const change = (next: SlipMarks) => {
    setMarks(next)
    repositories.slips.save(id, next).catch(console.error)
  }
  const kept = games.filter((g) => !off.includes(g.key))
  const totals = kept.map((g) => g.total)
  const total = totals.includes(null) ? null : slipTotal(totals.flatMap((t) => t ?? []))
  // A game that has kicked off can no longer be added, so the step list only keeps those already ticked.
  const steps = kept.filter((g) => g.row.match.status === 'scheduled' || added.includes(g.key))
  const begun = kept.length - steps.length
  const done = kept.filter((g) => added.includes(g.key)).length
  return (
    <article aria-labelledby={id} className="w-full max-w-2xl overflow-hidden rounded-2xl bg-surface shadow-[0_3px_0_rgb(5_34_18/0.4)]">
      <h3 id={id} className="flex items-center gap-3 bg-sun px-4 py-3 font-display text-xl leading-tight font-bold text-[#0b2e18]">
        <span className="min-w-0 flex-1">{title}</span>
        <span className="text-sm font-semibold">{kept.length} {kept.length === 1 ? 'pick' : 'picks'}</span>
      </h3>
      {adding && (
        <div className="border-b border-line bg-canvas px-4 py-2.5 text-sm">
          <p className="flex items-center gap-3"><span className="min-w-0 flex-1 font-semibold" aria-live="polite">{done === steps.length ? 'All added. Now get your code in SportyBet.' : `${done} of ${steps.length} added`}</span>{done > 0 && <button type="button" onClick={() => change({ off, added: [] })} className="font-semibold text-pos hover:underline">Start again</button>}</p>
          <p className="mt-0.5 text-mute">Open each game on SportyBet and tap the pick, not in the Bet Builder. Tick it here once you’ve added it. <a href={SPORTYBET} target="_blank" rel="noreferrer" className="font-semibold whitespace-nowrap text-pos underline">Open SportyBet</a></p>
          {begun > 0 && <p className="mt-0.5 text-mute">{begun} {begun === 1 ? 'game has' : 'games have'} kicked off, so {begun === 1 ? 'it is' : 'they are'} left out here.</p>}
        </div>
      )}
      <ul className="divide-y divide-line border-b border-line px-1.5">
        {adding
          ? steps.map((g) => <StepRow key={g.key} pick={g.pick} row={g.row} tz={tz} done={added.includes(g.key)} toggle={() => change({ off, added: toggled(added, g.key) })} />)
          : games.map((g) => <PickRow key={g.key} pick={g.pick} row={g.row} tz={tz} price={g.price} isNew={g.isNew} on={!off.includes(g.key)} toggle={() => change({ off: toggled(off, g.key), added: added.filter((y) => y !== g.key) })} />)}
      </ul>
      <div className="flex min-h-14 items-center gap-3 bg-canvas px-4 py-2 text-sm">
        <p aria-live="polite" className="min-w-0 flex-1">
          {total ? <><Odds price={total} className="text-xl font-bold" /><span className="ml-2 whitespace-nowrap text-mute"><span className="num">{chance(total.p)}</span> chance it all lands</span></> : kept.length ? 'These cannot all land' : 'Tick at least one pick'}
        </p>
        <CopyButton label="Copy slip" text={[title, ...kept.map((g) => pickLine(g.row, g.pick))].join('\n\n')} disabled={!kept.length} />
      </div>
      <div className="px-4 pb-3 bg-canvas">
        <Button className="w-full" onClick={() => setAdding(!adding)} disabled={!adding && !steps.length}>{adding ? 'Back to the slip' : 'Add it in SportyBet, step by step'}</Button>
      </div>
      <Code id={id} />
    </article>
  )
}

const STATES = { scheduled: null, started: 'In play', finished: 'Finished', postponed: 'Postponed' } as const
function State({ row }: { row: SlateRow }) {
  const text = STATES[row.match.status]
  return text && <Badge tone={row.match.status === 'started' ? 'warn' : 'plain'}>{text}</Badge>
}

const GameLine = ({ row, tz }: { row: SlateRow; tz: string }) => <>{vs(row)}, {kickoffTime(row.match.kickoff, tz)} <State row={row} /></>

/** Long slips go below 1%, where rounding would say 0%. */
const chance = (p: number) => (p < 0.01 ? 'under 1%' : pct(p, 0))

function PickRow({ pick: x, row, tz, price, isNew, on, toggle }: { pick: SinglePick; row: SlateRow; tz: string; price: Price; isNew: boolean; on: boolean; toggle: () => void }) {
  const means = meaning(x.id, x.label)
  return (
    <li className="py-0.5">
      <label className={cx('flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm leading-tight hover:bg-canvas', !on && 'opacity-60')}>
        <input type="checkbox" className={box} checked={on} onChange={toggle} />
        <span className="min-w-0 flex-1">
          <span className="mb-0.5 block text-xs text-mute"><GameLine row={row} tz={tz} /></span>
          <span className="block font-medium">{x.label}</span>
          {means && <span className="mt-0.5 block text-xs text-mute">{means}</span>}
          <StandingLine match={row.match} id={x.id} />
          {isNew && row.match.status === 'scheduled' && <span className="mt-0.5 block text-xs font-semibold text-pos">New since the real lineups came out</span>}
        </span>
        <Chance p={x.p} />
        <Odds price={price} className="w-12 text-right font-semibold" />
      </label>
    </li>
  )
}

/** One pick while the slip is being added in SportyBet: the market and the option to tap, in that order. */
function StepRow({ pick: x, row, tz, done, toggle }: { pick: SinglePick; row: SlateRow; tz: string; done: boolean; toggle: () => void }) {
  return (
    <li className="py-0.5">
      <label className={cx('flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm leading-snug hover:bg-canvas', done && 'opacity-60')}>
        <input type="checkbox" className={cx(box, 'size-5')} checked={done} onChange={toggle} aria-label={`${x.label} added`} />
        <span className={cx('min-w-0 flex-1', done && 'line-through')}>
          <span className="block font-semibold"><GameLine row={row} tz={tz} /></span>
          <span className="block text-mute">{x.path.slice(0, -1).join(' › ')}</span>
          <span className="block text-base font-semibold">{x.path.at(-1)}</span>
        </span>
      </label>
    </li>
  )
}

function CopyButton({ label, text, disabled }: { label: string; text: string; disabled?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }
  return <button type="button" onClick={copy} disabled={disabled} className="flex shrink-0 items-center gap-1.5 py-1 font-semibold text-pos hover:underline disabled:opacity-50">{copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}<span aria-live="polite">{copied ? 'Copied' : label}</span></button>
}

/** Keeps the booking code the user got from SportyBet for a league’s slip. The app never makes one up. */
function Code({ id }: { id: string }) {
  const [code, setCode] = useState('')
  useEffect(() => {
    repositories.codes.list().then((all) => setCode(all[id] ?? '')).catch(console.error)
  }, [id])
  const change = (text: string) => {
    const next = text.toUpperCase().replace(/[^A-Z0-9]/g, '')
    setCode(next)
    repositories.codes.save(id, next).catch(console.error)
  }
  return (
    <div className="flex min-h-11 items-center gap-3 border-t border-line px-4 py-1.5 text-sm">
      <label className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-mute">SportyBet code</span>
        <input value={code} onChange={(e) => change(e.target.value)} placeholder="Paste yours" autoComplete="off" spellCheck={false} className="num w-full min-w-0 rounded-md border border-line bg-canvas px-2 py-1 font-semibold placeholder:font-normal placeholder:text-mute" />
      </label>
      {code && <CopyButton label="Copy code" text={code} />}
    </div>
  )
}
