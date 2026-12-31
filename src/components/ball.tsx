import { useId } from 'react'
import type { Sport } from '@/lib/sports/config'

const SEAMS: Record<Sport, string> = {
  football: 'M50.0 32.7L66.4 44.7L60.2 64.0L39.8 64.0L33.6 44.7zM50.0 32.7L50.0 16.4M28.4 1.6L50.0 16.4L71.6 1.6M66.4 44.7L82.0 39.6M89.3 14.5L82.0 39.6L102.7 55.6M60.2 64.0L69.7 77.2M95.9 76.4L69.7 77.2L61.0 101.9M39.8 64.0L30.3 77.2M39.0 101.9L30.3 77.2L4.1 76.4M33.6 44.7L18.0 39.6M-2.7 55.6L18.0 39.6L10.7 14.5',
  nba: 'M50 0v100M0 50h100M8.7 8.7Q44.2 50 8.7 91.3M91.3 8.7Q55.8 50 91.3 91.3',
  tennis: 'M12.6 2Q57.7 50 12.6 98M87.4 2Q42.3 50 87.4 98',
}

/** One of the three balls of the Trebl logo, in the color of the text around it. The seams are cut out, so whatever lies behind draws them. */
export function Ball({ sport, className }: { sport: Sport; className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <mask id={id}><rect width="100" height="100" fill="#fff" /><path d={SEAMS[sport]} fill="none" stroke="#000" strokeWidth="6.5" strokeLinejoin="round" /></mask>
      <circle cx="50" cy="50" r="48" fill="currentColor" mask={`url(#${id})`} />
    </svg>
  )
}

const FLAT: Record<Sport, [ball: string, seams: string]> = { football: ['#ffffff', '#0c3a22'], nba: ['#ff8a2a', '#1b1420'], tennis: ['#d9f22e', '#0b2148'] }

/** The same ball in the banner of its sport: flat, in the sport's own colors. The dark edge keeps it apart from the crowd. Goes inside the banner's drawing, centered on `x` and `y`. */
export function BannerBall({ sport, x, y, r }: { sport: Sport; x: number; y: number; r: number }) {
  const id = useId()
  const [ball, seams] = FLAT[sport]
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 48}) translate(-50 -50)`}>
      <clipPath id={id}><circle cx="50" cy="50" r="48" /></clipPath>
      <circle cx="50" cy="50" r="54.5" fill={seams} />
      <g clipPath={`url(#${id})`}><path d="M0 0h100v100H0z" fill={ball} /><path d={SEAMS[sport]} fill="none" stroke={seams} strokeWidth="6.5" strokeLinejoin="round" /></g>
    </g>
  )
}
