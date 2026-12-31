import { Check, Clock, Minus, X } from 'lucide-react'
import type { Mark } from '@/lib/history/types'
import { cx } from './ui'

const MARKS = {
  right: { icon: Check, text: 'Right', className: 'bg-pos text-surface' },
  wrong: { icon: X, text: 'Wrong', className: 'bg-neg text-surface' },
  void: { icon: Minus, text: 'Did not count', className: 'bg-raised text-mute' },
  open: { icon: Clock, text: 'No answer yet', className: 'bg-raised text-mute' },
} as const

export function MarkIcon({ mark }: { mark: Mark }) {
  const { icon: Icon, text, className } = MARKS[mark ?? 'open']
  return (
    <span className={cx('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full', className)} title={text}>
      <Icon size={13} strokeWidth={3} aria-hidden /><span className="sr-only">{text}:</span>
    </span>
  )
}
