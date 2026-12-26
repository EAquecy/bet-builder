import type { Coach } from './types'

/**
 * Editorial coach profiles. Club appointments were checked in December 2026 against league pages last
 * updated between September and November 2026. Formation and style are a reading of each coach's usual
 * approach, not measured data. The live adapter looks coaches up here by surname.
 */
export const COACHES = {
  alonso: { name: 'Xabi Alonso', formation: '3-4-2-1', inPossession: '3-2-5', styles: ['Positional Play', 'Bait-the-Press'], record: 'Unbeaten Bundesliga title and DFB-Pokal with Leverkusen, 2023-24.' },
  arteta: { name: 'Mikel Arteta', formation: '4-3-3', inPossession: '3-2-5', styles: ['Positional Play', 'Compact Mid-Block'], record: 'FA Cup winner in 2020. In charge since December 2019.' },
  maresca: { name: 'Enzo Maresca', formation: '4-2-3-1', inPossession: '3-2-5', styles: ['Positional Play', 'Bait-the-Press'], record: 'Conference League and Club World Cup with Chelsea, 2025.' },
  jaissle: { name: 'Matthias Jaissle', formation: '4-2-2-2', styles: ['Vertical Counter-Press', 'Gegenpressing'], record: 'Two Austrian titles with Salzburg. AFC Champions League Elite winner, 2025.' },
  emery: { name: 'Unai Emery', formation: '4-4-2', styles: ['Compact Mid-Block', 'Bait-the-Press'], record: 'Four Europa League titles with Sevilla and Villarreal.' },
  hurzeler: { name: 'Fabian Hürzeler', formation: '4-2-3-1', styles: ['Bait-the-Press', 'Gegenpressing'], record: '2. Bundesliga champion with St. Pauli, 2024.' },
  flick: { name: 'Hansi Flick', formation: '4-2-3-1', styles: ['Gegenpressing', 'Vertical Counter-Press'], record: 'Champions League winner with Bayern, 2020. La Liga with Barcelona, 2025.' },
  simeone: { name: 'Diego Simeone', formation: '4-4-2', styles: ['Compact Mid-Block'], record: 'Two La Liga and two Europa League titles with Atlético.' },
  mourinho: { name: 'José Mourinho', formation: '4-2-3-1', styles: ['Compact Mid-Block'], record: 'Champions League winner with Porto and Inter.' },
  perez: { name: 'Iñigo Pérez', formation: '4-3-3', styles: ['Gegenpressing'], record: 'Took Rayo Vallecano into Europe in 2025.' },
  chivu: { name: 'Cristian Chivu', formation: '3-5-2', styles: ['Gegenpressing', 'Positional Play'], record: 'Primavera champion with Inter’s youth side, 2022.' },
  allegri: { name: 'Massimiliano Allegri', formation: '3-5-2', styles: ['Compact Mid-Block'], record: 'Six Serie A titles with Milan and Juventus.' },
  spalletti: { name: 'Luciano Spalletti', formation: '3-4-2-1', inPossession: '3-2-5', styles: ['Positional Play'], record: 'Serie A champion with Napoli, 2023.' },
  gasperini: { name: 'Gian Piero Gasperini', formation: '3-4-2-1', styles: ['Gegenpressing', 'Vertical Counter-Press'], record: 'Europa League winner with Atalanta, 2024.' },
  kompany: { name: 'Vincent Kompany', formation: '4-2-3-1', inPossession: '3-2-5', styles: ['Positional Play', 'Gegenpressing'], record: 'Bundesliga champion with Bayern, 2025.' },
  martineznovell: { name: 'Carles Martínez Novell', formation: '3-4-2-1', styles: ['Gegenpressing'], record: 'Toulouse head coach before joining Leverkusen in 2026.' },
  kovac: { name: 'Niko Kovač', formation: '3-4-2-1', styles: ['Compact Mid-Block'], record: 'DFB-Pokal with Frankfurt, 2018. Bundesliga with Bayern, 2019.' },
  demichelis: { name: 'Martín Demichelis', formation: '4-2-3-1', styles: ['Positional Play'], record: 'Argentine champion with River Plate, 2023.' },
  enrique: { name: 'Luis Enrique', formation: '4-3-3', inPossession: '3-2-5', styles: ['Positional Play', 'Gegenpressing'], record: 'Champions League winner with Barcelona and Paris.' },
  genesio: { name: 'Bruno Genesio', formation: '4-2-3-1', styles: ['Vertical Counter-Press'], record: 'Previously in charge of Lyon, Rennes and Lille.' },
  borges: { name: 'Rui Borges', formation: '4-2-3-1', styles: ['Positional Play'], record: 'Portuguese league and cup double with Sporting, 2025.' },
  farioli: { name: 'Francesco Farioli', formation: '4-3-3', styles: ['Bait-the-Press', 'Gegenpressing'], record: 'Previously in charge of Nice and Ajax.' },
  silva: { name: 'Marco Silva', formation: '4-2-3-1', styles: ['Compact Mid-Block'], record: 'Championship winner with Fulham, 2022.' },
  vicens: { name: 'Carlos Vicens', formation: '3-4-2-1', inPossession: '3-2-5', styles: ['Positional Play'], record: 'Former assistant at Manchester City.' },
} satisfies Record<string, Coach>

export type CoachKey = keyof typeof COACHES

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Matches a provider's coach name, such as "M. Arteta" or "Mikel Arteta Amatriain". */
export function findCoach(name: string): Coach | null {
  const words = plain(name).split(/[\s.]+/).filter(Boolean)
  for (const coach of Object.values(COACHES)) {
    const [first, ...rest] = plain(coach.name).split(' ')
    const surnameMatches = rest.length > 0 && rest.every((w) => words.includes(w))
    if (surnameMatches && words[0]?.[0] === first![0]) return coach
  }
  return null
}
