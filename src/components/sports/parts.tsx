'use client'

import { Info } from 'lucide-react'
import { useId } from 'react'
import { slateTitle } from '@/lib/data/dates'
import { dayWord, WORDS, type OtherSport } from '@/lib/sports/config'
import type { GameState } from '@/lib/sports/history'
import { eventName, meaningOf } from '@/lib/sports/meaning'
import { NBA_KITS } from '@/lib/sports/nba/kits'
import type { SavedGame, Side, SportPick } from '@/lib/sports/types'
import { Ball } from '../ball'
import { Badge, Tip, type Tone } from '../ui'

export const vs = (g: Pick<SavedGame, 'home' | 'away'>) => `${g.home.short} vs ${g.away.short}`

const VEST = 'M20 5h7c0 9 10 9 10 0h7c0 9 3 13 8 16v35H12V21c5-3 8-7 8-16z'

/** A basketball vest in the team's colors. Decorative: the team is always named beside it. */
export function Vest({ team, className }: { team: string; className?: string }) {
  const id = useId()
  const [shirt, trim] = NBA_KITS[team] ?? ['#6a6480', '#ffffff']
  return (
    <svg viewBox="0 0 64 60" className={className} aria-hidden>
      <clipPath id={id}><path d={VEST} /></clipPath>
      <g clipPath={`url(#${id})`}><rect width="64" height="60" fill={shirt} /><path d="M12 20h6v40h-6zM46 20h6v40h-6z" fill={trim} /><path d="M41 0h22v60H41z" fill="#000" opacity="0.12" /></g>
      <path d="M27 5c0 9 10 9 10 0M20 5c0 9-3 13-8 16M44 5c0 9 3 13 8 16" fill="none" stroke={trim} strokeWidth="3" />
      <path d={VEST} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1.400" strokeLinejoin="round" />
    </svg>
  )
}

/** The flag of a two-letter country code. Systems without flags show the letters. Players without a country get a ball. */
const Flag = ({ code }: { code: string | undefined }) =>
  code && /^[A-Z]{2}$/.test(code) ? <span className="text-3xl leading-none" aria-hidden>{String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0)))}</span> : <Ball sport="tennis" className="size-8" />

/** What stands for a side: a vest in the NBA, a flag in tennis. */
export const Emblem = ({ sport, side, className }: { sport: OtherSport; side: Side; className?: string }) =>
  sport === 'nba' ? <Vest team={side.short} className={className} /> : <Flag code={side.country} />

/** What a pick means, its usual name with bookmakers, and what it rests on. */
export function PickInfo({ pick, game }: { pick: SportPick; game: SavedGame }) {
  const means = meaningOf(pick.id, game)
  const nba = game.model.sport === 'nba'
  const title = nba ? 'On SportyBet' : 'Its usual name'
  return (
    <Tip title={means ? 'What it means' : title} label={`About ${pick.label}`} className="grid w-6 shrink-0 cursor-help place-items-center text-faint hover:text-accent" text={
      <>
        {means}
        {means && <span className="mt-1.5 mb-0.5 block border-t border-edge pt-1.5 font-semibold text-ink">{title}</span>}
        <span className="block">{eventName(pick.event, game)}</span><span className="block font-semibold text-ink">{pick.option}</span>
        {!nba && <span className="mt-1 block">We have not checked this name on SportyBet yet.</span>}
        {pick.why && <span className="mt-1.5 block border-t border-edge pt-1.5">{pick.why}</span>}
      </>
    }><Info size={14} aria-hidden /></Tip>
  )
}

const STATES: Record<GameState, [text: string, tone: Tone]> = { before: ['Not started', 'plain'], live: ['In play', 'warn'], waiting: ['Waiting for the result', 'plain'], done: ['Finished', 'plain'], off: ['Called off', 'warn'] }
export const StateBadge = ({ state }: { state: GameState }) => <Badge tone={STATES[state][1]}>{STATES[state][0]}</Badge>

/** Says that a day has no games and when the next ones are, without their picks. */
export function NoGames({ sport, later }: { sport: OtherSport; later: { date: string } | undefined }) {
  return (
    <p className="rounded-2xl border border-line bg-surface px-5 py-14 text-center font-medium">
      {sport === 'nba' ? 'No NBA games tonight' : 'No ATP or WTA matches today'}
      {later && <span className="mt-1 block text-sm font-normal text-mute">Next {WORDS[sport].games}: {slateTitle(later.date)}</span>}
    </p>
  )
}

/** Keeps two days on one screen apart. */
export const DayHeading = ({ sport, date, today }: { sport: OtherSport; date: string; today: string }) => (
  <h2 className="mb-3 text-2xl font-bold">{dayWord(sport, date, today)}<span className="ml-2 text-base font-medium text-mute">{slateTitle(date)}</span></h2>
)
