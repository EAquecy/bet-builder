/**
 * Tests how the app learns, on picks from scripts/replay.ts. Each day it knows only the results of earlier days.
 * Run: npx tsx --conditions=react-server scripts/backtest-learning.ts <folder with *.jsonl>
 * With `--save`, it writes data/practice.json from the matches before our own saved picks begin.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { adjust, eventOf, kindOf, lessonFrom, type Counted, type Lessons } from '../src/lib/model/learn'

interface Row { date: string; match: string; home: string; away: string; id: string; p: number; hit: 0 | 1 }
const folder = process.argv[2]!
const rows = readdirSync(folder).filter((f) => f.endsWith('.jsonl')).flatMap((f) => readFileSync(`${folder}/${f}`, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Row))
const days = [...Map.groupBy(rows, (r) => r.date)].sort((a, b) => a[0].localeCompare(b[0]))
const loss = (p: number, hit: number) => -Math.log(hit ? p : 1 - p)

if (process.argv.includes('--save')) {
  /** Our own picks start here, and no match may count twice. */
  const before = process.argv[process.argv.indexOf('--save') + 1] ?? '2026-12-26'
  const old = rows.filter((r) => r.date < before)
  const kinds = [...Map.groupBy(old, (r) => kindOf(r.id, r.home, r.away))].sort((a, b) => a[0].localeCompare(b[0])).map(([k, own]) =>
    [k, [...Map.groupBy(own, (r) => Math.round(r.p * 100) / 100)].sort((a, b) => a[0] - b[0]).map(([p, xs]): Counted => [p, xs.length, xs.filter((x) => x.hit).length])] as const)
  const matches = new Set(old.map((r) => r.date + r.match)).size
  writeFileSync('data/practice.json', `{ "before": "${before}", "matches": ${matches}, "kinds": {\n${kinds.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n} }\n`)
  console.log(`Saved ${old.length} practice picks from ${matches} matches.`)
  process.exit()
}

for (const [name, of] of [['event', (r: Row) => eventOf(r.id, r.home, r.away)], ['event and side', (r: Row) => kindOf(r.id, r.home, r.away)]] as const)
  for (const doubt of [0.05, 0.1, 0.2, 0.4, 10]) {
    const seen = new Map<string, Map<number, Counted>>()
    const lessons: Lessons = {}
    const out = new Map([['2025-26', new Map<string, number>()], ['2026-27', new Map<string, number>()]])
    const total: Record<string, [number, number, number]> = { '2025-26': [0, 0, 0], '2026-27': [0, 0, 0] }
    for (const [date, today] of days) {
      const season = date < '2026-07' ? '2025-26' : '2026-27'
      for (const r of today) {
        const [before, after] = [loss(r.p, r.hit), loss(adjust(r.p, of(r), lessons), r.hit)]
        const t = total[season]!
        t[0]++; t[1] += before; t[2] += after
        const key = `${date}${r.match}`
        out.get(season)!.set(key, (out.get(season)!.get(key) ?? 0) + after - before)
      }
      const changed = new Set<string>()
      for (const r of today) {
        const own = seen.get(of(r)) ?? new Map<number, Counted>()
        const p = Math.round(r.p * 100) / 100
        const c = own.get(p) ?? [p, 0, 0]
        own.set(p, [p, c[1] + 1, c[2] + r.hit])
        seen.set(of(r), own)
        changed.add(of(r))
      }
      for (const k of changed) lessons[k] = lessonFrom([...seen.get(k)!.values()], doubt)
    }
    // Picks in one match move together, so the error is worked out per match.
    const line = Object.entries(total).map(([s, [n, a, b]]) => { const d = [...out.get(s)!.values()]; return `${s}: ${(a / n).toFixed(5)} to ${(b / n).toFixed(5)} (z ${(d.reduce((x, y) => x + y, 0) / Math.sqrt(d.reduce((x, y) => x + y * y, 0))).toFixed(1)})` })
    console.log(`${name}, doubt ${doubt}: ${line.join('; ')}`)
  }
