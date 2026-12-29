// Todas las ligas CONMEBOL (10 países sudamericanos), clubes reales, estadios,
// altitud y plantillas actualizadas con jugadores reales de la actualidad.
// Mantiene generación determinista para completar atributos y compatibilidad total con Node ESM.

import { RNG, hashString, clamp } from '../core/MathUtils.js';
import {
  SA_SECOND_LEAGUES, EU_SECOND_LEAGUES, SECOND_DIV_LEAGUES, SECOND_DIV_DATA,
} from './SecondDivisions.js';
export { SA_SECOND_LEAGUES, EU_SECOND_LEAGUES, SECOND_DIV_LEAGUES };

const NAMES = {
  es: {
    first: ['Mateo', 'Lucas', 'Nicolás', 'Martín', 'Diego', 'Santiago', 'Agustín', 'Facundo', 'Sebastián', 'Lautaro', 'Tomás', 'Ignacio', 'Juan', 'Andrés', 'Carlos', 'Luis'],
    last: ['González', 'Rodríguez', 'Fernández', 'López', 'Martínez', 'Pérez', 'Gómez', 'Sánchez', 'Romero', 'Díaz', 'Álvarez', 'Torres', 'Ruiz', 'Herrera', 'Medina', 'Castro', 'Vargas', 'Rojas', 'Acosta', 'Morales', 'Ortiz', 'Mendoza'],
  },
  pt: {
    first: ['Lucas', 'Gabriel', 'Matheus', 'Rafael', 'Bruno', 'Felipe', 'Gustavo', 'Pedro', 'João', 'Henrique', 'Caio', 'Arthur', 'Thiago', 'Leonardo', 'Daniel', 'Vinícius'],
    last: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes', 'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Soares', 'Fernandes', 'Vieira', 'Barbosa', 'Rocha', 'Dias'],
  },
  en: {
    first: ['Jack', 'Harry', 'Oliver', 'George', 'Mason', 'James', 'Liam', 'Noah', 'Ethan', 'Luke', 'Ben', 'Charlie'],
    last: ['Smith', 'Taylor', 'Brown', 'Wilson', 'Davies', 'Evans', 'Roberts', 'Walker', 'Wright', 'Green', 'Hall', 'Wood'],
  },
  it: {
    first: ['Marco', 'Luca', 'Matteo', 'Lorenzo', 'Alessandro', 'Federico', 'Davide', 'Andrea', 'Stefano', 'Simone', 'Niccolò', 'Giacomo'],
    last: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Conti', 'Gallo'],
  },
  de: {
    first: ['Lukas', 'Leon', 'Jonas', 'Felix', 'Maximilian', 'Paul', 'Tim', 'Julian', 'Niklas', 'Tobias', 'Florian', 'Jan'],
    last: ['Müller', 'Schmidt', 'Schneider', 'Fischer', 'Weber', 'Meyer', 'Wagner', 'Becker', 'Schulz', 'Hoffmann', 'Koch', 'Bauer'],
  },
  fr: {
    first: ['Lucas', 'Théo', 'Hugo', 'Nathan', 'Antoine', 'Mathis', 'Enzo', 'Clément', 'Maxime', 'Alexandre', 'Julien', 'Romain'],
    last: ['Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent', 'Simon', 'Michel'],
  },
};

// Plantilla tipo: posición natural y dorsal. 11 titulares + 7 suplentes.
const SQUAD_TEMPLATE = [
  ['GK', 1], ['RB', 2], ['CB', 4], ['CB', 5], ['LB', 3], ['CDM', 6], ['CM', 8], ['CAM', 10], ['RW', 7], ['ST', 9], ['LW', 11],
  ['GK', 13], ['CB', 15], ['LB', 12], ['CM', 14], ['CDM', 16], ['RM', 17], ['ST', 18],
];

export const ATTR_KEYS = ['ritmo', 'aceleracion', 'tiro', 'pase', 'regate', 'defensa', 'fisico', 'resistencia', 'control', 'fuerza'];
export const ATTR_LABELS = {
  ritmo: 'Ritmo', aceleracion: 'Aceleración', tiro: 'Tiro', pase: 'Pase', regate: 'Regate',
  defensa: 'Defensa', fisico: 'Físico', resistencia: 'Resistencia', control: 'Control', fuerza: 'Fuerza',
};

const PROFILE = {
  GK: { ritmo: -26, aceleracion: -22, tiro: -45, pase: -14, regate: -36, defensa: -40, fisico: 0, resistencia: -10, control: -24, fuerza: 2 },
  CB: { ritmo: -8, aceleracion: -10, tiro: -28, pase: -9, regate: -18, defensa: 4, fisico: 4, resistencia: -2, control: -9, fuerza: 6 },
  LB: { ritmo: 3, aceleracion: 3, tiro: -22, pase: -4, regate: -6, defensa: 0, fisico: -2, resistencia: 5, control: -5, fuerza: -4 },
  RB: { ritmo: 3, aceleracion: 3, tiro: -22, pase: -4, regate: -6, defensa: 0, fisico: -2, resistencia: 5, control: -5, fuerza: -4 },
  CDM: { ritmo: -6, aceleracion: -6, tiro: -14, pase: 2, regate: -6, defensa: 2, fisico: 3, resistencia: 5, control: 0, fuerza: 4 },
  CM: { ritmo: -3, aceleracion: -2, tiro: -8, pase: 5, regate: 1, defensa: -10, fisico: 0, resistencia: 6, control: 4, fuerza: -2 },
  CAM: { ritmo: 0, aceleracion: 2, tiro: -1, pase: 6, regate: 6, defensa: -30, fisico: -6, resistencia: 0, control: 6, fuerza: -10 },
  LW: { ritmo: 6, aceleracion: 7, tiro: -3, pase: 0, regate: 6, defensa: -32, fisico: -6, resistencia: 2, control: 3, fuerza: -12 },
  RW: { ritmo: 6, aceleracion: 7, tiro: -3, pase: 0, regate: 6, defensa: -32, fisico: -6, resistencia: 2, control: 3, fuerza: -12 },
  LM: { ritmo: 5, aceleracion: 5, tiro: -6, pase: 2, regate: 4, defensa: -24, fisico: -4, resistencia: 5, control: 2, fuerza: -9 },
  RM: { ritmo: 5, aceleracion: 5, tiro: -6, pase: 2, regate: 4, defensa: -24, fisico: -4, resistencia: 5, control: 2, fuerza: -9 },
  ST: { ritmo: 2, aceleracion: 2, tiro: 5, pase: -8, regate: 1, defensa: -40, fisico: 2, resistencia: -2, control: 1, fuerza: 3 },
};

const OVR_WEIGHTS = {
  CB: { defensa: 0.36, fisico: 0.16, fuerza: 0.16, ritmo: 0.1, pase: 0.1, control: 0.06, resistencia: 0.06 },
  FB: { defensa: 0.26, ritmo: 0.2, resistencia: 0.14, pase: 0.14, regate: 0.1, control: 0.08, aceleracion: 0.08 },
  CDM: { defensa: 0.28, pase: 0.22, fisico: 0.14, control: 0.12, resistencia: 0.12, fuerza: 0.12 },
  CM: { pase: 0.3, control: 0.2, regate: 0.14, resistencia: 0.12, tiro: 0.1, defensa: 0.08, ritmo: 0.06 },
  CAM: { pase: 0.28, regate: 0.22, control: 0.2, tiro: 0.16, aceleracion: 0.08, ritmo: 0.06 },
  W: { ritmo: 0.24, regate: 0.24, aceleracion: 0.14, control: 0.12, pase: 0.12, tiro: 0.14 },
  ST: { tiro: 0.34, control: 0.14, regate: 0.12, ritmo: 0.14, fisico: 0.1, fuerza: 0.08, aceleracion: 0.08 },
};
const WEIGHT_OF = { CB: 'CB', LB: 'FB', RB: 'FB', CDM: 'CDM', CM: 'CM', CAM: 'CAM', LW: 'W', RW: 'W', LM: 'W', RM: 'W', ST: 'ST' };

export const LINE_OF = {
  GK: 'GK', CB: 'DEF', LB: 'DEF', RB: 'DEF', LWB: 'DEF', RWB: 'DEF',
  CDM: 'MID', CM: 'MID', CAM: 'MID', LM: 'MID', RM: 'MID',
  LW: 'ATT', RW: 'ATT', ST: 'ATT',
};

export const POS_LABEL = {
  GK: 'POR', CB: 'DFC', LB: 'LI', RB: 'LD', LWB: 'CAI', RWB: 'CAD', CDM: 'MCD', CM: 'MC', CAM: 'MCO',
  LM: 'MI', RM: 'MD', LW: 'EI', RW: 'ED', ST: 'DC',
};

export const kit = (shirt, accent, pattern, shorts, socks, num) => ({ shirt, accent, pattern, shorts, socks, num });

// Las 10 ligas oficiales de Sudamérica (CONMEBOL) — base del ecosistema
export const SA_LEAGUES = [
  { id: 'arg', name: 'Liga Profesional', country: 'Argentina', flag: '🇦🇷', color: '#38bdf8', region: 'sa', tier: 1, childLeagueId: 'arg2' },
  { id: 'bra', name: 'Brasileirão Série A', country: 'Brasil', flag: '🇧🇷', color: '#22c55e', region: 'sa', tier: 1, childLeagueId: 'bra2' },
  { id: 'uru', name: 'Campeonato Uruguayo', country: 'Uruguay', flag: '🇺🇾', color: '#0ea5e9', region: 'sa', tier: 1, childLeagueId: 'uru2' },
  { id: 'col', name: 'Liga BetPlay', country: 'Colombia', flag: '🇨🇴', color: '#facc15', region: 'sa', tier: 1, childLeagueId: 'col2' },
  { id: 'chi', name: 'Campeonato Nacional', country: 'Chile', flag: '🇨🇱', color: '#ef4444', region: 'sa', tier: 1, childLeagueId: 'chi2' },
  { id: 'per', name: 'Liga 1', country: 'Perú', flag: '🇵🇪', color: '#dc2626', region: 'sa', tier: 1, childLeagueId: 'per2' },
  { id: 'ecu', name: 'LigaPro', country: 'Ecuador', flag: '🇪🇨', color: '#eab308', altitude: true, region: 'sa', tier: 1, childLeagueId: 'ecu2' },
  { id: 'par', name: 'Primera División', country: 'Paraguay', flag: '🇵🇾', color: '#f43f5e', region: 'sa', tier: 1, childLeagueId: 'par2' },
  { id: 'bol', name: 'División Profesional', country: 'Bolivia', flag: '🇧🇴', color: '#10b981', altitude: true, region: 'sa', tier: 1, childLeagueId: 'bol2' },
  { id: 'ven', name: 'Liga FUTVE', country: 'Venezuela', flag: '🇻🇪', color: '#881337', region: 'sa', tier: 1, childLeagueId: 'ven2' },
];

// Las 5 grandes ligas europeas — destinos de élite para traspasos y torneo tipo Champions
export const EU_LEAGUES = [
  { id: 'eng', name: 'Premier League', country: 'Inglaterra', flag: '🏴', color: '#38bdf8', region: 'eu', tier: 1, childLeagueId: 'eng2' },
  { id: 'esp', name: 'LaLiga', country: 'España', flag: '🇪🇸', color: '#ef4444', region: 'eu', tier: 1, childLeagueId: 'esp2' },
  { id: 'ita', name: 'Serie A', country: 'Italia', flag: '🇮🇹', color: '#22c55e', region: 'eu', tier: 1, childLeagueId: 'ita2' },
  { id: 'ger', name: 'Bundesliga', country: 'Alemania', flag: '🇩🇪', color: '#f59e0b', region: 'eu', tier: 1, childLeagueId: 'ger2' },
  { id: 'fra', name: 'Ligue 1', country: 'Francia', flag: '🇫🇷', color: '#818cf8', region: 'eu', tier: 1, childLeagueId: 'fra2' },
];

export const FIRST_DIV_LEAGUES = [...SA_LEAGUES, ...EU_LEAGUES];
export const LEAGUES = [...FIRST_DIV_LEAGUES];
export const ALL_LEAGUES = [...FIRST_DIV_LEAGUES, ...SECOND_DIV_LEAGUES];

export function getLeague(idOrCountry) {
  return ALL_LEAGUES.find((l) => l.id === idOrCountry || l.country === idOrCountry) || LEAGUES[0];
}

export function getChildLeague(leagueId) {
  const lg = ALL_LEAGUES.find((l) => l.id === leagueId);
  return lg?.childLeagueId ? ALL_LEAGUES.find((l) => l.id === lg.childLeagueId) || null : null;
}

export function getParentLeague(leagueId) {
  const lg = ALL_LEAGUES.find((l) => l.id === leagueId);
  return lg?.parentLeagueId ? ALL_LEAGUES.find((l) => l.id === lg.parentLeagueId) || null : null;
}

export function getPairedLeague(leagueId) {
  return getChildLeague(leagueId) || getParentLeague(leagueId) || null;
}

export function getLeagueTier(clubOrLeagueId) {
  if (!clubOrLeagueId) return 1;
  if (typeof clubOrLeagueId === 'object') return clubOrLeagueId.tier || getLeague(clubOrLeagueId.leagueId)?.tier || 1;
  const lg = ALL_LEAGUES.find((l) => l.id === clubOrLeagueId);
  if (lg) return lg.tier || 1;
  const t = TEAMS.find((x) => x.id === clubOrLeagueId);
  return t?.tier || 1;
}

// Helper compacto: define un club real con su XI+suplentes reales en el orden de SQUAD_TEMPLATE:
// 0:GK 1:RB 2:CB 3:CB 4:LB 5:CDM 6:CM 7:CAM 8:RW 9:ST 10:LW | 11:GK 12:CB 13:LB 14:CM 15:CDM 16:RM 17:ST
const REAL_LEAGUES_DATA = [
  {
    leagueId: 'arg',
    country: 'Argentina',
    league: 'Liga Profesional',
    flavor: 'es',
    clubs: [
      {
        name: 'Banda Roja BA', short: 'RIV', shirt: '#f8fafc', accent: '#dc2626', pattern: 'sash', shape: 'shield',
        att: 87, mid: 86, def: 85, formation: '4-2-3-1', tagline: 'El Más Grande · Presión y toque',
        stadium: 'Estadio Monumental', altitudeM: 25,
        players: [
          ['Franco Armani', 1, 2], ['Gonzalo Montiel', 4, 2], ['Germán Pezzella', 6, 2], ['Lucas Martínez Quarta', 28, 2], ['Marcos Acuña', 21, 2],
          ['Enzo Pérez', 24, 1], ['Kevin Castaño', 22, 1], ['Manuel Lanzini', 10, 2], ['Maximiliano Meza', 8, 1], ['Sebastián Driussi', 9, 3], ['Facundo Colidio', 11, 2],
          ['Jeremías Ledesma', 25, 0], ['Paulo Díaz', 17, 1], ['Milton Casco', 20, -1], ['Ignacio Fernández', 26, 0], ['Rodrigo Aliendro', 29, 0], ['Pablo Solari', 36, 1], ['Miguel Borja', 9, 2],
        ],
      },
      {
        name: 'Xeneize BA', short: 'BOC', shirt: '#0b3b8f', accent: '#facc15', pattern: 'band', shape: 'shield',
        att: 86, mid: 85, def: 84, formation: '4-2-3-1', tagline: 'Garra Xeneize en La Bombonera',
        stadium: 'La Bombonera', altitudeM: 15,
        players: [
          ['Agustín Marchesín', 25, 2], ['Luis Advíncula', 17, 1], ['Nicolás Figal', 4, 1], ['Marcos Rojo', 6, 2], ['Lautaro Blanco', 23, 1],
          ['Leandro Paredes', 5, 4], ['Kevin Zenón', 22, 2], ['Carlos Palacios', 8, 2], ['Exequiel Zeballos', 7, 2], ['Edinson Cavani', 10, 4], ['Miguel Merentiel', 16, 2],
          ['Leandro Brey', 12, -1], ['Ayrton Costa', 32, 0], ['Marcelo Saracchi', 3, -1], ['Williams Alarcón', 15, 0], ['Ignacio Miramón', 21, -1], ['Brian Aguirre', 33, 0], ['Milton Giménez', 9, 1],
        ],
      },
      {
        name: 'Academia Avellaneda', short: 'RAC', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 85, mid: 83, def: 82, formation: '3-4-3', tagline: 'La Academia · Ataque vertical',
        stadium: 'El Cilindro', altitudeM: 15,
        players: [
          ['Gabriel Arias', 21, 2], ['Gastón Martirena', 15, 1], ['Marco Di Cesare', 3, 2], ['Agustín García Basso', 2, 1], ['Gabriel Rojas', 27, 1],
          ['Santiago Sosa', 13, 2], ['Juan Nardoni', 5, 2], ['Agustín Almendra', 32, 1], ['Santiago Solari', 28, 1], ['Adrián Martínez', 9, 3], ['Maximiliano Salas', 7, 2],
          ['Facundo Cambeses', 25, -1], ['Nazareno Colombo', 23, -1], ['Facundo Mura', 34, -1], ['Bruno Zuculini', 36, 0], ['Martín Barrios', 16, -1], ['Luciano Vietto', 10, 1], ['Matías Zaracho', 11, 1],
        ],
      },
      {
        name: 'Rojo Avellaneda', short: 'IND', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'solid', shape: 'shield',
        att: 81, mid: 81, def: 80, formation: '4-3-3', tagline: 'Rey de Copas · Tradición y garra',
        stadium: 'Libertadores de América', altitudeM: 15,
        players: [
          ['Rodrigo Rey', 33, 2], ['Federico Vera', 4, 0], ['Kevin Lomónaco', 26, 2], ['Sebastián Valdez', 36, 0], ['Álvaro Angulo', 77, 1],
          ['Iván Marcone', 23, 1], ['Felipe Loyola', 5, 2], ['Luciano Cabral', 10, 2], ['Santiago Montiel', 7, 1], ['Gabriel Ávalos', 9, 2], ['Diego Tarzia', 27, 0],
          ['Joaquín Blázquez', 1, -2], ['Nicolás Freire', 6, -1], ['Adrián Spörle', 3, -2], ['Pablo Galdames', 8, 0], ['Rodrigo Fernández', 20, -1], ['Federico Mancuello', 11, 0], ['Matías Giménez', 34, 0],
        ],
      },
      {
        name: 'Ciclón Boedo', short: 'SLO', shirt: '#1e3a8a', accent: '#dc2626', pattern: 'stripes', shape: 'round',
        att: 79, mid: 80, def: 80, formation: '4-2-3-1', tagline: 'El Ciclón · Orden y corazón',
        stadium: 'Nuevo Gasómetro', altitudeM: 20,
        players: [
          ['Orlando Gill', 12, 0], ['Ezequiel Herrera', 32, 0], ['Jhohan Romaña', 4, 1], ['Gastón Hernández', 23, 1], ['Elías Báez', 37, -1],
          ['Elián Irala', 5, 1], ['Nicolás Tripichio', 21, 1], ['Iker Muniain', 80, 3], ['Ezequiel Cerutti', 7, 0], ['Alexis Cuello', 28, 1], ['Malcom Braida', 21, 1],
          ['Facundo Altamirano', 13, -1], ['Daniel Herrera', 24, -2], ['Nahuel Arias', 30, -2], ['Manuel Insaurralde', 15, -1], ['Eric Remedi', 19, -1], ['Matías Reali', 11, 0], ['Andrés Vombergar', 9, 1],
        ],
      },
      {
        name: 'Pincha La Plata', short: 'EDL', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'pennant',
        att: 82, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'El Pincha · Mística y carácter',
        stadium: 'Estadio UNO', altitudeM: 20,
        players: [
          ['Matías Mansilla', 12, 1], ['Eric Meza', 15, 1], ['Sebastián Boselli', 2, 1], ['Santiago Núñez', 6, 1], ['Santiago Arzamendia', 13, 1],
          ['Santiago Ascacíbar', 5, 3], ['Cristian Medina', 25, 2], ['José Sosa', 7, 2], ['Tiago Palacios', 10, 2], ['Guido Carrillo', 9, 2], ['Edwuin Cetré', 18, 1],
          ['Fabricio Iacovich', 1, -2], ['Facundo Rodríguez', 4, 0], ['Gastón Benedetti', 22, -1], ['Gabriel Neves', 8, 0], ['Ezequiel Piovi', 20, 0], ['Alexis Manyoma', 19, -1], ['Lucas Alario', 27, 2],
        ],
      },
      {
        name: 'Fortín Liniers', short: 'VEL', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'band', shape: 'shield',
        att: 82, mid: 82, def: 81, formation: '4-2-3-1', tagline: 'El Fortín · Dinámica y juventud',
        stadium: 'José Amalfitani', altitudeM: 25,
        players: [
          ['Tomás Marchiori', 1, 1], ['Joaquín García', 4, 1], ['Emanuel Mammana', 2, 1], ['Valentín Gómez', 31, 2], ['Elías Gómez', 3, 1],
          ['Christian Ordóñez', 32, 1], ['Agustín Bouzat', 26, 1], ['Claudio Aquino', 22, 3], ['Maher Carrizo', 28, 1], ['Braian Romero', 9, 2], ['Francisco Pizzini', 20, 1],
          ['Randall Rodríguez', 12, -2], ['Damián Fernández', 34, -1], ['Tomás Cavanagh', 27, -2], ['Jalil Elías', 5, 0], ['Matías Pellegrini', 11, 0], ['Thiago Fernández', 21, 1], ['Michael Santos', 7, 1],
        ],
      },
      {
        name: 'Albiazul Córdoba', short: 'TAL', shirt: '#1e3a8a', accent: '#f8fafc', pattern: 'stripes', shape: 'hex',
        att: 80, mid: 81, def: 80, formation: '4-2-3-1', tagline: 'La T · Transiciones explosivas',
        stadium: 'Mario Alberto Kempes', altitudeM: 400,
        players: [
          ['Guido Herrera', 22, 2], ['Gastón Benavídez', 29, 1], ['Juan Portillo', 28, 1], ['Matías Catalán', 4, 2], ['Miguel Navarro', 16, 0],
          ['Ulises Ortegoza', 30, 1], ['Juan Camilo Portilla', 27, 1], ['Rubén Botta', 10, 2], ['Sebastián Palacios', 34, 1], ['Federico Girotti', 9, 2], ['Matías Galarza', 8, 1],
          ['Javier Burrai', 1, 0], ['Lucas Suárez', 3, -1], ['Blas Riveros', 15, -1], ['Marcos Portillo', 26, -1], ['Joaquín Mosqueira', 5, 0], ['Valentín Depietri', 11, 0], ['Nahuel Bustos', 10, 1],
        ],
      },
    ],
  },
  {
    leagueId: 'bra',
    country: 'Brasil',
    league: 'Brasileirão Série A',
    flavor: 'pt',
    clubs: [
      {
        name: 'Rubro-Negro RJ', short: 'FLA', shirt: '#dc2626', accent: '#111827', pattern: 'hoops', shape: 'shield',
        att: 89, mid: 88, def: 87, formation: '4-2-3-1', tagline: 'Mengão · Talento y presión en el Maracaná',
        stadium: 'Maracanã', altitudeM: 10,
        players: [
          ['Agustín Rossi', 1, 3], ['Emerson Royal', 22, 2], ['Léo Ortiz', 3, 3], ['Léo Pereira', 4, 3], ['Alex Sandro', 26, 2],
          ['Erick Pulgar', 5, 2], ['Nicolás de la Cruz', 18, 3], ['Giorgian de Arrascaeta', 10, 5], ['Luiz Araújo', 7, 2], ['Pedro', 9, 4], ['Samuel Lino', 16, 2],
          ['Andrew', 25, -1], ['Danilo', 13, 2], ['Ayrton Lucas', 6, 1], ['Lucas Paquetá', 8, 3], ['Jorginho', 21, 2], ['Gonzalo Plata', 50, 1], ['Bruno Henrique', 27, 2],
        ],
      },
      {
        name: 'Verde Paulista', short: 'PAL', shirt: '#15803d', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 88, mid: 87, def: 86, formation: '4-2-3-1', tagline: 'Verdão · Intensidad y jerarquía',
        stadium: 'Allianz Parque', altitudeM: 760,
        players: [
          ['Carlos Miguel', 1, 2], ['Agustín Giay', 4, 1], ['Gustavo Gómez', 15, 4], ['Murilo', 26, 2], ['Joaquín Piquerez', 22, 3],
          ['Marlon Freitas', 17, 2], ['Andreas Pereira', 8, 3], ['Maurício', 18, 2], ['Jhon Arias', 21, 4], ['Vitor Roque', 9, 4], ['Felipe Anderson', 7, 3],
          ['Marcelo Lomba', 14, -1], ['Bruno Fuchs', 3, 0], ['Jefté', 6, -1], ['Lucas Evangelista', 30, 1], ['Emiliano Martínez', 32, 0], ['Ramón Sosa', 11, 2], ['Flaco López', 42, 2],
        ],
      },
      {
        name: 'Estrela Carioca', short: 'BOT', shirt: '#111827', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 85, mid: 84, def: 83, formation: '4-2-3-1', tagline: 'Fogão · Estrellas en ataque',
        stadium: 'Nilton Santos', altitudeM: 15,
        players: [
          ['Gabriel Batista', 1, 1], ['Vitinho', 2, 1], ['Alexander Barboza', 20, 2], ['Nahuel Ferraresi', 5, 1], ['Alex Telles', 13, 2],
          ['Allan', 25, 1], ['Danilo', 8, 2], ['Cristian Medina', 18, 2], ['Júnior Santos', 11, 2], ['Arthur Cabral', 9, 2], ['Matheus Martins', 7, 1],
          ['Warleson', 12, -2], ['Kaio Pantaleão', 4, 0], ['Marçal', 21, 0], ['Edenilson', 17, 0], ['Mateo Ponte', 3, -1], ['Hakim Ziyech', 22, 2], ['Tiquinho Soares', 19, 1],
        ],
      },
      {
        name: 'Tricolor SP', short: 'SAO', shirt: '#f8fafc', accent: '#dc2626', pattern: 'hoops', shape: 'shield',
        att: 84, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'Tricolor Paulista · Juego asociado',
        stadium: 'Morumbis', altitudeM: 760,
        players: [
          ['Rafael', 23, 2], ['Cédric Soares', 6, 1], ['Robert Arboleda', 5, 2], ['Alan Franco', 28, 1], ['Enzo Díaz', 13, 1],
          ['Alisson', 25, 1], ['Pablo Maia', 29, 2], ['Oscar', 8, 3], ['Lucas Moura', 7, 3], ['Jonathan Calleri', 9, 3], ['Luciano', 10, 2],
          ['Jandrei', 93, -1], ['Ferraresi', 32, 0], ['Wendell', 18, 1], ['Marcos Antônio', 20, 0], ['Luiz Gustavo', 16, 1], ['Ferreirinha', 11, 1], ['André Silva', 17, 1],
        ],
      },
      {
        name: 'Timão Paulista', short: 'COR', shirt: '#f8fafc', accent: '#111827', pattern: 'solid', shape: 'round',
        att: 85, mid: 84, def: 81, formation: '4-4-2', tagline: 'Timão · Pasión fiel en Itaquera',
        stadium: 'Neo Química Arena', altitudeM: 760,
        players: [
          ['Hugo Souza', 1, 2], ['Matheuzinho', 2, 1], ['André Ramalho', 5, 1], ['Gustavo Henrique', 13, 1], ['Matheus Bidu', 21, 0],
          ['José Martínez', 70, 1], ['André Carrillo', 19, 2], ['Rodrigo Garro', 8, 3], ['Ángel Romero', 11, 1], ['Memphis Depay', 10, 4], ['Yuri Alberto', 9, 3],
          ['Matheus Donelli', 32, -2], ['Félix Torres', 3, 1], ['Hugo', 46, -2], ['Raniele', 14, 0], ['Breno Bidon', 27, 1], ['Igor Coronado', 77, 1], ['Talles Magno', 43, 1],
        ],
      },
      {
        name: 'Galo Mineiro', short: 'CAM', shirt: '#111827', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 85, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'Galo · Potencia y pegada',
        stadium: 'Arena MRV', altitudeM: 850,
        players: [
          ['Éverson', 22, 2], ['Natanael', 2, 1], ['Lyanco', 4, 2], ['Júnior Alonso', 8, 2], ['Guilherme Arana', 13, 3],
          ['Alan Franco', 21, 1], ['Fausto Vera', 18, 1], ['Gustavo Scarpa', 10, 3], ['Cuello', 28, 1], ['Hulk', 7, 4], ['Rony', 33, 2],
          ['Gabriel Delfim', 1, -2], ['Igor Rabello', 16, 0], ['Caio Paulista', 38, -1], ['Rubens', 44, 0], ['Gabriel Menino', 25, 1], ['Bernard', 11, 1], ['Júnior Santos', 37, 2],
        ],
      },
      {
        name: 'Tricolor Carioca', short: 'FLU', shirt: '#7f1d1d', accent: '#166534', pattern: 'stripes', shape: 'shield',
        att: 83, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'Tricolor Carioca · Posesión elegante',
        stadium: 'Maracanã', altitudeM: 10,
        players: [
          ['Fábio', 1, 2], ['Samuel Xavier', 2, 1], ['Thiago Silva', 3, 4], ['Ignácio', 4, 1], ['Fuentes', 12, 1],
          ['Martinelli', 8, 1], ['Hércules', 35, 1], ['Ganso', 10, 3], ['Kevin Serna', 90, 1], ['Germán Cano', 14, 3], ['Agustín Canobbio', 17, 2],
          ['Vitor Eudes', 98, -2], ['Freytes', 22, 0], ['Renê', 6, 0], ['Nonato', 16, 0], ['Facundo Bernal', 5, 0], ['Lima', 45, 0], ['Everaldo', 9, 1],
        ],
      },
      {
        name: 'Celeste BH', short: 'CRU', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 84, mid: 83, def: 81, formation: '4-2-3-1', tagline: 'Raposa · Ambición en el Mineirão',
        stadium: 'Mineirão', altitudeM: 850,
        players: [
          ['Cássio', 1, 2], ['William', 12, 2], ['Fabrício Bruno', 15, 2], ['Lucas Villalba', 25, 1], ['Kaiki', 6, 1],
          ['Lucas Romero', 29, 1], ['Matheus Henrique', 8, 2], ['Matheus Pereira', 10, 3], ['Dudu', 7, 2], ['Gabigol', 9, 3], ['Wanderson', 94, 1],
          ['Léo Aragão', 41, -2], ['Jonathan Jesus', 34, -1], ['Fagner', 23, 0], ['Lucas Silva', 16, 0], ['Walace', 20, 0], ['Christian', 88, 1], ['Kaio Jorge', 19, 1],
        ],
      },
      {
        name: 'Colorado RS', short: 'INT', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 84, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'Colorado · Fuerza en Beira-Rio',
        stadium: 'Beira-Rio', altitudeM: 10,
        players: [
          ['Sergio Rochet', 1, 2], ['Braian Aguirre', 35, 1], ['Vitão', 4, 2], ['Victor Gabriel', 41, 1], ['Alexandro Bernabei', 26, 2],
          ['Fernando', 5, 2], ['Bruno Henrique', 8, 1], ['Alan Patrick', 10, 4], ['Wesley', 21, 2], ['Rafael Borré', 19, 3], ['Johan Carbonero', 7, 1],
          ['Anthoni', 24, -1], ['Rogel', 18, 0], ['Ramon', 2, -1], ['Thiago Maia', 29, 1], ['Bruno Tabata', 17, 1], ['Vitinho', 28, 1], ['Enner Valencia', 13, 3],
        ],
      },
      {
        name: 'Tricolor Gaúcho', short: 'GRE', shirt: '#0284c7', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 82, mid: 81, def: 81, formation: '4-2-3-1', tagline: 'Imortal Tricolor · Garra gaúcha',
        stadium: 'Arena do Grêmio', altitudeM: 10,
        players: [
          ['Tiago Volpi', 1, 1], ['João Pedro', 18, 1], ['Rodrigo Ely', 5, 1], ['Wágner Leonardo', 3, 2], ['Lucas Esteves', 25, 1],
          ['Villasanti', 20, 2], ['Cuéllar', 6, 2], ['Franco Cristaldo', 10, 2], ['Cristian Olivera', 99, 2], ['Martin Braithwaite', 22, 3], ['Francis Amuzu', 9, 1],
          ['Gabriel Grando', 12, -1], ['Jemerson', 28, 0], ['Viery', 44, -2], ['Edenilson', 8, 0], ['Dodi', 17, 0], ['Miguel Monsalve', 11, 1], ['Matías Arezo', 19, 1],
        ],
      },
    ],
  },
  {
    leagueId: 'uru',
    country: 'Uruguay',
    league: 'Campeonato Uruguayo',
    flavor: 'es',
    clubs: [
      {
        name: 'Aurinegro MVD', short: 'PEN', shirt: '#facc15', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 82, mid: 81, def: 80, formation: '4-2-3-1', tagline: 'Manya · Garra charrúa aurinegra',
        stadium: 'Campeón del Siglo', altitudeM: 25,
        players: [
          ['Washington Aguerre', 1, 2], ['Pedro Milans', 20, 1], ['Mauricio Lemos', 4, 2], ['Nahuel Herrera', 2, 1], ['Maximiliano Olivera', 15, 1],
          ['Jesús Trindade', 5, 1], ['Eric Remedi', 6, 1], ['Leo Fernández', 10, 4], ['Javier Cabrera', 7, 1], ['Matías Arezo', 9, 2], ['Jonathan Rodríguez', 11, 2],
          ['Sebastián Britos', 12, 0], ['Franco Romero', 3, 0], ['Diego Laxalt', 93, 1], ['Eduardo Darias', 13, 0], ['Tomás Olase', 14, -1], ['Facundo Batista', 18, 1], ['Abel Hernández', 19, 2],
        ],
      },
      {
        name: 'Tricolor MVD', short: 'NAC', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'solid', shape: 'shield',
        att: 81, mid: 80, def: 80, formation: '4-2-3-1', tagline: 'Bolso · Grandeza del Parque Central',
        stadium: 'Gran Parque Central', altitudeM: 30,
        players: [
          ['Luis Mejía', 12, 2], ['Emiliano Ancheta', 22, 1], ['Agustín Rogel', 4, 2], ['Francisco Calvo', 3, 1], ['Camilo Cándido', 6, 1],
          ['Bruno Zuculini', 5, 1], ['Luciano Boggio', 8, 1], ['Ruben Botta', 10, 2], ['Tomás Verón Lupi', 7, 1], ['Maximiliano Gómez', 9, 3], ['Maximiliano Silvera', 11, 1],
          ['Ignacio Suárez', 25, -1], ['Nicolás Rodríguez', 2, -1], ['Gastón Martirena', 13, 1], ['Santiago Silva', 14, -1], ['Lucas Rodríguez', 16, 0], ['Alejandro Martínez', 17, 0], ['Tiziano Correa', 19, -1],
        ],
      },
      {
        name: 'Violeta Parque', short: 'DEF', shirt: '#6d28d9', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 75, mid: 76, def: 75, formation: '4-3-3', tagline: 'La Violeta · Cantera inagotable',
        stadium: 'Luis Franzini', altitudeM: 15,
        players: [
          ['Kevin Dawson', 12, 1], ['Nahuel Furtado', 2, 0], ['Guillermo De los Santos', 4, 1], ['Juan Viacava', 3, 0], ['José Álvarez', 16, 0],
          ['Agustín Soria', 5, 0], ['Francisco Barrios', 8, 0], ['Walter Montoya', 10, 1], ['Xavier Biscayzacú', 7, 0], ['Claudio Spinelli', 9, 1], ['Felipe Cadenazzi', 11, 0],
        ],
      },
      {
        name: 'Negriazul Belvedere', short: 'LIV', shirt: '#1e3a8a', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 76, mid: 75, def: 74, formation: '4-3-3', tagline: 'Negriazul · Toque y audacia',
        stadium: 'Belvedere', altitudeM: 25,
        players: [
          ['Sebastián Lentinelly', 21, 1], ['Facundo Perdomo', 4, 0], ['Martín Rea', 2, 0], ['Nicolás Cabral', 24, 0], ['Enzo Castillo', 3, 0],
          ['Martín Rabuñal', 5, 0], ['Hugo Quintana', 8, 1], ['Kevin Amaro', 10, 1], ['Renzo Machado', 7, 0], ['Abel Hernández', 9, 2], ['Nicolás Vallejo', 11, 0],
        ],
      },
      {
        name: 'Franja Maroñas', short: 'DAN', shirt: '#f8fafc', accent: '#111827', pattern: 'sash', shape: 'shield',
        att: 74, mid: 75, def: 75, formation: '4-4-2', tagline: 'La Franja · Escuela uruguaya',
        stadium: 'Jardines del Hipódromo', altitudeM: 35,
        players: [
          ['Mauro Goicoechea', 1, 1], ['Matías González', 2, 0], ['Ramiro Brazionis', 4, 0], ['Mario Risso', 5, 0], ['Leandro Sosa', 3, 0],
          ['Santiago Romero', 8, 0], ['Mateo Peralta', 6, 0], ['Nicolás Azambuja', 10, 0], ['Lucas Sanseviero', 7, 0], ['Sebastián Fernández', 9, 1], ['Sergio Núñez', 11, 0],
        ],
      },
    ],
  },
  {
    leagueId: 'col',
    country: 'Colombia',
    league: 'Liga BetPlay',
    flavor: 'es',
    clubs: [
      {
        name: 'Verdolaga Medellín', short: 'ATN', shirt: '#15803d', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 83, mid: 82, def: 80, formation: '4-2-3-1', tagline: 'Verdolaga · Jerarquía paisa',
        stadium: 'Atanasio Girardot', altitudeM: 1495,
        players: [
          ['David Ospina', 1, 2], ['Andrés Felipe Román', 6, 2], ['William Tesillo', 16, 2], ['César Haydar', 3, 1], ['Camilo Cándido', 20, 1],
          ['Jorman Campuzano', 21, 1], ['Matheus Uribe', 8, 2], ['Edwin Cardona', 10, 2], ['Marlos Moreno', 7, 1], ['Alfredo Morelos', 9, 2], ['Andrés Sarmiento', 11, 1],
          ['Luis Marquínez', 25, -1], ['Andrés Reyes', 4, 0], ['Samuel Velásquez', 13, -1], ['Elkin Rivero', 14, -1], ['Juan Manuel Rengifo', 18, 0], ['Ian Poveda', 17, 1], ['Cristian Arango', 19, 2],
        ],
      },
      {
        name: 'Embajador Bogotá', short: 'MIL', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 80, mid: 80, def: 79, formation: '4-2-3-1', tagline: 'Embajador · Altura de El Campín',
        stadium: 'El Campín', altitudeM: 2640,
        players: [
          ['Álvaro Montero', 31, 2], ['Delvin Alfonzo', 22, 1], ['Andrés Llinás', 26, 2], ['Juan Pablo Vargas', 4, 2], ['Danovis Banguero', 20, 1],
          ['Juan Carlos Pereira', 21, 1], ['Daniel Giraldo', 8, 1], ['Daniel Cataño', 10, 2], ['Daniel Ruiz', 18, 1], ['Leonardo Castro', 23, 2], ['Jhon Córdoba', 15, 1],
          ['Diego Novoa', 12, -1], ['Stiven Barreiro', 6, 1], ['Carlos Sarabia', 2, -2], ['Larry Vásquez', 5, 0], ['David Silva', 14, 1], ['Jader Valencia', 16, 0], ['Santiago Giordana', 32, 0],
        ],
      },
      {
        name: 'Escarlata Cali', short: 'AMC', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'shield',
        att: 81, mid: 80, def: 78, formation: '4-2-3-1', tagline: 'La Mechita · Furia escarlata',
        stadium: 'Pascual Guerrero', altitudeM: 1000,
        players: [
          ['Jorge Soto', 12, 1], ['Mateo Castillo', 2, 0], ['Daniel Bocanegra', 23, 1], ['Brayan Medina', 4, 0], ['Marcos Mina', 3, 0],
          ['Rafael Carrascal', 15, 1], ['Éder Álvarez Balanta', 5, 1], ['Juan Fernando Quintero', 8, 3], ['Cristian Barrios', 7, 1], ['Rodrigo Holgado', 9, 2], ['Duván Vergara', 11, 2],
          ['Santiago Silva', 1, -1], ['Jean Carlos Pestaña', 24, 0], ['Omar Bertel', 31, 0], ['Sebastián Navarro', 21, 0], ['Franco Leys', 19, 0], ['Felipe Gómez', 17, 0], ['Luis Ramos', 20, 1],
        ],
      },
      {
        name: 'Tiburón Barranquilla', short: 'JUN', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 80, mid: 79, def: 77, formation: '4-2-3-1', tagline: 'Tiburón · Calor del Metropolitano',
        stadium: 'Metropolitano de Barranquilla', altitudeM: 20,
        players: [
          ['Santiago Mele', 77, 2], ['Jhomier Guerrero', 3, 0], ['José Cuenú', 2, 0], ['Javier Báez', 4, 1], ['Yeferson Moreno', 26, 0],
          ['Didier Moreno', 6, 1], ['Andrés Colorado', 5, 0], ['Yimmi Chará', 8, 2], ['José Enamorado', 99, 2], ['Carlos Bacca', 70, 2], ['Deiber Caicedo', 20, 1],
        ],
      },
      {
        name: 'Cardenal Bogotá', short: 'SFE', shirt: '#dc2626', accent: '#f8fafc', pattern: 'sleeves', shape: 'shield',
        att: 78, mid: 78, def: 79, formation: '4-4-2', tagline: 'El León · Garra en la altura capital',
        stadium: 'El Campín', altitudeM: 2640,
        players: [
          ['Andrés Mosquera Marmolejo', 1, 1], ['Elvis Perlaza', 22, 0], ['Víctor Moreno', 3, 0], ['Emmanuel Olivera', 29, 1], ['Christian Mafla', 32, 0],
          ['Daniel Torres', 16, 1], ['Jhojan Torres', 6, 0], ['Omar Fernández', 28, 1], ['Harold Mosquera', 23, 1], ['Hugo Rodallega', 11, 2], ['Ángelo Rodríguez', 9, 0],
        ],
      },
      {
        name: 'Poderoso Medellín', short: 'DIM', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'halves', shape: 'shield',
        att: 78, mid: 78, def: 77, formation: '3-5-2', tagline: 'El Poderoso · Pasión de la montaña',
        stadium: 'Atanasio Girardot', altitudeM: 1495,
        players: [
          ['Washington Aguerre', 29, 1], ['Léyser Chaverra', 17, 1], ['José Ortiz', 23, 0], ['Daniel Londoño', 33, 0], ['Francisco Chaverra', 13, 0],
          ['Baldomero Perlaza', 14, 1], ['Homer Martínez', 18, 1], ['Diego Moreno', 31, 0], ['Brayan León', 27, 1], ['Luis Sandoval', 9, 1], ['Ménder García', 7, 0],
        ],
      },
    ],
  },
  {
    leagueId: 'chi',
    country: 'Chile',
    league: 'Campeonato Nacional',
    flavor: 'es',
    clubs: [
      {
        name: 'Albo Santiago', short: 'COL', shirt: '#f8fafc', accent: '#111827', pattern: 'solid', shape: 'shield',
        att: 81, mid: 81, def: 79, formation: '4-2-3-1', tagline: 'El Cacique · Fuerza en el Monumental',
        stadium: 'Monumental David Arellano', altitudeM: 570,
        players: [
          ['Brayan Cortés', 1, 2], ['Mauricio Isla', 22, 1], ['Alan Saldivia', 4, 1], ['Sebastián Vegas', 6, 1], ['Erick Wiemberg', 21, 1],
          ['Esteban Pavez', 8, 1], ['Arturo Vidal', 23, 3], ['Claudio Aquino', 10, 2], ['Lucas Cepeda', 32, 2], ['Javier Correa', 9, 2], ['Marcos Bolados', 11, 1],
          ['Fernando de Paul', 30, 0], ['Emiliano Amor', 15, 0], ['Daniel Gutiérrez', 3, -1], ['Víctor Felipe Méndez', 5, 1], ['Vicente Pizarro', 34, 1], ['Leandro Hernández', 19, 0], ['Salomón Rodríguez', 18, 1],
        ],
      },
      {
        name: 'Azul Santiago', short: 'UCH', shirt: '#1d4ed8', accent: '#dc2626', pattern: 'solid', shape: 'round',
        att: 80, mid: 81, def: 79, formation: '4-3-3', tagline: 'El Bulla · Posesión y vértigo azul',
        stadium: 'Estadio Nacional', altitudeM: 570,
        players: [
          ['Gabriel Castellón', 25, 1], ['Fabián Hormazábal', 17, 2], ['Matías Zaldivia', 22, 1], ['Igor Lichnovsky', 4, 1], ['Marcelo Morales', 14, 1],
          ['Marcelo Díaz', 21, 1], ['Charles Aránguiz', 20, 3], ['Javier Altamirano', 19, 1], ['Maximiliano Guerrero', 7, 1], ['Eduardo Vargas', 11, 2], ['Juan Martín Lucero', 9, 2],
          ['Cristopher Toselli', 1, 0], ['Nicolás Ramírez', 5, 0], ['Nicolás Fernández', 2, 0], ['Israel Poblete', 8, 1], ['Agustín Arce', 28, -1], ['Octavio Rivero', 18, 1], ['Ignacio Vásquez', 23, 0],
        ],
      },
      {
        name: 'Cruzado Santiago', short: 'UCA', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'band', shape: 'shield',
        att: 78, mid: 77, def: 76, formation: '4-4-2', tagline: 'Los Cruzados · Equilibrio y gol',
        stadium: 'Claro Arena', altitudeM: 650,
        players: [
          ['Vicente Bernedo', 1, 0], ['Guillermo Soto', 24, 0], ['Daniel González', 2, 1], ['Branco Ampuero', 17, 0], ['Eugenio Mena', 3, 1],
          ['Gary Medel', 17, 1], ['Alfred Canales', 19, 0], ['César Pinares', 10, 1], ['Cristian Cuevas', 15, 0], ['Fernando Zampedri', 9, 2], ['Diego Valencia', 30, 1],
        ],
      },
      {
        name: 'Tricolor La Cisterna', short: 'PAL', shirt: '#f8fafc', accent: '#15803d', pattern: 'stripes', shape: 'shield',
        att: 76, mid: 76, def: 75, formation: '4-3-3', tagline: 'Los Árabes · Juego valiente',
        stadium: 'Municipal de La Cisterna', altitudeM: 580,
        players: [
          ['Sebastián Pérez', 1, 1], ['Dilan Zúñiga', 28, 0], ['Cristian Suárez', 13, 0], ['Iván Román', 15, 1], ['Jason León', 3, 0],
          ['Julián Fernández', 5, 0], ['Joe Abrigo', 14, 1], ['Bryan Carrasco', 7, 1], ['Jonathan Benítez', 11, 0], ['Junior Marabel', 9, 1], ['Gonzalo Tapia', 20, 0],
        ],
      },
      {
        name: 'Rojo Independencia', short: 'UE', shirt: '#dc2626', accent: '#facc15', pattern: 'solid', shape: 'shield',
        att: 75, mid: 75, def: 74, formation: '4-3-3', tagline: 'Furia Roja de Santa Laura',
        stadium: 'Santa Laura', altitudeM: 570,
        players: [
          ['Franco Torgnascioli', 1, 0], ['Simón Ramírez', 16, 0], ['Valentín Vidal', 4, 0], ['Nicolás Díaz', 2, 0], ['Felipe Espinoza', 3, 0],
          ['Bruno Jáuregui', 5, 0], ['Ariel Uribe', 10, 1], ['Pablo Aránguiz', 11, 1], ['Matías Marín', 8, 0], ['Ignacio Jeraldino', 9, 1], ['Fernando Ovelar', 7, 0],
        ],
      },
    ],
  },
  {
    leagueId: 'per',
    country: 'Perú',
    league: 'Liga 1',
    flavor: 'es',
    clubs: [
      {
        name: 'Crema Lima', short: 'UNI', shirt: '#f4e9c8', accent: '#7f1d1d', pattern: 'solid', shape: 'round',
        att: 79, mid: 78, def: 79, formation: '3-5-2', tagline: 'La U · Garra crema en el Monumental',
        stadium: 'Monumental de Lima', altitudeM: 150,
        players: [
          ['Diego Romero', 21, 1], ['Aldo Corzo', 29, 1], ['Williams Riveros', 3, 1], ['Matías Di Benedetto', 5, 1], ['Andy Polo', 24, 2],
          ['Rodrigo Ureña', 18, 1], ['Jairo Concha', 17, 1], ['Piero Quispe', 10, 2], ['Martín Pérez Guedes', 16, 1], ['Álex Valera', 20, 2], ['Edison Flores', 19, 2],
          ['Miguel Vargas', 1, -1], ['Anderson Santamaría', 4, 1], ['José Carabalí', 27, 0], ['Horacio Calcaterra', 10, 0], ['Jesús Castillo', 6, 0], ['César Inga', 33, 0], ['Bryan Reyna', 11, 1],
        ],
      },
      {
        name: 'Blanquiazul Lima', short: 'ALI', shirt: '#f8fafc', accent: '#1e3a8a', pattern: 'stripes', shape: 'shield',
        att: 79, mid: 78, def: 77, formation: '4-3-3', tagline: 'Blanquiazul · Mística en Matute',
        stadium: 'Alejandro Villanueva', altitudeM: 120,
        players: [
          ['Guillermo Viscarra', 23, 1], ['Luis Advíncula', 17, 2], ['Renzo Garcés', 6, 1], ['Carlos Zambrano', 5, 2], ['Miguel Trauco', 21, 1],
          ['Pedro Aquino', 5, 1], ['Fernando Gaibor', 7, 1], ['Jairo Vélez', 10, 1], ['Eryc Castillo', 8, 1], ['Paolo Guerrero', 34, 2], ['Kevin Quevedo', 27, 1],
          ['Alejandro Duarte', 1, 0], ['Gianfranco Chávez', 4, 0], ['Marco Huamán', 14, -1], ['Jesús Castillo', 16, 0], ['Esteban Pavez', 20, 1], ['Alan Cantero', 19, 0], ['Federico Girotti', 9, 1],
        ],
      },
      {
        name: 'Celeste Rímac', short: 'SCR', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'solid', shape: 'shield',
        att: 78, mid: 77, def: 75, formation: '4-3-3', tagline: 'Los Celestes · Ataque y frescura',
        stadium: 'Alberto Gallardo', altitudeM: 140,
        players: [
          ['Diego Enríquez', 1, 0], ['Leandro Sosa', 27, 0], ['Franco Romero', 4, 0], ['Rafael Lutiger', 5, 0], ['Nicolás Pasquini', 28, 0],
          ['Jesús Pretell', 6, 0], ['Jostin Alarcón', 30, 0], ['Christofer Gonzáles', 10, 1], ['Santiago González', 7, 1], ['Martín Cauteruccio', 9, 2], ['Maxloren Castro', 11, 1],
        ],
      },
      {
        name: 'Rojinegro Arequipa', short: 'MEL', shirt: '#dc2626', accent: '#111827', pattern: 'halves', shape: 'shield',
        att: 76, mid: 76, def: 76, formation: '4-2-3-1', tagline: 'El Dominó · Fortaleza de Arequipa',
        stadium: 'UNSA Arequipa', altitudeM: 2335,
        players: [
          ['Carlos Cáceda', 12, 1], ['Matías Lazo', 33, 0], ['Leonel González', 5, 1], ['Alejandro Ramos', 4, 0], ['Nelson Cabanillas', 27, 0],
          ['Horacio Orzán', 28, 0], ['Walter Tandazo', 24, 0], ['Tomás Martínez', 10, 1], ['Kenji Cabrera', 26, 1], ['Bernardo Cuesta', 9, 1], ['Cristian Bordacahar', 7, 1],
        ],
      },
      {
        name: 'Rojo Cusco', short: 'CIE', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'solid', shape: 'shield',
        att: 75, mid: 75, def: 73, formation: '4-2-3-1', tagline: 'Papá de América · Altura de Cusco',
        stadium: 'Inca Garcilaso', altitudeM: 3399,
        players: [
          ['Ignacio Barrios', 1, 0], ['Josué Estrada', 2, 0], ['Maximiliano Amondarain', 4, 0], ['Jimmy Valoyes', 3, 0], ['Alexis Cossío', 13, 0],
          ['Claudio Torrejón', 6, 0], ['Alfredo Ramúa', 10, 1], ['Christian Cueva', 8, 1], ['Juan Romagnoli', 7, 0], ['Carlos Garcés', 9, 1], ['Gaspar Gentile', 11, 0],
        ],
      },
    ],
  },
  {
    leagueId: 'ecu',
    country: 'Ecuador',
    league: 'LigaPro',
    flavor: 'es',
    clubs: [
      {
        name: 'Rayado Sangolquí', short: 'IDV', shirt: '#1e3a8a', accent: '#ec4899', pattern: 'sash', shape: 'shield',
        att: 82, mid: 83, def: 81, formation: '4-2-3-1', tagline: 'El Matagigantes · Cantera modelo',
        stadium: 'Banco Guayaquil', altitudeM: 2500,
        players: [
          ['Guido Villar', 22, 1], ['Jhon Jairo Espinoza', 2, 1], ['Richard Schunke', 14, 2], ['Mateo Carabajal', 5, 1], ['Layan Loor', 15, 0],
          ['Jordy Alcívar', 7, 1], ['Jhegson Méndez', 6, 2], ['Júnior Sornoza', 10, 2], ['Patrik Mercado', 11, 1], ['Carlos González', 9, 2], ['Aron Rodríguez', 8, 1],
          ['Aldair Quintana', 1, 0], ['Luis Zárate', 4, 0], ['Gustavo Cortez', 3, 0], ['Juan Cazares', 16, 1], ['Youri Ochoa', 18, 0], ['Ronald Briones', 17, 0], ['Djorkaeff Reasco', 19, 1],
        ],
      },
      {
        name: 'Albo Quito', short: 'LDU', shirt: '#f8fafc', accent: '#dc2626', pattern: 'solid', shape: 'shield',
        att: 82, mid: 80, def: 80, formation: '4-2-3-1', tagline: 'Rey de Copas · Casa Blanca en la altura',
        stadium: 'Rodrigo Paz Delgado', altitudeM: 2850,
        players: [
          ['Alexander Domínguez', 22, 2], ['José Quintero', 14, 1], ['Ricardo Adé', 4, 2], ['Luis Segovia', 2, 1], ['Leonel Quiñónez', 33, 1],
          ['Carlos Gruezo', 18, 1], ['Gabriel Villamil', 15, 1], ['Fernando Cornejo', 20, 1], ['Bryan Ramírez', 7, 1], ['Michael Estrada', 11, 2], ['Deyverson', 9, 2],
          ['Gonzalo Valle', 1, 0], ['Gian Allala', 30, 0], ['Richard Mina', 3, 0], ['Marcelo Weigandt', 17, 0], ['José Carabalí', 25, 0], ['Lisandro Alzugaray', 8, 1], ['Jeison Medina', 19, 1],
        ],
      },
      {
        name: 'Amarillo Guayaquil', short: 'BSC', shirt: '#facc15', accent: '#111827', pattern: 'solid', shape: 'shield',
        att: 79, mid: 78, def: 77, formation: '4-2-3-1', tagline: 'Ídolo del Astillero · Pasión amarilla',
        stadium: 'Monumental Banco Pichincha', altitudeM: 10,
        players: [
          ['José Contreras', 1, 1], ['Byron Castillo', 26, 1], ['Xavier Arreaga', 3, 1], ['Álex Rangel', 14, 0], ['Aníbal Chalá', 6, 1],
          ['Leonai Souza', 22, 1], ['Dixon Arroyo', 23, 0], ['Gabriel Cortez', 10, 1], ['Janner Corozo', 13, 1], ['Octavio Rivero', 29, 1], ['Braian Oyola', 30, 0],
        ],
      },
      {
        name: 'Eléctrico Guayaquil', short: 'EME', shirt: '#0284c7', accent: '#94a3b8', pattern: 'sash', shape: 'shield',
        att: 76, mid: 75, def: 75, formation: '4-4-2', tagline: 'El Bombillo · Electricidad en Guayaquil',
        stadium: 'George Capwell', altitudeM: 10,
        players: [
          ['Pedro Ortiz', 12, 1], ['Romario Caicedo', 14, 0], ['Luis Fernando León', 27, 1], ['Diogo Bagüí', 35, 0], ['Gustavo Cortez', 3, 0],
          ['Roberto Garcés', 5, 0], ['Marcelo Meli', 8, 1], ['Maicon Solís', 10, 0], ['Washington Corozo', 11, 0], ['Facundo Castelli', 9, 1], ['Jaime Ayoví', 19, 1],
        ],
      },
      {
        name: 'Oriental Quito', short: 'AUC', shirt: '#facc15', accent: '#dc2626', pattern: 'halves', shape: 'round',
        att: 75, mid: 75, def: 74, formation: '4-2-3-1', tagline: 'Papá Aucas · Sur de Quito',
        stadium: 'Gonzalo Pozo Ripalda', altitudeM: 2850,
        players: [
          ['Edson Reséndez', 1, 0], ['Daniel Patiño', 2, 0], ['Jhon Ontaneda', 4, 0], ['Johnathan Mina', 3, 0], ['Carlos Rolón', 5, 0],
          ['Renny Jaramillo', 6, 0], ['Luis Cano', 10, 1], ['Michael Carcelén', 8, 0], ['Angelo Mina', 7, 0], ['Brian Montenegro', 9, 1], ['Ronald Briones', 11, 0],
        ],
      },
    ],
  },
  {
    leagueId: 'par',
    country: 'Paraguay',
    league: 'Primera División',
    flavor: 'es',
    clubs: [
      {
        name: 'Decano Asunción', short: 'OLI', shirt: '#f8fafc', accent: '#111827', pattern: 'band', shape: 'shield',
        att: 81, mid: 80, def: 79, formation: '4-4-2', tagline: 'El Decano · Rey de Copas guaraní',
        stadium: 'Defensores del Chaco', altitudeM: 120,
        players: [
          ['Gastón Olveira', 1, 2], ['Raúl Cáceres', 2, 1], ['Mateo Gamarra', 4, 1], ['Bryan Bentaberry', 5, 1], ['Alan Rodríguez', 3, 1],
          ['Richard Ortiz', 6, 2], ['Richard Sánchez', 8, 2], ['Rubén Lezcano', 10, 1], ['Derlis González', 10, 2], ['Gabriel Ávalos', 9, 2], ['Sebastián Ferreira', 11, 1],
          ['Lucas Verza', 12, -1], ['Juan Vera', 15, 0], ['Gustavo Vargas', 14, -1], ['Hugo Quintana', 16, 0], ['Rodney Redes', 11, 1], ['Iván Leguizamón', 17, 1], ['Fernando Cardozo', 18, 1],
        ],
      },
      {
        name: 'Ciclón Asunción', short: 'CER', shirt: '#1e3a8a', accent: '#dc2626', pattern: 'stripes', shape: 'shield',
        att: 80, mid: 79, def: 78, formation: '4-2-3-1', tagline: 'El Ciclón · La Olla hirviendo',
        stadium: 'La Nueva Olla', altitudeM: 120,
        players: [
          ['Roberto Fernández', 1, 2], ['Alan Benítez', 2, 1], ['Gustavo Velázquez', 4, 1], ['Guillermo Benítez', 3, 0], ['Diego León', 37, 1],
          ['Robert Piris Da Motta', 5, 1], ['Jorge Morel', 6, 1], ['Federico Carrizo', 8, 2], ['Juan Iturbe', 11, 1], ['Jonathan Torres', 9, 1], ['Cecilio Domínguez', 10, 2],
        ],
      },
      {
        name: 'Gumarelo Asunción', short: 'LIB', shirt: '#f8fafc', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 79, mid: 79, def: 78, formation: '4-3-3', tagline: 'El Gumarelo · Jerarquía y orden',
        stadium: 'Tigo La Huerta', altitudeM: 120,
        players: [
          ['Rodrigo Morínigo', 1, 1], ['Iván Ramírez', 2, 0], ['Diego Viera', 5, 1], ['Néstor Giménez', 3, 1], ['Matías Espinoza', 17, 1],
          ['Lucas Sanabria', 21, 1], ['Álvaro Campuzano', 8, 1], ['Hugo Fernández', 10, 1], ['Lorenzo Melgarejo', 10, 2], ['Óscar Cardozo', 7, 2], ['Roque Santa Cruz', 24, 1],
        ],
      },
      {
        name: 'Aurinegro Dos Bocas', short: 'GUA', shirt: '#facc15', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 76, mid: 76, def: 75, formation: '4-4-2', tagline: 'El Aborigen · Tradición legendaria',
        stadium: 'Rogelio Livieres', altitudeM: 120,
        players: [
          ['Gaspar Servio', 12, 1], ['Daniel Pérez', 2, 0], ['Mario López', 4, 0], ['Gustavo Vargas', 3, 0], ['Alexis Cantero', 13, 0],
          ['Luis Martínez', 5, 0], ['Agustín Manzur', 8, 0], ['William Mendieta', 10, 1], ['Nicolás Maná', 7, 0], ['Fernando Fernández', 9, 1], ['Diego Fernández', 11, 0],
        ],
      },
      {
        name: 'Auriazul Luque', short: 'LUQ', shirt: '#facc15', accent: '#1d4ed8', pattern: 'stripes', shape: 'round',
        att: 74, mid: 74, def: 74, formation: '4-4-2', tagline: 'Kure Luque · Aliento incondicional',
        stadium: 'Feliciano Cáceres', altitudeM: 120,
        players: [
          ['Alfredo Aguilar', 1, 0], ['Rodi Ferreira', 2, 0], ['Pablo Aguilar', 23, 0], ['Alexis Villalba', 4, 0], ['Iván Torres', 3, 0],
          ['Ángel Benítez', 5, 0], ['Rubén Ríos', 8, 0], ['Lautaro Comas', 10, 0], ['Elvio Vera', 7, 0], ['Marcelo Pérez', 9, 0], ['Guillermo Hauche', 11, 0],
        ],
      },
    ],
  },
  {
    leagueId: 'bol',
    country: 'Bolivia',
    league: 'División Profesional',
    flavor: 'es',
    clubs: [
      {
        name: 'Celeste La Paz', short: 'BOL', shirt: '#38bdf8', accent: '#1e3a8a', pattern: 'solid', shape: 'shield',
        att: 79, mid: 79, def: 77, formation: '4-2-3-1', tagline: 'La Academia · Gigante de La Paz (3.640m)',
        stadium: 'Hernando Siles', altitudeM: 3640,
        players: [
          ['Carlos Lampe', 1, 2], ['Jesús Sagredo', 2, 1], ['Xavier Arreaga', 4, 1], ['José Sagredo', 5, 1], ['Luis Paz', 3, 0],
          ['Leonel Justiniano', 23, 1], ['Ervin Vaca', 6, 1], ['Patricio Rodríguez', 17, 2], ['Ramiro Vaca', 10, 2], ['Martín Cauteruccio', 9, 2], ['Carlos Melgar', 11, 1],
          ['Diego Méndez', 12, -1], ['Santiago Echeverría', 15, 0], ['Leonardo Zabala', 14, -1], ['Robson Matheus', 8, 0], ['Erwin Saavedra', 26, 1], ['Jhon Velásquez', 7, 0], ['Dorny Romero', 19, 1],
        ],
      },
      {
        name: 'Atigrado La Paz', short: 'STR', shirt: '#facc15', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 77, mid: 77, def: 76, formation: '4-2-3-1', tagline: 'El Tigre · Fuerza aurinegra en altura',
        stadium: 'Hernando Siles', altitudeM: 3640,
        players: [
          ['Rodrigo Banegas', 1, 1], ['Fran Supayabe', 2, 0], ['Adrián Jusino', 5, 1], ['Pablo Pedraza', 4, 0], ['Tobías Moriceau', 3, 0],
          ['Álvaro Quiroga', 6, 0], ['Luciano Ursino', 8, 1], ['Jaime Arrascaita', 10, 1], ['Joel Amoroso', 7, 1], ['Enrique Triverio', 11, 2], ['Juan Godoy', 9, 1],
        ],
      },
      {
        name: 'Millonario El Alto', short: 'ALW', shirt: '#f8fafc', accent: '#dc2626', pattern: 'sash', shape: 'shield',
        att: 76, mid: 75, def: 74, formation: '4-3-3', tagline: 'El Alto · El estadio más alto (4.090m)',
        stadium: 'Municipal de Villa Ingenio', altitudeM: 4090,
        players: [
          ['Alain Baroja', 1, 1], ['Diego Medina', 2, 1], ['Marcelo Suárez', 4, 1], ['Alex Rambal', 5, 0], ['Héctor Cuéllar', 3, 0],
          ['Fernando Saucedo', 6, 1], ['Adalid Terrazas', 8, 1], ['Moisés Paniagua', 10, 1], ['Darío Torrico', 7, 0], ['Wesley Da Silva', 9, 1], ['Héctor Bobadilla', 11, 0],
        ],
      },
      {
        name: 'Aviador Cochabamba', short: 'WIL', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'solid', shape: 'shield',
        att: 73, mid: 73, def: 72, formation: '4-4-2', tagline: 'El Aviador · Cochabamba (2.558m)',
        stadium: 'Félix Capriles', altitudeM: 2558,
        players: [
          ['Arnaldo Giménez', 1, 1], ['Robson dos Santos', 2, 0], ['Gonzalo Castillo', 4, 0], ['Santiago Echeverría', 5, 0], ['Marvin Bejarano', 3, 0],
          ['Cristhian Machado', 6, 0], ['Alejandro Chumacero', 8, 1], ['Rudy Cardozo', 10, 0], ['Rodrigo Amaral', 7, 0], ['Ariel Nahuelpán', 9, 1], ['Héctor Bobadilla', 11, 0],
        ],
      },
      {
        name: 'Academia Santa Cruz', short: 'BLO', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 74, mid: 74, def: 73, formation: '4-2-3-1', tagline: 'Academia cruceña · Velocidad oriental',
        stadium: 'Tahuichi Aguilera', altitudeM: 416,
        players: [
          ['Braulio Uraezaña', 1, 0], ['Miguel Becerra', 2, 0], ['Richet Gómez', 4, 0], ['Santiago Etchebarne', 5, 0], ['Denilson Durán', 3, 0],
          ['Richard Spenhay', 6, 0], ['Moisés Villarroel', 8, 1], ['Martín Alaniz', 10, 1], ['Juan Carlos Arce', 17, 0], ['Guido Vadalá', 9, 1], ['César Menacho', 11, 0],
        ],
      },
    ],
  },
  {
    leagueId: 'ven',
    country: 'Venezuela',
    league: 'Liga FUTVE',
    flavor: 'es',
    clubs: [
      {
        name: 'Aurinegro San Cristóbal', short: 'TAC', shirt: '#facc15', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 77, mid: 76, def: 75, formation: '4-2-3-1', tagline: 'Carrusel Aurinegro · Pueblo Nuevo',
        stadium: 'Pueblo Nuevo', altitudeM: 860,
        players: [
          ['Alejandro Araque', 1, 1], ['Nelson Hernández', 2, 0], ['Guillermo Fratta', 4, 1], ['Juan Sánchez', 5, 0], ['Lautaro Lusnig', 3, 0],
          ['Oscar Hernández', 6, 0], ['Carlos Calzadilla', 8, 0], ['Carlos Sosa', 10, 1], ['Brayan Palmezano', 7, 1], ['Rodrigo Pollero', 9, 1], ['Adalberto Peñaranda', 11, 1],
          ['Eduardo Vargas', 12, -1], ['Delvin Alfonzo', 13, 0], ['Pablo Camacho', 14, -1], ['Agustín Pérez', 15, 0], ['Gustavo Lozano', 16, -1], ['Jose Balza', 17, 0], ['Valentín Adamo', 18, 0],
        ],
      },
      {
        name: 'Rojo Ávila', short: 'CFC', shirt: '#dc2626', accent: '#111827', pattern: 'solid', shape: 'shield',
        att: 76, mid: 75, def: 75, formation: '4-2-3-1', tagline: 'Los Rojos del Ávila · Máximo campeón',
        stadium: 'Olímpico de la UCV', altitudeM: 900,
        players: [
          ['Wuilker Fariñez', 1, 2], ['Luis Casiani', 2, 0], ['Francisco La Mantía', 4, 0], ['Rubert Quijada', 5, 1], ['Jesús Yendis', 3, 0],
          ['Leslie Heráldez', 6, 0], ['Vicente Rodríguez', 8, 0], ['Ender Echenique', 10, 1], ['Edwuin Pernía', 7, 1], ['Jeriel De Santis', 9, 1], ['José Hernández', 11, 0],
        ],
      },
      {
        name: 'Granate Valencia', short: 'CBO', shirt: '#7f1d1d', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 75, mid: 75, def: 75, formation: '4-3-3', tagline: 'El Granate · Presión organizada',
        stadium: 'Misael Delgado', altitudeM: 480,
        players: [
          ['Lucas Bruera', 1, 1], ['Marcel Guaramato', 2, 0], ['Ezequiel Neira', 4, 0], ['Leonardo Aponte', 5, 0], ['Miguel Pernía', 3, 0],
          ['Gustavo González', 6, 0], ['Juan Camilo Pérez', 8, 0], ['Carlos Ramos', 10, 0], ['Edson Tortolero', 7, 1], ['Flabián Londoño', 9, 1], ['Robert Hernández', 11, 0],
        ],
      },
      {
        name: 'Naranja Litoral', short: 'DLG', shirt: '#f97316', accent: '#111827', pattern: 'solid', shape: 'shield',
        att: 74, mid: 74, def: 74, formation: '4-2-3-1', tagline: 'El Naranja · Juventud y toque',
        stadium: 'Olímpico de la UCV', altitudeM: 900,
        players: [
          ['Cristopher Varela', 1, 0], ['Eduardo Fereira', 2, 0], ['Carlos Rivero', 4, 0], ['Richard Peralta', 5, 0], ['Jorge Gutiérrez', 3, 0],
          ['Carlos Rojas', 6, 0], ['Rommell Ibarra', 8, 0], ['Keiber Lamadrid', 10, 0], ['José Ali Meza', 7, 0], ['Anthony Uribe', 9, 1], ['Yackson Rivas', 11, 0],
        ],
      },
      {
        name: 'Violeta Caracas', short: 'MET', shirt: '#6d28d9', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 74, mid: 73, def: 73, formation: '4-3-3', tagline: 'Los Violetas · Intensidad capitalina',
        stadium: 'Olímpico de la UCV', altitudeM: 900,
        players: [
          ['Álvaro Villete', 1, 0], ['Néstor Cova', 2, 0], ['Steven Pabón', 4, 0], ['Andrés Ferro', 5, 0], ['Ely Valderrey', 3, 0],
          ['George Ayine', 6, 0], ['Walter Araujo', 8, 0], ['Christian Larotonda', 10, 0], ['Felipe Cifuentes', 7, 0], ['Nicolás Fedor', 9, 1], ['Jayson Martínez', 11, 0],
        ],
      },
    ],
  },
];

const EUROPE_LEAGUES_DATA = [
  {
    leagueId: 'eng',
    country: 'Inglaterra',
    league: 'Premier League',
    region: 'eu',
    flavor: 'en',
    clubs: [
      {
        name: 'Manchester Blue', short: 'MCI', shirt: '#6cabdd', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 91, mid: 92, def: 89, formation: '4-2-3-1', tagline: 'Posesión y élite inglesa', stadium: 'Etihad Stadium', altitudeM: 38,
        players: [
          ['Ederson Moraes', 31, 3], ['Kyle Walker', 2, 1], ['Rúben Dias', 3, 4], ['Manuel Akanji', 25, 2], ['Joško Gvardiol', 24, 3],
          ['Rodri Hernández', 16, 5], ['Bernardo Silva', 20, 4], ['Kevin De Bruyne', 17, 5], ['Phil Foden', 47, 4], ['Erling Haaland', 9, 6], ['Jérémy Doku', 11, 2],
        ],
      },
      {
        name: 'North London Red', short: 'ARS', shirt: '#dc2626', accent: '#f8fafc', pattern: 'sleeves', shape: 'shield',
        att: 89, mid: 90, def: 90, formation: '4-3-3', tagline: 'Juego vertical en Londres', stadium: 'Emirates Stadium', altitudeM: 25,
        players: [
          ['David Raya', 22, 3], ['Ben White', 4, 2], ['William Saliba', 2, 4], ['Gabriel Magalhães', 6, 3], ['Jurriën Timber', 12, 2],
          ['Declan Rice', 41, 4], ['Martin Ødegaard', 8, 4], ['Mikel Merino', 23, 2], ['Bukayo Saka', 7, 5], ['Kai Havertz', 29, 2], ['Gabriel Martinelli', 11, 3],
        ],
      },
      {
        name: 'Merseyside Red', short: 'LIV', shirt: '#c8102e', accent: '#f8fafc', pattern: 'solid', shape: 'shield',
        att: 91, mid: 89, def: 89, formation: '4-3-3', tagline: 'Ritmo frenético en Anfield', stadium: 'Anfield', altitudeM: 35,
        players: [
          ['Alisson Becker', 1, 4], ['Trent Alexander-Arnold', 66, 4], ['Virgil van Dijk', 4, 5], ['Ibrahima Konaté', 5, 3], ['Andrew Robertson', 26, 2],
          ['Ryan Gravenberch', 38, 3], ['Alexis Mac Allister', 10, 4], ['Dominik Szoboszlai', 8, 3], ['Mohamed Salah', 11, 5], ['Darwin Núñez', 9, 2], ['Luis Díaz', 7, 3],
        ],
      },
      {
        name: 'West London Blue', short: 'CHE', shirt: '#034694', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 87, mid: 87, def: 85, formation: '4-2-3-1', tagline: 'Talento joven de élite', stadium: 'Stamford Bridge', altitudeM: 18,
        players: [
          ['Robert Sánchez', 1, 1], ['Reece James', 24, 3], ['Levi Colwill', 6, 2], ['Wesley Fofana', 29, 1], ['Marc Cucurella', 3, 2],
          ['Moisés Caicedo', 25, 3], ['Enzo Fernández', 8, 3], ['Cole Palmer', 20, 5], ['Noni Madueke', 11, 2], ['Nicolas Jackson', 15, 2], ['Pedro Neto', 7, 2],
        ],
      },
      { name: 'Manchester Red', short: 'MUN', shirt: '#da291c', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 84, mid: 84, def: 83, formation: '4-2-3-1', tagline: 'Tradición en Old Trafford', stadium: 'Old Trafford', altitudeM: 32 },
      { name: 'North London White', short: 'TOT', shirt: '#f8fafc', accent: '#132257', pattern: 'solid', shape: 'shield', att: 86, mid: 85, def: 83, formation: '4-3-3', tagline: 'Ataque abierto en el norte de Londres', stadium: 'Tottenham Stadium', altitudeM: 25 },
      { name: 'Tyneside Magpies', short: 'NEW', shirt: '#111827', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 85, mid: 85, def: 84, formation: '4-3-3', tagline: 'Intensidad en St James Park', stadium: 'St James Park', altitudeM: 60 },
      { name: 'Birmingham Claret', short: 'AVL', shirt: '#670e36', accent: '#95bfe5', pattern: 'sleeves', shape: 'shield', att: 84, mid: 84, def: 83, formation: '4-2-3-1', tagline: 'Regreso a la élite europea', stadium: 'Villa Park', altitudeM: 120 },
      { name: 'South Coast Blue', short: 'BHA', shirt: '#0057b8', accent: '#f8fafc', pattern: 'stripes', shape: 'round', att: 82, mid: 82, def: 80, formation: '4-2-3-1', tagline: 'Fútbol valiente en la costa sur', stadium: 'Amex Stadium', altitudeM: 30 },
      { name: 'East London Claret', short: 'WHU', shirt: '#7a263a', accent: '#1bb1e7', pattern: 'sleeves', shape: 'shield', att: 81, mid: 81, def: 80, formation: '4-2-3-1', tagline: 'Fuerza londinense', stadium: 'London Stadium', altitudeM: 12 },
      { name: 'Trentside Red', short: 'NFO', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 81, mid: 80, def: 82, formation: '4-2-3-1', tagline: 'Bloque sólido y contraataque', stadium: 'City Ground', altitudeM: 28 },
      { name: 'West London White', short: 'FUL', shirt: '#f8fafc', accent: '#111827', pattern: 'solid', shape: 'shield', att: 80, mid: 80, def: 79, formation: '4-2-3-1', tagline: 'Orden a orillas del Támesis', stadium: 'Craven Cottage', altitudeM: 10 },
      { name: 'West London Bees', short: 'BRE', shirt: '#e30613', accent: '#f8fafc', pattern: 'stripes', shape: 'round', att: 80, mid: 79, def: 79, formation: '4-3-3', tagline: 'Datos y balón parado', stadium: 'Gtech Community', altitudeM: 15 },
      { name: 'South London Eagles', short: 'CRY', shirt: '#1b458f', accent: '#c4122e', pattern: 'stripes', shape: 'shield', att: 80, mid: 79, def: 79, formation: '3-4-2-1', tagline: 'Velocidad en transición', stadium: 'Selhurst Park', altitudeM: 40 },
      { name: 'Merseyside Blue', short: 'EVE', shirt: '#003399', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 78, mid: 79, def: 80, formation: '4-4-1-1', tagline: 'Clásico de Liverpool', stadium: 'Goodison Park', altitudeM: 32 },
    ],
  },
  {
    leagueId: 'esp',
    country: 'España',
    league: 'LaLiga',
    region: 'eu',
    flavor: 'es',
    clubs: [
      {
        name: 'Madrid Blanco', short: 'RMA', shirt: '#f8fafc', accent: '#f59e0b', pattern: 'solid', shape: 'round',
        att: 93, mid: 92, def: 89, formation: '4-3-3', tagline: 'Rey de Europa en el Bernabéu', stadium: 'Santiago Bernabéu', altitudeM: 667,
        players: [
          ['Thibaut Courtois', 1, 5], ['Dani Carvajal', 2, 3], ['Éder Militão', 3, 3], ['Antonio Rüdiger', 22, 4], ['Ferland Mendy', 23, 2],
          ['Aurélien Tchouaméni', 14, 3], ['Federico Valverde', 8, 4], ['Jude Bellingham', 5, 5], ['Rodrygo Goes', 11, 3], ['Kylian Mbappé', 9, 6], ['Vinícius Jr', 7, 6],
        ],
      },
      {
        name: 'Catalunya Azulgrana', short: 'BAR', shirt: '#a50044', accent: '#004d98', pattern: 'stripes', shape: 'shield',
        att: 91, mid: 91, def: 87, formation: '4-3-3', tagline: 'Fútbol total y cantera', stadium: 'Spotify Camp Nou', altitudeM: 25,
        players: [
          ['Marc-André ter Stegen', 1, 4], ['Jules Koundé', 23, 3], ['Pau Cubarsí', 2, 2], ['Ronald Araújo', 4, 3], ['Alejandro Balde', 3, 2],
          ['Frenkie de Jong', 21, 3], ['Pedri González', 8, 5], ['Dani Olmo', 20, 3], ['Lamine Yamal', 19, 5], ['Robert Lewandowski', 9, 4], ['Raphinha', 11, 4],
        ],
      },
      {
        name: 'Madrid Rojiblanco', short: 'ATM', shirt: '#cb3524', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 88, mid: 87, def: 88, formation: '4-4-2', tagline: 'Intensidad y bloque de hierro', stadium: 'Metropolitano', altitudeM: 650,
        players: [
          ['Jan Oblak', 13, 4], ['Marcos Llorente', 14, 3], ['José Giménez', 2, 3], ['Robin Le Normand', 24, 2], ['Javi Galán', 21, 1],
          ['Rodrigo De Paul', 5, 3], ['Koke Resurrección', 6, 2], ['Conor Gallagher', 4, 2], ['Antoine Griezmann', 7, 4], ['Julián Álvarez', 19, 4], ['Alexander Sørloth', 9, 2],
        ],
      },
      {
        name: 'Bilbao Rojiblanco', short: 'ATH', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 85, mid: 85, def: 85, formation: '4-2-3-1', tagline: 'Garra vasca en San Mamés', stadium: 'San Mamés', altitudeM: 20,
        players: [
          ['Unai Simón', 1, 4], ['Óscar De Marcos', 18, 1], ['Dani Vivian', 3, 2], ['Yeray Álvarez', 5, 2], ['Yuri Berchiche', 17, 1],
          ['Oihan Sancet', 8, 3], ['Ruiz de Galarreta', 16, 2], ['Iñaki Williams', 9, 3], ['Nico Williams', 10, 4], ['Gorka Guruzeta', 12, 2], ['Álex Berenguer', 7, 2],
        ],
      },
      { name: 'San Sebastián Azul', short: 'RSO', shirt: '#0067b1', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 83, mid: 84, def: 83, formation: '4-3-3', tagline: 'Calidad de Zubieta', stadium: 'Reale Arena', altitudeM: 15 },
      { name: 'Amarillo Castellón', short: 'VIL', shirt: '#facc15', accent: '#1e3a8a', pattern: 'solid', shape: 'shield', att: 84, mid: 83, def: 81, formation: '4-4-2', tagline: 'El Submarino Amarillo', stadium: 'La Cerámica', altitudeM: 42 },
      { name: 'Verdiblanco Sevilla', short: 'BET', shirt: '#00954c', accent: '#f8fafc', pattern: 'stripes', shape: 'shield', att: 82, mid: 83, def: 81, formation: '4-2-3-1', tagline: 'Arte en Heliópolis', stadium: 'Benito Villamarín', altitudeM: 18 },
      { name: 'Nervión Sevilla', short: 'SEV', shirt: '#f8fafc', accent: '#dc2626', pattern: 'sash', shape: 'shield', att: 81, mid: 81, def: 80, formation: '4-3-3', tagline: 'Castillo del Nervión', stadium: 'Sánchez-Pizjuán', altitudeM: 16 },
      { name: 'Girona Rojiblanco', short: 'GIR', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'round', att: 82, mid: 82, def: 80, formation: '4-2-3-1', tagline: 'Asociación y descaro', stadium: 'Montilivi', altitudeM: 76 },
      { name: 'Turia Blanco', short: 'VAL', shirt: '#f8fafc', accent: '#111827', pattern: 'solid', shape: 'shield', att: 79, mid: 79, def: 80, formation: '4-4-2', tagline: 'Historia en Mestalla', stadium: 'Mestalla', altitudeM: 15 },
      { name: 'Pamplona Rojo', short: 'OSA', shirt: '#b91c1c', accent: '#1e3a8a', pattern: 'solid', shape: 'shield', att: 80, mid: 79, def: 80, formation: '4-2-3-1', tagline: 'Fortín de El Sadar', stadium: 'El Sadar', altitudeM: 450 },
      { name: 'Vigo Celeste', short: 'CEL', shirt: '#60a5fa', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 80, mid: 79, def: 78, formation: '3-4-3', tagline: 'Fútbol alegre en Balaídos', stadium: 'Balaídos', altitudeM: 22 },
      { name: 'Palma Rojo', short: 'MLL', shirt: '#dc2626', accent: '#111827', pattern: 'solid', shape: 'shield', att: 78, mid: 79, def: 80, formation: '4-2-3-1', tagline: 'Roca en Son Moix', stadium: 'Son Moix', altitudeM: 48 },
      { name: 'Vallecas Franja', short: 'RAY', shirt: '#f8fafc', accent: '#dc2626', pattern: 'sash', shape: 'shield', att: 78, mid: 79, def: 79, formation: '4-2-3-1', tagline: 'Presión intensa de barrio', stadium: 'Vallecas', altitudeM: 660 },
      { name: 'Getafe Azul', short: 'GET', shirt: '#005999', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 77, mid: 78, def: 80, formation: '4-4-2', tagline: 'Dureza táctica en el Coliseum', stadium: 'Coliseum', altitudeM: 630 },
    ],
  },
  {
    leagueId: 'ita',
    country: 'Italia',
    league: 'Serie A',
    region: 'eu',
    flavor: 'it',
    clubs: [
      {
        name: 'Milano Nerazzurri', short: 'INT', shirt: '#0068a8', accent: '#111827', pattern: 'stripes', shape: 'round',
        att: 90, mid: 90, def: 89, formation: '3-5-2', tagline: 'Solidez táctica nerazzurra', stadium: 'San Siro', altitudeM: 120,
        players: [
          ['Yann Sommer', 1, 3], ['Benjamin Pavard', 28, 3], ['Francesco Acerbi', 15, 2], ['Alessandro Bastoni', 95, 4], ['Federico Dimarco', 32, 3],
          ['Hakan Çalhanoğlu', 20, 4], ['Nicolò Barella', 23, 4], ['Henrikh Mkhitaryan', 22, 2], ['Denzel Dumfries', 2, 2], ['Lautaro Martínez', 10, 5], ['Marcus Thuram', 9, 4],
        ],
      },
      {
        name: 'Milano Rossoneri', short: 'MIL', shirt: '#b91c1c', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 87, mid: 86, def: 85, formation: '4-2-3-1', tagline: 'Historia europea rossonera', stadium: 'San Siro', altitudeM: 120,
        players: [
          ['Mike Maignan', 16, 4], ['Davide Calabria', 2, 1], ['Fikayo Tomori', 23, 2], ['Strahinja Pavlović', 31, 2], ['Theo Hernández', 19, 4],
          ['Youssouf Fofana', 29, 2], ['Tijjani Reijnders', 14, 3], ['Christian Pulisic', 11, 3], ['Rafael Leão', 10, 4], ['Álvaro Morata', 7, 2], ['Samuel Chukwueze', 21, 1],
        ],
      },
      {
        name: 'Torino Bianconeri', short: 'JUV', shirt: '#f8fafc', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 86, mid: 87, def: 87, formation: '4-2-3-1', tagline: 'Tradición bianconera', stadium: 'Allianz Stadium', altitudeM: 240,
        players: [
          ['Michele Di Gregorio', 29, 2], ['Andrea Cambiaso', 27, 2], ['Gleison Bremer', 3, 4], ['Federico Gatti', 4, 2], ['Danilo Luiz', 6, 1],
          ['Manuel Locatelli', 5, 2], ['Teun Koopmeiners', 8, 3], ['Kenan Yildiz', 10, 3], ['Francisco Conceição', 7, 2], ['Dušan Vlahović', 9, 3], ['Nicolás González', 11, 2],
        ],
      },
      {
        name: 'Napoli Azzurri', short: 'NAP', shirt: '#0ea5e9', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 86, mid: 86, def: 85, formation: '4-3-3', tagline: 'Pasión del sur de Italia', stadium: 'Diego Maradona', altitudeM: 20,
        players: [
          ['Alex Meret', 1, 2], ['Giovanni Di Lorenzo', 22, 3], ['Amir Rrahmani', 13, 2], ['Alessandro Buongiorno', 4, 3], ['Mathías Olivera', 17, 2],
          ['Stanislav Lobotka', 68, 3], ['Scott McTominay', 8, 3], ['Frank Anguissa', 99, 2], ['Matteo Politano', 21, 2], ['Romelu Lukaku', 11, 3], ['Khvicha Kvaratskhelia', 77, 4],
        ],
      },
      { name: 'Bergamo Nerazzurri', short: 'ATA', shirt: '#1d4ed8', accent: '#111827', pattern: 'stripes', shape: 'round', att: 87, mid: 86, def: 84, formation: '3-4-2-1', tagline: 'Presión hombre a hombre', stadium: 'Gewiss Stadium', altitudeM: 250 },
      { name: 'Roma Giallorossi', short: 'ROM', shirt: '#8b0000', accent: '#f59e0b', pattern: 'solid', shape: 'shield', att: 84, mid: 84, def: 83, formation: '3-4-2-1', tagline: 'Pasión eterna en el Olímpico', stadium: 'Stadio Olimpico', altitudeM: 25 },
      { name: 'Roma Biancocelesti', short: 'LAZ', shirt: '#7dd3fc', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 84, mid: 84, def: 82, formation: '4-2-3-1', tagline: 'Ataque vertical biancoceleste', stadium: 'Stadio Olimpico', altitudeM: 25 },
      { name: 'Firenze Viola', short: 'FIO', shirt: '#6d28d9', accent: '#f8fafc', pattern: 'solid', shape: 'diamond', att: 83, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'Toque viola en Florencia', stadium: 'Artemio Franchi', altitudeM: 50 },
      { name: 'Bologna Rossoblu', short: 'BOL', shirt: '#1e3a8a', accent: '#b91c1c', pattern: 'stripes', shape: 'shield', att: 81, mid: 82, def: 82, formation: '4-2-3-1', tagline: 'Orden y posesión', stadium: 'Renato DallAra', altitudeM: 54 },
      { name: 'Torino Granata', short: 'TOR', shirt: '#7f1d1d', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 80, mid: 80, def: 81, formation: '3-5-2', tagline: 'Garra granata', stadium: 'Olimpico Grande Torino', altitudeM: 240 },
      { name: 'Udine Bianconeri', short: 'UDI', shirt: '#f8fafc', accent: '#111827', pattern: 'stripes', shape: 'shield', att: 79, mid: 79, def: 79, formation: '3-5-2', tagline: 'Físico y amplitud', stadium: 'Bluenergy Stadium', altitudeM: 113 },
      { name: 'Genova Grifone', short: 'GEN', shirt: '#1e3a8a', accent: '#dc2626', pattern: 'halves', shape: 'shield', att: 78, mid: 78, def: 79, formation: '3-5-2', tagline: 'Decano del calcio', stadium: 'Luigi Ferraris', altitudeM: 18 },
      { name: 'Monza Biancorossi', short: 'MZA', shirt: '#dc2626', accent: '#f8fafc', pattern: 'band', shape: 'shield', att: 78, mid: 78, def: 78, formation: '3-4-2-1', tagline: 'Transición rápida lombarda', stadium: 'U-Power Stadium', altitudeM: 162 },
      { name: 'Parma Gialloblu', short: 'PAR', shirt: '#facc15', accent: '#1d4ed8', pattern: 'band', shape: 'shield', att: 78, mid: 78, def: 77, formation: '4-2-3-1', tagline: 'Juventud y velocidad', stadium: 'Ennio Tardini', altitudeM: 57 },
      { name: 'Sardegna Rossoblu', short: 'CAG', shirt: '#1e3a8a', accent: '#b91c1c', pattern: 'halves', shape: 'shield', att: 77, mid: 77, def: 78, formation: '4-4-2', tagline: 'Resistencia de Cerdeña', stadium: 'Unipol Domus', altitudeM: 10 },
    ],
  },
  {
    leagueId: 'ger',
    country: 'Alemania',
    league: 'Bundesliga',
    region: 'eu',
    flavor: 'de',
    clubs: [
      {
        name: 'München Rot', short: 'BAY', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 92, mid: 90, def: 88, formation: '4-2-3-1', tagline: 'Gigante bávaro de Europa', stadium: 'Allianz Arena', altitudeM: 519,
        players: [
          ['Manuel Neuer', 1, 3], ['Joshua Kimmich', 6, 4], ['Dayot Upamecano', 2, 3], ['Kim Min-jae', 3, 3], ['Alphonso Davies', 19, 3],
          ['Aleksandar Pavlović', 45, 2], ['Leon Goretzka', 8, 2], ['Jamal Musiala', 42, 5], ['Michael Olise', 17, 3], ['Harry Kane', 9, 5], ['Serge Gnabry', 7, 2],
        ],
      },
      {
        name: 'Leverkusen Werkself', short: 'LEV', shirt: '#111827', accent: '#dc2626', pattern: 'band', shape: 'shield',
        att: 88, mid: 89, def: 87, formation: '3-4-2-1', tagline: 'Precisión y juego dinámico', stadium: 'BayArena', altitudeM: 43,
        players: [
          ['Lukáš Hrádecký', 1, 2], ['Edmond Tapsoba', 12, 3], ['Jonathan Tah', 4, 3], ['Piero Hincapié', 3, 3], ['Álex Grimaldo', 20, 4],
          ['Granit Xhaka', 34, 4], ['Exequiel Palacios', 25, 3], ['Florian Wirtz', 10, 5], ['Jeremie Frimpong', 30, 3], ['Victor Boniface', 22, 3], ['Martin Terrier', 11, 2],
        ],
      },
      {
        name: 'Dortmund Gelb', short: 'BVB', shirt: '#facc15', accent: '#111827', pattern: 'solid', shape: 'round',
        att: 87, mid: 85, def: 84, formation: '4-2-3-1', tagline: 'El muro amarillo', stadium: 'Signal Iduna Park', altitudeM: 86,
        players: [
          ['Gregor Kobel', 1, 4], ['Julian Ryerson', 26, 2], ['Nico Schlotterbeck', 4, 3], ['Waldemar Anton', 3, 2], ['Ramy Bensebaini', 5, 1],
          ['Emre Can', 23, 2], ['Marcel Sabitzer', 20, 2], ['Julian Brandt', 10, 3], ['Karim Adeyemi', 27, 2], ['Serhou Guirassy', 9, 3], ['Jamie Gittens', 43, 2],
        ],
      },
      {
        name: 'Leipzig Rot-Weiß', short: 'RBL', shirt: '#f8fafc', accent: '#dc2626', pattern: 'sash', shape: 'shield',
        att: 86, mid: 85, def: 84, formation: '4-4-2', tagline: 'Transición veloz alemana', stadium: 'Red Bull Arena', altitudeM: 113,
        players: [
          ['Péter Gulácsi', 1, 2], ['Benjamin Henrichs', 39, 2], ['Willi Orbán', 4, 3], ['Castello Lukeba', 23, 2], ['David Raum', 22, 2],
          ['Amadou Haidara', 8, 2], ['Xaver Schlager', 24, 2], ['Xavi Simons', 10, 4], ['Antonio Nusa', 7, 2], ['Loïs Openda', 11, 3], ['Benjamin Šeško', 30, 3],
        ],
      },
      { name: 'Stuttgart Weiß-Rot', short: 'VFB', shirt: '#f8fafc', accent: '#dc2626', pattern: 'band', shape: 'shield', att: 84, mid: 84, def: 82, formation: '4-2-3-1', tagline: 'Presión alta y toque', stadium: 'MHP Arena', altitudeM: 220 },
      { name: 'Frankfurt Adler', short: 'SGE', shirt: '#111827', accent: '#dc2626', pattern: 'stripes', shape: 'round', att: 84, mid: 82, def: 81, formation: '3-4-2-1', tagline: 'Potencia en contragolpe', stadium: 'Deutsche Bank Park', altitudeM: 112 },
      { name: 'Freiburg Schwarzwald', short: 'SCF', shirt: '#dc2626', accent: '#111827', pattern: 'solid', shape: 'shield', att: 81, mid: 81, def: 81, formation: '4-2-3-1', tagline: 'Estabilidad táctica', stadium: 'Europa-Park', altitudeM: 278 },
      { name: 'Wolfsburg Grün-Weiß', short: 'WOB', shirt: '#16a34a', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 81, mid: 80, def: 80, formation: '4-2-3-1', tagline: 'Fuerza en transiciones', stadium: 'Volkswagen Arena', altitudeM: 63 },
      { name: 'Gladbach Fohlen', short: 'BMG', shirt: '#f8fafc', accent: '#111827', pattern: 'stripes', shape: 'diamond', att: 80, mid: 80, def: 79, formation: '4-2-3-1', tagline: 'Clásico del Rin', stadium: 'Borussia-Park', altitudeM: 70 },
      { name: 'Kraichgau Blau', short: 'TSG', shirt: '#2563eb', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 80, mid: 79, def: 78, formation: '3-5-2', tagline: 'Juego vertical', stadium: 'PreZero Arena', altitudeM: 154 },
      { name: 'Bremen Grün-Weiß', short: 'SVW', shirt: '#15803d', accent: '#f8fafc', pattern: 'solid', shape: 'diamond', att: 79, mid: 79, def: 78, formation: '3-5-2', tagline: 'Tradición en el norte', stadium: 'Weserstadion', altitudeM: 12 },
      { name: 'Mainz Rot-Weiß', short: 'M05', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'round', att: 79, mid: 79, def: 79, formation: '3-4-2-1', tagline: 'Intensidad alemana', stadium: 'Mewa Arena', altitudeM: 120 },
      { name: 'Augsburg Weiß-Grün', short: 'FCA', shirt: '#f8fafc', accent: '#15803d', pattern: 'solid', shape: 'shield', att: 78, mid: 78, def: 78, formation: '4-3-1-2', tagline: 'Bloque disciplinado', stadium: 'WWK Arena', altitudeM: 495 },
      { name: 'Köpenick Rot', short: 'FCU', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 78, mid: 78, def: 80, formation: '3-5-2', tagline: 'Espíritu luchador', stadium: 'Alte Försterei', altitudeM: 35 },
      { name: 'Heidenheim Blau-Rot', short: 'HDH', shirt: '#1d4ed8', accent: '#dc2626', pattern: 'solid', shape: 'shield', att: 77, mid: 77, def: 78, formation: '4-2-3-1', tagline: 'Orden colectivo', stadium: 'Voith-Arena', altitudeM: 550 },
    ],
  },
  {
    leagueId: 'fra',
    country: 'Francia',
    league: 'Ligue 1',
    region: 'eu',
    flavor: 'fr',
    clubs: [
      {
        name: 'Paris Bleu', short: 'PSG', shirt: '#004170', accent: '#da291c', pattern: 'band', shape: 'round',
        att: 90, mid: 89, def: 87, formation: '4-3-3', tagline: 'Dominio total en París', stadium: 'Parc des Princes', altitudeM: 35,
        players: [
          ['Gianluigi Donnarumma', 1, 4], ['Achraf Hakimi', 2, 4], ['Marquinhos', 5, 4], ['Willian Pacho', 51, 3], ['Nuno Mendes', 25, 3],
          ['Vitinha', 17, 4], ['João Neves', 87, 3], ['Warren Zaïre-Emery', 33, 3], ['Ousmane Dembélé', 10, 4], ['Bradley Barcola', 29, 3], ['Gonçalo Ramos', 9, 2],
        ],
      },
      {
        name: 'Principauté Rouge', short: 'MON', shirt: '#e11d48', accent: '#f8fafc', pattern: 'sash', shape: 'shield',
        att: 85, mid: 84, def: 83, formation: '4-2-3-1', tagline: 'Elegancia en el Principado', stadium: 'Stade Louis II', altitudeM: 12,
        players: [
          ['Radosław Majecki', 1, 1], ['Vanderson', 2, 2], ['Thilo Kehrer', 5, 2], ['Wilfried Singo', 17, 2], ['Caio Henrique', 12, 2],
          ['Denis Zakaria', 6, 3], ['Lamine Camara', 15, 2], ['Aleksandr Golovin', 10, 3], ['Maghnes Akliouche', 11, 2], ['Folarin Balogun', 9, 2], ['Eliesse Ben Seghir', 7, 2],
        ],
      },
      {
        name: 'Marseille Blanc', short: 'OM', shirt: '#f8fafc', accent: '#0ea5e9', pattern: 'solid', shape: 'shield',
        att: 85, mid: 84, def: 82, formation: '4-2-3-1', tagline: 'Fuego del Vélodrome', stadium: 'Orange Vélodrome', altitudeM: 16,
        players: [
          ['Gerónimo Rulli', 1, 2], ['Michael Murillo', 62, 1], ['Leonardo Balerdi', 5, 2], ['Lilian Brassier', 20, 1], ['Quentin Merlin', 29, 1],
          ['Pierre-Emile Højbjerg', 23, 3], ['Adrien Rabiot', 25, 3], ['Mason Greenwood', 10, 3], ['Amine Harit', 11, 2], ['Elye Wahi', 9, 2], ['Luis Henrique', 44, 1],
        ],
      },
      {
        name: 'Lille Métropole', short: 'LIL', shirt: '#dc2626', accent: '#0f172a', pattern: 'band', shape: 'hex',
        att: 84, mid: 83, def: 83, formation: '4-2-3-1', tagline: 'Cantera y orden táctico', stadium: 'Pierre-Mauroy', altitudeM: 22,
        players: [
          ['Lucas Chevalier', 30, 3], ['Thomas Meunier', 12, 1], ['Bafodé Diakité', 18, 2], ['Alexsandro', 4, 2], ['Gabriel Gudmundsson', 5, 1],
          ['Benjamin André', 21, 2], ['Ayyoub Bouaddi', 32, 1], ['Edon Zhegrova', 23, 3], ['Angel Gomes', 8, 2], ['Jonathan David', 9, 3], ['Osame Sahraoui', 11, 1],
        ],
      },
      { name: 'Lyon Blanc', short: 'OL', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'band', shape: 'shield', att: 83, mid: 82, def: 81, formation: '4-3-3', tagline: 'Cantera histórica francesa', stadium: 'Groupama Stadium', altitudeM: 185 },
      { name: 'Nice Aiglons', short: 'NIC', shirt: '#111827', accent: '#dc2626', pattern: 'stripes', shape: 'shield', att: 82, mid: 82, def: 82, formation: '3-4-3', tagline: 'Equilibrio en la Costa Azul', stadium: 'Allianz Riviera', altitudeM: 25 },
      { name: 'Lens Sang-Or', short: 'LEN', shirt: '#facc15', accent: '#dc2626', pattern: 'halves', shape: 'shield', att: 81, mid: 81, def: 82, formation: '3-4-1-2', tagline: 'Aliento minero en Bollaert', stadium: 'Bollaert-Delelis', altitudeM: 42 },
      { name: 'Rennes Rouge-Noir', short: 'REN', shirt: '#dc2626', accent: '#111827', pattern: 'solid', shape: 'shield', att: 81, mid: 81, def: 80, formation: '4-3-3', tagline: 'Talento en Bretaña', stadium: 'Roazhon Park', altitudeM: 32 },
      { name: 'Brest Bretagne', short: 'SB29', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 80, mid: 80, def: 80, formation: '4-3-3', tagline: 'Garra atlántica', stadium: 'Francis-Le Blé', altitudeM: 34 },
      { name: 'Reims Champagne', short: 'REI', shirt: '#dc2626', accent: '#f8fafc', pattern: 'sleeves', shape: 'shield', att: 79, mid: 79, def: 79, formation: '4-2-3-1', tagline: 'Fútbol directo', stadium: 'Auguste-Delaune', altitudeM: 88 },
      { name: 'Strasbourg Alsace', short: 'RCS', shirt: '#0284c7', accent: '#f8fafc', pattern: 'solid', shape: 'shield', att: 79, mid: 78, def: 78, formation: '3-4-2-1', tagline: 'Energía juvenil', stadium: 'La Meinau', altitudeM: 142 },
      { name: 'Toulouse Violet', short: 'TFC', shirt: '#6d28d9', accent: '#f8fafc', pattern: 'stripes', shape: 'round', att: 78, mid: 79, def: 78, formation: '3-4-2-1', tagline: 'Modelo moderno', stadium: 'Stadium de Toulouse', altitudeM: 145 },
      { name: 'Nantes Canaris', short: 'NAN', shirt: '#facc15', accent: '#16a34a', pattern: 'solid', shape: 'shield', att: 78, mid: 78, def: 78, formation: '4-2-3-1', tagline: 'Toque canario', stadium: 'La Beaujoire', altitudeM: 20 },
      { name: 'Montpellier Hérault', short: 'MHSC', shirt: '#1e3a8a', accent: '#f97316', pattern: 'solid', shape: 'round', att: 77, mid: 77, def: 77, formation: '4-2-3-1', tagline: 'Tradición occitana', stadium: 'La Mosson', altitudeM: 32 },
      { name: 'Auxerre Bourgogne', short: 'AJA', shirt: '#f8fafc', accent: '#2563eb', pattern: 'solid', shape: 'shield', att: 77, mid: 77, def: 78, formation: '4-2-3-1', tagline: 'Orden de Borgoña', stadium: 'Abbé-Deschamps', altitudeM: 102 },
    ],
  },
];

const ALL_LEAGUES_DATA = [...REAL_LEAGUES_DATA, ...EUROPE_LEAGUES_DATA, ...SECOND_DIV_DATA];

const TEAM_DEFS = ALL_LEAGUES_DATA.flatMap((lg, lgIdx) => lg.clubs.map((c, i) => {
  const tier = lg.tier || 1;
  const slugCountry = lg.country.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const id = `${slugCountry}${tier === 2 ? '2' : ''}-${c.short.toLowerCase()}`;
  const n = lgIdx * 10 + i;
  return {
    id,
    name: c.name,
    short: c.short,
    country: lg.country,
    league: lg.league,
    leagueId: lg.leagueId,
    region: lg.region || 'sa',
    tier,
    parentLeagueId: lg.parentLeagueId || null,
    stadium: c.stadium || (lg.region === 'eu' ? 'Estadio Europeo' : 'Estadio Sudamericano'),
    altitudeM: c.altitudeM || 50,
    flavor: lg.flavor,
    att: c.att,
    mid: c.mid,
    def: c.def,
    home: kit(c.shirt, c.accent, c.pattern, c.shirt === '#f8fafc' ? c.accent : c.shirt, c.accent, c.shirt === '#f8fafc' || c.shirt === '#facc15' || c.shirt === '#f4e9c8' ? '#111827' : '#f8fafc'),
    away: kit(c.accent, c.shirt, c.pattern === 'solid' ? 'band' : 'solid', c.accent, c.shirt, c.accent === '#f8fafc' || c.accent === '#facc15' ? '#111827' : '#f8fafc'),
    crest: { shape: c.shape || 'shield', emblem: ['star', 'crown', 'ball', 'bolt', 'wave'][n % 5], mono: c.short.slice(0, 2) },
    style: {
      formation: c.formation || '4-2-3-1',
      mentality: c.att - c.def >= 2 ? 1 : c.def > c.att ? -1 : 0,
      width: 0.5 + (n % 5) * 0.08,
      depth: 0.45 + (n % 4) * 0.1,
      pressing: 0.5 + (n % 5) * 0.08,
      tempo: 0.52 + (n % 4) * 0.1,
      line: 0.48 + (n % 4) * 0.08,
    },
    tagline: c.tagline || (lg.region === 'eu' ? 'Club europeo de élite' : 'Club sudamericano'),
    realPlayers: c.players || [],
  };
}));

const SKIN = ['#f2c9a6', '#e6b38c', '#d19a73', '#b77c55', '#8f5a3a', '#6b4129', '#f5d3b5'];
const HAIR = ['#1b1512', '#2d2018', '#4a3020', '#6e4a2a', '#b08a4e', '#d9c07a', '#111111', '#8a3b1e'];

function makeAttrs(pos, base, rng) {
  const prof = PROFILE[pos];
  const a = {};
  for (const k of ATTR_KEYS) a[k] = Math.round(clamp(base + prof[k] + rng.gauss() * 3.0, 30, 99));
  return a;
}

function overall(pos, a, gkRating) {
  if (pos === 'GK') return gkRating;
  const w = OVR_WEIGHTS[WEIGHT_OF[pos]];
  let s = 0;
  for (const k in w) s += a[k] * w[k];
  return Math.round(clamp(s, 40, 99));
}

function splitName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/);
  if (parts.length <= 1) return { full: parts[0] || 'Jugador', short: parts[0] || 'Jugador', initial: parts[0] || 'Jugador' };
  const last = parts.slice(parts.length >= 3 && parts[parts.length - 2].length <= 3 ? -2 : -1).join(' ');
  return {
    full: parts.join(' '),
    short: last,
    initial: `${parts[0][0]}. ${last}`,
  };
}

export function buildSquad(def) {
  const rng = new RNG(hashString(def.id + '-real-squad-2026'));
  const used = new Set();
  const realList = def.realPlayers || [];
  const players = [];
  SQUAD_TEMPLATE.forEach(([pos, templateNum], i) => {
    const starter = i < 11;
    const real = realList[i];
    let full, short, initial, number, mod = 0;
    if (real && real[0]) {
      const sp = splitName(real[0]);
      full = sp.full; short = sp.short; initial = sp.initial;
      number = real[1] || templateNum;
      mod = Number(real[2]) || 0;
      used.add(short);
    } else {
      const fl = NAMES[def.flavor] ? def.flavor : 'es';
      let first, last, tries = 0;
      do {
        first = rng.pick(NAMES[fl].first);
        last = rng.pick(NAMES[fl].last);
        tries++;
      } while (used.has(last) && tries < 30);
      used.add(last);
      full = `${first} ${last}`;
      short = last;
      initial = `${first[0]}. ${last}`;
      number = templateNum;
    }
    const line = LINE_OF[pos];
    const lineRating = line === 'ATT' ? def.att : line === 'MID' ? def.mid : def.def;
    const base = lineRating + (starter ? rng.range(-0.6, 1.4) : rng.range(-4.5, -1.8)) + mod;
    const attrs = makeAttrs(pos, base, rng);
    const gkRating = Math.round(clamp(base + rng.gauss() * 1.8, 52, 95));
    if (pos === 'GK') attrs.porteria = gkRating;
    players.push({
      id: `${def.id}-${i}-${number}`,
      name: full,
      short,
      initial,
      number,
      pos,
      age: rng.int(19, 35),
      attrs,
      ovr: overall(pos, attrs, gkRating),
      skin: rng.pick(SKIN),
      hair: rng.pick(HAIR),
      hairStyle: rng.int(0, 3),
      height: rng.range(0.94, 1.06) + (pos === 'GK' || pos === 'CB' ? 0.03 : 0),
    });
  });
  return players;
}

export const TEAMS = TEAM_DEFS.map((def) => {
  const squad = buildSquad(def);
  return {
    ...def,
    squad,
    ovr: Math.round((def.att + def.mid + def.def) / 3),
  };
});

export const FIRST_DIV_TEAMS = TEAMS.filter((t) => (t.tier || 1) === 1);
export const SECOND_DIV_TEAMS = TEAMS.filter((t) => (t.tier || 1) === 2);
export const SA_TEAMS = FIRST_DIV_TEAMS.filter((t) => (t.region || 'sa') === 'sa');
export const EU_TEAMS = FIRST_DIV_TEAMS.filter((t) => t.region === 'eu');
export const SA_SECOND_TEAMS = SECOND_DIV_TEAMS.filter((t) => (t.region || 'sa') === 'sa');
export const EU_SECOND_TEAMS = SECOND_DIV_TEAMS.filter((t) => t.region === 'eu');

// Selecciones nacionales de Sudamérica (CONMEBOL) exclusivas para Fútbol Sala / Baby Fútbol.
// Sus plantillas potencian regate, control de suela, agilidad y aceleración en cancha corta.
const SA_FUTSAL_DEFS = [
  {
    id: 'sel-arg', isNational: true, isFutsal: true,
    name: 'Argentina', short: 'ARG', country: 'Argentina', flag: '🇦🇷',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'Estadio Parque Roca · Buenos Aires', altitudeM: 25, flavor: 'es',
    att: 91, mid: 90, def: 88,
    home: kit('#75aadb', '#ffffff', 'stripes', '#0f172a', '#ffffff', '#0f172a'),
    away: kit('#1e3a8a', '#75aadb', 'sash', '#1e3a8a', '#1e3a8a', '#f8fafc'),
    crest: { shape: 'shield', emblem: 'stars', mono: 'AR' },
    style: { formation: '4-3-3', mentality: 1, width: 0.72, depth: 0.72, pressing: 0.78, tempo: 0.85, line: 0.65 },
    tagline: 'La Albiceleste · Magia y gambeta',
    realPlayers: [
      ['Nicolás Sarmiento', 1, 2], ['Maximiliano Rescia', 2, 2], ['Lucas Taborda', 4, 2], ['Santiago Basile', 5, 2],
      ['Alan Brandi', 3, 3], ['Matías Rosa', 6, 2], ['Ángel Claudino', 8, 2], ['Luciano Gauna', 10, 4],
      ['Kevin Arrieta', 7, 3], ['Cristian Borruto', 9, 4], ['Constantino Vaporaki', 11, 3],
      ['Matías Starna', 12, 1], ['Sebastián Corso', 14, 1], ['Lucas Tripodi', 15, 1], ['Agustín Plaza', 16, 1],
      ['Tomás Pescio', 17, 1], ['Lucas Flores', 18, 1], ['Nicolás Lachaga', 19, 1],
    ],
  },
  {
    id: 'sel-bra', isNational: true, isFutsal: true,
    name: 'Brasil', short: 'BRA', country: 'Brasil', flag: '🇧🇷',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'Ginásio do Ibirapuera · São Paulo', altitudeM: 760, flavor: 'pt',
    att: 94, mid: 92, def: 88,
    home: kit('#facc15', '#16a34a', 'solid', '#1d4ed8', '#f8fafc', '#16a34a'),
    away: kit('#1d4ed8', '#facc15', 'solid', '#f8fafc', '#1d4ed8', '#facc15'),
    crest: { shape: 'shield', emblem: 'stars', mono: 'BR' },
    style: { formation: '4-3-3', mentality: 2, width: 0.78, depth: 0.74, pressing: 0.80, tempo: 0.90, line: 0.68 },
    tagline: 'A Seleção · Joga Bonito y fantasía',
    realPlayers: [
      ['Guitta Mendes', 1, 3], ['Marlon Araújo', 2, 2], ['Neguinho Oliveira', 4, 2], ['Rafa Santos', 5, 2],
      ['Dyego Zuffo', 3, 4], ['Arthur Guilherme', 6, 3], ['Felipe Valério', 8, 3], ['Marcel Marques', 10, 5],
      ['Leandro Lino', 7, 4], ['Ferrão Silva', 9, 4], ['Pito Rocha', 11, 5],
      ['Willian Dorn', 12, 2], ['Marcênio Ribeiro', 14, 2], ['Lucas Gomes', 15, 2], ['Bruno Taffy', 16, 2],
      ['Gadeia Alves', 17, 2], ['Rodrigo Hardy', 18, 2], ['Matheus Rodrigues', 19, 1],
    ],
  },
  {
    id: 'sel-uru', isNational: true, isFutsal: true,
    name: 'Uruguay', short: 'URU', country: 'Uruguay', flag: '🇺🇾',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'Antel Arena · Montevideo', altitudeM: 43, flavor: 'es',
    att: 84, mid: 84, def: 85,
    home: kit('#38bdf8', '#0f172a', 'solid', '#0f172a', '#0f172a', '#0f172a'),
    away: kit('#f8fafc', '#38bdf8', 'band', '#38bdf8', '#f8fafc', '#0f172a'),
    crest: { shape: 'shield', emblem: 'star', mono: 'UY' },
    style: { formation: '4-2-3-1', mentality: 0, width: 0.68, depth: 0.68, pressing: 0.82, tempo: 0.78, line: 0.62 },
    tagline: 'La Celeste · Garra charrúa en el parqué',
    realPlayers: [
      ['Mathías Fernández', 1, 2], ['Maximiliano Navarro', 2, 1], ['Ignacio Salgués', 4, 2], ['Nicolás Lamas', 5, 1],
      ['Agustín Sosa', 3, 2], ['Brandon Díaz', 6, 2], ['Richard Catardo', 8, 2], ['Nicolás Martínez', 10, 3],
      ['Leandro Ataídes', 7, 2], ['Diego Defiore', 9, 2], ['Camilo García', 11, 2],
      ['Christian Gaitán', 12, 1], ['Franco Duque', 14, 1], ['Mateo Silva', 15, 1], ['Lucas Rodríguez', 16, 1],
      ['Facundo Labarthe', 17, 1], ['Joaquín Varietti', 18, 1], ['Sebastián Castro', 19, 1],
    ],
  },
  {
    id: 'sel-col', isNational: true, isFutsal: true,
    name: 'Colombia', short: 'COL', country: 'Colombia', flag: '🇨🇴',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'Coliseo El Pueblo · Cali', altitudeM: 1018, flavor: 'es',
    att: 87, mid: 86, def: 84,
    home: kit('#facc15', '#1d4ed8', 'band', '#1d4ed8', '#dc2626', '#1d4ed8'),
    away: kit('#0f172a', '#f97316', 'sash', '#0f172a', '#f97316', '#f8fafc'),
    crest: { shape: 'round', emblem: 'crown', mono: 'CO' },
    style: { formation: '4-3-3', mentality: 1, width: 0.74, depth: 0.70, pressing: 0.76, tempo: 0.86, line: 0.64 },
    tagline: 'La Tricolor · Ritmo, taco y caño',
    realPlayers: [
      ['José Sánchez', 1, 2], ['Felipe Echavarría', 2, 2], ['Julián Pardo', 4, 2], ['Jorge Abril', 5, 2],
      ['Camilo Reyes', 3, 2], ['Harrison Santos', 6, 2], ['Yulián Díaz', 8, 2], ['Angellot Caro', 10, 4],
      ['Jorge Cuervo', 7, 3], ['Jhonatan Toro', 9, 2], ['Eduardo Riaño', 11, 3],
      ['Andrés Matos', 12, 1], ['Luis Posada', 14, 1], ['Sebastián Sánchez', 15, 1], ['Kevin Mejía', 16, 1],
      ['Brayan Zapata', 17, 1], ['Cristian Neme', 18, 1], ['Wilmar Ramírez', 19, 1],
    ],
  },
  {
    id: 'sel-chi', isNational: true, isFutsal: true,
    name: 'Chile', short: 'CHI', country: 'Chile', flag: '🇨🇱',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'Polideportivo Estadio Nacional · Santiago', altitudeM: 570, flavor: 'es',
    att: 83, mid: 82, def: 81,
    home: kit('#dc2626', '#1e3a8a', 'solid', '#1e3a8a', '#f8fafc', '#f8fafc'),
    away: kit('#f8fafc', '#dc2626', 'sash', '#dc2626', '#1e3a8a', '#1e3a8a'),
    crest: { shape: 'shield', emblem: 'star', mono: 'CL' },
    style: { formation: '4-3-3', mentality: 1, width: 0.72, depth: 0.68, pressing: 0.80, tempo: 0.82, line: 0.62 },
    tagline: 'La Roja · Baby fútbol de barrio y garra',
    realPlayers: [
      ['Bastián Farías', 1, 2], ['Bernardo Araya', 2, 2], ['Javier Fuentealba', 4, 2], ['Diego Chacón', 5, 1],
      ['Nicolás Lagos', 3, 2], ['Eduardo Martínez-Conde', 6, 2], ['Sebastián Figueroa', 8, 2], ['Joshua Barrios', 10, 3],
      ['Alan Morán', 7, 2], ['Renato Martínez', 9, 2], ['Christian Palacios', 11, 2],
      ['Martín Toledo', 12, 1], ['Cristian Arredondo', 14, 1], ['Matías Toledo', 15, 1], ['Braulio Jara', 16, 1],
      ['Fabián Vásquez', 17, 1], ['Ignacio Herrera', 18, 1], ['Tomás Reyes', 19, 1],
    ],
  },
  {
    id: 'sel-ecu', isNational: true, isFutsal: true,
    name: 'Ecuador', short: 'ECU', country: 'Ecuador', flag: '🇪🇨',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'Coliseo Voltaire Paladines · Guayaquil', altitudeM: 2850, flavor: 'es',
    att: 83, mid: 82, def: 80,
    home: kit('#eab308', '#1e3a8a', 'sash', '#1e3a8a', '#dc2626', '#1e3a8a'),
    away: kit('#1e3a8a', '#eab308', 'stripes', '#0f172a', '#1e3a8a', '#eab308'),
    crest: { shape: 'shield', emblem: 'crown', mono: 'EC' },
    style: { formation: '4-3-3', mentality: 1, width: 0.74, depth: 0.70, pressing: 0.78, tempo: 0.84, line: 0.60 },
    tagline: 'La Tri · Velocidad pura en transición',
    realPlayers: [
      ['Andrés Chica', 1, 2], ['Bryan Salazar', 2, 1], ['Steven Soria', 4, 2], ['Jhonny Meza', 5, 1],
      ['Jordan Mercado', 3, 2], ['Dalember Segura', 6, 2], ['Jimmy Espinales', 8, 2], ['Jorge Portocarrero', 10, 3],
      ['Alejandro Nazareno', 7, 2], ['Edisson Serrano', 9, 2], ['Felipe Arteaga', 11, 2],
      ['Carlos Mendoza', 12, 1], ['Diego Quiñónez', 14, 1], ['Kevin Paredes', 15, 1], ['Luis Alcívar', 16, 1],
      ['Marcos Montaño', 17, 1], ['Anthony Vélez', 18, 1], ['Erick Zambrano', 19, 1],
    ],
  },
  {
    id: 'sel-per', isNational: true, isFutsal: true,
    name: 'Perú', short: 'PER', country: 'Perú', flag: '🇵🇪',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'Polideportivo Villa El Salvador · Lima', altitudeM: 154, flavor: 'es',
    att: 82, mid: 82, def: 80,
    home: kit('#f8fafc', '#dc2626', 'sash', '#f8fafc', '#dc2626', '#dc2626'),
    away: kit('#dc2626', '#f8fafc', 'sash', '#dc2626', '#f8fafc', '#f8fafc'),
    crest: { shape: 'shield', emblem: 'chevrons', mono: 'PE' },
    style: { formation: '4-2-3-1', mentality: 0, width: 0.70, depth: 0.66, pressing: 0.74, tempo: 0.80, line: 0.58 },
    tagline: 'La Blanquirroja · Chocolate y pisada',
    realPlayers: [
      ['Eder Pérez', 1, 2], ['Jorge Aguilar', 2, 1], ['Toni Alvarado', 4, 2], ['Xavier Tavera', 5, 2],
      ['Hugo Barrantes', 3, 2], ['Sebastián Obando', 6, 2], ['Luis Ramos', 8, 2], ['Renzo Ramírez', 10, 3],
      ['Jordi Rivera', 7, 2], ['Johnny Rodríguez', 9, 2], ['Paolo Ulloa', 11, 2],
      ['Alonso Tizón', 12, 1], ['Juan Saravia', 14, 1], ['Junior Ulloa', 15, 1], ['Alexánder Aguirre', 16, 1],
      ['Denilson Zegarra', 17, 1], ['Marcos Canto', 18, 1], ['Ángel Angulo', 19, 1],
    ],
  },
  {
    id: 'sel-par', isNational: true, isFutsal: true,
    name: 'Paraguay', short: 'PAR', country: 'Paraguay', flag: '🇵🇾',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'SND Arena · Asunción', altitudeM: 43, flavor: 'es',
    att: 88, mid: 87, def: 87,
    home: kit('#dc2626', '#ffffff', 'stripes', '#1e3a8a', '#1e3a8a', '#1e3a8a'),
    away: kit('#1e3a8a', '#dc2626', 'band', '#1e3a8a', '#f8fafc', '#f8fafc'),
    crest: { shape: 'round', emblem: 'star', mono: 'PY' },
    style: { formation: '4-3-3', mentality: 1, width: 0.72, depth: 0.70, pressing: 0.84, tempo: 0.86, line: 0.65 },
    tagline: 'La Albirroja · Potencia histórica de sala',
    realPlayers: [
      ['Giovanni González', 1, 3], ['Damián Mareco', 2, 2], ['Julio Mareco', 4, 2], ['Emerson Méndez', 5, 2],
      ['Francisco Martínez', 3, 2], ['Pedro Pascottini', 6, 2], ['Alan Rojas', 8, 2], ['Javier Salas', 10, 4],
      ['Arnaldo Báez', 7, 3], ['Richard Rejala', 9, 3], ['Jorge Espinoza', 11, 3],
      ['Igor Insfrán', 12, 1], ['Aldo Amarilla', 14, 1], ['Hugo Martínez', 15, 1], ['Iván González', 16, 1],
      ['Daniel Ozuna', 17, 1], ['Vander Salas', 18, 1], ['Rodrigo Ayala', 19, 1],
    ],
  },
  {
    id: 'sel-ven', isNational: true, isFutsal: true,
    name: 'Venezuela', short: 'VEN', country: 'Venezuela', flag: '🇻🇪',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'Poliedro de Caracas · Caracas', altitudeM: 900, flavor: 'es',
    att: 86, mid: 85, def: 84,
    home: kit('#6b122b', '#fbbf24', 'solid', '#450a1b', '#6b122b', '#fbbf24'),
    away: kit('#f8fafc', '#6b122b', 'band', '#6b122b', '#f8fafc', '#6b122b'),
    crest: { shape: 'shield', emblem: 'crown', mono: 'VE' },
    style: { formation: '4-3-3', mentality: 1, width: 0.74, depth: 0.70, pressing: 0.80, tempo: 0.85, line: 0.64 },
    tagline: 'La Vinotinto · Picante y desborde',
    realPlayers: [
      ['José Villalobos', 1, 2], ['Carlos Sanz', 2, 2], ['Greydelvid Terán', 4, 2], ['Jean Trujillo', 5, 2],
      ['Víctor Carreño', 3, 2], ['Kevin Briceño', 6, 2], ['Rafael Morillo', 8, 3], ['Jesús Viamonte', 10, 3],
      ['Wilmer Cabarcas', 7, 3], ['Milton Francia', 9, 2], ['Maikel Torres', 11, 3],
      ['Freddy Chacín', 12, 1], ['Carlos Vento', 14, 1], ['Andrés Terán', 15, 1], ['Oscar Fernández', 16, 1],
      ['Saimond Francia', 17, 1], ['Enzo Valbuena', 18, 1], ['Henry Gutiérrez', 19, 1],
    ],
  },
  {
    id: 'sel-bol', isNational: true, isFutsal: true,
    name: 'Bolivia', short: 'BOL', country: 'Bolivia', flag: '🇧🇴',
    league: 'Fútbol Sala CONMEBOL', leagueId: 'conmebol-futsal', region: 'sa',
    stadium: 'Coliseo Julio Borelli · La Paz', altitudeM: 3640, flavor: 'es',
    att: 80, mid: 80, def: 79,
    home: kit('#16a34a', '#facc15', 'solid', '#15803d', '#16a34a', '#facc15'),
    away: kit('#f8fafc', '#16a34a', 'sash', '#16a34a', '#f8fafc', '#16a34a'),
    crest: { shape: 'shield', emblem: 'bolt', mono: 'BO' },
    style: { formation: '4-2-3-1', mentality: 0, width: 0.68, depth: 0.66, pressing: 0.78, tempo: 0.80, line: 0.58 },
    tagline: 'La Verde · Ritmo incansable de altura',
    realPlayers: [
      ['Ramiro Mendivil', 1, 2], ['Carlos Ramos', 2, 1], ['Saúl Gareca', 4, 2], ['Juan Carlos Wende', 5, 1],
      ['Bruno Tecos', 3, 2], ['Miguel Padilla', 6, 2], ['Joel Guzmán', 8, 2], ['Yderf Yucra', 10, 3],
      ['Alejandro Choqueticlla', 7, 2], ['Horacio Miranda', 9, 2], ['Alan Valda', 11, 2],
      ['Fabián Mendoza', 12, 1], ['Luis Herrera', 14, 1], ['Kevin Magne', 15, 1], ['Roberto Guerrero', 16, 1],
      ['Iván Quispe', 17, 1], ['Mauricio Portales', 18, 1], ['Marcos Salazar', 19, 1],
    ],
  },
];

function buildFutsalSquad(def) {
  const squad = buildSquad(def);
  // Potencia regate, control de suela, aceleración y tiro corto de puntera (baby fútbol).
  for (const p of squad) {
    const isGK = p.pos === 'GK';
    p.attrs = {
      ...p.attrs,
      regate: clamp(Math.round(p.attrs.regate + (isGK ? 6 : 11)), 60, 99),
      control: clamp(Math.round(p.attrs.control + (isGK ? 6 : 10)), 62, 99),
      aceleracion: clamp(Math.round(p.attrs.aceleracion + 7), 62, 99),
      ritmo: clamp(Math.round(p.attrs.ritmo + 5), 60, 99),
      pase: clamp(Math.round(p.attrs.pase + 6), 60, 99),
      resistencia: clamp(Math.round(p.attrs.resistencia + 8), 66, 99),
    };
    p.futsal = true;
    p.ovr = overall(p.pos, p.attrs, p.attrs.porteria || 75);
  }
  return squad;
}

export const SA_FUTSAL_TEAMS = SA_FUTSAL_DEFS.map((def) => {
  const squad = buildFutsalSquad(def);
  return {
    ...def,
    squad,
    ovr: Math.round((def.att + def.mid + def.def) / 3),
  };
});

export function getFutsalTeam(id) {
  return SA_FUTSAL_TEAMS.find((t) => t.id === id) || SA_FUTSAL_TEAMS[0];
}

export function getTeamRegion(teamOrId) {
  const t = typeof teamOrId === 'string' ? getTeam(teamOrId) : teamOrId;
  return t?.region || 'sa';
}

export function teamsByLeague(leagueOrCountry) {
  if (!leagueOrCountry || leagueOrCountry === 'TODOS' || leagueOrCountry === 'all') return TEAMS;
  return TEAMS.filter((t) => t.country === leagueOrCountry || t.leagueId === leagueOrCountry);
}

export const CUSTOM_CLUB_DEFAULT = {
  name: 'Club Atlético Sudamericano',
  short: 'CAS',
  tagline: 'Tu club fundado desde cero',
  country: 'Sudamérica',
  flavor: 'es',
  shirt: '#0ea5e9',
  accent: '#fbbf24',
  shorts: '#0f172a',
  pattern: 'sash',
  shape: 'shield',
  emblem: 'crown',
  formation: '4-3-3',
  att: 83,
  mid: 82,
  def: 81,
};

export function sanitizeCustomClub(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const str = (v, fb, max) => {
    const s = String(v || '').trim();
    return s ? s.slice(0, max) : fb;
  };
  const hex = (v, fb) => (/^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v) : fb);
  const name = str(c.name, CUSTOM_CLUB_DEFAULT.name, 26);
  const shortRaw = str(c.short, CUSTOM_CLUB_DEFAULT.short, 3).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const short = (shortRaw || 'CAS').slice(0, 3);
  return {
    ...CUSTOM_CLUB_DEFAULT,
    ...c,
    name,
    short,
    tagline: str(c.tagline, CUSTOM_CLUB_DEFAULT.tagline, 36),
    shirt: hex(c.shirt, CUSTOM_CLUB_DEFAULT.shirt),
    accent: hex(c.accent, CUSTOM_CLUB_DEFAULT.accent),
    shorts: hex(c.shorts, CUSTOM_CLUB_DEFAULT.shorts),
    pattern: c.pattern === 'half'
      ? 'halves'
      : (['solid', 'stripes', 'pinstripes', 'hoops', 'sash', 'halves', 'band', 'sleeves'].includes(c.pattern) ? c.pattern : 'sash'),
    shape: c.shape === 'circle'
      ? 'round'
      : (['shield', 'round', 'diamond', 'hex', 'pennant'].includes(c.shape) ? c.shape : 'shield'),
    emblem: ['star', 'stars', 'crown', 'wings', 'tower', 'bolt', 'wave', 'ball', 'chevrons', 'cross'].includes(c.emblem) ? c.emblem : 'crown',
    formation: ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2'].includes(c.formation) ? c.formation : '4-3-3',
    att: clamp(Number(c.att) || CUSTOM_CLUB_DEFAULT.att, 72, 92),
    mid: clamp(Number(c.mid) || CUSTOM_CLUB_DEFAULT.mid, 72, 92),
    def: clamp(Number(c.def) || CUSTOM_CLUB_DEFAULT.def, 72, 92),
  };
}

export function buildCustomClubTeam(raw) {
  const c = sanitizeCustomClub(raw);
  const numCol = (c.shirt.toLowerCase() === '#f8fafc' || c.shirt.toLowerCase() === '#ffffff') ? '#111827' : '#f8fafc';
  const def = {
    id: 'custom-club',
    isCustom: true,
    name: c.name,
    short: c.short,
    country: c.country || 'Sudamérica',
    league: 'Club Fundado',
    leagueId: 'custom',
    stadium: 'Estadio Propio',
    altitudeM: 50,
    flavor: c.flavor === 'pt' ? 'pt' : 'es',
    att: c.att,
    mid: c.mid,
    def: c.def,
    home: kit(c.shirt, c.accent, c.pattern, c.shorts, c.shirt, numCol),
    away: kit(c.accent, c.shirt, c.pattern === 'solid' ? 'band' : 'solid', c.accent, c.accent, '#f8fafc'),
    crest: { shape: c.shape, emblem: c.emblem, mono: c.short.slice(0, 2) },
    style: {
      formation: c.formation,
      mentality: 0,
      width: 0.6,
      depth: 0.6,
      pressing: 0.65,
      tempo: 0.65,
      line: 0.58,
    },
    tagline: c.tagline,
    realPlayers: [],
  };
  const squad = buildSquad(def);
  return {
    ...def,
    squad,
    ovr: Math.round((def.att + def.mid + def.def) / 3),
  };
}

export function syncCustomClub(raw) {
  if (!raw) return null;
  const team = buildCustomClubTeam(raw);
  const idx = TEAMS.findIndex((t) => t.id === 'custom-club');
  if (idx >= 0) TEAMS[idx] = team;
  else TEAMS.unshift(team);
  return team;
}

export function getTeam(id) {
  return TEAMS.find((t) => t.id === id) || TEAMS[0];
}

export const GK_KITS = [
  kit('#f2e94e', '#1a1a1a', 'solid', '#1a1a1a', '#f2e94e', '#1a1a1a'),
  kit('#ff7a1a', '#1a1a1a', 'solid', '#ff7a1a', '#ff7a1a', '#1a1a1a'),
  kit('#35d07f', '#0f3d26', 'solid', '#0f3d26', '#35d07f', '#0f3d26'),
  kit('#c05cf2', '#2a0f3a', 'solid', '#2a0f3a', '#c05cf2', '#ffffff'),
  kit('#5ad1f0', '#0e2b3a', 'solid', '#0e2b3a', '#5ad1f0', '#0e2b3a'),
  kit('#8c8c8c', '#111111', 'solid', '#111111', '#8c8c8c', '#ffffff'),
];

export const REFEREE_KIT = kit('#111418', '#e6ff3a', 'solid', '#111418', '#111418', '#e6ff3a');
