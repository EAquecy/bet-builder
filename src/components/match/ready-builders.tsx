'use client'

import { Check, Copy } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useId, useMemo, useState } from 'react'
import { kickoffTime, shiftDate, slateTitle } from '@/lib/data/dates'
import { LEAGUES } from '@/lib/data/types'
import { pct } from '@/lib/format'
import { priceCard, type Price } from '@/lib/model/price-card'
import { readyBuilder, slipPicks, slipTotal, type ReadyPick } from '@/lib/model/ready'
import { repositories } from '@/lib/storage'
import { useApp } from '../app-state'
import { Button, Notice, Segmented, cx } from '../ui'
import { Odds, box } from './match-card'
import { Skeleton } from './match-center'
import { useSlate, type SavedCard, type SlateRow } from './use-slate'

export function ReadyBuilders({ saved }: { saved: SavedCard[] }) {
  const { ready } = useApp()
  return ready ? <Builders saved={saved} /> : <Skeleton />
}

function Builders({ saved }: { saved: SavedCard[] }) {
  const { timezone, league } = useApp()
  const [when, setWhen] = useState<'today' | 'tomorrow'>('today')
  const tomorrow = when === 'tomorrow'
  const { today, rows, data, error, retry } = useSlate(saved, tomorrow)
  // Only leagues with a match that day get a heading.
  const groups = LEAGUES.filter(({ id }) => league === 'all' || league === id).map(({ id, name }) => ({ id, name, rows: rows.filter((r) => r.match.league === id) })).filter((g) => g.rows.length)
  return (
    <>
      <h1 className="text-3xl font-extrabold">Bet Builder — {slateTitle(shiftDate(today, tomorrow ? 1 : 0))}</h1>
      <p className="mt-1 mb-4 max-w-prose text-sm text-mute">One long slip per league with the likeliest picks from every game, then a builder for each match. Untick any you don’t want: the more you keep, the less likely they are to all land. Under each pick is where to find it in SportyBet’s Bet Builder. Odds with ~ are our estimates, not SportyBet’s prices.</p>
      <div className="mb-5"><Segmented label="Day" value={when} onChange={setWhen} options={[{ value: 'today', label: 'Today' }, { value: 'tomorrow', label: 'Tomorrow' }]} /></div>
      {tomorrow && rows.length > 0 && <div className="mb-5"><Notice tone="warn" title="Early picks">Tomorrow’s injuries, lineups and odds are not final, so these picks can change in the morning.</Notice></div>}
      {data?.mode === 'sample' && <div className="mb-5"><Notice tone="warn" title="Sample data">These matches and prices are invented. Do not use them to bet.</Notice></div>}
      {error ? (
        <Notice tone="neg" title="The matches could not be loaded"><p>{error}</p><Button className="mt-3" onClick={retry}>Try again</Button></Notice>
      ) : !data ? <Skeleton /> : groups.length ? groups.map((g) => <League key={`${g.id}${when}`} slipId={`slip:${g.id}:${shiftDate(today, tomorrow ? 1 : 0)}`} name={g.name} rows={g.rows} tz={timezone} />) : (
        <p className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">{league === 'all' ? `No matches ${when} in the leagues we cover` : `No matches ${when} in this league`}</p>
      )}
    </>
  )
}

const vs = ({ match }: SlateRow) => `${match.home.short} v ${match.away.short}`

function League({ slipId, name, rows, tz }: { slipId: string; name: string; rows: SlateRow[]; tz: string }) {
  // The page can stay open past kickoff, so the clock decides as well as the feed.
  const isOpen = ({ match }: SlateRow) => match.status === 'scheduled' && Date.parse(match.kickoff) > new Date().getTime()
  const open = rows.filter(isOpen)
  const closed = rows.filter((r) => !isOpen(r))
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-2xl font-bold">{name}</h2>
      {open.length > 1 && (
        <>
          <Slip id={slipId} name={name} rows={open} tz={tz} />
          <h3 className="mt-6 mb-3 text-lg font-bold">Match by match</h3>
        </>
      )}
      <div className="grid items-start gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,21.5rem),1fr))]">
        {open.map((r) => <Builder key={r.match.id} row={r} tz={tz} />)}
      </div>
      {closed.length > 0 && <p className={cx('text-sm text-mute', open.length > 0 && 'mt-3')}>Already started: {closed.map(vs).join(', ')}. Their picks are in <Link href="/history" className="underline">Prediction History</Link>.</p>}
    </section>
  )
}

function Builder({ row, tz }: { row: SlateRow; tz: string }) {
  const { match, analysis } = row
  const id = useId()
  const [off, setOff] = useState<string[]>([])
  const picks = useMemo(() => readyBuilder(analysis.card, match.home.short, match.away.short), [analysis, match])
  const { prices, total: totalOf } = useMemo(() => priceCard(analysis, picks), [analysis, picks])
  const kept = picks.filter((x) => !off.includes(x.id))
  const total = totalOf(kept.map((x) => x.id))
  return (
    <article aria-labelledby={`${id}t`} className="flex w-full min-w-0 flex-col overflow-hidden rounded-2xl bg-surface shadow-[0_3px_0_rgb(5_34_18/0.4)]">
      <h3 id={`${id}t`} className="flex items-center gap-3 bg-[#104a26] px-4 py-2.5 font-display text-lg leading-tight font-bold text-white">
        <span className="min-w-0 flex-1">{vs(row)}</span>
        <span className="num text-base text-sun">{kickoffTime(match.kickoff, tz)}</span>
      </h3>
      <ul className="px-1.5 py-1.5">
        {picks.map((x, i) => <PickRow key={x.id} pick={x} price={prices[i]!} on={!off.includes(x.id)} toggle={() => setOff(toggled(off, x.id))} />)}
      </ul>
      <div className="mt-auto flex min-h-12 items-center gap-3 border-t border-line bg-canvas px-4 py-2 text-sm">
        <p aria-live="polite" className="min-w-0 flex-1">
          {total ? <><Odds price={total} className="text-lg font-bold" /><span className="ml-2 whitespace-nowrap text-mute"><span className="num">{pct(total.p, 0)}</span> chance all {kept.length} land</span></> : kept.length ? 'These cannot all land' : 'Tick at least one pick'}
        </p>
        <CopyButton label="Copy picks" text={pickLines(row, kept)} disabled={!kept.length} />
      </div>
      <Code id={match.id} />
    </article>
  )
}

const toggled = (off: string[], id: string) => (off.includes(id) ? off.filter((x) => x !== id) : [...off, id])
const pickLines = (row: SlateRow, picks: readonly ReadyPick[]) => [vs(row), ...picks.map((x) => `${x.label}: ${x.path.join(' › ')}`)].join('\n')

/** One long slip for a league: the likeliest picks from each game that has not started. */
function Slip({ id, name, rows, tz }: { id: string; name: string; rows: SlateRow[]; tz: string }) {
  const [off, setOff] = useState<string[]>([])
  const title = `${name} bet slip`
  const games = useMemo(() => rows.map((row) => {
    const { match, analysis } = row
    const picks = slipPicks(readyBuilder(analysis.card, match.home.short, match.away.short))
    return { row, picks, ...priceCard(analysis, picks), key: (x: ReadyPick) => `${match.id}|${x.id}` }
  }).filter((g) => g.picks.length), [rows])
  const kept = games.map((g) => ({ ...g, kept: g.picks.filter((x) => !off.includes(g.key(x))) })).filter((g) => g.kept.length)
  const totals = kept.map((g) => g.total(g.kept.map((x) => x.id)))
  const total = totals.includes(null) ? null : slipTotal(totals.flatMap((t) => t ?? []))
  const count = kept.reduce((n, g) => n + g.kept.length, 0)
  return (
    <article aria-labelledby={id} className="w-full max-w-2xl overflow-hidden rounded-2xl bg-surface shadow-[0_3px_0_rgb(5_34_18/0.4)]">
      <h3 id={id} className="flex items-center gap-3 bg-sun px-4 py-3 font-display text-xl leading-tight font-bold text-[#0b2e18]">
        <span className="min-w-0 flex-1">{title}</span>
        <span className="text-sm font-semibold">{kept.length} {kept.length === 1 ? 'game' : 'games'}, {count} {count === 1 ? 'pick' : 'picks'}</span>
      </h3>
      {games.map((g) => (
        <section key={g.row.match.id} className="border-b border-line px-1.5 pt-2.5 pb-1.5">
          <h4 className="flex gap-3 px-2.5 font-display text-base font-bold"><span className="min-w-0 flex-1">{vs(g.row)}</span><span className="num text-sm font-semibold text-mute">{kickoffTime(g.row.match.kickoff, tz)}</span></h4>
          <ul>
            {g.picks.map((x, i) => <PickRow key={x.id} pick={x} price={g.prices[i]!} on={!off.includes(g.key(x))} toggle={() => setOff(toggled(off, g.key(x)))} />)}
          </ul>
        </section>
      ))}
      <div className="flex min-h-14 items-center gap-3 bg-canvas px-4 py-2 text-sm">
        <p aria-live="polite" className="min-w-0 flex-1">
          {total ? <><Odds price={total} className="text-xl font-bold" /><span className="ml-2 whitespace-nowrap text-mute"><span className="num">{chance(total.p)}</span> chance it all lands</span></> : count ? 'These cannot all land' : 'Tick at least one pick'}
        </p>
        <CopyButton label="Copy slip" text={[title, ...kept.map((g) => pickLines(g.row, g.kept))].join('\n\n')} disabled={!count} />
      </div>
      <Code id={id} />
    </article>
  )
}

/** Long slips go below 1%, where rounding would say 0%. */
const chance = (p: number) => (p < 0.01 ? 'under 1%' : pct(p, 0))

function PickRow({ pick: x, price, on, toggle }: { pick: ReadyPick; price: Price; on: boolean; toggle: () => void }) {
  return (
    <li>
      <label className={cx('flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm leading-tight hover:bg-canvas', !on && 'opacity-60')}>
        <input type="checkbox" className={box} checked={on} onChange={toggle} />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{x.label}</span>
          <span className="mt-0.5 block text-xs text-mute">{x.path.slice(0, -1).join(' › ')} › <span className="font-semibold text-ink">{x.path.at(-1)}</span></span>
        </span>
        <span className="num text-xs text-mute"><span className="sr-only">Chance </span>{pct(x.p, 0)}</span>
        <Odds price={price} className="w-12 text-right font-semibold" />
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

/** Keeps the booking code the user got from SportyBet for a match or a league's slip. The app never makes one up. */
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
