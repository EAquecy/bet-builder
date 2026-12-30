import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/800.css'
import '@fontsource-variable/jetbrains-mono'
import './globals.css'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { APP_NAME } from '@/lib/brand'
import { recentCombos } from '@/lib/history/recent'
import { AppStateProvider } from '@/components/app-state'
import { SavedCombos } from '@/components/match/saved-combos'
import { Shell } from '@/components/shell'

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: 'Football tactical analysis and quantitative sports pricing, for today’s matches.',
  appleWebApp: { title: APP_NAME },
  // A personal tool, so it stays out of search results.
  robots: { index: false, follow: false },
}
export const viewport: Viewport = { themeColor: '#0d3b22' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppStateProvider>
          <SavedCombos combos={recentCombos()}><Shell>{children}</Shell></SavedCombos>
        </AppStateProvider>
      </body>
    </html>
  )
}
