// Todas las ligas CONMEBOL (10 países sudamericanos), clubes reales, estadios,
// altitud y plantillas actualizadas con jugadores reales de la actualidad.
// Mantiene generación determinista para completar atributos y compatibilidad total con Node ESM.

import { RNG, hashString, clamp } from '../core/MathUtils.js';
import {
  SA_SECOND_LEAGUES, EU_SECOND_LEAGUES, SECOND_DIV_LEAGUES, SECOND_DIV_DATA,
} from './SecondDivisions.js';
import { expandAllLeaguesTo20 } from './LeagueExpansion.js';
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
          ['Agustín Lozano', 1, 2], ['Dante Rojas', 4, 2], ['Franco Acosta', 6, 2], ['Pablo Hidalgo', 28, 2], ['Lisandro Pardo', 21, 2],
          ['Gabriel Ríos', 24, 1], ['Hernán Paredes', 22, 1], ['Iván Jiménez', 10, 2], ['Carlos Guzmán', 8, 1], ['Lucas Domínguez', 9, 3], ['Joaquín Torres', 11, 2],
          ['Raúl Guerrero', 25, 0], ['Iván Pacheco', 17, 1], ['Sebastián Escobar', 20, -1], ['Benjamín Cardozo', 26, 0], ['Ignacio Duarte', 29, 0], ['Matías Tapia', 36, 1], ['Pablo Ledesma', 9, 2],
        ],
      },
      {
        name: 'Xeneize BA', short: 'BOC', shirt: '#0b3b8f', accent: '#facc15', pattern: 'band', shape: 'shield',
        att: 86, mid: 85, def: 84, formation: '4-2-3-1', tagline: 'Garra Xeneize en La Bombonera',
        stadium: 'La Bombonera', altitudeM: 15,
        players: [
          ['Esteban Godoy', 25, 2], ['Mario Vega', 17, 1], ['Diego Blanco', 4, 1], ['Julián Correa', 6, 2], ['Ramiro Carmona', 23, 1],
          ['Iván Hidalgo', 5, 4], ['Carlos Villalba', 22, 2], ['Maximiliano Vargas', 8, 2], ['Sergio Suárez', 7, 2], ['Thiago Delgado', 10, 4], ['Valentín Rojas', 16, 2],
          ['Andrés Ojeda', 12, -1], ['Emiliano Tapia', 32, 0], ['Dante Montoya', 3, -1], ['Bautista Ramírez', 15, 0], ['Franco Figueroa', 21, -1], ['Joaquín Molina', 33, 0], ['Ezequiel Gómez', 9, 1],
        ],
      },
      {
        name: 'Academia Avellaneda', short: 'RAC', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 85, mid: 83, def: 82, formation: '3-4-3', tagline: 'La Academia · Ataque vertical',
        stadium: 'El Cilindro', altitudeM: 15,
        players: [
          ['Bautista Morales', 21, 2], ['Sergio Duarte', 15, 1], ['Benjamín Zamora', 3, 2], ['Nahuel Guzmán', 2, 1], ['Lisandro Villar', 27, 1],
          ['Ciro Quiroga', 13, 2], ['Agustín Acosta', 5, 2], ['Emiliano Cabrera', 32, 1], ['Emiliano Tapia', 28, 1], ['Benjamín Luna', 9, 3], ['Santiago Vega', 7, 2],
          ['Sergio Álvarez', 25, -1], ['Benjamín Delgado', 23, -1], ['Martín Rojas', 34, -1], ['Milo Godoy', 36, 0], ['Federico Ortega', 16, -1], ['Tomás Cortés', 10, 1], ['Bruno Ojeda', 11, 1],
        ],
      },
      {
        name: 'Rojo Avellaneda', short: 'IND', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'solid', shape: 'shield',
        att: 81, mid: 81, def: 80, formation: '4-3-3', tagline: 'Rey de Copas · Tradición y garra',
        stadium: 'Libertadores de América', altitudeM: 15,
        players: [
          ['Joaquín Zamora', 33, 2], ['Iván Benítez', 4, 0], ['Agustín Ibarra', 26, 2], ['Joaquín Díaz', 36, 0], ['Agustín Hidalgo', 77, 1],
          ['Javier Ortega', 23, 1], ['Marcos Blanco', 5, 2], ['Marcos Correa', 10, 2], ['Esteban Jiménez', 7, 1], ['Julián Ojeda', 9, 2], ['Lautaro Cardozo', 27, 0],
          ['Alan Núñez', 1, -2], ['Alan Ríos', 6, -1], ['David Torres', 3, -2], ['Dante Galindo', 8, 0], ['Alan Suárez', 20, -1], ['Alan Guerrero', 11, 0], ['Ramiro Aguirre', 34, 0],
        ],
      },
      {
        name: 'Ciclón Boedo', short: 'SLO', shirt: '#1e3a8a', accent: '#dc2626', pattern: 'stripes', shape: 'round',
        att: 79, mid: 80, def: 80, formation: '4-2-3-1', tagline: 'El Ciclón · Orden y corazón',
        stadium: 'Nuevo Gasómetro', altitudeM: 20,
        players: [
          ['Rubén Zamora', 12, 0], ['Héctor Salazar', 32, 0], ['Lautaro Romero', 4, 1], ['Joaquín Tapia', 23, 1], ['David Cardozo', 37, -1],
          ['Óscar Ocampo', 5, 1], ['Thiago Correa', 21, 1], ['Bautista Herrera', 80, 3], ['Lisandro Castro', 7, 0], ['Facundo Peralta', 28, 1], ['Renzo Acosta', 21, 1],
          ['Renzo Álvarez', 13, -1], ['Kevin Carmona', 24, -2], ['Lisandro Santana', 30, -2], ['Valentín Ledesma', 15, -1], ['Lucas Serrano', 19, -1], ['Ramiro Molina', 11, 0], ['Diego Aguirre', 9, 1],
        ],
      },
      {
        name: 'Pincha La Plata', short: 'EDL', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'pennant',
        att: 82, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'El Pincha · Mística y carácter',
        stadium: 'Estadio UNO', altitudeM: 20,
        players: [
          ['Kevin Reyes', 12, 1], ['Gabriel Guzmán', 15, 1], ['Valentín Escobar', 2, 1], ['Ciro Duarte', 6, 1], ['Nicolás Galindo', 13, 1],
          ['Pablo Ibarra', 5, 3], ['Diego Figueroa', 25, 2], ['Nicolás Delgado', 7, 2], ['Julián Santana', 10, 2], ['Lisandro Zamora', 9, 2], ['Bruno Ortega', 18, 1],
          ['Cristian Blanco', 1, -2], ['Nahuel Carmona', 4, 0], ['Rubén Núñez', 22, -1], ['Esteban Guerrero', 8, 0], ['Lorenzo Vega', 20, 0], ['Diego Acosta', 19, -1], ['Adrián Torres', 27, 2],
        ],
      },
      {
        name: 'Fortín Liniers', short: 'VEL', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'band', shape: 'shield',
        att: 82, mid: 82, def: 81, formation: '4-2-3-1', tagline: 'El Fortín · Dinámica y juventud',
        stadium: 'José Amalfitani', altitudeM: 25,
        players: [
          ['Héctor Molina', 1, 1], ['Sebastián Núñez', 4, 1], ['Tomás Torres', 2, 1], ['Facundo Reyes', 31, 2], ['Ciro Álvarez', 3, 1],
          ['Marcos Valdez', 32, 1], ['Valentín Tapia', 26, 1], ['Hernán Guzmán', 22, 3], ['Bruno Fuentes', 28, 1], ['Cristian Ramírez', 9, 2], ['Ramiro Luna', 20, 1],
          ['Rubén Mendoza', 12, -2], ['Lorenzo Benítez', 34, -1], ['Tomás Ojeda', 27, -2], ['Ramiro Jiménez', 5, 0], ['Federico Espinoza', 11, 0], ['Sergio Morales', 21, 1], ['Óscar Palacios', 7, 1],
        ],
      },
      {
        name: 'Albiazul Córdoba', short: 'TAL', shirt: '#1e3a8a', accent: '#f8fafc', pattern: 'stripes', shape: 'hex',
        att: 80, mid: 81, def: 80, formation: '4-2-3-1', tagline: 'La T · Transiciones explosivas',
        stadium: 'Mario Alberto Kempes', altitudeM: 400,
        players: [
          ['Renzo Villalba', 22, 2], ['Valentín Mendoza', 29, 1], ['Ezequiel Romero', 28, 1], ['Benjamín Ramírez', 4, 2], ['Daniel Jiménez', 16, 0],
          ['Óscar Hidalgo', 30, 1], ['Iván Herrera', 27, 1], ['Andrés Leiva', 10, 2], ['Facundo Alonso', 34, 1], ['Ramiro Reyes', 9, 2], ['Renzo Ríos', 8, 1],
          ['Ezequiel Díaz', 1, 0], ['Nahuel Blanco', 3, -1], ['Cristian Ortega', 15, -1], ['Carlos Rojas', 26, -1], ['Sebastián Figueroa', 5, 0], ['Mario Santana', 11, 0], ['Pablo Morales', 10, 1],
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
          ['Erick Barbosa', 1, 3], ['Enzo Tavares', 22, 2], ['Felipe Silva', 3, 3], ['André Macedo', 4, 3], ['Renan Melo', 26, 2],
          ['Wallace Carvalho', 5, 2], ['Gustavo Ferreira', 18, 3], ['Bruno Rodrigues', 10, 5], ['Everton Souza', 7, 2], ['Enzo Cunha', 9, 4], ['Igor Rocha', 16, 2],
          ['Márcio Borges', 25, -1], ['Rômulo Cavalcanti', 13, 2], ['Davi Nogueira', 6, 1], ['André Moreira', 8, 3], ['João Oliveira', 21, 2], ['Davi Alves', 50, 1], ['Bruno Barros', 27, 2],
        ],
      },
      {
        name: 'Verde Paulista', short: 'PAL', shirt: '#15803d', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 88, mid: 87, def: 86, formation: '4-2-3-1', tagline: 'Verdão · Intensidad y jerarquía',
        stadium: 'Allianz Parque', altitudeM: 760,
        players: [
          ['André Duarte', 1, 2], ['Alex Oliveira', 4, 1], ['Rafael Fernandes', 15, 4], ['Gabriel Nascimento', 26, 2], ['Breno Fonseca', 22, 3],
          ['Danilo Castro', 17, 2], ['Danilo Carvalho', 8, 3], ['Everton Gomes', 18, 2], ['Breno Pacheco', 21, 4], ['Heitor Lima', 9, 4], ['Fábio Santos', 7, 3],
          ['Natan Macedo', 14, -1], ['João Melo', 3, 0], ['Fábio Cardoso', 6, -1], ['Diego Monteiro', 30, 1], ['Felipe Freitas', 32, 0], ['Leonardo Barros', 11, 2], ['Fábio Costa', 42, 2],
        ],
      },
      {
        name: 'Estrela Carioca', short: 'BOT', shirt: '#111827', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 85, mid: 84, def: 83, formation: '4-2-3-1', tagline: 'Fogão · Estrellas en ataque',
        stadium: 'Nilton Santos', altitudeM: 15,
        players: [
          ['Bruno Rocha', 1, 1], ['Erick Rodrigues', 2, 1], ['João Barbosa', 20, 2], ['Márcio Melo', 5, 1], ['Wallace Campos', 13, 2],
          ['Wallace Fernandes', 25, 1], ['Enzo Lopes', 8, 2], ['Gabriel Lima', 18, 2], ['Leonardo Teixeira', 11, 2], ['Gabriel Duarte', 9, 2], ['Erick Souza', 7, 1],
          ['Pedro Correia', 12, -2], ['Felipe Moreira', 4, 0], ['Rodrigo Santos', 21, 0], ['André Nogueira', 17, 0], ['Davi Barros', 3, -1], ['Diego Freitas', 22, 2], ['Wallace Macedo', 19, 1],
        ],
      },
      {
        name: 'Tricolor SP', short: 'SAO', shirt: '#f8fafc', accent: '#dc2626', pattern: 'hoops', shape: 'shield',
        att: 84, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'Tricolor Paulista · Juego asociado',
        stadium: 'Morumbis', altitudeM: 760,
        players: [
          ['Márcio Cavalcanti', 23, 2], ['Luan Carvalho', 6, 1], ['Diego Costa', 5, 2], ['Davi Almeida', 28, 1], ['Rômulo Lopes', 13, 1],
          ['Marcelo Barros', 25, 1], ['Everton Silva', 29, 2], ['Ruan Campos', 8, 3], ['Gustavo Melo', 7, 3], ['Pedro Cunha', 9, 3], ['Yuri Pinto', 10, 2],
          ['Otávio Fonseca', 93, -1], ['Vitor Mendes', 32, 0], ['Otávio Fernandes', 18, 1], ['Natan Macedo', 20, 0], ['Gabriel Moreira', 16, 1], ['Davi Pereira', 11, 1], ['Renan Monteiro', 17, 1],
        ],
      },
      {
        name: 'Timão Paulista', short: 'COR', shirt: '#f8fafc', accent: '#111827', pattern: 'solid', shape: 'round',
        att: 85, mid: 84, def: 81, formation: '4-4-2', tagline: 'Timão · Pasión fiel en Itaquera',
        stadium: 'Neo Química Arena', altitudeM: 760,
        players: [
          ['Wesley Ramos', 1, 2], ['Arthur Correia', 2, 1], ['Gabriel Costa', 5, 1], ['Rômulo Dias', 13, 1], ['Rômulo Castro', 21, 0],
          ['Gustavo Azevedo', 70, 1], ['Wallace Vieira', 19, 2], ['Danilo Moreira', 8, 3], ['Danilo Lopes', 11, 1], ['Igor Nascimento', 10, 4], ['Ruan Borges', 9, 3],
          ['Rogério Ribeiro', 32, -2], ['Enzo Nogueira', 3, 1], ['Daniel Alves', 46, -2], ['Leandro Teixeira', 14, 0], ['Douglas Barbosa', 27, 1], ['Rodrigo Ferreira', 77, 1], ['Kauan Fernandes', 43, 1],
        ],
      },
      {
        name: 'Galo Mineiro', short: 'CAM', shirt: '#111827', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 85, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'Galo · Potencia y pegada',
        stadium: 'Arena MRV', altitudeM: 850,
        players: [
          ['Daniel Campos', 22, 2], ['Caio Ramos', 2, 1], ['Matheus Pereira', 4, 2], ['Rômulo Siqueira', 8, 2], ['Luan Cardoso', 13, 3],
          ['Renan Teixeira', 21, 1], ['Wesley Fonseca', 18, 1], ['Luan Souza', 10, 3], ['Felipe Cunha', 28, 1], ['Rodrigo Tavares', 7, 4], ['Ruan Carvalho', 33, 2],
          ['Wallace Dias', 1, -2], ['Wallace Monteiro', 16, 0], ['Douglas Freitas', 38, -1], ['Everton Alves', 44, 0], ['Alex Silva', 25, 1], ['Gabriel Martins', 11, 1], ['Rogério Santos', 37, 2],
        ],
      },
      {
        name: 'Tricolor Carioca', short: 'FLU', shirt: '#7f1d1d', accent: '#166534', pattern: 'stripes', shape: 'shield',
        att: 83, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'Tricolor Carioca · Posesión elegante',
        stadium: 'Maracanã', altitudeM: 10,
        players: [
          ['Fábio Campos', 1, 2], ['Gustavo Carvalho', 2, 1], ['Arthur Cunha', 3, 4], ['Pedro Moura', 4, 1], ['Davi Xavier', 12, 1],
          ['Wesley Rocha', 8, 1], ['Rodrigo Almeida', 35, 1], ['Eduardo Siqueira', 10, 3], ['Rodrigo Mendes', 90, 1], ['Bernardo Lopes', 14, 3], ['João Rodrigues', 17, 2],
          ['Everton Moreira', 98, -2], ['Rodrigo Teixeira', 22, 0], ['Otávio Dias', 6, 0], ['Yuri Melo', 16, 0], ['Cauã Tavares', 5, 0], ['Cauã Duarte', 45, 0], ['Danilo Santos', 9, 1],
        ],
      },
      {
        name: 'Celeste BH', short: 'CRU', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 84, mid: 83, def: 81, formation: '4-2-3-1', tagline: 'Raposa · Ambición en el Mineirão',
        stadium: 'Mineirão', altitudeM: 850,
        players: [
          ['Gustavo Almeida', 1, 2], ['André Araújo', 12, 2], ['Danilo Dias', 15, 2], ['Caio Correia', 25, 1], ['Leandro Rodrigues', 6, 1],
          ['Gustavo Costa', 29, 1], ['Leonardo Pereira', 8, 2], ['Bruno Carvalho', 10, 3], ['André Lima', 7, 2], ['Heitor Teixeira', 9, 3], ['Felipe Souza', 94, 1],
          ['Daniel Duarte', 41, -2], ['Bruno Siqueira', 34, -1], ['Daniel Gomes', 23, 0], ['Davi Ramos', 16, 0], ['Alex Pinto', 20, 0], ['Wesley Ribeiro', 88, 1], ['Arthur Pacheco', 19, 1],
        ],
      },
      {
        name: 'Colorado RS', short: 'INT', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 84, mid: 83, def: 82, formation: '4-2-3-1', tagline: 'Colorado · Fuerza en Beira-Rio',
        stadium: 'Beira-Rio', altitudeM: 10,
        players: [
          ['Samuel Alves', 1, 2], ['Breno Nascimento', 35, 1], ['Thiago Campos', 4, 2], ['Erick Pinto', 41, 1], ['Talles Macedo', 26, 2],
          ['Samuel Moreira', 5, 2], ['Cauã Fonseca', 8, 1], ['Heitor Duarte', 10, 4], ['Fábio Borges', 21, 2], ['Bernardo Xavier', 19, 3], ['João Siqueira', 7, 1],
          ['Gustavo Lima', 24, -1], ['Alex Teixeira', 18, 0], ['Marcelo Pereira', 2, -1], ['Thiago Silva', 29, 1], ['André Rodrigues', 17, 1], ['Erick Pacheco', 28, 1], ['Rafael Almeida', 13, 3],
        ],
      },
      {
        name: 'Tricolor Gaúcho', short: 'GRE', shirt: '#0284c7', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 82, mid: 81, def: 81, formation: '4-2-3-1', tagline: 'Imortal Tricolor · Garra gaúcha',
        stadium: 'Arena do Grêmio', altitudeM: 10,
        players: [
          ['Douglas Gomes', 1, 1], ['Danilo Lopes', 18, 1], ['Bernardo Castro', 5, 1], ['Davi Ferreira', 3, 2], ['Márcio Araújo', 25, 1],
          ['Erick Borges', 20, 2], ['Vitor Fonseca', 6, 2], ['Talles Pinto', 10, 2], ['Breno Azevedo', 99, 2], ['Danilo Nascimento', 22, 3], ['Otávio Silva', 9, 1],
          ['Bernardo Campos', 12, -1], ['Rafael Macedo', 28, 0], ['Thiago Costa', 44, -2], ['Otávio Moura', 8, 0], ['Rogério Monteiro', 17, 0], ['Cauã Mendes', 11, 1], ['Rodrigo Pereira', 19, 1],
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
          ['Bruno Navarro', 1, 2], ['Bautista Alonso', 20, 1], ['Bruno Bravo', 4, 2], ['Tomás Mendoza', 2, 1], ['Álvaro Villalba', 15, 1],
          ['Mario Villar', 5, 1], ['Iker Montoya', 6, 1], ['Nicolás Vega', 10, 4], ['Alan Zamora', 7, 1], ['Sebastián Romero', 9, 2], ['Martín Sosa', 11, 2],
          ['Gabriel Benítez', 12, 0], ['Ezequiel Ocampo', 3, 0], ['Hernán Ortega', 93, 1], ['Lautaro Guzmán', 13, 0], ['Lisandro Rojas', 14, -1], ['Renzo Peralta', 18, 1], ['Adrián Leiva', 19, 2],
        ],
      },
      {
        name: 'Tricolor MVD', short: 'NAC', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'solid', shape: 'shield',
        att: 81, mid: 80, def: 80, formation: '4-2-3-1', tagline: 'Bolso · Grandeza del Parque Central',
        stadium: 'Gran Parque Central', altitudeM: 30,
        players: [
          ['Tomás Paredes', 12, 2], ['Gael Carmona', 22, 1], ['Bautista Sánchez', 4, 2], ['Bautista Montoya', 3, 1], ['Iker Reyes', 6, 1],
          ['Pablo Serrano', 5, 1], ['Nahuel Salazar', 8, 1], ['Maximiliano Bravo', 10, 2], ['Sebastián Pacheco', 7, 1], ['Santiago Correa', 9, 3], ['Joaquín Santana', 11, 1],
          ['Lisandro Ibarra', 25, -1], ['Ignacio Vega', 2, -1], ['Raúl Peralta', 13, 1], ['Rubén Rojas', 14, -1], ['Agustín Tapia', 16, 0], ['Gabriel Ríos', 17, 0], ['Gael Ramírez', 19, -1],
        ],
      },
      {
        name: 'Violeta Parque', short: 'DEF', shirt: '#6d28d9', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 75, mid: 76, def: 75, formation: '4-3-3', tagline: 'La Violeta · Cantera inagotable',
        stadium: 'Luis Franzini', altitudeM: 15,
        players: [
          ['David Godoy', 12, 1], ['Maximiliano Palacios', 2, 0], ['Santiago Domínguez', 4, 1], ['Facundo Herrera', 3, 0], ['Martín Cabrera', 16, 0],
          ['Thiago Santana', 5, 0], ['Santiago Reyes', 8, 0], ['Pablo Serrano', 10, 1], ['Nahuel Vargas', 7, 0], ['Martín Carmona', 9, 1], ['Héctor Ledesma', 11, 0],
        ],
      },
      {
        name: 'Negriazul Belvedere', short: 'LIV', shirt: '#1e3a8a', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 76, mid: 75, def: 74, formation: '4-3-3', tagline: 'Negriazul · Toque y audacia',
        stadium: 'Belvedere', altitudeM: 25,
        players: [
          ['Julián Zamora', 21, 1], ['Ciro Reyes', 4, 0], ['Héctor Villalba', 2, 0], ['Mario Luna', 24, 0], ['Álvaro Alonso', 3, 0],
          ['David Blanco', 5, 0], ['Ramiro Guerrero', 8, 1], ['Benjamín Ortega', 10, 1], ['Santiago Santana', 7, 0], ['Dante Castro', 9, 2], ['Cristian Lozano', 11, 0],
        ],
      },
      {
        name: 'Franja Maroñas', short: 'DAN', shirt: '#f8fafc', accent: '#111827', pattern: 'sash', shape: 'shield',
        att: 74, mid: 75, def: 75, formation: '4-4-2', tagline: 'La Franja · Escuela uruguaya',
        stadium: 'Jardines del Hipódromo', altitudeM: 35,
        players: [
          ['Lautaro Quintero', 1, 1], ['Federico Ortega', 2, 0], ['Kevin Galindo', 4, 0], ['Renzo Fuentes', 5, 0], ['Martín Núñez', 3, 0],
          ['Milo Blanco', 8, 0], ['Mario Espinoza', 6, 0], ['Ezequiel Mendoza', 10, 0], ['Pablo Bravo', 7, 0], ['David Leiva', 9, 1], ['Pablo Díaz', 11, 0],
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
          ['Héctor Molina', 1, 2], ['Benjamín Rojas', 6, 2], ['Joaquín Vargas', 16, 2], ['Álvaro Ojeda', 3, 1], ['Thiago Suárez', 20, 1],
          ['Agustín Hidalgo', 21, 1], ['Santiago Delgado', 8, 2], ['Cristian Villar', 10, 2], ['Maximiliano Alonso', 7, 1], ['Javier Ocampo', 9, 2], ['Nicolás Figueroa', 11, 1],
          ['Iván Escobar', 25, -1], ['Gabriel Torres', 4, 0], ['Adrián Sosa', 13, -1], ['Facundo Godoy', 14, -1], ['Kevin Toledo', 18, 0], ['Alan Mendoza', 17, 1], ['Renzo Benítez', 19, 2],
        ],
      },
      {
        name: 'Embajador Bogotá', short: 'MIL', shirt: '#1d4ed8', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 80, mid: 80, def: 79, formation: '4-2-3-1', tagline: 'Embajador · Altura de El Campín',
        stadium: 'El Campín', altitudeM: 2640,
        players: [
          ['Diego Morales', 31, 2], ['Cristian Aguirre', 22, 1], ['Rubén Correa', 26, 2], ['Cristian Gómez', 4, 2], ['Santiago Espinoza', 20, 1],
          ['Andrés Suárez', 21, 1], ['Dante Sánchez', 8, 1], ['Mario Bravo', 10, 2], ['Gabriel Alonso', 18, 1], ['Valentín Torres', 23, 2], ['Franco Peralta', 15, 1],
          ['Bruno Bustos', 12, -1], ['Lisandro Reyes', 6, 1], ['Bruno Pardo', 2, -2], ['Nicolás Serrano', 5, 0], ['Iker Palacios', 14, 1], ['David Núñez', 16, 0], ['Sebastián Acosta', 32, 0],
        ],
      },
      {
        name: 'Escarlata Cali', short: 'AMC', shirt: '#dc2626', accent: '#f8fafc', pattern: 'solid', shape: 'shield',
        att: 81, mid: 80, def: 78, formation: '4-2-3-1', tagline: 'La Mechita · Furia escarlata',
        stadium: 'Pascual Guerrero', altitudeM: 1000,
        players: [
          ['Facundo Correa', 12, 1], ['Valentín Ortega', 2, 0], ['Sebastián Blanco', 23, 1], ['Facundo Lozano', 4, 0], ['Nicolás Ferreira', 3, 0],
          ['Gael Palacios', 15, 1], ['Hernán Figueroa', 5, 1], ['Lautaro Galindo', 8, 3], ['Pablo Salazar', 7, 1], ['Héctor Bravo', 9, 2], ['Benjamín Godoy', 11, 2],
          ['Raúl Zamora', 1, -1], ['Joaquín Cabrera', 24, 0], ['Daniel Álvarez', 31, 0], ['Emiliano Reyes', 21, 0], ['Emiliano Pardo', 19, 0], ['Valentín Medina', 17, 0], ['Santiago Sosa', 20, 1],
        ],
      },
      {
        name: 'Tiburón Barranquilla', short: 'JUN', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 80, mid: 79, def: 77, formation: '4-2-3-1', tagline: 'Tiburón · Calor del Metropolitano',
        stadium: 'Metropolitano de Barranquilla', altitudeM: 20,
        players: [
          ['Emiliano Jiménez', 77, 2], ['Martín Figueroa', 3, 0], ['Milo Domínguez', 2, 0], ['Milo Villar', 4, 1], ['Ramiro Zamora', 26, 0],
          ['Mario Pardo', 6, 1], ['Ignacio Romero', 5, 0], ['Adrián Duarte', 8, 2], ['Iker Pacheco', 99, 2], ['Milo Quintero', 70, 2], ['Óscar Salazar', 20, 1],
        ],
      },
      {
        name: 'Cardenal Bogotá', short: 'SFE', shirt: '#dc2626', accent: '#f8fafc', pattern: 'sleeves', shape: 'shield',
        att: 78, mid: 78, def: 79, formation: '4-4-2', tagline: 'El León · Garra en la altura capital',
        stadium: 'El Campín', altitudeM: 2640,
        players: [
          ['Iván Díaz', 1, 1], ['Rubén Godoy', 22, 0], ['Gabriel Morales', 3, 0], ['Hugo Bravo', 29, 1], ['Rubén Peralta', 32, 0],
          ['Alan Marín', 16, 1], ['Diego Cardozo', 6, 0], ['Sebastián Torres', 28, 1], ['Marcos Serrano', 23, 1], ['Thiago Correa', 11, 2], ['Ciro Ferreira', 9, 0],
        ],
      },
      {
        name: 'Poderoso Medellín', short: 'DIM', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'halves', shape: 'shield',
        att: 78, mid: 78, def: 77, formation: '3-5-2', tagline: 'El Poderoso · Pasión de la montaña',
        stadium: 'Atanasio Girardot', altitudeM: 1495,
        players: [
          ['Federico Luna', 29, 1], ['Mateo Alonso', 17, 1], ['Milo Acosta', 23, 0], ['Maximiliano Pardo', 33, 0], ['Raúl Blanco', 13, 0],
          ['Ezequiel Díaz', 14, 1], ['Sergio Pacheco', 18, 1], ['Álvaro Figueroa', 31, 0], ['Maximiliano Sosa', 27, 1], ['Santino Santana', 9, 1], ['Raúl Álvarez', 7, 0],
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
          ['Facundo Cortés', 1, 2], ['Lucas Guzmán', 22, 1], ['Rubén Acosta', 4, 1], ['Renzo Alonso', 6, 1], ['Hugo Navarro', 21, 1],
          ['Ramiro Santana', 8, 1], ['Thiago Correa', 23, 3], ['Lorenzo Ibarra', 10, 2], ['Lucas Fuentes', 32, 2], ['Agustín Ocampo', 9, 2], ['Nicolás Montoya', 11, 1],
          ['Renzo Castro', 30, 0], ['Benjamín Figueroa', 15, 0], ['Sergio Salazar', 3, -1], ['Benjamín Ledesma', 5, 1], ['Santiago Valdez', 34, 1], ['Álvaro Guerrero', 19, 0], ['Santino Peralta', 18, 1],
        ],
      },
      {
        name: 'Azul Santiago', short: 'UCH', shirt: '#1d4ed8', accent: '#dc2626', pattern: 'solid', shape: 'round',
        att: 80, mid: 81, def: 79, formation: '4-3-3', tagline: 'El Bulla · Posesión y vértigo azul',
        stadium: 'Estadio Nacional', altitudeM: 570,
        players: [
          ['Mario Ledesma', 25, 1], ['Tomás Ferreira', 17, 2], ['Lisandro Jiménez', 22, 1], ['Andrés Montoya', 4, 1], ['Pablo Santana', 14, 1],
          ['Iván Salazar', 21, 1], ['Iván Vega', 20, 3], ['Hernán Escobar', 19, 1], ['Iker Delgado', 7, 1], ['Pablo Valdez', 11, 2], ['Maximiliano Rojas', 9, 2],
          ['Andrés Sosa', 1, 0], ['Julián Herrera', 5, 0], ['Ciro Ríos', 2, 0], ['Hernán Morales', 8, 1], ['Tomás Carmona', 28, -1], ['Maximiliano Pardo', 18, 1], ['Nicolás Alonso', 23, 0],
        ],
      },
      {
        name: 'Cruzado Santiago', short: 'UCA', shirt: '#f8fafc', accent: '#1d4ed8', pattern: 'band', shape: 'shield',
        att: 78, mid: 77, def: 76, formation: '4-4-2', tagline: 'Los Cruzados · Equilibrio y gol',
        stadium: 'Claro Arena', altitudeM: 650,
        players: [
          ['Sergio Sánchez', 1, 0], ['Raúl Núñez', 24, 0], ['Alan Ojeda', 2, 1], ['Santiago Navarro', 17, 0], ['Hernán Mendoza', 3, 1],
          ['Kevin Benítez', 17, 1], ['Agustín Molina', 19, 0], ['Alan Cortés', 10, 1], ['Gabriel Herrera', 15, 0], ['Tomás Luna', 9, 2], ['Raúl Díaz', 30, 1],
        ],
      },
      {
        name: 'Tricolor La Cisterna', short: 'PAL', shirt: '#f8fafc', accent: '#15803d', pattern: 'stripes', shape: 'shield',
        att: 76, mid: 76, def: 75, formation: '4-3-3', tagline: 'Los Árabes · Juego valiente',
        stadium: 'Municipal de La Cisterna', altitudeM: 580,
        players: [
          ['Ezequiel Quintero', 1, 1], ['Bruno Herrera', 28, 0], ['Santiago Benítez', 13, 0], ['Lucas Peralta', 15, 1], ['Pablo Romero', 3, 0],
          ['Gael Hidalgo', 5, 0], ['Milo Delgado', 14, 1], ['Alan Espinoza', 7, 1], ['Pablo Marín', 11, 0], ['Daniel Salazar', 9, 1], ['Ezequiel Godoy', 20, 0],
        ],
      },
      {
        name: 'Rojo Independencia', short: 'UE', shirt: '#dc2626', accent: '#facc15', pattern: 'solid', shape: 'shield',
        att: 75, mid: 75, def: 74, formation: '4-3-3', tagline: 'Furia Roja de Santa Laura',
        stadium: 'Santa Laura', altitudeM: 570,
        players: [
          ['Hugo Leiva', 1, 0], ['Gabriel Navarro', 16, 0], ['Ciro Ortega', 4, 0], ['Benjamín Molina', 2, 0], ['Sergio Bustos', 3, 0],
          ['Joaquín Quiroga', 5, 0], ['Iván Duarte', 10, 1], ['Sebastián Ocampo', 11, 1], ['Álvaro Zamora', 8, 0], ['Iván Guerrero', 9, 1], ['Federico Morales', 7, 0],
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
          ['Emiliano Álvarez', 21, 1], ['Hernán Ibarra', 29, 1], ['Nahuel Domínguez', 3, 1], ['Gabriel Hidalgo', 5, 1], ['Ciro Peralta', 24, 2],
          ['Kevin Benítez', 18, 1], ['Óscar Sánchez', 17, 1], ['Hugo Vega', 10, 2], ['Adrián Sosa', 16, 1], ['Agustín Fuentes', 20, 2], ['Santino Rojas', 19, 2],
          ['Rubén Espinoza', 1, -1], ['Héctor Castro', 4, 1], ['Lucas Molina', 27, 0], ['Benjamín Herrera', 10, 0], ['Javier Mendoza', 6, 0], ['Iván Escobar', 33, 0], ['Lucas Paredes', 11, 1],
        ],
      },
      {
        name: 'Blanquiazul Lima', short: 'ALI', shirt: '#f8fafc', accent: '#1e3a8a', pattern: 'stripes', shape: 'shield',
        att: 79, mid: 78, def: 77, formation: '4-3-3', tagline: 'Blanquiazul · Mística en Matute',
        stadium: 'Alejandro Villanueva', altitudeM: 120,
        players: [
          ['Facundo Toledo', 23, 1], ['Santino Romero', 17, 2], ['Javier Díaz', 6, 1], ['Nicolás Gómez', 5, 2], ['Sergio Luna', 21, 1],
          ['Pablo Ojeda', 5, 1], ['Dante Cortés', 7, 1], ['Hugo Suárez', 10, 1], ['David Jiménez', 8, 1], ['Lisandro Hidalgo', 34, 2], ['Benjamín Sosa', 27, 1],
          ['Óscar Reyes', 1, 0], ['Rubén Domínguez', 4, 0], ['Álvaro Álvarez', 14, -1], ['Javier Montoya', 16, 0], ['David Salazar', 20, 1], ['Gael Duarte', 19, 0], ['Mateo Godoy', 9, 1],
        ],
      },
      {
        name: 'Celeste Rímac', short: 'SCR', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'solid', shape: 'shield',
        att: 78, mid: 77, def: 75, formation: '4-3-3', tagline: 'Los Celestes · Ataque y frescura',
        stadium: 'Alberto Gallardo', altitudeM: 140,
        players: [
          ['Alan Fuentes', 1, 0], ['Carlos Luna', 27, 0], ['Lorenzo Marín', 4, 0], ['Ramiro Delgado', 5, 0], ['Benjamín Villalba', 28, 0],
          ['Pablo Mendoza', 6, 0], ['Santiago Serrano', 30, 0], ['Ezequiel Aguirre', 10, 1], ['Sergio Tapia', 7, 1], ['Lorenzo Núñez', 9, 2], ['Federico Zamora', 11, 1],
        ],
      },
      {
        name: 'Rojinegro Arequipa', short: 'MEL', shirt: '#dc2626', accent: '#111827', pattern: 'halves', shape: 'shield',
        att: 76, mid: 76, def: 76, formation: '4-2-3-1', tagline: 'El Dominó · Fortaleza de Arequipa',
        stadium: 'UNSA Arequipa', altitudeM: 2335,
        players: [
          ['Hugo Aguirre', 12, 1], ['Lisandro Santana', 33, 0], ['Lisandro Quintero', 5, 1], ['Julián Bravo', 4, 0], ['Renzo Ledesma', 27, 0],
          ['Daniel Carmona', 28, 0], ['Franco Villalba', 24, 0], ['Hernán Molina', 10, 1], ['Bruno Alonso', 26, 1], ['Héctor Vargas', 9, 1], ['Santiago Torres', 7, 1],
        ],
      },
      {
        name: 'Rojo Cusco', short: 'CIE', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'solid', shape: 'shield',
        att: 75, mid: 75, def: 73, formation: '4-2-3-1', tagline: 'Papá de América · Altura de Cusco',
        stadium: 'Inca Garcilaso', altitudeM: 3399,
        players: [
          ['Valentín Villar', 1, 0], ['Carlos Díaz', 2, 0], ['Tomás Suárez', 4, 0], ['Bruno Ramírez', 3, 0], ['Agustín Espinoza', 13, 0],
          ['Ezequiel Cabrera', 6, 0], ['Facundo Guzmán', 10, 1], ['Gael Jiménez', 8, 1], ['Santiago Leiva', 7, 0], ['Milo Duarte', 9, 1], ['Nahuel Ortega', 11, 0],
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
          ['Diego Reyes', 22, 1], ['Ignacio Quiroga', 2, 1], ['Lucas Cortés', 14, 2], ['Santino Blanco', 5, 1], ['Bautista Cardozo', 15, 0],
          ['Andrés Villalba', 7, 1], ['Mario Romero', 6, 2], ['Maximiliano Rojas', 10, 2], ['Pablo Bustos', 11, 1], ['Benjamín Navarro', 9, 2], ['Joaquín Ortega', 8, 1],
          ['Álvaro Ibarra', 1, 0], ['Kevin Jiménez', 4, 0], ['Ignacio Sosa', 3, 0], ['Rubén Espinoza', 16, 1], ['Ciro Acosta', 18, 0], ['Martín Hidalgo', 17, 0], ['Kevin Álvarez', 19, 1],
        ],
      },
      {
        name: 'Albo Quito', short: 'LDU', shirt: '#f8fafc', accent: '#dc2626', pattern: 'solid', shape: 'shield',
        att: 82, mid: 80, def: 80, formation: '4-2-3-1', tagline: 'Rey de Copas · Casa Blanca en la altura',
        stadium: 'Rodrigo Paz Delgado', altitudeM: 2850,
        players: [
          ['Álvaro Ferreira', 22, 2], ['Sergio Torres', 14, 1], ['Ezequiel Godoy', 4, 2], ['Marcos Díaz', 2, 1], ['Sebastián Guerrero', 33, 1],
          ['Óscar Delgado', 18, 1], ['Hernán Blanco', 15, 1], ['Sergio Lozano', 20, 1], ['Kevin Montoya', 7, 1], ['Emiliano Aguirre', 11, 2], ['Iker Toledo', 9, 2],
          ['Raúl Ojeda', 1, 0], ['Sergio Ibarra', 30, 0], ['Santino Ríos', 3, 0], ['Diego Alonso', 17, 0], ['Franco Gómez', 25, 0], ['Lisandro Castro', 8, 1], ['Nicolás Villalba', 19, 1],
        ],
      },
      {
        name: 'Amarillo Guayaquil', short: 'BSC', shirt: '#facc15', accent: '#111827', pattern: 'solid', shape: 'shield',
        att: 79, mid: 78, def: 77, formation: '4-2-3-1', tagline: 'Ídolo del Astillero · Pasión amarilla',
        stadium: 'Monumental Banco Pichincha', altitudeM: 10,
        players: [
          ['Ignacio Galindo', 1, 1], ['Benjamín Salazar', 26, 1], ['Sebastián Lozano', 3, 1], ['Joaquín Cabrera', 14, 0], ['Agustín Ledesma', 6, 1],
          ['Hernán Luna', 22, 1], ['Renzo Torres', 23, 0], ['Thiago Godoy', 10, 1], ['Rubén Herrera', 13, 1], ['Raúl Zamora', 29, 1], ['Héctor Escobar', 30, 0],
        ],
      },
      {
        name: 'Eléctrico Guayaquil', short: 'EME', shirt: '#0284c7', accent: '#94a3b8', pattern: 'sash', shape: 'shield',
        att: 76, mid: 75, def: 75, formation: '4-4-2', tagline: 'El Bombillo · Electricidad en Guayaquil',
        stadium: 'George Capwell', altitudeM: 10,
        players: [
          ['Joaquín Bustos', 12, 1], ['Javier Lozano', 14, 0], ['Sergio Villar', 27, 1], ['Benjamín Pardo', 35, 0], ['Gael Molina', 3, 0],
          ['Sergio Alonso', 5, 0], ['Bruno Carmona', 8, 1], ['Kevin Espinoza', 10, 0], ['Federico Galindo', 11, 0], ['Iker Herrera', 9, 1], ['Nicolás Cabrera', 19, 1],
        ],
      },
      {
        name: 'Oriental Quito', short: 'AUC', shirt: '#facc15', accent: '#dc2626', pattern: 'halves', shape: 'round',
        att: 75, mid: 75, def: 74, formation: '4-2-3-1', tagline: 'Papá Aucas · Sur de Quito',
        stadium: 'Gonzalo Pozo Ripalda', altitudeM: 2850,
        players: [
          ['Lorenzo Acosta', 1, 0], ['Hernán Luna', 2, 0], ['Mario Valdez', 4, 0], ['Hernán Montoya', 3, 0], ['Adrián Ojeda', 5, 0],
          ['Kevin Herrera', 6, 0], ['Adrián Ibarra', 10, 1], ['Renzo Gómez', 8, 0], ['Hugo Cortés', 7, 0], ['Federico Vargas', 9, 1], ['Héctor Aguirre', 11, 0],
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
          ['Emiliano Leiva', 1, 2], ['Hernán Quiroga', 2, 1], ['Tomás Alonso', 4, 1], ['Lisandro Rojas', 5, 1], ['Carlos Romero', 3, 1],
          ['Héctor Figueroa', 6, 2], ['Emiliano Ocampo', 8, 2], ['Marcos Peralta', 10, 1], ['Javier Blanco', 10, 2], ['Bautista Navarro', 9, 2], ['Óscar Toledo', 11, 1],
          ['Dante Guzmán', 12, -1], ['Lucas Valdez', 15, 0], ['Iván Ferreira', 14, -1], ['Valentín Lozano', 16, 0], ['Matías Núñez', 11, 1], ['Federico Medina', 17, 1], ['Maximiliano Santana', 18, 1],
        ],
      },
      {
        name: 'Ciclón Asunción', short: 'CER', shirt: '#1e3a8a', accent: '#dc2626', pattern: 'stripes', shape: 'shield',
        att: 80, mid: 79, def: 78, formation: '4-2-3-1', tagline: 'El Ciclón · La Olla hirviendo',
        stadium: 'La Nueva Olla', altitudeM: 120,
        players: [
          ['Santiago Peralta', 1, 2], ['Óscar Correa', 2, 1], ['Alan Espinoza', 4, 1], ['Mario Reyes', 3, 0], ['Santino Morales', 37, 1],
          ['Rubén Díaz', 5, 1], ['Emiliano Rojas', 6, 1], ['Agustín Mendoza', 8, 2], ['Julián Jiménez', 11, 1], ['Daniel Quiroga', 9, 1], ['Tomás Bustos', 10, 2],
        ],
      },
      {
        name: 'Gumarelo Asunción', short: 'LIB', shirt: '#f8fafc', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 79, mid: 79, def: 78, formation: '4-3-3', tagline: 'El Gumarelo · Jerarquía y orden',
        stadium: 'Tigo La Huerta', altitudeM: 120,
        players: [
          ['Lisandro Fuentes', 1, 1], ['Bautista Villar', 2, 0], ['Santino Quintero', 5, 1], ['Ignacio Duarte', 3, 1], ['Óscar Delgado', 17, 1],
          ['Mateo Ledesma', 21, 1], ['Lisandro Navarro', 8, 1], ['Tomás Leiva', 10, 1], ['Álvaro Cardozo', 10, 2], ['Joaquín Marín', 7, 2], ['Hernán Aguirre', 24, 1],
        ],
      },
      {
        name: 'Aurinegro Dos Bocas', short: 'GUA', shirt: '#facc15', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 76, mid: 76, def: 75, formation: '4-4-2', tagline: 'El Aborigen · Tradición legendaria',
        stadium: 'Rogelio Livieres', altitudeM: 120,
        players: [
          ['Kevin Díaz', 12, 1], ['Benjamín Galindo', 2, 0], ['Andrés Ríos', 4, 0], ['Alan Figueroa', 3, 0], ['Dante Duarte', 13, 0],
          ['Lucas Navarro', 5, 0], ['Thiago Ibarra', 8, 0], ['Carlos Blanco', 10, 1], ['Diego Correa', 7, 0], ['Mateo Espinoza', 9, 1], ['Joaquín Lozano', 11, 0],
        ],
      },
      {
        name: 'Auriazul Luque', short: 'LUQ', shirt: '#facc15', accent: '#1d4ed8', pattern: 'stripes', shape: 'round',
        att: 74, mid: 74, def: 74, formation: '4-4-2', tagline: 'Kure Luque · Aliento incondicional',
        stadium: 'Feliciano Cáceres', altitudeM: 120,
        players: [
          ['Ezequiel Montoya', 1, 0], ['Renzo Díaz', 2, 0], ['Javier Sánchez', 23, 0], ['Bruno Alonso', 4, 0], ['Nahuel Torres', 3, 0],
          ['Nicolás Guerrero', 5, 0], ['Santiago Reyes', 8, 0], ['Álvaro Vargas', 10, 0], ['Milo Molina', 7, 0], ['Matías Morales', 9, 0], ['Iván Gómez', 11, 0],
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
          ['Dante Benítez', 1, 2], ['Emiliano Marín', 2, 1], ['Ciro Pardo', 4, 1], ['Kevin Ledesma', 5, 1], ['Ezequiel Reyes', 3, 0],
          ['Thiago Salazar', 23, 1], ['Kevin Ferreira', 6, 1], ['David Villar', 17, 2], ['Valentín Vargas', 10, 2], ['Hernán Álvarez', 9, 2], ['Raúl Suárez', 11, 1],
          ['Héctor Ortega', 12, -1], ['Nahuel Santana', 15, 0], ['Lisandro Aguirre', 14, -1], ['Milo Escobar', 8, 0], ['Rubén Ocampo', 26, 1], ['Iker Molina', 7, 0], ['Esteban Serrano', 19, 1],
        ],
      },
      {
        name: 'Atigrado La Paz', short: 'STR', shirt: '#facc15', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 77, mid: 77, def: 76, formation: '4-2-3-1', tagline: 'El Tigre · Fuerza aurinegra en altura',
        stadium: 'Hernando Siles', altitudeM: 3640,
        players: [
          ['Esteban Hidalgo', 1, 1], ['Ezequiel Figueroa', 2, 0], ['Kevin Lozano', 5, 1], ['Lucas Benítez', 4, 0], ['Sergio Vega', 3, 0],
          ['Hernán Cabrera', 6, 0], ['Pablo Suárez', 8, 1], ['Julián Alonso', 10, 1], ['Kevin Montoya', 7, 1], ['Gael Guerrero', 11, 2], ['Gael Ferreira', 9, 1],
        ],
      },
      {
        name: 'Millonario El Alto', short: 'ALW', shirt: '#f8fafc', accent: '#dc2626', pattern: 'sash', shape: 'shield',
        att: 76, mid: 75, def: 74, formation: '4-3-3', tagline: 'El Alto · El estadio más alto (4.090m)',
        stadium: 'Municipal de Villa Ingenio', altitudeM: 4090,
        players: [
          ['Santino Pacheco', 1, 1], ['Martín Sosa', 2, 1], ['Carlos Guzmán', 4, 1], ['Benjamín Villar', 5, 0], ['Franco Serrano', 3, 0],
          ['Tomás Duarte', 6, 1], ['Santino Herrera', 8, 1], ['Facundo Vargas', 10, 1], ['Maximiliano Bravo', 7, 0], ['Iván Montoya', 9, 1], ['Kevin Hidalgo', 11, 0],
        ],
      },
      {
        name: 'Aviador Cochabamba', short: 'WIL', shirt: '#dc2626', accent: '#1e3a8a', pattern: 'solid', shape: 'shield',
        att: 73, mid: 73, def: 72, formation: '4-4-2', tagline: 'El Aviador · Cochabamba (2.558m)',
        stadium: 'Félix Capriles', altitudeM: 2558,
        players: [
          ['Andrés Fuentes', 1, 1], ['Kevin Bravo', 2, 0], ['Kevin Ferreira', 4, 0], ['Emiliano Benítez', 5, 0], ['Iván Herrera', 3, 0],
          ['Sebastián Espinoza', 6, 0], ['Héctor Carmona', 8, 1], ['Joaquín Santana', 10, 0], ['Sergio Paredes', 7, 0], ['Tomás Mendoza', 9, 1], ['Nahuel Ocampo', 11, 0],
        ],
      },
      {
        name: 'Academia Santa Cruz', short: 'BLO', shirt: '#38bdf8', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 74, mid: 74, def: 73, formation: '4-2-3-1', tagline: 'Academia cruceña · Velocidad oriental',
        stadium: 'Tahuichi Aguilera', altitudeM: 416,
        players: [
          ['Bruno Vargas', 1, 0], ['Martín Ramírez', 2, 0], ['Daniel Marín', 4, 0], ['Andrés Santana', 5, 0], ['David Morales', 3, 0],
          ['Álvaro Castro', 6, 0], ['Maximiliano Ledesma', 8, 1], ['Maximiliano Tapia', 10, 1], ['Martín Bravo', 17, 0], ['Renzo Duarte', 9, 1], ['Joaquín Paredes', 11, 0],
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
          ['Ezequiel Domínguez', 1, 1], ['Rubén Lozano', 2, 0], ['Gael Ibarra', 4, 1], ['Benjamín Fuentes', 5, 0], ['Andrés Díaz', 3, 0],
          ['Pablo Alonso', 6, 0], ['Rubén Molina', 8, 0], ['Lisandro Hidalgo', 10, 1], ['Marcos Salazar', 7, 1], ['Raúl Galindo', 9, 1], ['Lucas Suárez', 11, 1],
          ['Facundo Escobar', 12, -1], ['Esteban Mendoza', 13, 0], ['Martín Castro', 14, -1], ['Carlos Romero', 15, 0], ['Marcos Tapia', 16, -1], ['Diego Ortega', 17, 0], ['David Cardozo', 18, 0],
        ],
      },
      {
        name: 'Rojo Ávila', short: 'CFC', shirt: '#dc2626', accent: '#111827', pattern: 'solid', shape: 'shield',
        att: 76, mid: 75, def: 75, formation: '4-2-3-1', tagline: 'Los Rojos del Ávila · Máximo campeón',
        stadium: 'Olímpico de la UCV', altitudeM: 900,
        players: [
          ['Ramiro Sosa', 1, 2], ['Julián Valdez', 2, 0], ['Iván Ortega', 4, 0], ['Marcos Bravo', 5, 1], ['Ezequiel Tapia', 3, 0],
          ['Bautista Marín', 6, 0], ['Rubén Herrera', 8, 0], ['Carlos Peralta', 10, 1], ['Dante Guzmán', 7, 1], ['Pablo Figueroa', 9, 1], ['Diego Cardozo', 11, 0],
        ],
      },
      {
        name: 'Granate Valencia', short: 'CBO', shirt: '#7f1d1d', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 75, mid: 75, def: 75, formation: '4-3-3', tagline: 'El Granate · Presión organizada',
        stadium: 'Misael Delgado', altitudeM: 480,
        players: [
          ['Cristian Medina', 1, 1], ['Ignacio Torres', 2, 0], ['Joaquín Acosta', 4, 0], ['Iván Espinoza', 5, 0], ['Ezequiel Escobar', 3, 0],
          ['Federico Quiroga', 6, 0], ['Iván Fuentes', 8, 0], ['Héctor Ríos', 10, 0], ['David Sánchez', 7, 1], ['Julián Santana', 9, 1], ['Gabriel Galindo', 11, 0],
        ],
      },
      {
        name: 'Naranja Litoral', short: 'DLG', shirt: '#f97316', accent: '#111827', pattern: 'solid', shape: 'shield',
        att: 74, mid: 74, def: 74, formation: '4-2-3-1', tagline: 'El Naranja · Juventud y toque',
        stadium: 'Olímpico de la UCV', altitudeM: 900,
        players: [
          ['Ignacio Bravo', 1, 0], ['Alan Álvarez', 2, 0], ['Iker Ríos', 4, 0], ['Facundo Serrano', 5, 0], ['Lucas Toledo', 3, 0],
          ['Agustín Guzmán', 6, 0], ['Ezequiel Mendoza', 8, 0], ['Nahuel Delgado', 10, 0], ['Bautista Paredes', 7, 0], ['Franco Peralta', 9, 1], ['Matías Guerrero', 11, 0],
        ],
      },
      {
        name: 'Violeta Caracas', short: 'MET', shirt: '#6d28d9', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 74, mid: 73, def: 73, formation: '4-3-3', tagline: 'Los Violetas · Intensidad capitalina',
        stadium: 'Olímpico de la UCV', altitudeM: 900,
        players: [
          ['Lautaro Aguirre', 1, 0], ['Ramiro Morales', 2, 0], ['Raúl Peralta', 4, 0], ['Diego Quiroga', 5, 0], ['Benjamín Romero', 3, 0],
          ['David Sosa', 6, 0], ['Nicolás Correa', 8, 0], ['Nicolás Lozano', 10, 0], ['Javier Ortega', 7, 0], ['Javier Benítez', 9, 1], ['Martín Ramírez', 11, 0],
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
          ['Freddie Smith', 31, 3], ['Freddie Evans', 2, 1], ['William Morgan', 3, 4], ['Henry Mitchell', 25, 2], ['Ethan Baker', 24, 3],
          ['Charlie Moore', 16, 5], ['Elliot Murphy', 20, 4], ['Caleb Green', 17, 5], ['Mason Collins', 47, 4], ['Callum Thompson', 9, 6], ['Lewis Bailey', 11, 2],
        ],
      },
      {
        name: 'North London Red', short: 'ARS', shirt: '#dc2626', accent: '#f8fafc', pattern: 'sleeves', shape: 'shield',
        att: 89, mid: 90, def: 90, formation: '4-3-3', tagline: 'Juego vertical en Londres', stadium: 'Emirates Stadium', altitudeM: 25,
        players: [
          ['Mason Cooper', 22, 3], ['Harry Young', 4, 2], ['Nathan Williams', 2, 4], ['Oliver Howard', 6, 3], ['Henry Hall', 12, 2],
          ['Noah Brooks', 41, 4], ['Ryan Richardson', 8, 4], ['James Cox', 23, 2], ['Lewis Evans', 7, 5], ['Joshua Bell', 29, 2], ['Oliver Nelson', 11, 3],
        ],
      },
      {
        name: 'Merseyside Red', short: 'LIV', shirt: '#c8102e', accent: '#f8fafc', pattern: 'solid', shape: 'shield',
        att: 91, mid: 89, def: 89, formation: '4-3-3', tagline: 'Ritmo frenético en Anfield', stadium: 'Anfield', altitudeM: 35,
        players: [
          ['Ethan Green', 1, 4], ['Cole Cook', 66, 4], ['Luke Bell', 4, 5], ['Dylan Lewis', 5, 3], ['Kieran Murphy', 26, 2],
          ['James Thompson', 38, 3], ['Oscar Allen', 10, 4], ['Reece Miller', 8, 3], ['Marcus Richardson', 11, 5], ['Luke Morgan', 9, 2], ['Jake Carter', 7, 3],
        ],
      },
      {
        name: 'West London Blue', short: 'CHE', shirt: '#034694', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 87, mid: 87, def: 85, formation: '4-2-3-1', tagline: 'Talento joven de élite', stadium: 'Stamford Bridge', altitudeM: 18,
        players: [
          ['Rory Turner', 1, 1], ['Alfie Young', 24, 3], ['Daniel Smith', 6, 2], ['Caleb Evans', 29, 1], ['Charlie Lewis', 3, 2],
          ['Kyle Carter', 25, 3], ['Logan Adams', 8, 3], ['Connor Martin', 20, 5], ['Elliot Howard', 11, 2], ['Cole Thomas', 15, 2], ['Ryan Reed', 7, 2],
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
          ['Alan Galindo', 1, 5], ['Bautista Guerrero', 2, 3], ['Joaquín Paredes', 3, 3], ['Sebastián Ledesma', 22, 4], ['Thiago Bustos', 23, 2],
          ['Pablo Marín', 14, 3], ['Gael Salazar', 8, 4], ['Álvaro Quiroga', 5, 5], ['Raúl Acosta', 11, 3], ['Nicolás Romero', 9, 6], ['Benjamín Molina', 7, 6],
        ],
      },
      {
        name: 'Catalunya Azulgrana', short: 'BAR', shirt: '#a50044', accent: '#004d98', pattern: 'stripes', shape: 'shield',
        att: 91, mid: 91, def: 87, formation: '4-3-3', tagline: 'Fútbol total y cantera', stadium: 'Spotify Camp Nou', altitudeM: 25,
        players: [
          ['Santino Pardo', 1, 4], ['Lucas Hidalgo', 23, 3], ['Gabriel Peralta', 2, 2], ['Hernán Escobar', 4, 3], ['Héctor Carmona', 3, 2],
          ['Diego Gómez', 21, 3], ['Thiago Tapia', 8, 5], ['Marcos Molina', 20, 3], ['Kevin Sosa', 19, 5], ['Iván Quintero', 9, 4], ['Ezequiel Blanco', 11, 4],
        ],
      },
      {
        name: 'Madrid Rojiblanco', short: 'ATM', shirt: '#cb3524', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 88, mid: 87, def: 88, formation: '4-4-2', tagline: 'Intensidad y bloque de hierro', stadium: 'Metropolitano', altitudeM: 650,
        players: [
          ['Marcos Ortega', 13, 4], ['Óscar Rojas', 14, 3], ['Adrián Salazar', 2, 3], ['Mateo Ledesma', 24, 2], ['Julián Romero', 21, 1],
          ['Martín Galindo', 5, 3], ['Lucas Ramírez', 6, 2], ['Lautaro Fuentes', 4, 2], ['Esteban Santana', 7, 4], ['Lautaro Cardozo', 19, 4], ['Lucas Espinoza', 9, 2],
        ],
      },
      {
        name: 'Bilbao Rojiblanco', short: 'ATH', shirt: '#dc2626', accent: '#f8fafc', pattern: 'stripes', shape: 'shield',
        att: 85, mid: 85, def: 85, formation: '4-2-3-1', tagline: 'Garra vasca en San Mamés', stadium: 'San Mamés', altitudeM: 20,
        players: [
          ['Carlos Delgado', 1, 4], ['Ignacio Aguirre', 18, 1], ['Héctor Leiva', 3, 2], ['Federico Núñez', 5, 2], ['Valentín Cabrera', 17, 1],
          ['Thiago Tapia', 8, 3], ['Emiliano Torres', 16, 2], ['Dante Vargas', 9, 3], ['Alan Vega', 10, 4], ['Nahuel Fuentes', 12, 2], ['Kevin Galindo', 7, 2],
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
          ['Stefano Rizzo', 1, 3], ['Enrico Marino', 28, 3], ['Simone Martini', 15, 2], ['Fabio Mariani', 95, 4], ['Jacopo Villa', 32, 3],
          ['Pietro Coppola', 20, 4], ['Paolo Grasso', 23, 4], ['Mirko Gentile', 22, 2], ['Alessio D’Angelo', 2, 2], ['Cristian Fabbri', 10, 5], ['Tommaso Ferraro', 9, 4],
        ],
      },
      {
        name: 'Milano Rossoneri', short: 'MIL', shirt: '#b91c1c', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 87, mid: 86, def: 85, formation: '4-2-3-1', tagline: 'Historia europea rossonera', stadium: 'San Siro', altitudeM: 120,
        players: [
          ['Gabriele Lombardi', 16, 4], ['Cristian Vitale', 2, 1], ['Gianluca Serra', 23, 2], ['Claudio Romano', 31, 2], ['Francesco De Luca', 19, 4],
          ['Matteo Esposito', 29, 2], ['Raffaele Fontana', 14, 3], ['Fabio Lombardo', 11, 3], ['Matteo Ferraro', 10, 4], ['Vincenzo Rizzo', 7, 2], ['Gabriele Marino', 21, 1],
        ],
      },
      {
        name: 'Torino Bianconeri', short: 'JUV', shirt: '#f8fafc', accent: '#111827', pattern: 'stripes', shape: 'shield',
        att: 86, mid: 87, def: 87, formation: '4-2-3-1', tagline: 'Tradición bianconera', stadium: 'Allianz Stadium', altitudeM: 240,
        players: [
          ['Luca Serra', 29, 2], ['Edoardo D’Angelo', 27, 2], ['Claudio Moretti', 3, 4], ['Paolo Martinelli', 4, 2], ['Alessandro Rossi', 6, 1],
          ['Carmine Parisi', 5, 2], ['Diego Gallo', 8, 3], ['Mattia Caruso', 10, 3], ['Samuele Gentile', 7, 2], ['Elia Marino', 9, 3], ['Tommaso Lombardi', 11, 2],
        ],
      },
      {
        name: 'Napoli Azzurri', short: 'NAP', shirt: '#0ea5e9', accent: '#f8fafc', pattern: 'solid', shape: 'round',
        att: 86, mid: 86, def: 85, formation: '4-3-3', tagline: 'Pasión del sur de Italia', stadium: 'Diego Maradona', altitudeM: 20,
        players: [
          ['Claudio Leone', 1, 2], ['Gianluca Lombardi', 22, 3], ['Pietro Martinelli', 13, 2], ['Alessio Mancini', 4, 3], ['Samuele D’Angelo', 17, 2],
          ['Raffaele Giordano', 68, 3], ['Giulio Gallo', 8, 3], ['Lorenzo Ferrari', 99, 2], ['Dario Moretti', 21, 2], ['Filippo Bianchi', 11, 3], ['Andrea Rossi', 77, 4],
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
          ['Konstantin Krüger', 1, 3], ['Konstantin Zimmermann', 6, 4], ['Bennet Bauer', 2, 3], ['Elias Braun', 3, 3], ['Bennet Peters', 19, 3],
          ['Timo Möller', 45, 2], ['Lennard Wagner', 8, 2], ['Sven Richter', 42, 5], ['Paul Walter', 17, 3], ['Moritz Schäfer', 9, 5], ['Kilian Jung', 7, 2],
        ],
      },
      {
        name: 'Leverkusen Werkself', short: 'LEV', shirt: '#111827', accent: '#dc2626', pattern: 'band', shape: 'shield',
        att: 88, mid: 89, def: 87, formation: '3-4-2-1', tagline: 'Precisión y juego dinámico', stadium: 'BayArena', altitudeM: 43,
        players: [
          ['Luca Braun', 1, 2], ['Jannik Schwarz', 12, 3], ['Max Hofmann', 4, 3], ['Julian Neumann', 3, 3], ['Elias Hahn', 20, 4],
          ['Lukas Schulze', 34, 4], ['Lukas Möller', 25, 3], ['Niklas Schulz', 10, 5], ['Dominik Schmitz', 30, 3], ['Paul Walter', 22, 3], ['Anton Schröder', 11, 2],
        ],
      },
      {
        name: 'Dortmund Gelb', short: 'BVB', shirt: '#facc15', accent: '#111827', pattern: 'solid', shape: 'round',
        att: 87, mid: 85, def: 84, formation: '4-2-3-1', tagline: 'El muro amarillo', stadium: 'Signal Iduna Park', altitudeM: 86,
        players: [
          ['Hannes Hartmann', 1, 4], ['Tobias Schröder', 26, 2], ['Marco Schmid', 4, 3], ['Christian Schulze', 3, 2], ['Julian Mayer', 5, 1],
          ['Kilian Weber', 23, 2], ['Jonas Koch', 20, 2], ['Christian Lange', 10, 3], ['Robin Maier', 27, 2], ['Bastian Scholz', 9, 3], ['Maximilian Walter', 43, 2],
        ],
      },
      {
        name: 'Leipzig Rot-Weiß', short: 'RBL', shirt: '#f8fafc', accent: '#dc2626', pattern: 'sash', shape: 'shield',
        att: 86, mid: 85, def: 84, formation: '4-4-2', tagline: 'Transición veloz alemana', stadium: 'Red Bull Arena', altitudeM: 113,
        players: [
          ['Konstantin Krüger', 1, 2], ['Konstantin Koch', 39, 2], ['Anton Weiß', 4, 3], ['Kilian Zimmermann', 23, 2], ['Julian Schmitz', 22, 2],
          ['Dominik Schmitt', 8, 2], ['Dominik Lehmann', 24, 2], ['Matthias Braun', 10, 4], ['Stefan Meier', 7, 2], ['Florian Hofmann', 11, 3], ['Daniel Schulz', 30, 3],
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
          ['Jules Simon', 1, 4], ['Samir Petit', 2, 4], ['Baptiste Gautier', 5, 4], ['Liam Morel', 51, 3], ['Adrien Michel', 25, 3],
          ['Quentin Francois', 17, 4], ['Yanis Clement', 87, 3], ['Samir Rousseau', 33, 3], ['Gabriel Bertrand', 10, 4], ['Liam Muller', 29, 3], ['Pierre Laurent', 9, 2],
        ],
      },
      {
        name: 'Principauté Rouge', short: 'MON', shirt: '#e11d48', accent: '#f8fafc', pattern: 'sash', shape: 'shield',
        att: 85, mid: 84, def: 83, formation: '4-2-3-1', tagline: 'Elegancia en el Principado', stadium: 'Stade Louis II', altitudeM: 12,
        players: [
          ['Jules Michel', 1, 1], ['Sacha Dupont', 2, 2], ['Gabriel Morin', 5, 2], ['Yanis Bonnet', 17, 2], ['Alexandre Thomas', 12, 2],
          ['Florian Dubois', 6, 3], ['Sofiane Robert', 15, 2], ['Adrien Mercier', 10, 3], ['Alexandre Lefevre', 11, 2], ['Maël Durand', 9, 2], ['Benoît Clement', 7, 2],
        ],
      },
      {
        name: 'Marseille Blanc', short: 'OM', shirt: '#f8fafc', accent: '#0ea5e9', pattern: 'solid', shape: 'shield',
        att: 85, mid: 84, def: 82, formation: '4-2-3-1', tagline: 'Fuego del Vélodrome', stadium: 'Orange Vélodrome', altitudeM: 16,
        players: [
          ['Adrien Petit', 1, 2], ['Ibrahim Leroy', 62, 1], ['Pierre Roux', 5, 2], ['Rayan Roussel', 20, 1], ['Arthur Guerin', 29, 1],
          ['Baptiste Bernard', 23, 3], ['Samir Francois', 25, 3], ['Bilal Chevalier', 10, 3], ['Maël Thomas', 11, 2], ['Dylan Moreau', 9, 2], ['Tom Garnier', 44, 1],
        ],
      },
      {
        name: 'Lille Métropole', short: 'LIL', shirt: '#dc2626', accent: '#0f172a', pattern: 'band', shape: 'hex',
        att: 84, mid: 83, def: 83, formation: '4-2-3-1', tagline: 'Cantera y orden táctico', stadium: 'Pierre-Mauroy', altitudeM: 22,
        players: [
          ['Sofiane Morin', 30, 3], ['Louis Roussel', 12, 1], ['Jules Muller', 18, 2], ['Alexandre Masson', 4, 2], ['Damien Faure', 5, 1],
          ['Rayan Blanc', 21, 2], ['Damien Bonnet', 32, 1], ['Hugo Girard', 23, 3], ['Ibrahim Nicolas', 8, 2], ['Damien Durand', 9, 3], ['Ibrahim Laurent', 11, 1],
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

export const EXPANDED_TEAM_DEFS = expandAllLeaguesTo20(TEAM_DEFS, ALL_LEAGUES, kit);

export const TEAMS = EXPANDED_TEAM_DEFS.map((def) => {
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
      ['Gael Figueroa', 1, 2], ['Tomás Romero', 2, 2], ['Andrés Lozano', 4, 2], ['Maximiliano Blanco', 5, 2],
      ['Rubén Ojeda', 3, 3], ['Joaquín Espinoza', 6, 2], ['Esteban Aguirre', 8, 2], ['Iker Ibarra', 10, 4],
      ['Bautista Peralta', 7, 3], ['Tomás Paredes', 9, 4], ['Milo Correa', 11, 3],
      ['Diego Vargas', 12, 1], ['Diego Palacios', 14, 1], ['Ciro Quiroga', 15, 1], ['Rubén Gómez', 16, 1],
      ['Thiago Pacheco', 17, 1], ['Hugo Ferreira', 18, 1], ['Lisandro Suárez', 19, 1],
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
      ['Arthur Vieira', 1, 3], ['Alex Lima', 2, 2], ['Erick Campos', 4, 2], ['Leonardo Moura', 5, 2],
      ['Luan Gomes', 3, 4], ['Bruno Cardoso', 6, 3], ['Bernardo Barros', 8, 3], ['Bruno Carvalho', 10, 5],
      ['Renan Ferreira', 7, 4], ['Gustavo Fernandes', 9, 4], ['Daniel Siqueira', 11, 5],
      ['Igor Almeida', 12, 2], ['Davi Moreira', 14, 2], ['Everton Pinto', 15, 2], ['Pedro Macedo', 16, 2],
      ['Matheus Teixeira', 17, 2], ['Bruno Duarte', 18, 2], ['Vitor Freitas', 19, 1],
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
      ['Ignacio Díaz', 1, 2], ['Federico Ortega', 2, 1], ['Tomás Palacios', 4, 2], ['Diego Delgado', 5, 1],
      ['Kevin Villalba', 3, 2], ['David Ríos', 6, 2], ['Nahuel Serrano', 8, 2], ['Daniel Rojas', 10, 3],
      ['David Jiménez', 7, 2], ['Nahuel Morales', 9, 2], ['Alan Lozano', 11, 2],
      ['Alan Guerrero', 12, 1], ['David Gómez', 14, 1], ['Franco Galindo', 15, 1], ['Héctor Sosa', 16, 1],
      ['Sergio Hidalgo', 17, 1], ['Sergio Correa', 18, 1], ['Renzo Marín', 19, 1],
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
      ['Facundo Cortés', 1, 2], ['Lucas Guzmán', 2, 2], ['Rubén Acosta', 4, 2], ['Renzo Alonso', 5, 2],
      ['Hugo Navarro', 3, 2], ['Ramiro Santana', 6, 2], ['Thiago Correa', 8, 2], ['Lorenzo Ibarra', 10, 4],
      ['Lucas Fuentes', 7, 3], ['Agustín Ocampo', 9, 2], ['Nicolás Montoya', 11, 3],
      ['Renzo Castro', 12, 1], ['Benjamín Figueroa', 14, 1], ['Sergio Salazar', 15, 1], ['Benjamín Ledesma', 16, 1],
      ['Santiago Valdez', 17, 1], ['Álvaro Guerrero', 18, 1], ['Santino Peralta', 19, 1],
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
      ['Cristian Reyes', 1, 2], ['Federico Sánchez', 2, 2], ['Ramiro Guerrero', 4, 2], ['Thiago Galindo', 5, 1],
      ['Rubén Vega', 3, 2], ['Raúl Correa', 6, 2], ['Matías Castro', 8, 2], ['Andrés Valdez', 10, 3],
      ['Óscar Gómez', 7, 2], ['Ezequiel Guzmán', 9, 2], ['Ezequiel Aguirre', 11, 2],
      ['Sebastián Salazar', 12, 1], ['Sergio Ortega', 14, 1], ['Matías Núñez', 15, 1], ['Iván Domínguez', 16, 1],
      ['Agustín Marín', 17, 1], ['Federico Palacios', 18, 1], ['Gael Álvarez', 19, 1],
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
      ['Álvaro Toledo', 1, 2], ['Cristian Montoya', 2, 1], ['Iker Suárez', 4, 2], ['Federico Santana', 5, 1],
      ['Nahuel Serrano', 3, 2], ['David Aguirre', 6, 2], ['Mateo Delgado', 8, 2], ['Federico Ocampo', 10, 3],
      ['Óscar Ríos', 7, 2], ['Hugo Valdez', 9, 2], ['Benjamín Galindo', 11, 2],
      ['Lucas Ferreira', 12, 1], ['Mario Fuentes', 14, 1], ['Tomás Lozano', 15, 1], ['Facundo Reyes', 16, 1],
      ['Marcos Peralta', 17, 1], ['Adrián Tapia', 18, 1], ['Kevin Torres', 19, 1],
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
      ['Daniel Vargas', 1, 2], ['Lorenzo Torres', 2, 1], ['Óscar Santana', 4, 2], ['Facundo Medina', 5, 2],
      ['Daniel Ibarra', 3, 2], ['Marcos Marín', 6, 2], ['Kevin Quiroga', 8, 2], ['Facundo Leiva', 10, 3],
      ['Nicolás Domínguez', 7, 2], ['Ezequiel Pacheco', 9, 2], ['Facundo Tapia', 11, 2],
      ['Martín Peralta', 12, 1], ['Héctor Quintero', 14, 1], ['Sebastián Carmona', 15, 1], ['David Lozano', 16, 1],
      ['Joaquín Correa', 17, 1], ['Daniel Ramírez', 18, 1], ['Ignacio Díaz', 19, 1],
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
      ['Facundo Rojas', 1, 3], ['Valentín Ramírez', 2, 2], ['Marcos Correa', 4, 2], ['Carlos Galindo', 5, 2],
      ['Daniel Pacheco', 3, 2], ['Lucas Romero', 6, 2], ['Bautista Godoy', 8, 2], ['Thiago Suárez', 10, 4],
      ['Ezequiel Herrera', 7, 3], ['Valentín Bustos', 9, 3], ['Milo Luna', 11, 3],
      ['Federico Alonso', 12, 1], ['Lautaro Navarro', 14, 1], ['Diego Gómez', 15, 1], ['Andrés Ríos', 16, 1],
      ['Mateo Paredes', 17, 1], ['Hernán Guzmán', 18, 1], ['Nahuel Cardozo', 19, 1],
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
      ['Cristian Navarro', 1, 2], ['Maximiliano Montoya', 2, 2], ['Mario Escobar', 4, 2], ['Lautaro Medina', 5, 2],
      ['Iker Alonso', 3, 2], ['Agustín Sánchez', 6, 2], ['Joaquín Pardo', 8, 3], ['Mario Tapia', 10, 3],
      ['Lucas Ocampo', 7, 3], ['Hernán Marín', 9, 2], ['Iker Fuentes', 11, 3],
      ['Bautista Figueroa', 12, 1], ['Raúl Benítez', 14, 1], ['Santiago Lozano', 15, 1], ['Cristian Díaz', 16, 1],
      ['Federico Luna', 17, 1], ['Javier Peralta', 18, 1], ['Marcos Ibarra', 19, 1],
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
      ['Dante Benítez', 1, 2], ['Emiliano Marín', 2, 1], ['Ciro Pardo', 4, 2], ['Kevin Ledesma', 5, 1],
      ['Ezequiel Reyes', 3, 2], ['Thiago Salazar', 6, 2], ['Kevin Ferreira', 8, 2], ['David Villar', 10, 3],
      ['Valentín Vargas', 7, 2], ['Hernán Álvarez', 9, 2], ['Raúl Suárez', 11, 2],
      ['Héctor Ortega', 12, 1], ['Nahuel Santana', 14, 1], ['Lisandro Aguirre', 15, 1], ['Milo Escobar', 16, 1],
      ['Rubén Ocampo', 17, 1], ['Iker Molina', 18, 1], ['Esteban Serrano', 19, 1],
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
