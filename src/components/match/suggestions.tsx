'use client'

import { Flame, Shield } from 'lucide-react'
import { useMemo, useState } from 'react'
import { LEAGUES, leagueName } from '@/lib/data/types'
import { dateIn } from '@/lib/data/dates'
import { pct } from '@/lib/format'
import { matchKits } from '@/lib/kits'
import { acrossMatches, sameMatch, sameMatchPicks, type Mood, type Row, type Suggestion, withLessons } from '@/lib/model/suggest'
import { useApp } from '../app-state'
import { Shirt } from '../kit'
import { PositionDialog } from '../position-dialog'
import { Button, Term, cx } from '../ui'

const MOODS = {
  safe: { title: 'Safe', note: 'Likelier picks, smaller odds. Safe means more likely, not guaranteed.', icon: Shield, head: 'bg-[#1462c4]' },
  daring: { title: 'Daring', note: 'Long shots with bigger odds. Expect most of these to lose.', icon: Flame, head: 'bg-[#c42525]' },
} as const

/** Used only for picks without a price, as a typical figure. */
const TYPICAL_MARGIN = 0.05

function Slip({ s, onLog }: { s: Suggestion; onLog: (s: Suggestion) => void }) {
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
                <span className="font-semibold">{leg.label}</span> <span className="num text-sm text-mute">{pct(leg.model, 0)}</span>
                {!single && <span className="block text-xs text-mute">{m.home.short} vs {m.away.short}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div className="shrink-0 rounded-lg bg-sun px-3 py-2 text-center text-ink">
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
  items: Suggestion[]
}

/** Combinations shown per group before "Show more", so that a full Saturday stays short enough to scroll. */
const FIRST = 3

function Slips({ title, items, onLog }: Group & { onLog: (s: Suggestion) => void }) {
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

function Section({ mood, groups, onLog }: { mood: Mood; groups: Group[]; onLog: (s: Suggestion) => void }) {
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
  const [logging, setLogging] = useState<Suggestion | null>(null)
  const blocks = useMemo(() => {
    const both = (of: (mood: Mood) => Group[]) => (['safe', 'daring'] as const).map((mood) => ({ mood, groups: of(mood) }))
    if (single) return [{ id: 'match', title: null, count: 1, sections: both((mood) => [{ title: null, items: rows.flatMap((r) => sameMatch(r, mood) ?? []).map(withLessons) }]) }]
    const leagues = LEAGUES.flatMap(({ id }) => {
      const own = rows.filter((r) => r.match.league === id && r.match.status === 'scheduled')
      // A league whose games have all started has nothing left to suggest.
      if (!own.length) return []
      return [{ id: id as string, title: leagueName(id), count: own.length, sections: both((mood) => [{ title: 'From one match', items: sameMatchPicks(own, mood).map(withLessons) }, { title: 'Across matches', items: acrossMatches(own, mood).map(withLessons) }]) }]
    })
    if (leagues.length < 2) return leagues
    return [...leagues, { id: 'all', title: 'All leagues together', count: null, sections: both((mood) => [{ title: null, items: acrossMatches(rows, mood).map(withLessons) }]) }]
  }, [rows, single])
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
