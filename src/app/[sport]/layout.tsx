import type { ReactNode } from 'react'
import { OTHER_SPORTS } from '@/lib/sports/config'

/** Only the NBA and tennis live here. Football has the pages at the root. */
export const dynamicParams = false
export const generateStaticParams = () => OTHER_SPORTS.map((sport) => ({ sport }))

export default function Layout({ children }: { children: ReactNode }) {
  return children
}
