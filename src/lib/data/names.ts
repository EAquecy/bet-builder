const LETTERS: Record<string, string> = { ø: 'o', đ: 'd', ł: 'l', æ: 'ae', œ: 'oe', ß: 'ss', ı: 'i', ð: 'd', þ: 'th' }
const words = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().replace(/[øđłæœßıðþ]/g, (c) => LETTERS[c]!).split(/[\s.-]+/).filter(Boolean)

/** The same player spelled two ways, such as "J. Pedro" and "João Pedro". */
export function sameName(x: string, y: string): boolean {
  const [a, b] = [words(x), words(y)]
  return a.at(-1) === b.at(-1) && (a.length === 1 || b.length === 1 || a[0]![0] === b[0]![0])
}

/** The one entry that is this player, or null when none or several could be. A match on every word beats a match on the last. */
export function findPlayer<T>(name: string, list: readonly T[], namesOf: (x: T) => readonly string[]): T | null {
  const own = words(name).join(' ')
  const exact = list.filter((x) => namesOf(x).some((n) => words(n).join(' ') === own))
  const found = exact.length ? exact : list.filter((x) => namesOf(x).some((n) => sameName(name, n)))
  return found.length === 1 ? found[0]! : null
}

/** Whether a player is in the announced eleven. Null when a similar name is there, because sources can shorten a name differently. */
export function starts(name: string, eleven: readonly string[]): boolean | null {
  if (eleven.some((n) => sameName(n, name))) return true
  const own = words(name)
  return eleven.some((n) => words(n).some((w) => own.includes(w))) ? null : false
}
