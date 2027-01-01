import type { Match } from '@/lib/data/types'
import { Panel, cx, td, th } from '../ui'

const ROWS = [['yellows', 'Yellow cards a match', 1], ['reds', 'Red cards a match', 2], ['fouls', 'Fouls a match', 1]] as const

/** What the record did to our bookings, in whole percent. */
function effect(strictness: number): string {
  const change = Math.round((strictness - 1) * 100)
  return change === 0 ? 'This referee shows about as many cards as usual, so our booking picks stay as they were.'
    : `So we expect ${Math.abs(change)}% ${change > 0 ? 'more' : 'fewer'} bookings in this match than the teams’ own figures suggest.`
}

export function RefereeTab({ match }: { match: Match }) {
  const { referee } = match
  if (!referee) return <Panel title="Referee"><p className="text-sm text-mute">{match.league === 'cymru' ? 'None of our sources names the referees in this league.' : 'Our source has not named the referee, so our booking picks go by the two teams only.'}</p></Panel>
  const { name, record } = referee
  if (!record) return <Panel title={name}><p className="text-sm text-mute">We have no earlier league matches for this referee, so our booking picks go by the two teams only.</p></Panel>
  return (
    <Panel title={name} note={`From ${record.matches} league ${record.matches === 1 ? 'match' : 'matches'} since the start of last season.`}>
      <table className="w-full table-fixed text-sm">
        <thead className="border-b border-line">
          <tr><th className={cx(th, 'w-1/2 pl-0')}><span className="sr-only">Figure</span></th><th className={cx(th, 'text-right whitespace-normal')}>This referee</th><th className={cx(th, 'text-right whitespace-normal')}>Usual</th></tr>
        </thead>
        <tbody className="divide-y divide-line">
          {ROWS.map(([key, label, digits]) => <tr key={key}><td className={cx(td, 'pl-0')}>{label}</td><td className={cx(td, 'num text-right font-semibold')}>{record.own[key].toFixed(digits)}</td><td className={cx(td, 'num text-right text-mute')}>{record.usual[key].toFixed(digits)}</td></tr>)}
        </tbody>
      </table>
      <p className="mt-4 text-sm">{effect(record.strictness)}</p>
      <p className="mt-1 text-sm text-mute">Player fouls and player cards do not change: on past matches, knowing the referee did not clearly improve those.</p>
    </Panel>
  )
}
