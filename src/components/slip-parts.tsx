'use client'

import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { SlipKind } from '@/lib/bands'
import { pct } from '@/lib/format'
import { repositories } from '@/lib/storage'
import { Segmented, bandFill, cx } from './ui'

/** The slips a day offers. */
export const COLORS: readonly { value: SlipKind; name: string; note: string }[] = [
  { value: 'green', name: 'Deep green', note: 'Picks with a chance of 86% and up.' },
  { value: 'light', name: 'Light green', note: 'Picks with a chance of 76 to 85%.' },
  { value: 'amber', name: 'Amber', note: 'Picks with a chance of 66 to 75%.' },
  { value: 'mix', name: 'Mix', note: 'Every deep green pick of each game. A game without one adds up to three light green picks of 80% and up.' },
]
export type Choice = (typeof COLORS)[number]

/** The choice of slip. The mix shows both its greens. */
export function ColorChoice({ value, onChange }: { value: SlipKind; onChange: (value: SlipKind) => void }) {
  const swatch = 'size-3 shrink-0 overflow-hidden rounded-[3px] ring-1 ring-white/60'
  return <Segmented label="Color" value={value} onChange={onChange} options={COLORS.map((c) => ({ value: c.value, label: <>{c.value === 'mix' ? <span className={cx(swatch, 'flex')} aria-hidden><span className={cx('flex-1', bandFill.green)} /><span className={cx('flex-1', bandFill.light)} /></span> : <span className={cx(swatch, bandFill[c.value])} aria-hidden />}{c.name}</> }))} />
}

/** Names the games that add nothing to a slip. */
export function Without({ choice, games, some, word }: { choice: Choice; games: string[]; some: boolean; word: string }) {
  const kind = choice.value === 'mix' ? 'deep green or 80% light green' : choice.name.toLowerCase()
  return games.length > 0 && <p className={cx('max-w-2xl text-sm text-mute', some && 'mt-3')}>{some ? `No ${kind} pick in: ${games.join(', ')}.` : `No ${word} here has ${choice.value === 'amber' ? 'an' : 'a'} ${kind} pick.`}</p>
}

/** Shown while a slip with several picks from one game is being added. */
export const SEVERAL = ' If SportyBet won’t take several picks from one game, put that game’s picks together in its Bet Builder.'

/** SportyBet Ghana's front page. No address opens a slip with picks in it, short of a booking code. */
export const SPORTYBET = 'https://www.sportybet.com/gh/'

export const toggled = (off: string[], id: string) => (off.includes(id) ? off.filter((x) => x !== id) : [...off, id])

/** Long slips go below 1%, where rounding would say 0%. */
export const chance = (p: number) => (p < 0.01 ? 'under 1%' : pct(p, 0))

export function CopyButton({ label, text, disabled }: { label: string; text: string; disabled?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }
  return <button type="button" onClick={copy} disabled={disabled} className="flex shrink-0 items-center gap-1.5 py-1 font-semibold text-accent hover:underline disabled:opacity-50">{copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}<span aria-live="polite">{copied ? 'Copied' : label}</span></button>
}

/** Keeps the booking code the user got from SportyBet for a slip. The app never makes one up. */
export function Code({ id }: { id: string }) {
  const [code, setCode] = useState('')
  useEffect(() => {
    repositories.codes.list().then((all) => setCode(all[id] ?? '')).catch(console.error)
  }, [id])
  const change = (text: string) => {
    const next = text.toUpperCase().replace(/[^A-Z0-9]/g, '')
    setCode(next)
    repositories.codes.save(id, next).catch(console.error)
  }
  return (
    <div className="flex min-h-11 items-center gap-3 border-t border-line px-4 py-1.5 text-sm">
      <label className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 text-mute">SportyBet code</span>
        <input value={code} onChange={(e) => change(e.target.value)} placeholder="Paste yours" autoComplete="off" spellCheck={false} className="num w-full min-w-0 rounded-md border border-line bg-canvas px-2 py-1 font-semibold placeholder:font-normal placeholder:text-mute" />
      </label>
      {code && <CopyButton label="Copy code" text={code} />}
    </div>
  )
}
