'use client'

import { useState } from 'react'
import { dateIn } from '@/lib/data/dates'
import { pct } from '@/lib/format'
import { WORDS, type OtherSport } from '@/lib/sports/config'
import type { SavedGame, SportCombo } from '@/lib/sports/types'
import { useApp } from '../app-state'
import { MOODS } from '../match/suggestions'
import { PositionDialog } from '../position-dialog'
import { Button, Chance, cx } from '../ui'
import { vs } from './parts'

const FIRST = 3

function Slip({ combo, games, onLog }: { combo: SportCombo; games: Map<number, SavedGame>; onLog: () => void }) {
  return (
    <li className="rounded-xl border border-line bg-canvas p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h5 className="font-display text-xl leading-tight font-bold">{combo.title ?? vs(games.get(combo.picks[0]!.game)!)}</h5>
          <ul className="mt-2 space-y-1.5 text-[0.9375rem]">
            {combo.picks.map((x) => <li key={x.game + x.id}><span className="mr-1 font-semibold">{x.label}</span> <Chance p={x.p} />{combo.title && <span className="block text-xs text-mute">{vs(games.get(x.game)!)}</span>}</li>)}
          </ul>
        </div>
        <div className="shrink-0 rounded-lg border border-edge bg-surface px-3 py-2 text-center text-ink"><div className="num text-2xl leading-none font-bold">{pct(combo.p, 0)}</div><div className="mt-1 text-xs">all land</div></div>
      </div>
      <div className="mt-3 flex items-end justify-between gap-3 border-t border-line pt-3 text-sm">
        <p className="min-w-0 flex-1 text-mute">Only worth it above <span className="num font-semibold text-ink">{(1 / combo.p).toFixed(2)}</span>. A bookmaker would probably pay about <span className="num font-semibold text-ink">~{combo.odds.toFixed(2)}</span>.</p>
        <Button onClick={onLog}>Log it</Button>
      </div>
    </li>
  )
}

function Group({ title, items, render }: { title: string | null; items: SportCombo[]; render: (c: SportCombo) => React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const more = items.length - FIRST
  return (
    <div>
      {title && <h4 className="mb-3 text-xl">{title}</h4>}
      <ul className="space-y-3">{(open ? items : items.slice(0, FIRST)).map(render)}</ul>
      {more > 0 && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-3 text-sm font-semibold text-accent hover:underline">{open ? 'Show fewer' : `Show ${more} more`}</button>}
    </div>
  )
}

/** Safe and daring combinations, exactly as saved, for games that have not started. */
export function RiskSections({ sport, games, combos, single }: { sport: OtherSport; games: readonly SavedGame[]; combos: readonly SportCombo[]; single?: boolean }) {
  const { timezone } = useApp()
  const [logging, setLogging] = useState<SportCombo | null>(null)
  const open = new Map(games.map((g) => [g.id, g]))
  const usable = combos.filter((c) => c.picks.every((x) => open.has(x.game)))
  const words = WORDS[sport]
  if (!games.length) return <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">Every {words.game} has started, so there is nothing left to suggest.</div>
  return (
    <>
      <div className={cx('grid items-start gap-5', single ? 'md:grid-cols-2' : 'lg:grid-cols-2')}>
        {(['safe', 'daring'] as const).map((mood) => {
          const { title, note, icon: Icon, head } = MOODS[mood]
          const own = usable.filter((c) => c.mood === mood)
          const groups = [{ title: single ? null : `From one ${words.game}`, items: own.filter((c) => c.title === null).toSorted((a, b) => b.p - a.p) }, { title: `Across ${words.games}`, items: own.filter((c) => c.title !== null) }].filter((g) => g.items.length)
          return (
            <section key={mood} className="min-w-0 overflow-hidden rounded-2xl bg-surface shadow-[0_4px_0_rgb(0_0_0/0.35)]">
              <header className={cx('flex items-center gap-3 px-5 py-4 text-white', head)}><Icon size={30} className="shrink-0" aria-hidden /><div><h3 className="text-3xl leading-none font-extrabold">{title}</h3><p className="mt-1 text-sm">{note}</p></div></header>
              <div className="space-y-6 p-4 sm:p-5">
                {!groups.length && <p className="text-sm text-mute">Nothing fits right now.</p>}
                {groups.map((g) => <Group key={g.title} {...g} render={(c) => <Slip key={c.id} combo={c} games={open} onLog={() => setLogging(c)} />} />)}
              </div>
            </section>
          )
        })}
      </div>
      {logging && (
        <PositionDialog onClose={() => setLogging(null)} initial={{
          sport, date: dateIn(timezone, open.get(logging.picks[0]!.game)!.start),
          match: [...new Set(logging.picks.map((x) => vs(open.get(x.game)!)))].join(', '),
          market: logging.picks.map((x) => (logging.title ? `${vs(open.get(x.game)!)}: ${x.label}` : x.label)).join(' + '),
        }} />
      )}
    </>
  )
}
