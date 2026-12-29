'use client'

import { ChartColumn, History, Layers, LayoutGrid, NotebookPen, PanelLeftClose, PanelLeftOpen, Sigma, Wallet } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { LEAGUES } from '@/lib/data/types'
import { money } from '@/lib/format'
import { useApp, type LeagueFilter } from './app-state'
import { FormulaSheet } from './formula-sheet'
import { Button, Field, Modal, NumberField, cx } from './ui'

const NAV = [
  { href: '/', label: 'Match Center', short: 'Matches', icon: LayoutGrid },
  { href: '/bet-builder', label: 'Bet Builder', short: 'Builder', icon: Layers },
  { href: '/history', label: 'Prediction History', short: 'History', icon: History },
  { href: '/analytics', label: 'Analytics', short: 'Analytics', icon: ChartColumn },
  { href: '/journal', label: 'Bet Journal', short: 'Journal', icon: NotebookPen },
]

const SOURCES = [
  ['football-data.co.uk', 'https://www.football-data.co.uk'],
  ['openfootball', 'https://github.com/openfootball/football.json'],
  ['Bzzoiro Sports Data', 'https://sports.bzzoiro.com'],
  ['open-matchday', 'https://github.com/oladeeayo/open-matchday'],
] as const

function Logo({ compact }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <svg viewBox="0 0 28 28" className="size-7 shrink-0" aria-hidden>
        <rect x="1" y="1" width="26" height="26" rx="5" fill="#2a8443" stroke="#fff" strokeWidth="1.5" />
        <path d="M14 1v26M14 9.5a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9" fill="none" stroke="#fff" strokeWidth="2" />
      </svg>
      {!compact && <span className="font-display text-2xl font-extrabold">PitchQuant</span>}
    </span>
  )
}

function BankrollDialog({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings, bankroll } = useApp()
  return (
    <Modal title="Bankroll" onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField label="Starting bankroll" value={settings.startingBankroll} min={1} onChange={(startingBankroll) => updateSettings({ startingBankroll })} />
        <Field label="Currency">
          {(id) => (
            <select id={id} className="field" value={settings.currency} onChange={(e) => updateSettings({ currency: e.target.value })}>
              {['£', '€', '$', 'R$', 'CHF ', '₦', 'GH₵', 'KSh '].map((c) => <option key={c} value={c}>{c.trim()}</option>)}
            </select>
          )}
        </Field>
      </div>
      <p className="mt-4 text-sm text-mute">
        Current balance is <span className="num text-ink">{money(bankroll, settings.currency)}</span>: the starting amount plus profit from the positions you have settled in the journal.
      </p>
    </Modal>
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
  const { ready, settings, updateSettings, league, setLeague, bankroll } = useApp()
  const [open, setOpen] = useState<'formulas' | 'bankroll' | null>(null)
  const collapsed = settings.sidebarCollapsed
  const isActive = (href: string) => (href === '/' ? path === '/' || path.startsWith('/match') : path.startsWith(href))
  const item = 'flex h-10 w-full items-center gap-3 rounded-md px-3 text-sm'

  return (
    <div className="on-grass flex min-h-dvh">
      <a href="#main" className="sr-only z-50 rounded bg-sun px-3 py-2 text-night focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
      <aside className={cx('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-night p-3 md:flex', collapsed ? 'w-16' : 'w-56')}>
        <Link href="/" aria-label="PitchQuant home" className="mb-6 flex h-10 items-center px-1.5"><Logo compact={collapsed} /></Link>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
          {NAV.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} title={collapsed ? label : undefined} aria-label={label} aria-current={isActive(href) ? 'page' : undefined}
              className={cx(item, isActive(href) ? 'bg-sun font-semibold text-night' : 'text-mute hover:bg-white/10 hover:text-ink')}>
              <Icon size={18} className={cx('shrink-0', isActive(href) && 'text-night')} />
              {!collapsed && label}
            </Link>
          ))}
          <button type="button" onClick={() => setOpen('formulas')} title={collapsed ? 'Formula sheet' : undefined} aria-label="Formula sheet" className={cx(item, 'mt-auto text-mute hover:bg-white/10 hover:text-ink')}>
            <Sigma size={18} className="shrink-0" />
            {!collapsed && 'Formula sheet'}
          </button>
          <button type="button" onClick={() => updateSettings({ sidebarCollapsed: !collapsed })} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className={cx(item, 'text-mute hover:bg-white/10 hover:text-ink')}>
            {collapsed ? <PanelLeftOpen size={18} className="shrink-0" /> : <PanelLeftClose size={18} className="shrink-0" />}
            {!collapsed && 'Collapse'}
          </button>
        </nav>
      </aside>

      <div className="grass flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-line bg-night px-4 py-2.5 sm:px-6">
          <Link href="/" aria-label="PitchQuant home" className="md:hidden"><Logo compact /></Link>
          {(path === '/' || path === '/bet-builder') && (
            <select aria-label="League" className="field order-last w-full sm:order-none sm:w-44" value={league} onChange={(e) => setLeague(e.target.value as LeagueFilter)}>
              <option value="all">All leagues</option>
              {LEAGUES.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          )}
          <div className="ml-auto flex min-w-0 items-center gap-2">
            {ready && <TimezoneSelect />}
            <Button onClick={() => setOpen('bankroll')} aria-label="Edit bankroll">
              <Wallet size={15} className="text-mute" />
              <span className="num">{ready ? money(bankroll, settings.currency) : '…'}</span>
            </Button>
            <Button onClick={() => setOpen('formulas')} aria-label="Formula sheet" className="px-2.5 md:hidden"><Sigma size={16} /></Button>
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 sm:px-6">{children}</main>
        <footer className="border-t border-line bg-night px-4 py-4 pb-24 text-xs text-faint sm:px-6 md:pb-4">
          Analytical and quantitative modeling tool for educational purposes only. Not financial or betting advice.
          <span className="mt-1.5 block">
            Match data:{' '}
            {SOURCES.map(([name, href], i) => <span key={name}>{i > 0 && ', '}<a className="underline" href={href} target="_blank" rel="noreferrer">{name}</a></span>)}
          </span>
        </footer>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-line bg-night pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map(({ href, short, icon: Icon }) => (
          <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined} className={cx('flex flex-col items-center gap-1 py-2.5 text-xs', isActive(href) ? 'font-semibold text-sun' : 'text-mute')}>
            <Icon size={19} className={isActive(href) ? 'text-sun' : undefined} />
            {short}
          </Link>
        ))}
      </nav>

      {open === 'formulas' && <FormulaSheet onClose={() => setOpen(null)} />}
      {open === 'bankroll' && <BankrollDialog onClose={() => setOpen(null)} />}
    </div>
  )
}
