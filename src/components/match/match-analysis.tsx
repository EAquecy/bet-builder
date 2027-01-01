'use client'

import { useMemo, useState } from 'react'
import { kickoffTime } from '@/lib/data/dates'
import { leagueName, type Match } from '@/lib/data/types'
import { analyse } from '@/lib/model/analyse'
import { useApp } from '../app-state'
import { Badge, Tabs } from '../ui'
import { ActionBadge } from './badges'
import { LineupsView } from './lineups'
import { withOwnOdds, type OwnOdds } from './own-odds'
import { BuilderTab } from './tab-builder'
import { RefereeTab } from './tab-referee'
import { SeasonTab } from './tab-season'
import { StakesTab } from './tab-stakes'
import { PricingTab } from './tab-pricing'
import { SquadTab } from './tab-squad'
import { TacticsTab } from './tab-tactics'
import { AvailabilityTab } from './tab-availability'

const TABS = [
  { value: 'pricing', label: 'Verdict' },
  { value: 'stakes', label: 'What’s at stake' },
  { value: 'lineups', label: 'Lineups' },
  { value: 'season', label: 'This season' },
  { value: 'referee', label: 'Referee' },
  { value: 'tactics', label: 'Coach & formation' },
  { value: 'squad', label: 'H2H & squads' },
  { value: 'availability', label: 'Injuries & fatigue' },
  { value: 'builder', label: 'Predictions & builder' },
] as const

export function MatchAnalysis({ match }: { match: Match }) {
  const { timezone, ready } = useApp()
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('pricing')
  const [ownOdds, setOwnOdds] = useState<OwnOdds | null>(null)
  const priced = useMemo(() => (ownOdds ? withOwnOdds(match, ownOdds) : match), [match, ownOdds])
  const analysis = useMemo(() => analyse(priced), [priced])
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-mute">
        {ready && <span className="num text-ink">{kickoffTime(match.kickoff, timezone)}</span>}
        <span>{leagueName(match.league)}</span>
        {match.venue && <span>{match.venue}</span>}
        {priced.odds ? <ActionBadge action={analysis.action} /> : <Badge>No odds</Badge>}
        <Badge tone={match.lineupsConfirmed ? 'pos' : 'warn'}>{match.lineupsConfirmed ? 'Lineups confirmed' : 'Lineups pending'}</Badge>
        {!match.teamNews.checked && <Badge tone="warn">Injuries not checked</Badge>}
        {match.source === 'sample' && <Badge tone="warn">Sample data</Badge>}
      </div>
      <Tabs label="Match analysis" tabs={TABS} value={tab} onChange={setTab}>
        {tab === 'pricing' && <PricingTab match={priced} analysis={analysis} ownOdds={ownOdds} onOwnOdds={setOwnOdds} />}
        {tab === 'stakes' && <StakesTab match={match} />}
        {tab === 'lineups' && <LineupsView match={match} />}
        {tab === 'season' && <SeasonTab match={match} />}
        {tab === 'referee' && <RefereeTab match={match} />}
        {tab === 'tactics' && <TacticsTab match={match} analysis={analysis} />}
        {tab === 'squad' && <SquadTab match={match} analysis={analysis} />}
        {tab === 'availability' && <AvailabilityTab match={match} analysis={analysis} />}
        {tab === 'builder' && <BuilderTab match={priced} analysis={analysis} />}
      </Tabs>
      {match.gaps.length > 0 && (
        <details className="mt-6 text-sm text-mute">
          <summary>What this analysis is missing</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">{match.gaps.map((g) => <li key={g}>{g}</li>)}</ul>
        </details>
      )}
    </>
  )
}
