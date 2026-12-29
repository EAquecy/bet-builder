'use client'

import { useEffect, useMemo, useState } from 'react'
import type { LineupsById, Match } from '@/lib/data/types'

const HOUR = 3_600_000

/** Adds lineups announced after the matches were loaded. Asks every two minutes from two hours before kickoff until they are in, while the page is on screen. */
export function useLineups(matches: readonly Match[], now: number): Match[] {
  const [found, setFound] = useState<LineupsById>({})
  const waiting = matches.some((m) => {
    const left = Date.parse(m.kickoff) - now
    return m.source === 'public' && m.league !== 'cymru' && !m.lineups && !found[m.id] && left < 2 * HOUR && left > -HOUR
  })
  useEffect(() => {
    if (!waiting) return
    const controller = new AbortController()
    const ask = () => {
      if (document.hidden) return
      fetch('/api/lineups', { signal: controller.signal }).then(async (res) => {
        if (!res.ok) return
        const next = (await res.json()) as LineupsById
        // The picks are worked out again when this changes, so it only changes when there is a new lineup.
        setFound((old) => (Object.keys(next).every((id) => id in old) ? old : { ...old, ...next }))
      }).catch(() => {})
    }
    ask()
    const id = setInterval(ask, 120_000)
    document.addEventListener('visibilitychange', ask)
    return () => { controller.abort(); clearInterval(id); document.removeEventListener('visibilitychange', ask) }
  }, [waiting])
  return useMemo(() => matches.map((m) => (!m.lineups && found[m.id] ? { ...m, lineups: found[m.id], lineupsConfirmed: true } : m)), [matches, found])
}
