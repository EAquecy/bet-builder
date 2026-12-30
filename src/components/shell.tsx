'use client'

import { ChartColumn, History, Layers, LayoutGrid, NotebookPen, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import type { ReactNode } from 'react'
import { APP_NAME } from '@/lib/brand'
import { LEAGUES } from '@/lib/data/types'
import { useApp, type LeagueFilter } from './app-state'
import { SPORTS, sportOf, type Sport } from '@/lib/sports/config'
import { SportSwitch } from './sport-switch'
import { cx } from './ui'

const NAV = [
  { href: '/', label: 'Match Center', short: 'Matches', icon: LayoutGrid },
  { href: '/bet-builder', label: 'Bet Builder', short: 'Builder', icon: Layers },
  { href: '/history', label: 'Prediction History', short: 'History', icon: History },
  { href: '/analytics', label: 'Analytics', short: 'Analytics', icon: ChartColumn },
  { href: '/journal', label: 'Bet Journal', short: 'Journal', icon: NotebookPen },
]

const FOOTBALL_SOURCES = [
  ['football-data.co.uk', 'https://www.football-data.co.uk'],
  ['openfootball', 'https://github.com/openfootball/football.json'],
  ['Bzzoiro Sports Data', 'https://sports.bzzoiro.com'],
  ['open-matchday', 'https://github.com/oladeeayo/open-matchday'],
] as const
const OTHER_SOURCES = [FOOTBALL_SOURCES[2]]

/** The mark in each sport: a pitch, a ball and a court. */
const MARKS: Record<Sport, ReactNode> = {
  football: <><rect x="1" y="1" width="26" height="26" rx="5" fill="#2a8443" stroke="#fff" strokeWidth="1.5" /><path d="M14 1v26M14 9.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9" fill="none" stroke="#fff" strokeWidth="2" /></>,
  nba: <><circle cx="14" cy="14" r="13" fill="#ee7a1c" /><path d="M14 1v26M1 14h26M5 4.6c5 5 5 13.800 0 18.800M23 4.600c-5 5-5 13.800 0 18.800" fill="none" stroke="#121118" strokeWidth="1.700" /></>,
  tennis: <><rect x="1" y="1" width="26" height="26" rx="5" fill="#2f74c9" stroke="#fff" strokeWidth="1.5" /><path d="M7 1v26M21 1v26M7 9h14M7 19h14M14 9v10" fill="none" stroke="#fff" strokeWidth="1.500" /><path d="M1 14h26" stroke="#d9f22e" strokeWidth="2" /></>,
}

function Logo({ compact, sport }: { compact?: boolean; sport: Sport }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 28 28" className="size-7 shrink-0" aria-hidden>{MARKS[sport]}</svg>
      {!compact && <span className="font-display text-2xl font-extrabold">{APP_NAME}</span>}
    </span>
  )
}

function TimezoneSelect() {
  const { timezone, detectedTimezone, settings, updateSettings } = useApp()
  const zones = [...new Set([timezone, ...Intl.supportedValuesOf('timeZone')])].sort()
  return (
    <select
      aria-label="Timezone"
      className="field w-28 sm:w-52"
      value={settings.timezone ?? ''}
      onChange={(e) => updateSettings({ timezone: e.target.value || null })}
    >
      <option value="">Auto: {detectedTimezone.replaceAll('_', ' ')}</option>
      {zones.map((z) => <option key={z} value={z}>{z.replaceAll('_', ' ')}</option>)}
    </select>
  )
}

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname()
  const { ready, settings, updateSettings, league, setLeague, playing } = useApp()
  const sport = sportOf(path)
  const base = SPORTS.find((s) => s.id === sport)!.path
  const home = base || '/'
  const nav = NAV.map((n) => ({ ...n, href: base + n.href.replace(/^\/$/, '') || '/' }))
  const collapsed = settings.sidebarCollapsed
  const isActive = (href: string) => (href === home ? path === home || path.startsWith('/match') : path.startsWith(href))
  const item = 'flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm'

  return (
    <div data-sport={sport} className="on-grass flex min-h-dvh">
      <a href="#main" className="sr-only z-50 rounded bg-sun px-3 py-2 text-night focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <aside className={cx('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-night p-3 md:flex', collapsed ? 'w-16' : 'w-56')}>
        <Link href={home} aria-label={`${APP_NAME} home`} className="mb-6 flex h-10 items-center px-1.5"><Logo compact={collapsed} sport={sport} /></Link>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {nav.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} title={collapsed ? label : undefined} aria-label={label} aria-current={isActive(href) ? 'page' : undefined}
              className={cx(item, isActive(href) ? 'bg-sun font-semibold text-night' : 'text-mute hover:bg-white/10 hover:text-ink')}>
              <Icon size={18} className={cx('shrink-0', isActive(href) && 'text-night')} />
              {!collapsed && label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-1 flex-col">
          <SportSwitch path={path} compact={collapsed} />
          <button type="button" onClick={() => updateSettings({ sidebarCollapsed: !collapsed })} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className={cx(item, 'text-mute hover:bg-white/10 hover:text-ink')}>
            {collapsed ? <PanelLeftOpen size={18} className="shrink-0" /> : <PanelLeftClose size={18} className="shrink-0" />}
            {!collapsed && 'Collapse'}
          </button>
        </div>
      </aside>

      <div className="grass flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-line bg-night px-4 py-2.5 sm:px-6">
          <Link href={home} aria-label={`${APP_NAME} home`} className="md:hidden"><Logo compact sport={sport} /></Link>
          <div className="md:hidden"><SportSwitch path={path} row /></div>
          {(path === '/' || path === '/bet-builder') && (
            <select aria-label="League" className="field order-last w-full sm:order-none sm:w-60" value={league} onChange={(e) => setLeague(e.target.value as LeagueFilter)}>
              <option value="all">All leagues</option>
              {LEAGUES.map((l) => <option key={l.id} value={l.id}>{l.name}{playing.split(' ').includes(l.id) ? ' ✅' : ''}</option>)}
            </select>
          )}
          <div className="ml-auto flex min-w-0 items-center gap-2">
            {ready && <TimezoneSelect />}
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6">{children}</main>
        <footer className="border-t border-line bg-night px-4 py-4 pb-24 text-xs text-faint sm:px-6 md:pb-4">
          Analytical and quantitative modeling tool for educational purposes only. Not financial or betting advice.
          <span className="mt-1.5 block">
            Match data:{' '}
            {(sport === 'football' ? FOOTBALL_SOURCES : OTHER_SOURCES).map(([name, href], i) => <span key={name}>{i > 0 && ', '}<a className="underline" href={href} target="_blank" rel="noreferrer">{name}</a></span>)}
          </span>
        </footer>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-night pb-[env(safe-area-inset-bottom)] md:hidden">
        {nav.map(({ href, short, icon: Icon }) => (
          <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined} className={cx('flex flex-col items-center gap-1 py-2.5 text-xs', isActive(href) ? 'font-semibold text-sun' : 'text-mute')}>
            <Icon size={19} className={isActive(href) ? 'text-sun' : undefined} />
            {short}
          </Link>
        ))}
      </nav>
    </div>
  )
}
