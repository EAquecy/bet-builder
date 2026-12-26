'use client'

import type { Match, TeamContext } from '@/lib/data/types'
import { pct } from '@/lib/format'
import type { Analysis } from '@/lib/model/analyse'
import { Panel, Term, cx, td, th } from '../ui'

function Continuity({ team }: { team: TeamContext }) {
  const c = team.continuity
  if (c === null) return <p className="text-sm text-mute">{team.short}: not available from this feed.</p>
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span>{team.short}</span>
        <span className="num font-semibold">{pct(c, 0)}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-pos/20"><div className="h-full rounded-full bg-pos" style={{ width: pct(c, 0) }} /></div>
      <p className="mt-1.5 text-xs text-faint">{Math.round(c * 11)} of 11 starters remain, {11 - Math.round(c * 11)} are newer</p>
    </div>
  )
}

export function SquadTab({ match, analysis }: { match: Match; analysis: Analysis }) {
  const { home, away, h2h } = match
  const name = (id: string) => (id === home.id ? home.short : away.short)
  const other = (id: string) => (id === home.id ? away.short : home.short)
  const signings = [home, away].flatMap((t) => t.signings.map((s) => ({ ...s, team: t.short })))
  return (
    <div className="space-y-5">
      <Panel title={<Term k="continuity">Squad continuity meter</Term>} note={analysis.h2h.verdict}>
        <div className="grid gap-6 sm:grid-cols-2"><Continuity team={home} /><Continuity team={away} /></div>
      </Panel>
      <Panel title="Head to head, last three seasons">
        {h2h.length === 0 ? <p className="text-sm text-mute">No meetings on record.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-line">
                <tr><th className={cx(th, 'pl-0')}>Season</th><th className={th}>Home</th><th className={cx(th, 'text-center')}>Score</th><th className={th}>Away</th><th className={cx(th, 'pr-0 text-right')}><Term k="xg">xG</Term></th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {h2h.map((m, i) => (
                  <tr key={i}>
                    <td className={cx(td, 'num pl-0 text-mute')}>{m.season}</td>
                    <td className={td}>{name(m.homeTeamId)}</td>
                    <td className={cx(td, 'num text-center font-semibold whitespace-nowrap')}>{m.homeGoals}:{m.awayGoals}</td>
                    <td className={td}>{other(m.homeTeamId)}</td>
                    <td className={cx(td, 'num pr-0 text-right whitespace-nowrap text-mute')}>{m.homeXg === null ? '–' : `${m.homeXg.toFixed(1)} : ${m.awayXg!.toFixed(1)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <Panel title="New signing impact" note="Output at the previous club.">
        {signings.length === 0 ? <p className="text-sm text-mute">Not available from this feed.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="border-b border-line">
                <tr>
                  <th className={cx(th, 'pl-0')}>Player</th><th className={th}>Now at</th><th className={th}>Previous club</th>
                  <th className={cx(th, 'text-right')}>Goals/90</th><th className={cx(th, 'text-right')}><Term k="xg">xG</Term>/90</th><th className={cx(th, 'pr-0 text-right')}>Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {signings.map((s) => (
                  <tr key={s.team + s.player}>
                    <td className={cx(td, 'pl-0')}>{s.player} <span className="text-faint">{s.position}</span></td>
                    <td className={td}>{s.team}</td>
                    <td className={cx(td, 'text-mute')}>{s.from}</td>
                    <td className={cx(td, 'num text-right')}>{s.goalsPer90.toFixed(2)}</td>
                    <td className={cx(td, 'num text-right')}>{s.xgPer90.toFixed(2)}</td>
                    <td className={cx(td, 'num pr-0 text-right')}>{s.rating.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}
