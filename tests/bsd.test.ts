import { describe, expect, it } from 'vitest'
import { formationRows } from '@/lib/data/lineups'
import { findPlayer, starts } from '@/lib/data/names'
import { addMissing, bsdCup, bsdEvents, bsdFinal, bsdPlayers, onTime, withDates, teamSheet } from '@/lib/data/public/bsd'
import { leagueSlate, matchId } from '@/lib/data/public/build'
import { clubName, isKnownClub } from '@/lib/data/public/clubs'
import { liveFor, statusNow } from '@/lib/data/status'

const event = { id: 1, league_id: 1, home_team: 'Hull City', away_team: 'Tottenham Hotspur', event_date: '2026-12-26T15:00:00+00:00', status: 'finished', replaced_by: null, current_minute: null, period: '', home_score: 2, away_score: 1, home_score_ht: 1, away_score_ht: 0 }
const player = (id: number, name: string) => ({ id, name, short_name: name.replace(/^(\S)\S+ /, '$1. ') })
const eleven = (from: number, ...names: string[]) => Array.from({ length: 11 }, (_, i) => player(from + i, names[i] ?? `Player Number${from + i}`))
const lineups = {
  lineup_status: 'confirmed',
  lineups: { home: { team_id: 1, players: eleven(1, 'João Pedro'), substitutes: [player(20, 'Søren Bank')] }, away: { team_id: 2, players: eleven(40), substitutes: [] } },
  unavailable_players: { home: [{ ...player(30, 'Eliot Matazo'), status: 'injured', reason: 'Knee Injury' }, { ...player(31, 'Jean Star'), status: 'suspended', reason: 'red_card_suspension' }], away: [] },
}

describe('Bzzoiro data', () => {
  it('reads matches and drops the leftover of a rescheduled one', () => {
    const list = bsdEvents({ results: [event, { ...event, id: 2, home_score: null, away_score: null }, { ...event, id: 3, league_id: 99 }, { ...event, id: 4, status: '1st_half', current_minute: 31 }, { ...event, id: 5, status: 'postponed' }] })
    expect(list.map((e) => [e.event, e.state])).toEqual([[1, 'finished'], [4, 'live'], [5, 'off']])
    expect(list[0]).toMatchObject({ league: 'epl', home: 'Hull', away: 'Tottenham', score: [2, 1], ht: [1, 0], kickoff: '2026-12-26T15:00:00.000Z' })
    expect(list[1]!.minute).toBe(31)
  })
  it('uses a lineup only once it is announced', () => {
    expect(teamSheet({ ...lineups, lineup_status: 'predicted' }).lineups).toBeNull()
    expect(teamSheet(lineups).lineups!.home.starters).toHaveLength(11)
    expect(teamSheet(lineups).lineups!.home.substitutes[0]).toMatchObject({ name: 'Søren Bank', number: null })
    expect(teamSheet(lineups).missing.home[1]!.reason).toBe('Suspended after a red card')
  })
  it('keeps a forecast apart, and only for a side with one clear eleven', () => {
    const { home, away } = lineups.lineups
    const keeper = (side: typeof home) => ({ ...side, players: side.players.map((p, i) => ({ ...p, position: i ? 'D' : 'G' })) })
    const two = { ...away, players: away.players.map((p, i) => ({ ...p, position: i < 2 ? 'G' : 'D' })) }
    const { likely } = teamSheet({ ...lineups, lineup_status: 'predicted', lineups: { home: keeper(home), away: two } })
    expect(likely!.home!.starters).toHaveLength(11)
    expect(likely!.away).toBeNull()
    expect(teamSheet(lineups).likely).toBeNull()
  })
  it('adds players the briefing left out, and lets only regular starters move the chances', () => {
    const reported = [{ player: 'E. Matazo', position: 'CM', status: 'out' as const, reason: 'Knee', severity: 'Starter' as const }]
    expect(addMissing(reported, teamSheet(lineups).missing.home, [])).toMatchObject([{ player: 'E. Matazo', position: 'CM' }, { player: 'Jean Star', shownOnly: true }])
    expect(addMissing([], teamSheet(lineups).missing.home, ['Jean Star'])[1]).toMatchObject({ severity: 'Starter' })
  })
  it('counts cards as SportyBet does and checks them against the totals', () => {
    const incidents = [{ type: 'card', card_type: 'yellow', is_home: true }, { type: 'card', card_type: 'yellowRed', is_home: true }, { type: 'card', card_type: 'yellow', is_home: false }, { type: 'goal', home_score: 1, away_score: 0 }]
    const stats = (n: number) => ({ stats: { home: { yellow_cards: n, corner_kicks: 4 }, away: { yellow_cards: 1, corner_kicks: 6 } } })
    expect(bsdFinal({ stats: stats(2), incidents: { incidents } }, [1, 0])).toMatchObject({ yellows: [1, 1], reds: [1, 0], run: [[1, 0]], stats: { corners: [4, 6], cards: [3, 1] } })
    expect(bsdFinal({ stats: stats(5), incidents: { incidents } }, [2, 0])).toMatchObject({ yellows: null, reds: null, run: null })
  })
  it('gives player figures under our names, or none for a side with a name it cannot place', () => {
    const players = { player_stats: [{ player_id: 1, team_id: 1, minutes_played: 90, goals: 1, total_shots: 3 }, { player_id: 20, team_id: 1, minutes_played: 0 }] }
    const get = (...names: string[]) => bsdPlayers({ players, lineups }, '2026-12-26', { home: { team: 'Hull', names }, away: { team: 'Tottenham', names: [] } })
    expect(get('J. Pedro', 'Soren Bank')).toMatchObject([{ name: 'J. Pedro', goals: 1, shots: 3, minutes: 90 }, { name: 'Soren Bank', minutes: 0 }])
    expect(get('João Pedro', 'Somebody Else')).toEqual([])
  })
  it('does not guess between similar names', () => {
    const list = ['Lucas Silva', 'Luis Silva'].map((name) => ({ name }))
    expect(findPlayer('L. Silva', list, (x) => [x.name])).toBeNull()
    expect(findPlayer('Luis Silva', list, (x) => [x.name])).toBe(list[1])
    expect([starts('Fatawu Issahaku', ['Abdul Fatawu']), starts('Lucas Silva', ['Abdul Fatawu']), starts('A. Fatawu', ['Abdul Fatawu'])]).toEqual([null, false, true])
  })
  it('lets a live report beat the clock', () => {
    const match = { status: 'scheduled' as const, kickoff: '2026-12-26T15:00:00Z' }
    const at = Date.parse('2026-12-26T17:20:00Z')
    const live = (state: 'live' | 'finished' | 'off' | 'before') => ({ state, score: null, minute: null })
    expect(['live', 'finished', 'off', 'before'].map((s) => statusNow(match, live(s as 'live'), at))).toEqual(['started', 'finished', 'postponed', 'finished'])
    expect(liveFor({ x: { ...live('live'), kickoff: '2026-10-01T15:00:00Z' } }, 'x', match.kickoff)).toBeUndefined()
  })
})

describe('kickoff times', () => {
  const [listed] = bsdEvents({ results: [{ ...event, status: 'notstarted', event_date: '2026-12-26T15:15:00+00:00' }] })
  const match = { home: 'Hull', away: 'Tottenham', kickoff: '2026-12-26T15:00:00.000Z' as string | null }
  it('follows a match that was moved by a few minutes', () => expect(onTime([listed!], 'epl', match).kickoff).toBe('2026-12-26T15:15:00.000Z'))
  it('leaves other matches, other days and unconfirmed times alone', () => {
    expect(onTime([listed!], 'championship', match)).toBe(match)
    const later = { ...match, kickoff: '2026-12-28T15:00:00.000Z' }
    expect(onTime([listed!], 'epl', later)).toBe(later)
    expect(onTime([listed!], 'epl', { ...match, kickoff: null }).kickoff).toBeNull()
  })
})

describe('lineups on the pitch', () => {
  const starters = [...'GDDDDMMMMMF'].map((position, i) => ({ name: `P${i}`, short: `P${i}`, number: i, position }))
  const sizes = (formation: string | null) => formationRows({ formation, starters, substitutes: [] }).map((r) => r.length)
  it('follows the formation', () => expect(sizes('4-2-3-1')).toEqual([1, 4, 2, 3, 1]))
  it('falls back to positions when the formation is missing or does not add up', () => {
    expect(sizes(null)).toEqual([1, 4, 5, 1])
    expect(sizes('4-4-1')).toEqual([1, 4, 5, 1])
  })
})

describe('dates of coming matches', () => {
  const event = { event: 1, league: 'championship' as const, home: 'West Brom', away: 'Stoke', kickoff: '2027-01-01T15:00:00.000Z', ht: null, state: 'before' as const, score: null, minute: null }
  const record = { league: 'championship' as const, season: 2026, date: '2027-01-01', home: 'West Brom', away: 'Stoke', kickoff: null, ft: null, ht: null, corners: null, xg: null, odds: null }
  it('come from the live source when the fixture file has none', () => {
    expect(withDates([event], 'championship', [record])).toEqual([{ ...record, kickoff: event.kickoff }])
    expect(withDates([event], 'championship', [])).toEqual([{ ...record, kickoff: event.kickoff }])
    expect(withDates([{ ...event, state: 'off' }], 'championship', [record])).toEqual([record])
    expect(withDates([event], 'epl', [])).toEqual([])
  })
})

describe('the Süper Lig', () => {
  const turkish = (over: object) => ({ ...event, league_id: 11, home_team: 'Beşiktaş JK', away_team: 'Kasımpaşa', event_date: '2027-01-12T15:00:00+00:00', ...over })
  it('reads clubs by one name and gives them plain addresses', () => {
    expect(bsdEvents({ results: [turkish({})] })[0]).toMatchObject({ league: 'superlig', home: 'Beşiktaş', away: 'Kasımpaşa' })
    expect(matchId('superlig', 'Beşiktaş', 'Kasımpaşa')).toBe('pb-superlig-besiktas-kasimpasa')
  })
  it('takes Turkish Cup matches of its own clubs, played or coming', () => {
    const raw = { results: [turkish({ league_id: 110 }), turkish({ league_id: 110, status: 'notstarted', home_score: null, away_score: null }), turkish({ league_id: 110, status: 'postponed' }), turkish({ league_id: 110, home_team: 'Sarıyer', away_team: '1461 Trabzon' })] }
    expect(bsdCup(raw, 'superlig').map((m) => [m.date, m.tag, m.home, m.away, m.ft])).toEqual([['2027-01-12', 'Cup', 'Beşiktaş', 'Kasımpaşa', [2, 1]], ['2027-01-12', 'Cup', 'Beşiktaş', 'Kasımpaşa', null]])
  })
  it('does not call results old during the winter break', () => {
    const row = (date: string, ft: [number, number] | null) => ({ league: 'superlig' as const, season: 2026, date, home: 'Gaziantep', away: 'Galatasaray', kickoff: `${date}T17:00:00.000Z`, ft, ht: null, corners: null, xg: null, odds: null })
    const slate = (last: string, today: string) => leagueSlate('superlig', 'Süper Lig', [row(last, [0, 2]), row(today, null)], null, 'UTC', new Date(`${today}T08:00:00Z`))
    expect(slate('2026-12-21', '2027-01-15').warnings).toEqual([])
    expect(slate('2026-10-21', '2026-11-15').warnings).toHaveLength(1)
  })
})

describe('the Eredivisie', () => {
  it('reads each club by one name from every source', () => {
    const dutch = { ...event, league_id: 10, home_team: 'SC Telstar', away_team: 'NEC Nijmegen', event_date: '2027-01-16T15:30:00+00:00' }
    expect(bsdEvents({ results: [dutch] })[0]).toMatchObject({ league: 'eredivisie', home: 'Telstar', away: 'NEC Nijmegen' })
    const same = [['AZ', 'AZ Alkmaar'], ['Ajax', 'AFC Ajax', 'Ajax Amsterdam'], ['Fortuna Sittard', 'For Sittard', 'Sittard'], ['NEC Nijmegen', 'N.E.C. Nijmegen', 'N.E.C.', 'Nijmegen'], ['Twente', "FC Twente '65"], ['ADO Den Haag', 'Den Haag']]
    for (const names of same) expect(new Set(names.map((n) => clubName('eredivisie', n)))).toEqual(new Set([names[0]]))
    // Amateur clubs in the cup share part of a name.
    for (const other of ["Excelsior '31", 'Sparta Nijkerk', 'Ajax Amateurs', 'RKAV Volendam']) expect(isKnownClub('eredivisie', other)).toBe(false)
  })
})
