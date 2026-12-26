import type { Absence, LeagueId } from '../types'
import { LEAGUES } from '../types'

/** Daily team news gathered from public reports. Stored in data/briefing.json. */
export interface BriefingMatch {
  league: LeagueId
  /** Short club names, spelled as in clubs.ts. */
  home: string
  away: string
  /** ISO time in UTC. */
  kickoff: string
  /** Null when no reliable team news was found. */
  teamNews: { home: Absence[]; away: Absence[] } | null
  lineupsConfirmed?: boolean
  /** Overrides the coach on file. Null means the post is vacant or unclear. */
  coaches?: { home?: string | null; away?: string | null }
  /** Decimal prices with the bookmaker, and the date they were published. */
  odds?: { source: string; published: string; h2h: [number, number, number] } | null
  sources: string[]
}

export interface Briefing {
  date: string
  checkedAt: string
  matches: BriefingMatch[]
}

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null
const isUrl = (x: unknown) => typeof x === 'string' && /^https:\/\//.test(x)
const SEVERITIES = ['Critical Spine', 'Starter', 'Rotation', 'Unrated']

function isAbsence(x: unknown): x is Absence {
  return (
    isObject(x) && typeof x.player === 'string' && (x.position === null || typeof x.position === 'string') &&
    (x.status === 'out' || x.status === 'doubtful') && typeof x.reason === 'string' && SEVERITIES.includes(x.severity as string)
  )
}

function isMatch(x: unknown): x is BriefingMatch {
  if (!isObject(x) || !LEAGUES.some((l) => l.id === x.league) || typeof x.home !== 'string' || typeof x.away !== 'string') return false
  if (typeof x.kickoff !== 'string' || !/Z$/.test(x.kickoff) || Number.isNaN(Date.parse(x.kickoff))) return false
  if (!Array.isArray(x.sources) || !x.sources.length || !x.sources.every(isUrl)) return false
  const news = x.teamNews
  if (news !== null && !(isObject(news) && [news.home, news.away].every((side) => Array.isArray(side) && side.every(isAbsence)))) return false
  const coaches = x.coaches
  if (coaches !== undefined && !(isObject(coaches) && [coaches.home, coaches.away].every((c) => c === undefined || c === null || typeof c === 'string'))) return false
  const odds = x.odds
  return !odds || (isObject(odds) && typeof odds.source === 'string' && typeof odds.published === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(odds.published) && Array.isArray(odds.h2h) && odds.h2h.length === 3 && odds.h2h.every((d) => typeof d === 'number' && d > 1))
}

/** Rejects the whole file if any entry is malformed, so a bad edit cannot put half-read news on screen. */
export function parseBriefing(x: unknown): Briefing | null {
  if (!isObject(x) || typeof x.date !== 'string' || typeof x.checkedAt !== 'string' || !Array.isArray(x.matches)) return null
  return x.matches.every(isMatch) ? (x as unknown as Briefing) : null
}
