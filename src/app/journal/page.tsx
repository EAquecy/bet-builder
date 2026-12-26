import type { Metadata } from 'next'
import { Journal } from '@/components/journal'

export const metadata: Metadata = { title: 'Bet Journal' }

export default function Page() {
  return <Journal />
}
