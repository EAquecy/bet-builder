import type { OtherSport } from '@/lib/sports/config'
import { BannerBall } from '../ball'

const spread = (n: number, step: number, wave = 0) => Array.from({ length: n }, (_, i) => i * step + wave)

/** A night game: dark stand with phone lights, spotlights, and the ball on its way to the hoop. */
function Arena() {
  return (
    <svg viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 size-full" aria-hidden>
      <defs>
        <linearGradient id="ar-air" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0d0c14" /><stop offset="1" stopColor="#352a4d" /></linearGradient>
        <linearGradient id="ar-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe9c4" stopOpacity="0.5" /><stop offset="1" stopColor="#ffe9c4" stopOpacity="0" /></linearGradient>
        <pattern id="ar-net" width="14" height="14" patternUnits="userSpaceOnUse"><path d="M0 0l14 14M14 0L0 14" stroke="#fff" strokeWidth="1.8" opacity="0.9" /></pattern>
      </defs>
      <rect width="1200" height="190" fill="url(#ar-air)" />
      {spread(8, 19, 56).flatMap((y, row) => spread(66, 18.500, (row % 2) * 9).map((x, i) => (
        <path key={`${row}-${i}`} d={`M${x - 6} ${y + 14}q0-7 6-7t6 7z`} fill={['#4a3d66', '#5c4a7c', '#3c3354', '#7a4f3f'][(i * 5 + row * 3) % 4]} />
      )))}
      {spread(46, 27, 9).map((x, i) => <circle key={x} cx={x} cy={62 + ((i * 47) % 116)} r="1.900" fill="#fff" opacity="0.9" />)}
      {[130, 420, 710, 1000].map((x) => <g key={x}><path d={`M${x - 12} 10L${x - 120} 210h240L${x + 12} 10z`} fill="url(#ar-beam)" /><rect x={x - 22} y="2" width="44" height="10" rx="3" fill="#fff4dc" /></g>)}
      <path d="M0 190h1200v18H0z" fill="#ff9a3c" /><path d="M0 190h210v18H0zM420 190h210v18H420zM840 190h360v18H840z" fill="#121118" />
      <path d="M0 208h1200v52H0z" fill="#c98645" />
      {spread(13, 100).map((x) => <path key={x} d={`M${x} 208h46l-14 52h-46z`} fill="#bb7839" />)}
      <path d="M0 226h1200M760 226q40 34 160 34" fill="none" stroke="#fff" strokeWidth="3" opacity="0.9" />
      <g transform="translate(0 30)">
      <path d="M1100 178V112h-26" fill="none" stroke="#8d86a3" strokeWidth="10" />
      <rect x="1050" y="30" width="16" height="92" rx="2" fill="#fff" /><path d="M1058 58v38" stroke="#e2452f" strokeWidth="4" />
      <path d="M986 100h58l-10 44h-38z" fill="url(#ar-net)" /><path d="M982 99h68" stroke="#ff5b2e" strokeWidth="7" strokeLinecap="round" />
      <path d="M690 204Q850 8 994 60" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="2 11" strokeLinecap="round" />
      <BannerBall sport="nba" x={1012} y={64} r={22} />
      </g>
    </svg>
  )
}

/** A hard court on a bright day, with a serve just over the net. */
function Court() {
  return (
    <svg viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 size-full" aria-hidden>
      <defs>
        <linearGradient id="ct-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#57b4f2" /><stop offset="1" stopColor="#d5effc" /></linearGradient>
        <radialGradient id="ct-glow"><stop offset="0.15" stopColor="#fff3c4" stopOpacity="0.95" /><stop offset="1" stopColor="#fff3c4" stopOpacity="0" /></radialGradient>
        <pattern id="ct-net" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M0 0h10v10" fill="none" stroke="#0b2148" strokeWidth="1.300" opacity="0.7" /></pattern>
      </defs>
      <rect width="1200" height="120" fill="url(#ct-sky)" />
      {/* The sun comes up behind the stand, away from the ball and smaller than it, rays included. */}
      <g transform="translate(1090 46)"><circle r="60" fill="url(#ct-glow)" /><path d="M-13.6 5.0L-17.9 6.5M-14.5 -0.0L-17.0 -0.0M-13.6 -5.0L-17.9 -6.5M-11.1 -9.3L-13.0 -10.9M-7.2 -12.6L-9.5 -16.5M-2.5 -14.3L-3.0 -16.7M2.5 -14.3L3.3 -18.7M7.3 -12.6L8.5 -14.7M11.1 -9.3L14.6 -12.2M13.6 -5.0L16.0 -5.8M14.5 0.0L19.0 0.0M13.6 5.0L16.0 5.8" stroke="#ffa51f" strokeWidth="2.600" strokeLinecap="round" /><circle r="11" fill="#ffbe2e" /></g>
      <path d="M0 52h1200v62H0z" fill="#dfe8f3" />
      {spread(4, 14, 62).flatMap((y, row) => spread(86, 14, (row % 2) * 7).map((x, i) => <circle key={`${row}-${i}`} cx={x} cy={y} r="4.200" fill={['#ffffff', '#f2c14e', '#e4574c', '#3f8fe0', '#f7d9bd', '#7f5539'][(i * 7 + row * 5) % 6]} />))}
      <path d="M0 110h1200v22H0z" fill="#0b2148" /><path d="M250 110h120v22H250zM650 110h120v22H650zM1050 110h90v22h-90z" fill="#d9f22e" />
      <path d="M0 132h1200v128H0z" fill="#1c4f91" />
      <path d="M210 144h860l170 116H40z" fill="#2f78cf" />
      <path d="M210 144h860l170 116M210 144L40 260M318 144L176 260M962 144l142 116M286 172h708M640 172v44" fill="none" stroke="#fff" strokeWidth="4" />
      <path d="M96 172h1088v46H96z" fill="url(#ct-net)" /><path d="M96 170h1088" stroke="#fff" strokeWidth="7" /><path d="M96 166v56M1184 166v56" stroke="#0b2148" strokeWidth="7" /><path d="M640 170v48" stroke="#fff" strokeWidth="5" />
      <path d="M560 40Q790 60 930 148" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="2 11" strokeLinecap="round" />
      <BannerBall sport="tennis" x={948} y={142} r={22} />
    </svg>
  )
}

export const Scene = ({ sport }: { sport: OtherSport }) => (sport === 'nba' ? <Arena /> : <Court />)
