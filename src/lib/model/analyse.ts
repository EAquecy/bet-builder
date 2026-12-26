import type { Absence, Match, OverUnder, QuoteSet, TeamContext } from '@/lib/data/types'
import { devigPower } from '@/lib/quant/odds'
import { edgeVerdict, expectedValue, probabilityGap } from '@/lib/quant/edge'
import { PLAYER_LINES, playerChance, type PlayerForm, type PlayerLineId } from '@/lib/data/public/players'
import type { StatKey } from '@/lib/data/public/team-stats'
import { cornerGrid, impliedGoalMeans, outcomes, probability, scoreGrid, type Grid } from './distributions'
import { buildLegs, chance, countModel, leadPicks, matchStates, pickForCard, sectionOf, standout, worthACard, type Counts, type Leg, type States } from './markets'
import { highestRisk, rotationAudit, type RotationAudit, type RotationRisk } from './schedule'
import { tacticalEdge, type TacticalEdge } from './tactics'

const HOME_CORNERS = 5.5
const AWAY_CORNERS = 4.5
/** Weight on the market when blending. Past matches show the odds predict scores and results far better than the ratings. See scripts/backtest-odds.mjs. */
export const MARKET_WEIGHT = 0.85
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

export interface CardPick {
  /** Leg id, or `player:<team>:<name>:<line>`. Without a line it is a scorer. Saved predictions are marked by it. */
  id: string
  label: string
  p: number
  /** Goals and appearances for a scorer. */
  note?: string
  /** Best price from a bookmaker, when one is quoted for this pick. */
  odds?: number
  /** One of the card's likeliest lines, picked by `markLikely`. */
  likely?: boolean
}

export interface PlayerPick {
  team: string
  form: PlayerForm
  /** Chance of at least one goal if the player starts. */
  score: number
  /** Chance of scoring the first goal of the match. */
  first: number
  /** Every bet on this player, with the chance for them and for an ordinary starter in the same position. */
  lines: { id: PlayerLineId; text: string; p: number; usual: number }[]
}

export interface Score {
  h: number
  a: number
  p: number
}

export interface LikelyScores {
  /** The side with the better chance of winning. */
  favorite: string
  /** That side's three likeliest winning scores. */
  wins: Score[]
  /** The likeliest draw. Often also the likeliest score of all, even when one side is favored. */
  draw: Score
  /** Three scores that are likely here and more so than in an ordinary match, clearest first. Missing from the first saved picks. */
  top?: Score[]
}

const ORDINARY = scoreGrid(1.5, 1.2)
/** How many times likelier a score is than in an ordinary match. */
export const timesUsual = ({ h, a, p }: Score) => p / ORDINARY[h]![a]!
/** Weighs how likely a score is against how much it says about this match. 1:1 is likely almost everywhere, so on its own likelihood gives every match the same scores. */
export function tellingScores(grid: Grid): Score[] {
  const value = (s: Score) => s.p * Math.sqrt(timesUsual(s))
  return grid.flatMap((row, h) => row.map((p, a): Score => ({ h, a, p }))).filter((s) => s.p >= 0.04).sort((x, y) => value(y) - value(x)).slice(0, 3)
}

export interface Analysis {
  tactics: TacticalEdge
  rotation: { home: RotationAudit; away: RotationAudit; worst: RotationRisk | null }
  h2h: { reliability: number | null; verdict: string }
  factors: Factor[]
  goals: { home: number; away: number }
  marketGoals: { home: number; away: number } | null
  corners: { home: number; away: number; estimated: boolean }
  states: { model: States; market: States | null }
  counts: Counts
  marketCorners: Grid | null
  scores: LikelyScores & { goals: readonly [number, number] }
  players: PlayerPick[]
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

/** Lines at or above this chance are highlighted, three at most. */
export const LIKELY = 0.75

export function markLikely(card: CardPick[]): CardPick[] {
  const top = card.filter((c) => c.p >= LIKELY).sort((a, b) => b.p - a.p).slice(0, 3)
  return card.map((c) => (top.includes(c) ? { ...c, likely: true } : c))
}

const sameName = (x: string, y: string) => {
  const words = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f’']/g, '').toLowerCase().split(/[\s.-]+/).filter(Boolean)
  const [a, b] = [words(x), words(y)]
  return a.at(-1) === b.at(-1) && (a.length === 1 || b.length === 1 || a[0]![0] === b[0]![0])
}

/** Goals an ordinary outfield starter scores in a match. */
const USUAL_GOALS = 0.12

/** Regular starters who are not on the injury list, with their chances today. `firstGoal` is the chance per expected goal of scoring the first one. */
function playerPicks(team: TeamContext, expected: number, leagueGoals: { home: number; away: number }, firstGoal: number): PlayerPick[] {
  const scale = expected / ((team.attack * (leagueGoals.home + leagueGoals.away)) / 2)
  return (team.players ?? [])
    .filter((p) => !team.absences.some((a) => sameName(a.player, p.name)))
        .map((form) => ({
      team: team.short, form, score: playerChance(form, 'goals1', scale), first: form.goalRate * scale * firstGoal,
      lines: PLAYER_LINES.map(({ id, text }) => ({ id, text, p: playerChance(form, id, scale), usual: playerChance({ goalRate: USUAL_GOALS, rates: form.usual }, id, 1) })),
    }))
}

/** Picks on each match card. */
export const CARD_SIZE = 10
/** A scorer needs at least this chance to take a place on the card. */
const CARD_SCORER = 0.3
/** Tested well enough on past matches for a place on the card. Bookings are close to a coin with a known bias, so they stay off it. */
const CARD_PROPS: PlayerLineId[] = ['shots1', 'shots2', 'shots3', 'onTarget1', 'onTarget2', 'fouls1', 'fouls2']

/** The two player bets that stand out most, on different players and different things, for anyone but the scorer already on the card. */
function propPicks(players: readonly PlayerPick[], scorer: PlayerPick | null): CardPick[] {
  const all = players.filter((x) => x !== scorer).flatMap((x) => x.lines.filter((l) => CARD_PROPS.includes(l.id) && worthACard(l.p, l.usual)).map((l) => ({ x, l })))
  const kind = (id: string) => (id.startsWith('fouls') ? 'fouls' : 'shots')
  const [first, ...rest] = all.sort((a, b) => standout(b.l.p, b.l.usual) - standout(a.l.p, a.l.usual))
  const second = first && rest.find(({ x, l }) => x !== first.x && kind(l.id) !== kind(first.l.id))
  return [first, second].flatMap((pick) => (pick ? [{ id: `player:${pick.x.team}:${pick.x.form.name}:${pick.l.id}`, label: `${pick.x.form.name} ${pick.l.text}`, p: pick.l.p }] : []))
}

/** Results for the Cymru Premier come without half-time scores or goal times, so these picks could never be marked. */
const canMark = (match: Match, leg: Leg) => match.league !== 'cymru' || (!leg.order && sectionOf(leg.group) !== 'Halves')

function buildCard(legs: readonly Leg[], states: States, players: readonly PlayerPick[]): CardPick[] {
  const scorer = players.reduce<PlayerPick | null>((a, x) => (x.score > (a?.score ?? CARD_SCORER) ? x : a), null)
  const props = propPicks(players, scorer)
  const lead = leadPicks(legs, states)
  const picks = pickForCard(legs, states, CARD_SIZE - Number(Boolean(scorer)) - props.length, lead).map((l): CardPick => ({ id: l.id, label: l.label, p: l.model, ...(l.odds && !l.derived ? { odds: l.odds } : {}) }))
  const others = [...picks.slice(lead.length), ...(scorer ? [{ id: `player:${scorer.team}:${scorer.form.name}`, label: `${scorer.form.name} to score`, note: `${scorer.form.goals} in ${scorer.form.appearances}`, p: scorer.score }] : []), ...props]
  return markLikely([...picks.slice(0, lead.length), ...others.sort((a, b) => b.p - a.p)])
}

const fairOver = (quote: OverUnder) => devigPower([quote.over, quote.under]).p[0]!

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
  const marketGrid = marketGoals && scoreGrid(marketGoals.home, marketGoals.away)
  const corners = cornerMeans(home, away)
  const forecast = match.stats?.corners
  const cornersGrid = forecast ? countModel(forecast).grid : cornerGrid(corners.home, corners.away)
  // Without figures for these two teams, count markets are left out.
  const counts: Counts = Object.fromEntries(Object.entries(match.stats ?? {}).map(([k, f]) => [k, countModel(f)]))
  if (!forecast && !corners.estimated) counts.corners = { grid: cornersGrid, usual: cornerGrid(HOME_CORNERS, AWAY_CORNERS) }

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

  const states = matchStates(grid)
  const marketStates = marketGrid && matchStates(marketGrid)
  const legs = buildLegs({ home: home.short, away: away.short, states, market: marketStates, counts, marketCorners, odds })
  const firstGoal = (1 - grid[0]![0]!) / (goals.home + goals.away)
  const players = [...playerPicks(home, goals.home, match.leagueGoals, firstGoal), ...playerPicks(away, goals.away, match.leagueGoals, firstGoal)].sort((a, b) => b.score - a.score)
  const ranked = grid.flatMap((row, h) => row.map((p, a): Score => ({ h, a, p }))).sort((x, y) => y.p - x.p)
  const homeFavored = probs[0] >= probs[2]
  const scores = { favorite: homeFavored ? home.short : away.short, wins: ranked.filter((s) => (homeFavored ? s.h > s.a : s.h < s.a)).slice(0, 3), draw: ranked.find((s) => s.h === s.a)!, top: tellingScores(grid), goals: [goals.home, goals.away] as const }
  const { action, reason } = decide(match, best, errorBand, worst, doubtful)

  return {
    tactics,
    rotation: { ...rotation, worst },
    h2h: { reliability: history.reliability, verdict: history.verdict },
    factors,
    goals,
    marketGoals,
    corners,
    states: { model: states, market: marketStates },
    counts,
    marketCorners,
    scores,
    players,
    outcomes: priced,
    best,
    errorBand,
    action,
    actionReason: reason,
    card: buildCard(legs.filter((l) => canMark(match, l)), states, players),
    legs,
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

export function priceBuilder(analysis: Pick<Analysis, 'states' | 'counts' | 'marketCorners'>, legs: readonly Leg[]): BuilderQuote {
  const kinds = [...new Set(legs.map((l) => l.kind))]
  // Goals, corners, shots and cards are treated as unrelated to each other.
  const joint = (score: States, grid: (kind: StatKey) => Grid | null | undefined) =>
    kinds.reduce<number | null>((total, kind) => {
      const own = legs.filter((l) => l.kind === kind)
      if (total === null) return null
      if (kind === 'player') return total * own.reduce((a, l) => a * l.model, 1)
      if (kind === 'score') return total * chance(score, (...s) => own.every((l) => l.event(...s)), own.some((l) => l.order))
      const counts = grid(kind)
      return counts ? total * probability(counts, (h, a) => own.every((l) => l.event(h, a, 0, 0, 0))) : null
    }, 1)
  const { states, counts, marketCorners } = analysis
  const jointModel = joint(states.model, (k) => counts[k]?.grid)!
  const priced = legs.every((l) => l.odds !== null && l.market !== null)
  const jointMarket = priced && states.market ? joint(states.market, (k) => (k === 'corners' ? marketCorners : null)) : null
  const marginKept = priced ? 1 - legs.reduce((a, l) => a * l.market! * l.odds!, 1) : null
  return {
    jointModel,
    jointMarket,
    independent: legs.reduce((a, l) => a * l.model, 1),
    marginKept,
    estimatedQuote: marginKept !== null && jointMarket ? (1 - marginKept) / jointMarket : null,
  }
}

export type { Leg, LegGroup } from './markets'
