import { cornerGrid, outcomes, probability, scoreGrid, type Grid } from '@/lib/model/distributions'
import { cornerMeans } from '@/lib/model/analyse'
import { mulberry32 } from '@/lib/quant/random'
import { COACHES } from '../coaches'
import type { Absence, H2HMeeting, Match, OverUnder, QuoteSet, Severity, Signing, TeamContext } from '../types'
import { FIXTURES, type SampleFixture } from './fixtures'
import { TEAMS, type SampleTeam, type TeamKey } from './teams'

/** Invented surnames. Players in the sample slate are fictional so no real person is shown as injured. */
const NAMES = ['Varnholt', 'Okwense', 'Delmarque', 'Tresoldini', 'Halvark', 'Quintarelo', 'Brennick', 'Sorvane', 'Adeyoma', 'Lindqvar', 'Mastrelli', 'Fontereza', 'Kovarec', 'Duvallon', 'Pemberlow', 'Zubiarte', 'Castelhano', 'Wrenfield', 'Ostrander', 'Bellacourt', 'Naranjelo', 'Thorvane', 'Igwerou', 'Salvatorri', 'Grimsdale', 'Montclair', 'Reyndaal', 'Vasquenor', 'Holtmeyer', 'Cardenosa']
const CLUBS = ['Ajax', 'Feyenoord', 'PSV', 'Club Brugge', 'Salzburg', 'Lille', 'Stuttgart', 'Real Sociedad', 'Bologna', 'Palmeiras', 'Celtic', 'Copenhagen']
const REASONS = ['Hamstring strain', 'Ankle sprain', 'Red-card suspension', 'Knee ligament injury', 'Yellow-card ban', 'Calf problem']

type Rand = () => number
const seedOf = (text: string) => [...text].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0
const pick = <T,>(rand: Rand, xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!
const round = (x: number, dp: number) => Number(x.toFixed(dp))

function player(rand: Rand, used: Set<string>): string {
  let name = pick(rand, NAMES)
  while (used.has(name)) name = pick(rand, NAMES)
  used.add(name)
  return `${String.fromCharCode(65 + Math.floor(rand() * 20))}. ${name}`
}

function squad(key: TeamKey, team: SampleTeam): Pick<TeamContext, 'signings' | 'absences'> {
  const rand = mulberry32(seedOf(key))
  const used = new Set<string>()
  const signings: Signing[] = ['ST', 'AM', team.continuity < 0.5 ? 'CB' : 'LW'].map((position) => {
    const base = { ST: 0.5, AM: 0.28, CB: 0.06, LW: 0.32 }[position]!
    const xgPer90 = base * (0.8 + rand() * 0.4)
    return {
      player: player(rand, used),
      position,
      from: pick(rand, CLUBS),
      goalsPer90: round(xgPer90 * (0.8 + rand() * 0.5), 2),
      xgPer90: round(xgPer90, 2),
      rating: round(6.8 + rand() * 0.8, 2),
    }
  })
  const count = 1 + Math.floor(rand() * 3)
  const absences: Absence[] = Array.from({ length: count }, (_, i) => {
    const severity = pick<Severity>(rand, ['Critical Spine', 'Starter', 'Starter', 'Rotation'])
    const reason = pick(rand, REASONS)
    const banned = /suspension|ban/.test(reason)
    return {
      player: player(rand, used),
      position: pick(rand, severity === 'Critical Spine' ? ['GK', 'CB', 'DM', 'ST'] : ['RB', 'LB', 'CM', 'RW', 'LW']),
      status: banned || i === 0 || rand() < 0.4 ? 'out' : 'doubtful',
      reason,
      severity,
    }
  })
  return { signings, absences }
}

function context(key: TeamKey, schedule: SampleFixture['schedule']['home']): TeamContext {
  const team: SampleTeam = TEAMS[key]
  return {
    id: key,
    name: team.name,
    short: team.short,
    position: team.position,
    coach: COACHES[team.coach],
    attack: team.attack,
    defence: team.defence,
    corners: { won: team.corners[0], conceded: team.corners[1] },
    continuity: team.continuity,
    ...squad(key, team),
    previous: schedule[0],
    next: [schedule[1], schedule[2]],
  }
}

/** Turns fair probabilities into prices that carry the given margin, with longshots shaded most. */
function price(fair: readonly number[], margin: number): number[] {
  let lo = 0.5
  let hi = 1
  for (let i = 0; i < 50; i++) {
    const k = (lo + hi) / 2
    if (fair.reduce((a, p) => a + p ** k, 0) > 1 + margin) lo = k
    else hi = k
  }
  return fair.map((p) => Math.max(1.01, round(1 / p ** hi, 2)))
}

function quotes(source: string, score: Grid, corners: Grid, margin: number): QuoteSet {
  const overUnder = (grid: Grid, value: (h: number, a: number) => number, lines: number[]): OverUnder[] =>
    lines.map((line) => {
      const p = probability(grid, (h, a) => value(h, a) > line)
      const [over, under] = price([p, 1 - p], margin)
      return { line, over: over!, under: under! }
    })
  return {
    source,
    h2h: price(outcomes(score), margin) as [number, number, number],
    totals: overUnder(score, (h, a) => h + a, [2.5, 3.5]),
    homeTotals: overUnder(score, (h) => h, [0.5, 1.5]),
    awayTotals: overUnder(score, (_, a) => a, [0.5, 1.5]),
    corners: overUnder(corners, (h, a) => h + a, [9.5]),
    homeCorners: overUnder(corners, (h) => h, [4.5]),
    awayCorners: overUnder(corners, (_, a) => a, [4.5]),
  }
}

function meetings(f: SampleFixture): H2HMeeting[] {
  const rand = mulberry32(seedOf(`${f.home}-${f.away}`))
  const goals = (xg: number) => {
    let n = 0
    for (let t = -Math.log(1 - rand()); t < xg; t -= Math.log(1 - rand())) n++
    return n
  }
  return ['2025-26', '2024-25', '2023-24'].flatMap((season) =>
    [f.away, f.home].map((host) => {
      const guest = host === f.home ? f.away : f.home
      const homeXg = 1.45 * TEAMS[host].attack * TEAMS[guest].defence * (0.7 + rand() * 0.6)
      const awayXg = 1.15 * TEAMS[guest].attack * TEAMS[host].defence * (0.7 + rand() * 0.6)
      return { season, homeTeamId: host, homeGoals: goals(homeXg), awayGoals: goals(awayXg), homeXg: round(homeXg, 1), awayXg: round(awayXg, 1) }
    }),
  )
}

function build(f: SampleFixture, date: string): Match {
  const home = context(f.home, f.schedule.home)
  const away = context(f.away, f.schedule.away)
  const score = scoreGrid(1.52 * home.attack * away.defence * f.marketLean[0], 1.22 * away.attack * home.defence * f.marketLean[1])
  const means = cornerMeans(home, away)
  const corners = cornerGrid(means.home * 0.97, means.away * 1.03)
  return {
    id: `${f.home}-${f.away}-${date}`,
    source: 'sample',
    league: f.league,
    kickoff: `${date}T${f.time}:00Z`,
    status: 'scheduled',
    venue: f.venue,
    lineupsConfirmed: f.lineupsConfirmed,
    teamNews: { checked: true },
    leagueGoals: { home: 1.52, away: 1.22 },
    home,
    away,
    odds: {
      sharp: quotes('Sharp book (sample)', score, corners, 0.025),
      best: quotes('Best price (sample)', score, corners, 0.012),
    },
    h2h: meetings(f),
    detailed: true,
    gaps: [],
  }
}

export const sampleDay = (utcDate: string): Match[] => FIXTURES.map((f) => build(f, utcDate))

export function sampleMatch(id: string): Match | null {
  const m = /^(.+)-(\d{4}-\d{2}-\d{2})$/.exec(id)
  const fixture = m && FIXTURES.find((f) => `${f.home}-${f.away}` === m[1])
  return fixture && !Number.isNaN(Date.parse(m[2]!)) ? build(fixture, m[2]!) : null
}
