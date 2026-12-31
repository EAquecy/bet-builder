'use client'

import { useMemo, useState } from 'react'
import { bandOf, type Band } from '@/lib/bands'
import { dateIn, kickoffTime, slateTitle } from '@/lib/data/dates'
import { pct } from '@/lib/format'
import { WORDS, type OtherSport } from '@/lib/sports/config'
import { colorSlips, scoreOf, scoreText, stateOf, type ReviewedGame, type ReviewedSlate, type ReviewedSlip } from '@/lib/sports/history'
import { meaningOf } from '@/lib/sports/meaning'
import type { LiveGames } from '@/lib/sports/types'
import { useApp } from '../app-state'
import { MarkIcon } from '../history-mark'
import { OUTCOMES } from '../history-slips'
import { Badge, Chance, PageTitle, Segmented, Stat, Tabs, bandFill, cx } from '../ui'
import { useNow } from '../use-now'
import { StateBadge, vs } from './parts'
import { useSportLive } from './use-sport'

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1)
const tally = (games: readonly ReviewedGame[]) => { const marks = games.flatMap((g) => g.picks.map((p) => p.mark)); return { right: marks.filter((m) => m === 'right').length, marked: marks.filter((m) => m === 'right' || m === 'wrong').length } }

function GameReview({ sport, item, now, tz, live }: { sport: OtherSport; item: ReviewedGame; now: number; tz: string; live: LiveGames }) {
  const { game, result, off, picks, lessons } = item
  const { right, marked } = tally([item])
  const score = live[game.id]
  const state = stateOf(sport, game, now, result, off, score !== undefined)
  return (
    <article className="flex min-w-0 flex-col rounded-2xl bg-surface p-4 shadow-[0_4px_0_rgb(0_0_0/0.35)]">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-xs text-mute">
        <span className="truncate">{game.group}{!result && <span className="num">, {kickoffTime(game.start, tz)}</span>}</span>
        {result && !result.stopped ? <span className="num font-semibold text-ink">{right} of {marked} right</span> : result ? <Badge>Not finished, so no pick counts</Badge> : <StateBadge state={state} />}
      </div>
      <h3 className="mb-2 flex items-baseline justify-between gap-3 text-2xl leading-tight"><span className="text-balance">{vs(game)}</span>{(result || score) && <span className={cx('num shrink-0', game.model.sport === 'tennis' && 'text-base')}>{result ? scoreText(game, result.final) : score!.score.join('–')}</span>}</h3>
      <ul className="divide-y divide-line">
        {picks.map((p) => {
          const means = meaningOf(p.id, game)
          return (
            <li key={p.id} className="flex items-start gap-2.5 py-1.5">
              <MarkIcon mark={off ? 'void' : p.mark} />
              <span className="min-w-0 flex-1 leading-snug"><span className="block text-[0.9375rem] font-semibold">{p.label}</span>{means && <span className="block text-xs text-mute">{means}</span>}{p.actual && <span className="block text-xs text-mute">{capital(p.actual)}</span>}</span>
              <span className="mt-0.5"><Chance p={p.p} says="We said" quiet /></span>
            </li>
          )
        })}
      </ul>
      {lessons.length > 0 && <details className="mt-3 rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm"><summary className="font-semibold">What went wrong</summary><ul className="mt-2 list-disc space-y-1.5 pl-4 text-ink">{lessons.map((l) => <li key={l}>{l}</li>)}</ul></details>}
      {marked > 0 && right === marked && <p className="mt-3 text-sm font-semibold text-pos">Every marked pick was right.</p>}
    </article>
  )
}

const DayHead = ({ date, note }: { date: string; note: string }) => <summary className="mb-4 rounded-xl bg-night px-4 py-3 text-white"><h2 className="inline text-2xl">{slateTitle(date)}</h2><span className="num ml-3 text-sm">{note}</span></summary>

function SlipReview({ slip, tz, combo }: { slip: ReviewedSlip; tz: string; combo: boolean }) {
  const { text, tone } = OUTCOMES[slip.outcome]
  const several = new Set(slip.games.map((g) => g.game.game.id)).size > 1
  return (
    <article className="min-w-0 rounded-2xl bg-surface p-4 shadow-[0_4px_0_rgb(0_0_0/0.35)]">
      <h3 className="flex items-start justify-between gap-3 text-xl leading-tight"><span className="text-balance">{slip.title}</span><span className="shrink-0 font-sans"><Badge tone={tone}>{text}</Badge></span></h3>
      <p className="mt-1 mb-1.5 text-xs text-mute">{slip.games.filter((g) => g.pick.mark === 'right').length} of {slip.games.length} right{slip.games.some((g) => g.pick.mark === null) && ' so far'}. We gave all of it {slip.p < 0.01 ? 'under 1%' : pct(slip.p, 0)}.</p>
      <ul className="divide-y divide-line">
        {slip.games.map(({ game: { game, result, off }, pick }) => (
          <li key={game.id + pick.id} className="flex items-start gap-2.5 py-1.5">
            <MarkIcon mark={off ? 'void' : pick.mark} />
            <span className="min-w-0 flex-1 leading-snug">
              {(several || !combo) && <span className="block text-xs text-mute">{vs(game)}, {off ? 'called off' : result ? scoreText(game, result.final) : kickoffTime(game.start, tz)}</span>}
              <span className="block text-[0.9375rem] font-semibold">{pick.label}</span>{pick.actual && <span className="block text-xs text-mute">{capital(pick.actual)}</span>}
            </span>
            <span className="mt-0.5"><Chance p={pick.p} says="We said" quiet /></span>
          </li>
        ))}
      </ul>
    </article>
  )
}

type Kind = Extract<Band, 'green' | 'light' | 'amber'> | 'safe' | 'daring'
const KINDS: Record<'colors' | 'risk', { value: Kind; name: string }[]> = {
  colors: [{ value: 'green', name: 'Deep green' }, { value: 'light', name: 'Light green' }, { value: 'amber', name: 'Amber' }],
  risk: [{ value: 'safe', name: 'Safe' }, { value: 'daring', name: 'Daring' }],
}

function SlipSection({ section, days, tz }: { section: 'colors' | 'risk'; days: ReviewedSlate[]; tz: string }) {
  const kinds = KINDS[section]
  const [value, setValue] = useState(kinds[0]!.value)
  const color = value !== 'safe' && value !== 'daring' ? value : null
  const name = kinds.find((k) => k.value === value)!.name.toLowerCase()
  const list = days.map((d) => ({ date: d.date, slips: color ? colorSlips(d, color) : d.combos.filter((c) => c.mood === value) })).filter((d) => d.slips.length)
  const all = scoreOf(list.flatMap((d) => d.slips))
  const cards = color && scoreOf([], days.flatMap((d) => d.games.flatMap((g) => g.picks.filter((p) => bandOf(p.p) === color))))
  const rate = (n: number, of: number) => (of ? <>{n} of {of} <span className="text-base font-normal text-mute">({pct(n / of, 0)})</span></> : 'None yet')
  const said = (s: { marked: number; said: number }) => (s.marked ? `We said ${pct(s.said, 0)} on average` : 'Waiting for results')
  return (
    <>
      <div className="mb-5">
        <Segmented label="Kind" value={value} onChange={setValue} options={kinds.map((k) => ({ value: k.value, label: <>{k.value in bandFill && <span className={cx('size-3 shrink-0 rounded-[3px] ring-1 ring-white/60', bandFill[k.value as Band])} aria-hidden />}{k.name}</> }))} />
        <p className="mt-1.5 max-w-prose text-sm text-mute">{color ? 'The Bet Builder slip of this color, as it stood at the start of each game.' : 'The combinations from Risk level, as they stood when their first game started.'} One wrong pick loses the whole slip.</p>
      </div>
      {!list.length ? <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">No {name} {color ? 'slips' : 'combinations'} here yet</div> : <>
        <div className={cx('mb-6 grid gap-4 rounded-2xl bg-surface p-4', cards ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
          <Stat label={color ? 'Whole slips that landed' : 'Combinations that landed'} value={rate(all.landed, all.decided)} note={all.decided ? `By our chances, about ${all.expected.toFixed(1)} should have` : 'Waiting for results'} />
          <Stat label={color ? 'Picks right on the slips' : 'Single picks right'} value={rate(all.right, all.marked)} note={said(all)} />
          {cards && <Stat label={`All ${name} picks on the cards`} value={rate(cards.right, cards.marked)} note={said(cards)} />}
        </div>
        {list.map((d, i) => {
          const day = scoreOf(d.slips)
          return <details key={d.date} open={i < 2} className="mb-6"><DayHead date={d.date} note={day.decided ? `${day.landed} of ${day.decided} landed` : 'Waiting for results'} /><div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">{d.slips.map((s) => <SlipReview key={s.key} slip={s} tz={tz} combo={!color} />)}</div></details>
        })}
      </>}
    </>
  )
}

export function SportHistory({ sport, days: saved }: { sport: OtherSport; days: ReviewedSlate[] }) {
  const { ready, timezone } = useApp()
  const now = useNow()
  const today = dateIn(timezone, new Date(now))
  // Picks for a later day are saved early, but stay hidden until the reader's midnight, as on the other pages.
  const days = useMemo(() => saved.filter((d) => d.date <= today), [saved, today])
  const words = WORDS[sport]
  const [section, setSection] = useState<'games' | 'colors' | 'risk'>('games')
  const [group, setGroup] = useState('all')
  const live = useSportLive(sport, useMemo(() => days.slice(0, 3).flatMap((d) => d.games.map((g) => g.game)), [days]), now)
  if (!ready) return <div aria-busy="true" aria-label="Loading prediction history" className="h-96 animate-pulse rounded-2xl bg-surface" />
  const groups = [...new Set(days.flatMap((d) => d.games.map((g) => g.game.group)))].sort()
  const inGroup = (g: ReviewedGame) => group === 'all' || g.game.group === group
  const shown = days.map((d) => ({ ...d, games: d.games.filter(inGroup), combos: d.combos.filter((c) => c.games.every((x) => inGroup(x.game))) })).filter((d) => d.games.length)
  const latest = shown.findIndex((d) => tally(d.games).marked > 0)
  return (
    <>
      <PageTitle title="Prediction History" action={groups.length > 1 && <select aria-label="Tournament" className="field w-52" value={group} onChange={(e) => setGroup(e.target.value)}><option value="all">All tournaments</option>{groups.map((g) => <option key={g}>{g}</option>)}</select>}>
        {sport === 'nba' ? 'Every NBA night and its picks.' : 'Every day of ATP and WTA matches and its picks.'} Picks are saved beforehand and never changed after {words.start}. They get a tick or a cross once the result is in. The percentage is the chance we gave a pick.
      </PageTitle>
      <Tabs label="Kind of prediction" value={section} onChange={setSection} tabs={[{ value: 'games', label: `All ${words.games}` }, { value: 'colors', label: 'Traffic Lights' }, { value: 'risk', label: 'Risk level' }]}>
        {section !== 'games' ? <SlipSection key={section} section={section} days={shown} tz={timezone} /> : shown.length ? shown.map((d, i) => {
          const { right, marked } = tally(d.games)
          return <details key={d.date} open={i === 0 || i === latest} className="mb-6"><DayHead date={d.date} note={marked ? `${right} of ${marked} right (${pct(right / marked, 0)})` : `${d.games.length} ${d.games.length === 1 ? words.game : words.games}, no results yet`} /><div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">{d.games.map((g) => <GameReview key={g.game.id} sport={sport} item={g} now={now} tz={timezone} live={live} />)}</div></details>
        }) : <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">No saved picks yet</div>}
      </Tabs>
    </>
  )
}
