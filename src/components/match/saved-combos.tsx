'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { SavedCombo } from '@/lib/history/types'

export type DayCombo = SavedCombo & { date: string }
const Combos = createContext<DayCombo[]>([])
/** The saved safe and daring combinations, so that every screen shows exactly what the history will mark. */
export const SavedCombos = ({ combos, children }: { combos: DayCombo[]; children: ReactNode }) => <Combos value={combos}>{children}</Combos>
export const useSavedCombos = () => useContext(Combos)
