import type { LeagueId } from '../types'

/** Short display name, then the other spellings used by openfootball and football-data.co.uk. */
const CLUBS: Record<LeagueId, string[][]> = {
  epl: [
    ['Bournemouth', 'AFC Bournemouth'], ['Arsenal', 'Arsenal FC'], ['Aston Villa', 'Aston Villa FC'], ['Brentford', 'Brentford FC'],
    ['Brighton', 'Brighton & Hove Albion FC', 'Brighton and Hove Albion'], ['Burnley', 'Burnley FC'], ['Chelsea', 'Chelsea FC'], ['Coventry', 'Coventry City FC'],
    ['Crystal Palace', 'Crystal Palace FC'], ['Everton', 'Everton FC'], ['Fulham', 'Fulham FC'], ['Hull', 'Hull City AFC'],
    ['Ipswich', 'Ipswich Town FC'], ['Leeds', 'Leeds United FC'], ['Leicester', 'Leicester City FC'], ['Liverpool', 'Liverpool FC'],
    ['Luton', 'Luton Town FC'], ['Man City', 'Manchester City FC'], ['Man United', 'Manchester United FC', 'Man Utd'], ['Newcastle', 'Newcastle United FC'],
    ['Nottingham Forest', 'Nottingham Forest FC', "Nott'm Forest", 'Nottingham'], ['Sheffield United', 'Sheffield United FC'], ['Southampton', 'Southampton FC'],
    ['Sunderland', 'Sunderland AFC'], ['Tottenham', 'Tottenham Hotspur FC', 'Spurs'], ['West Ham', 'West Ham United FC'], ['Wolves', 'Wolverhampton Wanderers FC', 'Wolverhampton'],
  ],
  championship: [
    ['Birmingham', 'Birmingham City FC'], ['Blackburn', 'Blackburn Rovers FC'], ['Blackpool', 'Blackpool FC'], ['Bolton', 'Bolton Wanderers FC'], ['Bristol City', 'Bristol City FC'],
    ['Burnley', 'Burnley FC'], ['Cardiff', 'Cardiff City FC'], ['Charlton', 'Charlton Athletic FC'], ['Coventry', 'Coventry City FC'], ['Derby', 'Derby County FC'],
    ['Huddersfield', 'Huddersfield Town AFC'], ['Hull', 'Hull City AFC'], ['Ipswich', 'Ipswich Town FC'], ['Leeds', 'Leeds United FC'], ['Leicester', 'Leicester City FC'],
    ['Lincoln', 'Lincoln City FC'], ['Luton', 'Luton Town FC'], ['Middlesbrough', 'Middlesbrough FC'], ['Millwall', 'Millwall FC'], ['Norwich', 'Norwich City FC'],
    ['Oxford', 'Oxford United FC'], ['Plymouth', 'Plymouth Argyle FC'], ['Portsmouth', 'Portsmouth FC'], ['Preston', 'Preston North End FC'], ['QPR', 'Queens Park Rangers FC'],
    ['Reading', 'Reading FC'], ['Rotherham', 'Rotherham United FC'], ['Sheffield United', 'Sheffield United FC', 'Sheffield Utd'], ['Sheffield Wednesday', 'Sheffield Wednesday FC', 'Sheffield Weds'],
    ['Southampton', 'Southampton FC'], ['Stoke', 'Stoke City FC'], ['Sunderland', 'Sunderland AFC'], ['Swansea', 'Swansea City AFC'], ['Watford', 'Watford FC'],
    ['West Brom', 'West Bromwich Albion FC', 'West Bromwich'], ['West Ham', 'West Ham United FC'], ['Wigan', 'Wigan Athletic FC'], ['Wolves', 'Wolverhampton Wanderers FC', 'Wolverhampton'], ['Wrexham', 'Wrexham AFC'],
  ],
  laliga: [
    ['Athletic Club', 'Ath Bilbao'], ['Osasuna', 'CA Osasuna'], ['Atlético', 'Club Atlético de Madrid', 'Atlético de Madrid', 'Atlético Madrid', 'Ath Madrid', 'Atletico Madrid', 'Atleti'], ['Alavés', 'Deportivo Alavés', 'Alaves'],
    ['Elche', 'Elche CF'], ['Barcelona', 'FC Barcelona'], ['Getafe', 'Getafe CF'], ['Levante', 'Levante UD'], ['Málaga', 'Málaga CF', 'Malaga'],
    ['Celta Vigo', 'RC Celta de Vigo', 'Celta'], ['Deportivo La Coruña', 'RC Deportivo La Coruña', 'Deportivo de A Coruña', 'RC Deportivo', 'Deportivo', 'La Coruna'], ['Espanyol', 'RCD Espanyol de Barcelona', 'Espanol'],
    ['Rayo Vallecano', 'Rayo Vallecano de Madrid', 'Vallecano'], ['Real Betis', 'Real Betis Balompié', 'Betis'], ['Real Madrid', 'Real Madrid CF'],
    ['Racing Santander', 'Real Racing Club de Santander', 'R. Racing Club', 'Real Racing Club', 'Santander'], ['Real Sociedad', 'Real Sociedad de Fútbol', 'Sociedad'], ['Sevilla', 'Sevilla FC'],
    ['Valencia', 'Valencia CF'], ['Villarreal', 'Villarreal CF'], ['Leganés', 'CD Leganés', 'Leganes'], ['Cádiz', 'Cádiz CF', 'Cadiz'], ['Girona', 'Girona FC'],
    ['Granada', 'Granada CF'], ['Mallorca', 'RCD Mallorca'], ['Real Oviedo', 'Oviedo'], ['Valladolid', 'Real Valladolid CF'], ['Almería', 'UD Almería', 'Almeria'],
    ['Las Palmas', 'UD Las Palmas'],
  ],
  seriea: [
    ['AC Milan', 'Milan'], ['Monza', 'AC Monza'], ['Fiorentina', 'ACF Fiorentina'], ['Roma', 'AS Roma'], ['Atalanta', 'Atalanta BC'], ['Bologna', 'Bologna FC 1909'],
    ['Cagliari', 'Cagliari Calcio'], ['Como', 'Como 1907'], ['Inter', 'FC Internazionale Milano', 'Internazionale'], ['Frosinone', 'Frosinone Calcio'], ['Genoa', 'Genoa CFC'],
    ['Juventus', 'Juventus FC'], ['Parma', 'Parma Calcio 1913'], ['Lazio', 'SS Lazio'], ['Napoli', 'SSC Napoli'], ['Torino', 'Torino FC'], ['Lecce', 'US Lecce'],
    ['Sassuolo', 'US Sassuolo Calcio'], ['Udinese', 'Udinese Calcio'], ['Venezia', 'Venezia FC'], ['Pisa', 'AC Pisa 1909'], ['Empoli', 'Empoli FC'],
    ['Verona', 'Hellas Verona FC'], ['Spezia', 'Spezia Calcio'], ['Sampdoria', 'UC Sampdoria'], ['Cremonese', 'US Cremonese'], ['Salernitana', 'US Salernitana 1919'],
  ],
  bundesliga: [
    ['Köln', '1. FC Köln', 'FC Koln', 'FC Cologne'], ['Union Berlin', '1. FC Union Berlin'], ['Mainz', '1. FSV Mainz 05'], ['Leverkusen', 'Bayer 04 Leverkusen', 'Bayer Leverkusen'],
    ['Dortmund', 'Borussia Dortmund', 'B. Dortmund'], ['Mönchengladbach', 'Borussia Mönchengladbach', "M'gladbach", "Borussia M'gladbach"], ['Frankfurt', 'Eintracht Frankfurt', 'Ein Frankfurt'],
    ['Augsburg', 'FC Augsburg'], ['Bayern', 'FC Bayern München', 'Bayern München', 'Bayern Munich'], ['Schalke', 'FC Schalke 04', 'Schalke 04'], ['Hamburg', 'Hamburger SV', 'Hamburg SV'],
    ['Leipzig', 'RB Leipzig'], ['Freiburg', 'SC Freiburg'], ['Paderborn', 'SC Paderborn 07'], ['Elversberg', 'SV 07 Elversberg', 'SV Elversberg'], ['Werder Bremen', 'SV Werder Bremen'],
    ['Hoffenheim', 'TSG 1899 Hoffenheim', 'TSG Hoffenheim'], ['Stuttgart', 'VfB Stuttgart'], ['Heidenheim', '1. FC Heidenheim 1846', '1. FC Heidenheim'], ['St. Pauli', 'FC St. Pauli 1910', 'St Pauli'],
    ['Hertha', 'Hertha BSC'], ['Holstein Kiel'], ['Darmstadt', 'SV Darmstadt 98'], ['Bochum', 'VfL Bochum 1848'], ['Wolfsburg', 'VfL Wolfsburg'],
  ],
  ligue1: [
    ['Auxerre', 'AJ Auxerre'], ['Monaco', 'AS Monaco FC', 'AS Monaco'], ['Angers', 'Angers SCO'], ['Troyes', 'ES Troyes AC', 'ESTAC Troyes'], ['Lorient', 'FC Lorient'],
    ['Le Havre', 'Le Havre AC', 'Havre Athletic Club'], ['Le Mans', 'Le Mans FC'], ['Lille', 'Lille OSC', 'LOSC Lille'], ['Nice', 'OGC Nice'], ['Lyon', 'Olympique Lyonnais'],
    ['Marseille', 'Olympique de Marseille', 'Olympique Marseille'], ['Paris FC'], ['PSG', 'Paris Saint-Germain FC', 'Paris Saint-Germain', 'Paris SG', 'Paris'],
    ['Strasbourg', 'RC Strasbourg Alsace', 'RC Strasbourg'], ['Lens', 'Racing Club de Lens', 'RC Lens'], ['Brest', 'Stade Brestois 29', 'Stade Brestois'],
    ['Rennes', 'Stade Rennais FC 1901', 'Stade Rennais', 'Stade Rennais FC'], ['Toulouse', 'Toulouse FC'], ['Ajaccio', 'AC Ajaccio'], ['Saint-Étienne', 'AS Saint-Étienne', 'St Etienne'],
    ['Clermont', 'Clermont Foot 63'], ['Metz', 'FC Metz'], ['Nantes', 'FC Nantes'], ['Montpellier', 'Montpellier HSC'], ['Reims', 'Stade de Reims'],
  ],
  ligaportugal: [
    ['Académico de Viseu', 'Académico de Viseu FC', 'Academico Viseu', 'Ac. Viseu', 'Académico Viseu FC', 'Académico'], ['Nacional', 'CD Nacional', 'C.D. Nacional'], ['Santa Clara', 'CD Santa Clara', 'Santa Clara Azores'],
    ['Estrela da Amadora', 'CF Estrela da Amadora', 'CF Estrela Amadora', 'Estrela Amadora', 'Estrela'], ['Marítimo', 'CS Marítimo', 'Marítimo M.', 'Maritimo'], ['Casa Pia', 'Casa Pia AC'], ['Alverca', 'FC Alverca', 'Alverca Futebol', 'FC Alverca SAD'],
    ['Arouca', 'FC Arouca'], ['Famalicão', 'FC Famalicão', 'FC Famalicao', 'Famalicao'], ['Porto', 'FC Porto'], ['Estoril', 'GD Estoril Praia', 'GD Estoril', 'Estoril Praia'],
    ['Gil Vicente', 'Gil Vicente FC'], ['Moreirense', 'Moreirense FC'], ['Rio Ave', 'Rio Ave FC'], ['Benfica', 'Sport Lisboa e Benfica', 'SL Benfica'],
    ['Braga', 'Sporting Clube de Braga', 'Sporting Braga', 'Sp Braga', 'SC Braga'], ['Sporting', 'Sporting Clube de Portugal', 'Sporting CP', 'Sp Lisbon'],
    ['Vitória SC', 'Vitória Guimarães', 'Vitória de Guimaraes', 'Vitoria Guimaraes', 'Guimaraes'], ['AVS', 'AFS', 'AVS - Futebol SAD'], ['Boavista', 'Boavista FC'], ['Tondela', 'CD Tondela'], ['Vizela', 'FC Vizela'], ['Chaves', 'GD Chaves'],
    ['Paços de Ferreira', 'Pacos Ferreira'], ['Portimonense', 'Portimonense SC'], ['Farense', 'SC Farense'],
  ],
  eredivisie: [
    ['ADO Den Haag', 'Den Haag'], ['Ajax', 'AFC Ajax', 'Ajax Amsterdam'], ['AZ', 'AZ Alkmaar'], ['Cambuur', 'SC Cambuur', 'SC Cambuur-Leeuwarden', 'SC Cambuur Leeuwarden'],
    ['Excelsior', 'SBV Excelsior', 'Excelsior Rotterdam'], ['Feyenoord', 'Feyenoord Rotterdam'], ['Fortuna Sittard', 'For Sittard', 'Sittard'], ['Go Ahead Eagles', 'G.A. Eagles'],
    ['Groningen', 'FC Groningen'], ['Heerenveen', 'SC Heerenveen', 'sc Heerenveen'], ['NEC Nijmegen', 'NEC', 'N.E.C.', 'N.E.C. Nijmegen', 'Nijmegen'], ['PEC Zwolle', 'Zwolle'],
    ['PSV', 'PSV Eindhoven'], ['Sparta Rotterdam'], ['Telstar', 'SC Telstar', 'Telstar 1963'], ['Twente', 'FC Twente', "FC Twente '65", 'FC Twente Enschede'], ['Utrecht', 'FC Utrecht'],
    ['Willem II', 'Willem II Tilburg'], ['Almere City', 'Almere City FC'], ['Emmen', 'FC Emmen'], ['Heracles', 'Heracles Almelo'], ['NAC Breda'], ['RKC Waalwijk', 'Waalwijk'],
    ['Vitesse', 'SBV Vitesse'], ['Volendam', 'FC Volendam'],
  ],
  superlig: [
    ['Alanyaspor'], ['Amedspor', 'Amed SFK'], ['Başakşehir', 'İstanbul Başakşehir', 'Istanbul Basaksehir', 'Başakşehir FK', 'Buyuksehyr'], ['Beşiktaş', 'Beşiktaş JK', 'Besiktas'],
    ['Çorum', 'Çorum FK', 'Corum'], ['Erzurumspor', 'Erzurumspor FK', 'Erzurum BB'], ['Eyüpspor', 'Eyupspor'], ['Fenerbahçe', 'Fenerbahce'], ['Galatasaray'], ['Gaziantep', 'Gaziantep FK'],
    ['Gençlerbirliği', 'Gençlerbirligi', 'Genclerbirligi'], ['Göztepe', 'Goztepe', 'Goztep'], ['Kasımpaşa', 'Kasımpaşa SK', 'Kasimpasa'], ['Kocaelispor'], ['Konyaspor'],
    ['Rizespor', 'Çaykur Rizespor', 'Caykur Rizespor'], ['Samsunspor'], ['Trabzonspor'], ['Adana Demirspor', 'Ad. Demirspor'], ['Ankaragücü', 'Ankaragucu'], ['Antalyaspor'],
    ['Bodrum', 'Bodrum FK', 'Bodrumspor'], ['Giresunspor'], ['Hatayspor'], ['İstanbulspor', 'Istanbulspor'], ['Karagümrük', 'Fatih Karagümrük', 'Karagumruk'], ['Kayserispor'],
    ['Pendikspor'], ['Sivasspor'], ['Ümraniyespor', 'Umraniyespor'],
  ],
  scotland: [
    ['Aberdeen', 'Aberdeen FC'], ['Celtic', 'Celtic FC'], ['Dundee', 'Dundee FC'], ['Dundee United', 'Dundee Utd'], ['Falkirk', 'Falkirk FC'], ['Hearts', 'Heart of Midlothian', 'Heart of Midlothian FC'],
    ['Hibernian', 'Hibernian FC'], ['Kilmarnock', 'Kilmarnock FC'], ['Livingston', 'Livingston FC'], ['Motherwell', 'Motherwell FC'], ['Rangers', 'Rangers FC'],
    ['Ross County', 'Ross County FC'], ['St Johnstone', 'St. Johnstone FC'], ['St Mirren', 'St. Mirren FC', 'St Mirren FC'],
  ],
  cymru: [
    ['Airbus UK', 'Airbus', 'Airbus UK Broughton'], ['Ammanford'], ['Barry Town', 'Barry', 'Barry Town United FC'], ['Briton Ferry'], ['Caernarfon', 'Caernarfon Town FC'], ['Cambrian United'], ['Cardiff Met', 'Cardiff Metropolitan', 'Cardiff Metropolitan University FC'],
    ['Colwyn Bay'], ['Connah’s Quay', 'Connahs Q.', 'Connah`s Quay Nomads FC'], ['Flint Town', 'Flint', 'Flint Town United'], ['Haverfordwest', 'Haverfordwest County AFC'], ['Holywell', 'Holywell Town'], ['Llandudno', 'Llandudno FC'], ['Penybont', 'Pen-y-Bont FC'], ['The New Saints', 'TNS', 'The New Saints FC'], ['Trefelin', 'Trefelin BGC'],
  ],
}

const lookup = new Map(
  Object.entries(CLUBS).flatMap(([league, clubs]) => clubs.flatMap((names) => names.flatMap((n) => [n, n.replace(/ A?FC$/, '')].map((x) => [`${league}:${x}`, names[0]!] as const)))),
)

export const isKnownClub = (league: LeagueId, name: string) => lookup.has(`${league}:${name.trim()}`)

/** One name per club across sources. An unlisted club keeps the source's own spelling. */
export const clubName = (league: LeagueId, name: string) => lookup.get(`${league}:${name.trim()}`) ?? name.trim()

export const knownClubs = () => [...new Set(lookup.values())]
