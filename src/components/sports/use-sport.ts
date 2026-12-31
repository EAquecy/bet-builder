'use client'

import { useEffect, useMemo, useState } from 'react'
import { currentDay, LASTS, nextDay, TESTING, type OtherSport } from '@/lib/sports/config'
import { stateOf, type GameState } from '@/lib/sports/history'
import type { OpenDay, OpenGame } from '@/lib/sports/pages'
import type { GameResult, LiveGame, LiveGames, SavedGame } from '@/lib/sports/types'
import { useNow } from '../use-now'

export interface SportRow { game: OpenGame; state: GameState; live?: LiveGame; result: GameResult | null }

/** Scores of games in play. The source allows few requests, so they can be up to 15 minutes old in the NBA and 30 in tennis. */
export function useSportLive(sport: OtherSport, games: readonly Pick<SavedGame, 'start'>[], now: number): LiveGames {
  const [scores, setScores] = useState<LiveGames>({})
  const watching = games.some((g) => Date.parse(g.start) <= now && now < Date.parse(g.start) + LASTS[sport])
  useEffect(() => {
    if (!watching) return
    const controller = new AbortController()
    const ask = () => { if (!document.hidden) fetch(`/api/sports/${sport}`, { signal: controller.signal }).then(async (res) => { if (res.ok) setScores((await res.json()) as LiveGames) }).catch(() => {}) }
    ask()
    const id = setInterval(ask, 120_000)
    document.addEventListener('visibilitychange', ask)
    return () => { controller.abort(); clearInterval(id); document.removeEventListener('visibilitychange', ask) }
  }, [sport, watching])
  return useMemo(() => (watching ? scores : {}), [watching, scores])
}

/** The games of the day the sport is on now, or of the day `on`. `ahead` allows the next day while testing. */
export function useSportDay(sport: OtherSport, days: readonly OpenDay[], { ahead = false, on }: { ahead?: boolean; on?: string } = {}) {
  const now = useNow()
  const today = currentDay(sport, new Date(now))
  const early = TESTING && ahead && !days.some((d) => d.date === today && d.games.length)
  const next = nextDay(sport, new Date(now))
  const date = on ?? (early && days.some((d) => d.date === next) ? next : today)
  const day = days.find((d) => d.date === date)
  const scores = useSportLive(sport, useMemo(() => day?.games ?? [], [day]), now)
  const rows = useMemo(() => (day?.games ?? []).map((game): SportRow => {
    const [live, result] = [scores[game.id], day!.results?.games[game.id] ?? null]
    return { game, ...(live && { live }), result, state: stateOf(sport, game, now, result, day!.results?.off.includes(game.id) ?? false, live !== undefined) }
  }), [sport, day, scores, now])
  return { date, day, rows, later: days.find((d) => d.date > date) }
}
