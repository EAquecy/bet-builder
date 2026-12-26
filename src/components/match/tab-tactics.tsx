'use client'

import type { Coach, Formation, Match, StyleTag, TeamContext } from '@/lib/data/types'
import type { TermKey } from '@/lib/glossary'
import type { Analysis } from '@/lib/model/analyse'
import { matchKits } from '@/lib/kits'
import { Shirt } from '../kit'
import { Badge, Panel, Term } from '../ui'

const STYLE_TERMS: Record<StyleTag, TermKey> = {
  'Positional Play': 'positional',
  Gegenpressing: 'gegenpressing',
  'Compact Mid-Block': 'midblock',
  'Vertical Counter-Press': 'counterpress',
  'Bait-the-Press': 'bait',
}

/** Player spots per line, from the back. x is 0-100 across the pitch. */
const SPOTS: Record<Formation, number[][]> = {
  '4-3-3': [[14, 38, 62, 86], [28, 50, 72], [16, 50, 84]],
  '4-2-3-1': [[14, 38, 62, 86], [37, 63], [16, 50, 84], [50]],
  '4-2-2-2': [[14, 38, 62, 86], [37, 63], [30, 70], [40, 60]],
  '4-4-2': [[14, 38, 62, 86], [14, 38, 62, 86], [38, 62]],
  '3-4-2-1': [[26, 50, 74], [10, 38, 62, 90], [34, 66], [50]],
  '3-5-2': [[26, 50, 74], [8, 30, 50, 70, 92], [38, 62]],
  '5-3-2': [[8, 29, 50, 71, 92], [28, 50, 72], [38, 62]],
}

function Pitch({ home, away }: { home: TeamContext; away: TeamContext }) {
  const [homeKit, awayKit] = matchKits(home.short, away.short)
  const half = (coach: Coach | null, isHome: boolean) => {
    if (!coach?.formation) return null
    const lines = [[50], ...SPOTS[coach.formation]]
    const step = 40 / (lines.length - 1)
    return lines.flatMap((xs, i) =>
      xs.map((x) => {
        // Drawn end to end: the home side attacks to the right.
        const depth = 6 + i * step
        return (
          <svg key={`${i}-${x}`} x={(isHome ? depth : 100 - depth) * 1.6 - 5} y={(isHome ? x : 100 - x) * 0.9} width="10" height="10">
            <Shirt kit={isHome ? homeKit : awayKit} />
          </svg>
        )
      }),
    )
  }
  return (
    <figure>
      <svg viewBox="0 0 160 100" className="w-full rounded-xl bg-[#2f9c4c]" role="img"
        aria-label={`${home.short} in ${home.coach?.formation ?? 'an unknown shape'}, ${away.short} in ${away.coach?.formation ?? 'an unknown shape'}`}>
        <path d="M3 3h19.25v94H3zM41.5 3h19.25v94H41.5zM80 3h19.25v94H80zM118.5 3h19.25v94H118.5z" fill="#37a956" />
        <g fill="none" stroke="#fff" strokeWidth="0.7">
          <rect x="3" y="3" width="154" height="94" />
          <path d="M80 3v94M3 27h20v46H3M157 27h-20v46h20" />
          <circle cx="80" cy="50" r="12" />
        </g>
        {half(home.coach, true)}
        {half(away.coach, false)}
      </svg>
      <figcaption className="mt-2 flex justify-between text-xs text-mute">
        <span className="flex items-center gap-1.5"><Shirt kit={homeKit} className="size-6" />{home.short}</span>
        <span className="flex items-center gap-1.5">{away.short}<Shirt kit={awayKit} className="size-6" /></span>
      </figcaption>
    </figure>
  )
}

function CoachCard({ team }: { team: TeamContext }) {
  const { coach } = team
  return (
    <div className="min-w-0">
      <p className="text-xs text-mute">{team.short}</p>
      <h3 className="mt-0.5 font-semibold">{coach?.name ?? 'Coach not known'}</h3>
      {coach?.formation && (
        <p className="num mt-1.5 text-lg">
          {coach.formation}{coach.inPossession && <span className="text-mute"> → {coach.inPossession}</span>}
          <span className="ml-2 font-sans text-xs text-mute"><Term k="shape">What is this?</Term></span>
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {coach?.styles.map((s) => <Badge key={s}><Term k={STYLE_TERMS[s]}>{s}</Term></Badge>)}
      </div>
      {coach && <p className="mt-3 text-sm text-mute">{coach.record}</p>}
    </div>
  )
}

export function TacticsTab({ match, analysis }: { match: Match; analysis: Analysis }) {
  const { home, away } = match
  const { score, findings } = analysis.tactics
  const leader = !score ? null : score > 0 ? home.short : away.short
  return (
    <div className="space-y-5">
      <Panel>
        <div className="grid gap-6 sm:grid-cols-2"><CoachCard team={home} /><CoachCard team={away} /></div>
      </Panel>
      <Panel title={<Term k="tacticalScore" />}>
        {score === null ? (
          <p className="text-sm text-mute">At least one coach has no style profile, so no tactical adjustment is made.</p>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <p className="text-4xl font-semibold">{score > 0 ? '+' : score < 0 ? '−' : ''}{Math.abs(score)}</p>
              <p className="mt-1 text-sm text-mute">{leader ? `Favors ${leader}` : 'No clear advantage either way'}</p>
              <div className="relative mt-5 h-2 rounded-full bg-raised">
                <span className="absolute inset-y-0 rounded-full bg-pos" style={score >= 0 ? { left: '50%', width: `${score * 5}%` } : { right: '50%', width: `${-score * 5}%` }} />
                <span className="absolute -inset-y-1 left-1/2 w-px bg-mute" />
              </div>
              <div className="num mt-2 flex justify-between text-xs text-faint"><span>−10 {away.short}</span><span>+10 {home.short}</span></div>
            </div>
            <Pitch home={home} away={away} />
          </div>
        )}
      </Panel>
      {score !== null && (
        <Panel title="Matchups that apply" note="These are rule-of-thumb priors about which systems trouble each other. They are judgments, not results measured from past seasons.">
          {findings.length === 0 ? (
            <p className="text-sm text-mute">None of the matchup rules apply to these two systems.</p>
          ) : (
            <ul className="divide-y divide-line">
              {findings.map((f) => (
                <li key={f.id} className="flex gap-4 py-3 first:pt-0 last:pb-0">
                  <span className="num w-8 shrink-0 text-right font-semibold">{f.side === 'home' ? '+' : '−'}{f.points}</span>
                  <div className="min-w-0 text-sm">
                    <p className="font-medium">{f.winner} &gt; {f.loser}</p>
                    <p className="mt-0.5 text-mute">Favors {f.side === 'home' ? home.short : away.short}. {f.why}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  )
}
