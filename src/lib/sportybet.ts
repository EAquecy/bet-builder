/**
 * Where to find each pick on SportyBet. Tabs and names come from pages a user captured in December 2026.
 * The user confirmed that the rest are in the Bet Builder too. Their tab is not known, so those point to All, which lists everything.
 */
import { PLAYER_LINES } from './data/public/players'

export interface Location {
  /** Steps from the match page to the option. */
  path: string[]
  note?: string
}

const LINE = /([ou])([\d.]+)$/
const builder = (tab: string, market: string, option: string): Location => ({ path: ['Bet Builder', tab, market, option] })
const full = (market: string, option: string): Location => ({ path: ['Bet Builder', 'All', market, option] })

/** What it takes to pass each line, in cards. */
const POINTS: Record<string, string> = {
  25.5: 'Three yellows pass 25.5, or a red and one yellow. ', 35.5: 'Four yellows pass 35.5, or a red and two yellows. ', 45.5: 'Five yellows pass 45.5, or a red and three yellows. ',
  55.5: 'Six yellows pass 55.5, or a red and four yellows. ', 65.5: 'Seven yellows pass 65.5, or a red and five yellows. ',
}

const PLAYER_MARKETS: Record<(typeof PLAYER_LINES)[number]['key'], [tab: string, market: string]> = {
  goals: ['Players', 'Player goals (incl. overtime)'], involved: ['Players', 'To Score or/and Assist'], assists: ['Players', 'Player assists (incl. Overtime)'], shots: ['Players', 'Player shots (incl. overtime)'],
  onTarget: ['Players', 'Player shots on goal (incl. overtime)'], fouls: ['Players', 'Player Fouls'], cards: ['Bookings', 'Player to be carded (incl. overtime)'],
}

/** Null when no matching market was seen. `id` is a leg id or a player pick's id. */
export function onSportyBet(id: string, home: string, away: string): Location | null {
  const [group, rest] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)]
  const names = { home: `Home (${home})`, away: `Away (${away})` }
  const line = LINE.exec(rest)
  const total = line ? `${line[1] === 'o' ? 'Over' : 'Under'} ${line[2]}` : ''
  /** The side a pick is about, from ids that start with "home", "away" or the club's name. */
  const side = rest.startsWith('home') || rest.startsWith(home) ? 'home' : rest.startsWith('away') || rest.startsWith(away) ? 'away' : null
  const Side = side === 'home' ? 'Home' : 'Away'
  const club = side === 'home' ? home : away
  const sideOption = side ? names[side] : 'Draw'
  const spread = `${Side} ${/\d$/.test(rest) && !rest.includes('-') ? '+' : '-'}${/[\d.]+$/.exec(rest)?.[0]}`
  const yes = rest.endsWith('no') ? 'No' : 'Yes'
  const result = (label: string): [market: string, option: string] =>
    label === `${home} or draw` ? ['Double Chance', 'Home or Draw'] : label === `${away} or draw` ? ['Double Chance', 'Draw or Away'] : label === `${home} or ${away}` ? ['Double Chance', 'Home or Away'] : ['1X2', sideOption]
  const half = group.startsWith('half1') ? '1st Half' : '2nd Half'

  switch (group) {
    case 'player': {
      const [, name, lineId = 'goals1'] = rest.split(':')
      const found = PLAYER_LINES.find((l) => l.id === lineId)
      if (!found) return null
      const [tab, market] = PLAYER_MARKETS[found.key]
      return builder(tab, market, `${name}, ${found.key === 'involved' ? 'Score OR Assist' : `${found.from}+`}`)
    }
    case 'result': return builder('Main', ...result(rest))
    case 'dnb': return full('Draw No Bet', sideOption)
    case 'handicap': return builder('Main', 'Asian Handicap', spread)
    case 'correct': return builder('Main', 'Correct Score', rest)
    case 'margin': return { ...full('Winning Margin', `${sideOption} by ${rest.endsWith('3') ? '3 or more' : rest.at(-1)}`), note: 'We have not seen how SportyBet words the options.' }
    case 'firstGoal': return builder('Main', '1st Goal', rest === 'none' ? 'None' : sideOption)
    case 'lastGoal': return builder('Main', 'Last Goal', sideOption)
    case 'lead':
      if (rest.endsWith('1')) return builder('Main', '1X2 - 1UP', sideOption)
      if (rest.endsWith('2up')) return builder('Main', '1X2 - 2UP', sideOption)
      return full(`${rest === 'any2' ? 'Any' : Side} Team to lead by 2 Goals at any time`, 'Yes')
    case 'goals': return builder('Main', 'Over/Under', total)
    case 'range': return builder('Goals', 'Multigoals', rest)
    case 'btts': return builder('Main', 'GG/NG', yes)
    case 'btts2': return builder('Main', 'GG/NG 2+', yes)
    case 'homeGoals': case 'awayGoals': return builder('Goals', `${club} Over/Under`, total)
    case 'homeRange': return builder('Goals', 'Home Multigoals', rest)
    case 'awayRange': return builder('Goals', 'Away Multigoals', rest)
    case 'nil': return rest.endsWith('Clean') ? builder('Goals', `${Side} Team Clean Sheet`, 'Yes') : full(`${Side} Team to Win to Nil`, 'Yes')
    case 'parity': return full('Odd/Even', rest === 'odd' ? 'Odd' : 'Even')
    case 'half1': case 'half2': {
      const [market, option] = result(rest)
      return builder('Half', `${half} - ${market}`, option)
    }
    case 'half1Goals': return builder('Half', '1st Half - Over/Under', total)
    case 'half2Goals': return builder('Goals', '2nd Half - Over/Under', total)
    case 'half1Team': case 'half2Team': {
      const team = rest.includes(`: ${home} goals`) ? home : away
      return builder('Goals', `${group === 'half1Team' ? '1st half' : '2nd Half'} - ${team} Over/Under`, total)
    }
    case 'half1Range': case 'half2Range': return builder('Goals', `${half} - Multigoals`, rest)
    case 'half1Handicap': case 'half2Handicap': return builder('Half', `${half} - Asian Handicap`, spread)
    case 'half1First': return builder('Half', '1st Half - 1st Goal', sideOption)
    case 'half2First': return builder('Goals', '2nd Half - 1st Goal', sideOption)
    case 'half1Correct': return builder('Half', '1st Half - Correct Score', rest)
    case 'half1Btts': case 'half2Btts': return builder('Goals', `${half} - GG/NG`, yes)
    case 'halves': return builder('Half', 'Highest Scoring Half', { 1: '1st half', 2: '2nd half', x: 'Equal' }[rest] ?? '')
    case 'teamHalves': return builder('Half', `${Side} Team Highest Scoring Half`, { 1: '1st half', 2: '2nd half', x: 'Equal' }[rest.at(-1)!] ?? '')
    case 'both':
      if (rest === 'over' || rest === 'under') return builder('Goals', `Both Halves ${rest === 'over' ? 'Over' : 'Under'} 1.5`, 'Yes')
      return side ? builder('Goals', `${Side} Team to Score In Both Halves`, 'Yes') : full('Goal in Both Halves', yes)
    case 'either': return builder('Half', `${Side} Team to Win ${rest.endsWith('Both') ? 'Both Halves' : 'Either Half'}`, 'Yes')
    case 'htft': {
      const words = ['Home', 'Draw', 'Away']
      return builder('Main', 'Half Time/Full Time', `${words[Number(rest[0])]}/${words[Number(rest[1])]}`)
    }
    case 'resultGoals': case 'dcGoals': {
      const [market, option] = result(rest.replace(LINE, ''))
      return full(`${market} & Over/Under ${line![2]}`, `${option}, ${total}`)
    }
    case 'resultBtts': case 'dcBtts': {
      const [market, option] = result(rest.slice(0, -2))
      return full(`${market} & GG/NG`, `${option}, ${rest.endsWith('gg') ? 'Yes' : 'No'}`)
    }
    case 'goalsBtts': return full('Over/Under & GG/NG', `${rest.startsWith('over') ? 'Over' : 'Under'} 2.5, ${rest.endsWith('gg') ? 'Yes' : 'No'}`)
    case 'mix': {
      if (rest === 'ggo') return full('GG or Over 2.5 Goals', 'Yes')
      const what = rest.slice((side ? club : 'Draw').length)
      const goals = what === 'o' || what === 'u'
      const who = side === 'home' ? 'Home Team' : side === 'away' ? (goals ? 'Away' : 'Away Team') : 'Draw'
      return full(`${who} or ${{ gg: 'GG', o: 'Over 2.5', u: 'Under 2.5', cs: 'Any Clean Sheet' }[what]}`, 'Yes')
    }
    case 'corners': return builder('Corners', 'Corners - Over/Under', total)
    case 'homeCorners': case 'awayCorners': return full(`${Side} Team Total Corners`, total)
    case 'cornerResult': return builder('Corners', 'Corners - 1X2', sideOption)
    case 'cornerHandicap': return builder('Corners', 'Corner Handicap', spread)
    case 'cornerRange': return builder('Corners', 'Corner Range', rest === '12' ? '12+' : rest)
    case 'cards': return builder('Bookings', 'Bookings - Over/Under', total)
    case 'points': return { ...builder('Bookings', 'Booking Points-Over/Under', total), note: `A yellow card is 10 points and a red is 25. ${POINTS[line![2]!] ?? ''}A second yellow that leads to a red is not counted.` }
    case 'cardResult': return builder('Bookings', 'Bookings 1X2', sideOption)
    case 'reds': return builder('Bookings', 'Sending Off', yes)
    case 'saves':
      // SportyBet was only seen to offer saves for one goalkeeper, counted from a number upward.
      return side && line?.[1] === 'o' ? { ...full('Player Saves', `${club}’s goalkeeper, ${Math.ceil(Number(line[2]))}+`), note: 'This counts one goalkeeper, so it differs if the keeper is replaced.' } : null
    case 'fouls': return { path: ['Markets', 'All', ...(line ? ['Fouls Over/Under', total] : ['Fouls 1X2', sideOption])], note: 'Not in the Bet Builder, which has fouls for players only.' }
    case 'shots': case 'shotsOnTarget': case 'offsides': {
      const what = { shots: 'Shots', shotsOnTarget: 'Shots on Target', offsides: 'Offsides' }[group]
      return line ? full(`${side ? `${Side} Team ` : ''}${what} Over/Under`, total) : full(`${what} 1X2`, sideOption)
    }
    default: return null
  }
}
