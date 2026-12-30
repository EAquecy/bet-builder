import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The live scores look up which games are on in the saved picks.
  outputFileTracingIncludes: { '/api/sports/[sport]': ['./data/nba/picks/*.json', './data/tennis/picks/*.json'] },
  async redirects() {
    return [
      { source: '/quant-lab', destination: '/history', permanent: false },
      { source: '/staking', destination: '/analytics', permanent: false },
    ]
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ]
  },
}

export default nextConfig
