'use client'

import { useState } from 'react'
import type { BetResult } from '@/lib/quant/clv'
import { parseOdds } from '@/lib/quant/odds'
import type { JournalEntry } from '@/lib/storage'
import type { Sport } from '@/lib/sports/config'
import { useApp } from './app-state'
import { Button, Field, Modal, Term } from './ui'

type Initial = Partial<JournalEntry>
const text = (n: number | null | undefined) => (n ? String(n) : '')

const EXAMPLE: Record<Sport, [match: string, market: string]> = { football: ['Chelsea vs Arsenal', 'Arsenal win + over 2.5'], nba: ['Lakers vs Celtics', 'Celtics win + over 220.5 points'], tennis: ['C. Alcaraz vs J. Sinner', 'J. Sinner wins + over 22.5 games'] }

export function PositionDialog({ initial, onClose }: { initial: Initial; onClose: () => void }) {
  const { saveEntry, settings } = useApp()
  const [form, setForm] = useState({
    date: initial.date ?? '', match: initial.match ?? '', market: initial.market ?? '',
    stake: text(initial.stake), entry: text(initial.entryOdds), close: text(initial.closeOdds), result: initial.result ?? ('open' as BetResult),
  })
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const stake = Number(form.stake)
    const entryOdds = parseOdds(form.entry, 'decimal')
    const closeOdds = form.close.trim() ? parseOdds(form.close, 'decimal') : null
    if (!form.date || !form.match.trim() || !form.market.trim()) return setError('Fill in the date, match and market.')
    if (!(stake > 0)) return setError('Enter a stake above zero.')
    if (!entryOdds) return setError('Entry odds must be a decimal price above 1.')
    if (form.close.trim() && !closeOdds) return setError('Closing odds must be a decimal price above 1, or left empty.')
    try {
      await saveEntry({
        id: initial.id ?? crypto.randomUUID(), date: form.date, match: form.match.trim(), market: form.market.trim(),
        stake, entryOdds, closeOdds, result: form.result, ...(initial.sport && { sport: initial.sport }),
      })
      onClose()
    } catch {
      setError('This position could not be saved. Your browser may be blocking storage.')
    }
  }

  return (
    <Modal title={initial.id ? 'Edit position' : 'Log position'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date">{(id) => <input id={id} type="date" className="field" value={form.date} onChange={(e) => set({ date: e.target.value })} />}</Field>
          <Field label="Match">{(id) => <input id={id} className="field" value={form.match} placeholder={EXAMPLE[initial.sport ?? 'football'][0]} onChange={(e) => set({ match: e.target.value })} />}</Field>
          <div className="sm:col-span-2">
            <Field label="Market or bet builder legs">{(id) => <input id={id} className="field" value={form.market} placeholder={EXAMPLE[initial.sport ?? 'football'][1]} onChange={(e) => set({ market: e.target.value })} />}</Field>
          </div>
          <Field label={`Stake (${settings.currency.trim()})`}>{(id) => <input id={id} inputMode="decimal" className="field num" value={form.stake} onChange={(e) => set({ stake: e.target.value })} />}</Field>
          <Field label="Entry odds (decimal)">{(id) => <input id={id} inputMode="decimal" className="field num" value={form.entry} onChange={(e) => set({ entry: e.target.value })} />}</Field>
          <Field label={<Term k="sharp">Closing sharp odds, margin removed</Term>} hint="Add this after kickoff.">
            {(id) => <input id={id} aria-label="Closing sharp odds, margin removed" inputMode="decimal" className="field num" value={form.close} onChange={(e) => set({ close: e.target.value })} />}
          </Field>
          <Field label="Result">
            {(id) => (
              <select id={id} className="field" value={form.result} onChange={(e) => set({ result: e.target.value as BetResult })}>
                <option value="open">Open</option><option value="win">Win</option><option value="loss">Loss</option><option value="push">Push</option>
              </select>
            )}
          </Field>
        </div>
        {error && <p role="alert" className="text-sm text-neg">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">Save position</Button>
        </div>
      </form>
    </Modal>
  )
}
