import type { Coach, LeagueId } from './types'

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
  farke: { name: 'Daniel Farke', formation: '4-2-3-1', styles: ['Positional Play'], record: 'Three Championship titles with Norwich and Leeds.' },
  moyes: { name: 'David Moyes', formation: '4-2-3-1', styles: ['Compact Mid-Block'], record: 'Conference League winner with West Ham, 2023.' },
  lebris: { name: 'Régis Le Bris', formation: '4-3-3', styles: ['Compact Mid-Block'], record: 'Won promotion with Sunderland, 2025.' },
  dezerbi: { name: 'Roberto De Zerbi', formation: '4-2-3-1', styles: ['Bait-the-Press', 'Positional Play'], record: 'Previously in charge of Brighton and Marseille.' },
  rose: { name: 'Marco Rose', formation: '4-2-2-2', styles: ['Gegenpressing', 'Vertical Counter-Press'], record: 'DFB-Pokal winner with Leipzig, 2023.' },
  iraola: { name: 'Andoni Iraola', formation: '4-2-3-1', styles: ['Gegenpressing', 'Vertical Counter-Press'], record: 'Previously in charge of Rayo Vallecano and Bournemouth.' },
  glasner: { name: 'Oliver Glasner', formation: '3-4-2-1', styles: ['Vertical Counter-Press', 'Compact Mid-Block'], record: 'Europa League with Frankfurt, 2022. FA Cup with Crystal Palace, 2025.' },
  pochettino: { name: 'Mauricio Pochettino', formation: '4-2-3-1', styles: ['Gegenpressing'], record: 'Ligue 1 champion with Paris, 2022.' },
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

/** A coach whose name is on file but whose style is not. */
const plainCoach = (name: string): Coach => ({ name, formation: null, styles: [], record: 'No style profile is held for this coach yet.' })

const TEAM_COACHES: Record<LeagueId, Record<string, CoachKey | { name: string }>> = {
  epl: {
    Arsenal: 'arteta', 'Aston Villa': 'emery', Leeds: 'farke', Sunderland: 'lebris', Brighton: 'hurzeler', Coventry: { name: 'Frank Lampard' }, Everton: 'moyes',
    Hull: { name: 'Sergej Jakirović' }, Brentford: { name: 'Keith Andrews' }, 'Man United': 'pochettino', Tottenham: 'dezerbi', Bournemouth: 'rose', Liverpool: 'iraola',
    'Crystal Palace': { name: 'Pierre Sage' }, 'Man City': 'maresca', Chelsea: 'alonso', 'Nottingham Forest': 'glasner',
    Fulham: { name: 'Álvaro Arbeloa' }, Newcastle: 'jaissle',
  },
  // Checked against 26 December match previews. Interim and stand-in coaches are included.
  championship: Object.fromEntries(
    Object.entries({
      Bolton: 'Steven Schumacher', Burnley: 'Fabio Celestini', Middlesbrough: 'Kim Hellberg', Blackburn: 'Damien Johnson', Cardiff: 'Brian Barry-Murphy', Millwall: 'Alex Neil',
      Charlton: 'Nathan Jones', Southampton: 'Tonda Eckert', Lincoln: 'Alan Sheehan', 'West Brom': 'James Morrison', Portsmouth: 'John Mousinho', Watford: 'Edward Iordănescu',
      Preston: 'Graham Alexander', Derby: 'John Eustace', QPR: 'Julien Stéphan', 'Bristol City': 'Louis Carey', Stoke: 'Mark Robins', Wrexham: 'Phil Parkinson', 'West Ham': 'Scott Parker',
      Norwich: 'Ryan Garry', Wolves: 'César Peixoto', Swansea: 'Freyr Alexandersson',
    }).map(([club, name]) => [club, { name }]),
  ),
  // From Bzzoiro's fixtures of 2 January 2027.
  eredivisie: Object.fromEntries(
    Object.entries({
      'ADO Den Haag': 'Maurice Steijn', Ajax: 'Míchel', AZ: 'Leeroy Echteld', Cambuur: 'Johan Plat', Excelsior: 'Ruben den Uil', Feyenoord: 'Pascal Jansen', 'Fortuna Sittard': 'Danny Buijs',
      'Go Ahead Eagles': 'Joseph Oosting', Groningen: 'Dick Lukkien', Heerenveen: 'Robin Veldman', 'NEC Nijmegen': 'Christian Titz', 'PEC Zwolle': 'Alex Pastoor', PSV: 'Peter Bosz',
      'Sparta Rotterdam': 'Rogier Meijer', Telstar: 'Henk Brugge', Twente: 'John van den Brom', Utrecht: 'Mark Otten', 'Willem II': 'Jurgen Streppel',
    }).map(([club, name]) => [club, { name }]),
  ),
  // Çorum let two coaches go before the winter break, so theirs is left open.
  superlig: Object.fromEntries(
    Object.entries({
      Galatasaray: 'Okan Buruk', 'Fenerbahçe': 'Emre Belözoğlu', 'Beşiktaş': 'Vincenzo Italiano', Trabzonspor: 'Thomas Reis', 'Başakşehir': 'Nuri Şahin', Samsunspor: 'Nenad Bjelica',
      'Göztepe': 'Stanimir Stoilov', Konyaspor: 'İlhan Palut', Alanyaspor: 'Uğur Uçar', Rizespor: 'Recep Uçar', 'Kasımpaşa': 'Alfred Schreuder', Kocaelispor: 'Selçuk İnan',
      Erzurumspor: 'Serkan Özbalta', Amedspor: 'Besnik Hasi', Gaziantep: 'Volkan Demirel', 'Gençlerbirliği': 'Çağdaş Atan', 'Eyüpspor': 'Mustafa Dalcı',
    }).map(([club, name]) => [club, { name }]),
  ),
  scotland: Object.fromEntries(
    Object.entries({
      Celtic: 'Martin O’Neill', Motherwell: 'Alfred Johansson', 'St Mirren': 'Craig McLeish', Kilmarnock: 'David Gray', Rangers: 'Derek McInnes', 'St Johnstone': 'Simo Valakari',
      Aberdeen: 'Mario Frick', Falkirk: 'John McGlynn', 'Dundee United': 'Jim Goodwin',
    }).map(([club, name]) => [club, { name }]),
  ),
  cymru: {},
  laliga: {
    Barcelona: 'flick', 'Atlético': 'simeone', 'Real Madrid': 'mourinho', Villarreal: 'perez', 'Athletic Club': { name: 'Edin Terzić' }, Osasuna: { name: 'Jagoba Arrasate' },
    Elche: { name: 'Eduardo Coudet' }, 'Rayo Vallecano': { name: 'Beñat San José' }, Valencia: { name: 'Javier Aguirre' },
  },
  seriea: {
    Inter: 'chivu', Napoli: 'allegri', Juventus: 'spalletti', Roma: 'gasperini', 'AC Milan': { name: 'Rúben Amorim' }, Lazio: { name: 'Gennaro Gattuso' },
    Sassuolo: { name: 'Alberto Aquilani' }, Fiorentina: { name: 'Paolo Vanoli' }, Atalanta: { name: 'Maurizio Sarri' }, Torino: { name: 'Ignazio Abate' },
    Monza: { name: 'Ivan Jurić' }, Bologna: { name: 'Raffaele Palladino' }, Parma: { name: 'Alberto Gilardino' }, Venezia: { name: 'Davide Nicola' },
  },
  bundesliga: {
    Bayern: 'kompany', Leverkusen: 'martineznovell', Dortmund: 'kovac', Leipzig: 'demichelis', 'Union Berlin': { name: 'Jess Thorup' }, Frankfurt: { name: 'Adi Hütter' },
    'Mönchengladbach': { name: 'Alexander Blessin' },
  },
  ligue1: {
    PSG: 'enrique', Marseille: 'genesio', Lyon: { name: 'Paulo Fonseca' }, Monaco: { name: 'Filipe Luís' }, Lorient: { name: 'Alexandre Dujeux' }, Toulouse: { name: 'Jens Berthel Askou' },
    Auxerre: { name: 'Will Still' }, Lille: { name: 'Davide Ancelotti' }, Angers: { name: 'Stéphane Gilli' }, Nice: { name: 'Olivier Pantaloni' }, Brest: { name: 'Julien Lachuer' },
    Strasbourg: { name: 'Hugo Oliveira' }, 'Paris FC': { name: 'Liam Rosenior' }, Rennes: { name: 'Walid Regragui' },
  },
  ligaportugal: {
    Porto: 'farioli', Sporting: 'borges', Benfica: 'silva', Braga: 'vicens', 'Famalicão': { name: 'Carlos Carvalhal' }, 'Gil Vicente': { name: 'Luís Pinto' },
    Moreirense: { name: 'Vasco Botelho da Costa' }, Arouca: { name: 'Vasco Seabra' }, 'Vitória SC': { name: 'Tiago Margarido' }, Estoril: { name: 'Vasco Matos' },
    Alverca: { name: 'Sérgio Ferreira' }, 'Rio Ave': { name: 'Sotiris Sylaidopoulos' }, 'Santa Clara': { name: 'Petit' }, Nacional: { name: 'João Gião' },
    'Estrela da Amadora': { name: 'Pepa' }, 'Casa Pia': { name: 'Filipe Coelho' }, 'Marítimo': { name: 'Mitchell van der Gaag' }, 'Académico de Viseu': { name: 'Bruno Pinheiro' },
  },
}

/** Null when the current coach could not be confirmed. */
export function teamCoach(league: LeagueId, club: string): Coach | null {
  const entry = TEAM_COACHES[league][club]
  if (!entry) return null
  return typeof entry === 'string' ? COACHES[entry] : plainCoach(entry.name)
}

/** Uses the stored profile when the name matches one. */
export const namedCoach = (name: string): Coach => findCoach(name) ?? plainCoach(name)
