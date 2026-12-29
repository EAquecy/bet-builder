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
