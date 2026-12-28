// Ligas de Segunda División auténticas para las 10 ligas de Sudamérica (CONMEBOL)
// y las 5 grandes ligas de Europa, cada una vinculada a su Primera División
// mediante `parentLeagueId` para ascensos y descensos reales.

export const SA_SECOND_LEAGUES = [
  { id: 'arg2', name: 'Primera Nacional', country: 'Argentina', flag: '🇦🇷', color: '#0284c7', region: 'sa', tier: 2, parentLeagueId: 'arg' },
  { id: 'bra2', name: 'Brasileirão Série B', country: 'Brasil', flag: '🇧🇷', color: '#16a34a', region: 'sa', tier: 2, parentLeagueId: 'bra' },
  { id: 'uru2', name: 'Segunda División UY', country: 'Uruguay', flag: '🇺🇾', color: '#0369a1', region: 'sa', tier: 2, parentLeagueId: 'uru' },
  { id: 'col2', name: 'Torneo BetPlay', country: 'Colombia', flag: '🇨🇴', color: '#ca8a04', region: 'sa', tier: 2, parentLeagueId: 'col' },
  { id: 'chi2', name: 'Primera B Chile', country: 'Chile', flag: '🇨🇱', color: '#b91c1c', region: 'sa', tier: 2, parentLeagueId: 'chi' },
  { id: 'per2', name: 'Liga 2 Perú', country: 'Perú', flag: '🇵🇪', color: '#991b1b', region: 'sa', tier: 2, parentLeagueId: 'per' },
  { id: 'ecu2', name: 'Serie B Ecuador', country: 'Ecuador', flag: '🇪🇨', color: '#a16207', region: 'sa', tier: 2, parentLeagueId: 'ecu', altitude: true },
  { id: 'par2', name: 'División Intermedia', country: 'Paraguay', flag: '🇵🇾', color: '#be123c', region: 'sa', tier: 2, parentLeagueId: 'par' },
  { id: 'bol2', name: 'Copa Simón Bolívar', country: 'Bolivia', flag: '🇧🇴', color: '#047857', region: 'sa', tier: 2, parentLeagueId: 'bol', altitude: true },
  { id: 'ven2', name: 'Liga FUTVE 2', country: 'Venezuela', flag: '🇻🇪', color: '#701a32', region: 'sa', tier: 2, parentLeagueId: 'ven' },
];

export const EU_SECOND_LEAGUES = [
  { id: 'eng2', name: 'EFL Championship', country: 'Inglaterra', flag: '🏴', color: '#0284c7', region: 'eu', tier: 2, parentLeagueId: 'eng' },
  { id: 'esp2', name: 'LaLiga Hypermotion', country: 'España', flag: '🇪🇸', color: '#dc2626', region: 'eu', tier: 2, parentLeagueId: 'esp' },
  { id: 'ita2', name: 'Serie B', country: 'Italia', flag: '🇮🇹', color: '#16a34a', region: 'eu', tier: 2, parentLeagueId: 'ita' },
  { id: 'ger2', name: '2. Bundesliga', country: 'Alemania', flag: '🇩🇪', color: '#d97706', region: 'eu', tier: 2, parentLeagueId: 'ger' },
  { id: 'fra2', name: 'Ligue 2', country: 'Francia', flag: '🇫🇷', color: '#6366f1', region: 'eu', tier: 2, parentLeagueId: 'fra' },
];

export const SECOND_DIV_LEAGUES = [...SA_SECOND_LEAGUES, ...EU_SECOND_LEAGUES];

export const SECOND_DIV_DATA = [
  {
    leagueId: 'arg2', country: 'Argentina', league: 'Primera Nacional', flavor: 'es', region: 'sa', tier: 2, parentLeagueId: 'arg',
    clubs: [
      { name: 'Belgrano', short: 'BEL', shirt: '#38bdf8', accent: '#1e3a8a', pattern: 'solid', shape: 'shield', att: 75, mid: 75, def: 74, formation: '4-4-2', tagline: 'El Pirata de Alberdi', stadium: 'Julio César Villagra', altitudeM: 400 },
      { name: 'Colón', short: 'CLN', shirt: '#dc2626', accent: '#111827', pattern: 'halves', shape: 'shield', att: 74, mid: 74, def: 73, formation: '4-2-3-1', tagline: 'El Sabalero de Santa Fe', stadium: 'Brigadier López', altitudeM: 25 },
      { name: 'Quilmes', short: 'QUI', shirt: '#f8fafc', accent: '#1e3a8a', pattern: 'solid', shape: 'shield', att: 72, mid: 73, def: 72, formation: '4-4-2', tagline: 'El Cervecero histórico', stadium: 'Centenario', altitudeM: 18 },
      { name: 'Chacarita', short: 'CHA', shirt: '#dc2626', accent: '#111827', pattern: 'stripes', shape: 'round', att: 73, mid: 72, def: 71, formation: '4-2-3-1', tagline: 'El Funebrero de San Martín', stadium: 'Chacarita Juniors', altitudeM: 25 },
      { name: 'Ferro Carril Oeste', short: 'FCO', shirt: '#15803d', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 72, mid: 72, def: 72, formation: '4-3-3', tagline: 'Verdolaga de Caballito', stadium: 'Arquitecto Etcheverri', altitudeM: 25 },
      { name: 'San Martín Tuc.', short: 'SMT', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 73, mid: 73, def: 72, formation: '4-4-2', tagline: 'El Santo tucumano', stadium: 'La Ciudadela', altitudeM: 430 },
      { name: 'Almirante Brown', short: 'ALB', shirt: '#facc15', accent: '#111827', pattern: 'stripes', shape: 'shield', att: 70, mid: 71, def: 71, formation: '4-4-2', tagline: 'La Fragata de Isidro Casanova', stadium: 'Fragata Sarmiento', altitudeM: 20 },
      { name: 'Nueva Chicago', short: 'NCH', shirt: '#15803d', accent: '#111827', pattern: 'stripes', shape: 'shield', att: 71, mid: 71, def: 70, formation: '4-2-3-1', tagline: 'El Torito de Mataderos', stadium: 'República de Mataderos', altitudeM: 22 },
    ],
  },
  {
    leagueId: 'bra2', country: 'Brasil', league: 'Brasileirão Série B', flavor: 'pt', region: 'sa', tier: 2, parentLeagueId: 'bra',
    clubs: [
      { name: 'Santos', short: 'SAN', shirt: '#f8fafc', accent: '#111827', pattern: 'solid', shape: 'shield', att: 78, mid: 77, def: 76, formation: '4-2-3-1', tagline: 'Peixe · Vila Belmiro eterna', stadium: 'Vila Belmiro', altitudeM: 10 },
      { name: 'Sport Recife', short: 'SPT', shirt: '#dc2626', accent: '#111827', pattern: 'hoops', shape: 'shield', att: 75, mid: 75, def: 74, formation: '4-2-3-1', tagline: 'Leão da Ilha', stadium: 'Ilha do Retiro', altitudeM: 10 },
      { name: 'Coritiba', short: 'CFC', shirt: '#15803d', accent: '#f8fafc', pattern: 'hoops', shape: 'round', att: 74, mid: 74, def: 73, formation: '4-3-3', tagline: 'Coxa Branca · Couto Pereira', stadium: 'Couto Pereira', altitudeM: 930 },
      { name: 'América-MG', short: 'AMG', shirt: '#15803d', accent: '#111827', pattern: 'stripes', shape: 'shield', att: 74, mid: 74, def: 74, formation: '4-2-3-1', tagline: 'Coelho mineiro', stadium: 'Independência', altitudeM: 850 },
      { name: 'Goiás', short: 'GOI', shirt: '#15803d', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 74, mid: 73, def: 73, formation: '4-4-2', tagline: 'Esmeraldino do Cerrado', stadium: 'Serrinha', altitudeM: 750 },
      { name: 'Ceará', short: 'CEA', shirt: '#111827', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 75, mid: 74, def: 73, formation: '4-2-3-1', tagline: 'Vozão do Nordeste', stadium: 'Castelão', altitudeM: 20 },
      { name: 'Ponte Preta', short: 'PON', shirt: '#f8fafc', accent: '#111827', pattern: 'sash', shape: 'shield', att: 72, mid: 72, def: 72, formation: '4-4-2', tagline: 'Macaca de Campinas', stadium: 'Moisés Lucarelli', altitudeM: 685 },
      { name: 'Guarani', short: 'GFC', shirt: '#15803d', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 72, mid: 72, def: 71, formation: '4-2-3-1', tagline: 'Bugre campineiro', stadium: 'Brinco de Ouro', altitudeM: 685 },
    ],
  },
  {
    leagueId: 'uru2', country: 'Uruguay', league: 'Segunda División UY', flavor: 'es', region: 'sa', tier: 2, parentLeagueId: 'uru',
    clubs: [
      { name: 'Torque', short: 'MCT', shirt: '#38bdf8', accent: '#1e3a8a', pattern: 'solid', shape: 'round', att: 71, mid: 71, def: 70, formation: '4-3-3', tagline: 'Juego moderno celeste', stadium: 'Charrúa', altitudeM: 25 },
      { name: 'Juventud', short: 'JUV', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 70, mid: 70, def: 69, formation: '4-4-2', tagline: 'Pedrense aguerrido', stadium: 'Parque Artigas', altitudeM: 40 },
      { name: 'Rentistas', short: 'REN', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 69, mid: 70, def: 69, formation: '4-2-3-1', tagline: 'El Bicho Colorado', stadium: 'Complejo Rentistas', altitudeM: 30 },
      { name: 'Sud América', short: 'IASA', shirt: '#f97316', accent: '#111827', pattern: 'solid', shape: 'shield', att: 69, mid: 69, def: 69, formation: '4-4-2', tagline: 'Los Buzones', stadium: 'Parque Fossa', altitudeM: 25 },
      { name: 'Cerrito', short: 'CER2', shirt: '#15803d', accent: '#facc15', pattern: 'stripes', shape: 'shield', att: 68, mid: 69, def: 68, formation: '4-4-2', tagline: 'Auriverde popular', stadium: 'Parque Maracaná', altitudeM: 28 },
      { name: 'Atenas', short: 'ATE', shirt: '#1d4ed8', accent: '#dc2626', pattern: 'halves', shape: 'shield', att: 68, mid: 68, def: 68, formation: '4-2-3-1', tagline: 'Azulgrana de San Carlos', stadium: 'Atenas Stadium', altitudeM: 20 },
    ],
  },
  {
    leagueId: 'col2', country: 'Colombia', league: 'Torneo BetPlay', flavor: 'es', region: 'sa', tier: 2, parentLeagueId: 'col',
    clubs: [
      { name: 'Cúcuta Deportivo', short: 'CUC', shirt: '#dc2626', accent: '#111827', pattern: 'stripes', shape: 'shield', att: 72, mid: 71, def: 70, formation: '4-2-3-1', tagline: 'El Doblemente Glorioso', stadium: 'General Santander', altitudeM: 320 },
      { name: 'Deportes Quindío', short: 'QUI2', shirt: '#15803d', accent: '#facc15', pattern: 'solid', shape: 'shield', att: 71, mid: 71, def: 70, formation: '4-4-2', tagline: 'El Milagroso cafetero', stadium: 'Centenario Armenia', altitudeM: 1480 },
      { name: 'Real Cartagena', short: 'RCT', shirt: '#facc15', accent: '#15803d', pattern: 'stripes', shape: 'shield', att: 71, mid: 70, def: 70, formation: '4-2-3-1', tagline: 'Heroicos del Caribe', stadium: 'Jaime Morón', altitudeM: 10 },
      { name: 'Unión Magdalena', short: 'UMA', shirt: '#dc2626', accent: '#1d4ed8', pattern: 'stripes', shape: 'round', att: 71, mid: 70, def: 70, formation: '4-4-2', tagline: 'El Ciclón Bananero', stadium: 'Sierra Nevada', altitudeM: 15 },
      { name: 'Atlético Huila', short: 'HUI', shirt: '#facc15', accent: '#15803d', pattern: 'solid', shape: 'shield', att: 70, mid: 70, def: 69, formation: '4-2-3-1', tagline: 'Opita de Neiva', stadium: 'Guillermo Plazas Alcid', altitudeM: 440 },
      { name: 'Patriotas', short: 'PAT', shirt: '#dc2626', accent: '#1d4ed8', pattern: 'halves', shape: 'shield', att: 70, mid: 70, def: 70, formation: '4-4-2', tagline: 'Fuerza en la altura de Tunja', stadium: 'La Independencia', altitudeM: 2820 },
    ],
  },
  {
    leagueId: 'chi2', country: 'Chile', league: 'Primera B Chile', flavor: 'es', region: 'sa', tier: 2, parentLeagueId: 'chi',
    clubs: [
      { name: 'Cobreloa', short: 'COB', shirt: '#f97316', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 72, mid: 71, def: 71, formation: '4-3-3', tagline: 'Zorros del Desierto', stadium: 'Zorros del Desierto', altitudeM: 2260 },
      { name: 'S. Wanderers', short: 'SW', shirt: '#15803d', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 71, mid: 71, def: 70, formation: '4-2-3-1', tagline: 'Decano de Valparaíso', stadium: 'Elías Figueroa', altitudeM: 20 },
      { name: 'Deportes Temuco', short: 'TEM', shirt: '#15803d', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 70, mid: 70, def: 70, formation: '4-4-2', tagline: 'El Pije del sur', stadium: 'Germán Becker', altitudeM: 120 },
      { name: 'Rangers Talca', short: 'RNG', shirt: '#dc2626', accent: '#111827', pattern: 'hoops', shape: 'shield', att: 70, mid: 70, def: 69, formation: '4-2-3-1', tagline: 'El Rojinegro del Maule', stadium: 'Fiscal de Talca', altitudeM: 100 },
      { name: 'Magallanes', short: 'MAG', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 70, mid: 71, def: 70, formation: '4-3-3', tagline: 'La Academia centenaria', stadium: 'Municipal San Bernardo', altitudeM: 570 },
      { name: 'Antofagasta', short: 'CDA', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 70, mid: 69, def: 69, formation: '4-4-2', tagline: 'Los Pumas del norte', stadium: 'Calvo y Bascuñán', altitudeM: 40 },
    ],
  },
  {
    leagueId: 'per2', country: 'Perú', league: 'Liga 2 Perú', flavor: 'es', region: 'sa', tier: 2, parentLeagueId: 'per',
    clubs: [
      { name: 'Sport Boys', short: 'SBA', shirt: '#ec4899', accent: '#111827', pattern: 'solid', shape: 'shield', att: 71, mid: 70, def: 69, formation: '4-2-3-1', tagline: 'La Misilera del Callao', stadium: 'Miguel Grau', altitudeM: 10 },
      { name: 'Alianza Atlético', short: 'AAS', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 70, mid: 69, def: 69, formation: '4-4-2', tagline: 'El Vendaval del Norte', stadium: 'Campeones del 36', altitudeM: 60 },
      { name: 'Dep. Municipal', short: 'MUN', shirt: '#f8fafc', accent: '#dc2626', pattern: 'sash', shape: 'shield', att: 69, mid: 70, def: 69, formation: '4-3-3', tagline: 'La Franja edil', stadium: 'Iván Elías Moreno', altitudeM: 130 },
      { name: 'Juan Aurich', short: 'JAU', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 69, mid: 69, def: 68, formation: '4-4-2', tagline: 'El Ciclón del Norte', stadium: 'Elías Aguirre', altitudeM: 30 },
      { name: 'Unión Huaral', short: 'UHU', shirt: '#f8fafc', accent: '#dc2626', pattern: 'stripes', shape: 'shield', att: 68, mid: 68, def: 68, formation: '4-2-3-1', tagline: 'El Pelícano histórico', stadium: 'Julio Lores Colán', altitudeM: 188 },
      { name: 'Carlos Stein', short: 'CST', shirt: '#38bdf8', accent: '#111827', pattern: 'solid', shape: 'shield', att: 68, mid: 68, def: 67, formation: '4-4-2', tagline: 'Garra lambayecana', stadium: 'César Flores', altitudeM: 30 },
    ],
  },
  {
    leagueId: 'ecu2', country: 'Ecuador', league: 'Serie B Ecuador', flavor: 'es', region: 'sa', tier: 2, parentLeagueId: 'ecu',
    clubs: [
      { name: 'El Nacional', short: 'NAC2', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'solid', shape: 'shield', att: 72, mid: 72, def: 71, formation: '4-2-3-1', tagline: 'El Bi-Tri en Quito', stadium: 'Olímpico Atahualpa', altitudeM: 2850 },
      { name: 'Deportivo Quito', short: 'SDQ', shirt: '#1e3a8a', accent: '#dc2626', pattern: 'stripes', shape: 'shield', att: 71, mid: 70, def: 70, formation: '4-4-2', tagline: 'La Academia capitalina', stadium: 'Olímpico Atahualpa', altitudeM: 2850 },
      { name: 'Olmedo', short: 'OLM', shirt: '#1d4ed8', accent: '#dc2626', pattern: 'solid', shape: 'shield', att: 69, mid: 69, def: 69, formation: '4-4-2', tagline: 'Ciclón de los Andes', stadium: 'Olímpico Riobamba', altitudeM: 2750 },
      { name: 'Guayaquil City', short: 'GCY', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 70, mid: 70, def: 69, formation: '4-3-3', tagline: 'El Equipo de la Ciudad', stadium: 'Christian Benítez', altitudeM: 10 },
      { name: 'Técnico Univ.', short: 'TUV', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 70, mid: 70, def: 69, formation: '4-2-3-1', tagline: 'Rodillo Rojo de Ambato', stadium: 'Bellavista', altitudeM: 2580 },
      { name: 'Mushuc Runa', short: 'MRU', shirt: '#15803d', accent: '#dc2626', pattern: 'solid', shape: 'shield', att: 70, mid: 69, def: 69, formation: '4-4-2', tagline: 'El Ponchito de altura', stadium: 'Echaleche', altitudeM: 3250 },
    ],
  },
  {
    leagueId: 'par2', country: 'Paraguay', league: 'División Intermedia', flavor: 'es', region: 'sa', tier: 2, parentLeagueId: 'par',
    clubs: [
      { name: 'Sol de América', short: 'SOL', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 70, mid: 70, def: 69, formation: '4-4-2', tagline: 'Danzarín de Villa Elisa', stadium: 'Luis Alfonso Giagni', altitudeM: 120 },
      { name: 'Nacional PY', short: 'NAC3', shirt: '#f8fafc', accent: '#dc2626', pattern: 'solid', shape: 'shield', att: 71, mid: 71, def: 70, formation: '4-2-3-1', tagline: 'La Academia de Asunción', stadium: 'Arsenio Erico', altitudeM: 120 },
      { name: '12 de Octubre', short: '12O', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 69, mid: 68, def: 68, formation: '4-4-2', tagline: 'El Globo Itaugüeño', stadium: 'Luis Salinas', altitudeM: 160 },
      { name: 'River Plate PY', short: 'RPY', shirt: '#f8fafc', accent: '#dc2626', pattern: 'sash', shape: 'shield', att: 69, mid: 69, def: 68, formation: '4-2-3-1', tagline: 'El Kelito de los Jardines', stadium: 'Jardines del Kelito', altitudeM: 120 },
      { name: 'Rubio Ñu', short: 'RNU', shirt: '#15803d', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 68, mid: 69, def: 68, formation: '4-4-2', tagline: 'Albiverde de Trinidad', stadium: 'La Arboleda', altitudeM: 120 },
      { name: 'Fdo. de la Mora', short: 'FDM', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 68, mid: 68, def: 68, formation: '4-4-2', tagline: 'El Prócer del barrio', stadium: 'Emiliano Ghezzi', altitudeM: 120 },
    ],
  },
  {
    leagueId: 'bol2', country: 'Bolivia', league: 'Copa Simón Bolívar', flavor: 'es', region: 'sa', tier: 2, parentLeagueId: 'bol',
    clubs: [
      { name: 'Blooming', short: 'BLO', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 70, mid: 70, def: 69, formation: '4-2-3-1', tagline: 'Academia cruceña', stadium: 'Tahuichi Aguilera', altitudeM: 420 },
      { name: 'San José', short: 'SJO', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'sash', shape: 'shield', att: 70, mid: 69, def: 69, formation: '4-4-2', tagline: 'El Santo de Oruro', stadium: 'Jesús Bermúdez', altitudeM: 3735 },
      { name: 'Aurora', short: 'AUR', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'stripes', shape: 'round', att: 69, mid: 69, def: 68, formation: '4-4-2', tagline: 'Equipo del Pueblo', stadium: 'Félix Capriles', altitudeM: 2570 },
      { name: 'Real Potosí', short: 'RPO', shirt: '#6d28d9', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 69, mid: 68, def: 68, formation: '4-2-3-1', tagline: 'El Lila imperial', stadium: 'Víctor Agustín Ugarte', altitudeM: 3960 },
      { name: 'Univ. Sucre', short: 'US', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'solid', shape: 'shield', att: 68, mid: 68, def: 68, formation: '4-4-2', tagline: 'La U capitalina', stadium: 'Olímpico Patria', altitudeM: 2810 },
      { name: 'Destroyers', short: 'DES', shirt: '#facc15', accent: '#111827', pattern: 'solid', shape: 'shield', att: 68, mid: 68, def: 67, formation: '4-3-3', tagline: 'La Máquina Vieja', stadium: 'Tahuichi Aguilera', altitudeM: 420 },
    ],
  },
  {
    leagueId: 'ven2', country: 'Venezuela', league: 'Liga FUTVE 2', flavor: 'es', region: 'sa', tier: 2, parentLeagueId: 'ven',
    clubs: [
      { name: 'Estudiantes Mérida', short: 'ESM', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 69, mid: 69, def: 68, formation: '4-2-3-1', tagline: 'Académico de Los Andes', stadium: 'Metropolitano Mérida', altitudeM: 1630 },
      { name: 'Mineros de Guayana', short: 'MIN', shirt: '#111827', accent: '#1d4ed8', pattern: 'stripes', shape: 'shield', att: 69, mid: 68, def: 68, formation: '4-4-2', tagline: 'Negriazul de Puerto Ordaz', stadium: 'CTE Cachamay', altitudeM: 20 },
      { name: 'Zamora FC', short: 'ZAM', shirt: '#111827', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 69, mid: 69, def: 68, formation: '4-2-3-1', tagline: 'La Furia Llanera', stadium: 'Agustín Tovar', altitudeM: 185 },
      { name: 'Portuguesa FC', short: 'POR', shirt: '#dc2626', accent: '#111827', pattern: 'halves', shape: 'shield', att: 68, mid: 68, def: 68, formation: '4-4-2', tagline: 'El Penta histórico', stadium: 'José Antonio Páez', altitudeM: 195 },
      { name: 'Carabobo FC', short: 'CBO', shirt: '#7f1d1d', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 69, mid: 69, def: 69, formation: '4-3-3', tagline: 'Granate de Valencia', stadium: 'Misael Delgado', altitudeM: 480 },
      { name: 'Aragua FC', short: 'ARA', shirt: '#facc15', accent: '#dc2626', pattern: 'solid', shape: 'round', att: 68, mid: 67, def: 67, formation: '4-4-2', tagline: 'Aurirrojos de Maracay', stadium: 'Hermanos Ghersi', altitudeM: 440 },
    ],
  },

  // =================== SEGUNDAS DIVISIONES DE EUROPA ===================
  {
    leagueId: 'eng2', country: 'Inglaterra', league: 'EFL Championship', flavor: 'en', region: 'eu', tier: 2, parentLeagueId: 'eng',
    clubs: [
      { name: 'Leeds United', short: 'LEE', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'solid', shape: 'shield', att: 78, mid: 78, def: 77, formation: '4-2-3-1', tagline: 'Orgullo de Elland Road', stadium: 'Elland Road', altitudeM: 60 },
      { name: 'Leicester City', short: 'LEI', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 77, mid: 77, def: 76, formation: '4-2-3-1', tagline: 'The Foxes · King Power', stadium: 'King Power Stadium', altitudeM: 60 },
      { name: 'Southampton', short: 'SOU', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 76, mid: 76, def: 75, formation: '4-3-3', tagline: 'The Saints del sur', stadium: 'St Marys', altitudeM: 10 },
      { name: 'Sunderland', short: 'SUN', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 75, mid: 75, def: 75, formation: '4-2-3-1', tagline: 'Black Cats en la lucha', stadium: 'Stadium of Light', altitudeM: 25 },
      { name: 'Sheffield Utd', short: 'SHU', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 75, mid: 75, def: 75, formation: '4-4-2', tagline: 'The Blades · Bramall Lane', stadium: 'Bramall Lane', altitudeM: 90 },
      { name: 'Middlesbrough', short: 'MID', shirt: '#dc2626', accent: '#f8fafc', pattern: 'band', shape: 'shield', att: 75, mid: 74, def: 74, formation: '4-2-3-1', tagline: 'Boro en Riverside', stadium: 'Riverside Stadium', altitudeM: 15 },
      { name: 'Norwich City', short: 'NOR', shirt: '#facc15', accent: '#15803d', pattern: 'solid', shape: 'shield', att: 74, mid: 74, def: 73, formation: '4-2-3-1', tagline: 'The Canaries ofensivos', stadium: 'Carrow Road', altitudeM: 15 },
      { name: 'West Brom', short: 'WBA', shirt: '#1e3a8a', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 74, mid: 74, def: 74, formation: '4-4-2', tagline: 'The Baggies históricos', stadium: 'The Hawthorns', altitudeM: 168 },
    ],
  },
  {
    leagueId: 'esp2', country: 'España', league: 'LaLiga Hypermotion', flavor: 'es', region: 'eu', tier: 2, parentLeagueId: 'esp',
    clubs: [
      { name: 'Real Zaragoza', short: 'ZAR', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'solid', shape: 'shield', att: 76, mid: 76, def: 75, formation: '4-2-3-1', tagline: 'Maños de La Romareda', stadium: 'La Romareda', altitudeM: 200 },
      { name: 'Dep. La Coruña', short: 'DEP', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 76, mid: 76, def: 75, formation: '4-3-3', tagline: 'Súper Dépor en Riazor', stadium: 'Riazor', altitudeM: 15 },
      { name: 'Levante UD', short: 'LEV', shirt: '#1e3a8a', accent: '#dc2626', pattern: 'stripes', shape: 'shield', att: 76, mid: 76, def: 75, formation: '4-4-2', tagline: 'Granotas por el ascenso', stadium: 'Ciutat de València', altitudeM: 15 },
      { name: 'Elche CF', short: 'ELC', shirt: '#f8fafc', accent: '#15803d', pattern: 'band', shape: 'shield', att: 75, mid: 76, def: 75, formation: '4-2-3-1', tagline: 'Franjiverdes de posesión', stadium: 'Martínez Valero', altitudeM: 86 },
      { name: 'Sporting Gijón', short: 'RSG', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 75, mid: 75, def: 75, formation: '4-4-2', tagline: 'El Molinón histórico', stadium: 'El Molinón', altitudeM: 10 },
      { name: 'Racing Santander', short: 'RRC', shirt: '#15803d', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 75, mid: 75, def: 74, formation: '4-2-3-1', tagline: 'El Sardinero encendido', stadium: 'El Sardinero', altitudeM: 15 },
      { name: 'Real Oviedo', short: 'OVI', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 75, mid: 75, def: 75, formation: '4-2-3-1', tagline: 'Carbayones de leyenda', stadium: 'Carlos Tartiere', altitudeM: 230 },
      { name: 'SD Eibar', short: 'EIB', shirt: '#7f1d1d', accent: '#1d4ed8', pattern: 'stripes', shape: 'shield', att: 74, mid: 75, def: 74, formation: '4-2-3-1', tagline: 'Armeros en Ipurua', stadium: 'Ipurua', altitudeM: 120 },
    ],
  },
  {
    leagueId: 'ita2', country: 'Italia', league: 'Serie B', flavor: 'it', region: 'eu', tier: 2, parentLeagueId: 'ita',
    clubs: [
      { name: 'Sassuolo', short: 'SAS', shirt: '#15803d', accent: '#111827', pattern: 'stripes', shape: 'shield', att: 77, mid: 76, def: 75, formation: '4-3-3', tagline: 'Neroverdi de ataque', stadium: 'Mapei Stadium', altitudeM: 60 },
      { name: 'Sampdoria', short: 'SAM', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'band', shape: 'shield', att: 76, mid: 75, def: 75, formation: '4-4-2', tagline: 'Blucerchiati en Marassi', stadium: 'Luigi Ferraris', altitudeM: 20 },
      { name: 'Palermo', short: 'PAL2', shirt: '#f472b6', accent: '#111827', pattern: 'solid', shape: 'shield', att: 75, mid: 75, def: 74, formation: '4-2-3-1', tagline: 'Rosanero de Sicilia', stadium: 'Renzo Barbera', altitudeM: 15 },
      { name: 'Cremonese', short: 'CRE', shirt: '#dc2626', accent: '#64748b', pattern: 'stripes', shape: 'shield', att: 75, mid: 75, def: 74, formation: '3-5-2', tagline: 'Grigiorossi combativos', stadium: 'Giovanni Zini', altitudeM: 45 },
      { name: 'Brescia', short: 'BRE', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'sash', shape: 'shield', att: 74, mid: 74, def: 74, formation: '4-2-3-1', tagline: 'Rondinelle históricas', stadium: 'Mario Rigamonti', altitudeM: 149 },
      { name: 'Bari', short: 'BAR', shirt: '#f8fafc', accent: '#dc2626', pattern: 'solid', shape: 'round', att: 74, mid: 74, def: 73, formation: '4-3-3', tagline: 'Galletti del sur', stadium: 'San Nicola', altitudeM: 10 },
      { name: 'Spezia', short: 'SPE', shirt: '#f8fafc', accent: '#111827', pattern: 'solid', shape: 'shield', att: 74, mid: 74, def: 75, formation: '3-5-2', tagline: 'Aquilotti de Liguria', stadium: 'Alberto Picco', altitudeM: 10 },
      { name: 'Modena', short: 'MOD', shirt: '#facc15', accent: '#1e3a8a', pattern: 'solid', shape: 'shield', att: 73, mid: 73, def: 73, formation: '4-4-2', tagline: 'Canarini emilianos', stadium: 'Alberto Braglia', altitudeM: 34 },
    ],
  },
  {
    leagueId: 'ger2', country: 'Alemania', league: '2. Bundesliga', flavor: 'de', region: 'eu', tier: 2, parentLeagueId: 'ger',
    clubs: [
      { name: 'FC Köln', short: 'KOE', shirt: '#f8fafc', accent: '#dc2626', pattern: 'solid', shape: 'round', att: 77, mid: 76, def: 76, formation: '4-2-3-1', tagline: 'Die Geißböcke', stadium: 'RheinEnergieStadion', altitudeM: 50 },
      { name: 'Hamburger SV', short: 'HSV', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 77, mid: 76, def: 75, formation: '4-3-3', tagline: 'Volksparkstadion histórico', stadium: 'Volksparkstadion', altitudeM: 15 },
      { name: 'Schalke 04', short: 'S04', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 76, mid: 75, def: 75, formation: '4-2-3-1', tagline: 'Die Knappen de Gelsenkirchen', stadium: 'Veltins-Arena', altitudeM: 60 },
      { name: 'Hertha BSC', short: 'BSC2', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 76, mid: 75, def: 74, formation: '4-2-3-1', tagline: 'Alte Dame en Berlín', stadium: 'Olympiastadion Berlin', altitudeM: 35 },
      { name: 'F. Düsseldorf', short: 'F95', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 75, mid: 75, def: 75, formation: '4-4-2', tagline: 'Fortuna en el Rin', stadium: 'Merkur Spiel-Arena', altitudeM: 40 },
      { name: 'Hannover 96', short: 'H96', shirt: '#dc2626', accent: '#111827', pattern: 'solid', shape: 'shield', att: 75, mid: 75, def: 74, formation: '4-2-3-1', tagline: 'Die Roten del norte', stadium: 'Heinz von Heiden', altitudeM: 55 },
      { name: '1. FC Nürnberg', short: 'FCN', shirt: '#7f1d1d', accent: '#111827', pattern: 'solid', shape: 'round', att: 74, mid: 74, def: 74, formation: '4-2-3-1', tagline: 'Der Club histórico', stadium: 'Max-Morlock-Stadion', altitudeM: 310 },
      { name: 'Kaiserslautern', short: 'FCK', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 74, mid: 74, def: 73, formation: '4-4-2', tagline: 'Diablos Rojos del Betzenberg', stadium: 'Fritz-Walter-Stadion', altitudeM: 250 },
    ],
  },
  {
    leagueId: 'fra2', country: 'Francia', league: 'Ligue 2', flavor: 'fr', region: 'eu', tier: 2, parentLeagueId: 'fra',
    clubs: [
      { name: 'FC Lorient', short: 'FCL', shirt: '#f97316', accent: '#111827', pattern: 'solid', shape: 'shield', att: 76, mid: 75, def: 75, formation: '4-2-3-1', tagline: 'Les Merlus de Bretaña', stadium: 'Stade du Moustoir', altitudeM: 15 },
      { name: 'FC Metz', short: 'MET', shirt: '#7f1d1d', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 76, mid: 75, def: 74, formation: '4-3-3', tagline: 'Les Grenats', stadium: 'Saint-Symphorien', altitudeM: 170 },
      { name: 'Saint-Étienne', short: 'ASSE', shirt: '#15803d', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 76, mid: 75, def: 75, formation: '4-3-3', tagline: 'Les Verts · Geoffroy-Guichard', stadium: 'Geoffroy-Guichard', altitudeM: 520 },
      { name: 'Paris FC', short: 'PFC', shirt: '#1e3a8a', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 75, mid: 75, def: 75, formation: '4-2-3-1', tagline: 'Proyecto ambicioso de París', stadium: 'Stade Charléty', altitudeM: 50 },
      { name: 'Bordeaux', short: 'FCGB', shirt: '#1e3a8a', accent: '#f8fafc', pattern: 'band', shape: 'shield', att: 75, mid: 74, def: 74, formation: '4-2-3-1', tagline: 'Girondins históricos', stadium: 'Matmut Atlantique', altitudeM: 10 },
      { name: 'SM Caen', short: 'SMC', shirt: '#1e3a8a', accent: '#dc2626', pattern: 'stripes', shape: 'shield', att: 74, mid: 74, def: 73, formation: '4-4-2', tagline: 'Malherbe de Normandía', stadium: 'Michel d’Ornano', altitudeM: 25 },
      { name: 'EA Guingamp', short: 'EAG', shirt: '#dc2626', accent: '#111827', pattern: 'solid', shape: 'shield', att: 74, mid: 73, def: 73, formation: '4-4-2', tagline: 'Roudourou combativo', stadium: 'Roudourou', altitudeM: 90 },
      { name: 'SC Bastia', short: 'SCB', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 73, mid: 73, def: 73, formation: '4-3-3', tagline: 'Pasión corsa', stadium: 'Armand-Cesari', altitudeM: 15 },
    ],
  },
];
