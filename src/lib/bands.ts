export type Band = 'green' | 'light' | 'amber' | 'orange' | 'red'

/** The user's five bands, highest first. `from` is the lowest whole percentage in the band. */
export const BANDS: readonly { band: Band; name: string; from: number; range: string }[] = [
  { band: 'green', name: 'green', from: 86, range: 'above 85%' },
  { band: 'light', name: 'light green', from: 76, range: '76 to 85%' },
  { band: 'amber', name: 'amber', from: 66, range: '66 to 75%' },
  { band: 'orange', name: 'orange', from: 51, range: '51 to 65%' },
  { band: 'red', name: 'red', from: 0, range: '50% or less' },
]

/** Judged on the percentage as it is shown, so the number and its color never disagree. */
export const bandOf = (p: number): Band => BANDS.find((b) => Number((p * 100).toFixed(0)) >= b.from)?.band ?? 'red'

export type SlipKind = Extract<Band, 'green' | 'light' | 'amber'> | 'mix'

/** What one game adds to a slip: its likeliest pick of the color, or for the mix every deep green one. Without any, the mix takes up to three light green ones of 80% and up. */
export function slipPicks<T extends { p: number }>(picks: readonly T[], kind: SlipKind): T[] {
  const ofBand = (band: Band) => picks.filter((x) => bandOf(x.p) === band).toSorted((a, b) => b.p - a.p)
  if (kind !== 'mix') return ofBand(kind).slice(0, 1)
  const green = ofBand('green')
  return green.length ? green : ofBand('light').filter((x) => Number((x.p * 100).toFixed(0)) >= 80).slice(0, 3)
}
