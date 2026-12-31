'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { dateIn, kickoffTime, slateTitle } from '@/lib/data/dates'
import { slipTotal } from '@/lib/model/ready'
import { currentDay, dayWord, nextDay, WORDS, type OtherSport } from '@/lib/sports/config'
import { slipPick } from '@/lib/sports/history'
import { meaningOf } from '@/lib/sports/meaning'
import type { OpenDay } from '@/lib/sports/pages'
import { priceOf } from '@/lib/sports/price'
import type { SportPick } from '@/lib/sports/types'
import { repositories, type SlipMarks } from '@/lib/storage'
import { useApp } from '../app-state'
import { Skeleton } from '../match/match-center'
import { Odds, box } from '../odds'
import { Code, COLORS, CopyButton, chance, SPORTYBET, toggled, type Choice } from '../slip-parts'
import { Button, Chance, Notice, Segmented, bandFill, cx } from '../ui'
import { StateBadge, vs } from './parts'
import { useNow } from '../use-now'
import { useSportDay, type SportRow } from './use-sport'

export function SportBuilder(props: { sport: OtherSport; days: OpenDay[] }) {
  const { ready } = useApp()
  return ready ? <Builders {...props} /> : <Skeleton />
}

function Builders({ sport, days }: { sport: OtherSport; days: OpenDay[] }) {
  const { timezone } = useApp()
  const words = WORDS[sport]
  const [color, setColor] = useState<Choice['value']>('green')
  const [group, setGroup] = useState('all')
  const choice = COLORS.find((c) => c.value === color)!
  const now = new Date(useNow())
  const own = dateIn(timezone, now)
  const word = (day: string) => dayWord(sport, day, own)
  const [picked, setWhen] = useState<'today' | 'tomorrow' | null>(null)
  const [current, next] = [currentDay(sport, now), nextDay(sport, now)]
  const playsOn = (day: string) => days.some((d) => d.date === day && d.games.length > 0)
  // The reader's own day comes first. In the early hours that is already the NBA's next night. A day without games gives way to the next one.
  const when = picked ?? (playsOn(next) && (next === own || !playsOn(current)) ? 'tomorrow' : 'today')
  const { date, rows } = useSportDay(sport, days, when === 'tomorrow')
  const groups = [...Map.groupBy(rows, (r) => r.game.group)]
  const shown = groups.filter(([g]) => group === 'all' || g === group || !groups.some(([x]) => x === group))
  return (
    <>
      <h1 className="text-3xl font-extrabold">Bet Builder — {slateTitle(date)}</h1>
      <p className="mt-1 mb-4 max-w-prose text-sm text-mute">One slip per color{sport === 'tennis' && ' and tournament'}, with the single likeliest pick of that color from each {words.game}’s card. A slip stays here until all its {words.games} have been played. Untick any you don’t want: the more you keep, the less likely they are to all land. Odds with ~ are our estimates, not SportyBet’s prices.</p>
      <div className="mb-5 flex flex-wrap gap-3">
        <Segmented label="Day" value={when} onChange={setWhen} options={[{ value: 'today', label: word(current) }, { value: 'tomorrow', label: word(next) }]} />
        {groups.length > 1 && <select aria-label="Tournament" className="field w-52" value={group} onChange={(e) => setGroup(e.target.value)}><option value="all">All tournaments</option>{groups.map(([g]) => <option key={g}>{g}</option>)}</select>}
      </div>
      <div className="mb-5">
        <Segmented label="Color" value={color} onChange={setColor} options={COLORS.map((c) => ({ value: c.value, label: <><span className={cx('size-3 shrink-0 rounded-[3px] ring-1 ring-white/60', bandFill[c.value])} aria-hidden />{c.name}</> }))} />
        <p className="mt-1.5 text-sm text-mute">Picks with a chance of {choice.range}.{sport === 'nba' && ' Player picks are left out, because they only count if the player plays.'}</p>
      </div>
      {when === 'tomorrow' && rows.length > 0 && <div className="mb-5"><Notice tone="warn" title="Early picks">{sport === 'nba' ? 'Injury news and odds are not final, so these picks can change on the day.' : 'The odds are not final, so these picks can change on the day.'}</Notice></div>}
      {shown.length ? shown.map(([name, own]) => <Group key={`${name}${date}${color}`} sport={sport} choice={choice} slipId={`slip:${sport}:${name}:${date}:${color}`} name={name} rows={own} tz={timezone} />)
        : <p className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">{sport === 'nba' ? 'No NBA games' : 'No ATP or WTA matches'} {word(date).toLowerCase()}{when === 'today' && playsOn(next) && <span className="mt-4 block"><Button onClick={() => setWhen('tomorrow')}>See {slateTitle(next)}</Button></span>}</p>}
    </>
  )
}

function Group({ sport, choice, slipId, name, rows, tz }: { sport: OtherSport; choice: Choice; slipId: string; name: string; rows: SportRow[]; tz: string }) {
  const words = WORDS[sport]
  const games = rows.flatMap((row): Game[] => { const pick = slipPick(row.game.card, choice.value); return pick ? [{ row, pick, key: `${row.game.id}|${pick.id}` }] : [] })
  const without = rows.filter((r) => !games.some((g) => g.row === r))
  const over = rows.every((r) => r.state === 'done' || r.state === 'waiting' || r.state === 'off')
  const color = choice.name.toLowerCase()
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-2xl font-bold">{name}</h2>
      {over ? <p className="text-sm text-mute">All {words.games} have been played. Their picks are in <Link href={`/${sport}/history`} className="font-semibold text-ink underline">Prediction History</Link>.</p> : <>
        {games.length > 0 && <Slip id={slipId} title={`${name} bet slip, ${color}`} games={games} tz={tz} />}
        {without.length > 0 && <p className={cx('max-w-2xl text-sm text-mute', games.length > 0 && 'mt-3')}>{games.length ? `No ${color} pick in: ${without.map((r) => vs(r.game)).join(', ')}.` : `No ${words.game} here has ${choice.value === 'amber' ? 'an' : 'a'} ${color} pick.`}</p>}
      </>}
    </section>
  )
}

interface Game { row: SportRow; pick: SportPick; key: string }

/** One long slip. Ticks are saved, because phones often reload the page after a visit to another app. */
function Slip({ id, title, games, tz }: { id: string; title: string; games: Game[]; tz: string }) {
  const [{ off, added }, setMarks] = useState<SlipMarks>({ off: [], added: [] })
  const [adding, setAdding] = useState(false)
  useEffect(() => { repositories.slips.load(id).then((marks) => { setMarks(marks); setAdding(marks.added.length > 0) }).catch(console.error) }, [id])
  const change = (next: SlipMarks) => { setMarks(next); repositories.slips.save(id, next).catch(console.error) }
  const kept = games.filter((g) => !off.includes(g.key))
  const total = slipTotal(kept.map((g) => ({ ...priceOf(g.pick), p: g.pick.p })))
  const steps = kept.filter((g) => g.row.state === 'before' || added.includes(g.key))
  const begun = kept.length - steps.length
  const done = kept.filter((g) => added.includes(g.key)).length
  const line = ({ row: { game, state } }: Game) => <>{vs(game)}, {kickoffTime(game.start, tz)} {state !== 'before' && <StateBadge state={state} />}</>
  return (
    <article aria-labelledby={id} className="w-full max-w-2xl overflow-hidden rounded-2xl bg-surface shadow-[0_3px_0_rgb(0_0_0/0.35)]">
      <h3 id={id} className="flex items-center gap-3 bg-sun px-4 py-3 font-display text-xl leading-tight font-bold text-night"><span className="min-w-0 flex-1">{title}</span><span className="text-sm font-semibold">{kept.length} {kept.length === 1 ? 'pick' : 'picks'}</span></h3>
      {adding && (
        <div className="border-b border-line bg-canvas px-4 py-2.5 text-sm">
          <p className="flex items-center gap-3"><span className="min-w-0 flex-1 font-semibold" aria-live="polite">{done === steps.length ? 'All added. Now get your code in SportyBet.' : `${done} of ${steps.length} added`}</span>{done > 0 && <button type="button" onClick={() => change({ off, added: [] })} className="font-semibold text-accent hover:underline">Start again</button>}</p>
          <p className="mt-0.5 text-mute">Open each game on SportyBet and tap the pick. Tick it here once you’ve added it. The names below are the usual ones, which we have not checked on SportyBet yet. <a href={SPORTYBET} target="_blank" rel="noreferrer" className="font-semibold whitespace-nowrap text-accent underline">Open SportyBet</a></p>
          {begun > 0 && <p className="mt-0.5 text-mute">{begun} already started, so left out here.</p>}
        </div>
      )}
      <ul className="divide-y divide-line border-b border-line px-1.5">
        {(adding ? steps : games).map((g) => {
          const { pick } = g
          const on = adding ? added.includes(g.key) : !off.includes(g.key)
          const means = meaningOf(pick.id, g.row.game)
          return (
            <li key={g.key} className="py-0.5">
              <label className={cx('flex min-h-12 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm leading-tight hover:bg-canvas', on === adding && 'opacity-60')}>
                <input type="checkbox" className={cx(box, adding && 'size-5')} checked={on} aria-label={adding ? `${pick.label} added` : undefined} onChange={() => change(adding ? { off, added: toggled(added, g.key) } : { off: toggled(off, g.key), added: added.filter((x) => x !== g.key) })} />
                <span className={cx('min-w-0 flex-1', adding && on && 'line-through')}>
                  <span className="mb-0.5 block text-xs text-mute">{line(g)}</span>
                  {adding && <span className="block text-mute">{pick.event}</span>}
                  <span className={cx('block font-medium', adding && 'text-base font-semibold')}>{adding ? `${pick.option} (${pick.label})` : pick.label}</span>
                  {!adding && means && <span className="mt-0.5 block text-xs text-mute">{means}</span>}
                </span>
                {!adding && <><Chance p={pick.p} /><Odds price={priceOf(pick)} className="w-12 text-right font-semibold" /></>}
              </label>
            </li>
          )
        })}
      </ul>
      <div className="flex min-h-14 items-center gap-3 bg-canvas px-4 py-2 text-sm">
        <p aria-live="polite" className="min-w-0 flex-1">{total ? <><Odds price={total} className="text-xl font-bold" /><span className="ml-2 whitespace-nowrap text-mute"><span className="num">{chance(total.p)}</span> chance it all lands</span></> : 'Tick at least one pick'}</p>
        <CopyButton label="Copy slip" text={[title, ...kept.map((g) => `${vs(g.row.game)}\n${g.pick.label}: ${g.pick.event} › ${g.pick.option}`)].join('\n\n')} disabled={!kept.length} />
      </div>
      <div className="bg-canvas px-4 pb-3"><Button className="w-full" onClick={() => setAdding(!adding)} disabled={!adding && !steps.length}>{adding ? 'Back to the slip' : 'Add it in SportyBet, step by step'}</Button></div>
      <Code id={id} />
    </article>
  )
}
