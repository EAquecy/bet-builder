/** Adds up a team's league and European matches this season. */
import type { RecentMatch } from '@/lib/data/types'

const record = (ms: readonly RecentMatch[]) => ({
  played: ms.length, won: ms.filter((m) => m.ft[0] > m.ft[1]).length, drawn: ms.filter((m) => m.ft[0] === m.ft[1]).length, lost: ms.filter((m) => m.ft[0] < m.ft[1]).length,
})

export function seasonOf(matches: readonly RecentMatch[]) {
  const own = matches.filter((m) => m.thisSeason)
  return {
    matches: own,
    ...record(own),
    venue: (home: boolean) => record(own.filter((m) => m.home === home)),
    /** Part of the matches where something happened, or null without matches. */
    share: (happened: (m: RecentMatch) => boolean) => (own.length ? own.filter(happened).length / own.length : null),
    /** Average for the team and against it, from the matches that have the figure. */
    mean: (get: (m: RecentMatch) => readonly [number, number] | null | undefined): [number, number] | null => {
      const ns = own.flatMap((m) => { const n = get(m); return n ? [n] : [] })
      return ns.length ? [0, 1].map((i) => ns.reduce((a, n) => a + n[i]!, 0) / ns.length) as [number, number] : null
    },
  }
}
export type Season = ReturnType<typeof seasonOf>
