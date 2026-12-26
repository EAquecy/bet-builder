import type { Absence, Match, OverUnder, QuoteSet, TeamContext } from '@/lib/data/types'
import { devigPower } from '@/lib/quant/odds'
import { edgeVerdict, expectedValue, probabilityGap } from '@/lib/quant/edge'
import { cornerGrid, impliedGoalMeans, outcomes, probability, scoreGrid, type Event, type Grid } from './distributions'
import { highestRisk, rotationAudit, type RotationAudit, type RotationRisk } from './schedule'
import { tacticalEdge, type TacticalEdge } from './tactics'

const HOME_CORNERS = 5.5
const AWAY_CORNERS = 4.5
const FIRST_HALF_SHARE = 0.45
/** Weight on the market when blending. The closing market is hard to beat, so the model gets the smaller say. */
const MARKET_WEIGHT = 0.5
/** Price slippage and account costs, as probability. */
export const EXECUTION_COST = 0.005

export type Side = 'home' | 'draw' | 'away'
export const SIDES: Side[] = ['home', 'draw', 'away']

export type Action = 'BET' | 'PASS' | 'WAIT FOR LINEUPS'

export interface Factor {
  label: string
  /** Multipliers on each side's expected goals. */
  home: number
  away: number
}

export interface PricedOutcome {
  side: Side
  label: string
  odds: number | null
  sharp: number | null
  model: number
  gap: number | null
  ev: number | null
}

export type LegGroup = 'result' | 'goals' | 'homeGoals' | 'awayGoals' | 'corners' | 'homeCorners' | 'awayCorners'

export interface Leg {
  id: string
  group: LegGroup
  label: string
  kind: 'score' | 'corners'
  event: Event
  model: number
  /** Market's fair view of the same leg, when there is a market. */
  market: number | null
  odds: number | null
}

export interface CardPick {
  label: string
  value: string
  p: number
  /** One of the card's likeliest lines, picked by `markLikely`. */
  likely?: boolean
}

export interface Analysis {
  tactics: TacticalEdge
  rotation: { home: RotationAudit; away: RotationAudit; worst: RotationRisk | null }
  h2h: { reliability: number | null; verdict: string }
  factors: Factor[]
  goals: { home: number; away: number }
  marketGoals: { home: number; away: number } | null
  corners: { home: number; away: number; estimated: boolean }
  grids: { model: Grid; market: Grid | null; corners: Grid; marketCorners: Grid | null }
  outcomes: PricedOutcome[]
  /** The 1X2 outcome with the largest probability gap. */
  best: PricedOutcome | null
  errorBand: number
  action: Action
  actionReason: string
  card: CardPick[]
  legs: Leg[]
  handicap: { line: number; p: number; fairOdds: number }
}

const IMPACT = { 'Critical Spine': 0.06, Starter: 0.03, Rotation: 0.01, Unrated: 0.015 } as const

function absenceImpact(absences: readonly Absence[]): number {
  return Math.min(0.2, absences.reduce((a, x) => a + IMPACT[x.severity] * (x.status === 'out' ? 1 : 0.5), 0))
}

const FATIGUE: Record<RotationRisk, number> = { Low: 0, Medium: 0.02, High: 0.05 }

function h2hAssessment(match: Match): { reliability: number | null; verdict: string; tilt: number } {
  const { home, away, h2h } = match
  if (!h2h.length) return { reliability: null, verdict: 'No meetings on record for the last three seasons.', tilt: 0 }
  if (home.continuity === null || away.continuity === null)
    return { reliability: null, verdict: 'Squad continuity is unknown, so past meetings are not used in the model.', tilt: 0 }
  const reliability = home.continuity * away.continuity
  const diff =
    h2h.reduce((a, m) => {
      const d = (m.homeXg ?? m.homeGoals) - (m.awayXg ?? m.awayGoals)
      return a + (m.homeTeamId === home.id ? d : -d)
    }, 0) / h2h.length
  const verdict =
    reliability >= 0.3
      ? 'Both squads are largely intact, so past meetings still carry some information.'
      : reliability >= 0.15
        ? 'Turnover is significant. Treat past meetings as weak evidence.'
        : 'Stale. Too few players remain for past meetings to be predictive.'
  return { reliability, verdict, tilt: reliability >= 0.15 ? Math.max(-0.04, Math.min(0.04, diff * reliability * 0.1)) : 0 }
}

/** Highest over line that is still likelier than the threshold, with an under line when none is. */
function pickLine(grid: Grid, value: (h: number, a: number) => number, lines: number[], threshold = 0.55) {
  let pick = { side: 'over' as 'over' | 'under', line: lines[0]!, p: probability(grid, (h, a) => value(h, a) > lines[0]!) }
  if (pick.p < threshold) {
    const line = lines[1] ?? lines[0]!
    return { side: 'under' as const, line, p: probability(grid, (h, a) => value(h, a) < line) }
  }
  for (const line of lines.slice(1)) {
    const p = probability(grid, (h, a) => value(h, a) > line)
    if (p >= threshold) pick = { side: 'over', line, p }
  }
  return pick
}

function resultPick(grid: Grid, home: string, away: string): { value: string; p: number; event: Event } {
  const [h, d, a] = outcomes(grid)
  const homeSide = h >= a
  const win = homeSide ? h : a
  const name = homeSide ? home : away
  if (win >= 0.5) return { value: `${name} win`, p: win, event: homeSide ? (x, y) => x > y : (x, y) => x < y }
  return { value: `${name} win/draw`, p: win + d, event: homeSide ? (x, y) => x >= y : (x, y) => x <= y }
}

function buildCard(match: Match, grid: Grid, half: Grid, corners: Grid): CardPick[] {
  const { home, away } = match
  const ft = resultPick(grid, home.short, away.short)
  const ht = resultPick(half, home.short, away.short)
  const total = pickLine(grid, (h, a) => h + a, [1.5, 2.5, 3.5, 4.5])
  const htTotal = pickLine(half, (h, a) => h + a, [0.5, 1.5, 2.5])
  const homeGoals = pickLine(grid, (h) => h, [0.5, 1.5, 2.5, 3.5])
  const awayGoals = pickLine(grid, (_, a) => a, [0.5, 1.5, 2.5, 3.5])
  const cornerPick = pickLine(corners, (h, a) => h + a, [6.5, 7.5, 8.5, 9.5, 10.5, 11.5])

  const fits = (pick: { side: 'over' | 'under'; line: number }, v: number) =>
    pick.side === 'over' ? v > pick.line : v < pick.line
  // The correct score is the likeliest one that agrees with every other goals pick on the card.
  let score = { h: 1, a: 1, p: -1 }
  for (const strict of [true, false]) {
    grid.forEach((row, h) =>
      row.forEach((p, a) => {
        if (!ft.event(h, a) || p <= score.p) return
        if (strict && !(fits(total, h + a) && fits(homeGoals, h) && fits(awayGoals, a))) return
        score = { h, a, p }
      }),
    )
    if (score.p >= 0) break
  }
  const winner = score.h > score.a ? home.short : score.h < score.a ? away.short : 'Draw'
  // Team lines lead with the side expected to score more, as in "Arsenal over / Chelsea over".
  const teamLines = [
    { name: home.short, pick: homeGoals, mean: probability(grid, (h, a) => h > a) },
    { name: away.short, pick: awayGoals, mean: probability(grid, (h, a) => h < a) },
  ].sort((x, y) => y.mean - x.mean)

  return [
    { label: 'FT', value: ft.value, p: ft.p },
    { label: '1st half', value: ht.value, p: ht.p },
    { label: 'FT over goals', value: `${total.side} ${total.line}`, p: total.p },
    { label: 'HT goals', value: `${htTotal.side} ${htTotal.line}`, p: htTotal.p },
    ...teamLines.map(({ name, pick }) => ({ label: `${name} ${pick.side}`, value: String(pick.line), p: pick.p })),
    { label: 'FT (corners)', value: `${cornerPick.side} ${cornerPick.line}`, p: cornerPick.p },
    { label: 'Correct score', value: `${score.h}:${score.a} ${winner}`, p: score.p },
  ]
}

/** Lines at or above this chance are highlighted, three at most. */
export const LIKELY = 0.75

/** A corner line built on league averages says little about these two teams, so it is never highlighted. */
export function markLikely(card: CardPick[], cornersEstimated: boolean): CardPick[] {
  const top = card
    .filter((c) => c.p >= LIKELY && !(cornersEstimated && c.label === 'FT (corners)'))
    .sort((a, b) => b.p - a.p)
    .slice(0, 3)
  return card.map((c) => (top.includes(c) ? { ...c, likely: true } : c))
}

const fairOver = (quote: OverUnder) => devigPower([quote.over, quote.under]).p[0]!

export function buildLegs(
  match: Match,
  model: Grid,
  market: Grid | null,
  corners: Grid,
  marketCorners: Grid | null,
): Leg[] {
  const { home, away } = match
  const best = match.odds?.best
  const legs: Leg[] = []
  const add = (leg: Omit<Leg, 'model' | 'market'>) => {
    const [m, k] = leg.kind === 'score' ? [model, market] : [corners, marketCorners]
    legs.push({ ...leg, model: probability(m, leg.event), market: k && probability(k, leg.event) })
  }
  const result: [string, Event, number | null][] = [
    [`${home.short} win`, (h, a) => h > a, best?.h2h[0] ?? null],
    ['Draw', (h, a) => h === a, best?.h2h[1] ?? null],
    [`${away.short} win`, (h, a) => h < a, best?.h2h[2] ?? null],
    // Double chance is priced by splitting the stake across its two 1X2 outcomes.
    [`${home.short} or draw`, (h, a) => h >= a, best ? 1 / (1 / best.h2h[0] + 1 / best.h2h[1]) : null],
    [`${away.short} or draw`, (h, a) => h <= a, best ? 1 / (1 / best.h2h[2] + 1 / best.h2h[1]) : null],
  ]
  for (const [label, event, odds] of result) add({ id: `result:${label}`, group: 'result', kind: 'score', label, event, odds })

  const lines = (
    group: LegGroup,
    kind: Leg['kind'],
    name: string,
    value: (h: number, a: number) => number,
    wanted: number[],
    quotes: OverUnder[] | undefined,
  ) => {
    for (const line of new Set([...wanted, ...(quotes ?? []).map((x) => x.line)])) {
      const quote = quotes?.find((x) => x.line === line)
      add({ id: `${group}:o${line}`, group, kind, label: `${name}over ${line}`, event: (h, a) => value(h, a) > line, odds: quote?.over ?? null })
      add({ id: `${group}:u${line}`, group, kind, label: `${name}under ${line}`, event: (h, a) => value(h, a) < line, odds: quote?.under ?? null })
    }
  }
  lines('goals', 'score', 'Goals ', (h, a) => h + a, [1.5, 2.5, 3.5], best?.totals)
  lines('homeGoals', 'score', `${home.short} goals `, (h) => h, [0.5, 1.5], best?.homeTotals)
  lines('awayGoals', 'score', `${away.short} goals `, (_, a) => a, [0.5, 1.5], best?.awayTotals)
  lines('corners', 'corners', 'Corners ', (h, a) => h + a, [9.5], best?.corners)
  lines('homeCorners', 'corners', `${home.short} corners `, (h) => h, [4.5], best?.homeCorners)
  lines('awayCorners', 'corners', `${away.short} corners `, (_, a) => a, [4.5], best?.awayCorners)
  return legs
}

/** Half and whole goal handicap for the home side closest to an even bet. Whole lines refund on a push. */
function fairHandicap(grid: Grid) {
  let best = { line: 0, p: 0, fairOdds: 0, dist: Infinity }
  for (let line = -3; line <= 3; line += 0.5) {
    const win = probability(grid, (h, a) => h - a + line > 0)
    const lose = probability(grid, (h, a) => h - a + line < 0)
    const p = win / (win + lose)
    if (Math.abs(p - 0.5) < best.dist) best = { line, p, fairOdds: 1 / p, dist: Math.abs(p - 0.5) }
  }
  return { line: best.line, p: best.p, fairOdds: best.fairOdds }
}

function fairMarket(quotes: QuoteSet) {
  const p = devigPower(quotes.h2h).p as [number, number, number]
  const main = [...quotes.totals].sort((a, b) => Math.abs(a.line - 2.5) - Math.abs(b.line - 2.5))[0]
  return { p, total: main && main.line % 1 !== 0 && (main.line * 2) % 1 === 0 ? { line: main.line, over: fairOver(main) } : null }
}

export function cornerMeans(home: TeamContext, away: TeamContext) {
  if (!home.corners || !away.corners) return { home: HOME_CORNERS, away: AWAY_CORNERS, estimated: true }
  const avg = (HOME_CORNERS + AWAY_CORNERS) / 2
  return {
    home: (HOME_CORNERS * home.corners.won * away.corners.conceded) / avg ** 2,
    away: (AWAY_CORNERS * away.corners.won * home.corners.conceded) / avg ** 2,
    estimated: false,
  }
}

export function analyse(match: Match): Analysis {
  const { home, away, odds } = match
  const tactics = tacticalEdge(home.coach, away.coach)
  const rotation = { home: rotationAudit(home), away: rotationAudit(away) }
  const worst = highestRisk(rotation.home.risk, rotation.away.risk)
  const history = h2hAssessment(match)

  const tilt = (tactics.score ?? 0) * 0.012
  const [homeOut, awayOut] = [absenceImpact(home.absences), absenceImpact(away.absences)]
  const tired = (r: RotationAudit) => (r.risk ? FATIGUE[r.risk] : 0)
  const [homeTired, awayTired] = [tired(rotation.home), tired(rotation.away)]
  const factors: Factor[] = [
    { label: 'Team strength and home advantage', home: home.attack * away.defence, away: away.attack * home.defence },
    { label: 'Tactical matchup', home: Math.exp(tilt), away: Math.exp(-tilt) },
    // Missing players weaken a side's attack and, to a lesser degree, its defence.
    { label: 'Injuries and suspensions', home: (1 - homeOut) * (1 + awayOut * 0.6), away: (1 - awayOut) * (1 + homeOut * 0.6) },
    { label: 'Fatigue and rotation', home: (1 - homeTired) * (1 + awayTired * 0.6), away: (1 - awayTired) * (1 + homeTired * 0.6) },
    { label: 'Head to head', home: 1 + history.tilt, away: 1 - history.tilt },
  ]
  const raw = factors.reduce((a, f) => ({ home: a.home * f.home, away: a.away * f.away }), match.leagueGoals)

  const fair = odds && fairMarket(odds.sharp)
  const marketGoals = fair && impliedGoalMeans(fair.p, fair.total)
  const blend = (m: number, k: number | undefined) => (k ? k ** MARKET_WEIGHT * m ** (1 - MARKET_WEIGHT) : m)
  const goals = { home: blend(raw.home, marketGoals?.home), away: blend(raw.away, marketGoals?.away) }

  const grid = scoreGrid(goals.home, goals.away)
  const half = scoreGrid(goals.home * FIRST_HALF_SHARE, goals.away * FIRST_HALF_SHARE)
  const marketGrid = marketGoals && scoreGrid(marketGoals.home, marketGoals.away)
  const corners = cornerMeans(home, away)
  const cornersGrid = cornerGrid(corners.home, corners.away)

  // The market's corner view: scale both means until the main line matches its fair price.
  let marketCorners: Grid | null = null
  const cornerQuote = odds?.sharp.corners[0]
  if (cornerQuote) {
    const target = fairOver(cornerQuote)
    let lo = 0.4
    let hi = 2.5
    for (let i = 0; i < 24; i++) {
      const k = (lo + hi) / 2
      const p = probability(cornerGrid(corners.home * k, corners.away * k), (h, a) => h + a > cornerQuote.line)
      if (p < target) lo = k
      else hi = k
    }
    marketCorners = cornerGrid(corners.home * lo, corners.away * lo)
  }

  const probs = outcomes(grid)
  const names = [`${home.short} win`, 'Draw', `${away.short} win`]
  const priced: PricedOutcome[] = SIDES.map((side, i) => {
    const d = odds?.best.h2h[i] ?? null
    const model = probs[i]!
    return {
      side,
      label: names[i]!,
      odds: d,
      sharp: fair ? fair.p[i]! : null,
      model,
      gap: d && probabilityGap(model, d),
      ev: d && expectedValue(model, d),
    }
  })
  const best = odds ? priced.reduce((a, x) => (x.gap! > a.gap! ? x : a)) : null

  const doubtful = [...home.absences, ...away.absences].filter((x) => x.status === 'doubtful' && (x.severity === 'Critical Spine' || x.severity === 'Starter')).length
  const errorBand =
    0.02 +
    (worst === 'High' ? 0.01 : worst === 'Medium' ? 0.005 : 0) +
    0.0025 * Math.min(doubtful, 4) +
    (tactics.score === null ? 0.01 : 0) +
    (match.teamNews.checked ? 0 : 0.01) +
    (match.shortHistory ? 0.015 : 0)

  const { action, reason } = decide(match, best, errorBand, worst, doubtful)

  return {
    tactics,
    rotation: { ...rotation, worst },
    h2h: { reliability: history.reliability, verdict: history.verdict },
    factors,
    goals,
    marketGoals,
    corners,
    grids: { model: grid, market: marketGrid, corners: cornersGrid, marketCorners },
    outcomes: priced,
    best,
    errorBand,
    action,
    actionReason: reason,
    card: markLikely(buildCard(match, grid, half, cornersGrid), corners.estimated),
    legs: buildLegs(match, grid, marketGrid, cornersGrid, marketCorners),
    handicap: fairHandicap(grid),
  }
}

function decide(
  match: Match,
  best: PricedOutcome | null,
  errorBand: number,
  worst: RotationRisk | null,
  doubtful: number,
): { action: Action; reason: string } {
  if (match.status !== 'scheduled') return { action: 'PASS', reason: 'Match is no longer open for pre-match prices.' }
  if (!best || best.gap === null) return { action: 'PASS', reason: 'No market price is available to compare with.' }
  const pp = (x: number) => `${(x * 100).toFixed(1)}pp`
  const hurdle = errorBand + EXECUTION_COST
  if (edgeVerdict(best.gap, errorBand, EXECUTION_COST) === 'pass')
    return {
      action: 'PASS',
      reason:
        best.gap <= 0
          ? 'Every price is shorter than the model says it should be.'
          : `Best gap is ${pp(best.gap)} on ${best.label}, inside the ${pp(hurdle)} needed to clear model error and costs.`,
    }
  if (!match.lineupsConfirmed && (worst === 'High' || doubtful >= 2))
    return {
      action: 'WAIT FOR LINEUPS',
      reason: `${best.label} clears the hurdle by ${pp(best.gap - hurdle)}, but ${worst === 'High' ? 'rotation risk is high' : 'key players are doubtful'}.`,
    }
  return { action: 'BET', reason: `${best.label} has a ${pp(best.gap)} gap, above the ${pp(hurdle)} hurdle.` }
}

export interface BuilderQuote {
  /** Probability that every leg lands, from the scoreline and corner grids. */
  jointModel: number
  jointMarket: number | null
  /** Product of the single-leg model probabilities, as if the legs were unrelated. */
  independent: number
  /** 1 - prod(p_k * d_k), with p_k the market's fair probability. Null if a leg has no price. */
  marginKept: number | null
  /** What a bookmaker applying that margin to the correlated fair price would offer. */
  estimatedQuote: number | null
}

export function priceBuilder(analysis: Analysis, legs: readonly Leg[]): BuilderQuote {
  const joint = (score: Grid, corners: Grid) => {
    const all = (kind: Leg['kind']): Event => {
      const events = legs.filter((l) => l.kind === kind).map((l) => l.event)
      return (h, a) => events.every((e) => e(h, a))
    }
    return probability(score, all('score')) * probability(corners, all('corners'))
  }
  const { grids } = analysis
  const jointModel = joint(grids.model, grids.corners)
  const needsCorners = legs.some((l) => l.kind === 'corners')
  const jointMarket =
    grids.market && (!needsCorners || grids.marketCorners) ? joint(grids.market, grids.marketCorners ?? grids.corners) : null
  const priced = legs.every((l) => l.odds !== null && l.market !== null)
  const marginKept = priced ? 1 - legs.reduce((a, l) => a * l.market! * l.odds!, 1) : null
  return {
    jointModel,
    jointMarket,
    independent: legs.reduce((a, l) => a * l.model, 1),
    marginKept,
    estimatedQuote: marginKept !== null && jointMarket ? (1 - marginKept) / jointMarket : null,
  }
}
