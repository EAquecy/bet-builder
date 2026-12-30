'use client'

import { kickoffTime } from '@/lib/data/dates'
import { pct, points } from '@/lib/format'
import { Badge, cx, td, th, toneOf, toneText } from '../ui'
import { vs } from './parts'
import type { SportRow } from './use-sport'

/** The odds have to beat our chance by this much before we call it value. */
const HURDLE = 0.02

export interface Value { label: string; odds: number; needs: number; ours: number; gap: number; good: boolean }
/** The winner whose best price pays the most compared with our chance. Null without odds. */
export function valueOf({ game }: SportRow): Value | null {
  const win = [...game.card, ...game.more].find((c) => c.id === 'win:0' || c.id === 'win:1')
  if (!game.best || !win) return null
  const home = win.id === 'win:0' ? win.p : 1 - win.p
  return ([0, 1] as const).map((i): Value => {
    const [odds, ours] = [game.best![i], i ? 1 - home : home]
    return { label: (i ? game.away : game.home).short, odds, needs: 1 / odds, ours, gap: ours - 1 / odds, good: ours - 1 / odds >= HURDLE }
  }).reduce((a, b) => (b.gap > a.gap ? b : a))
}

export function SportScanner({ rows, tz, onOpen }: { rows: SportRow[]; tz: string; onOpen: (id: number) => void }) {
  const list = rows.map((row) => ({ row, value: valueOf(row) })).toSorted((a, b) => (b.value?.gap ?? -1) - (a.value?.gap ?? -1))
  return (
    <div className="space-y-4">
      <div className="max-w-3xl space-y-1.5 text-[0.9375rem]">
        <p>The scanner checks whether the odds on the winner pay enough. It takes the side with the best price and compares two numbers: how often it must win to make money, and how often we think it will.</p>
        <p className="text-mute">BET means the odds pay clearly more than they should. PASS means they don’t. That is most of the time, because bookmakers are good at this.</p>
      </div>
      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="border-b border-line"><tr><th className={th}>Game</th><th className={cx(th, 'max-sm:hidden')}>Best-priced winner</th><th className={cx(th, 'text-right')}>Must win</th><th className={cx(th, 'text-right')}>We say</th><th className={cx(th, 'text-right max-sm:hidden')}>Difference</th><th className={cx(th, 'max-sm:hidden')}>Verdict</th></tr></thead>
          <tbody className="divide-y divide-line">
            {list.map(({ row: { game }, value }) => {
              const verdict = !value ? <Badge>No odds yet</Badge> : <Badge tone={value.good ? 'pos' : 'plain'}>{value.good ? 'BET' : 'PASS'}</Badge>
              const pick = value && <>{value.label} at <span className="num">{value.odds.toFixed(2)}</span></>
              return (
                <tr key={game.id} onClick={() => onOpen(game.id)} className="cursor-pointer hover:bg-raised/60">
                  <td className={td}>
                    <button type="button" className="text-left font-medium hover:underline" onClick={(e) => { e.stopPropagation(); onOpen(game.id) }}>{vs(game)}</button>
                    {pick && <div className="sm:hidden">{pick}</div>}
                    <div className="text-xs text-mute"><span className="num">{kickoffTime(game.start, tz)}</span> {game.group}</div><div className="mt-1.5 sm:hidden">{verdict}</div>
                  </td>
                  <td className={cx(td, 'font-medium max-sm:hidden')}>{pick ?? '–'}</td>
                  <td className={cx(td, 'num text-right')}>{value ? pct(value.needs, 0) : '–'}</td><td className={cx(td, 'num text-right')}>{value ? pct(value.ours, 0) : '–'}</td>
                  <td className={cx(td, 'num text-right max-sm:hidden', toneText[toneOf(value?.gap ?? 0)])}>{value ? points(value.gap) : '–'}</td><td className={cx(td, 'max-sm:hidden')}>{verdict}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
