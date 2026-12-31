import Link from 'next/link'
import { SPORTS, sportOf } from '@/lib/sports/config'
import { cx } from './ui'

/** The same tab in another sport. A single match has no twin there, so it leads to that sport's first page. */
function twin(path: string, to: string): string {
  const from = SPORTS.find((s) => s.id === sportOf(path))!
  const tab = path.slice(from.path.length)
  return to + (tab.startsWith('/match') || tab === '/' ? '' : tab) || '/'
}

/** Switches between football, the NBA and tennis. `row` is the small one in the phone's top bar. */
export function SportSwitch({ path, row, compact }: { path: string; row?: boolean; compact?: boolean }) {
  const now = sportOf(path)
  return (
    <nav aria-label="Sport" className={cx('flex rounded-lg border border-line bg-canvas p-0.5', row ? 'gap-0.5' : 'mt-auto mb-2 flex-col gap-0.5')}>
      {SPORTS.map((s) => (
        <Link key={s.id} href={twin(path, s.path)} aria-label={s.name} aria-current={s.id === now ? 'true' : undefined} title={s.name}
          className={cx('flex items-center rounded-md text-sm', row ? 'h-8 w-9 justify-center text-lg' : cx('h-10 gap-3', compact ? 'justify-center' : 'px-3'), s.id === now ? 'bg-sun font-semibold text-night' : 'text-mute hover:bg-white/10 hover:text-ink')}>
          <span className={cx('leading-none', !row && 'text-lg')} aria-hidden>{s.emoji}</span>
          {!row && !compact && s.name}
        </Link>
      ))}
    </nav>
  )
}
