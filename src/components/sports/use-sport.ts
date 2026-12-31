'use client'

import { useEffect, useMemo, useState } from 'react'
import { dateIn } from '@/lib/data/dates'
import { LASTS, type OtherSport } from '@/lib/sports/config'
import { shownDays, stateOf, type GameState } from '@/lib/sports/history'
import type { OpenDay, OpenGame } from '@/lib/sports/pages'
import type { GameResult, LiveGame, LiveGames, SavedGame } from '@/lib/sports/types'
import { useApp } from '../app-state'
import { useNow } from '../use-now'

export interface SportRow { date: string; game: OpenGame; state: GameState; live?: LiveGame; result: GameResult | null }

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

/** Today's games by the reader's clock, and those of an earlier day that are not over yet. `later` is the next day with games. */
export function useSportDays(sport: OtherSport, days: readonly OpenDay[]) {
  const { timezone } = useApp()
  const now = useNow()
  const today = dateIn(timezone, new Date(now))
  const dates = shownDays(sport, days, now, today).join(' ')
  const shown = useMemo(() => days.filter((d) => dates.split(' ').includes(d.date)), [days, dates])
  const scores = useSportLive(sport, useMemo(() => shown.flatMap((d) => d.games), [shown]), now)
  const rows = useMemo(() => shown.flatMap((day) => day.games.map((game): SportRow => {
    const [live, result] = [scores[game.id], day.results?.games[game.id] ?? null]
    return { date: day.date, game, ...(live && { live }), result, state: stateOf(sport, game, now, result, day.results?.off.includes(game.id) ?? false, live !== undefined) }
  })), [sport, shown, scores, now])
  return { today, rows, later: days.find((d) => d.date > today && d.games.length > 0) }
}
