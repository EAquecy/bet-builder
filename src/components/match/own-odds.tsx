'use client'

import { useState } from 'react'
import type { Match, QuoteSet } from '@/lib/data/types'
import { parseOdds } from '@/lib/quant/odds'
import { Button, Field, Panel } from '../ui'

/** Home, draw, away in decimal odds. */
export type OwnOdds = [number, number, number]

/** The user's prices become the offer. The feed's reference market stays, or is taken from the same prices. */
export function withOwnOdds(match: Match, h2h: OwnOdds): Match {
  const own: QuoteSet = { source: 'Your bookmaker', h2h, totals: [], homeTotals: [], awayTotals: [], corners: [], homeCorners: [], awayCorners: [] }
  return { ...match, odds: { sharp: match.odds?.sharp ?? own, best: { ...(match.odds?.best ?? own), source: own.source, h2h } } }
}

export function OwnOddsPanel({ match, value, onChange }: { match: Match; value: OwnOdds | null; onChange: (v: OwnOdds | null) => void }) {
  const [text, setText] = useState<[string, string, string]>(value ? (value.map(String) as [string, string, string]) : ['', '', ''])
  const [error, setError] = useState<string | null>(null)
  const names = [match.home.short, 'Draw', match.away.short]

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = text.map((t) => parseOdds(t, 'decimal'))
    if (parsed.some((p) => !p)) return setError('Enter all three prices as decimal odds above 1, such as 2.45.')
    setError(null)
    onChange(parsed as OwnOdds)
  }

  return (
    <Panel title="Your bookmaker’s odds" note="Enter the current prices to check this match for an edge. They are not saved.">
      <form onSubmit={submit}>
        <div className="grid grid-cols-3 gap-3">
          {names.map((name, i) => (
            <Field key={name} label={name}>
              {(id) => (
                <input id={id} inputMode="decimal" className="field num" value={text[i]} onChange={(e) => setText(text.map((t, j) => (j === i ? e.target.value : t)) as [string, string, string])} />
              )}
            </Field>
          ))}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-neg">{error}</p>}
        <div className="mt-4 flex gap-3">
          <Button type="submit" variant="primary">Check these odds</Button>
          {value && <Button type="button" onClick={() => { setText(['', '', '']); onChange(null) }}>Clear</Button>}
        </div>
      </form>
    </Panel>
  )
}
