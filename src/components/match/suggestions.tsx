'use client'

import { Flame, Shield } from 'lucide-react'
import { useMemo, useState } from 'react'
import { dateIn } from '@/lib/data/dates'
import { pct } from '@/lib/format'
import { matchKits } from '@/lib/kits'
import { acrossMatches, sameMatch, sameMatchPicks, type Mood, type Row, type Suggestion } from '@/lib/model/suggest'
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
            <h4 className="flex items-center gap-1.5 font-display text-xl leading-tight font-bold">
              <Shirt kit={kits[0]} className="size-7 shrink-0" />{match.home.short} vs {match.away.short}<Shirt kit={kits[1]} className="size-7 shrink-0" />
            </h4>
          ) : (
            <h4 className="font-display text-xl leading-tight font-bold">{s.picks.length} matches</h4>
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

function Section({ mood, groups, onLog }: { mood: Mood; groups: { title: string | null; items: Suggestion[] }[]; onLog: (s: Suggestion) => void }) {
  const { title, note, icon: Icon, head } = MOODS[mood]
  const filled = groups.filter((g) => g.items.length)
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl bg-surface shadow-[0_4px_0_rgb(5_34_18/0.4)]">
      <header className={cx('flex items-center gap-3 px-5 py-4 text-white', head)}>
        <Icon size={30} className="shrink-0" aria-hidden />
        <div><h2 className="text-3xl leading-none font-extrabold">{title}</h2><p className="mt-1 text-sm">{note}</p></div>
      </header>
      <div className="space-y-6 p-4 sm:p-5">
        {filled.length === 0 && <p className="text-sm text-mute">Nothing fits right now. Matches that have started are left out.</p>}
        {filled.map((g) => (
          <div key={g.title}>
            {g.title && <h3 className="mb-3 text-xl">{g.title}</h3>}
            <ul className="space-y-3">{g.items.map((s) => <Slip key={s.id} s={s} onLog={onLog} />)}</ul>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Safe and daring combinations for a whole slate, or for one match. */
export function Suggestions({ rows, single }: { rows: Row[]; single?: boolean }) {
  const { timezone } = useApp()
  const [logging, setLogging] = useState<Suggestion | null>(null)
  const sections = useMemo(
    () =>
      (['safe', 'daring'] as const).map((mood) => ({
        mood,
        groups: single
          ? [{ title: null, items: rows.flatMap((r) => sameMatch(r, mood) ?? []) }]
          : [{ title: 'From one match', items: sameMatchPicks(rows, mood, 4) }, { title: 'Across matches', items: acrossMatches(rows, mood) }],
      })),
    [rows, single],
  )
  return (
    <>
      <div className={cx('grid items-start gap-5', single ? 'md:grid-cols-2' : 'lg:grid-cols-2')}>
        {sections.map((s) => <Section key={s.mood} {...s} onLog={setLogging} />)}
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
