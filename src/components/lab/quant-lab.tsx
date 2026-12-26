'use client'

import { useState } from 'react'
import { PageTitle, Tabs } from '../ui'
import { ComboPanel } from './combo-panel'
import { EvPanel } from './ev-panel'
import { NormalizerPanel } from './normalizer-panel'
import { VenuePanels } from './venue-panels'

const TABS = [
  { value: 'normalize', label: 'Odds & margin' },
  { value: 'ev', label: 'EV & error' },
  { value: 'venues', label: 'Arbitrage & middles' },
  { value: 'combo', label: 'Combo margin' },
] as const

export function QuantLab() {
  const [tab, setTab] = useState<(typeof TABS)[number]['value']>('normalize')
  return (
    <>
      <PageTitle title="Quant Lab">Turn a quoted price into a probability, then test whether the edge is real.</PageTitle>
      <Tabs label="Quant Lab tools" tabs={TABS} value={tab} onChange={setTab}>
        {tab === 'normalize' && <NormalizerPanel />}
        {tab === 'ev' && <EvPanel />}
        {tab === 'venues' && <VenuePanels />}
        {tab === 'combo' && <ComboPanel />}
      </Tabs>
    </>
  )
}
