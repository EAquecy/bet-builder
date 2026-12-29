import type { Match } from '@/lib/data/types'
import { ordinal, stakesOf, type Afford, type TeamStakes } from '@/lib/model/stakes'
import { Badge, Panel, type Tone } from '../ui'

const NEED: [string, Tone][] = [['Nothing left to play for', 'plain'], ['Low', 'plain'], ['Medium', 'warn'], ['High', 'neg'], ['Very high', 'neg']]
const ANSWER: Record<Afford['answer'], [string, Tone]> = { yes: ['Yes', 'pos'], unsure: ['Risky', 'warn'], no: ['No', 'neg'] }

function Row({ label, badge, children }: { label: string; badge?: [string, Tone]; children: React.ReactNode }) {
  return (
    <div className="border-t border-line py-3">
      <dt className="flex items-center justify-between gap-3 text-sm font-medium">{label}{badge && <Badge tone={badge[1]}>{badge[0]}</Badge>}</dt>
      <dd className="mt-1 space-y-1 text-sm text-mute">{children}</dd>
    </div>
  )
}

const Unknown = () => <p>Not known: we have no reliable table for this league.</p>

function Team({ s }: { s: TeamStakes }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-3 font-medium">{s.team}{s.place && <span className="ml-2 text-sm font-normal text-mute">{ordinal(s.place.position)}, {s.place.points} points</span>}</h3>
      <dl>
        <Row label="How much do they need the win?" badge={s.need === null ? undefined : NEED[s.need]}>{s.need === null ? <Unknown /> : s.reasons.map((r) => <p key={r}>{r}</p>)}</Row>
        <Row label="Can they afford a draw?" badge={s.draw ? ANSWER[s.draw.answer] : undefined}>{s.draw ? <p>{s.draw.why}</p> : <Unknown />}</Row>
        <Row label="Can they afford a defeat?" badge={s.loss ? ANSWER[s.loss.answer] : undefined}>{s.loss ? <p>{s.loss.why}</p> : <Unknown />}</Row>
        <Row label="Is a crucial match next?" badge={s.next ? (s.next.crucial ? ['Yes', 'warn'] : ['No', 'plain']) : undefined}>
          {s.next ? <><p className="text-ink">{s.next.label} {s.next.when}</p><p>{s.next.why}</p></> : <p>Not known: we have no confirmed fixture for them yet.</p>}
        </Row>
        <Row label="Could they save energy?"><p>{s.saving}</p></Row>
      </dl>
    </div>
  )
}

export function StakesTab({ match }: { match: Match }) {
  const { verdict, home, away } = stakesOf(match, match.standings ?? null)
  return (
    <Panel title={verdict} note={`${match.standings ? 'From the table before the day’s matches. ' : ''}For your information only: none of this changes our predictions.`}>
      <div className="grid gap-8 sm:grid-cols-2">
        <Team s={home} />
        <Team s={away} />
      </div>
    </Panel>
  )
}
