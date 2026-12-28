/** Plain words for picks made of two parts, such as "Leeds or over 2.5 goals". */
const JOIN: Record<string, 'or' | 'and'> = { mix: 'or', resultGoals: 'and', resultBtts: 'and', dcGoals: 'and', dcBtts: 'and', goalsBtts: 'and' }

function goals(side: string, line: number): string {
  const n = side === 'over' ? Math.ceil(line) : Math.floor(line)
  if (side === 'over') return `there are ${n} or more goals`
  return n === 1 ? 'there is 1 goal or none' : `there are ${n} goals or fewer`
}

function part(text: string): string {
  const total = /^(?:Goals )?(over|under) ([\d.]+)(?: goals)?$/.exec(text)
  if (total) return goals(total[1]!, Number(total[2]))
  if (text === 'GG') return 'both teams score'
  if (text === 'NG' || text === 'any clean sheet') return 'at least one team does not score'
  if (text === 'Draw') return 'the match is a draw'
  if (text.endsWith(' or draw')) return `${text.slice(0, -8)} win or draw`
  if (text.includes(' or ')) return 'there is a winner (no draw)'
  return `${text.replace(/ win$/, '')} win`
}

/** What a two-part pick needs. Null for a pick with only one part. */
export function meaning(id: string, label: string): string | null {
  const join = JOIN[id.slice(0, id.indexOf(':'))]
  if (!join) return null
  const word = join === 'or' ? ' or ' : ' & '
  const at = label.lastIndexOf(word)
  if (at < 0) return null
  const [a, b] = [part(label.slice(0, at)), part(label.slice(at + word.length))]
  return join === 'or' ? `Right if at least one happens: ${a}, or ${b}.` : `Right only if both happen: ${a}, and ${b}.`
}
