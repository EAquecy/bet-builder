'use client'

import { Flame, Shield } from 'lucide-react'
import { useMemo, useState } from 'react'
import { LEAGUES, leagueName, type Match } from '@/lib/data/types'
import { dateIn } from '@/lib/data/dates'
import { pct } from '@/lib/format'
import { matchKits } from '@/lib/kits'
import type { SavedCombo } from '@/lib/history/types'
import type { Leg } from '@/lib/model/analyse'
import { acrossMatches, sameMatch, sameMatchPicks, type Mood, type Row, type Suggestion, withLessons } from '@/lib/model/suggest'
import { useApp } from '../app-state'
import { Shirt } from '../kit'
import { PositionDialog } from '../position-dialog'
import { Button, Chance, Term, cx } from '../ui'
import { useSavedCombos } from './saved-combos'

export const MOODS = {
  safe: { title: 'Safe', note: 'Likelier picks, smaller odds. Safe means more likely, not guaranteed.', icon: Shield, head: 'bg-[#1462c4]' },
  daring: { title: 'Daring', note: 'Long shots with bigger odds. Expect most of these to lose.', icon: Flame, head: 'bg-[#c42525]' },
} as const

/** What a slip needs, from a combination worked out now or a saved one. */
type Shown = Omit<Suggestion, 'picks'> & { picks: { match: Match; leg: Pick<Leg, 'id' | 'label' | 'model'> }[] }

const fromSaved = ({ id, title, mood, p, quote, marginKept, picks }: SavedCombo, rows: readonly Row[]): Shown =>
  ({ id, title, mood, p, fairOdds: 1 / p, quote, marginKept, picks: picks.map((x) => ({ match: rows.find((r) => r.match.id === x.match)!.match, leg: { id: x.id, label: x.label, model: x.p } })) })

/** Used only for picks without a price, as a typical figure. */
const TYPICAL_MARGIN = 0.05

function Slip({ s, onLog }: { s: Shown; onLog: (s: Shown) => void }) {
  const single = s.picks.every((x) => x.match.id === s.picks[0]!.match.id)
  const { match } = s.picks[0]!
  const kits = matchKits(match.home.short, match.away.short)
  const margin = s.marginKept ?? 1 - (1 - TYPICAL_MARGIN) ** s.picks.length
  return (
    <li className="rounded-xl border border-line bg-canvas p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {single ? (
            <h5 className="flex items-center gap-1.5 font-display text-xl leading-tight font-bold">
              <Shirt kit={kits[0]} className="size-7 shrink-0" />{match.home.short} vs {match.away.short}<Shirt kit={kits[1]} className="size-7 shrink-0" />
            </h5>
          ) : (
            <h5 className="font-display text-xl leading-tight font-bold">{s.title}</h5>
          )}
          <ul className="mt-2 space-y-1.5 text-[0.9375rem]">
            {s.picks.map(({ match: m, leg }) => (
              <li key={m.id + leg.id}>
                <span className="mr-1 font-semibold">{leg.label}</span> <Chance p={leg.model} />
                {!single && <span className="block text-xs text-mute">{m.home.short} vs {m.away.short}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div className="shrink-0 rounded-lg border border-edge bg-surface px-3 py-2 text-center text-ink">
          <div className="num text-2xl leading-none font-bold">{pct(s.p, 0)}</div>
          <div className="mt-1 text-xs">all land</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3 text-sm">
        <p className="min-w-0 flex-1 basis-52 text-mute">
          Only worth it above <span className="num font-semibold text-ink">{s.fairOdds.toFixed(2)}</span>.
          {s.quote && <> The best prices today pay about <span className="num font-semibold text-ink">{s.quote.toFixed(2)}</span>.</>}{' '}
          <Term k="marginKept">Margin</Term> grows with each pick: {s.marginKept === null ? 'typically around' : 'about'} <span className="num text-ink">{pct(Math.max(0, margin), 0)}</span> here.
        </p>
        <Button onClick={() => onLog(s)}>Log it</Button>
      </div>
    </li>
  )
}

interface Group {
  title: string | null
  items: Shown[]
}

/** Combinations shown per group before "Show more", so that a full Saturday stays short enough to scroll. */
const FIRST = 3

function Slips({ title, items, onLog }: Group & { onLog: (s: Shown) => void }) {
  const [open, setOpen] = useState(false)
  const more = items.length - FIRST
  return (
    <div>
      {title && <h4 className="mb-3 text-xl">{title}</h4>}
      <ul className="space-y-3">{(open ? items : items.slice(0, FIRST)).map((s) => <Slip key={s.id} s={s} onLog={onLog} />)}</ul>
      {more > 0 && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-3 text-sm font-semibold text-pos hover:underline">{open ? 'Show fewer' : `Show ${more} more ${more === 1 ? 'match' : 'matches'}`}</button>}
    </div>
  )
}

function Section({ mood, groups, onLog }: { mood: Mood; groups: Group[]; onLog: (s: Shown) => void }) {
  const { title, note, icon: Icon, head } = MOODS[mood]
  const filled = groups.filter((g) => g.items.length)
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl bg-surface shadow-[0_4px_0_rgb(5_34_18/0.4)]">
      <header className={cx('flex items-center gap-3 px-5 py-4 text-white', head)}>
        <Icon size={30} className="shrink-0" aria-hidden />
        <div><h3 className="text-3xl leading-none font-extrabold">{title}</h3><p className="mt-1 text-sm">{note}</p></div>
      </header>
      <div className="space-y-6 p-4 sm:p-5">
        {filled.length === 0 && <p className="text-sm text-mute">Nothing fits right now. Matches that have started are left out.</p>}
        {filled.map((g) => <Slips key={g.title} {...g} onLog={onLog} />)}
      </div>
    </section>
  )
}

/** Safe and daring combinations for each league of a slate and across leagues, or for one match. */
export function Suggestions({ rows, single }: { rows: Row[]; single?: boolean }) {
  const { timezone } = useApp()
  const [logging, setLogging] = useState<Shown | null>(null)
  const combos = useSavedCombos()
  const blocks = useMemo(() => {
    const openRow = (c: SavedCombo & { date: string }, id: string) => rows.some((r) => r.match.id === id && r.match.status === 'scheduled' && r.match.kickoff.slice(0, 10) === c.date)
    const usable = combos.filter((c) => c.picks.every((x) => openRow(c, x.match)))
    // Once the day is saved, these are what the history marks, so nothing else is offered for its matches.
    const isSaved = (own: readonly Row[]) => own.some((r) => combos.some((c) => c.date === r.match.kickoff.slice(0, 10) && c.picks.some((x) => x.match === r.match.id)))
    const kept = (scope: SavedCombo['scope'], mood: Mood, across: boolean) => usable.filter((c) => c.scope === scope && c.mood === mood && (c.title !== null) === across).map((c) => fromSaved(c, rows))
    const both = (of: (mood: Mood) => Group[]) => (['safe', 'daring'] as const).map((mood) => ({ mood, groups: of(mood) }))
    if (single) return [{ id: 'match', title: null, count: 1, sections: both((mood) => [{ title: null, items: isSaved(rows) ? usable.filter((c) => c.mood === mood && c.title === null).map((c) => fromSaved(c, rows)) : rows.flatMap((r) => sameMatch(r, mood) ?? []).map(withLessons) }]) }]
    const leagues = LEAGUES.flatMap(({ id }) => {
      const own = rows.filter((r) => r.match.league === id && r.match.status === 'scheduled')
      // A league whose games have all started has nothing left to suggest.
      if (!own.length) return []
      return [{ id: id as string, title: leagueName(id), count: own.length, sections: both((mood) => [{ title: 'From one match', items: isSaved(own) ? kept(id, mood, false) : sameMatchPicks(own, mood).map(withLessons) }, { title: 'Across matches', items: isSaved(own) ? kept(id, mood, true) : acrossMatches(own, mood).map(withLessons) }]) }]
    })
    if (leagues.length < 2) return leagues
    return [...leagues, { id: 'all', title: 'All leagues together', count: null, sections: both((mood) => [{ title: null, items: isSaved(rows) ? kept('all', mood, true) : acrossMatches(rows, mood).map(withLessons) }]) }]
  }, [rows, single, combos])
  return (
    <>
      {blocks.length === 0 && <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">Every match has started, so there is nothing left to suggest.</div>}
      {blocks.length > 1 && (
        <nav aria-label="Leagues" className="mb-5 flex flex-wrap gap-2">
          {blocks.map((b) => <a key={b.id} href={`#risk-${b.id}`} className="rounded-full border border-edge bg-canvas px-3 py-1.5 text-sm font-semibold hover:bg-night">{b.title}</a>)}
        </nav>
      )}
      <div className="space-y-9">
        {blocks.map((b) => (
          <section key={b.id} id={`risk-${b.id}`} className="scroll-mt-32">
            {b.title && <h2 className="mb-3 flex items-baseline gap-3 text-3xl leading-tight font-extrabold">{b.title}{b.count && <span className="font-sans text-sm font-normal text-mute">{b.count} {b.count === 1 ? 'match' : 'matches'}</span>}</h2>}
            <div className={cx('grid items-start gap-5', single ? 'md:grid-cols-2' : 'lg:grid-cols-2')}>
              {b.sections.map((s) => <Section key={s.mood} {...s} onLog={setLogging} />)}
            </div>
          </section>
        ))}
      </div>
      {logging && (
        <PositionDialog
          onClose={() => setLogging(null)}
          initial={{
            date: dateIn(timezone, logging.picks[0]!.match.kickoff),
            match: [...new Set(logging.picks.map((x) => `${x.match.home.short} vs ${x.match.away.short}`))].join(', '),
            market: logging.picks
              .map((x) => (logging.picks.some((y) => y.match.id !== x.match.id) ? `${x.match.home.short} vs ${x.match.away.short}: ${x.leg.label}` : x.leg.label))
              .join(' + '),
          }}
        />
      )}
    </>
  )
}
