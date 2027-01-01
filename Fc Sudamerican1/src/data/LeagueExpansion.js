// Expansión determinista de ligas para garantizar exactamente 20 clubes por división
// (Primera y Segunda en Sudamérica y Europa) con equipos, estadios y jugadores genéricos.

import { hashString, RNG } from '../core/MathUtils.js';

export const TARGET_TEAMS_PER_LEAGUE = 20;

const CITIES_BY_LEAGUE = {
  arg: ['Córdoba', 'Mendoza', 'Rosario', 'Salta', 'Tucumán', 'Mar del Plata', 'Santa Fe', 'Neuquén', 'Bahía Blanca', 'Corrientes', 'Paraná', 'Posadas', 'San Juan', 'Resistencia', 'Quilmes', 'Lanús'],
  bra: ['Curitiba', 'Recife', 'Salvador', 'Fortaleza', 'Manaos', 'Goiânia', 'Belém', 'Campinas', 'Santos', 'Florianópolis', 'Natal', 'Vitória', 'Maceió', 'Cuiabá', 'Ribeirão'],
  uru: ['Salto', 'Paysandú', 'Maldonado', 'Rivera', 'Colonia', 'Tacuarembó', 'Melo', 'Durazno', 'Canelones', 'Rocha', 'Florida', 'San José', 'Mercedes', 'Artigas', 'Treinta y Tres'],
  col: ['Barranquilla', 'Cali', 'Bucaramanga', 'Cartagena', 'Pereira', 'Manizales', 'Cúcuta', 'Ibagué', 'Santa Marta', 'Pasto', 'Montería', 'Neiva', 'Villavicencio', 'Armenia', 'Tunja'],
  chi: ['Concepción', 'Valparaíso', 'Antofagasta', 'Temuco', 'La Serena', 'Rancagua', 'Talca', 'Iquique', 'Puerto Montt', 'Chillán', 'Arica', 'Copiapó', 'Valdivia', 'Osorno', 'Curicó'],
  per: ['Arequipa', 'Trujillo', 'Cusco', 'Chiclayo', 'Piura', 'Iquitos', 'Huancayo', 'Tacna', 'Pucallpa', 'Ica', 'Cajamarca', 'Ayacucho', 'Juliaca', 'Sullana', 'Tumbes'],
  ecu: ['Cuenca', 'Manta', 'Ambato', 'Machala', 'Portoviejo', 'Loja', 'Riobamba', 'Ibarra', 'Esmeraldas', 'Quevedo', 'Latacunga', 'Milagro', 'Tulcán', 'Babahoyo', 'Santo Domingo'],
  par: ['Ciudad del Este', 'Encarnación', 'Luque', 'San Lorenzo', 'Capiatá', 'Villarrica', 'Concepción', 'Coronel Oviedo', 'Lambaré', 'Pedro Juan', 'Pilar', 'Caacupé', 'Itauguá', 'Fernando', 'Ñemby'],
  bol: ['Santa Cruz', 'Cochabamba', 'Sucre', 'Oruro', 'Potosí', 'Tarija', 'Trinidad', 'Cobija', 'Montero', 'Quillacollo', 'Sacaba', 'Yacuiba', 'Riberalta', 'Warnes', 'Camiri'],
  ven: ['Maracaibo', 'Valencia', 'Barquisimeto', 'Mérida', 'San Cristóbal', 'Puerto La Cruz', 'Maturín', 'Ciudad Guayana', 'Cumaná', 'Barinas', 'Coro', 'Maracay', 'Cabimas', 'Acarigua', 'Porlamar'],
  eng: ['Bristol', 'Coventry', 'Plymouth', 'Derby', 'Preston', 'Norwich', 'Stoke', 'Hull', 'Swansea', 'Cardiff', 'Reading', 'Oxford', 'Luton', 'Portsmouth', 'Wigan'],
  esp: ['Málaga', 'Zaragoza', 'Oviedo', 'Gijón', 'Granada', 'Almería', 'Tenerife', 'Santander', 'Burgos', 'Elche', 'Albacete', 'Cádiz', 'Cartagena', 'Huesca', 'Eibar'],
  ita: ['Palermo', 'Bari', 'Brescia', 'Pisa', 'Modena', 'Cesena', 'Reggio', 'Perugia', 'Pescara', 'Vicenza', 'Catanzaro', 'Cosenza', 'Mantova', 'Ternana', 'Padova'],
  ger: ['Hamburgo', 'Düsseldorf', 'Hannover', 'Núremberg', 'Kaiserslautern', 'Karlsruhe', 'Magdeburgo', 'Darmstadt', 'Bielefeld', 'Rostock', 'Dresde', 'Braunschweig', 'Paderborn', 'Fürth', 'Münster'],
  fra: ['Burdeos', 'Saint-Étienne', 'Caen', 'Metz', 'Lorient', 'Grenoble', 'Amiens', 'Troyes', 'Dijon', 'Bastia', 'Nancy', 'Guingamp', 'Rodez', 'Annecy', 'Laval'],
};

const PREFIX_BY_FLAVOR = {
  es: ['Atlético', 'Deportivo', 'Unión', 'Sportivo', 'Club', 'Juventud', 'Alianza', 'Racing', 'Huracán', 'Independiente', 'Central', 'Ferro'],
  pt: ['Esporte', 'Atlético', 'Grêmio', 'União', 'Associação', 'Clube', 'Operário', 'Náutico', 'Botafogo', 'Ferroviário', 'Comercial', 'América'],
  en: ['City', 'Town', 'United', 'Athletic', 'Rovers', 'Wanderers', 'County', 'Albion', 'Borough', 'Vale'],
  it: ['Calcio', 'Unione', 'Sportiva', 'Virtus', 'Folgore', 'Aurora', 'Pro', 'Nuova', 'Real', 'Atletico'],
  de: ['SC', 'SV', 'VfL', 'FC', 'Fortuna', 'Eintracht', 'TSV', 'SpVgg', 'Kickers', 'Alemannia'],
  fr: ['AC', 'FC', 'US', 'AS', 'SC', 'Étoile', 'Olympique', 'Stade', 'Racing', 'Entente'],
};

const FLAVOR_BY_BASE = {
  arg: 'es', bra: 'pt', uru: 'es', col: 'es', chi: 'es', per: 'es', ecu: 'es', par: 'es', bol: 'es', ven: 'es',
  eng: 'en', esp: 'es', ita: 'it', ger: 'de', fra: 'fr',
};

const ALTITUDE_BY_BASE = {
  bol: 2900, ecu: 2200, col: 1450, per: 1100, ven: 700, chi: 450, arg: 240, bra: 320, par: 120, uru: 45,
  eng: 60, esp: 420, ita: 180, ger: 210, fra: 140,
};

const PALETTES = [
  ['#1d4ed8', '#f8fafc', 'stripes', '#1e3a8a'],
  ['#dc2626', '#111827', 'halves', '#111827'],
  ['#15803d', '#facc15', 'sash', '#14532d'],
  ['#0f172a', '#38bdf8', 'band', '#0f172a'],
  ['#b91c1c', '#f8fafc', 'solid', '#7f1d1d'],
  ['#6d28d9', '#f8fafc', 'sleeves', '#4c1d95'],
  ['#ea580c', '#0f172a', 'pinstripes', '#0f172a'],
  ['#0284c7', '#fbbf24', 'hoops', '#0369a1'],
  ['#111827', '#eab308', 'stripes', '#111827'],
  ['#047857', '#f8fafc', 'solid', '#064e3b'],
  ['#be123c', '#fde68a', 'band', '#881337'],
  ['#334155', '#e2e8f0', 'halves', '#1e293b'],
  ['#eab308', '#1e3a8a', 'sash', '#1e3a8a'],
  ['#0e7490', '#f8fafc', 'stripes', '#155e75'],
  ['#4338ca', '#facc15', 'solid', '#312e81'],
];

const SHAPES = ['shield', 'round', 'diamond', 'hex', 'pennant'];
const EMBLEMS = ['star', 'crown', 'wings', 'tower', 'bolt', 'wave', 'ball', 'chevrons', 'cross'];
const FORMATIONS = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '4-1-4-1'];

function makeShort(name, existingShorts, idx) {
  const letters = name.toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/).filter(Boolean);
  let cand = '';
  if (letters.length >= 2) {
    cand = (letters[0][0] + letters[1].slice(0, 2)).slice(0, 3);
  } else {
    cand = (letters[0] || 'CLB').slice(0, 3);
  }
  if (!existingShorts.has(cand)) return cand;
  const alt = `${cand.slice(0, 2)}${(idx % 9) + 1}`;
  if (!existingShorts.has(alt)) return alt;
  return `C${String(idx).padStart(2, '0')}`.slice(0, 3);
}

/** Completa cada una de las 30 ligas hasta tener exactamente 20 clubes con plantillas genéricas. */
export function expandAllLeaguesTo20(baseDefs, allLeagues, kitFn) {
  const out = [...baseDefs];
  const existingIds = new Set(out.map((t) => t.id));
  const counts = {};
  for (const t of out) {
    counts[t.leagueId] = (counts[t.leagueId] || 0) + 1;
  }

  for (const lg of allLeagues) {
    if (!lg || lg.id === 'custom') continue;
    const baseKey = lg.id.replace(/2$/, '');
    const tier = lg.tier || (lg.id.endsWith('2') ? 2 : 1);
    const region = lg.region || 'sa';
    const flavor = FLAVOR_BY_BASE[baseKey] || 'es';
    const cities = CITIES_BY_LEAGUE[baseKey] || CITIES_BY_LEAGUE.arg;
    const prefixes = PREFIX_BY_FLAVOR[flavor] || PREFIX_BY_FLAVOR.es;
    const existingShorts = new Set(out.filter((t) => t.leagueId === lg.id).map((t) => t.short));
    let cur = counts[lg.id] || 0;
    let slot = 0;

    // Media base acorde a la región y división
    const baseOvr = region === 'eu'
      ? (tier === 1 ? 76 : 69)
      : (baseKey === 'bra' || baseKey === 'arg'
        ? (tier === 1 ? 73 : 66)
        : (tier === 1 ? 69 : 62));

    while (cur < TARGET_TEAMS_PER_LEAGUE) {
      slot += 1;
      const rng = new RNG(hashString(`exp:${lg.id}:${slot}`));
      const city = cities[(slot - 1) % cities.length];
      const prefix = prefixes[(slot * 3 + (tier === 2 ? 2 : 0)) % prefixes.length];
      const isSuffixFlavor = flavor === 'en';
      const name = isSuffixFlavor
        ? `${city}${tier === 2 ? ' FC' : ''} ${prefix}`.slice(0, 26).trim()
        : `${prefix} ${city}${tier === 2 ? ' B' : ''}`.slice(0, 26).trim();

      let id = `${lg.id}-gen-${String(slot).padStart(2, '0')}`;
      while (existingIds.has(id)) {
        slot += 1;
        id = `${lg.id}-gen-${String(slot).padStart(2, '0')}`;
      }
      existingIds.add(id);

      const short = makeShort(name, existingShorts, slot);
      existingShorts.add(short);

      const [shirt, accent, pattern, shorts] = PALETTES[(slot + (tier === 2 ? 5 : 0)) % PALETTES.length];
      const numCol = ['#f8fafc', '#fde68a', '#e2e8f0', '#eab308'].includes(shirt.toLowerCase()) ? '#111827' : '#f8fafc';
      const awayShirt = accent.toLowerCase() === shirt.toLowerCase() ? '#f8fafc' : accent;
      const awayNum = ['#f8fafc', '#fde68a', '#e2e8f0', '#eab308'].includes(awayShirt.toLowerCase()) ? '#111827' : '#f8fafc';

      const spread = rng.int(-3, 4);
      const att = Math.max(58, Math.min(86, baseOvr + spread + rng.int(-2, 2)));
      const mid = Math.max(58, Math.min(86, baseOvr + spread + rng.int(-2, 2)));
      const def = Math.max(58, Math.min(86, baseOvr + spread + rng.int(-2, 2)));
      const baseAlt = ALTITUDE_BY_BASE[baseKey] || 150;
      const altitudeM = Math.max(10, Math.round(baseAlt * rng.range(0.35, 1.1)));

      out.push({
        id,
        name,
        short,
        country: lg.country,
        league: lg.name,
        leagueId: lg.id,
        region,
        tier,
        parentLeagueId: lg.parentLeagueId || null,
        stadium: `Estadio ${city}`,
        altitudeM,
        flavor,
        att,
        mid,
        def,
        isGeneric: true,
        home: kitFn(shirt, accent, pattern, shorts, shirt, numCol),
        away: kitFn(awayShirt, shirt, pattern === 'solid' ? 'band' : 'solid', awayShirt, awayShirt, awayNum),
        crest: {
          shape: SHAPES[rng.int(0, SHAPES.length - 1)],
          emblem: EMBLEMS[rng.int(0, EMBLEMS.length - 1)],
          mono: short.slice(0, 2),
        },
        style: {
          formation: FORMATIONS[rng.int(0, FORMATIONS.length - 1)],
          mentality: rng.int(-1, 1),
          width: Math.round(rng.range(0.45, 0.72) * 100) / 100,
          depth: Math.round(rng.range(0.42, 0.68) * 100) / 100,
          pressing: Math.round(rng.range(0.42, 0.74) * 100) / 100,
          tempo: Math.round(rng.range(0.48, 0.76) * 100) / 100,
          line: Math.round(rng.range(0.44, 0.66) * 100) / 100,
        },
        tagline: `Club ${tier === 2 ? 'de ascenso' : 'oficial'} de ${lg.country}`,
        realPlayers: [],
      });
      cur += 1;
    }
  }
  return out;
}
