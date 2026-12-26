import { Check, Clock, Minus } from 'lucide-react'
import type { Action } from '@/lib/model/analyse'
import type { RotationRisk } from '@/lib/model/schedule'
import { Badge } from '../ui'

export function ActionBadge({ action }: { action: Action }) {
  if (action === 'BET') return <Badge tone="pos"><Check size={12} />BET</Badge>
  if (action === 'PASS') return <Badge><Minus size={12} />PASS</Badge>
  return <Badge tone="warn"><Clock size={12} />WAIT FOR LINEUPS</Badge>
}

export function RiskBadge({ risk }: { risk: RotationRisk | null }) {
  if (!risk) return <Badge>Unknown</Badge>
  return <Badge tone={risk === 'High' ? 'neg' : risk === 'Medium' ? 'warn' : 'pos'}>{risk}</Badge>
}
