import type { CoachKey } from '../coaches'

export interface SampleTeam {
  name: string
  short: string
  coach: CoachKey
  /** Goals scored and conceded relative to the league average. Invented for the sample slate. */
  attack: number
  defence: number
  corners: [won: number, conceded: number]
  position: number
  continuity: number
}

export const TEAMS = {
  chelsea: { name: 'Chelsea', short: 'Chelsea', coach: 'alonso', attack: 1.2, defence: 0.95, corners: [5.6, 4.6], position: 5, continuity: 0.45 },
  arsenal: { name: 'Arsenal', short: 'Arsenal', coach: 'arteta', attack: 1.42, defence: 0.62, corners: [6.5, 3.4], position: 1, continuity: 0.64 },
  mancity: { name: 'Manchester City', short: 'Man City', coach: 'maresca', attack: 1.45, defence: 0.76, corners: [6.7, 3.5], position: 2, continuity: 0.36 },
  newcastle: { name: 'Newcastle United', short: 'Newcastle', coach: 'jaissle', attack: 1.12, defence: 0.98, corners: [5.6, 5.0], position: 8, continuity: 0.55 },
  villa: { name: 'Aston Villa', short: 'Aston Villa', coach: 'emery', attack: 1.14, defence: 0.9, corners: [4.8, 4.9], position: 6, continuity: 0.64 },
  brighton: { name: 'Brighton & Hove Albion', short: 'Brighton', coach: 'hurzeler', attack: 1.12, defence: 1.08, corners: [5.2, 5.1], position: 9, continuity: 0.36 },
  barcelona: { name: 'Barcelona', short: 'Barcelona', coach: 'flick', attack: 1.85, defence: 0.88, corners: [6.6, 3.8], position: 1, continuity: 0.55 },
  atletico: { name: 'Atlético Madrid', short: 'Atlético', coach: 'simeone', attack: 1.22, defence: 0.74, corners: [5.0, 4.5], position: 4, continuity: 0.45 },
  realmadrid: { name: 'Real Madrid', short: 'Real Madrid', coach: 'mourinho', attack: 1.52, defence: 0.72, corners: [6.0, 4.0], position: 2, continuity: 0.55 },
  villarreal: { name: 'Villarreal', short: 'Villarreal', coach: 'perez', attack: 1.22, defence: 0.96, corners: [5.1, 5.0], position: 5, continuity: 0.36 },
  inter: { name: 'Inter', short: 'Inter', coach: 'chivu', attack: 1.55, defence: 0.72, corners: [6.2, 3.9], position: 1, continuity: 0.64 },
  napoli: { name: 'Napoli', short: 'Napoli', coach: 'allegri', attack: 1.08, defence: 0.7, corners: [5.2, 4.2], position: 3, continuity: 0.55 },
  juventus: { name: 'Juventus', short: 'Juventus', coach: 'spalletti', attack: 1.18, defence: 0.76, corners: [5.8, 4.0], position: 4, continuity: 0.36 },
  roma: { name: 'Roma', short: 'Roma', coach: 'gasperini', attack: 1.1, defence: 0.74, corners: [5.2, 4.4], position: 5, continuity: 0.45 },
  bayern: { name: 'Bayern Munich', short: 'Bayern', coach: 'kompany', attack: 2.05, defence: 0.68, corners: [7.0, 3.2], position: 1, continuity: 0.55 },
  leverkusen: { name: 'Bayer Leverkusen', short: 'Leverkusen', coach: 'martineznovell', attack: 1.22, defence: 0.98, corners: [5.4, 4.8], position: 5, continuity: 0.18 },
  dortmund: { name: 'Borussia Dortmund', short: 'Dortmund', coach: 'kovac', attack: 1.26, defence: 0.86, corners: [5.3, 4.5], position: 2, continuity: 0.45 },
  leipzig: { name: 'RB Leipzig', short: 'Leipzig', coach: 'demichelis', attack: 1.2, defence: 0.94, corners: [5.6, 4.7], position: 4, continuity: 0.27 },
  psg: { name: 'Paris Saint-Germain', short: 'PSG', coach: 'enrique', attack: 1.72, defence: 0.68, corners: [6.6, 3.4], position: 1, continuity: 0.64 },
  marseille: { name: 'Marseille', short: 'Marseille', coach: 'genesio', attack: 1.32, defence: 0.94, corners: [5.4, 4.6], position: 3, continuity: 0.18 },
  sporting: { name: 'Sporting CP', short: 'Sporting', coach: 'borges', attack: 1.6, defence: 0.66, corners: [6.4, 3.5], position: 2, continuity: 0.45 },
  porto: { name: 'FC Porto', short: 'Porto', coach: 'farioli', attack: 1.48, defence: 0.56, corners: [6.2, 3.3], position: 1, continuity: 0.27 },
  benfica: { name: 'Benfica', short: 'Benfica', coach: 'silva', attack: 1.55, defence: 0.64, corners: [6.3, 3.4], position: 3, continuity: 0.36 },
  braga: { name: 'Braga', short: 'Braga', coach: 'vicens', attack: 1.3, defence: 0.86, corners: [5.7, 4.2], position: 4, continuity: 0.36 },
} satisfies Record<string, SampleTeam>

export type TeamKey = keyof typeof TEAMS
