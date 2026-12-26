'use client'

import { Check, Copy } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { kickoffTime, shiftDate, slateTitle } from '@/lib/data/dates'
import { LEAGUES, type LeagueId } from '@/lib/data/types'
import { pct } from '@/lib/format'
import { priceCard, type Price } from '@/lib/model/price-card'
import { readyBuilder, singlePick, slipPicks, slipStays, slipTotal, type ReadyPick } from '@/lib/model/ready'
import { repositories, type SlipMarks } from '@/lib/storage'
import { useApp } from '../app-state'
import { Badge, Button, Notice, Segmented, cx } from '../ui'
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
      <p className="mt-1 mb-4 max-w-prose text-sm text-mute">One long slip per league with the likeliest picks from every game. It stays here until all its games have been played. Untick any you don’t want: the more you keep, the less likely they are to all land. Odds with ~ are our estimates, not SportyBet’s prices.</p>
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
  const onSlip = rows.filter((r) => Date.parse(r.match.kickoff) >= FIRST_SLIPS)
  const before = rows.filter((r) => !onSlip.includes(r))
  const show = slipStays(onSlip.map((r) => r.match.status))
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-2xl font-bold">{name}</h2>
      {show ? <Slip key={slipId} id={slipId} name={name} singles={!BUILDER_LEAGUES.includes(rows[0]!.match.league)} rows={onSlip} tz={tz} /> : <p className="text-sm text-mute">All games have been played. Their picks are in <Link href="/history" className="font-semibold text-ink underline">Prediction History</Link>.</p>}
      {show && before.length > 0 && <p className="mt-3 text-sm text-mute">Kicked off before this slip was made: {before.map(vs).join(', ')}.</p>}
    </section>
  )
}

/** The slips were first published at this time. Earlier games were never on one, so they are not added afterwards. */
const FIRST_SLIPS = Date.parse('2026-12-26T13:03:00Z')

/** SportyBet Ghana's front page. No address opens a slip with picks in it, short of a booking code. */
const SPORTYBET = 'https://www.sportybet.com/gh/'

const toggled = (off: string[], id: string) => (off.includes(id) ? off.filter((x) => x !== id) : [...off, id])
const pickLines = (row: SlateRow, picks: readonly ReadyPick[]) => [vs(row), ...picks.map((x) => `${x.label}: ${x.path.join(' › ')}`)].join('\n')

/** These leagues' slips use SportyBet's Bet Builder. The others have one ordinary pick per game. */
const BUILDER_LEAGUES: readonly LeagueId[] = ['epl']

/** One long slip for a league: the likeliest picks from each game. It stays whole until every game has been played. */
function Slip({ id, name, singles, rows, tz }: { id: string; name: string; singles: boolean; rows: SlateRow[]; tz: string }) {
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
  const title = `${name} bet slip`
  const games = useMemo(() => rows.map((row) => {
    const { match, analysis } = row
    const names = [match.home.short, match.away.short] as const
    // A slip with one game still needs two picks to make a bet builder.
    const picks = singles ? singlePick(analysis.card, ...names) : slipPicks(readyBuilder(analysis.card, ...names), rows.length > 1 ? 1 : 2)
    return { row, picks, ...priceCard(analysis, picks), key: (x: ReadyPick) => `${match.id}|${x.id}` }
  }).filter((g) => g.picks.length), [rows, singles])
  const kept = games.map((g) => ({ ...g, kept: g.picks.filter((x) => !off.includes(g.key(x))) })).filter((g) => g.kept.length)
  const totals = kept.map((g) => g.total(g.kept.map((x) => x.id)))
  const total = totals.includes(null) ? null : slipTotal(totals.flatMap((t) => t ?? []))
  // A game that has kicked off can no longer be added, so the step list only keeps those already ticked.
  const steps = kept.map((g) => ({ ...g, picks: g.kept.filter((x) => g.row.match.status === 'scheduled' || added.includes(g.key(x))) })).filter((g) => g.picks.length)
  const begun = kept.length - steps.length
  const stepCount = steps.reduce((n, g) => n + g.picks.length, 0)
  const count = kept.reduce((n, g) => n + g.kept.length, 0)
  const done = kept.reduce((n, g) => n + g.kept.filter((x) => added.includes(g.key(x))).length, 0)
  return (
    <article aria-labelledby={id} className="w-full max-w-2xl overflow-hidden rounded-2xl bg-surface shadow-[0_3px_0_rgb(5_34_18/0.4)]">
      <h3 id={id} className="flex items-center gap-3 bg-sun px-4 py-3 font-display text-xl leading-tight font-bold text-[#0b2e18]">
        <span className="min-w-0 flex-1">{title}</span>
        <span className="text-sm font-semibold">{kept.length} {kept.length === 1 ? 'game' : 'games'}, {count} {count === 1 ? 'pick' : 'picks'}</span>
      </h3>
      {adding && (
        <div className="border-b border-line bg-canvas px-4 py-2.5 text-sm">
          <p className="flex items-center gap-3"><span className="min-w-0 flex-1 font-semibold" aria-live="polite">{done === stepCount ? 'All added. Now get your code in SportyBet.' : `${done} of ${stepCount} added`}</span>{done > 0 && <button type="button" onClick={() => change({ off, added: [] })} className="font-semibold text-pos hover:underline">Start again</button>}</p>
          <p className="mt-0.5 text-mute">{singles ? 'Open each game on SportyBet and tap the pick under Markets.' : 'Open each game’s Bet Builder on SportyBet and follow the steps.'} Tick it here once you’ve added it. <a href={SPORTYBET} target="_blank" rel="noreferrer" className="font-semibold whitespace-nowrap text-pos underline">Open SportyBet</a></p>
          {begun > 0 && <p className="mt-0.5 text-mute">{begun} {begun === 1 ? 'game has' : 'games have'} kicked off, so {begun === 1 ? 'it is' : 'they are'} left out here.</p>}
        </div>
      )}
      {(adding ? steps : games).map((g) => (
        <section key={g.row.match.id} className={cx('border-b border-line px-1.5', singles ? 'py-0.5' : 'pt-2.5 pb-1.5')}>
          {!singles && <h4 className="flex gap-3 px-2.5 font-display text-base font-bold"><span className="min-w-0 flex-1">{vs(g.row)}</span><State row={g.row} /><span className="num text-sm font-semibold text-mute">{kickoffTime(g.row.match.kickoff, tz)}</span></h4>}
          <ul>
            {g.picks.map((x, i) => {
              const key = g.key(x)
              const game = singles ? <>{vs(g.row)}, {kickoffTime(g.row.match.kickoff, tz)} <State row={g.row} /></> : undefined
              if (!adding) return <PickRow key={x.id} pick={x} game={game} price={g.prices[i]!} on={!off.includes(key)} toggle={() => change({ off: toggled(off, key), added: added.filter((y) => y !== key) })} />
              return <StepRow key={x.id} pick={x} game={game} done={added.includes(key)} toggle={() => change({ off, added: toggled(added, key) })} />
            })}
          </ul>
        </section>
      ))}
      <div className="flex min-h-14 items-center gap-3 bg-canvas px-4 py-2 text-sm">
        <p aria-live="polite" className="min-w-0 flex-1">
          {total ? <><Odds price={total} className="text-xl font-bold" /><span className="ml-2 whitespace-nowrap text-mute"><span className="num">{chance(total.p)}</span> chance it all lands</span></> : count ? 'These cannot all land' : 'Tick at least one pick'}
        </p>
        <CopyButton label="Copy slip" text={[title, ...kept.map((g) => pickLines(g.row, g.kept))].join('\n\n')} disabled={!count} />
      </div>
      <div className="px-4 pb-3 bg-canvas">
        <Button className="w-full" onClick={() => setAdding(!adding)} disabled={!adding && !stepCount}>{adding ? 'Back to the slip' : 'Add it in SportyBet, step by step'}</Button>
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

/** Long slips go below 1%, where rounding would say 0%. */
const chance = (p: number) => (p < 0.01 ? 'under 1%' : pct(p, 0))

function PickRow({ pick: x, game, price, on, toggle }: { pick: ReadyPick; game?: ReactNode; price: Price; on: boolean; toggle: () => void }) {
  return (
    <li>
      <label className={cx('flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm leading-tight hover:bg-canvas', !on && 'opacity-60')}>
        <input type="checkbox" className={box} checked={on} onChange={toggle} />
        <span className="min-w-0 flex-1">
          {game && <span className="mb-0.5 block text-xs text-mute">{game}</span>}
          <span className="block font-medium">{x.label}</span>
          {!game && <span className="mt-0.5 block text-xs text-mute">{x.path.slice(0, -1).join(' › ')} › <span className="font-semibold text-ink">{x.path.at(-1)}</span></span>}
        </span>
        <span className="num text-xs text-mute"><span className="sr-only">Chance </span>{pct(x.p, 0)}</span>
        <Odds price={price} className="w-12 text-right font-semibold" />
      </label>
    </li>
  )
}

/** One pick while the slip is being added in SportyBet: the tab, the market and the option to tap, in that order. */
function StepRow({ pick: x, game, done, toggle }: { pick: ReadyPick; game?: ReactNode; done: boolean; toggle: () => void }) {
  return (
    <li>
      <label className={cx('flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-sm leading-snug hover:bg-canvas', done && 'opacity-60')}>
        <input type="checkbox" className={cx(box, 'size-5')} checked={done} onChange={toggle} aria-label={`${x.label} added`} />
        <span className={cx('min-w-0 flex-1', done && 'line-through')}>
          {game && <span className="block font-semibold">{game}</span>}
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
