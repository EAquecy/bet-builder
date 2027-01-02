/** Home shirt colors by club, for drawing shirts. No crests or sponsor marks. */
export type Pattern = 'plain' | 'stripes' | 'hoops' | 'halves' | 'sleeves' | 'sash' | 'band'

export interface Kit {
  shirt: string
  trim: string
  pattern: Pattern
}

const C = {
  red: '#d81e2c', wine: '#7a1f3d', claret: '#6d1a36', white: '#ffffff', black: '#1a1a1a', navy: '#14264f', blue: '#1f57c3', sky: '#7cc4ee',
  green: '#138a4b', yellow: '#fbd21f', orange: '#f47a20', purple: '#5b2d8e', gold: '#e3b23c', brown: '#5a3a26', gray: '#c9d1cc', teal: '#0d7f8c',
} as const
type Color = keyof typeof C

const KITS: Record<string, `${Color} ${Color} ${Pattern}`> = {
  // Premier League
  Arsenal: 'red white sleeves', 'Aston Villa': 'claret sky sleeves', Bournemouth: 'red black stripes', Brentford: 'red white stripes', Brighton: 'blue white stripes',
  Burnley: 'claret sky sleeves', Chelsea: 'blue white plain', Coventry: 'sky white plain', 'Crystal Palace': 'blue red stripes', Everton: 'blue white plain', Fulham: 'white black plain',
  Hull: 'orange black stripes', Ipswich: 'blue white sleeves', Leeds: 'white blue plain', Leicester: 'blue white plain', Liverpool: 'red white plain', Luton: 'orange navy plain',
  'Man City': 'sky white plain', 'Man United': 'red black plain', Newcastle: 'black white stripes', 'Nottingham Forest': 'red white plain', 'Sheffield United': 'red white stripes',
  Southampton: 'red white stripes', Sunderland: 'red white stripes', Tottenham: 'white navy plain', 'West Ham': 'claret sky sleeves', Wolves: 'gold black plain',
  // Championship
  Birmingham: 'blue white plain', Blackburn: 'blue white halves', Blackpool: 'orange white plain', Bolton: 'white navy plain', 'Bristol City': 'red white plain', Cardiff: 'blue white plain',
  Charlton: 'red white plain', Derby: 'white black plain', Huddersfield: 'blue white stripes', Lincoln: 'red white stripes', Middlesbrough: 'red white band', Millwall: 'navy white plain',
  Norwich: 'yellow green plain', Oxford: 'yellow navy plain', Plymouth: 'green white plain', Portsmouth: 'blue white plain', Preston: 'white navy plain', QPR: 'blue white hoops',
  Reading: 'blue white hoops', Rotherham: 'red white sleeves', 'Sheffield Wednesday': 'blue white stripes', Stoke: 'red white stripes', Swansea: 'white black plain', Watford: 'yellow black plain',
  'West Brom': 'navy white stripes', Wigan: 'blue white stripes', Wrexham: 'red white plain',
  // La Liga
  'Athletic Club': 'red white stripes', Osasuna: 'red navy plain', 'Atlético': 'red white stripes', 'Alavés': 'blue white stripes', Elche: 'white green band', Barcelona: 'blue wine stripes',
  Getafe: 'blue white plain', Levante: 'blue wine stripes', 'Málaga': 'sky white stripes', 'Celta Vigo': 'sky white plain', 'Deportivo La Coruña': 'blue white stripes', Espanyol: 'blue white stripes',
  'Rayo Vallecano': 'white red sash', 'Real Betis': 'green white stripes', 'Real Madrid': 'white gold plain', 'Racing Santander': 'white green plain', 'Real Sociedad': 'blue white stripes',
  Sevilla: 'white red plain', Valencia: 'white black plain', Villarreal: 'yellow navy plain', 'Leganés': 'blue white stripes', 'Cádiz': 'yellow blue plain', Girona: 'red white stripes',
  Granada: 'red white hoops', Mallorca: 'red black plain', 'Real Oviedo': 'blue white plain', Valladolid: 'purple white stripes', 'Almería': 'red white stripes', 'Las Palmas': 'yellow blue plain',
  // Serie A
  'AC Milan': 'red black stripes', Monza: 'red white plain', Fiorentina: 'purple white plain', Roma: 'wine gold plain', Atalanta: 'blue black stripes', Bologna: 'red navy stripes',
  Cagliari: 'red navy halves', Como: 'blue white plain', Inter: 'blue black stripes', Frosinone: 'yellow blue plain', Genoa: 'red navy halves', Juventus: 'white black stripes',
  Parma: 'white black plain', Lazio: 'sky white plain', Napoli: 'sky white plain', Torino: 'wine white plain', Lecce: 'yellow red stripes', Sassuolo: 'green black stripes',
  Udinese: 'white black stripes', Venezia: 'black orange plain', Pisa: 'blue black stripes', Empoli: 'blue white plain', Verona: 'blue yellow plain', Spezia: 'white black plain',
  Sampdoria: 'blue white band', Cremonese: 'red gray stripes', Salernitana: 'wine white plain',
  // Bundesliga
  'Köln': 'white red plain', 'Union Berlin': 'red white plain', Mainz: 'red white plain', Leverkusen: 'red black plain', Dortmund: 'yellow black plain', 'Mönchengladbach': 'white green plain',
  Frankfurt: 'black red plain', Augsburg: 'white red plain', Bayern: 'red white plain', Schalke: 'blue white plain', Hamburg: 'white blue plain', Leipzig: 'white red plain', Freiburg: 'red black plain',
  Paderborn: 'blue black plain', Elversberg: 'white black plain', 'Werder Bremen': 'green white plain', Hoffenheim: 'blue white plain', Stuttgart: 'white red band', Heidenheim: 'red blue plain',
  'St. Pauli': 'brown white plain', Hertha: 'blue white stripes', 'Holstein Kiel': 'blue white plain', Darmstadt: 'blue white plain', Bochum: 'blue white plain', Wolfsburg: 'green white plain',
  // Ligue 1
  Auxerre: 'white blue plain', Monaco: 'red white halves', Angers: 'white black stripes', Troyes: 'blue white plain', Lorient: 'orange black plain', 'Le Havre': 'sky navy plain', 'Le Mans': 'red gold plain',
  Lille: 'red navy plain', Nice: 'red black stripes', Lyon: 'white blue plain', Marseille: 'white sky plain', 'Paris FC': 'navy white plain', PSG: 'navy red band', Strasbourg: 'blue white plain',
  Lens: 'gold red stripes', Brest: 'red white plain', Rennes: 'red black plain', Toulouse: 'purple white plain', Ajaccio: 'red white plain', 'Saint-Étienne': 'green white plain', Clermont: 'red blue plain',
  Metz: 'wine white plain', Nantes: 'yellow green plain', Montpellier: 'navy orange plain', Reims: 'red white sleeves',
  // Liga Portugal
  'Académico de Viseu': 'black white plain', Nacional: 'black white stripes', 'Santa Clara': 'red white plain', 'Estrela da Amadora': 'red green stripes', 'Marítimo': 'red green stripes',
  'Casa Pia': 'black white plain', Alverca: 'red blue plain', Arouca: 'yellow blue plain', 'Famalicão': 'white blue plain', Porto: 'blue white stripes', Estoril: 'yellow blue plain', 'Gil Vicente': 'red blue plain',
  Moreirense: 'green white plain', 'Rio Ave': 'green white stripes', Benfica: 'red white plain', Braga: 'red white sleeves', Sporting: 'green white hoops', 'Vitória SC': 'white black plain', AVS: 'red white plain',
  Boavista: 'black white hoops', Tondela: 'yellow green plain', Vizela: 'blue white plain', Chaves: 'blue red stripes', 'Paços de Ferreira': 'yellow green plain', Portimonense: 'black white stripes', Farense: 'black white plain',
  // Eredivisie
  'ADO Den Haag': 'green yellow plain', Ajax: 'white red band', AZ: 'red white plain', Cambuur: 'yellow blue plain', Excelsior: 'red black halves', Feyenoord: 'red white halves',
  'Fortuna Sittard': 'yellow green plain', 'Go Ahead Eagles': 'red yellow plain', Groningen: 'white green plain', Heerenveen: 'blue white stripes', 'NEC Nijmegen': 'red black plain',
  'PEC Zwolle': 'blue white plain', PSV: 'red white stripes', 'Sparta Rotterdam': 'red white stripes', Telstar: 'white navy plain', Twente: 'red white plain', Utrecht: 'red white halves',
  'Willem II': 'red blue stripes', 'Almere City': 'red black plain', Emmen: 'red white plain', Heracles: 'black white stripes', 'NAC Breda': 'yellow black plain', 'RKC Waalwijk': 'yellow blue plain',
  Vitesse: 'yellow black stripes', Volendam: 'orange black plain',
  // Süper Lig
  Alanyaspor: 'orange green plain', Amedspor: 'green red plain', 'Başakşehir': 'orange navy plain', 'Beşiktaş': 'white black plain', 'Çorum': 'red black plain', Erzurumspor: 'blue white plain',
  'Eyüpspor': 'purple yellow plain', 'Fenerbahçe': 'navy yellow stripes', Galatasaray: 'red gold halves', Gaziantep: 'red black plain', 'Gençlerbirliği': 'red black halves', 'Göztepe': 'yellow red plain',
  'Kasımpaşa': 'navy white plain', Kocaelispor: 'green black plain', Konyaspor: 'green white plain', Rizespor: 'green blue plain', Samsunspor: 'red white plain', Trabzonspor: 'claret sky stripes',
  'Adana Demirspor': 'blue sky plain', 'Ankaragücü': 'yellow navy stripes', Antalyaspor: 'red white plain', Bodrum: 'green white plain', Giresunspor: 'green white plain', Hatayspor: 'wine white plain',
  'İstanbulspor': 'yellow black plain', 'Karagümrük': 'red black plain', Kayserispor: 'yellow red plain', Pendikspor: 'red white plain', Sivasspor: 'red white plain', 'Ümraniyespor': 'red white plain',
  // Scottish Premiership
  Aberdeen: 'red white plain', Celtic: 'green white hoops', Dundee: 'navy white plain', 'Dundee United': 'orange black plain', Falkirk: 'navy white plain', Hearts: 'wine white plain',
  Hibernian: 'green white sleeves', Kilmarnock: 'blue white stripes', Livingston: 'yellow black plain', Motherwell: 'gold wine band', Rangers: 'blue white plain', 'Ross County': 'navy white plain',
  'St Johnstone': 'blue white plain', 'St Mirren': 'black white stripes',
  // Cymru Premier. The other clubs keep the neutral shirt until their colors are confirmed.
  'Barry Town': 'yellow blue plain', Caernarfon: 'yellow green plain', 'Colwyn Bay': 'claret sky plain', 'The New Saints': 'green white hoops',
}

const FALLBACK: Kit = { shirt: C.gray, trim: C.navy, pattern: 'plain' }

export const hasKit = (club: string) => club in KITS

export function kitFor(club: string): Kit {
  const entry = KITS[club]
  if (!entry) return FALLBACK
  const [shirt, trim, pattern] = entry.split(' ') as [Color, Color, Pattern]
  return { shirt: C[shirt], trim: C[trim], pattern }
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
const distance = (a: string, b: string) => {
  const [x, y] = [rgb(a), rgb(b)]
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])
}

/** Shirts for one match. When they would clash, the away side wears a plain change shirt. */
export function matchKits(home: string, away: string): [Kit, Kit] {
  const [h, a] = [kitFor(home), kitFor(away)]
  if (distance(h.shirt, a.shirt) >= 90) return [h, a]
  const change = [a.trim, C.white, C.navy, C.yellow].find((c) => distance(c, h.shirt) >= 150)!
  return [h, { shirt: change, trim: a.shirt === change ? a.trim : a.shirt, pattern: 'plain' }]
}

