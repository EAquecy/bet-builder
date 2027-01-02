/** Cup and European matches from open-matchday, for the days a team has had to rest and the matches it has played. No network access here. */
import type { FixtureTag, LeagueId } from '../types'
import { clubName, isKnownClub } from './clubs'
import { pair, parseCsv, zonedTime } from './records'
import type { StatRow } from './team-stats'

export interface CupMatch {
  date: string
  tag: FixtureTag
  home: string
  away: string
  /** Domestic cup scores include extra time, and the feed does not say when it was played. */
  ft: [number, number] | null
  stats: StatRow['stats']
}

type Cup = readonly [folder: string, tag: FixtureTag]
const EUROPE: readonly Cup[] = [['UEFA_1_champions-league', 'Champions League'], ['UEFA_1_europa-league', 'Europa League'], ['UEFA_1_conference-league', 'Conference League']]
const ENGLAND: readonly Cup[] = [['ENG_CUP_efl-cup', 'Cup'], ['ENG_CUP_fa-cup', 'Cup']]

/** The feed has no Welsh cup, and no Portuguese league cup. The Turkish Cup comes from Bzzoiro. */
export const CUPS: Record<LeagueId, readonly Cup[]> = {
  epl: [...EUROPE, ...ENGLAND], championship: ENGLAND, laliga: [...EUROPE, ['ESP_CUP_copa-del-rey', 'Cup']], seriea: [...EUROPE, ['ITA_CUP_coppa-italia', 'Cup']],
  bundesliga: [...EUROPE, ['GER_CUP_dfb-pokal', 'Cup']], ligue1: [...EUROPE, ['FRA_CUP_coupe-de-france', 'Cup']], ligaportugal: [...EUROPE, ['POR_CUP_taca-de-portugal', 'Cup']],
  eredivisie: [...EUROPE, ['NED_CUP_knvb-beker', 'Cup']], superlig: EUROPE, scotland: [...EUROPE, ['SCO_CUP_league-cup', 'Cup'], ['SCO_CUP_scottish-cup', 'Cup']], cymru: [],
}

/** Results and fixtures that involve a club of this league. */
export function cupMatches(league: LeagueId, tag: FixtureTag, text: string): CupMatch[] {
  const seen = new Set<string>()
  return parseCsv(text).flatMap((row): CupMatch[] => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date ?? '') || !row.home || !row.away) return []
    const own = [row.home, row.away].filter((n) => isKnownClub(league, n)).map((n) => `${row.date}|${clubName(league, n)}`)
    // Two sources can list one match with the opponent spelled differently.
    if (!own.length || own.some((k) => seen.has(k))) return []
    own.forEach((k) => seen.add(k))
    const both = (key: string) => pair(row, `home_${key}`, `away_${key}`) ?? undefined
    const [yellow, red] = [both('yellow'), both('red')]
    const stats = {
      shots: both('shots'), shotsOnTarget: both('target'), fouls: both('fouls'), corners: both('corners'), offsides: both('offsides'), saves: both('saves'), reds: red,
      cards: yellow && red ? ([yellow[0] + 2 * red[0], yellow[1] + 2 * red[1]] as [number, number]) : undefined,
    }
    return [{
      date: /^\d{1,2}:\d{2}$/.test(row.time ?? '') ? zonedTime(row.date!, row.time!, 'Europe/Berlin').slice(0, 10) : row.date!, tag,
      home: clubName(league, row.home), away: clubName(league, row.away), ft: pair(row, 'ft_home', 'ft_away'), stats: stats.shots || stats.corners ? stats : null,
    }]
  })
}
