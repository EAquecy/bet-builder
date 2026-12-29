export type Band = 'green' | 'amber' | 'orange' | 'red'

/** The user's four bands, highest first. `from` is the lowest whole percentage in the band. */
export const BANDS: readonly { band: Band; from: number; range: string }[] = [
  { band: 'green', from: 76, range: 'above 75%' },
  { band: 'amber', from: 66, range: '66 to 75%' },
  { band: 'orange', from: 51, range: '51 to 65%' },
  { band: 'red', from: 0, range: '50% or less' },
]

/** Judged on the percentage as it is shown, so the number and its color never disagree. */
export const bandOf = (p: number): Band => BANDS.find((b) => Number((p * 100).toFixed(0)) >= b.from)?.band ?? 'red'
