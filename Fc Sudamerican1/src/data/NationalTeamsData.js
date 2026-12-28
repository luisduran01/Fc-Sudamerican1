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
      ['Emiliano Martínez', 23, 3], ['Cristian Romero', 13, 3], ['Nicolás Otamendi', 19, 1], ['Nicolás Tagliafico', 3, 1], ['Nahuel Molina', 26, 2],
      ['Rodrigo De Paul', 7, 3], ['Enzo Fernández', 24, 3], ['Alexis Mac Allister', 20, 3],
      ['Lionel Messi', 10, 5], ['Julián Álvarez', 9, 3], ['Lautaro Martínez', 22, 4],
      ['Gerónimo Rulli', 1, 0], ['Lisandro Martínez', 25, 2], ['Gonzalo Montiel', 4, 1], ['Leandro Paredes', 5, 1],
      ['Giovani Lo Celso', 16, 1], ['Alejandro Garnacho', 17, 2], ['Nicolás González', 15, 1],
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
      ['Alisson Becker', 1, 3], ['Marquinhos', 4, 2], ['Éder Militão', 3, 3], ['Gabriel Magalhães', 14, 2], ['Danilo', 2, 1],
      ['Bruno Guimarães', 5, 2], ['Lucas Paquetá', 8, 2], ['Douglas Luiz', 18, 1],
      ['Vinícius Júnior', 7, 5], ['Rodrygo Goes', 10, 3], ['Raphinha', 11, 3],
      ['Ederson', 23, 2], ['Bremer', 15, 1], ['Wendell', 6, 0], ['João Gomes', 17, 1],
      ['Endrick', 9, 2], ['Savinho', 20, 1], ['Gabriel Martinelli', 22, 2],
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
      ['Sergio Rochet', 1, 1], ['Ronald Araújo', 4, 4], ['José María Giménez', 2, 2], ['Mathías Olivera', 16, 1], ['Nahitan Nández', 8, 2],
      ['Manuel Ugarte', 5, 2], ['Federico Valverde', 15, 4], ['Nicolás de la Cruz', 7, 2],
      ['Darwin Núñez', 9, 3], ['Facundo Pellistri', 11, 1], ['Maximiliano Araújo', 20, 2],
      ['Santiago Mele', 23, 0], ['Sebastián Cáceres', 3, 1], ['Matías Viña', 17, 0], ['Rodrigo Bentancur', 6, 2],
      ['Giorgian De Arrascaeta', 10, 2], ['Brian Rodríguez', 21, 0], ['Cristian Olivera', 14, 0],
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
      ['Camilo Vargas', 12, 1], ['Davinson Sánchez', 23, 2], ['Jhon Lucumí', 3, 1], ['Daniel Muñoz', 21, 2], ['Johan Mojica', 17, 1],
      ['Jefferson Lerma', 16, 2], ['Richard Ríos', 6, 2], ['James Rodríguez', 10, 4],
      ['Luis Díaz', 7, 4], ['Jhon Córdoba', 24, 2], ['Jhon Arias', 11, 2],
      ['Álvaro Montero', 1, 0], ['Carlos Cuesta', 2, 0], ['Santiago Arias', 4, 0], ['Kevin Castaño', 5, 0],
      ['Juan Fernando Quintero', 8, 1], ['Rafael Santos Borré', 19, 1], ['Yáser Asprilla', 22, 1],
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
      ['Hernán Galíndez', 1, 0], ['Piero Hincapié', 3, 3], ['Willian Pacho', 6, 3], ['Félix Torres', 2, 1], ['Pervis Estupiñán', 7, 2],
      ['Moisés Caicedo', 23, 4], ['Alan Franco', 21, 1], ['Kendry Páez', 10, 2],
      ['Enner Valencia', 13, 2], ['Jeremy Sarmiento', 16, 1], ['Gonzalo Plata', 19, 1],
      ['Alexander Domínguez', 22, 0], ['Angelo Preciado', 17, 1], ['Joel Ordóñez', 4, 1], ['Carlos Gruezo', 8, 0],
      ['John Yeboah', 14, 0], ['Kevin Rodríguez', 11, 1], ['Ángel Mena', 15, 0],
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
      ['Brayan Cortés', 23, 1], ['Guillermo Maripán', 3, 1], ['Paulo Díaz', 5, 2], ['Gabriel Suazo', 2, 1], ['Mauricio Isla', 4, 0],
      ['Erick Pulgar', 13, 2], ['Rodrigo Echeverría', 18, 1], ['Arturo Vidal', 8, 1],
      ['Alexis Sánchez', 10, 3], ['Eduardo Vargas', 11, 1], ['Ben Brereton', 22, 1],
      ['Gabriel Arias', 1, 0], ['Igor Lichnovsky', 16, 0], ['Thomas Galdames', 6, 0], ['Marcelino Núñez', 7, 1],
      ['Diego Valdés', 15, 1], ['Darío Osorio', 9, 1], ['Víctor Dávila', 21, 0],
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
      ['Roberto Fernández', 12, 0], ['Gustavo Gómez', 15, 3], ['Omar Alderete', 3, 2], ['Junior Alonso', 6, 1], ['Juan Cáceres', 4, 0],
      ['Andrés Cubas', 14, 2], ['Diego Gómez', 8, 2], ['Mathías Villasanti', 20, 1],
      ['Miguel Almirón', 10, 3], ['Julio Enciso', 19, 2], ['Antonio Sanabria', 9, 2],
      ['Carlos Coronel', 1, 0], ['Fabián Balbuena', 5, 1], ['Blas Riveros', 13, 0], ['Damián Bobadilla', 16, 0],
      ['Ramón Sosa', 21, 1], ['Ángel Romero', 11, 1], ['Alex Arce', 7, 1],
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
      ['Pedro Gallese', 1, 2], ['Carlos Zambrano', 5, 1], ['Alexander Callens', 22, 1], ['Luis Abram', 2, 0], ['Luis Advíncula', 17, 2],
      ['Renato Tapia', 13, 2], ['Sergio Peña', 8, 1], ['Piero Quispe', 10, 1],
      ['Gianluca Lapadula', 9, 2], ['Edison Flores', 20, 1], ['Bryan Reyna', 11, 1],
      ['Carlos Cáceda', 12, 0], ['Miguel Araujo', 15, 0], ['Marcos López', 6, 0], ['Wilder Cartagena', 16, 0],
      ['Yoshimar Yotún', 19, 0], ['André Carrillo', 18, 1], ['Paolo Guerrero', 24, 1],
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
      ['Rafael Romo', 22, 1], ['Yordan Osorio', 3, 1], ['Nahuel Ferraresi', 2, 1], ['Jon Aramburu', 4, 1], ['Miguel Navarro', 15, 0],
      ['Yangel Herrera', 6, 2], ['José Martínez', 13, 1], ['Jefferson Savarino', 7, 1],
      ['Yeferson Soteldo', 10, 3], ['Salomón Rondón', 23, 2], ['Eduard Bello', 14, 1],
      ['Joel Graterol', 1, 0], ['Wilker Ángel', 20, 0], ['Alexander González', 21, 0], ['Tomás Rincón', 8, 0],
      ['Cristian Cásseres', 18, 0], ['Darwin Machís', 11, 1], ['Jhonder Cádiz', 9, 1],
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
      ['Guillermo Viscarra', 23, 1], ['Luis Haquín', 4, 1], ['Marcelo Suárez', 2, 0], ['Diego Medina', 3, 0], ['Roberto Fernández', 17, 1],
      ['Héctor Cuéllar', 14, 0], ['Ramiro Vaca', 10, 2], ['Gabriel Villamíl', 15, 1],
      ['Miguel Terceros', 7, 2], ['Carmelo Algarañaz', 11, 1], ['Lucas Chávez', 20, 0],
      ['Carlos Lampe', 1, 0], ['José Sagredo', 21, 0], ['Yomar Rocha', 6, 0], ['Boris Céspedes', 8, 0],
      ['Robson Matheus', 16, 0], ['Henry Vaca', 9, 0], ['Víctor Ábrego', 18, 0],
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
      ['Unai Simón', 23, 2], ['Dani Carvajal', 2, 3], ['Robin Le Normand', 3, 2], ['Aymeric Laporte', 14, 2], ['Marc Cucurella', 24, 2],
      ['Rodri Hernández', 16, 5], ['Pedri González', 20, 4], ['Fabián Ruiz', 8, 3],
      ['Lamine Yamal', 19, 5], ['Nico Williams', 17, 4], ['Álvaro Morata', 7, 2],
      ['David Raya', 1, 1], ['Pau Cubarsí', 5, 2], ['Alejandro Grimaldo', 12, 2], ['Martín Zubimendi', 18, 2],
      ['Dani Olmo', 10, 3], ['Mikel Oyarzabal', 21, 1], ['Ferran Torres', 11, 1],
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
      ['Mike Maignan', 16, 3], ['Jules Koundé', 5, 3], ['William Saliba', 17, 4], ['Dayot Upamecano', 4, 2], ['Theo Hernández', 22, 3],
      ['Aurélien Tchouaméni', 8, 3], ['Eduardo Camavinga', 6, 3], ['Antoine Griezmann', 7, 3],
      ['Kylian Mbappé', 10, 6], ['Ousmane Dembélé', 11, 3], ['Marcus Thuram', 15, 2],
      ['Brice Samba', 1, 0], ['Ibrahima Konaté', 24, 2], ['Ferland Mendy', 3, 1], ['N\'Golo Kanté', 13, 2],
      ['Warren Zaïre-Emery', 18, 2], ['Bradley Barcola', 25, 2], ['Randal Kolo Muani', 12, 1],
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
      ['Jordan Pickford', 1, 1], ['Kyle Walker', 2, 2], ['John Stones', 5, 3], ['Marc Guéhi', 6, 2], ['Trent Alexander-Arnold', 8, 3],
      ['Declan Rice', 4, 4], ['Jude Bellingham', 10, 5], ['Phil Foden', 11, 4],
      ['Bukayo Saka', 7, 4], ['Harry Kane', 9, 5], ['Cole Palmer', 24, 4],
      ['Aaron Ramsdale', 13, 0], ['Ezri Konsa', 14, 1], ['Luke Shaw', 3, 1], ['Kobbie Mainoo', 26, 2],
      ['Conor Gallagher', 16, 1], ['Anthony Gordon', 18, 2], ['Ollie Watkins', 19, 2],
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
      ['Marc-André ter Stegen', 22, 3], ['Joshua Kimmich', 6, 3], ['Antonio Rüdiger', 2, 4], ['Jonathan Tah', 4, 2], ['Maximilian Mittelstädt', 18, 1],
      ['Robert Andrich', 23, 1], ['Toni Kroos', 8, 4], ['İlkay Gündoğan', 21, 3],
      ['Jamal Musiala', 10, 5], ['Florian Wirtz', 17, 5], ['Kai Havertz', 7, 2],
      ['Manuel Neuer', 1, 2], ['Nico Schlotterbeck', 15, 2], ['David Raum', 3, 1], ['Pascal Groß', 5, 1],
      ['Leroy Sané', 19, 2], ['Serge Gnabry', 20, 1], ['Niclas Füllkrug', 9, 2],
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
      ['Diogo Costa', 22, 3], ['João Cancelo', 20, 3], ['Rúben Dias', 4, 4], ['António Silva', 24, 1], ['Nuno Mendes', 19, 3],
      ['Vitinha', 23, 3], ['Bruno Fernandes', 8, 4], ['Bernardo Silva', 10, 4],
      ['Rafael Leão', 17, 4], ['Cristiano Ronaldo', 7, 4], ['Diogo Jota', 21, 2],
      ['Rui Patrício', 1, 0], ['Gonçalo Inácio', 14, 1], ['Diogo Dalot', 5, 1], ['João Palhinha', 6, 2],
      ['João Neves', 15, 2], ['Pedro Neto', 25, 2], ['Gonçalo Ramos', 9, 2],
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
      ['Gianluigi Donnarumma', 1, 4], ['Alessandro Bastoni', 23, 4], ['Riccardo Calafiori', 5, 2], ['Giovanni Di Lorenzo', 2, 2], ['Federico Dimarco', 3, 3],
      ['Nicolò Barella', 18, 4], ['Sandro Tonali', 8, 3], ['Davide Frattesi', 16, 2],
      ['Federico Chiesa', 14, 3], ['Mateo Retegui', 19, 2], ['Giacomo Raspadori', 10, 1],
      ['Guglielmo Vicario', 12, 1], ['Gianluca Mancini', 17, 1], ['Andrea Cambiaso', 24, 1], ['Manuel Locatelli', 7, 1],
      ['Lorenzo Pellegrini', 11, 2], ['Mattia Zaccagni', 20, 1], ['Moise Kean', 9, 1],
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
      ['Bart Verbruggen', 1, 1], ['Virgil van Dijk', 4, 4], ['Matthijs de Ligt', 3, 2], ['Denzel Dumfries', 22, 2], ['Nathan Aké', 5, 2],
      ['Frenkie de Jong', 21, 4], ['Tijjani Reijnders', 14, 3], ['Xavi Simons', 7, 3],
      ['Cody Gakpo', 11, 3], ['Memphis Depay', 10, 2], ['Donyell Malen', 18, 2],
      ['Mark Flekken', 13, 0], ['Micky van de Ven', 15, 2], ['Jeremie Frimpong', 12, 2], ['Ryan Gravenberch', 8, 2],
      ['Teun Koopmeiners', 20, 2], ['Joshua Zirkzee', 19, 1], ['Wout Weghorst', 9, 1],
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
      ['Koen Casteels', 1, 1], ['Wout Faes', 4, 1], ['Jan Vertonghen', 5, 1], ['Timothy Castagne', 21, 1], ['Arthur Theate', 3, 1],
      ['Amadou Onana', 24, 2], ['Youri Tielemans', 8, 2], ['Kevin De Bruyne', 7, 5],
      ['Jérémy Doku', 22, 3], ['Romelu Lukaku', 10, 3], ['Leandro Trossard', 9, 2],
      ['Matz Sels', 13, 0], ['Zeno Debast', 2, 1], ['Maxim De Cuyper', 14, 1], ['Orel Mangala', 18, 0],
      ['Charles De Ketelaere', 17, 2], ['Johan Bakayoko', 19, 1], ['Loïs Openda', 20, 2],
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
      ['Dominik Livaković', 1, 2], ['Joško Gvardiol', 4, 4], ['Josip Šutalo', 6, 1], ['Borna Sosa', 19, 1], ['Josip Stanišić', 2, 1],
      ['Luka Modrić', 10, 4], ['Mateo Kovačić', 8, 3], ['Marcelo Brozović', 11, 2],
      ['Andrej Kramarić', 9, 2], ['Ivan Perišić', 14, 2], ['Lovro Majer', 7, 2],
      ['Ivica Ivušić', 23, 0], ['Marin Pongračić', 3, 0], ['Martin Erlić', 5, 0], ['Mario Pašalić', 15, 1],
      ['Luka Sučić', 25, 1], ['Ante Budimir', 16, 1], ['Bruno Petković', 17, 1],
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
      ['Gregor Kobel', 1, 2], ['Manuel Akanji', 5, 3], ['Fabian Schär', 22, 2], ['Ricardo Rodríguez', 13, 1], ['Silvan Widmer', 3, 1],
      ['Granit Xhaka', 10, 4], ['Remo Freuler', 8, 2], ['Michel Aebischer', 20, 1],
      ['Dan Ndoye', 19, 2], ['Breel Embolo', 7, 2], ['Ruben Vargas', 17, 1],
      ['Yann Sommer', 12, 2], ['Nico Elvedi', 4, 1], ['Leonidas Stergiou', 2, 0], ['Denis Zakaria', 6, 1],
      ['Fabian Rieder', 26, 1], ['Noah Okafor', 9, 1], ['Zeki Amdouni', 25, 1],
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
      ['Guillermo Ochoa', 13, 1], ['César Montes', 3, 1], ['Johan Vásquez', 5, 1], ['Jorge Sánchez', 19, 0], ['Jesús Gallardo', 23, 0],
      ['Edson Álvarez', 4, 3], ['Luis Chávez', 24, 1], ['Orbelín Pineda', 17, 1],
      ['Hirving Lozano', 22, 2], ['Santiago Giménez', 11, 2], ['Raúl Jiménez', 9, 1],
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
      ['Zion Suzuki', 23, 1], ['Takehiro Tomiyasu', 16, 2], ['Ko Itakura', 4, 1], ['Hiroki Ito', 21, 1], ['Yukinari Sugawara', 2, 1],
      ['Wataru Endo', 6, 2], ['Takefusa Kubo', 20, 3], ['Hidemasa Morita', 5, 1],
      ['Kaoru Mitoma', 7, 3], ['Ayase Ueda', 9, 1], ['Takumi Minamino', 8, 2],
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
      ['Yassine Bounou', 1, 3], ['Achraf Hakimi', 2, 4], ['Nayef Aguerd', 5, 2], ['Romain Saïss', 6, 1], ['Noussair Mazraoui', 3, 2],
      ['Sofyan Amrabat', 4, 2], ['Azzedine Ounahi', 8, 1], ['Brahim Díaz', 10, 3],
      ['Hakim Ziyech', 7, 2], ['Youssef En-Nesyri', 19, 2], ['Soufiane Rahimi', 9, 1],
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
      ['Matt Turner', 1, 1], ['Chris Richards', 3, 1], ['Antonee Robinson', 5, 2], ['Sergiño Dest', 2, 1], ['Tim Ream', 13, 0],
      ['Tyler Adams', 4, 2], ['Weston McKennie', 8, 2], ['Giovanni Reyna', 7, 1],
      ['Christian Pulisic', 10, 3], ['Folarin Balogun', 20, 1], ['Timothy Weah', 21, 1],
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
