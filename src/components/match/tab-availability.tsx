'use client'

import type { Absence, Match, ScheduleEntry, TeamContext } from '@/lib/data/types'
import type { Analysis } from '@/lib/model/analyse'
import { ordinal, type HeldBack, type RotationAudit } from '@/lib/model/schedule'
import { useApp } from '../app-state'
import { Badge, Panel, Term, type Tone } from '../ui'
import { RiskBadge } from './badges'

const SEVERITY: Record<Absence['severity'], Tone> = { 'Critical Spine': 'neg', Starter: 'warn', Rotation: 'plain', Unrated: 'plain' }

function Absences({ team, status, checked }: { team: TeamContext; status: Absence['status']; checked: boolean }) {
  const rows = team.absences.filter((a) => a.status === status)
  return (
    <div>
      <h4 className="mb-2 text-xs font-medium text-mute">{status === 'out' ? 'Out' : 'Doubtful'}</h4>
      {rows.length === 0 ? <p className="text-sm text-faint">{checked ? 'None reported' : 'Not checked'}</p> : (
        <ul className="space-y-2.5">
          {rows.map((a) => (
            <li key={a.player} className="flex items-start justify-between gap-3 text-sm">
              <span className="min-w-0">{a.player} {a.position && <span className="text-faint">{a.position}</span>}<span className="block text-xs text-mute">{a.reason}</span></span>
              <Badge tone={SEVERITY[a.severity]}>{a.severity}</Badge>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const when = (days: number) => (days < 0 ? `${-days} days ago` : `in ${days} days`)

function Entry({ entry, label }: { entry: ScheduleEntry; label: string }) {
  return (
    <li className="grid grid-cols-[4.5rem_1fr] gap-3 text-sm">
      <span className="text-xs leading-5 text-mute">{label}</span>
      <span className="min-w-0">
        {entry.label} {entry.position && !entry.result && <span className="text-mute">{ordinal(entry.position)} in the table</span>}{entry.result && <span className="num text-mute">{entry.result}</span>}
        <span className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-faint">{when(entry.days)}{entry.tag !== 'League' && <Badge>{entry.tag}</Badge>}</span>
      </span>
    </li>
  )
}

function Schedule({ team, audit, saving }: { team: TeamContext; audit: RotationAudit; saving: HeldBack | null }) {
  return (
    <div className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="font-medium">{team.short}{team.position && <span className="ml-2 text-sm font-normal text-mute">League position {team.position}</span>}</h3>
        <RiskBadge risk={audit.risk} />
      </div>
      <ul className="space-y-3">
        {team.previous && <Entry entry={team.previous} label="Previous" />}
        {team.next.map((n, i) => <Entry key={n.label} entry={n} label={i === 0 ? 'Next' : 'Then'} />)}
      </ul>
      <ul className="mt-4 list-disc space-y-1 border-t border-line pt-3 pl-4 text-sm text-mute">
        {saving?.team === team.short && <li className="font-semibold text-ink">{saving.reason}. Our expected goals for {team.short} are 5% lower because of it.</li>}
        {audit.reasons.map((r) => <li key={r}>{r}</li>)}
      </ul>
    </div>
  )
}

export function AvailabilityTab({ match, analysis }: { match: Match; analysis: Analysis }) {
  const { home, away } = match
  const { timezone } = useApp()
  return (
    <div className="space-y-5">
      <Panel title="Injuries and suspensions" note={<>A <Term k="spine" /> absence costs a side the most.</>}>
        <div className="grid gap-8 sm:grid-cols-2">
          {[home, away].map((t) => (
            <div key={t.id} className="space-y-4">
              <h3 className="font-medium">{t.short}</h3>
              <Absences team={t} status="out" checked={match.teamNews.checked} />
              <Absences team={t} status="doubtful" checked={match.teamNews.checked} />
            </div>
          ))}
        </div>
        {match.teamNews.sources && match.teamNews.at && (
          <p className="mt-6 border-t border-line pt-3 text-xs text-mute">
            Checked {new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(new Date(match.teamNews.at))} against{' '}
            {match.teamNews.sources.map((url, i) => (
              <span key={url}>{i > 0 && ', '}<a className="underline hover:text-ink" href={url} target="_blank" rel="noreferrer">{new URL(url).hostname.replace(/^www\./, '')}</a></span>
            ))}
            . Player importance is a judgment.
          </p>
        )}
      </Panel>
      <Panel title={<Term k="rotation">Schedule and rotation risk</Term>} note="Only a top side facing a bottom one with a top side next, within four days, changes our chances. On past matches, short rest alone did not.">
        <div className="grid gap-8 sm:grid-cols-2">
          <Schedule team={home} audit={analysis.rotation.home} saving={analysis.saving} />
          <Schedule team={away} audit={analysis.rotation.away} saving={analysis.saving} />
        </div>
      </Panel>
    </div>
  )
}
