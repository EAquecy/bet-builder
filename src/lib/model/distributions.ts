/** Scoreline and corner distributions. */

/** grid[h][a] = probability of h for the home side and a for the away side. */
export type Grid = number[][]

const MAX_GOALS = 12
const MAX_CORNERS = 24
/** Dixon-Coles low-score correction: slightly more 0-0 and 1-1 than independent Poisson. */
const RHO = -0.08
/** Corner counts are a little more spread out than Poisson. */
const CORNER_VARIANCE_RATIO = 1.25

function poisson(mean: number, max: number): number[] {
  const out = [Math.exp(-mean)]
  for (let k = 1; k <= max; k++) out.push((out[k - 1]! * mean) / k)
  return out
}

function negativeBinomial(mean: number, ratio: number, max: number): number[] {
  const p = 1 / ratio
  const r = mean / (ratio - 1)
  const out = [p ** r]
  for (let k = 1; k <= max; k++) out.push((out[k - 1]! * (r + k - 1) * (1 - p)) / k)
  return out
}

function normalize(grid: Grid): Grid {
  const total = grid.reduce((a, row) => a + row.reduce((b, x) => b + x, 0), 0)
  return grid.map((row) => row.map((x) => x / total))
}

export function scoreGrid(homeMean: number, awayMean: number): Grid {
  const h = poisson(homeMean, MAX_GOALS)
  const a = poisson(awayMean, MAX_GOALS)
  const grid = h.map((x) => a.map((y) => x * y))
  grid[0]![0]! *= 1 - homeMean * awayMean * RHO
  grid[0]![1]! *= 1 + homeMean * RHO
  grid[1]![0]! *= 1 + awayMean * RHO
  grid[1]![1]! *= 1 - RHO
  return normalize(grid)
}

/** Counts such as shots or cards, where each side varies around its own average. */
export function countGrid(homeMean: number, awayMean: number, spread: number): Grid {
  const max = Math.ceil(Math.max(homeMean, awayMean) * 2.5 + 8)
  const h = negativeBinomial(homeMean, spread, max)
  const a = negativeBinomial(awayMean, spread, max)
  return normalize(h.map((x) => a.map((y) => x * y)))
}

export function cornerGrid(homeMean: number, awayMean: number): Grid {
  const h = negativeBinomial(homeMean, CORNER_VARIANCE_RATIO, MAX_CORNERS)
  const a = negativeBinomial(awayMean, CORNER_VARIANCE_RATIO, MAX_CORNERS)
  return normalize(h.map((x) => a.map((y) => x * y)))
}

export type Event = (home: number, away: number) => boolean

export function probability(grid: Grid, event: Event): number {
  let total = 0
  for (let h = 0; h < grid.length; h++) {
    const row = grid[h]!
    for (let a = 0; a < row.length; a++) if (event(h, a)) total += row[a]!
  }
  return total
}

export function outcomes(grid: Grid): [number, number, number] {
  return [probability(grid, (h, a) => h > a), probability(grid, (h, a) => h === a), probability(grid, (h, a) => h < a)]
}

/** Finds the goal means whose scoreline grid best reproduces a fair 1X2 and total-goals price. */
export function impliedGoalMeans(
  fair: readonly [number, number, number],
  total: { line: number; over: number } | null,
): { home: number; away: number } {
  let best = { home: 1.45, away: 1.15, err: Infinity }
  let step = 0.3
  let centre = { home: 1.9, away: 1.6 }
  let radius = 6
  for (let round = 0; round < 5; round++) {
    for (let i = -radius; i <= radius; i++) {
      for (let j = -radius; j <= radius; j++) {
        const home = centre.home + i * step
        const away = centre.away + j * step
        if (home < 0.1 || away < 0.1) continue
        const grid = scoreGrid(home, away)
        const [ph, pd, pa] = outcomes(grid)
        let err = (ph - fair[0]) ** 2 + (pd - fair[1]) ** 2 + (pa - fair[2]) ** 2
        if (total) err += 2 * (probability(grid, (h, a) => h + a > total.line) - total.over) ** 2
        if (err < best.err) best = { home, away, err }
      }
    }
    centre = best
    step /= 3
    radius = 3
  }
  return { home: best.home, away: best.away }
}
