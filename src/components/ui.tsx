'use client'

import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { bandOf, type Band } from '@/lib/bands'
import { pct } from '@/lib/format'
import { GLOSSARY, type TermKey } from '@/lib/glossary'

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

/** A term with its plain-language definition on hover, focus or tap. */
export function Term({ k, children }: { k: TermKey; children?: ReactNode }) {
  const [title, text] = GLOSSARY[k]
  return <Tip title={title} text={text} className="cursor-help text-left underline decoration-edge decoration-dotted underline-offset-4 hover:decoration-mute">{children ?? title}</Tip>
}

/** A button that explains itself on hover, focus or tap. */
export function Tip({ title, text, label, className, children }: { title: string; text: ReactNode; label?: string; className?: string; children: ReactNode }) {
  const tip = useRef<HTMLSpanElement>(null)
  const id = useId()
  const show = (target: HTMLElement) => {
    const el = tip.current
    if (!el || el.matches(':popover-open')) return
    el.showPopover()
    const at = target.getBoundingClientRect()
    const box = el.getBoundingClientRect()
    const above = at.top > box.height + 16
    el.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - box.width - 8))}px`
    el.style.top = `${above ? at.top - box.height - 6 : at.bottom + 6}px`
    // It stays put while the page moves, so scrolling closes it, as does a tap elsewhere.
    for (const type of ['scroll', 'pointerdown']) window.addEventListener(type, hide, { capture: true, once: true, passive: true })
  }
  function hide() {
    if (tip.current?.matches(':popover-open')) tip.current.hidePopover()
  }
  return (
    <>
      <button
        type="button"
        aria-describedby={id}
        aria-label={label}
        className={className}
        // A tap also sends stray mouse events, which would close it again.
        onPointerEnter={(e) => { if (e.pointerType === 'mouse') show(e.currentTarget) }}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') hide() }}
        onFocus={(e) => show(e.currentTarget)}
        onBlur={hide}
        onClick={(e) => show(e.currentTarget)}
      >
        {children}
      </button>
      <span
        ref={tip}
        id={id}
        role="tooltip"
        popover="manual"
        className="fixed inset-auto m-0 w-64 rounded-md border border-edge bg-raised p-3 text-left font-sans text-xs leading-relaxed font-normal tracking-normal text-mute normal-case shadow-xl"
      >
        <span className="mb-0.5 block font-semibold text-ink">{title}</span>
        {text}
      </span>
    </>
  )
}

export function Panel({ title, note, action, children, className }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-[0_3px_0_rgb(5_34_18/0.35)] sm:p-5', className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl text-balance">{title}</h2>
            {note && <p className="mt-1 max-w-prose text-sm text-mute">{note}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export type Tone = 'pos' | 'neg' | 'warn' | 'plain'
export const toneText: Record<Tone, string> = { pos: 'text-pos', neg: 'text-neg', warn: 'text-warn', plain: 'text-ink' }
export const toneOf = (x: number): Tone => (x > 0 ? 'pos' : x < 0 ? 'neg' : 'plain')

export function Stat({ label, value, note, tone = 'plain' }: { label: ReactNode; value: ReactNode; note?: ReactNode; tone?: Tone }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-mute">{label}</div>
      <div className={cx('num mt-1 text-xl font-semibold', toneText[tone])}>{value}</div>
      {note && <div className="mt-0.5 text-xs text-faint">{note}</div>}
    </div>
  )
}

const badgeTone: Record<Tone, string> = {
  pos: 'border-pos/40 from-pos/12 to-pos/12 text-pos',
  neg: 'border-neg/40 from-neg/10 to-neg/10 text-neg',
  warn: 'border-warn/40 from-sun/30 to-sun/30 text-warn',
  plain: 'border-edge from-raised to-raised text-mute',
}

export function Badge({ tone = 'plain', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cx('inline-flex items-center gap-1 rounded border bg-surface bg-linear-to-r px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', badgeTone[tone])}>{children}</span>
}

export const bandFill: Record<Band, string> = { green: 'bg-band-green', light: 'bg-band-light', amber: 'bg-band-amber', orange: 'bg-band-orange', red: 'bg-band-red' }
export const bandChip: Record<Band, string> = { green: 'bg-band-green text-white', light: 'bg-band-light text-[#10271a]', amber: 'bg-band-amber text-[#10271a]', orange: 'bg-band-orange text-[#10271a]', red: 'bg-band-red text-white' }

/** A percentage in the color of its band. `quiet` shows the color as a small square, for places where a filled red chip could pass for a wrong pick. */
export function Chance({ p, says = 'Chance', quiet }: { p: number; says?: string; quiet?: boolean }) {
  const band = bandOf(p)
  return (
    <span className={cx('num inline-flex shrink-0 items-center', quiet ? 'gap-1.5 text-sm text-mute' : cx('min-w-9 justify-center rounded px-1.5 py-0.5 text-xs leading-4 font-semibold', bandChip[band]))}>
      {quiet && <span className={cx('size-2.5 rounded-[3px]', bandFill[band])} aria-hidden />}
      <span className="sr-only">{says} </span>{pct(p, 0)}
    </span>
  )
}

export function Notice({ tone, title, children }: { tone: Tone; title: ReactNode; children?: ReactNode }) {
  return (
    <div className={cx('rounded-xl border bg-surface bg-linear-to-r px-3.5 py-3 text-sm', badgeTone[tone])}>
      <p className="font-semibold">{title}</p>
      {children && <div className="mt-1 text-ink">{children}</div>}
    </div>
  )
}

export function Button({ variant = 'plain', className, ...props }: React.ComponentProps<'button'> & { variant?: 'plain' | 'primary' }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors disabled:opacity-45',
        variant === 'primary' ? 'bg-sun font-semibold text-night hover:brightness-110' : 'border border-edge bg-raised text-ink hover:border-faint',
        className,
      )}
    />
  )
}

export function Field({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="min-w-0">
      {/* A glossary term is itself a button, so the text label is tied to the input by id only. */}
      {typeof label === 'string' ? (
        <label htmlFor={id} className="mb-1.5 block text-xs text-mute">{label}</label>
      ) : (
        <div className="mb-1.5 text-xs text-mute">{label}</div>
      )}
      {children(id)}
      {hint && <p className="mt-1 text-xs text-faint">{hint}</p>}
    </div>
  )
}

interface NumberProps {
  label: ReactNode
  /** Accessible name, needed when the label is not plain text. */
  name?: string
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  slider?: boolean
  hint?: ReactNode
}

/** Accepts free typing, and only reports values inside the allowed range. */
export function NumberField({ label, name, value, onChange, min = -Infinity, max = Infinity, step = 1, slider, hint }: NumberProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const parsed = draft === null ? value : Number(draft)
  const invalid = draft !== null && (draft.trim() === '' || !Number.isFinite(parsed) || parsed < min || parsed > max)
  const accessible = name ?? (typeof label === 'string' ? label : undefined)
  const limits = Number.isFinite(max) ? `between ${min} and ${max}` : `of at least ${min}`
  return (
    <Field label={label} hint={invalid ? <span className="text-neg">Enter a number {limits}.</span> : hint}>
      {(id) => (
        <>
          <input
            id={id}
            aria-label={accessible}
            aria-invalid={invalid}
            className="field num"
            inputMode="decimal"
            value={draft ?? String(Number(value.toFixed(4)))}
            onChange={(e) => {
              const text = e.target.value.replace(',', '.')
              setDraft(text)
              const n = Number(text)
              if (text.trim() !== '' && Number.isFinite(n) && n >= min && n <= max) onChange(n)
            }}
            onBlur={() => setDraft(null)}
          />
          {slider && (
            <input
              type="range"
              aria-label={`${accessible} slider`}
              className="mt-2 block w-full"
              min={min}
              max={max}
              step={step}
              value={value}
              onChange={(e) => {
                setDraft(null)
                onChange(Number(e.target.value))
              }}
            />
          )}
        </>
      )}
    </Field>
  )
}

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-md border border-edge bg-canvas p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx('inline-flex h-8 items-center gap-1.5 rounded px-2 text-sm whitespace-nowrap sm:px-3', o.value === value ? 'bg-sun font-semibold text-night' : 'text-mute hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Tabs<T extends string>({ label, tabs, value, onChange, children }: { label: string; tabs: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void; children: ReactNode }) {
  const base = useId()
  const move = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = tabs[(i + step + tabs.length) % tabs.length]!
    onChange(next.value)
    document.getElementById(`${base}-${next.value}`)?.focus()
  }
  return (
    <>
      <div role="tablist" aria-label={label} className="mb-5 flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]">
        {tabs.map((t, i) => (
          <button
            key={t.value}
            id={`${base}-${t.value}`}
            type="button"
            role="tab"
            aria-selected={t.value === value}
            aria-controls={`${base}-panel`}
            tabIndex={t.value === value ? 0 : -1}
            onKeyDown={(e) => move(e, i)}
            onClick={() => onChange(t.value)}
            className={cx('-outline-offset-2 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap', t.value === value ? 'border-accent font-medium text-ink' : 'border-transparent text-mute hover:text-ink')}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${value}`}>
        {children}
      </div>
    </>
  )
}

/** Native modal dialog: traps focus, closes on Escape or a click on the backdrop. */
export function Modal({ title, onClose, children, side, action }: { title: ReactNode; onClose: () => void; children: ReactNode; side?: boolean; action?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current!
    if (!el.open) el.showModal()
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = before
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        // A nested dialog's cancel event must not close this one too.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className={cx(
        'overflow-hidden border-edge bg-canvas p-0',
        side ? 'drawer m-0 ml-auto h-dvh max-h-none w-full max-w-4xl border-l' : 'm-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl rounded-2xl border',
      )}
    >
      <div className={cx('flex flex-col', side ? 'h-dvh' : 'max-h-[90dvh]')}>
        <header className="flex shrink-0 items-center gap-3 on-grass border-b border-line bg-night px-4 py-3 sm:px-5">
          <h2 id={id} className="min-w-0 flex-1 text-2xl">{title}</h2>
          {action}
          <button type="button" aria-label="Close" onClick={onClose} className="rounded p-1.5 text-mute hover:bg-white/10 hover:text-ink">
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </dialog>
  )
}

export function PageTitle({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-4xl font-extrabold text-balance">{title}</h1>
        {children && <p className="mt-1.5 max-w-prose text-sm text-mute">{children}</p>}
      </div>
      {action}
    </div>
  )
}

export const th = 'px-2.5 py-2 text-left text-xs font-medium text-mute whitespace-nowrap'
export const td = 'px-2.5 py-2.5 align-top'
