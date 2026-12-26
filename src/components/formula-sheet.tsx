'use client'

import { Modal } from './ui'

const FORMULAS: { name: string; lines: string[]; note: string }[] = [
  { name: 'Break-even probability', lines: ['q = 1 / d'], note: 'How often a bet at decimal odds d must win to return your stake.' },
  { name: 'Overround (margin)', lines: ['S = Σ qᵢ', 'margin = S − 1'], note: 'Summed over every outcome of one market.' },
  {
    name: 'Margin removal',
    lines: ['Proportional  pᵢ = qᵢ / S', 'Power  Σ qᵢᵏ = 1,  pᵢ = qᵢᵏ', 'Shin  pᵢ = [√(z² + 4(1−z)·qᵢ²/S) − z] / [2(1−z)],  Σ pᵢ = 1'],
    note: 'Power solves for k and Shin solves for z. Both take more margin from longshots than the proportional method.',
  },
  { name: 'Expected value and probability gap', lines: ['EV = p·d − 1', 'gap = p − 1/d'], note: 'Pass when the gap is no larger than the error band plus execution costs.' },
  { name: 'Arbitrage lock', lines: ['A = Σ (1/dᵢ)', 'locked return = 1/A − 1,  when A < 1'], note: 'Uses the best price for each outcome across venues.' },
  { name: 'Stake share', lines: ['shareᵢ = (1/dᵢ) / A'], note: 'Gives the same return whichever outcome wins. For a middle, the break-even frequency is A − 1.' },
  { name: 'Combo margin kept', lines: ['kept = 1 − Π (pₖ·dₖ)'], note: 'Holds for independent legs. Correlated legs need a joint probability.' },
  { name: 'Kelly staking', lines: ['f* = (p·d − 1) / (d − 1)', 'growth(f) = p·ln(1 + f(d−1)) + (1−p)·ln(1−f)'], note: 'Half Kelly is 0.5·f* and Quarter Kelly is 0.25·f*. Growth is close to zero at 2·f* and negative beyond it.' },
  { name: 'Closing line value', lines: ['price ratio = d_entry / d_close − 1', 'probability shift = p_close − p_entry'], note: 'Use closing odds with the margin already removed.' },
  { name: 'Sample size', lines: ['n = (t·σ / edge)²'], note: 't = 2.33 is the one-sided 1% level. The one-sided 5% level is 1.645.' },
]

export function FormulaSheet({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Formula sheet" onClose={onClose}>
      <ol className="divide-y divide-line">
        {FORMULAS.map((f, i) => (
          <li key={f.name} className="grid gap-2 py-4 first:pt-0 last:pb-0 sm:grid-cols-[11rem_1fr]">
            <h3 className="text-sm font-medium"><span className="num mr-2 text-faint">{i + 1}</span>{f.name}</h3>
            <div className="min-w-0">
              {f.lines.map((l) => <p key={l} className="num text-sm break-words text-pos">{l}</p>)}
              <p className="mt-1.5 text-sm text-mute">{f.note}</p>
            </div>
          </li>
        ))}
      </ol>
    </Modal>
  )
}
