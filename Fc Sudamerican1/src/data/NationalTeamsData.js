// Selecciones nacionales reales (11v11) para Eliminatorias CONMEBOL,
// Repechaje Intercontinental y Copa del Mundo (Sudamérica + Europa + invitados).

import { kit, buildSquad } from './TeamsData.js';

function buildNation(def) {
  const fullDef = {
    isNational: true,
    league: def.confed === 'CONMEBOL'
      ? 'Eliminatorias CONMEBOL'
      : def.confed === 'UEFA'
        ? 'Selecciones UEFA'
        : 'Repechaje Mundial',
    leagueId: def.confed === 'CONMEBOL' ? 'conmebol-nt' : def.confed === 'UEFA' ? 'uefa-nt' : 'inter-nt',
    region: def.confed === 'CONMEBOL' ? 'sa' : def.confed === 'UEFA' ? 'eu' : 'world',
    altitudeM: def.altitudeM ?? 40,
    flavor: def.flavor || 'es',
    style: def.style || { formation: '4-3-3', mentality: 0, width: 0.65, depth: 0.62, pressing: 0.68, tempo: 0.72, line: 0.58 },
    ...def,
  };
  const squad = buildSquad(fullDef);
  return {
    ...fullDef,
    squad,
    ovr: Math.round((fullDef.att + fullDef.mid + fullDef.def) / 3),
  };
}

// 10 países de Sudamérica (CONMEBOL) — 6 clasifican directo + 7° va a Repechaje.
const CONMEBOL_DEFS = [
  {
    id: 'nt-arg', name: 'Argentina', short: 'ARG', country: 'Argentina', flag: '🇦🇷', confed: 'CONMEBOL',
    stadium: 'Estadio Monumental · Buenos Aires', altitudeM: 25, flavor: 'es',
    att: 92, mid: 90, def: 88,
    home: kit('#75aadb', '#ffffff', 'stripes', '#0f172a', '#ffffff', '#0f172a'),
    away: kit('#1e3a8a', '#75aadb', 'sash', '#1e3a8a', '#1e3a8a', '#f8fafc'),
    crest: { shape: 'shield', emblem: 'stars', mono: 'AR' },
    style: { formation: '4-3-3', mentality: 1, width: 0.7, depth: 0.68, pressing: 0.74, tempo: 0.8, line: 0.62 },
    tagline: 'La Albiceleste · Campeón del Mundo',
    realPlayers: [
      ['Adrián Fuentes', 23, 3], ['Maximiliano Suárez', 13, 3], ['Julián Acosta', 19, 1], ['Mario Peralta', 3, 1], ['Julián Guerrero', 26, 2],
      ['Rubén Ojeda', 7, 3], ['Benjamín Ocampo', 24, 3], ['Rubén Guzmán', 20, 3],
      ['Matías Benítez', 10, 5], ['Valentín Vargas', 9, 3], ['Joaquín Jiménez', 22, 4],
      ['Diego Salazar', 1, 0], ['Valentín Navarro', 25, 2], ['Federico Zamora', 4, 1], ['Carlos Montoya', 5, 1],
      ['Hernán Duarte', 16, 1], ['Dante Hidalgo', 17, 2], ['Andrés Toledo', 15, 1],
    ],
  },
  {
    id: 'nt-bra', name: 'Brasil', short: 'BRA', country: 'Brasil', flag: '🇧🇷', confed: 'CONMEBOL',
    stadium: 'Estádio do Maracanã · Río de Janeiro', altitudeM: 12, flavor: 'pt',
    att: 91, mid: 88, def: 87,
    home: kit('#facc15', '#16a34a', 'solid', '#1d4ed8', '#f8fafc', '#16a34a'),
    away: kit('#1d4ed8', '#facc15', 'solid', '#f8fafc', '#1d4ed8', '#facc15'),
    crest: { shape: 'shield', emblem: 'stars', mono: 'BR' },
    style: { formation: '4-2-3-1', mentality: 1, width: 0.76, depth: 0.7, pressing: 0.72, tempo: 0.82, line: 0.64 },
    tagline: 'A Seleção · Pentacampeão',
    realPlayers: [
      ['Vitor Freitas', 1, 3], ['Everton Campos', 4, 2], ['Kauan Fonseca', 3, 3], ['Igor Pereira', 14, 2], ['Alex Tavares', 2, 1],
      ['Fábio Souza', 5, 2], ['Márcio Silva', 8, 2], ['Douglas Lima', 18, 1],
      ['Rafael Oliveira', 7, 5], ['Rogério Fernandes', 10, 3], ['Diego Gomes', 11, 3],
      ['Felipe Nogueira', 23, 2], ['André Castro', 15, 1], ['Leonardo Dias', 6, 0], ['Bruno Barbosa', 17, 1],
      ['Cauã Carvalho', 9, 2], ['Wesley Melo', 20, 1], ['Leonardo Azevedo', 22, 2],
    ],
  },
  {
    id: 'nt-uru', name: 'Uruguay', short: 'URU', country: 'Uruguay', flag: '🇺🇾', confed: 'CONMEBOL',
    stadium: 'Estadio Centenario · Montevideo', altitudeM: 43, flavor: 'es',
    att: 86, mid: 86, def: 86,
    home: kit('#38bdf8', '#0f172a', 'solid', '#0f172a', '#0f172a', '#0f172a'),
    away: kit('#f8fafc', '#38bdf8', 'band', '#38bdf8', '#f8fafc', '#0f172a'),
    crest: { shape: 'shield', emblem: 'stars', mono: 'UY' },
    style: { formation: '4-3-3', mentality: 1, width: 0.66, depth: 0.68, pressing: 0.84, tempo: 0.78, line: 0.64 },
    tagline: 'La Celeste · Garra Charrúa',
    realPlayers: [
      ['Gabriel Aguirre', 1, 1], ['Joaquín Correa', 4, 4], ['Maximiliano Santana', 2, 2], ['Nahuel Vega', 16, 1], ['Rubén Paredes', 8, 2],
      ['Cristian Torres', 5, 2], ['Agustín Villar', 15, 4], ['Lucas Ojeda', 7, 2],
      ['Valentín Jiménez', 9, 3], ['Santiago Duarte', 11, 1], ['Dante Villalba', 20, 2],
      ['Pablo Valdez', 23, 0], ['Mateo Palacios', 3, 1], ['Benjamín Godoy', 17, 0], ['Kevin Sánchez', 6, 2],
      ['Nicolás Ferreira', 10, 2], ['Dante Guzmán', 21, 0], ['Bautista Peralta', 14, 0],
    ],
  },
  {
    id: 'nt-col', name: 'Colombia', short: 'COL', country: 'Colombia', flag: '🇨🇴', confed: 'CONMEBOL',
    stadium: 'Estadio Metropolitano · Barranquilla', altitudeM: 18, flavor: 'es',
    att: 85, mid: 85, def: 82,
    home: kit('#facc15', '#dc2626', 'solid', '#1e3a8a', '#dc2626', '#dc2626'),
    away: kit('#0f172a', '#f97316', 'solid', '#0f172a', '#0f172a', '#f97316'),
    crest: { shape: 'round', emblem: 'ball', mono: 'CO' },
    style: { formation: '4-2-3-1', mentality: 1, width: 0.72, depth: 0.65, pressing: 0.75, tempo: 0.78, line: 0.6 },
    tagline: 'Los Cafeteros · Ritmo y pegada',
    realPlayers: [
      ['Andrés Ocampo', 12, 1], ['Gabriel Castro', 23, 2], ['Franco Ferreira', 3, 1], ['Javier Benítez', 21, 2], ['Héctor Santana', 17, 1],
      ['Marcos Pardo', 16, 2], ['Tomás Palacios', 6, 2], ['Sebastián Luna', 10, 4],
      ['Nahuel Ledesma', 7, 4], ['Milo Jiménez', 24, 2], ['Benjamín Toledo', 11, 2],
      ['Iván Herrera', 1, 0], ['Renzo Pacheco', 2, 0], ['Mateo Quiroga', 4, 0], ['Ciro Medina', 5, 0],
      ['Rubén Fuentes', 8, 1], ['Daniel Díaz', 19, 1], ['Diego Sosa', 22, 1],
    ],
  },
  {
    id: 'nt-ecu', name: 'Ecuador', short: 'ECU', country: 'Ecuador', flag: '🇪🇨', confed: 'CONMEBOL',
    stadium: 'Estadio Rodrigo Paz Delgado · Quito', altitudeM: 2850, flavor: 'es',
    att: 81, mid: 82, def: 82,
    home: kit('#facc15', '#1d4ed8', 'sash', '#1e3a8a', '#dc2626', '#1e3a8a'),
    away: kit('#1e3a8a', '#facc15', 'solid', '#f8fafc', '#1e3a8a', '#facc15'),
    crest: { shape: 'shield', emblem: 'wings', mono: 'EC' },
    style: { formation: '4-4-2', mentality: 0, width: 0.68, depth: 0.62, pressing: 0.78, tempo: 0.76, line: 0.58 },
    tagline: 'La Tri · Fuerza en la altura',
    realPlayers: [
      ['Hernán Guzmán', 1, 0], ['Diego Sánchez', 3, 3], ['Héctor Quiroga', 6, 3], ['Agustín Escobar', 2, 1], ['Andrés Herrera', 7, 2],
      ['Iker Suárez', 23, 4], ['Facundo Cabrera', 21, 1], ['Renzo Pacheco', 10, 2],
      ['Hugo Palacios', 13, 2], ['Óscar Salazar', 16, 1], ['Maximiliano Reyes', 19, 1],
      ['Adrián Ortega', 22, 0], ['Bautista Benítez', 17, 1], ['Sebastián Blanco', 4, 1], ['Carlos Carmona', 8, 0],
      ['Martín Paredes', 14, 0], ['Nahuel Ferreira', 11, 1], ['Rubén Morales', 15, 0],
    ],
  },
  {
    id: 'nt-chi', name: 'Chile', short: 'CHI', country: 'Chile', flag: '🇨🇱', confed: 'CONMEBOL',
    stadium: 'Estadio Nacional · Santiago', altitudeM: 570, flavor: 'es',
    att: 79, mid: 80, def: 79,
    home: kit('#dc2626', '#1d4ed8', 'solid', '#1d4ed8', '#f8fafc', '#f8fafc'),
    away: kit('#f8fafc', '#dc2626', 'solid', '#dc2626', '#f8fafc', '#1d4ed8'),
    crest: { shape: 'shield', emblem: 'star', mono: 'CL' },
    style: { formation: '4-2-3-1', mentality: 0, width: 0.66, depth: 0.6, pressing: 0.74, tempo: 0.74, line: 0.58 },
    tagline: 'La Roja · Corazón y lucha',
    realPlayers: [
      ['Hugo Serrano', 23, 1], ['Ezequiel Díaz', 3, 1], ['Thiago Pardo', 5, 2], ['Álvaro Jiménez', 2, 1], ['Rubén Valdez', 4, 0],
      ['Diego Peralta', 13, 2], ['Andrés Pacheco', 18, 1], ['Benjamín Romero', 8, 1],
      ['Maximiliano Quintero', 10, 3], ['Maximiliano Aguirre', 11, 1], ['Hernán Galindo', 22, 1],
      ['Sergio Hidalgo', 1, 0], ['Ignacio Ibarra', 16, 0], ['Mario Fuentes', 6, 0], ['Santiago Domínguez', 7, 1],
      ['Santiago Ramírez', 15, 1], ['Pablo Leiva', 9, 1], ['Agustín Vargas', 21, 0],
    ],
  },
  {
    id: 'nt-par', name: 'Paraguay', short: 'PAR', country: 'Paraguay', flag: '🇵🇾', confed: 'CONMEBOL',
    stadium: 'Defensores del Chaco · Asunción', altitudeM: 43, flavor: 'es',
    att: 78, mid: 79, def: 80,
    home: kit('#dc2626', '#ffffff', 'stripes', '#1e3a8a', '#1e3a8a', '#1e3a8a'),
    away: kit('#1e3a8a', '#f8fafc', 'solid', '#1e3a8a', '#f8fafc', '#f8fafc'),
    crest: { shape: 'round', emblem: 'star', mono: 'PY' },
    style: { formation: '4-4-2', mentality: 0, width: 0.6, depth: 0.54, pressing: 0.78, tempo: 0.68, line: 0.52 },
    tagline: 'La Albirroja · Solidez guaraní',
    realPlayers: [
      ['Benjamín Núñez', 12, 0], ['Maximiliano Ibarra', 15, 3], ['Lautaro Godoy', 3, 2], ['Thiago Correa', 6, 1], ['Alan Tapia', 4, 0],
      ['Maximiliano Salazar', 14, 2], ['Mario Medina', 8, 2], ['Tomás Ferreira', 20, 1],
      ['Julián Leiva', 10, 3], ['Lucas Serrano', 19, 2], ['Gael Gómez', 9, 2],
      ['Cristian Ortega', 1, 0], ['Nahuel Carmona', 5, 1], ['Hernán Montoya', 13, 0], ['Iván Galindo', 16, 0],
      ['Bautista Delgado', 21, 1], ['Emiliano Reyes', 11, 1], ['Renzo Herrera', 7, 1],
    ],
  },
  {
    id: 'nt-per', name: 'Perú', short: 'PER', country: 'Perú', flag: '🇵🇪', confed: 'CONMEBOL',
    stadium: 'Estadio Nacional · Lima', altitudeM: 150, flavor: 'es',
    att: 77, mid: 78, def: 78,
    home: kit('#f8fafc', '#dc2626', 'sash', '#f8fafc', '#f8fafc', '#dc2626'),
    away: kit('#dc2626', '#f8fafc', 'solid', '#dc2626', '#dc2626', '#f8fafc'),
    crest: { shape: 'shield', emblem: 'chevrons', mono: 'PE' },
    style: { formation: '3-5-2', mentality: 0, width: 0.64, depth: 0.56, pressing: 0.7, tempo: 0.72, line: 0.54 },
    tagline: 'La Blanquirroja · Toque y corazón',
    realPlayers: [
      ['Javier Vargas', 1, 2], ['Iker Santana', 5, 1], ['Emiliano Cardozo', 22, 1], ['Franco Guzmán', 2, 0], ['Lorenzo Peralta', 17, 2],
      ['Rubén Ortega', 13, 2], ['Lisandro Blanco', 8, 1], ['Iker Marín', 10, 1],
      ['Iván Luna', 9, 2], ['Franco Medina', 20, 1], ['Héctor Benítez', 11, 1],
      ['Andrés Ocampo', 12, 0], ['Ramiro Alonso', 15, 0], ['Cristian Aguirre', 6, 0], ['Mario Ibarra', 16, 0],
      ['Kevin Hidalgo', 19, 0], ['Lisandro Guerrero', 18, 1], ['Diego Tapia', 24, 1],
    ],
  },
  {
    id: 'nt-ven', name: 'Venezuela', short: 'VEN', country: 'Venezuela', flag: '🇻🇪', confed: 'CONMEBOL',
    stadium: 'Estadio Monumental · Maturín', altitudeM: 67, flavor: 'es',
    att: 77, mid: 78, def: 76,
    home: kit('#7f1d1d', '#f59e0b', 'solid', '#7f1d1d', '#7f1d1d', '#f8fafc'),
    away: kit('#f8fafc', '#7f1d1d', 'band', '#f8fafc', '#f8fafc', '#7f1d1d'),
    crest: { shape: 'pennant', emblem: 'stars', mono: 'VE' },
    style: { formation: '4-2-3-1', mentality: 0, width: 0.65, depth: 0.58, pressing: 0.74, tempo: 0.72, line: 0.55 },
    tagline: 'La Vinotinto · Generación valiente',
    realPlayers: [
      ['Óscar Díaz', 22, 1], ['Héctor Castro', 3, 1], ['Santiago Luna', 2, 1], ['Hernán Domínguez', 4, 1], ['Javier Ibarra', 15, 0],
      ['Valentín Álvarez', 6, 2], ['Kevin Ledesma', 13, 1], ['Benjamín Vega', 7, 1],
      ['Mateo Rojas', 10, 3], ['Diego Cortés', 23, 2], ['Emiliano Leiva', 14, 1],
      ['Sebastián Peralta', 1, 0], ['Kevin Marín', 20, 0], ['Rubén Santana', 21, 0], ['Federico Figueroa', 8, 0],
      ['Nicolás Romero', 18, 0], ['Esteban Pacheco', 11, 1], ['Alan Guerrero', 9, 1],
    ],
  },
  {
    id: 'nt-bol', name: 'Bolivia', short: 'BOL', country: 'Bolivia', flag: '🇧🇴', confed: 'CONMEBOL',
    stadium: 'Hernando Siles · La Paz', altitudeM: 3640, flavor: 'es',
    att: 73, mid: 74, def: 73,
    home: kit('#15803d', '#f8fafc', 'solid', '#15803d', '#15803d', '#f8fafc'),
    away: kit('#f8fafc', '#15803d', 'solid', '#15803d', '#f8fafc', '#15803d'),
    crest: { shape: 'shield', emblem: 'tower', mono: 'BO' },
    style: { formation: '4-4-2', mentality: 0, width: 0.62, depth: 0.56, pressing: 0.72, tempo: 0.68, line: 0.5 },
    tagline: 'La Verde · Fortaleza de La Paz',
    realPlayers: [
      ['Nahuel Salazar', 23, 1], ['Sergio Espinoza', 4, 1], ['Facundo Blanco', 2, 0], ['Iván Navarro', 3, 0], ['Facundo Ramírez', 17, 1],
      ['Benjamín Castro', 14, 0], ['Benjamín Peralta', 10, 2], ['Ramiro Ferreira', 15, 1],
      ['Lorenzo Aguirre', 7, 2], ['Ezequiel Correa', 11, 1], ['Daniel Cabrera', 20, 0],
      ['Santino Escobar', 1, 0], ['Diego Serrano', 21, 0], ['Bautista Carmona', 6, 0], ['Sergio Duarte', 8, 0],
      ['Emiliano Jiménez', 16, 0], ['Marcos Quintero', 9, 0], ['Benjamín Quiroga', 18, 0],
    ],
  },
];

// 10 potencias de Europa (UEFA) para participar en la Copa del Mundo.
const UEFA_DEFS = [
  {
    id: 'nt-esp', name: 'España', short: 'ESP', country: 'España', flag: '🇪🇸', confed: 'UEFA',
    stadium: 'Estadio Santiago Bernabéu · Madrid', altitudeM: 667, flavor: 'es',
    att: 90, mid: 92, def: 88,
    home: kit('#dc2626', '#facc15', 'solid', '#1e3a8a', '#1e3a8a', '#facc15'),
    away: kit('#fde047', '#0ea5e9', 'solid', '#0ea5e9', '#fde047', '#0f172a'),
    crest: { shape: 'shield', emblem: 'crown', mono: 'ES' },
    style: { formation: '4-3-3', mentality: 2, width: 0.78, depth: 0.74, pressing: 0.84, tempo: 0.86, line: 0.68 },
    tagline: 'La Roja · Tiki-taka moderno',
    realPlayers: [
      ['Benjamín Duarte', 23, 2], ['Agustín Peralta', 2, 3], ['Hugo Morales', 3, 2], ['Santiago Vargas', 14, 2], ['Federico Bravo', 24, 2],
      ['Ezequiel Fuentes', 16, 5], ['Alan Guzmán', 20, 4], ['Sebastián Marín', 8, 3],
      ['Andrés Villalba', 19, 5], ['Santino Correa', 17, 4], ['Bautista Gómez', 7, 2],
      ['Iván Aguirre', 1, 1], ['Lucas Benítez', 5, 2], ['Hugo Galindo', 12, 2], ['Nicolás Álvarez', 18, 2],
      ['Lucas Mendoza', 10, 3], ['Andrés Quiroga', 21, 1], ['Emiliano Escobar', 11, 1],
    ],
  },
  {
    id: 'nt-fra', name: 'Francia', short: 'FRA', country: 'Francia', flag: '🇫🇷', confed: 'UEFA',
    stadium: 'Stade de France · París', altitudeM: 35, flavor: 'fr',
    att: 93, mid: 89, def: 88,
    home: kit('#1e3a8a', '#ef4444', 'solid', '#f8fafc', '#dc2626', '#facc15'),
    away: kit('#f8fafc', '#1e3a8a', 'pinstripes', '#1e3a8a', '#f8fafc', '#1e3a8a'),
    crest: { shape: 'shield', emblem: 'stars', mono: 'FR' },
    style: { formation: '4-2-3-1', mentality: 1, width: 0.74, depth: 0.68, pressing: 0.74, tempo: 0.85, line: 0.62 },
    tagline: 'Les Bleus · Velocidad imparable',
    realPlayers: [
      ['Enzo Robin', 16, 3], ['Arthur Roussel', 5, 3], ['Rayan Garnier', 17, 4], ['Benoît Gauthier', 4, 2], ['Tom Girard', 22, 3],
      ['Liam Roux', 8, 3], ['Paul Muller', 6, 3], ['Bilal Michel', 7, 3],
      ['Noah Lefevre', 10, 6], ['Liam Gautier', 11, 3], ['Arthur Simon', 15, 2],
      ['Kévin Lefebvre', 1, 0], ['Arthur Durand', 24, 2], ['Florian Clement', 3, 1], ['N\'Golo Kanté', 13, 2],
      ['Karim Thomas', 18, 2], ['Thomas Bonnet', 25, 2], ['Julien Martin', 12, 1],
    ],
  },
  {
    id: 'nt-ing', name: 'Inglaterra', short: 'ING', country: 'Inglaterra', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', confed: 'UEFA',
    stadium: 'Wembley Stadium · Londres', altitudeM: 11, flavor: 'en',
    att: 90, mid: 89, def: 86,
    home: kit('#f8fafc', '#1e3a8a', 'solid', '#1e3a8a', '#f8fafc', '#1e3a8a'),
    away: kit('#4c1d95', '#f59e0b', 'solid', '#4c1d95', '#4c1d95', '#f59e0b'),
    crest: { shape: 'shield', emblem: 'crown', mono: 'EN' },
    style: { formation: '4-2-3-1', mentality: 1, width: 0.72, depth: 0.66, pressing: 0.76, tempo: 0.8, line: 0.6 },
    tagline: 'Three Lions · Talento de Premier',
    realPlayers: [
      ['Declan Brooks', 1, 1], ['Jamie Miller', 2, 2], ['Charlie Allen', 5, 3], ['Jacob Stewart', 6, 2], ['Charlie Clark', 8, 3],
      ['Tyler Rogers', 4, 4], ['Lucas Bell', 10, 5], ['Liam Howard', 11, 4],
      ['Nathan Smith', 7, 4], ['Rory Collins', 9, 5], ['Thomas Nelson', 24, 4],
      ['Tyler Young', 13, 0], ['Kyle Green', 14, 1], ['Lewis Cooper', 3, 1], ['Harry Morris', 26, 2],
      ['Jake Ward', 16, 1], ['Archie Jackson', 18, 2], ['Elliot Walker', 19, 2],
    ],
  },
  {
    id: 'nt-ale', name: 'Alemania', short: 'ALE', country: 'Alemania', flag: '🇩🇪', confed: 'UEFA',
    stadium: 'Allianz Arena · Múnich', altitudeM: 520, flavor: 'de',
    att: 88, mid: 89, def: 86,
    home: kit('#f8fafc', '#0f172a', 'solid', '#0f172a', '#f8fafc', '#0f172a'),
    away: kit('#be185d', '#312e81', 'halves', '#312e81', '#be185d', '#f8fafc'),
    crest: { shape: 'shield', emblem: 'wings', mono: 'DE' },
    style: { formation: '4-2-3-1', mentality: 1, width: 0.72, depth: 0.68, pressing: 0.82, tempo: 0.8, line: 0.64 },
    tagline: 'Die Mannschaft · Precisión y ataque',
    realPlayers: [
      ['Sebastian Kaiser', 22, 3], ['Tobias Schneider', 6, 3], ['Robin Hahn', 2, 4], ['Marco Meyer', 4, 2], ['Robin Möller', 18, 1],
      ['Erik Schmitz', 23, 1], ['Daniel Maier', 8, 4], ['Kevin Becker', 21, 3],
      ['Erik Peters', 10, 5], ['Julian Schmidt', 17, 5], ['Julian Jung', 7, 2],
      ['Sebastian Mayer', 1, 2], ['Marius Köhler', 15, 2], ['Lukas Schubert', 3, 1], ['Paul Bauer', 5, 1],
      ['Anton Werner', 19, 2], ['Fabian Lehmann', 20, 1], ['Dominik Fuchs', 9, 2],
    ],
  },
  {
    id: 'nt-por', name: 'Portugal', short: 'POR', country: 'Portugal', flag: '🇵🇹', confed: 'UEFA',
    stadium: 'Estádio da Luz · Lisboa', altitudeM: 40, flavor: 'pt',
    att: 89, mid: 89, def: 86,
    home: kit('#b91c1c', '#15803d', 'solid', '#15803d', '#b91c1c', '#facc15'),
    away: kit('#e0f2fe', '#1d4ed8', 'solid', '#1e3a8a', '#e0f2fe', '#1d4ed8'),
    crest: { shape: 'shield', emblem: 'cross', mono: 'PT' },
    style: { formation: '4-3-3', mentality: 1, width: 0.74, depth: 0.68, pressing: 0.74, tempo: 0.8, line: 0.62 },
    tagline: 'Seleção das Quinas · Clase mundial',
    realPlayers: [
      ['Rodrigo Ferreira', 22, 3], ['Cauã Xavier', 20, 3], ['Felipe Carvalho', 4, 4], ['André Correia', 24, 1], ['Daniel Souza', 19, 3],
      ['Arthur Lopes', 23, 3], ['João Mendes', 8, 4], ['Caio Duarte', 10, 4],
      ['Matheus Costa', 17, 4], ['Erick Freitas', 7, 4], ['Enzo Martins', 21, 2],
      ['Natan Vieira', 1, 0], ['Bruno Pinto', 14, 1], ['Breno Macedo', 5, 1], ['Lucas Pacheco', 6, 2],
      ['Cauã Teixeira', 15, 2], ['Leandro Melo', 25, 2], ['Cauã Barros', 9, 2],
    ],
  },
  {
    id: 'nt-ita', name: 'Italia', short: 'ITA', country: 'Italia', flag: '🇮🇹', confed: 'UEFA',
    stadium: 'Stadio Olimpico · Roma', altitudeM: 21, flavor: 'it',
    att: 85, mid: 87, def: 88,
    home: kit('#2563eb', '#f8fafc', 'solid', '#f8fafc', '#2563eb', '#f8fafc'),
    away: kit('#f8fafc', '#16a34a', 'solid', '#2563eb', '#f8fafc', '#1e3a8a'),
    crest: { shape: 'shield', emblem: 'stars', mono: 'IT' },
    style: { formation: '3-5-2', mentality: 0, width: 0.66, depth: 0.6, pressing: 0.74, tempo: 0.74, line: 0.56 },
    tagline: 'Gli Azzurri · Orden y jerarquía',
    realPlayers: [
      ['Samuele Conte', 1, 4], ['Fabio Coppola', 23, 4], ['Valerio Rossi', 5, 2], ['Daniele Bruno', 2, 2], ['Paolo Parisi', 3, 3],
      ['Roberto Lombardo', 18, 4], ['Andrea Valentini', 8, 3], ['Davide Ferrari', 16, 2],
      ['Giacomo Fabbri', 14, 3], ['Paolo Ricci', 19, 2], ['Elia Fontana', 10, 1],
      ['Davide Gallo', 12, 1], ['Enrico Rinaldi', 17, 1], ['Claudio Martini', 24, 1], ['Emanuele Marino', 7, 1],
      ['Lorenzo Lombardi', 11, 2], ['Antonio Conti', 20, 1], ['Matteo Rizzo', 9, 1],
    ],
  },
  {
    id: 'nt-ned', name: 'Países Bajos', short: 'NED', country: 'Países Bajos', flag: '🇳🇱', confed: 'UEFA',
    stadium: 'Johan Cruijff ArenA · Ámsterdam', altitudeM: 2, flavor: 'en',
    att: 86, mid: 87, def: 87,
    home: kit('#f97316', '#0f172a', 'solid', '#0f172a', '#f97316', '#0f172a'),
    away: kit('#0f172a', '#f97316', 'band', '#0f172a', '#0f172a', '#f8fafc'),
    crest: { shape: 'round', emblem: 'crown', mono: 'NL' },
    style: { formation: '4-3-3', mentality: 1, width: 0.74, depth: 0.66, pressing: 0.76, tempo: 0.78, line: 0.62 },
    tagline: 'Oranje · Fútbol total',
    realPlayers: [
      ['Joshua Allen', 1, 1], ['Luke Rogers', 4, 4], ['Jamie Cooper', 3, 2], ['Thomas Wright', 22, 2], ['Elliot Adams', 5, 2],
      ['Ethan Brooks', 21, 4], ['Dylan Morgan', 14, 3], ['Caleb Roberts', 7, 3],
      ['Jacob Collins', 11, 3], ['Adam Walker', 10, 2], ['Jacob Campbell', 18, 2],
      ['Dylan Anderson', 13, 0], ['Dylan Edwards', 15, 2], ['Mason Johnson', 12, 2], ['Ben Smith', 8, 2],
      ['Caleb Scott', 20, 2], ['Thomas Thompson', 19, 1], ['Henry Richardson', 9, 1],
    ],
  },
  {
    id: 'nt-bel', name: 'Bélgica', short: 'BEL', country: 'Bélgica', flag: '🇧🇪', confed: 'UEFA',
    stadium: 'King Baudouin Stadium · Bruselas', altitudeM: 60, flavor: 'fr',
    att: 85, mid: 86, def: 83,
    home: kit('#991b1b', '#facc15', 'solid', '#0f172a', '#991b1b', '#facc15'),
    away: kit('#38bdf8', '#78350f', 'solid', '#78350f', '#f8fafc', '#78350f'),
    crest: { shape: 'diamond', emblem: 'crown', mono: 'BE' },
    style: { formation: '4-2-3-1', mentality: 0, width: 0.7, depth: 0.62, pressing: 0.72, tempo: 0.76, line: 0.58 },
    tagline: 'Diables Rouges · Pegada europea',
    realPlayers: [
      ['Samir Morel', 1, 1], ['Thomas Legrand', 4, 1], ['Damien Perrin', 5, 1], ['Paul Roux', 21, 1], ['Mathis Fournier', 3, 1],
      ['Karim Roussel', 24, 2], ['Dylan Bernard', 8, 2], ['Théo Guerin', 7, 5],
      ['Sofiane Lefevre', 22, 3], ['Théo Henry', 10, 3], ['Yanis Martin', 9, 2],
      ['Maxime Mathieu', 13, 0], ['Nabil Clement', 2, 1], ['Sofiane Blanc', 14, 1], ['Léo Andre', 18, 0],
      ['Samir Leroy', 17, 2], ['Alexandre Girard', 19, 1], ['Noah Nicolas', 20, 2],
    ],
  },
  {
    id: 'nt-cro', name: 'Croacia', short: 'CRO', country: 'Croacia', flag: '🇭🇷', confed: 'UEFA',
    stadium: 'Stadion Maksimir · Zagreb', altitudeM: 122, flavor: 'en',
    att: 82, mid: 87, def: 83,
    home: kit('#f8fafc', '#dc2626', 'halves', '#f8fafc', '#2563eb', '#1e3a8a'),
    away: kit('#1e3a8a', '#38bdf8', 'band', '#1e3a8a', '#1e3a8a', '#f8fafc'),
    crest: { shape: 'shield', emblem: 'cross', mono: 'HR' },
    style: { formation: '4-3-3', mentality: 0, width: 0.66, depth: 0.62, pressing: 0.74, tempo: 0.74, line: 0.56 },
    tagline: 'Vatreni · Maestría en el mediocampo',
    realPlayers: [
      ['Charlie Lewis', 1, 2], ['Oscar Morris', 4, 4], ['Henry Clark', 6, 1], ['Cole Rogers', 19, 1], ['Ben Anderson', 2, 1],
      ['Joshua Nelson', 10, 4], ['Jack Adams', 8, 3], ['Kieran Collins', 11, 2],
      ['Jordan Campbell', 9, 2], ['Oliver Miller', 14, 2], ['Lewis Richardson', 7, 2],
      ['Elliot Davis', 23, 0], ['Dylan Parker', 3, 0], ['Reece Jones', 5, 0], ['Jordan Reed', 15, 1],
      ['Tyler Hill', 25, 1], ['Callum King', 16, 1], ['James Bell', 17, 1],
    ],
  },
  {
    id: 'nt-sui', name: 'Suiza', short: 'SUI', country: 'Suiza', flag: '🇨🇭', confed: 'UEFA',
    stadium: 'St. Jakob-Park · Basilea', altitudeM: 260, flavor: 'de',
    att: 81, mid: 83, def: 83,
    home: kit('#dc2626', '#f8fafc', 'solid', '#f8fafc', '#dc2626', '#f8fafc'),
    away: kit('#f8fafc', '#dc2626', 'solid', '#dc2626', '#f8fafc', '#dc2626'),
    crest: { shape: 'shield', emblem: 'cross', mono: 'CH' },
    style: { formation: '3-4-2-1', mentality: 0, width: 0.65, depth: 0.6, pressing: 0.76, tempo: 0.74, line: 0.56 },
    tagline: 'Nati · Disciplina alpina',
    realPlayers: [
      ['Lennard Peters', 1, 2], ['Matthias Herrmann', 5, 3], ['David Mayer', 22, 2], ['Noah Schneider', 13, 1], ['Kilian Schubert', 3, 1],
      ['Hannes Kaiser', 10, 4], ['Christian Klein', 8, 2], ['Luca Schröder', 20, 1],
      ['Konstantin Schulze', 19, 2], ['Erik Fuchs', 7, 2], ['Jonas Braun', 17, 1],
      ['Fabian Becker', 12, 2], ['Stefan Hartmann', 4, 1], ['Niklas Zimmermann', 2, 0], ['Simon Krüger', 6, 1],
      ['Marius Krause', 26, 1], ['Marius Koch', 9, 1], ['Elias König', 25, 1],
    ],
  },
];

// Selecciones intercontinentales para Repechaje del 7° CONMEBOL e invitado del Mundial.
const PLAYOFF_DEFS = [
  {
    id: 'nt-mex', name: 'México', short: 'MEX', country: 'México', flag: '🇲🇽', confed: 'CONCACAF',
    stadium: 'Estadio Azteca · Ciudad de México', altitudeM: 2200, flavor: 'es',
    att: 79, mid: 80, def: 79,
    home: kit('#15803d', '#f8fafc', 'band', '#f8fafc', '#dc2626', '#f8fafc'),
    away: kit('#f8fafc', '#15803d', 'solid', '#15803d', '#f8fafc', '#15803d'),
    crest: { shape: 'shield', emblem: 'wings', mono: 'MX' },
    style: { formation: '4-3-3', mentality: 0, width: 0.68, depth: 0.6, pressing: 0.74, tempo: 0.75, line: 0.56 },
    tagline: 'El Tri · Orgullo del Azteca',
    realPlayers: [
      ['Hernán Bustos', 13, 1], ['Emiliano Godoy', 3, 1], ['Ramiro Galindo', 5, 1], ['Martín Delgado', 19, 0], ['Iker Quintero', 23, 0],
      ['Milo Salazar', 4, 3], ['Diego Ramírez', 24, 1], ['Álvaro Herrera', 17, 1],
      ['Adrián Guerrero', 22, 2], ['Adrián Guzmán', 11, 2], ['Milo Bravo', 9, 1],
    ],
  },
  {
    id: 'nt-jpn', name: 'Japón', short: 'JPN', country: 'Japón', flag: '🇯🇵', confed: 'AFC',
    stadium: 'Saitama Stadium · Tokio', altitudeM: 20, flavor: 'en',
    att: 81, mid: 82, def: 80,
    home: kit('#1d4ed8', '#f8fafc', 'solid', '#1e3a8a', '#1d4ed8', '#f8fafc'),
    away: kit('#f8fafc', '#ef4444', 'solid', '#1e3a8a', '#f8fafc', '#1e3a8a'),
    crest: { shape: 'shield', emblem: 'wings', mono: 'JP' },
    style: { formation: '4-2-3-1', mentality: 1, width: 0.72, depth: 0.66, pressing: 0.84, tempo: 0.84, line: 0.62 },
    tagline: 'Samurai Blue · Velocidad y técnica',
    realPlayers: [
      ['Oscar Ward', 23, 1], ['Jake Roberts', 16, 2], ['James Green', 4, 1], ['Elliot Campbell', 21, 1], ['Marcus Howard', 2, 1],
      ['Rory Evans', 6, 2], ['Jack Wright', 20, 3], ['Lewis Johnson', 5, 1],
      ['Noah Hall', 7, 3], ['William Moore', 9, 1], ['Lewis Cook', 8, 2],
    ],
  },
  {
    id: 'nt-mar', name: 'Marruecos', short: 'MAR', country: 'Marruecos', flag: '🇲🇦', confed: 'CAF',
    stadium: 'Stade Mohammed V · Casablanca', altitudeM: 30, flavor: 'fr',
    att: 82, mid: 83, def: 84,
    home: kit('#dc2626', '#15803d', 'solid', '#15803d', '#dc2626', '#f8fafc'),
    away: kit('#f8fafc', '#15803d', 'band', '#f8fafc', '#f8fafc', '#dc2626'),
    crest: { shape: 'shield', emblem: 'star', mono: 'MA' },
    style: { formation: '4-1-4-1', mentality: 0, width: 0.68, depth: 0.6, pressing: 0.8, tempo: 0.78, line: 0.56 },
    tagline: 'Leones del Atlas · Muro y contra',
    realPlayers: [
      ['Mathis Masson', 1, 3], ['Noah Fontaine', 2, 4], ['Antoine Girard', 5, 2], ['Antoine Muller', 6, 1], ['Dylan Garnier', 3, 2],
      ['Arthur Faure', 4, 2], ['Sacha Francois', 8, 1], ['Benoît Roussel', 10, 3],
      ['Samir Martin', 7, 2], ['Adrien Chevalier', 19, 2], ['Romain Guerin', 9, 1],
    ],
  },
  {
    id: 'nt-usa', name: 'Estados Unidos', short: 'USA', country: 'Estados Unidos', flag: '🇺🇸', confed: 'CONCACAF',
    stadium: 'MetLife Stadium · Nueva York', altitudeM: 10, flavor: 'en',
    att: 80, mid: 81, def: 79,
    home: kit('#f8fafc', '#1e3a8a', 'band', '#1e3a8a', '#f8fafc', '#dc2626'),
    away: kit('#1e3a8a', '#dc2626', 'solid', '#1e3a8a', '#dc2626', '#f8fafc'),
    crest: { shape: 'shield', emblem: 'stars', mono: 'US' },
    style: { formation: '4-3-3', mentality: 0, width: 0.7, depth: 0.64, pressing: 0.78, tempo: 0.78, line: 0.58 },
    tagline: 'USMNT · Potencia física',
    realPlayers: [
      ['Alfie Brown', 1, 1], ['Sam Davis', 3, 1], ['Jack Morris', 5, 2], ['Declan Harris', 2, 1], ['Reece Allen', 13, 0],
      ['Callum Cox', 4, 2], ['Archie Wilson', 8, 2], ['Callum Stewart', 7, 1],
      ['Lewis Ward', 10, 3], ['Joshua Edwards', 20, 1], ['Owen Thompson', 21, 1],
    ],
  },
];

export const CONMEBOL_NATIONS = CONMEBOL_DEFS.map(buildNation);
export const UEFA_NATIONS = UEFA_DEFS.map(buildNation);
export const PLAYOFF_NATIONS = PLAYOFF_DEFS.map(buildNation);
export const ALL_NATIONAL_TEAMS = [...CONMEBOL_NATIONS, ...UEFA_NATIONS, ...PLAYOFF_NATIONS];

const norm = (s) => String(s || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim();

export function getNationalTeam(idOrName) {
  if (!idOrName) return CONMEBOL_NATIONS[0];
  const byId = ALL_NATIONAL_TEAMS.find((t) => t.id === idOrName);
  if (byId) return byId;
  const n = norm(idOrName);
  return ALL_NATIONAL_TEAMS.find((t) => norm(t.country) === n || norm(t.name) === n || norm(t.short) === n)
    || CONMEBOL_NATIONS[0];
}

export function getNationalTeamByCountry(country) {
  const n = norm(country);
  return CONMEBOL_NATIONS.find((t) => norm(t.country) === n)
    || ALL_NATIONAL_TEAMS.find((t) => norm(t.country) === n)
    || CONMEBOL_NATIONS[0];
}

export function isNationalTeamId(id) {
  return typeof id === 'string' && id.startsWith('nt-');
}
