import type { Metadata } from 'next'
import { QuantLab } from '@/components/lab/quant-lab'

export const metadata: Metadata = { title: 'Quant Lab' }

export default function Page() {
  return <QuantLab />
}
