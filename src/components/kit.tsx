import { useId } from 'react'
import type { Kit } from '@/lib/kits'

const BODY = 'M22 8 L10 12 L2 26 L12 32 L15 28 V56 H49 V28 L52 32 L62 26 L54 12 L42 8 C40 13 24 13 22 8Z'

function Pattern({ kit }: { kit: Kit }) {
  const { trim, pattern } = kit
  if (pattern === 'stripes') return <path d="M20 4h6v54h-6zM29 4h6v54h-6zM38 4h6v54h-6zM8 4h5v54H8zM51 4h5v54h-5z" fill={trim} />
  if (pattern === 'hoops') return <path d="M0 17h64v7H0zM0 31h64v7H0zM0 45h64v7H0z" fill={trim} />
  if (pattern === 'halves') return <path d="M32 0h32v60H32z" fill={trim} />
  if (pattern === 'sleeves') return <path d="M0 0h15v60H0zM49 0h15v60H49z" fill={trim} />
  if (pattern === 'sash') return <path d="M14 10h10l26 38v10h-6L14 20z" fill={trim} />
  if (pattern === 'band') return <path d="M15 25h34v9H15z" fill={trim} />
  return null
}

/** A shirt in the club's colors. Decorative: the club is always named beside it. */
export function Shirt({ kit, className }: { kit: Kit; className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 64 62" className={className} aria-hidden>
      <clipPath id={id}><path d={BODY} /></clipPath>
      <ellipse cx="32" cy="58.5" rx="19" ry="2.6" fill="#000" opacity="0.22" />
      <g clipPath={`url(#${id})`}>
        <rect width="64" height="60" fill={kit.shirt} />
        <Pattern kit={kit} />
        <path d="M42 0h22v60H42z" fill="#000" opacity="0.1" />
      </g>
      <path d="M22 8c2 5 18 5 20 0" fill="none" stroke={kit.trim} strokeWidth="3" />
      <path d={BODY} fill="none" stroke="#0b2415" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  )
}
