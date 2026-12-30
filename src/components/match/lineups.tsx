'use client'

import { kickoffTime } from '@/lib/data/dates'
import { starts } from '@/lib/data/names'
import { formationRows } from '@/lib/data/lineups'
import type { LineupPlayer, Match, TeamLineup } from '@/lib/data/types'
import { matchKits, type Kit } from '@/lib/kits'
import { useApp } from '../app-state'
import { Shirt } from '../kit'
import { Notice, cx } from '../ui'
import { useNow } from '../use-now'

/** Goalkeepers wear their own color, whatever the club. */
const KEEPER: Kit = { shirt: '#4a4f57', trim: '#ffffff', pattern: 'plain' }
const HOUR = 3_600_000

/** True when the announced eleven leaves this player out. */
export function notStarting({ lineups, home }: Pick<Match, 'lineups' | 'home'>, team: string, name: string): boolean {
  return lineups !== undefined && starts(name, lineups[team === home.short ? 'home' : 'away'].starters.map((p) => p.name)) === false
}

function Spot({ player, kit }: { player: LineupPlayer; kit: Kit }) {
  return (
    <li className="flex min-w-0 flex-1 flex-col items-center">
      <span className="relative">
        <Shirt kit={kit} className="h-9 sm:h-11" />
        <span className="num absolute inset-0 grid place-items-center text-sm font-bold text-white [text-shadow:0_0_3px_#000,0_0_3px_#000,0_0_2px_#000]" aria-hidden>{player.number}</span>
      </span>
      <span className="mt-0.5 max-w-full text-center text-[0.6875rem] leading-tight font-semibold tracking-tight text-balance text-white sm:text-xs"><span className="sr-only">{player.number ? `${player.number} ` : ''}{player.name}{player.captain && ', captain'}</span><span aria-hidden>{player.short}{player.captain && ' (C)'}</span></span>
    </li>
  )
}

function TeamName({ name, team }: { name: string; team: TeamLineup }) {
  return <h3 className="flex items-baseline gap-2 bg-night px-4 py-1.5 text-white"><span className="text-lg">{name}</span>{team.formation && <span className="num text-sm font-semibold text-sun">{team.formation}</span>}</h3>
}

function Half({ team, kit, below }: { team: TeamLineup; kit: Kit; below?: boolean }) {
  // Players are listed from their own right to left. The team at the top faces down, so its right side is on our left.
  const rows = formationRows(team).map((row, i) => (
    <ul key={i} className="flex justify-around gap-1">{(below ? row.toReversed() : row).map((p) => <Spot key={`${p.number}${p.name}`} player={p} kit={i ? kit : KEEPER} />)}</ul>
  ))
  return <div className={cx('relative flex flex-1 gap-2.5 px-1.5 py-3', below ? 'flex-col-reverse' : 'flex-col')}>{rows}</div>
}

export function LineupsView({ match }: { match: Match }) {
  const { timezone } = useApp()
  const now = useNow()
  const { home, away } = match
  const likely = match.status === 'scheduled' && match.likely?.home && match.likely.away ? { home: match.likely.home, away: match.likely.away } : undefined
  const lineups = match.lineups ?? likely
  if (!lineups) {
    const expected = Date.parse(match.kickoff) - HOUR
    return (
      <Notice tone="plain" title={match.league === 'cymru' ? 'No lineups for Welsh matches' : match.status === 'scheduled' ? 'Not out yet' : 'No lineups for this match'}>
        {match.league === 'cymru' ? 'No free source we found publishes them.'
          : match.status === 'scheduled' ? <>Teams usually name their lineups about an hour before kickoff, {now < expected ? <>so look here from around <span className="num font-semibold">{kickoffTime(new Date(expected).toISOString(), timezone)}</span>.</> : 'so they should be here soon.'} They appear by themselves while the app is open.</>
          : 'Our source has not sent them.'}
      </Notice>
    )
  }
  const [homeKit, awayKit] = matchKits(home.short, away.short)
  const sides = [{ name: home.short, team: lineups.home }, { name: away.short, team: lineups.away }]
  return (
    <div>
      {!match.lineups && <div className="mb-4"><Notice tone="warn" title="Likely lineups">These are a forecast. The real ones usually come about an hour before kickoff, and the picks are then worked out again.</Notice></div>}
      <div className="mx-auto max-w-lg overflow-hidden rounded-2xl">
        <TeamName name={home.short} team={lineups.home} />
        <div className="relative flex flex-col bg-[repeating-linear-gradient(#14572d_0_3.5rem,#104a26_3.5rem_7rem)]">
          <svg viewBox="0 0 100 160" preserveAspectRatio="none" className="absolute inset-0 size-full" fill="none" stroke="#fff" opacity="0.3" aria-hidden>
            <g vectorEffect="non-scaling-stroke" strokeWidth="0.5"><path d="M2 2h96v156H2zM2 80h96M26 2v18h48V2M26 158v-18h48v18" /><ellipse cx="50" cy="80" rx="14" ry="13" /></g>
          </svg>
          <Half team={lineups.home} kit={homeKit} />
          <Half team={lineups.away} kit={awayKit} below />
        </div>
        <TeamName name={away.short} team={lineups.away} />
      </div>
      <h3 className="mt-5 mb-2 text-lg">Substitutes</h3>
      <div className="grid grid-cols-2 gap-4 text-sm">
        {sides.map(({ name, team }) => (
          <div key={name} className="min-w-0">
            <p className="mb-1 font-semibold">{name}</p>
            {team.substitutes.length ? <ul className="space-y-1">{team.substitutes.map((p) => <li key={`${p.number}${p.name}`} className="flex gap-2"><span className="num w-5 shrink-0 text-right text-mute">{p.number}</span><span className="min-w-0">{p.name}</span></li>)}</ul> : <p className="text-mute">Not listed.</p>}
          </div>
        ))}
      </div>
    </div>
  )
}
