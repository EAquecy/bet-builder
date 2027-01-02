'use client'

import Link from 'next/link'
import { useState } from 'react'
import { BANDS } from '@/lib/bands'
import { slateTitle } from '@/lib/data/dates'
import { TESTING, WORDS, type OtherSport } from '@/lib/sports/config'
import type { OpenDay } from '@/lib/sports/pages'
import { totalOf } from '@/lib/sports/price'
import { useApp } from '../app-state'
import { Banner } from '../banner'
import { Skeleton } from '../match/match-center'
import { FloatingTotal, type TickedGroup } from '../match/total-circle'
import { Button, Modal, Notice, Segmented, bandChip, cx } from '../ui'
import { GameAnalysis } from './analysis'
import { GameCard } from './game-card'
import { DayHeading, NoGames, vs } from './parts'
import { RiskSections } from './risk'
import { Scene } from './scene'
import { SportScanner, valueOf } from './scanner'
import { useSportDays } from './use-sport'

const NONE: string[] = []

export function SportCenter(props: { sport: OtherSport; days: OpenDay[] }) {
  const { ready } = useApp()
  return ready ? <Slate {...props} /> : <Skeleton />
}

function HowTo({ sport }: { sport: OtherSport }) {
  const { game, games } = WORDS[sport]
  return (
    <details className="mb-4 text-sm text-mute">
      <summary className="w-fit">{BANDS.map(({ band, name, from }, i) => <span key={band} className={cx('num mr-1 rounded px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap', bandChip[band])}><span className="sr-only">{name} </span>{i ? `${from}–${BANDS[i - 1]!.from - 1}%` : `${from}%+`}</span>)} chance, <span className="num font-semibold text-ink">~</span> our odds. <span className="underline">How to read a card</span></summary>
      <ul className="mt-2 max-w-prose list-disc space-y-1 pl-5">
        {sport === 'nba'
          ? <li>Each game has 12 picks. The first four are the winner, total points, one team’s points and a handicap. The rest are players, halves and quarters. Player picks assume the player takes part as usual.</li>
          : <li>Each match has 12 picks. The first four are the winner, total games, the first set and a game handicap. The rest are sets, set handicaps and each player’s games.</li>}
        <li>The percentage is the chance we give a pick, from thousands of simulated {games}. The info sign says what a pick needs.</li>
        <li>{sport === 'nba' ? 'A plus, as in “Hornets +9.5”, is a head start: they can lose by up to 9 points and it still lands. With a minus they must win by more than that.' : 'A plus, as in “+3.5 games”, is a head start: the player can win 3 games fewer than the opponent and it still lands. With a minus they must win by more than that.'}</li>
        <li>Odds with ~ are our estimate of what a bookmaker would pay. Odds without it are the best bookmaker price we found. Neither is SportyBet’s own price.</li>
        <li>Tick picks to total their odds. The circle adds up everything you ticked, across all {games}. Picks in one {game} affect each other, so the total is not just the odds multiplied.</li>
        {sport === 'nba' && <li>“Tonight” follows the NBA’s own date, so games after midnight in Europe and Africa still belong to the night before.</li>}
        <li>Live scores can be up to {sport === 'nba' ? 15 : 30} minutes old.</li>
        <li>Likely does not mean certain, or good value at the price.</li>
      </ul>
    </details>
  )
}

function Slate({ sport, days }: { sport: OtherSport; days: OpenDay[] }) {
  const { timezone } = useApp()
  const words = WORDS[sport]
  const [view, setView] = useState<'cards' | 'risk' | 'scanner'>('cards')
  const [edge, setEdge] = useState<'all' | 'ev'>('all')
  const [group, setGroup] = useState('all')
  const [rest, setRest] = useState<'all' | 'tired' | 'rested'>('all')
  const [ticked, setTicked] = useState<Record<string, string[]>>({})
  const [openId, setOpenId] = useState<number | null>(null)
  const { today, rows: all, later } = useSportDays(sport, days)
  // Finished games move to Prediction History, with their picks.
  const rows = all.filter((r) => r.state !== 'done' && r.state !== 'waiting')
  const moved = all.filter((r) => r.date === today && !rows.includes(r)).length
  const groups = [...new Set(rows.map((r) => r.game.group))]
  const valueOnly = edge === 'ev' && view !== 'risk'
  const shown = rows.filter((r) => (group === 'all' || r.game.group === group) && (!valueOnly || valueOf(r)?.good) && (rest === 'all' || (r.game.facts.nba?.backToBack.some(Boolean) ?? false) === (rest === 'tired')))
  const opened = all.find((r) => r.game.id === openId)
  const totals = rows.flatMap(({ game }): TickedGroup[] => {
    const picks = game.card.filter((c) => ticked[game.id]?.includes(c.id))
    return picks.length ? [{ key: String(game.id), title: vs(game), picks, total: picks.length === game.card.length ? game.all : totalOf(game, picks) }] : []
  })
  const combosOf = (date: string) => days.find((d) => d.date === date)?.combos ?? []
  const noOdds = rows.length > 0 && rows.every((r) => !r.game.best)
  return (
    <>
      <Banner title={`${words.today}’s ${sport === 'nba' ? 'Games' : 'Slate'}`} date={slateTitle(today)}>
        <Scene sport={sport} />
      </Banner>
      {TESTING && rows.length > 0 && <div className="mb-5"><Notice tone="warn" title="Still being tested">These are test picks. They can change a lot before {words.start}, so don’t rely on them yet.</Notice></div>}
      {noOdds && <div className="mb-5"><Notice tone="warn" title="No bookmaker odds yet">These picks rest on our own ratings alone, so trust them less. They are worked out again once the odds are in.</Notice></div>}
      {rows.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <Segmented label="View" value={view} onChange={setView} options={[{ value: 'cards', label: 'Cards' }, { value: 'risk', label: 'Risk level' }, { value: 'scanner', label: 'Scanner' }]} />
          {view !== 'risk' && <Segmented label="Prices" value={edge} onChange={setEdge} options={[{ value: 'all', label: 'All prices' }, { value: 'ev', label: 'Good value only (+EV)' }]} />}
          {sport === 'nba' && (
            <label className="flex items-center gap-2 text-sm text-mute">Rest
              <select className="field w-44 text-ink" value={rest} onChange={(e) => setRest(e.target.value as typeof rest)}><option value="all">Any</option><option value="tired">A team played last night</option><option value="rested">Both rested</option></select>
            </label>
          )}
          {groups.length > 1 && <select aria-label="Tournament" className="field w-52" value={group} onChange={(e) => setGroup(e.target.value)}><option value="all">All tournaments</option>{groups.map((g) => <option key={g}>{g}</option>)}</select>}
          <span className="num ml-auto text-sm text-mute">{shown.length} of {rows.length} {words.games}</span>
        </div>
      )}
      {moved > 0 && <p className="mb-4 text-sm text-mute">{moved} finished {moved === 1 ? `${words.game} has` : `${words.games} have`} moved to <Link href={`/${sport}/history`} className="font-semibold text-ink underline">Prediction History</Link>.</p>}
      {shown.length > 0 && view === 'cards' && <HowTo sport={sport} />}
      {[...Map.groupBy(shown, (r) => r.date)].map(([date, own]) => (
        <section key={date} className="mb-8">
          {rows.some((r) => r.date !== today) && <DayHeading sport={sport} date={date} today={today} />}
          {view === 'risk' ? <RiskSections sport={sport} games={own.filter((r) => r.state === 'before').map((r) => r.game)} combos={combosOf(date)} />
            : view === 'cards' ? (
              <div className="grid items-start gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,21.5rem),1fr))]">
                {own.map((row) => <GameCard key={row.game.id} sport={sport} row={row} tz={timezone} ticked={ticked[row.game.id] ?? NONE} onTick={(ids) => setTicked((t) => ({ ...t, [row.game.id]: ids }))} onOpen={() => setOpenId(row.game.id)} />)}
              </div>
            ) : <SportScanner rows={own} tz={timezone} onOpen={setOpenId} />}
        </section>
      ))}
      {!all.some((r) => r.date === today) ? <NoGames sport={sport} later={later} /> : shown.length === 0 && (
        <div className="rounded-2xl border border-line bg-surface px-5 py-14 text-center">
          <p className="font-medium">{!rows.length ? `All ${words.games} have finished` : valueOnly ? 'No good value here right now' : `No ${words.games} fit these filters`}</p>
          {rows.length > 0 ? <Button className="mt-4" onClick={() => { setEdge('all'); setGroup('all'); setRest('all') }}>Clear filters</Button>
            : later && <p className="mt-1 text-sm text-mute">Next {words.games}: {slateTitle(later.date)}</p>}
        </div>
      )}
      <FloatingTotal groups={totals} onTick={(key, ids) => setTicked((t) => ({ ...t, [key]: ids }))} onClear={() => setTicked({})} />
      {opened && <Modal side title={vs(opened.game)} onClose={() => setOpenId(null)}><GameAnalysis sport={sport} game={opened.game} combos={combosOf(opened.date)} open={opened.state === 'before'} /></Modal>}
    </>
  )
}
