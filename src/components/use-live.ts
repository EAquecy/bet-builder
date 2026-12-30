'use client'

import { useEffect, useMemo, useState } from 'react'
import type { LiveScores } from '@/lib/data/types'

/** From kickoff until every match is surely done, even with a long delay. */
const WATCH = 4 * 3_600_000

/** One failed request for a match's figures should not make them blink, so the last ones stay for up to ten minutes. */
const keepDetail = (last: LiveScores, next: LiveScores): LiveScores => Object.fromEntries(Object.entries(next).map(([id, live]) => {
  const old = last[id]?.detail
  return [id, !live.detail && old && Date.now() - Date.parse(old.at) < 600_000 ? { ...live, detail: old } : live]
}))

/** Live scores and figures, asked for once a minute while one of these matches can be in play and the page is on screen. */
export function useLive(kickoffs: readonly string[], now: number): LiveScores {
  const [scores, setScores] = useState<LiveScores>({})
  const watching = kickoffs.some((k) => Date.parse(k) <= now && now < Date.parse(k) + WATCH)
  useEffect(() => {
    if (!watching) return
    const controller = new AbortController()
    const ask = () => {
      if (document.hidden) return
      fetch('/api/live', { signal: controller.signal }).then(async (res) => { if (res.ok) { const next = (await res.json()) as LiveScores; setScores((last) => keepDetail(last, next)) } }).catch(() => {})
    }
    ask()
    const id = setInterval(ask, 60_000)
    document.addEventListener('visibilitychange', ask)
    return () => { controller.abort(); clearInterval(id); document.removeEventListener('visibilitychange', ask) }
  }, [watching])
  return useMemo(() => (watching ? scores : {}), [watching, scores])
}
