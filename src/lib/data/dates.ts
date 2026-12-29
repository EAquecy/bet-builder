/** Calendar date (YYYY-MM-DD) of an instant in a timezone. */
export function dateIn(tz: string, at: Date | string = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(at))
  const get = (type: string) => parts.find((p) => p.type === type)!.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

export const shiftDate = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

/** A day that was put on the site before it began, at the owner's request. It stops counting by itself once that day has come. */
const EARLY = { day: '2026-12-30', from: '2026-12-29T22:50:00Z' }

/** The day the site shows as today. Only the screens use it. Saving and marking picks go by the calendar. */
export function siteDay(tz: string, at: Date = new Date()): string {
  const today = dateIn(tz, at)
  return at.getTime() >= Date.parse(EARLY.from) && today < EARLY.day ? EARLY.day : today
}

export function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export const kickoffTime = (iso: string, tz: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

export const slateTitle = (date: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00:00Z`))
