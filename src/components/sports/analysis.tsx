import { pct } from '@/lib/format'
import type { OtherSport } from '@/lib/sports/config'
import { priceOf } from '@/lib/sports/price'
import type { SavedGame, SportCombo } from '@/lib/sports/types'
import { Odds } from '../odds'
import { Chance, Panel, Stat, cx } from '../ui'
import { Absences, Fives, NewsSource } from './fives'
import { surfaceName } from './game-card'
import { Emblem, PickInfo } from './parts'
import { RiskSections } from './risk'

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`

const Result = ({ won, title }: { won: boolean; title?: string }) => <span title={title} className={cx('grid size-6 place-items-center rounded text-xs font-bold text-surface', won ? 'bg-pos' : 'bg-neg')}>{won ? 'W' : 'L'}</span>

/** One bar shared by the two sides. */
function Versus({ p, names, label }: { p: number; names: [string, string]; label: string }) {
  return (
    <div>
      <p className="mb-1 text-xs text-mute">{label}</p>
      <div className="num flex h-9 gap-0.5 overflow-hidden rounded-lg text-sm font-semibold" role="img" aria-label={`${names[0]} ${pct(p, 0)}, ${names[1]} ${pct(1 - p, 0)}`}>
        <span className="flex min-w-fit items-center bg-accent px-2.5 text-surface" style={{ flex: `${p} 1 0` }}>{pct(p, 0)}</span>
        <span className="flex min-w-fit items-center justify-end bg-raised px-2.5" style={{ flex: `${1 - p} 1 0` }}>{pct(1 - p, 0)}</span>
      </div>
    </div>
  )
}

function NbaFacts({ game }: { game: SavedGame }) {
  const f = game.facts.nba!
  return (
    <>
      <div className="grid gap-5 md:grid-cols-2">
        {([0, 1] as const).map((i) => {
          const team = i ? game.away : game.home
          return (
            <Panel key={team.id} title={team.name}>
              <div className="grid grid-cols-3 gap-3">
                <Stat label="This season" value={f.record[i].join('–')} note="won–lost" />
                <Stat label="In the NBA" value={f.position[i] ? ordinal(f.position[i]) : '–'} note="of 30 teams" />
                <Stat label="Rest" value={f.backToBack[i] ? 'Tired' : 'Rested'} note={f.backToBack[i] ? 'second game in two nights' : 'no game the night before'} tone={f.backToBack[i] ? 'warn' : 'plain'} />
              </div>
              <p className="mt-4 mb-1.5 text-xs text-mute">Last {f.form[i].length} games, newest last</p>
              <div className="flex flex-wrap gap-1">{f.form[i].map((g) => <Result key={g.date} won={g.score[0] > g.score[1]} title={`${g.date} ${g.home ? 'vs' : 'at'} ${g.opponent} ${g.score.join('–')}`} />)}</div>
              <ul className="mt-2 text-sm">{f.form[i].slice(-3).toReversed().map((g) => <li key={g.date} className="flex justify-between gap-3 border-t border-line py-1.5"><span>{g.home ? 'vs' : 'at'} {g.opponent}</span><span className="num">{g.score.join('–')}</span></li>)}</ul>
              <p className="mt-3 mb-1.5 text-xs text-mute">Missing players</p>
              <Absences game={game} side={i} />
            </Panel>
          )
        })}
      </div>
      <NewsSource game={game} />
      <Panel title="Likely lineups" className="mt-5"><Fives game={game} /></Panel>
    </>
  )
}

function TennisFacts({ game }: { game: SavedGame }) {
  const f = game.facts.tennis!
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {([0, 1] as const).map((i) => {
        const player = i ? game.away : game.home
        return (
          <Panel key={player.id} title={player.name}>
            <div className="grid grid-cols-3 gap-3">
              <Stat label="World rank" value={player.rank ? `#${player.rank}` : '–'} />
              <Stat label={`On ${surfaceName(f.surface).toLowerCase()}`} value={f.rating[i]} note="our rating, 1500 is a newcomer" />
              <Stat label="Beat the other" value={f.h2h ? f.h2h[i] : '–'} note={f.h2h ? 'earlier meetings' : 'not known'} />
            </div>
            <p className="mt-4 mb-1.5 text-xs text-mute">{f.form[i] ? `Last ${f.form[i].length} matches, newest last` : 'No recent matches on record'}</p>
            <div className="flex flex-wrap gap-1">{[...f.form[i]].map((r, k) => <Result key={k} won={r === 'W'} />)}</div>
          </Panel>
        )
      })}
    </div>
  )
}

/** Everything behind the picks of one game. */
export function GameAnalysis({ sport, game, combos, open }: { sport: OtherSport; game: SavedGame; combos: SportCombo[]; open: boolean }) {
  const win = [...game.card, ...game.more].find((c) => c.id === 'win:0' || c.id === 'win:1')
  const p = win ? (win.id === 'win:0' ? win.p : 1 - win.p) : (game.market ?? game.own)
  const names: [string, string] = [game.home.short, game.away.short]
  const events = [...Map.groupBy(game.more, (m) => m.event)]
  return (
    <div className="space-y-5">
      <Panel title="Who wins">
        <div className="mb-3 flex items-center justify-between gap-3 font-display text-lg font-bold">
          {[game.home, game.away].map((s, i) => <span key={s.id} className={cx('flex items-center gap-2', i === 1 && 'flex-row-reverse text-right')}><Emblem sport={sport} side={s} className="h-9" />{s.short}</span>)}
        </div>
        <div className="space-y-3">
          <Versus p={p} names={names} label="Our chance" />
          {game.market !== null && <Versus p={game.market} names={names} label="The bookmakers’ odds, without their margin" />}
          <Versus p={game.own} names={names} label="Our own ratings alone" />
        </div>
        <p className="mt-3 text-sm text-mute">{game.market === null ? 'We have no odds for this game yet, so our ratings decide.' : sport === 'nba' ? 'The odds count for most of our chance, because they know about late news.' : 'Where there are odds we follow them. On past matches our ratings added nothing to them.'}</p>
      </Panel>
      {sport === 'nba' ? <NbaFacts game={game} /> : <TennisFacts game={game} />}
      {events.length > 0 && (
        <Panel title="More bets for this game" note="These did not make the card. The percentage is our chance.">
          <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
            {events.map(([event, picks]) => (
              <section key={event} className="min-w-0">
                <h3 className="mb-1 font-sans text-xs font-medium text-mute">{event}</h3>
                <ul className="divide-y divide-line border-y border-line text-sm">{picks.map((x) => <li key={x.id} className="flex min-h-9 items-center gap-1 py-1"><span className="min-w-0 font-medium">{x.label}</span><PickInfo pick={x} game={game} /><span className="ml-auto" /><Chance p={x.p} /><Odds price={priceOf(x)} className="w-12 text-right font-semibold" /></li>)}</ul>
              </section>
            ))}
          </div>
        </Panel>
      )}
      {open && <RiskSections sport={sport} games={[game]} combos={combos.filter((c) => c.title === null)} single />}
    </div>
  )
}
