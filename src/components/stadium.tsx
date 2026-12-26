/** The scene behind the page title: a full stand, the goal and the ball on its way in. */
const CROWD = ['#ffd21f', '#ffffff', '#e23b3b', '#3f8fe0', '#ffffff', '#ff9a3d', '#8fd0f5']

const fans = Array.from({ length: 7 }, (_, row) =>
  Array.from({ length: 92 }, (_, i) => ({
    x: i * 13.2 + (row % 2) * 6.6,
    y: 52 + row * 13,
    color: CROWD[(i * 5 + row * 3 + ((i * row) % 4)) % CROWD.length]!,
    arms: (i * 7 + row * 11) % 9 === 0,
  })),
).flat()

export function Stadium() {
  return (
    <svg viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 size-full" aria-hidden>
      <defs>
        <linearGradient id="st-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2f9be8" /><stop offset="1" stopColor="#a9dcf7" /></linearGradient>
        <pattern id="st-net" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M0 0h9v9" fill="none" stroke="#fff" strokeWidth="1" opacity="0.75" /></pattern>
      </defs>
      <rect width="1200" height="150" fill="url(#st-sky)" />
      <path d="M0 44h1200v104H0z" fill="#17492d" />
      {fans.map((f, i) => (
        <g key={i}>
          <circle cx={f.x} cy={f.y} r="3.1" fill={i % 3 ? '#f0c7a0' : '#8d5a3a'} />
          <path d={f.arms ? `M${f.x - 6} ${f.y - 4}l3 8h6l3-8` : `M${f.x - 4} ${f.y + 9}v-4q4-3 8 0v4z`} fill={f.arms ? 'none' : f.color} stroke={f.color} strokeWidth={f.arms ? 2 : 0} />
        </g>
      ))}
      <path d="M0 22h1200v16H0z" fill="#f4f7f2" />
      <path d="M0 38h1200v5H0z" fill="#0d3b22" opacity="0.6" />
      {[150, 450, 750, 1050].map((x) => <path key={x} d={`M${x} 38v106`} stroke="#f4f7f2" strokeWidth="4" />)}
      {/* Advertising boards */}
      <path d="M0 140h1200v18H0z" fill="#ffd21f" />
      <path d="M0 140h170v18H0zM340 140h170v18H340zM680 140h170v18H680zM1020 140h180v18h-180z" fill="#e23b3b" />
      {/* Mown grass in perspective */}
      <path d="M0 158h1200v102H0z" fill="#2a8443" />
      {[-5, -3, -1, 1, 3, 5].map((k) => <path key={k} d={`M${600 + k * 110} 158h110L${600 + (k + 1) * 190} 260H${600 + k * 190}z`} fill="#237a3b" />)}
      <path d="M0 172h1200M700 172 L640 226 H1200" fill="none" stroke="#fff" strokeWidth="3" opacity="0.85" />
      {/* Goal */}
      <path d="M900 78h240v94H900z" fill="url(#st-net)" />
      <path d="M900 174V78h240v96" fill="none" stroke="#fff" strokeWidth="7" strokeLinejoin="round" />
      {/* Ball and its flight */}
      <path d="M700 236Q800 100 912 118" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="2 11" strokeLinecap="round" />
      <g transform="translate(938 118)">
        <circle r="17" fill="#fff" stroke="#10271a" strokeWidth="2" />
        <path d="M0-7l6.6 4.8-2.5 7.8h-8.2l-2.5-7.8zM0-17v10M16-5l-9.4 2.8M10 14l-5.9-8.4M-10 14l5.9-8.4M-16-5l9.4 2.8" fill="#10271a" stroke="#10271a" strokeWidth="1.6" />
      </g>
    </svg>
  )
}
