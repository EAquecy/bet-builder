'use client'

import type { ReactNode } from 'react'

export const SERIES = { quarter: '#2a78d6', half: '#199e70', full: '#b86e00', twice: '#d5427f' } as const
export const COLORS = { grid: '#d6e6d0', axis: '#5d7065', ref: '#46594d', ink: '#10271a', hover: '#e6f3df', surface: '#ffffff', pos: '#0a7a39', neg: '#c42525' } as const
export const axis = { stroke: COLORS.axis, tick: { fill: COLORS.axis, fontSize: 11 }, tickLine: false, axisLine: { stroke: COLORS.grid } } as const

export function TooltipBox({ title, rows }: { title: ReactNode; rows: { label: string; value: string; color?: string }[] }) {
  return (
    <div className="rounded-md border border-edge bg-raised px-3 py-2 text-xs shadow-xl">
      <p className="mb-1 text-mute">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2">
          {r.color && <span className="h-0.5 w-3 rounded" style={{ background: r.color }} />}
          <span className="text-mute">{r.label}</span>
          <span className="num ml-auto pl-3 text-ink">{r.value}</span>
        </p>
      ))}
    </div>
  )
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mute">
      {items.map((i) => <li key={i.label} className="flex items-center gap-1.5"><span className="h-0.5 w-4 rounded" style={{ background: i.color }} />{i.label}</li>)}
    </ul>
  )
}
