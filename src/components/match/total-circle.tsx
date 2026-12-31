'use client'

import { X } from 'lucide-react'
import { useRef, useState, type PointerEvent } from 'react'
import { pct } from '@/lib/format'
import type { Analysis } from '@/lib/model/analyse'
import type { Match } from '@/lib/data/types'
import type { Total } from '@/lib/model/price-card'
import { slipTotal } from '@/lib/model/ready'
import type { CirclePlace } from '@/lib/storage'
import { useApp } from '../app-state'
import { Button, Chance, Modal, cx } from '../ui'
import { Odds } from '../odds'
import { pricesOf } from './match-card'

interface Props {
  rows: readonly { match: Match; analysis: Analysis }[]
  ticked: Record<string, string[]>
  onTick: (match: string, ids: string[]) => void
  onClear: () => void
}

/** The ticked picks of one game. */
export interface TickedGroup {
  key: string
  title: string
  picks: readonly { id: string; label: string; p: number }[]
  total: Total | null
}

/** Short enough for the circle at any size: 4.96, 87.3, 412, 12.3K. */
const short = ({ odds, estimated }: Total) =>
  (estimated ? '~' : '') + (odds < 10 ? odds.toFixed(2) : odds < 100 ? odds.toFixed(1) : odds < 1000 ? odds.toFixed(0) : new Intl.NumberFormat('en', { notation: 'compact', maximumSignificantDigits: 3 }).format(odds))

/** Space kept around the circle, in pixels. */
const GAP = 8
/** A finger that moves less than this is tapping, not dragging. */
const SLACK = 6
const share = (n: number) => Math.min(1, Math.max(0, n))

/** The place for a circle whose corner is at these pixels, kept clear of the header and the bottom menu. */
function placeAt(left: number, top: number, size: number): CirclePlace {
  const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
  const menu = [...document.querySelectorAll('nav')].map((n) => n.getBoundingClientRect()).find((r) => r.height > 0 && r.width >= innerWidth - 1)
  const [above, below] = [header + GAP, (menu ? innerHeight - menu.top : 0) + GAP]
  return { x: share((left - GAP) / (document.documentElement.clientWidth - size - 2 * GAP)), y: share((top - above) / (innerHeight - above - below - size)), top: above, bottom: below }
}

/** Lets the circle be dragged, and remembers where it was left. */
function useDrag() {
  const { settings, updateSettings } = useApp()
  const [moving, setMoving] = useState<CirclePlace | null>(null)
  const grip = useRef<{ x: number; y: number; dx: number; dy: number; place: CirclePlace | null } | null>(null)
  const dragged = useRef(false)
  const place = moving ?? settings.circle
  const end = (keep: boolean) => {
    const last = grip.current?.place
    grip.current = null
    setMoving(null)
    if (keep && last) updateSettings({ circle: last })
  }
  return {
    /** True once after a drag, whose release can also count as a click. */
    wasDragged: () => { const was = dragged.current; dragged.current = false; return was },
    moving: moving !== null,
    // Shares of the screen, so the circle stays on it when the phone is turned.
    style: place && { right: 'auto', bottom: 'auto', left: `calc(${GAP}px + ${place.x} * (100% - var(--size) - ${2 * GAP}px))`, top: `calc(${place.top}px + ${place.y} * (100% - ${place.top + place.bottom}px - var(--size)))` },
    on: {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        dragged.current = false
        if (e.button) return
        const box = e.currentTarget.getBoundingClientRect()
        grip.current = { x: e.clientX, y: e.clientY, dx: e.clientX - box.left, dy: e.clientY - box.top, place: null }
        e.currentTarget.setPointerCapture(e.pointerId)
      },
      onPointerMove: (e: PointerEvent<HTMLButtonElement>) => {
        const g = grip.current
        if (!g || (!g.place && Math.hypot(e.clientX - g.x, e.clientY - g.y) < SLACK)) return
        dragged.current = true
        g.place = placeAt(e.clientX - g.dx, e.clientY - g.dy, e.currentTarget.offsetWidth)
        setMoving(g.place)
      },
      onPointerUp: () => end(true),
      onPointerCancel: () => end(false),
    },
  }
}

/** Total odds of every ticked football pick. */
export function TotalCircle({ rows, ticked, onTick, onClear }: Props) {
  const groups = rows.flatMap(({ match, analysis }): TickedGroup[] => {
    const picks = analysis.card.filter((c) => ticked[match.id]?.includes(c.id))
    return picks.length ? [{ key: match.id, title: `${match.home.short} vs ${match.away.short}`, picks, total: pricesOf(analysis).total(picks.map((c) => c.id)) }] : []
  })
  return <FloatingTotal groups={groups} onTick={onTick} onClear={onClear} />
}

/** Total odds of every ticked pick across all games. It stays on screen while scrolling, can be dragged out of the way, and lists the picks on a tap. */
export function FloatingTotal({ groups, onTick, onClear }: { groups: readonly TickedGroup[]; onTick: (key: string, ids: string[]) => void; onClear: () => void }) {
  const [open, setOpen] = useState(false)
  const drag = useDrag()
  const n = groups.reduce((a, g) => a + g.picks.length, 0)
  if (!n) return null
  const totals = groups.flatMap((g) => g.total ?? [])
  // Picks that rule each other out leave nothing to win, so there is no total to show.
  const all = totals.length === groups.length ? slipTotal(totals) : null
  const tap = () => { if (!drag.wasDragged()) setOpen(true) }
  const count = `${n} ${n === 1 ? 'pick' : 'picks'}`
  return (
    <>
      <button type="button" {...drag.on} style={drag.style} onClick={tap}
        // Browsers can skip the click of the first tap after a drag, so a finger is handled here, and its click is cancelled.
        onTouchEnd={(e) => { if (e.cancelable) e.preventDefault(); tap() }} aria-label={`${count} ticked, ${all ? `total odds ${short(all)}` : 'which cannot all land'}. Show them`}
        className={cx('fixed right-3 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-10 flex size-(--size) touch-none flex-col items-center justify-center rounded-full border-2 border-night bg-sun leading-none text-night select-none [--size:4.25rem] [-webkit-touch-callout:none] md:right-6 md:bottom-6 md:[--size:5rem]', drag.moving ? 'cursor-grabbing shadow-[0_8px_22px_rgb(0_0_0/0.55)]' : 'cursor-grab shadow-[0_4px_14px_rgb(0_0_0/0.45)]')}>
        <span className={cx('num font-bold', all ? (short(all).length > 5 ? 'text-sm md:text-base' : 'text-base md:text-lg') : 'text-xs')}>{all ? short(all) : 'Can’t win'}</span>
        <span className="mt-1 text-[0.6875rem] font-medium">{count}</span>
      </button>
      {open && (
        <Modal title="Your ticked picks" onClose={() => setOpen(false)}>
          <div className="grid gap-4">
            {groups.map(({ key, title, picks, total }) => (
              <section key={key}>
                <h3 className="flex items-baseline justify-between gap-3 text-sm font-semibold">
                  <span>{title}</span>
                  {total ? <Odds price={total} /> : <span className="text-neg">cannot all land</span>}
                </h3>
                <ul className="mt-1 divide-y divide-line border-y border-line text-sm">
                  {picks.map((c) => (
                    <li key={c.id} className="flex min-h-10 items-center justify-between gap-3">
                      <span className="flex-1">{c.label}</span>
                      <Chance p={c.p} />
                      <button type="button" aria-label={`Remove ${c.label}`} onClick={() => onTick(key, picks.flatMap((x) => (x === c ? [] : x.id)))} className="grid size-10 shrink-0 place-items-center rounded text-mute hover:text-neg"><X size={16} aria-hidden /></button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-sm">
              {all ? <><span className="font-semibold">Total</span> <Odds price={all} className="text-lg font-bold" /> <span className="ml-1 text-mute"><span className="num">{all.p < 0.001 ? 'under 0.1%' : pct(all.p, all.p < 0.1 ? 1 : 0)}</span> chance that all land</span></> : 'Some of these picks rule each other out, so they cannot all land.'}
            </p>
            <Button onClick={() => { onClear(); setOpen(false) }}>Clear all</Button>
          </div>
        </Modal>
      )}
    </>
  )
}
