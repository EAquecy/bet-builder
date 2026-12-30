import { Check, X } from 'lucide-react'
import type { Match } from '@/lib/data/types'
import { standing, type Standing } from '@/lib/model/standing'
import { cx } from '../ui'

const LOOK: Record<Standing['state'], [says: string | null, className: string]> = {
  in: ['Came in', 'font-semibold text-pos'], out: ['Missed', 'font-semibold text-neg'], ahead: ['On track', 'text-ink'], behind: ['Not yet', 'text-mute'], waiting: [null, 'text-mute'], unknown: [null, 'text-mute'],
}

/** A line under a pick that says where it stands while the match is on. */
export function StandingLine({ match, id }: { match: Match; id: string }) {
  const at = standing(match, id)
  if (!at) return null
  const [says, className] = LOOK[at.state]
  const Icon = at.state === 'in' ? Check : at.state === 'out' ? X : null
  return (
    <span className={cx('mt-0.5 flex items-center gap-1 text-xs tracking-normal', className)}>
      {Icon && <Icon size={13} strokeWidth={3} className="shrink-0" aria-hidden />}
      <span>{says}{says && at.text && ': '}{at.text && <span className="num">{at.text}</span>}</span>
    </span>
  )
}

/** How the whole card is doing, since most of its picks are folded away. */
export function LiveSummary({ match, ids }: { match: Match; ids: readonly string[] }) {
  if (match.status !== 'started') return null
  const states = ids.flatMap((id) => standing(match, id)?.state ?? [])
  const parts = (['in', 'ahead', 'behind', 'out'] as const).flatMap((s) => { const n = states.filter((x) => x === s).length; return n ? [`${n} ${LOOK[s][0]!.toLowerCase()}`] : [] })
  return parts.length > 0 && <p className="border-b border-line bg-pos/10 px-4 py-1.5 text-xs font-medium text-ink">Picks now: {parts.join(', ')}</p>
}
