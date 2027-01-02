// Tests whether a side does worse than expected when a harder match follows within days.
// Run: npx tsx scripts/backtest-next.ts <folder>
// The folder holds files from football-data.co.uk/mmz4281/<season>/<division>.csv saved as <season>-<division>.csv, from 1617 to 2627, and
// openfootball's uefa.cl.json files as <2016-17>-uefa.cl.json where they exist.
import { existsSync, readFileSync } from 'node:fs'
import type { LeagueId } from '../src/lib/data/types'
import { clubName, isKnownClub } from '../src/lib/data/public/clubs'
import { impliedGoalMeans } from '../src/lib/model/distributions'
import { devigPower } from '../src/lib/quant/odds'

const folder = process.argv[2]!
const SEASONS = ['1617', '1718', '1819', '1920', '2021', '2122', '2223', '2324', '2425', '2526', '2627']
const DIVISIONS: Record<string, LeagueId> = { E0: 'epl', E1: 'championship', SP1: 'laliga', P1: 'ligaportugal', D1: 'bundesliga', I1: 'seriea', F1: 'ligue1', N1: 'eredivisie', SC0: 'scotland', T1: 'superlig' }
const DAY = 86_400_000
type Three = [number, number, number]
interface Row { season: string; date: string; home: string; away: string; ft: [number, number]; h2h: Three; total: [number, number] }

function load(season: string, division: string): Row[] {
  const [head, ...rows] = readFileSync(`${folder}/${season}-${division}.csv`, 'latin1').replace(/^\W+/, '').split(/\r?\n/).map((r) => r.split(','))
  return rows.flatMap((row): Row[] => {
    const get = (k: string) => row[head!.indexOf(k)]
    if (!get('HomeTeam') || !get('FTHG')) return []
    const [d, m, y] = get('Date')!.split('/')
    const price = (...keys: string[]) => Number(keys.map(get).find(Boolean) ?? NaN)
    const name = (n: string) => (isKnownClub(DIVISIONS[division]!, n) ? clubName(DIVISIONS[division]!, n) : n)
    return [{
      season, date: `${y!.length === 2 ? `20${y}` : y}-${m}-${d}`, home: name(get('HomeTeam')!), away: name(get('AwayTeam')!), ft: [price('FTHG'), price('FTAG')],
      h2h: [price('AvgH', 'BbAvH'), price('AvgD', 'BbAvD'), price('AvgA', 'BbAvA')], total: [price('Avg>2.5', 'BbAv>2.5'), price('Avg<2.5', 'BbAv<2.5')],
    }]
  }).sort((a, b) => a.date.localeCompare(b.date))
}

const teamsOf = (rows: readonly Row[]) => new Set(rows.flatMap((m) => [m.home, m.away]))
interface Side { season: string; teams: number; played: number; pos: number; oppPos: number; nextPos: number | null; nextGap: number | null; rest: number | null; europeGap: number | null; f: number; a: number; odds: [number, number]; win: number }
const out: Side[] = []
for (const [division, league] of Object.entries(DIVISIONS)) {
  const all = SEASONS.flatMap((s) => load(s, division))
  for (const [i, season] of SEASONS.entries()) {
    if (!i) continue
    const target = all.filter((m) => m.season === season)
    const file = `${folder}/20${season.slice(0, 2)}-${season.slice(2)}-uefa.cl.json`
    const text = existsSync(file) ? readFileSync(file, 'utf8') : ''
    const europe: { date: string; team: string }[] | null = text.startsWith('{') ? (JSON.parse(text) as { matches: { date: string; team1: string; team2: string }[] }).matches
      .flatMap((m) => [m.team1, m.team2].map((t) => t.replace(/ \([A-Z]{3}\)$/, '')).filter((t) => isKnownClub(league, t)).map((t) => ({ date: m.date, team: clubName(league, t) }))) : null
    for (const m of target) {
      const before = target.filter((x) => x.date < m.date)
      const table = new Map([...teamsOf(target)].map((t) => [t, { n: 0, pts: 0, gd: 0 }]))
      for (const x of before) for (const [t, f, a] of [[x.home, ...x.ft], [x.away, x.ft[1], x.ft[0]]] as [string, number, number][]) { const e = table.get(t)!; e.n++; e.pts += f > a ? 3 : f === a ? 1 : 0; e.gd += f - a }
      const order = [...table].sort((x, y) => y[1].pts - x[1].pts || y[1].gd - x[1].gd).map(([t]) => t)
      const priced = [...m.h2h, ...m.total].every((x) => x > 1)
      const odds = priced ? impliedGoalMeans(devigPower(m.h2h).p as Three, { line: 2.5, over: devigPower(m.total).p[0]! }) : null
      for (const side of [0, 1] as const) {
        const [t, o] = side ? [m.away, m.home] : [m.home, m.away]
        const has = (x: Row) => x.home === t || x.away === t
        const next = target.find((x) => x.date > m.date && has(x))
        const last = target.filter((x) => x.date < m.date && has(x)).at(-1)
        const nextOpp = next && (next.home === t ? next.away : next.home)
        const gap = (d: string | undefined) => (d ? Math.round((Date.parse(d) - Date.parse(m.date)) / DAY) : null)
        const eu = europe?.filter((e) => e.team === t && e.date > m.date).map((e) => gap(e.date)!).sort((x, y) => x - y)[0] ?? null
        if (!odds) continue
        out.push({
          season, teams: order.length, played: table.get(t)!.n, pos: order.indexOf(t) + 1, oppPos: order.indexOf(o) + 1, nextPos: nextOpp ? order.indexOf(nextOpp) + 1 : null, nextGap: gap(next?.date),
          rest: last ? -gap(last.date)! : null, europeGap: eu, f: m.ft[side], a: m.ft[1 - side]!, odds: side ? [odds.away, odds.home] : [odds.home, odds.away], win: devigPower(m.h2h).p[side ? 2 : 0]!,
        })
      }
    }
  }
}

const settled = out.filter((r) => r.played >= 8 && r.nextGap !== null)
const quarter = (r: Side) => Math.round(r.teams / 4)
const uneven = (r: Side) => r.pos <= quarter(r) && r.oppPos > r.teams - quarter(r)
const bigNext = (r: Side) => r.nextGap! <= 4 && r.nextPos! <= quarter(r)
const groups: [string, (r: Side) => boolean][] = [
  ['Top v bottom, top side next within 4 days', (r) => uneven(r) && bigNext(r)], ['Top v bottom, other', (r) => uneven(r) && !bigNext(r)],
  ['Favorite, top side next within 4 days', (r) => r.win >= 0.5 && bigNext(r)], ['Favorite, other', (r) => r.win >= 0.5 && !bigNext(r)],
  ['Champions League within 4 days', (r) => r.europeGap !== null && r.europeGap <= 4], ['Rest of 3 days or less', (r) => r.rest !== null && r.rest <= 3],
]
for (const [title, seasons] of [['2017-18 to 2022-23', SEASONS.slice(1, 7)], ['2023-24 to 2026-27', SEASONS.slice(7)], ['All', SEASONS]] as const) {
  console.log(`\n${title}\n${''.padEnd(44)}count  win expected  won   goals expected  scored   against expected  conceded`)
  for (const [name, test] of groups) {
    const rows = settled.filter((r) => seasons.includes(r.season) && test(r))
    const mean = (f: (r: Side) => number) => rows.reduce((x, r) => x + f(r), 0) / rows.length
    console.log(name.padEnd(44), String(rows.length).padStart(4), ...[mean((r) => r.win), mean((r) => Number(r.f > r.a)), mean((r) => r.odds[0]), mean((r) => r.f), mean((r) => r.odds[1]), mean((r) => r.a)].map((x) => x.toFixed(3).padStart(10)))
  }
}
