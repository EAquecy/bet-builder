import type { SavedGame } from '@/lib/sports/types'
import { cx } from '../ui'
import { Vest } from './parts'

/** Where the five stand on their half, in percent of the court. The exact roles are not known, so this is only a drawing. */
const SPOTS = [[50, 80], [18, 62], [82, 62], [30, 26], [70, 26]] as const
const HOST = (url: string) => new URL(url).hostname.replace(/^www\./, '')

export function Absences({ game, side }: { game: SavedGame; side: 0 | 1 }) {
  const nba = game.facts.nba!
  if (!nba.newsAt) return <p className="text-sm text-mute">No injury news read yet.</p>
  const list = nba.absent[side]
  return list.length ? (
    <ul className="space-y-1 text-sm">{list.map((x) => <li key={x.player}><span className={cx('font-semibold', x.status === 'out' ? 'text-neg' : 'text-warn')}>{x.status === 'out' ? 'Out' : 'Doubtful'}</span> {x.player} <span className="text-mute">({x.reason})</span></li>)}</ul>
  ) : <p className="text-sm text-mute">Nobody reported out.</p>
}

export const NewsSource = ({ game }: { game: SavedGame }) => {
  const nba = game.facts.nba!
  return nba.newsAt && <p className="mt-3 text-xs text-mute">Injury news from {nba.sources.map((s, i) => <span key={s}>{i > 0 && ', '}<a href={s} target="_blank" rel="noreferrer" className="underline">{HOST(s)}</a></span>)}, read {new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(nba.newsAt))}.</p>
}

/** The five most likely starters of each side on a half court. */
export function Fives({ game }: { game: SavedGame }) {
  const nba = game.facts.nba!
  return (
    <>
      <p className="mb-4 text-sm text-mute">Our guess at the starting fives, from who started lately and who is reported out. No free source gives the confirmed ones before tip-off.</p>
      <div className="grid gap-5 sm:grid-cols-2">
        {([0, 1] as const).map((i) => {
          const team = i ? game.away : game.home
          return (
            <section key={team.id} className="min-w-0">
              <h3 className="mb-2 text-xl">{team.name}</h3>
              <div className="relative aspect-[10/9] overflow-hidden rounded-xl">
                <svg viewBox="0 0 200 180" className="absolute inset-0 size-full" aria-hidden>
                  <path d="M0 0h200v180H0z" fill="#8a4a1c" />{[0, 40, 80, 120, 160].map((x) => <path key={x} d={`M${x} 0h20v180h-20z`} fill="#7f4319" />)}
                  <path d="M4 4h192v172H4zM70 4v66h60V4M80 70a20 20 0 0 0 40 0M22 4v38a78 78 0 0 0 156 0V4M70 176a30 30 0 0 1 60 0" fill="none" stroke="#fff" strokeWidth="1.500" opacity="0.6" /><circle cx="100" cy="16" r="5" fill="none" stroke="#ff9a3c" strokeWidth="2" />
                </svg>
                {nba.five[i].map((p, k) => (
                  <span key={p.id} className="absolute flex w-[38%] -translate-x-1/2 -translate-y-1/2 flex-col items-center text-center text-white" style={{ left: `${SPOTS[k]![0]}%`, top: `${SPOTS[k]![1]}%` }}>
                    <Vest team={team.short} className="h-8" /><span className="w-full truncate text-xs leading-tight font-semibold">{p.name.split(' ').slice(1).join(' ') || p.name}</span><span className="num text-[0.6875rem]">{p.pts.toFixed(0)} pts</span>
                  </span>
                ))}
                {!nba.five[i].length && <p className="absolute inset-0 grid place-items-center text-sm text-white">Not known yet</p>}
              </div>
              <div className="mt-3"><Absences game={game} side={i} /></div>
            </section>
          )
        })}
      </div>
      <NewsSource game={game} />
    </>
  )
}
