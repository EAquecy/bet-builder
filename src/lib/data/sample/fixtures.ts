import type { FixtureTag, LeagueId, ScheduleEntry } from '../types'
import type { TeamKey } from './teams'

export interface SampleFixture {
  league: LeagueId
  home: TeamKey
  away: TeamKey
  /** Kickoff in UTC. */
  time: string
  venue: string
  lineupsConfirmed: boolean
  /** How far the invented market departs from the invented ratings, per side. */
  marketLean: [home: number, away: number]
  schedule: { home: [ScheduleEntry, ScheduleEntry, ScheduleEntry]; away: [ScheduleEntry, ScheduleEntry, ScheduleEntry] }
}

const m = (days: number, label: string, tag: FixtureTag = 'League', result?: string): ScheduleEntry => ({ days, label, tag, ...(result ? { result } : {}) })

/** An invented slate. Pairings, results, prices and schedules do not describe real matches. */
export const FIXTURES: SampleFixture[] = [
  {
    league: 'epl', home: 'chelsea', away: 'arsenal', time: '17:30', venue: 'Stamford Bridge', lineupsConfirmed: false, marketLean: [1.02, 0.81],
    schedule: {
      home: [m(-3, 'Europa League tie (A)', 'Europa League', 'D 1-1'), m(4, 'Tottenham (A)', 'Derby'), m(8, 'Everton (H)')],
      away: [m(-7, 'Fulham (H)', 'League', 'W 2-0'), m(5, 'Leeds (H)'), m(9, 'Brentford (A)')],
    },
  },
  {
    league: 'epl', home: 'mancity', away: 'newcastle', time: '15:00', venue: 'Etihad Stadium', lineupsConfirmed: true, marketLean: [0.98, 1.02],
    schedule: {
      home: [m(-6, 'Sunderland (A)', 'League', 'W 3-1'), m(6, 'Bournemouth (A)'), m(10, 'Crystal Palace (H)')],
      away: [m(-7, 'Hull City (H)', 'League', 'W 1-0'), m(7, 'Sunderland (H)', 'Derby'), m(11, 'Fulham (A)')],
    },
  },
  {
    league: 'epl', home: 'villa', away: 'brighton', time: '12:30', venue: 'Villa Park', lineupsConfirmed: true, marketLean: [0.86, 1.06],
    schedule: {
      home: [m(-6, 'Ipswich (A)', 'League', 'W 2-1'), m(5, 'Everton (A)'), m(9, 'Coventry (H)')],
      away: [m(-6, 'Leeds (H)', 'League', 'D 2-2'), m(5, 'Crystal Palace (H)', 'Derby'), m(9, 'Liverpool (A)')],
    },
  },
  {
    league: 'laliga', home: 'barcelona', away: 'atletico', time: '20:00', venue: 'Camp Nou', lineupsConfirmed: false, marketLean: [1.02, 0.97],
    schedule: {
      home: [m(-7, 'Getafe (A)', 'League', 'W 2-0'), m(8, 'Espanyol (A)', 'Derby'), m(12, 'Valencia (H)')],
      away: [m(-7, 'Sevilla (H)', 'League', 'W 1-0'), m(8, 'Real Betis (A)'), m(12, 'Osasuna (H)')],
    },
  },
  {
    league: 'laliga', home: 'realmadrid', away: 'villarreal', time: '17:30', venue: 'Santiago Bernabéu', lineupsConfirmed: true, marketLean: [1.03, 0.85],
    schedule: {
      home: [m(-4, 'Copa del Rey tie (A)', 'Cup', 'W 2-1'), m(4, 'Athletic Club (A)'), m(8, 'Champions League tie (H)', 'Champions League')],
      away: [m(-7, 'Celta (H)', 'League', 'W 3-1'), m(8, 'Rayo Vallecano (H)'), m(12, 'Girona (A)')],
    },
  },
  {
    league: 'seriea', home: 'inter', away: 'napoli', time: '19:45', venue: 'San Siro', lineupsConfirmed: false, marketLean: [1.06, 0.95],
    schedule: {
      home: [m(-3, 'Champions League tie (A)', 'Champions League', 'W 1-0'), m(3, 'Lazio (A)'), m(7, 'AC Milan (H)', 'Derby')],
      away: [m(-7, 'Lecce (A)', 'League', 'W 2-0'), m(8, 'Torino (H)'), m(12, 'Atalanta (A)')],
    },
  },
  {
    league: 'seriea', home: 'juventus', away: 'roma', time: '17:00', venue: 'Allianz Stadium', lineupsConfirmed: true, marketLean: [0.97, 1.0],
    schedule: {
      home: [m(-7, 'Bologna (A)', 'League', 'D 1-1'), m(7, 'Cagliari (H)'), m(11, 'Genoa (A)')],
      away: [m(-4, 'Europa League tie (H)', 'Europa League', 'W 2-0'), m(4, 'Lazio (H)', 'Derby'), m(8, 'Parma (A)')],
    },
  },
  {
    league: 'bundesliga', home: 'bayern', away: 'leverkusen', time: '17:30', venue: 'Allianz Arena', lineupsConfirmed: true, marketLean: [0.97, 1.03],
    schedule: {
      home: [m(-7, 'Mainz (A)', 'League', 'W 4-1'), m(14, 'Winter break', 'Winter Break'), m(21, 'Union Berlin (H)')],
      away: [m(-7, 'Augsburg (H)', 'League', 'W 2-1'), m(14, 'Winter break', 'Winter Break'), m(21, 'Stuttgart (A)')],
    },
  },
  {
    league: 'bundesliga', home: 'dortmund', away: 'leipzig', time: '14:30', venue: 'Signal Iduna Park', lineupsConfirmed: true, marketLean: [0.95, 1.14],
    schedule: {
      home: [m(-7, 'Freiburg (A)', 'League', 'W 1-0'), m(14, 'Winter break', 'Winter Break'), m(21, 'Schalke (A)', 'Derby')],
      away: [m(-7, 'Hoffenheim (H)', 'League', 'L 1-2'), m(14, 'Winter break', 'Winter Break'), m(21, 'Werder Bremen (H)')],
    },
  },
  {
    league: 'ligue1', home: 'psg', away: 'marseille', time: '19:45', venue: 'Parc des Princes', lineupsConfirmed: false, marketLean: [1.0, 0.98],
    schedule: {
      home: [m(-4, 'Coupe de France tie (A)', 'Cup', 'W 3-0'), m(8, 'Paris FC (A)', 'Derby'), m(12, 'Lille (H)')],
      away: [m(-6, 'Nice (H)', 'League', 'W 2-1'), m(7, 'Lens (A)'), m(11, 'Lorient (H)')],
    },
  },
  {
    league: 'ligaportugal', home: 'sporting', away: 'porto', time: '20:15', venue: 'Estádio José Alvalade', lineupsConfirmed: false, marketLean: [0.97, 0.98],
    schedule: {
      home: [m(-7, 'Arouca (A)', 'League', 'W 3-0'), m(7, 'Gil Vicente (H)'), m(11, 'Estoril (A)')],
      away: [m(-7, 'Rio Ave (H)', 'League', 'W 2-0'), m(7, 'Famalicão (A)'), m(11, 'Santa Clara (H)')],
    },
  },
  {
    league: 'ligaportugal', home: 'benfica', away: 'braga', time: '18:00', venue: 'Estádio da Luz', lineupsConfirmed: true, marketLean: [1.0, 0.95],
    schedule: {
      home: [m(-7, 'Casa Pia (A)', 'League', 'W 2-0'), m(6, 'Moreirense (H)'), m(10, 'Nacional (A)')],
      away: [m(-3, 'Europa League tie (H)', 'Europa League', 'D 0-0'), m(4, 'Vitória SC (A)', 'Derby'), m(8, 'Alverca (H)')],
    },
  },
]
