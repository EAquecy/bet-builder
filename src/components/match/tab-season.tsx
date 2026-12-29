import type { Match, RecentMatch } from '@/lib/data/types'
import { pct, shortDate } from '@/lib/format'
import { seasonOf, type Season } from '@/lib/model/season'
import { Panel, cx, td, th } from '../ui'

const share = (happened: (m: RecentMatch) => boolean) => (s: Season) => { const x = s.share(happened); return x === null ? null : pct(x, 0) }
const average = (get: (m: RecentMatch) => readonly [number, number] | null | undefined, i: 0 | 1 = 0, digits = 1) => (s: Season) => s.mean(get)?.[i].toFixed(digits) ?? null
const line = ({ won, drawn, lost }: Pick<Season, 'won' | 'drawn' | 'lost'>) => `${won}-${drawn}-${lost}`
const total = (m: RecentMatch) => m.ft[0] + m.ft[1]

type Row = [label: string, value: (s: Season, home: boolean) => string | null]
const SECTIONS: { title: string; rows: Row[] }[] = [
  { title: 'Results', rows: [
    ['Won-drawn-lost', (s) => line(s)],
    ['At home (left) and away (right)', (s, home) => line(s.venue(home))],
    ['Points a match', (s) => (s.played ? ((s.won * 3 + s.drawn) / s.played).toFixed(2) : null)],
  ] },
  { title: 'Goals', rows: [
    ['Scored a match', average((m) => m.ft, 0, 2)],
    ['Conceded a match', average((m) => m.ft, 1, 2)],
    ['Expected goals (xG) a match', average((m) => m.xg, 0, 2)],
    ['Scored at least one', share((m) => m.ft[0] > 0)],
    ['Conceded none', share((m) => m.ft[1] === 0)],
    ['Over 1.5 goals', share((m) => total(m) > 1)],
    ['Over 2.5 goals', share((m) => total(m) > 2)],
    ['Both teams scored', share((m) => m.ft[0] > 0 && m.ft[1] > 0)],
  ] },
  { title: 'Averages a match', rows: [
    ['Corners', average((m) => m.stats.corners)],
    ['Corners against', average((m) => m.stats.corners, 1)],
    ['Shots', average((m) => m.stats.shots)],
    ['Shots on target', average((m) => m.stats.shotsOnTarget)],
    ['Bookings (a red counts as two)', average((m) => m.stats.cards)],
    ['Fouls', average((m) => m.stats.fouls)],
    ['Offsides', average((m) => m.stats.offsides)],
  ] },
]

const RESULT = { W: 'bg-pos text-white', D: 'bg-raised text-ink', L: 'bg-neg text-white' }
const resultOf = (m: RecentMatch) => (m.ft[0] > m.ft[1] ? 'W' : m.ft[0] < m.ft[1] ? 'L' : 'D')
const Chip = ({ m }: { m: RecentMatch }) => <span className={cx('grid size-6 shrink-0 place-items-center rounded text-xs font-bold', RESULT[resultOf(m)])}>{resultOf(m)}</span>

export function SeasonTab({ match }: { match: Match }) {
  const teams = [match.home, match.away].map((t, i) => ({ name: t.short, home: i === 0, season: seasonOf(t.recent ?? []) }))
  const europe = teams.some((t) => t.season.matches.some((m) => m.competition))
  if (!teams.some((t) => t.season.played)) return <Panel><p className="text-sm text-mute">No results for these teams this season yet.</p></Panel>
  return (
    <div className="space-y-5">
      <Panel title={europe ? 'League and European matches this season' : 'Every league match this season'} note={match.league === 'cymru' ? 'The free results for this league leave out the first six rounds.' : undefined}>
        <table className="w-full table-fixed text-sm">
          <thead className="border-b border-line">
            <tr><th className={cx(th, 'w-1/2 pl-0')}><span className="sr-only">Figure</span></th>{teams.map((t) => <th key={t.name} className={cx(th, 'text-right whitespace-normal')}><span className="block text-sm font-semibold text-ink">{t.name}</span>{t.season.played} played</th>)}</tr>
          </thead>
          {SECTIONS.map(({ title, rows }) => {
            const shown = rows.map(([label, value]) => ({ label, values: teams.map((t) => value(t.season, t.home)) })).filter((r) => r.values.some((v) => v !== null))
            return shown.length > 0 && (
              <tbody key={title} className="divide-y divide-line border-b border-line last:border-0">
                <tr><th scope="colgroup" colSpan={3} className="pt-4 pb-1.5 text-left font-display text-lg font-bold">{title}</th></tr>
                {shown.map((r) => <tr key={r.label}><td className={cx(td, 'pl-0')}>{r.label}</td>{r.values.map((v, i) => <td key={i} className={cx(td, 'num text-right font-semibold')}>{v ?? '–'}</td>)}</tr>)}
              </tbody>
            )
          })}
        </table>
      </Panel>
      <div className="grid items-start gap-5 md:grid-cols-2">
        {teams.map(({ name, season }) => {
          const latest = [...season.matches].reverse()
          return (
            <Panel key={name} title={name} action={<span className="flex gap-1" aria-label="Last five results, newest first">{latest.slice(0, 5).map((m) => <Chip key={m.date} m={m} />)}</span>}>
              <details>
                <summary className="text-sm font-medium text-pos">All {season.played} results</summary>
                <ul className="mt-2 divide-y divide-line text-sm">
                  {latest.map((m) => (
                    <li key={m.date} className="flex items-center gap-3 py-1.5">
                      <Chip m={m} /><span className="min-w-0 flex-1 truncate">{m.opponent} <span className="text-mute">({m.home ? 'home' : 'away'})</span>{m.competition && <span className="block truncate text-xs text-mute">{m.competition}</span>}</span>
                      <span className="num font-semibold">{m.ft[0]}:{m.ft[1]}</span><span className="num w-14 text-right text-xs text-mute">{shortDate(m.date)}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </Panel>
          )
        })}
      </div>
    </div>
  )
}
