import type { Metadata } from 'next'
import { Staking } from '@/components/staking'

export const metadata: Metadata = { title: 'Staking' }

export default function Page() {
  return <Staking />
}
