import type { Price } from '@/lib/model/price-card'
import { cx } from './ui'

const oddsText = ({ odds, estimated }: Price) => `${estimated ? '~' : ''}${odds >= 100 ? odds.toFixed(0) : odds.toFixed(2)}`

export function Odds({ price, className }: { price: Price; className?: string }) {
  return <span className={cx('num', className)} title={price.estimated ? 'Our estimate' : 'Best bookmaker price found'}><span className="sr-only">{price.estimated ? 'Estimated odds ' : 'Bookmaker odds '}</span>{oddsText(price)}</span>
}

export const box = 'size-4 shrink-0 accent-accent'
