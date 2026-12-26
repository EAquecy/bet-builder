// Walk-forward test of every player bet on this season's matches. Only players who started are scored, because bets on absent players are void.
// Run: node scripts/backtest-players.mjs <folder of open-matchday files named <league>.players.csv [comma-separated leagues]>
import { readFile, readdir } from 'node:fs/promises'
import { PLAYER_LINES, playerChance, positionRates, regularPlayers } from '../src/lib/data/public/players.ts'
import { rateTeams } from '../src/lib/data/public/ratings.ts'

const dir = process.argv[2]
const only = process.argv[3]?.split(',')
const table = async (file) => {
  const [head, ...lines] = (await readFile(`${dir}/${file}`, 'utf8')).split(/\r?\n/).filter(Boolean)
  const names = head.split(',')
  return lines.map((l) => Object.fromEntries((l.match(/("[^"]*"|[^,]*)(,|$)/g) ?? []).map((v, i) => [names[i], v.replace(/,$/, '').replaceAll('"', '')])))
}
const kinds = Object.fromEntries(['top scorer', ...PLAYER_LINES.map((l) => l.text)].map((k) => [k, { n: 0, p: 0, hit: 0, ll: 0, bins: {} }]))
const score = (kind, p, y) => {
  const k = kinds[kind]
  k.n++; k.p += p; k.hit += y; k.ll -= Math.log(y ? p : 1 - p)
  const b = (k.bins[Math.floor(p * 10)] ??= { n: 0, p: 0, hit: 0 })
  b.n++; b.p += p; b.hit += y
}
for (const file of (await readdir(dir)).filter((f) => f.endsWith('.players.csv'))) {
  const league = file.replace('.players.csv', '')
  if (only && !only.includes(league)) continue
  const rows = (await table(file)).map((r) => ({ ...r, starter: r.starter === '1', minutes: Number(r.minutes), goals: Number(r.goals), assists: Number(r.assists), shots: Number(r.shots), onTarget: Number(r.sot), fouls: Number(r.fouls_committed), cards: Number(r.yellow) + Number(r.red) > 0 ? 1 : 0 }))
  if (!rows.length) continue
  const matches = Map.groupBy(rows, (r) => `${r.date}|${r.home}|${r.away}`)
  // The two files spell clubs differently, so results come from the player rows. Own goals are rare enough to ignore here.
  const results = [...matches.values()].map((rs) => ({ date: rs[0].date, home: rs.find((r) => r.side === 'H').team, away: rs.find((r) => r.side === 'A').team, ft: ['H', 'A'].map((s) => rs.filter((r) => r.side === s).reduce((a, r) => a + r.goals, 0)) }))
  for (const m of results) {
    const before = rows.filter((r) => r.date < m.date)
    if (new Set(before.map((r) => r.date)).size < 8) continue
    const rated = rateTeams(results, m.date)
    const ordinary = positionRates(before)
    for (const side of [0, 1]) {
      const [team, other] = side ? [m.away, m.home] : [m.home, m.away]
      const [t, o] = [rated.teams.get(team), rated.teams.get(other)]
      if (!t || !o) continue
      const venue = (side ? rated.goals.away : rated.goals.home) / ((rated.goals.home + rated.goals.away) / 2)
      const scale = venue * o.defence
      const today = rows.filter((r) => r.date === m.date && r.team === team)
      regularPlayers(before, team, ordinary).filter((p) => today.find((r) => r.name === p.name)?.starter).forEach((p, i) => {
        const r = today.find((x) => x.name === p.name)
        for (const { id, key, from, text } of PLAYER_LINES) score(text, playerChance(p, id, scale), (key === 'involved' ? r.goals + r.assists : r[key]) >= from)
        if (i === 0) score('top scorer', playerChance(p, 'goals1', scale), r.goals > 0)
      })
    }
  }
}
for (const [name, k] of Object.entries(kinds)) {
  const rate = k.hit / k.n
  const flat = -rate * Math.log(rate) - (1 - rate) * Math.log(1 - rate)
  console.log(`${name}: ${k.n} starts, predicted ${(100 * k.p / k.n).toFixed(1)}%, happened ${(100 * k.hit / k.n).toFixed(1)}%, log loss ${(k.ll / k.n).toFixed(4)} vs ${flat.toFixed(4)} for a flat guess`)
  for (const b of Object.values(k.bins)) console.log(`   ${(100 * b.p / b.n).toFixed(0)}% predicted, ${(100 * b.hit / b.n).toFixed(0)}% happened, ${b.n} starts`)
}
