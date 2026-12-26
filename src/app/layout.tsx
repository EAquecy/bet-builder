import '@fontsource-variable/inter'
import '@fontsource/barlow-condensed/700.css'
import '@fontsource/barlow-condensed/800.css'
import '@fontsource-variable/jetbrains-mono'
import './globals.css'
import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { AppStateProvider } from '@/components/app-state'
import { Shell } from '@/components/shell'

export const metadata: Metadata = {
  title: { default: 'PitchQuant', template: '%s · PitchQuant' },
  description: 'Football tactical analysis and quantitative sports pricing, for today’s matches.',
  // A personal tool, so it stays out of search results.
  robots: { index: false, follow: false },
}
export const viewport: Viewport = { themeColor: '#0d3b22' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppStateProvider>
          <Shell>{children}</Shell>
        </AppStateProvider>
      </body>
    </html>
  )
}
