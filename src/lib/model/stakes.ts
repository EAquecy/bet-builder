/** What a match means to each side: what it can gain or lose in the table, and what comes next. Shown in the analysis only. No chance depends on it. */
import type { Match, ScheduleEntry, StandingRow, Standings, TeamContext, Zone } from '@/lib/data/types'

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`
const pointsText = (n: number) => (n === 1 ? '1 point' : `${n} points`)

export type Answer = 'yes' | 'unsure' | 'no'
export interface Afford { answer: Answer; why: string }

export interface TeamStakes {
  team: string
  /** Null without a table. */
  place: { position: number; points: number } | null
  /** How much hangs on the result, from 0 (nothing left to play for) to 4 (relegation). Null without a table. */
  need: number | null
  /** What a win could bring and a defeat could cost. */
  reasons: string[]
  draw: Afford | null
  loss: Afford | null
  next: { label: string; when: string; crucial: boolean; why: string } | null
  /** Whether the side could save players for the next match, in one sentence. */
  saving: string
}
export interface Stakes { verdict: string; home: TeamStakes; away: TeamStakes }

/** Before this the table says little. */
const SETTLED = 8
/** A crucial match this close is worth saving players for. */
const SOON = 5

const ZONES: Record<string, string> = {
  Promotion: 'automatic promotion', 'Promotion Playoffs': 'the top four', 'Qualification Playoffs': 'the play-off places',
  'Champions League': 'the Champions League places', 'Champions League Qualification': 'the Champions League qualifying place', 'Europa League': 'the Europa League place',
  'Europa League Qualification': 'the Europa League qualifying place', 'Conference League Qualification': 'the Conference League qualifying place', 'Championship round': 'the top six',
}

/** A border in the table: finishing at or above `at` is better than finishing below it. */
interface Line { at: number; name: string; safety: boolean }

function linesOf({ zones, rows, rounds }: Standings, played: number): Line[] {
  const good = zones.filter((z) => z.type !== 'relegation')
  const bad = zones.filter((z) => z.type === 'relegation')
  const down = Math.min(...bad.map((z) => z.from))
  const title: Line[] = good[0]?.type === 'promotion' && good[0].label === 'Promotion' ? [] : [{ at: 1, name: '1st place', safety: false }]
  const lines = [
    ...title,
    // Scotland's league splits into two halves, and nobody can cross between them afterwards.
    ...good.filter((z) => !(z.label === 'Championship round' && played >= 33)).map((z: Zone) => ({ at: z.to, name: ZONES[z.label] ?? z.label, safety: false })),
    ...(bad.length ? [{ at: down - 1, name: 'safety', safety: true }] : []),
  ]
  return lines.filter((l) => l.at < rows.length && rounds > played)
}

function standing(table: Standings, team: string) {
  const i = table.rows.findIndex((r) => r.team === team)
  const row = table.rows[i]
  if (!row) return null
  const left = table.rounds - row.played
  const lines = linesOf(table, row.played)
  const pts = (position: number) => table.rows[position - 1]!.points
  // Only borders that can still be crossed count.
  const above = lines.filter((l) => l.at < i + 1).map((l) => ({ ...l, gap: pts(l.at) - row.points })).filter((l) => l.gap <= 3 * left)
  const below = lines.filter((l) => l.at >= i + 1).map((l) => ({ ...l, gap: row.points - pts(l.at + 1) })).filter((l) => l.gap <= 3 * left)
  return { row, position: i + 1, up: above.at(-1) ?? null, down: below[0] ?? null, safety: below.find((l) => l.safety) ?? null, sinking: lines.some((l) => l.safety && l.at < i + 1) }
}
type Standing = NonNullable<ReturnType<typeof standing>>

const lost = (l: Line) => (l.safety ? 'drop into the relegation zone' : l.at === 1 ? 'lose 1st place' : `drop out of ${l.name}`)

/** `own` is what the result gives this side. Each side below could win and take three. */
function afford(s: Standing, own: 0 | 1): Afford {
  const result = own ? 'a draw' : 'a defeat'
  if (s.sinking) return { answer: 'no', why: s.up ? `They are in the relegation zone, ${s.up.gap ? `${pointsText(s.up.gap)} from safety` : 'level on points with safety'}.` : 'They can no longer reach safety, so little changes either way.' }
  if (!s.down) return { answer: 'yes', why: 'No result now can cost them their place.' }
  const spare = s.down.gap + own - 3
  if (spare > 0) return { answer: 'yes', why: `${own ? 'A draw' : 'A defeat'} could not ${s.down.safety ? 'put them in the relegation zone' : `make them ${lost(s.down)}`} in this round.` }
  if (spare === 0) return { answer: 'unsure', why: `After ${result}, a team below could draw level on points and they could ${lost(s.down)} on the tiebreak.` }
  return { answer: 'no', why: `After ${result}, they could ${lost(s.down)} if a team below wins.` }
}

function needOf(s: Standing): number {
  if (s.sinking) return s.up ? 4 : 0
  if (s.safety && s.safety.gap <= 3) return 4
  if (s.down && s.down.gap <= 3) return 3
  if (s.up && s.up.gap <= 3) return 2
  return s.up || s.down ? 1 : 0
}

function reasonsOf(s: Standing): string[] {
  const out: string[] = []
  const { up, down } = s
  if (up) {
    const goal = up.safety ? 'safety' : up.name
    out.push(up.gap <= 3 ? `A win could take them to ${goal}: they are ${up.gap ? `${pointsText(up.gap)} away` : 'level on points'}.` : `They are ${pointsText(up.gap)} from ${goal}, too far for one win.`)
  }
  if (down) out.push(`They are ${down.gap ? `${pointsText(down.gap)} ahead of` : 'level on points with'} ${ordinal(down.at + 1)}, ${down.safety ? 'the first place in the relegation zone' : `the first team outside ${down.at === 1 ? '1st place' : down.name}`}.`)
  if (!up && !down) out.push('Nothing in the table can change for them any more.')
  return out
}

const whenText = (days: number) => (days === 1 ? 'tomorrow' : `in ${days} days`)

function nextOf(next: ScheduleEntry | undefined, own: StandingRow | undefined, table: Standings | null): TeamStakes['next'] {
  if (!next) return null
  const base = { label: next.label, when: whenText(next.days) }
  if (next.tag !== 'League') {
    const crucial = next.tag !== 'Cup' && next.tag !== 'Winter Break'
    return { ...base, crucial, why: next.tag === 'Winter Break' ? 'A break follows.' : `${next.tag === 'Cup' ? 'Domestic cup' : next.tag} match.` }
  }
  const i = table?.rows.findIndex((r) => r.team === next.label.replace(/ \([HA]\)$/, '')) ?? -1
  if (!own || !table || i < 0) return { ...base, crucial: false, why: 'League match. We have no table to judge how much it matters.' }
  const gap = Math.abs(table.rows[i]!.points - own.points)
  const place = `They are ${ordinal(i + 1)} in the table`
  if (i < Math.round(table.rows.length / 4)) return { ...base, crucial: true, why: `${place}, one of the top sides.` }
  return gap <= 3 ? { ...base, crucial: true, why: `${place}, ${gap ? `only ${pointsText(gap)} apart` : 'level on points'}, so it is against a direct rival.` } : { ...base, crucial: false, why: `${place}, ${pointsText(gap)} apart.` }
}

function teamStakes(team: TeamContext, table: Standings | null): TeamStakes {
  const s = table && standing(table, team.name)
  const next = nextOf(team.next[0], s?.row, table)
  const loss = s ? afford(s, 0) : null
  const name = next?.label.replace(/ \([HA]\)$/, '')
  const saving = !next ? 'We have no confirmed next match for them, so we cannot tell if they have a reason to save energy.'
    : !next.crucial ? 'Their next match gives them no strong reason to save energy.'
    : team.next[0]!.days > SOON ? `${name} is a crucial match, but ${team.next[0]!.days} days is enough time to recover.`
    : !loss ? `They have a crucial match against ${name} ${next.when}. We cannot tell if they can afford to save energy for it.`
    : loss.answer === 'yes' ? `They could afford to save energy for ${name} ${next.when}.`
    : loss.answer === 'unsure' ? `Saving energy for ${name} ${next.when} would be a risk.`
    : `They have ${name} ${next.when}, but they cannot afford to hold back today.`
  return { team: team.short, place: s ? { position: s.position, points: s.row.points } : null, need: s && needOf(s), reasons: s ? reasonsOf(s) : [], draw: s ? afford(s, 1) : null, loss, next, saving }
}

export function stakesOf(match: Pick<Match, 'home' | 'away'>, table: Standings | null): Stakes {
  const [home, away] = [teamStakes(match.home, table), teamStakes(match.away, table)]
  const early = table?.rows.some((r) => r.played < SETTLED && [match.home.name, match.away.name].includes(r.team))
  const verdict = (): string => {
    if (home.need === null || away.need === null) return 'We have no reliable table for this league, so we cannot say who needs the win more.'
    if (early) return 'It is too early in the season for the table to show who needs the win more.'
    const [more, less] = home.need >= away.need ? [home, away] : [away, home]
    const gap = more.need! - less.need!
    if (more.need === 0) return 'Neither side has anything left to play for in the table.'
    if (more.need! <= 1) return 'Neither side badly needs the win.'
    return gap === 0 ? 'Both sides need the win about equally.' : `${more.team} need the win ${gap === 1 ? 'a little ' : ''}more than ${less.team}.`
  }
  return { verdict: verdict(), home, away }
}
