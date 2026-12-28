const MINUS = '\u2212'
const sign = (x: number, text: string, plus: boolean) => (x < 0 ? MINUS + text : plus && x > 0 ? `+${text}` : text)

export const pct = (x: number, dp = 1, plus = false) => {
  const text = (Math.abs(x) * 100).toFixed(dp)
  return sign(Number(text) === 0 ? 0 : x, `${text}%`, plus)
}
export const points = (x: number, dp = 1) => {
  const text = (Math.abs(x) * 100).toFixed(dp)
  return sign(Number(text) === 0 ? 0 : x, `${text}pp`, true)
}
export const money = (x: number, currency: string, plus = false) => {
  const text = Math.abs(x).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return sign(text === '0.00' ? 0 : x, currency + text, plus)
}
export const multiple = (x: number) => `${x >= 100 ? x.toLocaleString('en-GB', { maximumFractionDigits: 0 }) : x < 0.01 ? x.toPrecision(1) : x.toFixed(2)}×`
export const shortDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
