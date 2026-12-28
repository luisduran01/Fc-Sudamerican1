// Motor completo de Modo Carrera: Primera y Segunda División con ascenso/descenso,
// Copa Sudamericana, Supercopa, cuerpo técnico contratable, dilemas de vestuario/prensa,
// simulador en vivo minuto a minuto, cesiones/préstamos, preselección, academia juvenil,
// finanzas, patrocinadores e infraestructura.

import {
  TEAMS, FIRST_DIV_TEAMS, getTeam, getLeague, getChildLeague, getParentLeague,
  getLeagueTier, getTeamRegion, teamsByLeague, ATTR_KEYS, LINE_OF,
} from '../data/TeamsData.js';
import { clamp, hashString, RNG } from './MathUtils.js';

export const TRAINING_FOCUSES = [
  { id: 'physical', name: 'FÍSICO Y POTENCIA', attrs: ['resistencia', 'fuerza', 'fisico', 'aceleracion'], fitDelta: -0.05, moraleDelta: 1, desc: 'Mejora resistencia, potencia y aceleración (+riesgo mínimo de cansancio).' },
  { id: 'shooting', name: 'DEFINICIÓN Y REMATE', attrs: ['tiro', 'control', 'fuerza'], fitDelta: -0.03, moraleDelta: 2, desc: 'Afinamiento de disparo, control en el área y pegada.' },
  { id: 'passing', name: 'POSESIÓN Y TOQUE', attrs: ['pase', 'control', 'regate'], fitDelta: -0.02, moraleDelta: 3, desc: 'Rondos tácticos y circulación rápida. Sube la moral del grupo.' },
  { id: 'defense', name: 'SOLIDEZ DEFENSIVA', attrs: ['defensa', 'fisico', 'ritmo'], fitDelta: -0.03, moraleDelta: 1, desc: 'Coberturas, entradas limpias y anticipación de centrales y porteros.' },
  { id: 'recovery', name: 'RECUPERACIÓN ACTIVA', attrs: [], fitDelta: 0.24, moraleDelta: 4, desc: 'Regenera energía (+24%), reduce días de lesión leve y eleva el ánimo.' },
];

export const DEV_PLANS = [
  { id: 'balanced', name: 'Equilibrado', attrs: ['ritmo', 'pase', 'control', 'resistencia'] },
  { id: 'attack', name: 'Finalizador', attrs: ['tiro', 'aceleracion', 'control', 'fuerza'] },
  { id: 'playmaking', name: 'Creador', attrs: ['pase', 'regate', 'control', 'ritmo'] },
  { id: 'defense', name: 'Cerrojo', attrs: ['defensa', 'fisico', 'fuerza', 'resistencia'] },
  { id: 'physical', name: 'Atleta', attrs: ['ritmo', 'aceleracion', 'resistencia', 'fisico'] },
];

export const FACILITY_DEFS = [
  { id: 'training', name: 'Centro de Entrenamiento', baseCost: 3.5, desc: 'Acelera la progresión de atributos en cada sesión y fin de temporada.' },
  { id: 'academy', name: 'Academia Juvenil', baseCost: 3.0, desc: 'Eleva la media inicial y el potencial de los nuevos canteranos.' },
  { id: 'stadium', name: 'Ampliación de Estadio', baseCost: 4.5, desc: 'Aumenta los ingresos de taquilla en cada partido como local (+40%/nv).' },
  { id: 'medical', name: 'Cuerpo Médico', baseCost: 2.8, desc: 'Mejora la recuperación física semanal y reduce la duración de lesiones.' },
];

export const STAFF_DEFS = [
  { id: 'fitness', name: 'Preparador Físico', titles: ['Básico', 'Élite Sudamericana', 'Alto Rendimiento'], baseCost: 1.6, desc: 'Reduce desgaste por partido (+4%/nv de recuperación extra y menos lesiones).' },
  { id: 'coach', name: 'Entrenador Táctico', titles: ['Asistente', 'Estratega Pro', 'Maestro de Campo'], baseCost: 1.8, desc: 'Aumenta la probabilidad de mejora en entrenamientos (+18%/nv) y forma.' },
  { id: 'chiefScout', name: 'Jefe de Ojeadores', titles: ['Regional', 'Red Continental', 'Radar Total'], baseCost: 1.5, desc: 'Descuento del 20%/nv en misiones de ojeo y mejores promesas descubiertas.' },
  { id: 'director', name: 'Director Deportivo', titles: ['Gestor', 'Negociador Hábil', 'Tiburón del Mercado'], baseCost: 2.0, desc: 'Reduce en un 6%/nv el precio pedido en traspasos y mejora la tasa de aceptación.' },
];

export const SPONSORS = [
  { id: 'safe', name: 'Banco Cordillera', fixedPerMatch: 0.45, winBonus: 0.12, goalBonus: 0.0, cleanBonus: 0.0, titleBonus: 2.2, desc: 'Ingreso fijo sólido en cada fecha + premio base por salir campeón.' },
  { id: 'balanced', name: 'Aerolíneas del Sur', fixedPerMatch: 0.28, winBonus: 0.34, goalBonus: 0.04, cleanBonus: 0.14, titleBonus: 3.5, desc: 'Pago equilibrado con fuertes primas por victoria y portería a cero.' },
  { id: 'ambitious', name: 'Energía Andina', fixedPerMatch: 0.15, winBonus: 0.28, goalBonus: 0.16, cleanBonus: 0.08, titleBonus: 5.5, desc: 'Fijo bajo, pero paga fortunas por cada gol anotado y por conquistar el título.' },
];

export const SCOUT_MISSIONS = [
  { id: 'local', name: 'Informe Nacional', cost: 0.35, desc: 'Analiza 8 jugadores destacados con buen precio en las ligas.' },
  { id: 'wonderkids', name: 'Red de Promesas Sub-22', cost: 0.65, desc: 'Encuentra 8 jóvenes menores de 23 años con alto potencial.' },
  { id: 'stars', name: 'Ojeo de Figuras (80+)', cost: 0.9, desc: 'Rastrea 8 cracks sudamericanos de alto rendimiento inmediato.' },
  { id: 'expiring', name: 'Oportunidades de Contrato', cost: 0.45, desc: 'Detecta 8 futbolistas en su último año de contrato o libres.' },
];

export const TACTICAL_VISIONS = [
  { id: 'gegenpress', name: 'Gegenpressing', desc: 'Presión tras pérdida, ritmo alto y transiciones agresivas.', preferred: ['sweeper', 'stopper', 'wingback', 'box2box', 'destroyer', 'inside', 'poacher'] },
  { id: 'tikitaka', name: 'Tiki-Taka', desc: 'Posesión asociativa, circulación limpia y amplitud interior.', preferred: ['sweeper', 'ballplay', 'wingback', 'deepplay', 'playmaker', 'false9', 'inside'] },
  { id: 'counter', name: 'Contraataque Rápido', desc: 'Bloque medio compacto y rupturas verticales al espacio.', preferred: ['trad', 'stopper', 'destroyer', 'box2box', 'winger', 'poacher'] },
  { id: 'wings', name: 'Juego por Bandas', desc: 'Desbordes profundos, centros tensos y presencia aérea en el área.', preferred: ['trad', 'wingback', 'box2box', 'winger', 'target'] },
  { id: 'catenaccio', name: 'Catenaccio Moderno', desc: 'Seguridad defensiva, duelos físicos y máxima eficacia en áreas.', preferred: ['trad', 'stopper', 'ballplay', 'destroyer', 'deepplay', 'target', 'poacher'] },
];

export const PLAYER_ROLES = {
  GK: [
    { id: 'sweeper', name: 'Portero Líbero' },
    { id: 'trad', name: 'Arquero Clásico' },
  ],
  DEF: [
    { id: 'ballplay', name: 'Central con Salida' },
    { id: 'stopper', name: 'Marcador Férreo' },
    { id: 'wingback', name: 'Carrilero Profundo' },
  ],
  MID: [
    { id: 'deepplay', name: 'Organizador' },
    { id: 'box2box', name: 'Todoterreno' },
    { id: 'destroyer', name: 'Pivote Contención' },
    { id: 'playmaker', name: 'Enganche Clásico' },
  ],
  ATT: [
    { id: 'poacher', name: 'Cazagoles' },
    { id: 'false9', name: 'Falso 9' },
    { id: 'winger', name: 'Extremo Puro' },
    { id: 'inside', name: 'Delantero Interior' },
    { id: 'target', name: 'Referente de Área' },
  ],
};

export const LIVE_INSTRUCTIONS = [
  { id: 'balanced', name: 'EQUILIBRIO', attMod: 0, possMod: 0, fatMod: 0, desc: 'Plan táctico base sin desgaste extra.' },
  { id: 'press', name: 'PRESIÓN ALTA', attMod: 0.9, possMod: 3, fatMod: 0.05, desc: '+Recuperación arriba y ritmo ofensivo.' },
  { id: 'counter', name: 'CONTRAGOLPE', attMod: 0.5, possMod: -4, fatMod: -0.02, desc: 'Cede balón y golpea con transiciones.' },
  { id: 'control', name: 'TIKI-TAKA', attMod: 0.2, possMod: 6, fatMod: -0.01, desc: '+Posesión y control del mediocampo.' },
];

export function getRolesForPos(pos) {
  const line = LINE_OF[pos] || 'MID';
  return PLAYER_ROLES[line] || PLAYER_ROLES.MID;
}

export function computeReleaseClause(ovr, value) {
  return Math.round(clamp(value * (ovr >= 82 ? 1.28 : 1.18), 0.4, 90) * 10) / 10;
}

function defaultRoleForPos(pos) {
  if (pos === 'GK') return 'trad';
  if (pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB') return 'wingback';
  if (pos === 'CB') return 'stopper';
  if (pos === 'CDM') return 'destroyer';
  if (pos === 'CAM') return 'playmaker';
  if (pos === 'CM') return 'box2box';
  if (pos === 'LW' || pos === 'RW' || pos === 'LM' || pos === 'RM') return 'winger';
  return 'poacher';
}

const OVR_WEIGHTS = {
  CB: { defensa: 0.36, fisico: 0.16, fuerza: 0.16, ritmo: 0.1, pase: 0.1, control: 0.06, resistencia: 0.06 },
  FB: { defensa: 0.26, ritmo: 0.2, resistencia: 0.14, pase: 0.14, regate: 0.1, control: 0.08, aceleracion: 0.08 },
  CDM: { defensa: 0.28, pase: 0.22, fisico: 0.14, control: 0.12, resistencia: 0.12, fuerza: 0.12 },
  CM: { pase: 0.3, control: 0.2, regate: 0.14, resistencia: 0.12, tiro: 0.1, defensa: 0.08, ritmo: 0.06 },
  CAM: { pase: 0.28, regate: 0.22, control: 0.2, tiro: 0.16, aceleracion: 0.08, ritmo: 0.06 },
  W: { ritmo: 0.24, regate: 0.24, aceleracion: 0.14, control: 0.12, pase: 0.12, tiro: 0.14 },
  ST: { tiro: 0.34, control: 0.14, regate: 0.12, ritmo: 0.14, fisico: 0.1, fuerza: 0.08, aceleracion: 0.08 },
};
const WEIGHT_OF = { CB: 'CB', LB: 'FB', RB: 'FB', LWB: 'FB', RWB: 'FB', CDM: 'CDM', CM: 'CM', CAM: 'CAM', LW: 'W', RW: 'W', LM: 'W', RM: 'W', ST: 'ST' };

const YOUTH_NAMES = {
  es: {
    first: ['Mateo', 'Thiago', 'Benjamín', 'Joaquín', 'Valentín', 'Bautista', 'Tomás', 'Santino', 'Lucas', 'Gael', 'Bruno', 'Lautaro', 'Franco', 'Camilo'],
    last: ['Rojas', 'Paredes', 'Vega', 'Castillo', 'Mendoza', 'Salazar', 'Cáceres', 'Gutiérrez', 'Figueroa', 'Araya', 'Valdivia', 'Escobar', 'Bustos', 'Morales'],
  },
  pt: {
    first: ['Gabriel', 'Lucas', 'Matheus', 'Rafael', 'Caio', 'Pedro', 'Enzo', 'Vitor', 'Guilherme', 'Igor', 'Vinícius', 'Arthur'],
    last: ['Oliveira', 'Santos', 'Pereira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Carvalho', 'Ferreira', 'Ribeiro', 'Teixeira', 'Moura'],
  },
};
const SKINS = ['#f2c9a6', '#e6b38c', '#d19a73', '#b77c55', '#8f5a3a', '#6b4129', '#f5d3b5'];
const HAIRS = ['#1b1512', '#2d2018', '#4a3020', '#6e4a2a', '#b08a4e', '#111111'];
const POS_LIST = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];

export function computePlayerOvr(p) {
  if (p.pos === 'GK') {
    return Math.round(clamp(p.attrs.porteria || p.ovr || 70, 45, 99));
  }
  const w = OVR_WEIGHTS[WEIGHT_OF[p.pos] || 'CM'];
  let s = 0;
  for (const k in w) s += (p.attrs[k] || 60) * w[k];
  return Math.round(clamp(s, 45, 99));
}

export function calcMarketValue(ovr, age, pot) {
  const base = Math.pow(Math.max(1, ovr - 56), 1.62) * 0.085;
  const ageFactor = age <= 21 ? 1.32 : age <= 25 ? 1.15 : age <= 29 ? 1.0 : age <= 32 ? 0.68 : 0.42;
  const potFactor = pot > ovr ? 1 + (pot - ovr) * 0.025 : 1;
  return Math.round(clamp(base * ageFactor * potFactor, 0.25, 65) * 10) / 10;
}

export function calcWeeklyWage(ovr, age) {
  const w = Math.pow(Math.max(1, ovr - 55), 1.45) * 0.85 * (age >= 30 ? 0.9 : 1);
  return Math.round(clamp(w, 4, 180));
}

function enrichPlayer(raw, clubId, rng) {
  const pot = clamp(raw.ovr + (raw.age <= 21 ? rng.int(7, 15) : raw.age <= 25 ? rng.int(3, 8) : raw.age <= 28 ? rng.int(0, 3) : 0), raw.ovr, 95);
  return {
    id: raw.id,
    name: raw.name,
    short: raw.short,
    initial: raw.initial,
    number: raw.number,
    pos: raw.pos,
    age: raw.age,
    attrs: { ...raw.attrs },
    ovr: raw.ovr,
    pot,
    skin: raw.skin,
    hair: raw.hair,
    hairStyle: raw.hairStyle,
    height: raw.height,
    clubId,
    value: calcMarketValue(raw.ovr, raw.age, pot),
    clause: computeReleaseClause(raw.ovr, calcMarketValue(raw.ovr, raw.age, pot)),
    wage: calcWeeklyWage(raw.ovr, raw.age),
    contract: rng.int(1, 4),
    morale: rng.int(70, 86),
    fitness: 1.0,
    form: 0,
    injured: 0,
    suspended: 0,
    yellowAcc: 0,
    listed: false,
    onLoanFrom: null,
    lineupPref: 'auto', // 'auto' | 'starter' | 'bench'
    roleFocus: defaultRoleForPos(raw.pos),
    devPlan: raw.pos === 'GK' ? 'defense' : (LINE_OF[raw.pos] === 'ATT' ? 'attack' : LINE_OF[raw.pos] === 'DEF' ? 'defense' : 'balanced'),
    stats: { apps: 0, goals: 0, assists: 0, cleanSheets: 0, saves: 0, yellow: 0, red: 0, mvp: 0 },
  };
}

function makeGeneratedPlayer(id, flavor, pos, ovrTarget, age, rng, clubId = null) {
  const bank = YOUTH_NAMES[flavor === 'pt' ? 'pt' : 'es'];
  const first = rng.pick(bank.first);
  const last = rng.pick(bank.last);
  const attrs = {};
  const bias = {
    GK: { ritmo: -24, aceleracion: -20, tiro: -40, pase: -12, regate: -32, defensa: -35, fisico: 2, resistencia: -8, control: -20, fuerza: 4 },
    CB: { ritmo: -7, aceleracion: -9, tiro: -25, pase: -8, regate: -16, defensa: 6, fisico: 5, resistencia: -2, control: -8, fuerza: 6 },
    LB: { ritmo: 4, aceleracion: 4, tiro: -18, pase: -2, regate: -4, defensa: 1, fisico: -2, resistencia: 5, control: -4, fuerza: -3 },
    RB: { ritmo: 4, aceleracion: 4, tiro: -18, pase: -2, regate: -4, defensa: 1, fisico: -2, resistencia: 5, control: -4, fuerza: -3 },
    CDM: { ritmo: -4, aceleracion: -4, tiro: -12, pase: 3, regate: -4, defensa: 4, fisico: 4, resistencia: 5, control: 1, fuerza: 4 },
    CM: { ritmo: -2, aceleracion: -1, tiro: -6, pase: 6, regate: 2, defensa: -8, fisico: 0, resistencia: 6, control: 5, fuerza: -2 },
    CAM: { ritmo: 1, aceleracion: 3, tiro: 1, pase: 7, regate: 7, defensa: -26, fisico: -5, resistencia: 0, control: 6, fuerza: -8 },
    LW: { ritmo: 7, aceleracion: 7, tiro: 0, pase: 1, regate: 7, defensa: -28, fisico: -5, resistencia: 2, control: 4, fuerza: -10 },
    RW: { ritmo: 7, aceleracion: 7, tiro: 0, pase: 1, regate: 7, defensa: -28, fisico: -5, resistencia: 2, control: 4, fuerza: -10 },
    ST: { ritmo: 3, aceleracion: 3, tiro: 7, pase: -6, regate: 2, defensa: -36, fisico: 3, resistencia: -1, control: 2, fuerza: 4 },
  }[pos] || {};

  for (const k of ATTR_KEYS) {
    attrs[k] = Math.round(clamp(ovrTarget + (bias[k] || 0) + rng.range(-3.5, 3.5), 32, 97));
  }
  if (pos === 'GK') attrs.porteria = Math.round(clamp(ovrTarget + rng.range(-1, 2), 48, 96));
  const raw = {
    id,
    name: `${first} ${last}`,
    short: last,
    initial: `${first[0]}. ${last}`,
    number: rng.int(19, 45),
    pos,
    age,
    attrs,
    ovr: 70,
    skin: rng.pick(SKINS),
    hair: rng.pick(HAIRS),
    hairStyle: rng.int(0, 3),
    height: rng.range(0.94, 1.05) + (pos === 'GK' || pos === 'CB' ? 0.03 : 0),
  };
  raw.ovr = computePlayerOvr(raw);
  return enrichPlayer(raw, clubId, rng);
}

function recalcClubRatings(club) {
  const avail = club.squad.slice().sort((a, b) => b.ovr - a.ovr);
  const byLine = { ATT: [], MID: [], DEF: [], GK: [] };
  for (const p of avail) byLine[LINE_OF[p.pos] || 'MID'].push(p.ovr);
  const avg = (arr, fallback) => arr.length ? Math.round(arr.slice(0, 4).reduce((s, x) => s + x, 0) / Math.min(4, arr.length)) : fallback;
  club.att = avg(byLine.ATT, club.att || 75);
  club.mid = avg(byLine.MID, club.mid || 75);
  club.def = avg([...byLine.DEF, ...byLine.GK], club.def || 75);
  club.ovr = Math.round((club.att + club.mid + club.def) / 3);
}

function buildRoundRobin(teamIds, rng) {
  const list = teamIds.slice();
  for (let i = list.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  if (list.length < 2) return [];
  if (list.length % 2 === 1) list.push(null); // descanso (bye) para ligas impares
  const n = list.length;
  const rounds = [];
  const rot = list.slice(1);
  const firstLegCount = n - 1;
  for (let r = 0; r < firstLegCount; r++) {
    const round = [];
    const cur = [list[0], ...rot];
    for (let i = 0; i < n / 2; i++) {
      const a = cur[i], b = cur[n - 1 - i];
      if (!a || !b) continue;
      const flip = (r + i) % 2 === 1;
      round.push({ a: flip ? b : a, b: flip ? a : b, sa: null, sb: null, played: false, scorers: [] });
    }
    rounds.push(round);
    rot.unshift(rot.pop());
  }
  // Si la liga tiene pocos clubes (<= 8 equipos reales), jugar ida y vuelta
  if (teamIds.length <= 8) {
    const returnLegs = rounds.map((rnd) =>
      rnd.map((m) => ({ a: m.b, b: m.a, sa: null, sb: null, played: false, scorers: [] }))
    );
    return [...rounds, ...returnLegs];
  }
  return rounds;
}

function buildCupBracket(participantIds, rng) {
  const pool = participantIds.slice(0, 8);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return {
    round: 0,
    championId: null,
    rounds: [
      [
        { a: pool[0], b: pool[1], sa: null, sb: null, pen: null, winner: null },
        { a: pool[2], b: pool[3], sa: null, sb: null, pen: null, winner: null },
        { a: pool[4], b: pool[5], sa: null, sb: null, pen: null, winner: null },
        { a: pool[6], b: pool[7], sa: null, sb: null, pen: null, winner: null },
      ],
      [
        { a: null, b: null, sa: null, sb: null, pen: null, winner: null },
        { a: null, b: null, sa: null, sb: null, pen: null, winner: null },
      ],
      [
        { a: null, b: null, sa: null, sb: null, pen: null, winner: null },
      ],
    ],
  };
}

function buildSecondDivisionFromClubs(clubs, leagueIds, chosenId) {
  const pool = Object.values(clubs)
    .filter((c) => !leagueIds.includes(c.id))
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 12)
    .map((c) => c.id);
  if (chosenId && !leagueIds.includes(chosenId) && !pool.includes(chosenId)) {
    pool[pool.length - 1] = chosenId;
  }
  return pool;
}

function getRegionalCupMeta(region, cupType = 'top') {
  if (region === 'eu') {
    return cupType === 'sub'
      ? { id: 'europa_league', name: 'Europa League', shortName: 'UEL', superName: 'Supercopa de Europa' }
      : { id: 'champions', name: 'Champions League', shortName: 'UCL', superName: 'Supercopa de Europa' };
  }
  return cupType === 'sub'
    ? { id: 'sudamericana', name: 'Copa Sudamericana', shortName: 'SUD', superName: 'Recopa Sudamericana' }
    : { id: 'libertadores', name: 'Copa Libertadores', shortName: 'LIB', superName: 'Recopa Sudamericana' };
}

function buildRegionalCupParticipants(career, userCupType) {
  const region = career.region || getTeamRegion(career.clubId);
  const myClub = getTeam(career.clubId);
  const myCountry = myClub?.country;
  // Rivales internacionales: SOLO Primera División de la MISMA REGIÓN (SA vs SA, EU vs EU) y OTROS países
  const otherCountries = FIRST_DIV_TEAMS
    .filter((t) => getTeamRegion(t) === region && t.country !== myCountry && career.clubs[t.id])
    .sort((a, b) => (career.clubs[b.id]?.ovr || b.ovr) - (career.clubs[a.id]?.ovr || a.ovr));
  const sameCountryBackup = FIRST_DIV_TEAMS
    .filter((t) => getTeamRegion(t) === region && t.id !== career.clubId && career.clubs[t.id] && !otherCountries.some((x) => x.id === t.id))
    .sort((a, b) => (career.clubs[b.id]?.ovr || b.ovr) - (career.clubs[a.id]?.ovr || a.ovr));
  // Primero tomar 1 club top por país distinto para dar sentido continental real
  const byCountry = new Set();
  const picked = [];
  for (const t of otherCountries) {
    if (!byCountry.has(t.country)) {
      byCountry.add(t.country);
      picked.push(t.id);
    }
    if (picked.length >= 7) break;
  }
  for (const t of [...otherCountries, ...sameCountryBackup]) {
    if (picked.length >= 7) break;
    if (!picked.includes(t.id)) picked.push(t.id);
  }
  const cupMeta = getRegionalCupMeta(region, userCupType);
  return { pool: [career.clubId, ...picked.slice(0, 7)], cupMeta };
}

function buildSeasonDates(career, rng, supercupPair = null) {
  const leagueRounds = buildRoundRobin(career.leagueIds, rng);
  const secondLeagueRounds = buildRoundRobin(career.secondLeagueIds, rng);
  const region = career.region || getTeamRegion(career.clubId);
  const userDiv = career.userDivision || 1;
  const userRounds = userDiv === 2 ? secondLeagueRounds : leagueRounds;
  const totalRounds = Math.max(1, userRounds.length);

  // Clasificación estricta a Copas Internacionales: SOLO Top 3 de Primera División
  const qual = career.cupQualification;
  const isQualified = userDiv === 1 && (
    qual
      ? !!qual.qualified
      : (() => {
        const sortedSeed = career.leagueIds.slice().sort((a, b) => (career.clubs[b]?.ovr || 0) - (career.clubs[a]?.ovr || 0));
        const rankSeed = sortedSeed.indexOf(career.clubId) + 1;
        return rankSeed > 0 && rankSeed <= 3;
      })()
  );

  let cup = null;
  let cupName = null;
  let cupType = null;
  if (isQualified) {
    if (qual && qual.cupType) {
      cupType = qual.cupType;
    } else {
      const sortedSeed = career.leagueIds.slice().sort((a, b) => (career.clubs[b]?.ovr || 0) - (career.clubs[a]?.ovr || 0));
      const rankSeed = sortedSeed.indexOf(career.clubId) + 1;
      cupType = rankSeed === 3 ? 'sub' : 'top';
    }
    const { pool, cupMeta } = buildRegionalCupParticipants(career, cupType);
    cupName = cupMeta.name;
    cup = buildCupBracket(pool, rng);
    cup.id = cupMeta.id;
    cup.name = cupMeta.name;
    cup.shortName = cupMeta.shortName;
    cup.region = region;
    cup.tier = cupType;
  }

  const table = {};
  for (const id of career.leagueIds) {
    table[id] = { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
  }
  const secondTable = {};
  for (const id of career.secondLeagueIds) {
    secondTable[id] = { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
  }

  const divPrefix = userDiv === 2
    ? (career.secondLeagueName || 'SEGUNDA').toUpperCase()
    : (career.leagueName || 'PRIMERA').toUpperCase();
  const superMeta = getRegionalCupMeta(region, 'top');
  const dates = [];
  if (supercupPair && supercupPair[0] && supercupPair[1] && supercupPair[0] !== supercupPair[1] && userDiv === 1) {
    dates.push({ type: 'SUPERCOPA', label: superMeta.superName.toUpperCase(), a: supercupPair[0], b: supercupPair[1], sa: null, sb: null, pen: null, winner: null });
  }
  const cupSlots = new Map();
  if (cup) {
    const qf = Math.max(2, Math.floor(totalRounds * 0.25));
    const sf = Math.max(qf + 2, Math.floor(totalRounds * 0.6));
    const fn = Math.max(sf + 1, Math.min(totalRounds - 1, Math.floor(totalRounds * 0.85)));
    cupSlots.set(qf, { round: 0, label: `${cupName.toUpperCase()} · CUARTOS` });
    cupSlots.set(sf, { round: 1, label: `${cupName.toUpperCase()} · SEMIFINAL` });
    cupSlots.set(fn, { round: 2, label: `${cupName.toUpperCase()} · FINAL` });
  }
  for (let r = 0; r < totalRounds; r++) {
    const isLast = r === totalRounds - 1;
    dates.push({ type: 'LIGA', round: r, label: `${divPrefix} · FECHA ${r + 1}${isLast ? ' (CIERRE)' : ''}` });
    if (cupSlots.has(r)) {
      const c = cupSlots.get(r);
      dates.push({ type: 'COPA', round: c.round, label: c.label });
    }
  }

  career.leagueRounds = leagueRounds;
  career.secondLeagueRounds = secondLeagueRounds;
  career.cup = cup;
  career.cupQualified = isQualified;
  career.cupName = cupName;
  career.cupType = cupType;
  career.table = table;
  career.secondTable = secondTable;
  career.dates = dates;
  career.dateIdx = 0;
  career.trainedThisWeek = false;
  career.matchBonusActive = false;
  career.seasonDone = false;
  career.seasonSummary = null;
}

function boardExpectation(club, divClubs, div = 1) {
  const n = Math.max(2, divClubs.length);
  const rank = divClubs
    .slice()
    .sort((a, b) => b.ovr - a.ovr)
    .findIndex((c) => c.id === club.id) + 1;
  if (div === 2) {
    if (rank <= Math.ceil(n * 0.45)) return { targetPos: 2, label: 'Ascenso Directo (Top 2)', cupTarget: 0 };
    if (rank <= Math.ceil(n * 0.75)) return { targetPos: Math.min(4, n), label: `Pelear Ascenso (Top ${Math.min(4, n)})`, cupTarget: 0 };
    return { targetPos: Math.max(3, n - 1), label: 'Consolidarse en Segunda', cupTarget: 0 };
  }
  if (rank <= 2) return { targetPos: 2, label: 'Pelear Título y Copa (Top 2)', cupTarget: 2 };
  if (rank <= Math.ceil(n * 0.5)) return { targetPos: Math.min(3, n), label: 'Clasificar a Copas (Top 3)', cupTarget: 1 };
  if (rank <= Math.max(3, n - 2)) return { targetPos: Math.max(3, n - 2), label: `Mitad de Tabla (Top ${Math.max(3, n - 2)})`, cupTarget: 0 };
  return { targetPos: Math.max(3, n - 2), label: 'Evitar Descenso (últimos 2)', cupTarget: 0 };
}

function addInbox(career, title, body, kind = 'info', meta = null) {
  career.inbox.unshift({
    id: `msg-${career.nextMsgId++}`,
    season: career.season,
    dateIdx: career.dateIdx + 1,
    title,
    body,
    kind, // 'info' | 'offer' | 'alert' | 'success' | 'decision'
    meta,
    read: false,
  });
  if (career.inbox.length > 34) career.inbox.length = 34;
}

function generateYouthProspect(career, rng, boost = 0) {
  const baseTeam = getTeam(career.clubId);
  const acadLvl = career.facilities.academy;
  const scoutLvl = career.staff?.chiefScout || 1;
  const pos = rng.pick(POS_LIST);
  const ovr = Math.round(clamp(59 + acadLvl * 2.5 + (scoutLvl - 1) * 1.5 + boost + rng.range(-2, 4), 56, 77));
  const age = rng.int(15, 18);
  const p = makeGeneratedPlayer(`y-${career.season}-${career.nextGenId++}`, baseTeam.flavor, pos, ovr, age, rng, null);
  p.pot = Math.round(clamp(77 + acadLvl * 4 + (scoutLvl - 1) * 2 + boost + rng.range(0, 8), Math.max(ovr + 8, 76), 96));
  p.value = calcMarketValue(p.ovr, p.age, p.pot);
  p.wage = Math.round(clamp(ovr * 0.14, 3, 12));
  p.contract = 3;
  return p;
}

function generateFreeAgents(career, rng, count = 18) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const pos = POS_LIST[i % POS_LIST.length];
    const flavor = rng.chance(0.18) ? 'pt' : 'es';
    const age = rng.int(20, 32);
    const ovr = rng.int(67, 81);
    const p = makeGeneratedPlayer(`fa-${career.season}-${career.nextGenId++}`, flavor, pos, ovr, age, rng, null);
    p.contract = 0;
    list.push(p);
  }
  return list;
}

/** Garantiza que partidas guardadas de versiones anteriores funcionen sin errores. */
export function normalizeCareer(career) {
  if (!career || typeof career !== 'object') return null;
  if (!career.staff) career.staff = { fitness: 1, coach: 1, chiefScout: 1, director: 1 };
  if (!Array.isArray(career.shortlist)) career.shortlist = [];
  if (!Array.isArray(career.loansOut)) career.loansOut = [];
  if (!Array.isArray(career.h2h)) career.h2h = [];
  if (!career.userDivision) career.userDivision = 1;
  if (!career.tacticalVision || !TACTICAL_VISIONS.some((v) => v.id === career.tacticalVision)) career.tacticalVision = 'gegenpress';
  if (typeof career.managerPrestige !== 'number') {
    const myOvr = career.clubs?.[career.clubId]?.ovr || 74;
    career.managerPrestige = Math.round(clamp(1.6 + (myOvr - 68) * 0.11 + (career.careerStats?.titles || 0) * 0.4, 1.0, 5.0) * 10) / 10;
  }
  if (!career.youthTournKey) career.youthTournKey = '';
  if (typeof career.matchBonusActive !== 'boolean') career.matchBonusActive = false;
  if (!career.careerStats) career.careerStats = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, titles: 0, bestSign: null, topMatch: null, transfersDone: 0, biggestWin: null };
  if (typeof career.careerStats.transfersDone !== 'number') career.careerStats.transfersDone = 0;
  if (!Array.isArray(career.secondLeagueIds) || !career.secondLeagueIds.length) {
    career.secondLeagueIds = buildSecondDivisionFromClubs(career.clubs, career.leagueIds, career.clubId);
    const rng = new RNG((career.seed ^ 7717) >>> 0);
    career.secondLeagueRounds = buildRoundRobin(career.secondLeagueIds, rng);
    career.secondTable = {};
    for (const id of career.secondLeagueIds) {
      career.secondTable[id] = { id, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
    }
  }
  for (const cid in career.clubs) {
    for (const p of career.clubs[cid].squad) {
      if (p.onLoanFrom === undefined) p.onLoanFrom = null;
      if (!p.roleFocus) p.roleFocus = defaultRoleForPos(p.pos);
      if (typeof p.clause !== 'number') p.clause = computeReleaseClause(p.ovr, p.value || calcMarketValue(p.ovr, p.age, p.pot));
    }
  }
  for (const p of (career.freeAgents || [])) {
    if (!p.roleFocus) p.roleFocus = defaultRoleForPos(p.pos);
    if (typeof p.clause !== 'number') p.clause = computeReleaseClause(p.ovr, p.value || 1);
  }
  return career;
}

export function createCareer({ clubId, managerName = 'DT Sudamericano', difficulty = 'normal', halfMinutes = 3, startDiv = 'auto' }) {
  const chosen = getTeam(clubId);
  const seed = hashString(`${chosen.id}-${managerName}-${Date.now()}`);
  const rng = new RNG(seed);

  const clubs = {};
  for (const t of TEAMS) {
    clubs[t.id] = {
      id: t.id,
      name: t.name,
      short: t.short,
      country: t.country,
      flavor: t.flavor,
      att: t.att,
      mid: t.mid,
      def: t.def,
      ovr: t.ovr,
      squad: t.squad.map((p) => enrichPlayer(p, t.id, rng)),
    };
    recalcClubRatings(clubs[t.id]);
  }

  // Construir Primera y Segunda División REALES del país del club elegido
  const chosenTier = getLeagueTier(chosen);
  const chosenLeague = getLeague(chosen.leagueId);
  const firstLeague = chosenTier === 2 ? (getParentLeague(chosen.leagueId) || chosenLeague) : chosenLeague;
  const secondLeague = getChildLeague(firstLeague?.id);
  const region = getTeamRegion(chosen);

  const realPrimera = firstLeague ? teamsByLeague(firstLeague.id).map((t) => t.id) : [];
  const realSegunda = secondLeague ? teamsByLeague(secondLeague.id).map((t) => t.id) : [];

  const primera = realPrimera.length ? realPrimera : [chosen.id];
  const segunda = realSegunda.length ? realSegunda : buildSecondDivisionFromClubs(clubs, primera, chosenTier === 2 ? chosen.id : null);

  let userDiv = chosenTier === 2 ? 2 : 1;
  if (startDiv === 'primera' && !primera.includes(chosen.id)) {
    const swapOut = primera.pop();
    const idx2 = segunda.indexOf(chosen.id);
    if (idx2 >= 0 && swapOut) segunda[idx2] = swapOut;
    primera.push(chosen.id);
    userDiv = 1;
  } else if (startDiv === 'segunda' && !segunda.includes(chosen.id)) {
    const swapOut = segunda.pop();
    const idx1 = primera.indexOf(chosen.id);
    if (idx1 >= 0 && swapOut) primera[idx1] = swapOut;
    segunda.push(chosen.id);
    userDiv = 2;
  } else {
    userDiv = segunda.includes(chosen.id) ? 2 : 1;
  }

  const myClub = clubs[chosen.id];
  const baseBudget = Math.round(clamp((myClub.ovr - 64) * 1.15 + (userDiv === 2 ? 2.0 : 0), 8, 36) * 10) / 10;
  const totalWages = myClub.squad.reduce((s, p) => s + p.wage, 0);

  const activeDivIds = userDiv === 1 ? primera : segunda;

  const career = {
    version: 3,
    seed,
    managerName: (managerName || 'DT Sudamericano').trim().slice(0, 24),
    clubId: chosen.id,
    region,
    leagueId: firstLeague?.id || chosen.leagueId,
    secondLeagueId: secondLeague?.id || `${chosen.leagueId}2`,
    leagueName: firstLeague?.name || chosen.league || 'Primera División',
    secondLeagueName: secondLeague?.name || 'Segunda División',
    userDivision: userDiv,
    difficulty: difficulty || 'normal',
    halfMinutes: Number(halfMinutes) || 3,
    season: 1,
    leagueIds: primera,
    secondLeagueIds: segunda,
    cupQualification: null,
    clubs,
    freeAgents: [],
    youth: [],
    loansOut: [],
    scoutedIds: [],
    shortlist: [],
    budget: baseBudget,
    wageCap: Math.round(totalWages * 1.25),
    sponsorId: 'balanced',
    sponsorChosenSeason: 0,
    boardConfidence: 74,
    facilities: { training: 1, academy: 1, stadium: 1, medical: 1 },
    staff: { fitness: 1, coach: 1, chiefScout: 1, director: 1 },
    tacticalVision: chosen.style?.press > 0.65 ? 'gegenpress' : chosen.style?.direct > 0.6 ? 'counter' : 'tikitaka',
    managerPrestige: Math.round(clamp(1.6 + (myClub.ovr - 68) * 0.11, 1.0, 4.6) * 10) / 10,
    youthTournKey: '',
    tactics: { ...chosen.style, customSlots: {} },
    expectation: boardExpectation(myClub, activeDivIds.map((id) => clubs[id]), userDiv),
    inbox: [],
    ledger: [],
    trophies: [],
    history: [],
    h2h: [],
    careerStats: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, titles: 0, bestSign: null, topMatch: null, transfersDone: 0, biggestWin: null },
    pendingOffers: [],
    nextMsgId: 1,
    nextGenId: 1,
    lastTrainingReport: null,
    lastMatchReport: null,
    lastChampLeague: null,
    lastChampCup: null,
    matchBonusActive: false,
  };

  career.freeAgents = generateFreeAgents(career, rng, 18);
  for (let i = 0; i < 3; i++) career.youth.push(generateYouthProspect(career, rng, i === 0 ? 3 : 0));
  buildSeasonDates(career, rng);

  const cupIntro = career.cupQualified && career.cupName
    ? ` Además disputas la ${career.cupName} ante rivales de ${region === 'eu' ? 'Europa' : 'Sudamérica'}.`
    : (userDiv === 2 ? ' Termina Top 2 para ascender a Primera División.' : ' Termina Top 3 en liga para clasificar a Copas Internacionales.');

  addInbox(
    career,
    `Bienvenido a ${myClub.name} (${userDiv === 1 ? career.leagueName : career.secondLeagueName})`,
    `Solo juegas liga contra clubes de tu propia división. Objetivo: "${career.expectation.label}".${cupIntro}`,
    'success'
  );
  addInbox(
    career,
    'Rueda de Prensa de Presentación',
    'La prensa local pregunta cuál será el sello de tu proyecto esta temporada. Tu respuesta marcará el ánimo inicial del vestuario.',
    'decision',
    {
      resolved: false,
      chosen: null,
      choices: [
        { label: 'Prometer fútbol ofensivo (+Moral plantel)', kind: 'morale_up' },
        { label: 'Priorizar disciplina y orden (+Confianza directiva)', kind: 'conf_up' },
        { label: 'Apostar por la cantera (+Canterano ojeado)', kind: 'youth_boost' },
      ],
    }
  );

  return career;
}

export function resolveDecision(career, msgId, choiceIdx) {
  normalizeCareer(career);
  const msg = career.inbox.find((m) => m.id === msgId && m.kind === 'decision');
  if (!msg || !msg.meta || msg.meta.resolved) return { ok: false, msg: 'Decisión ya respondida.' };
  const ch = msg.meta.choices[choiceIdx];
  if (!ch) return { ok: false, msg: 'Opción no válida.' };

  const myClub = career.clubs[career.clubId];
  const rng = new RNG((career.seed ^ (career.dateIdx * 991) ^ choiceIdx) >>> 0);
  let effectText = '';

  switch (ch.kind) {
    case 'morale_up':
      for (const p of myClub.squad) p.morale = clamp(p.morale + 5, 40, 100);
      effectText = 'La moral de todo el plantel subió +5.';
      break;
    case 'conf_up':
      career.boardConfidence = clamp(career.boardConfidence + 6, 15, 100);
      effectText = 'La confianza de la directiva subió +6%.';
      break;
    case 'youth_boost':
      if (career.youth.length < 6) {
        const y = generateYouthProspect(career, rng, 3);
        career.youth.push(y);
        effectText = `Se sumó ${y.name} (${y.pos}, ${y.pot} POT) a tu Academia.`;
      } else {
        career.budget = Math.round((career.budget + 0.5) * 10) / 10;
        effectText = 'La academia estaba llena; la directiva reasignó +$0.5M al presupuesto.';
      }
      break;
    case 'form_boost':
      for (const p of myClub.squad) { p.form = clamp((p.form || 0) + 1, -2, 2); p.morale = clamp(p.morale + 3, 40, 100); }
      effectText = 'El equipo ganó +1 de forma para el próximo partido.';
      break;
    case 'budget_gain': {
      const gain = 0.7;
      career.budget = Math.round((career.budget + gain) * 10) / 10;
      career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: 'Acuerdo comercial / Evento', amount: gain });
      effectText = `Ingresaste +$${gain.toFixed(1)}M al presupuesto del club.`;
      break;
    }
    case 'fit_boost':
      for (const p of myClub.squad) p.fitness = clamp(p.fitness + 0.1, 0.5, 1.0);
      effectText = 'El plantel recuperó +10% de energía física.';
      break;
    case 'player_happy': {
      const target = myClub.squad.find((p) => p.id === ch.playerId) || myClub.squad[0];
      if (target) {
        target.morale = clamp(target.morale + 14, 40, 100);
        target.form = clamp((target.form || 0) + 1, -2, 2);
        target.lineupPref = 'starter';
        effectText = `${target.short} quedó encantado (+14 moral, rol titular).`;
      }
      break;
    }
    case 'discipline_hold': {
      const target = myClub.squad.find((p) => p.id === ch.playerId);
      if (target) target.morale = clamp(target.morale - 6, 40, 100);
      career.boardConfidence = clamp(career.boardConfidence + 4, 15, 100);
      effectText = 'Mantuviste tu autoridad (+4% confianza directiva).';
      break;
    }
    default:
      effectText = 'Decisión registrada.';
  }

  msg.meta.resolved = true;
  msg.meta.chosen = ch.label;
  msg.meta.effectText = effectText;
  msg.read = true;
  return { ok: true, msg: effectText };
}

export function isTransferWindowOpen(career) {
  if (!career) return false;
  if (career.seasonDone) return true; // Mercado abierto entre temporadas
  const d = career.dates[career.dateIdx];
  if (!d) return true;
  if (d.type === 'SUPERCOPA') return true;
  if (d.type === 'LIGA') return d.round <= 2 || d.round === 4 || d.round === 5;
  return d.round === 0 && career.dateIdx <= 4;
}

export function getNextUserFixture(career) {
  if (!career || career.seasonDone) return null;
  normalizeCareer(career);
  const cur = career.dates[career.dateIdx];
  if (!cur) return null;
  if (cur.type === 'SUPERCOPA') {
    if (cur.a !== career.clubId && cur.b !== career.clubId) return null;
    const isHome = cur.a === career.clubId;
    return {
      dateIdx: career.dateIdx,
      type: 'SUPERCOPA',
      label: cur.label,
      homeId: cur.a,
      awayId: cur.b,
      isHome,
      opponentId: isHome ? cur.b : cur.a,
      tiebreaker: 'extra_penalties',
    };
  }
  if (cur.type === 'LIGA') {
    const rounds = career.userDivision === 2 ? career.secondLeagueRounds : career.leagueRounds;
    const matches = rounds[cur.round] || [];
    const idx = matches.findIndex((m) => m.a === career.clubId || m.b === career.clubId);
    if (idx < 0) return null;
    const m = matches[idx];
    const isHome = m.a === career.clubId;
    return {
      dateIdx: career.dateIdx,
      type: 'LIGA',
      division: career.userDivision,
      roundNum: cur.round,
      matchIdx: idx,
      label: cur.label,
      homeId: m.a,
      awayId: m.b,
      isHome,
      opponentId: isHome ? m.b : m.a,
      tiebreaker: 'none',
    };
  }
  if (cur.type === 'COPA') {
    if (!career.cup || !career.cup.rounds) return null;
    const matches = career.cup.rounds[cur.round] || [];
    const idx = matches.findIndex((m) => m.a === career.clubId || m.b === career.clubId);
    if (idx < 0) return null;
    const m = matches[idx];
    const isHome = m.a === career.clubId;
    return {
      dateIdx: career.dateIdx,
      type: 'COPA',
      roundNum: cur.round,
      matchIdx: idx,
      label: cur.label,
      homeId: m.a,
      awayId: m.b,
      isHome,
      opponentId: isHome ? m.b : m.a,
      tiebreaker: 'extra_penalties',
    };
  }
  return null;
}

export function getCurrentDateInfo(career) {
  normalizeCareer(career);
  const cur = career.dates[career.dateIdx] || null;
  const userFixture = getNextUserFixture(career);
  return {
    dateIdx: career.dateIdx,
    totalDates: career.dates.length,
    label: cur ? cur.label : 'TEMPORADA FINALIZADA',
    type: cur ? cur.type : 'END',
    windowOpen: isTransferWindowOpen(career),
    userFixture,
    eliminatedCupWaiting: !!(cur && !userFixture && !career.seasonDone),
  };
}

export function sortedStandings(career, division = null) {
  normalizeCareer(career);
  const div = division || career.userDivision || 1;
  const tbl = div === 2 ? career.secondTable : career.table;
  return Object.values(tbl || {})
    .map((r) => ({
      ...r,
      dg: r.gf - r.ga,
      club: career.clubs[r.id],
    }))
    .sort((a, b) => (b.pts - a.pts) || (b.dg - a.dg) || (b.gf - a.gf) || ((b.club?.ovr || 0) - (a.club?.ovr || 0)));
}

export function getRoundFixtures(career, division = 1, roundIdx = 0) {
  normalizeCareer(career);
  const rounds = division === 2 ? career.secondLeagueRounds : career.leagueRounds;
  return (rounds[roundIdx] || []).map((m) => ({
    ...m,
    home: career.clubs[m.a],
    away: career.clubs[m.b],
  }));
}

export function getMatchPreview(career, fixture) {
  if (!fixture) return null;
  normalizeCareer(career);
  const opp = career.clubs[fixture.opponentId];
  const baseOpp = getTeam(fixture.opponentId);
  const oppDiv = career.leagueIds.includes(opp.id) ? 1 : 2;
  const oppRow = (oppDiv === 2 ? career.secondTable : career.table)?.[opp.id];
  const star = opp.squad.slice().sort((a, b) => b.ovr - a.ovr)[0];
  const h2h = (career.h2h || []).filter((x) => x.oppId === opp.id).slice(0, 3);
  const myClub = career.clubs[career.clubId];
  const diff = myClub.ovr - opp.ovr + (fixture.isHome ? 2 : -1);
  const verdict = diff >= 4 ? 'Favorito claro' : diff >= 1 ? 'Ligera ventaja' : diff <= -4 ? 'Rival muy duro' : diff <= -1 ? 'Duelo exigente' : 'Partido muy parejo';
  return {
    opp,
    formation: baseOpp.style.formation,
    form: oppRow?.form || [],
    star,
    h2h,
    verdict,
  };
}

export function getScorersLeaderboard(career) {
  normalizeCareer(career);
  const all = [];
  const activeIds = career.userDivision === 2 ? career.secondLeagueIds : career.leagueIds;
  for (const cid of activeIds) {
    const c = career.clubs[cid];
    if (!c) continue;
    for (const p of c.squad) all.push({ player: p, club: c });
  }
  const ga = (x) => (x.player.stats.goals || 0) + (x.player.stats.assists || 0);
  const gkScore = (x) => (x.player.stats.cleanSheets || 0) * 10 + (x.player.stats.saves || 0) * 1.25;
  return {
    goals: all.filter((x) => (x.player.stats.goals || 0) > 0)
      .sort((a, b) => (b.player.stats.goals - a.player.stats.goals) || ((b.player.stats.assists || 0) - (a.player.stats.assists || 0)) || ((a.player.stats.apps || 99) - (b.player.stats.apps || 99)))
      .slice(0, 10),
    assists: all.filter((x) => (x.player.stats.assists || 0) > 0)
      .sort((a, b) => (b.player.stats.assists - a.player.stats.assists) || ((b.player.stats.goals || 0) - (a.player.stats.goals || 0)) || ((a.player.stats.apps || 99) - (b.player.stats.apps || 99)))
      .slice(0, 10),
    contributions: all.filter((x) => ga(x) > 0)
      .sort((a, b) => (ga(b) - ga(a)) || ((b.player.stats.goals || 0) - (a.player.stats.goals || 0)) || ((b.player.stats.assists || 0) - (a.player.stats.assists || 0)))
      .slice(0, 10),
    keepers: all.filter((x) => x.player.pos === 'GK')
      .sort((a, b) => (gkScore(b) - gkScore(a)) || ((b.player.stats.cleanSheets || 0) - (a.player.stats.cleanSheets || 0)) || ((b.player.stats.saves || 0) - (a.player.stats.saves || 0)))
      .slice(0, 8),
  };
}

/**
 * Calcula los premios reales de fin de temporada en Modo Carrera DT:
 * - Balón de Oro: goles, asistencias, participaciones (G+A), MVPs y actuaciones de arquero (sin depender de la media/OVR).
 * - Bota de Oro: máximo goleador real (desempate por asistencias y promedio gol/PJ).
 * - Mejor Arquero: más arcos en 0 y más atajadas.
 */
export function computeClubCareerSeasonAwards(career) {
  normalizeCareer(career);
  const activeIds = career.userDivision === 2 ? career.secondLeagueIds : career.leagueIds;
  const all = [];
  for (const cid of activeIds) {
    const c = career.clubs[cid];
    if (!c) continue;
    for (const p of c.squad) all.push({ player: p, club: c });
  }
  const mapRow = (x, extra = {}) => {
    const st = x.player.stats || {};
    const g = st.goals || 0;
    const a = st.assists || 0;
    const apps = Math.max(0, st.apps || 0);
    const cs = st.cleanSheets || 0;
    const sv = st.saves || 0;
    const mvp = st.mvp || 0;
    return {
      id: x.player.id,
      name: x.player.name,
      short: x.player.short,
      clubId: x.club.id,
      clubShort: x.club.short,
      clubName: x.club.name,
      pos: x.player.pos,
      number: x.player.number || (x.player.pos === 'GK' ? 1 : 9),
      apps,
      goals: g,
      assists: a,
      contributions: g + a,
      cleanSheets: cs,
      saves: sv,
      mvp,
      gpg: apps ? (g / apps).toFixed(2) : '0.00',
      spg: apps ? (sv / apps).toFixed(1) : '0.0',
      isSelf: x.club.id === career.clubId,
      ...extra,
    };
  };

  const ballonPool = all.map((x) => {
    const row = mapRow(x);
    const gkBonus = row.pos === 'GK' ? (row.cleanSheets * 3.2 + row.saves * 0.45) : 0;
    const score = Math.round((row.goals * 3.0 + row.assists * 2.2 + row.contributions * 1.5 + row.mvp * 3.5 + gkBonus + Math.min(16, row.apps * 0.35)) * 10) / 10;
    return { ...row, score };
  }).sort((a, b) => (b.score - a.score) || (b.contributions - a.contributions) || (b.goals - a.goals) || (b.cleanSheets - a.cleanSheets));

  const bootPool = all.map((x) => mapRow(x))
    .sort((a, b) => (b.goals - a.goals) || (b.assists - a.assists) || (b.contributions - a.contributions) || ((a.apps || 99) - (b.apps || 99)));

  const keeperPool = all.filter((x) => x.player.pos === 'GK').map((x) => {
    const row = mapRow(x);
    const keeperScore = Math.round((row.cleanSheets * 10 + row.saves * 1.25) * 10) / 10;
    return { ...row, keeperScore };
  }).sort((a, b) => (b.keeperScore - a.keeperScore) || (b.cleanSheets - a.cleanSheets) || (b.saves - a.saves));

  const makeAward = (id, list, subtitle) => ({
    id,
    season: career.season,
    subtitle,
    winner: list[0] || null,
    top3: list.slice(0, 3),
    isUserWinner: !!list[0]?.isSelf,
  });

  return {
    season: career.season,
    ballonDor: makeAward('ballon_dor', ballonPool, 'Ganador por números reales: goles, asistencias, participaciones (G+A) y MVPs.'),
    goldenBoot: makeAward('golden_boot', bootPool, 'Máximo goleador oficial de la temporada (desempate por asistencias y G/PJ).'),
    bestKeeper: makeAward('best_keeper', keeperPool, 'Arquero con más arcos en 0 y más atajadas en la temporada.'),
  };
}

export function getSeasonBestXI(career) {
  normalizeCareer(career);
  const activeIds = career.userDivision === 2 ? career.secondLeagueIds : career.leagueIds;
  const pool = [];
  for (const cid of activeIds) {
    const c = career.clubs[cid];
    if (!c) continue;
    for (const p of c.squad) {
      const st = p.stats || {};
      const gkPart = p.pos === 'GK' ? ((st.cleanSheets || 0) * 4.5 + (st.saves || 0) * 0.65) : (st.cleanSheets || 0) * 1.5;
      const score = (st.goals || 0) * 3.0 + (st.assists || 0) * 2.4 + ((st.goals || 0) + (st.assists || 0)) * 1.2 + gkPart + (st.mvp || 0) * 3.0 + (st.apps || 0) * 0.2 + p.ovr * 0.12;
      pool.push({ player: p, club: c, score });
    }
  }
  const pickRole = (pred, count, used) => {
    const picks = pool.filter((x) => !used.has(x.player.id) && pred(x.player.pos)).sort((a, b) => b.score - a.score).slice(0, count);
    for (const pk of picks) used.add(pk.player.id);
    return picks;
  };
  const used = new Set();
  const gk = pickRole((pos) => pos === 'GK', 1, used);
  const def = pickRole((pos) => LINE_OF[pos] === 'DEF', 4, used);
  const mid = pickRole((pos) => LINE_OF[pos] === 'MID', 3, used);
  const att = pickRole((pos) => LINE_OF[pos] === 'ATT', 3, used);
  return { gk, def, mid, att };
}

export function careerTeamData(career, clubId) {
  normalizeCareer(career);
  const base = getTeam(clubId);
  const cClub = career.clubs[clubId];
  if (!cClub) return base;

  const isUser = clubId === career.clubId;
  let available = cClub.squad.filter((p) => p.injured <= 0 && p.suspended <= 0);
  if (!available.some((p) => p.pos === 'GK')) {
    const gk = cClub.squad.find((p) => p.pos === 'GK') || cClub.squad[0];
    if (gk) available.unshift(gk);
  }
  if (available.length < 11) {
    const missing = cClub.squad.filter((p) => !available.includes(p)).slice(0, 11 - available.length);
    available = [...available, ...missing];
  }

  const tacFit = isUser ? computeTacticalFit(career) : null;
  const iqBonus = tacFit && tacFit.pct >= 84 ? 1 : 0;

  const squadForMatch = available.map((p) => {
    const bonusBoost = isUser && career.matchBonusActive ? 1 : 0;
    const formBonus = isUser ? (p.form || 0) + bonusBoost : 0;
    const attrs = { ...p.attrs };
    if (formBonus !== 0) {
      for (const k of ATTR_KEYS) attrs[k] = clamp(attrs[k] + formBonus, 30, 99);
    }
    if (iqBonus > 0) {
      attrs.pase = clamp(attrs.pase + 1, 30, 99);
      attrs.control = clamp(attrs.control + 1, 30, 99);
    }
    let pickScore = p.ovr + (p.fitness - 1) * 14;
    if (isUser) {
      if (p.lineupPref === 'starter') pickScore += 28;
      else if (p.lineupPref === 'bench') pickScore -= 28;
    }
    return {
      id: p.id,
      name: p.name,
      short: p.short,
      initial: p.initial,
      number: p.number,
      pos: p.pos,
      age: p.age,
      attrs,
      ovr: p.ovr,
      skin: p.skin,
      hair: p.hair,
      hairStyle: p.hairStyle,
      height: p.height,
      initialFatigue: clamp(1 - p.fitness, 0, 0.45),
      pickScore,
    };
  });

  return {
    ...base,
    att: cClub.att,
    mid: cClub.mid,
    def: cClub.def,
    ovr: cClub.ovr,
    style: isUser ? { ...base.style, ...career.tactics } : base.style,
    squad: squadForMatch,
  };
}

export function toggleMatchBonus(career) {
  normalizeCareer(career);
  if (career.seasonDone) return { ok: false, msg: 'La temporada ya terminó.' };
  const cost = 0.35;
  if (career.matchBonusActive) {
    career.matchBonusActive = false;
    career.budget = Math.round((career.budget + cost) * 10) / 10;
    return { ok: true, msg: 'Prima prepartido cancelada (+$0.35M devueltos).' };
  }
  if (career.budget < cost) return { ok: false, msg: 'Presupuesto insuficiente para prima prepartido ($0.35M).' };
  career.budget = Math.round((career.budget - cost) * 10) / 10;
  career.matchBonusActive = true;
  return { ok: true, msg: 'Prima de motivación activada ($0.35M): el plantel jugará con +1 de forma.' };
}

export function hireStaff(career, staffId) {
  normalizeCareer(career);
  const def = STAFF_DEFS.find((s) => s.id === staffId);
  if (!def) return { ok: false, msg: 'Rol de cuerpo técnico inválido.' };
  const lvl = career.staff[staffId] || 1;
  if (lvl >= 3) return { ok: false, msg: `${def.name} ya está al máximo (Nv. 3).` };
  const cost = Math.round(def.baseCost * lvl * 10) / 10;
  if (career.budget < cost) return { ok: false, msg: `Presupuesto insuficiente ($${cost.toFixed(1)}M requeridos).` };
  career.budget = Math.round((career.budget - cost) * 10) / 10;
  career.staff[staffId] = lvl + 1;
  career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: `Staff: ${def.name} (${def.titles[lvl]})`, amount: -cost });
  addInbox(career, `Nuevo ${def.name}: ${def.titles[lvl]}`, `Contratación cerrada por $${cost.toFixed(1)}M. Sus beneficios ya rigen en el club.`, 'success');
  return { ok: true, msg: `${def.name} ascendido a ${def.titles[lvl]} (Nv.${lvl + 1}).` };
}

export function selectSponsor(career, sponsorId) {
  const sp = SPONSORS.find((s) => s.id === sponsorId);
  if (!sp) return { ok: false, msg: 'Patrocinador no válido.' };
  career.sponsorId = sp.id;
  career.sponsorChosenSeason = career.season;
  addInbox(career, `Contrato con ${sp.name}`, `Patrocinio confirmado para la Temporada ${career.season}: ${sp.desc}`, 'success');
  return { ok: true, msg: `Patrocinador ${sp.name} confirmado.` };
}

export function runTraining(career, focusId) {
  normalizeCareer(career);
  if (career.seasonDone) return { ok: false, msg: 'La temporada ha finalizado.' };
  if (career.trainedThisWeek) return { ok: false, msg: 'Ya realizaste la sesión de entrenamiento de esta jornada.' };
  const focus = TRAINING_FOCUSES.find((f) => f.id === focusId);
  if (!focus) return { ok: false, msg: 'Sesión no válida.' };

  const rng = new RNG((career.seed ^ (career.dateIdx * 7919) ^ hashString(focusId)) >>> 0);
  const club = career.clubs[career.clubId];
  const coachBonus = ((career.staff?.coach || 1) - 1) * 0.18;
  const fitStaffBonus = ((career.staff?.fitness || 1) - 1) * 0.08;
  const mult = 1 + (career.facilities.training - 1) * 0.35 + coachBonus;
  const medMult = 1 + (career.facilities.medical - 1) * 0.15 + fitStaffBonus;
  const improved = [];

  for (const p of club.squad) {
    if (p.injured > 0) {
      if (focus.id === 'recovery') p.injured = Math.max(0, p.injured - 1);
      continue;
    }
    const fitChange = focus.fitDelta > 0 ? focus.fitDelta * medMult : focus.fitDelta * (1 - fitStaffBonus * 0.4);
    p.fitness = clamp(p.fitness + fitChange, 0.5, 1.0);
    p.morale = clamp(p.morale + focus.moraleDelta, 40, 100);

    if (focus.attrs.length) {
      const plan = DEV_PLANS.find((d) => d.id === p.devPlan) || DEV_PLANS[0];
      const ageGain = p.age <= 21 ? 1.45 : p.age <= 25 ? 1.05 : p.age <= 29 ? 0.6 : 0.25;
      const potRoom = Math.max(0, p.pot - p.ovr);
      const chance = clamp((0.26 + potRoom * 0.03) * ageGain * mult, 0.08, 0.94);
      if (rng.chance(chance)) {
        const pool = rng.chance(0.65) ? focus.attrs : plan.attrs;
        const attr = rng.pick(pool);
        if (p.attrs[attr] < 99) {
          p.attrs[attr] = Math.min(99, p.attrs[attr] + 1);
          if (p.pos === 'GK' && attr === 'defensa' && p.attrs.porteria < 99) p.attrs.porteria++;
          const oldOvr = p.ovr;
          p.ovr = computePlayerOvr(p);
          p.value = calcMarketValue(p.ovr, p.age, p.pot);
          improved.push({ short: p.short, attr, ovrUp: p.ovr > oldOvr, ovr: p.ovr });
        }
      }
    }
  }
  recalcClubRatings(club);
  career.trainedThisWeek = true;
  career.lastTrainingReport = {
    focusName: focus.name,
    count: improved.length,
    highlights: improved.slice(0, 6),
  };
  return { ok: true, report: career.lastTrainingReport };
}

export function setPlayerPlan(career, playerId, planId) {
  const club = career.clubs[career.clubId];
  const p = club.squad.find((x) => x.id === playerId);
  if (!p || !DEV_PLANS.some((d) => d.id === planId)) return false;
  p.devPlan = planId;
  return true;
}

export function setTacticalVision(career, visionId) {
  normalizeCareer(career);
  const vis = TACTICAL_VISIONS.find((v) => v.id === visionId);
  if (!vis) return { ok: false, msg: 'Visión táctica no válida.' };
  career.tacticalVision = vis.id;
  const fit = computeTacticalFit(career);
  return { ok: true, msg: `Visión FC IQ cambiada a ${vis.name} (Acoplamiento ${fit.pct}%).` };
}

export function setPlayerRole(career, playerId, roleId) {
  normalizeCareer(career);
  const club = career.clubs[career.clubId];
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return false;
  const roles = getRolesForPos(p.pos);
  if (!roles.some((r) => r.id === roleId)) return false;
  p.roleFocus = roleId;
  return true;
}

export function computeTacticalFit(career) {
  normalizeCareer(career);
  const club = career.clubs[career.clubId];
  const vision = TACTICAL_VISIONS.find((v) => v.id === career.tacticalVision) || TACTICAL_VISIONS[0];
  const core = club.squad.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 14);
  let matching = 0;
  for (const p of core) {
    if (vision.preferred.includes(p.roleFocus || defaultRoleForPos(p.pos))) matching++;
  }
  const ratio = core.length ? matching / core.length : 0.6;
  const pct = Math.round(clamp(56 + ratio * 43, 55, 99));
  const label = pct >= 88 ? 'ÉLITE' : pct >= 76 ? 'ÓPTIMO' : pct >= 66 ? 'EN PROGRESO' : 'BAJO';
  return { pct, matching, total: core.length, label, vision };
}

export function calcSquadChemistry(career) {
  normalizeCareer(career);
  const club = career.clubs[career.clubId];
  const fit = computeTacticalFit(career);
  const avgMorale = club.squad.reduce((s, p) => s + (p.morale || 75), 0) / Math.max(1, club.squad.length);
  return Math.round(clamp(fit.pct * 0.62 + avgMorale * 0.38, 45, 99));
}

export function getAvailableJobs(career) {
  normalizeCareer(career);
  const prestige = career.managerPrestige || 2.0;
  const maxTargetOvr = Math.round(clamp(68 + prestige * 4.2, 72, 92));
  const list = Object.values(career.clubs)
    .filter((c) => c.id !== career.clubId && c.ovr <= maxTargetOvr)
    .sort((a, b) => b.ovr - a.ovr);
  return list.slice(0, 4).map((c) => ({
    clubId: c.id,
    name: c.name,
    short: c.short,
    country: c.country,
    ovr: c.ovr,
    division: career.leagueIds.includes(c.id) ? 1 : 2,
  }));
}

export function setClubCaptain(career, playerId) {
  const club = career.clubs[career.clubId];
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, msg: 'Jugador no encontrado.' };
  career.tactics.captainId = p.id;
  p.morale = clamp(p.morale + 5, 40, 100);
  return { ok: true, msg: `${p.short} fue designado Capitán del equipo.` };
}

export function cycleLineupPref(career, playerId) {
  const club = career.clubs[career.clubId];
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return null;
  const order = ['auto', 'starter', 'bench'];
  p.lineupPref = order[(order.indexOf(p.lineupPref || 'auto') + 1) % order.length];
  return p.lineupPref;
}

export function togglePlayerListed(career, playerId) {
  const club = career.clubs[career.clubId];
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return false;
  if (p.onLoanFrom) return false;
  p.listed = !p.listed;
  return p.listed;
}

export function sellListedPlayerNow(career, playerId) {
  normalizeCareer(career);
  if (!isTransferWindowOpen(career)) return { ok: false, msg: 'La ventana de fichajes está cerrada.' };
  const myClub = career.clubs[career.clubId];
  const p = myClub.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, msg: 'Jugador no encontrado.' };
  if (p.onLoanFrom) return { ok: false, msg: 'No puedes vender a un jugador que está cedido en tu club.' };
  if (myClub.squad.length <= 13) return { ok: false, msg: 'Plantilla mínima alcanzada (13 jugadores).' };
  if (p.pos === 'GK' && myClub.squad.filter((x) => x.pos === 'GK').length <= 1) return { ok: false, msg: 'No puedes vender a tu único portero.' };

  const buyers = Object.values(career.clubs).filter((c) => c.id !== myClub.id).sort((a, b) => Math.abs(a.ovr - p.ovr) - Math.abs(b.ovr - p.ovr));
  const buyer = buyers[0];
  const dirBonus = 1 + ((career.staff?.director || 1) - 1) * 0.06;
  const fee = Math.round(p.value * 0.88 * dirBonus * 10) / 10;

  myClub.squad = myClub.squad.filter((x) => x.id !== p.id);
  p.clubId = buyer.id;
  p.listed = false;
  buyer.squad.push(p);
  recalcClubRatings(myClub);
  recalcClubRatings(buyer);
  career.budget = Math.round((career.budget + fee) * 10) / 10;
  career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: `Venta rápida: ${p.short} → ${buyer.short}`, amount: fee });
  addInbox(career, `Venta cerrada: ${p.short}`, `${buyer.name} pagó $${fee.toFixed(1)}M por el pase de ${p.name}.`, 'success');
  return { ok: true, msg: `Vendiste a ${p.short} a ${buyer.short} por $${fee.toFixed(1)}M.` };
}

export function sendPlayerOnLoan(career, playerId) {
  normalizeCareer(career);
  if (!isTransferWindowOpen(career)) return { ok: false, msg: 'Las cesiones solo se gestionan con la ventana abierta.' };
  const myClub = career.clubs[career.clubId];
  const p = myClub.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, msg: 'Jugador no encontrado.' };
  if (p.onLoanFrom) return { ok: false, msg: 'Este jugador ya está cedido.' };
  if (p.age > 24) return { ok: false, msg: 'Solo puedes ceder futbolistas jóvenes (24 años o menos).' };
  if (myClub.squad.length <= 14) return { ok: false, msg: 'Necesitas al menos 15 jugadores en el plantel para ceder.' };
  if (p.pos === 'GK' && myClub.squad.filter((x) => x.pos === 'GK').length <= 1) return { ok: false, msg: 'No puedes ceder a tu único portero.' };

  const rng = new RNG((hashString(p.id) ^ career.dateIdx) >>> 0);
  const candidates = Object.values(career.clubs).filter((c) => c.id !== myClub.id && !career.leagueIds.includes(c.id));
  const dest = candidates.length ? rng.pick(candidates) : Object.values(career.clubs).find((c) => c.id !== myClub.id);

  myClub.squad = myClub.squad.filter((x) => x.id !== p.id);
  p.listed = false;
  p.lineupPref = 'auto';
  career.loansOut.push({ player: p, toClubName: dest.name, toClubShort: dest.short, seasonSent: career.season });
  recalcClubRatings(myClub);
  addInbox(career, `Cesión aprobada: ${p.short}`, `${p.name} jugará cedido esta temporada en ${dest.name} para sumar minutos y crecer.`, 'info');
  return { ok: true, msg: `${p.short} cedido a ${dest.short} por 1 temporada (ahorras $${p.wage}K/sem).` };
}

export function setPlayerNumber(career, playerId, num) {
  const club = career.clubs[career.clubId];
  const n = clamp(Math.round(Number(num) || 0), 1, 99);
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, msg: 'Jugador no encontrado.' };
  if (club.squad.some((x) => x.id !== playerId && x.number === n)) {
    return { ok: false, msg: `El dorsal #${n} ya está ocupado en la plantilla.` };
  }
  p.number = n;
  return { ok: true };
}

export function renewContract(career, playerId, addYears = 2) {
  const club = career.clubs[career.clubId];
  const p = club.squad.find((x) => x.id === playerId);
  if (!p) return { ok: false, msg: 'Jugador no encontrado.' };
  if (p.onLoanFrom) return { ok: false, msg: 'No puedes renovar el contrato de un jugador cedido.' };
  if (p.contract >= 5) return { ok: false, msg: `${p.short} ya tiene el contrato máximo (5 años).` };
  const newWage = Math.max(p.wage, calcWeeklyWage(p.ovr, p.age) + (p.ovr >= 82 ? 4 : 2));
  const diff = newWage - p.wage;
  const curWages = club.squad.reduce((s, x) => s + x.wage, 0);
  if (curWages + diff > career.wageCap + 30) {
    return { ok: false, msg: 'Masa salarial insuficiente para esa renovación.' };
  }
  const bonus = Math.round(clamp(p.value * 0.06, 0.1, 1.5) * 10) / 10;
  if (career.budget < bonus) {
    return { ok: false, msg: `Necesitas $${bonus.toFixed(1)}M de prima de firma.` };
  }
  career.budget = Math.round((career.budget - bonus) * 10) / 10;
  p.wage = newWage;
  p.contract = Math.min(5, p.contract + addYears);
  p.clause = computeReleaseClause(p.ovr, p.value);
  p.morale = clamp(p.morale + 10, 40, 100);
  career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: `Renovación ${p.short}`, amount: -bonus });
  return { ok: true, msg: `${p.short} renovó hasta +${p.contract} años ($${newWage}K/sem).` };
}

export function upgradeFacility(career, facilityId) {
  const def = FACILITY_DEFS.find((f) => f.id === facilityId);
  if (!def) return { ok: false, msg: 'Instalación inválida.' };
  const lvl = career.facilities[facilityId] || 1;
  if (lvl >= 3) return { ok: false, msg: `${def.name} ya está al nivel máximo (Nv. 3).` };
  const cost = Math.round(def.baseCost * lvl * 10) / 10;
  if (career.budget < cost) return { ok: false, msg: `Presupuesto insuficiente ($${cost.toFixed(1)}M requeridos).` };
  career.budget = Math.round((career.budget - cost) * 10) / 10;
  career.facilities[facilityId] = lvl + 1;
  career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: `Mejora: ${def.name} Nv.${lvl + 1}`, amount: -cost });
  addInbox(career, `${def.name} ampliado a Nivel ${lvl + 1}`, `Inversión completada por $${cost.toFixed(1)}M. Su impacto ya está activo en el club.`, 'success');
  return { ok: true, msg: `${def.name} subió a Nivel ${lvl + 1}.` };
}

export function runYouthScout(career) {
  normalizeCareer(career);
  const discount = 1 - ((career.staff?.chiefScout || 1) - 1) * 0.2;
  const cost = Math.round(0.45 * discount * 100) / 100;
  if (career.youth.length >= 6) return { ok: false, msg: 'La academia está llena (máx. 6 promesas).' };
  if (career.budget < cost) return { ok: false, msg: `Necesitas $${cost.toFixed(2)}M para enviar ojeadores juveniles.` };
  career.budget = Math.round((career.budget - cost) * 10) / 10;
  const rng = new RNG((career.seed ^ (career.nextGenId * 3571) ^ Date.now()) >>> 0);
  const p = generateYouthProspect(career, rng, 2);
  career.youth.push(p);
  career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: `Captación juvenil (${p.short})`, amount: -cost });
  return { ok: true, player: p, msg: `¡${p.name} (${p.pos}, ${p.ovr} MED / ${p.pot} POT) se unió a la Academia!` };
}

export function trainYouthPlayer(career, youthId) {
  const y = career.youth.find((p) => p.id === youthId);
  if (!y) return { ok: false, msg: 'Juvenil no encontrado.' };
  if (y._trainedDate === career.dateIdx && y._trainedSeason === career.season) {
    return { ok: false, msg: `${y.short} ya entrenó en la academia esta fecha.` };
  }
  const cost = 0.15;
  if (career.budget < cost) return { ok: false, msg: 'Presupuesto insuficiente ($0.15M).' };
  career.budget = Math.round((career.budget - cost) * 10) / 10;
  y._trainedDate = career.dateIdx;
  y._trainedSeason = career.season;
  const rng = new RNG((hashString(y.id) ^ (career.dateIdx * 97)) >>> 0);
  for (let i = 0; i < 2; i++) {
    const k = rng.pick(ATTR_KEYS);
    y.attrs[k] = Math.min(95, y.attrs[k] + 1);
  }
  if (y.pos === 'GK') y.attrs.porteria = Math.min(95, (y.attrs.porteria || y.ovr) + 1);
  y.ovr = Math.min(y.pot, computePlayerOvr(y));
  y.value = calcMarketValue(y.ovr, y.age, y.pot);
  y.clause = computeReleaseClause(y.ovr, y.value);
  return { ok: true, msg: `${y.short} mejoró en la cantera (${y.ovr} MED).` };
}

export function runYouthTournament(career) {
  normalizeCareer(career);
  if (career.seasonDone) return { ok: false, msg: 'La temporada finalizó.' };
  if (!career.youth.length) return { ok: false, msg: 'No tienes canteranos en la Academia para competir.' };
  const key = `${career.season}-${career.dateIdx}`;
  if (career.youthTournKey === key) return { ok: false, msg: 'Ya disputaste la Copa Juvenil Sub-18 en esta jornada.' };
  career.youthTournKey = key;
  const rng = new RNG((career.seed ^ (career.dateIdx * 2311) ^ career.youth.length) >>> 0);
  const scored = [];
  for (const y of career.youth) {
    const boosts = y.pos === 'GK' ? ['porteria', 'defensa'] : ['pase', 'control', 'tiro', 'regate'];
    const k = rng.pick(boosts);
    if (y.attrs[k] < 95) y.attrs[k] = Math.min(95, y.attrs[k] + rng.int(1, 2));
    const oldOvr = y.ovr;
    y.ovr = Math.min(y.pot, computePlayerOvr(y));
    y.value = calcMarketValue(y.ovr, y.age, y.pot);
    y.clause = computeReleaseClause(y.ovr, y.value);
    scored.push(`${y.short}${y.ovr > oldOvr ? ` (+${y.ovr - oldOvr} MED)` : ''}`);
  }
  const wins = rng.int(1, 3);
  const prize = wins === 3 ? 0.35 : 0.15;
  career.budget = Math.round((career.budget + prize) * 10) / 10;
  career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: 'Copa Juvenil Sub-18', amount: prize });
  addInbox(career, 'Copa Juvenil Sub-18 disputada', `Tus canteranos sumaron ${wins} victorias en el torneo Sub-18 (+$${prize.toFixed(2)}M). Destacaron: ${scored.slice(0, 3).join(', ')}.`, 'success');
  return { ok: true, msg: `Copa Juvenil Sub-18: ${wins}/3 victorias (+$${prize.toFixed(2)}M) y progreso para tus canteranos.` };
}

export function promoteYouthPlayer(career, youthId) {
  const idx = career.youth.findIndex((p) => p.id === youthId);
  if (idx < 0) return { ok: false, msg: 'Juvenil no encontrado.' };
  const club = career.clubs[career.clubId];
  if (club.squad.length >= 26) return { ok: false, msg: 'Plantilla completa (máx. 26 jugadores).' };
  const [y] = career.youth.splice(idx, 1);
  const usedNums = new Set(club.squad.map((x) => x.number));
  let num = 20;
  while (usedNums.has(num) && num < 99) num++;
  y.number = num;
  y.clubId = club.id;
  y.contract = 3;
  if (!y.roleFocus) y.roleFocus = defaultRoleForPos(y.pos);
  y.clause = computeReleaseClause(y.ovr, y.value);
  club.squad.push(y);
  recalcClubRatings(club);
  addInbox(career, `Debut de canterano: ${y.name}`, `${y.name} (#${y.number}, ${y.pos}) ascendió al primer equipo con ${y.ovr} MED y ${y.pot} de potencial.`, 'success');
  return { ok: true, player: y, msg: `¡${y.name} promovido al primer equipo con el #${y.number}!` };
}

export function releaseYouthPlayer(career, youthId) {
  const idx = career.youth.findIndex((p) => p.id === youthId);
  if (idx < 0) return false;
  career.youth.splice(idx, 1);
  return true;
}

export function toggleShortlist(career, playerId) {
  normalizeCareer(career);
  const idx = career.shortlist.indexOf(playerId);
  if (idx >= 0) {
    career.shortlist.splice(idx, 1);
    return false;
  }
  career.shortlist.push(playerId);
  return true;
}

export function runTransferScout(career, missionId) {
  normalizeCareer(career);
  const mission = SCOUT_MISSIONS.find((m) => m.id === missionId);
  if (!mission) return { ok: false, msg: 'Misión no válida.' };
  const discount = 1 - ((career.staff?.chiefScout || 1) - 1) * 0.2;
  const cost = Math.round(mission.cost * discount * 100) / 100;
  if (career.budget < cost) return { ok: false, msg: `Necesitas $${cost.toFixed(2)}M para esta búsqueda.` };
  career.budget = Math.round((career.budget - cost) * 10) / 10;

  let pool = [];
  for (const cid in career.clubs) {
    if (cid === career.clubId) continue;
    pool.push(...career.clubs[cid].squad);
  }
  pool.push(...career.freeAgents);

  if (missionId === 'wonderkids') {
    pool = pool.filter((p) => p.age <= 22 && p.pot >= 80).sort((a, b) => b.pot - a.pot);
  } else if (missionId === 'stars') {
    pool = pool.filter((p) => p.ovr >= 80).sort((a, b) => b.ovr - a.ovr);
  } else if (missionId === 'expiring') {
    pool = pool.filter((p) => p.contract <= 1).sort((a, b) => b.ovr - a.ovr);
  } else {
    pool = pool.filter((p) => p.ovr >= 74 && p.value <= Math.max(6, career.budget * 1.15)).sort((a, b) => (b.ovr / Math.max(0.5, b.value)) - (a.ovr / Math.max(0.5, a.value)));
  }

  const picked = pool.filter((p) => !career.scoutedIds.includes(p.id)).slice(0, 8);
  for (const p of picked) career.scoutedIds.push(p.id);
  career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: `Ojeador: ${mission.name}`, amount: -cost });
  return { ok: true, found: picked.length, msg: `El ojeador reveló ${picked.length} objetivos destacados en tu radar.` };
}

export function getMarketPlayers(career, { pos = 'ALL', mode = 'all', search = '' } = {}) {
  normalizeCareer(career);
  const list = [];
  const q = (search || '').trim().toLowerCase();
  const pushItem = (p, clubName) => {
    if (pos !== 'ALL') {
      if (pos === 'DEF' && LINE_OF[p.pos] !== 'DEF') return;
      if (pos === 'MID' && LINE_OF[p.pos] !== 'MID') return;
      if (pos === 'ATT' && LINE_OF[p.pos] !== 'ATT') return;
      if (pos === 'GK' && p.pos !== 'GK') return;
    }
    if (mode === 'free' && p.clubId !== null) return;
    if (mode === 'scouted' && !career.scoutedIds.includes(p.id)) return;
    if (mode === 'shortlist' && !career.shortlist.includes(p.id)) return;
    if (mode === 'expiring' && (!p.clubId || p.contract > 1)) return;
    if (mode === 'affordable' && p.clubId !== null && p.value > Math.max(3, career.budget * 1.1)) return;
    if (mode === 'loanable' && (!p.clubId || p.ovr >= 89)) return;
    if (q && !p.name.toLowerCase().includes(q) && !clubName.toLowerCase().includes(q)) return;
    list.push({ player: p, clubName });
  };
  for (const p of career.freeAgents) pushItem(p, 'Agente Libre');
  for (const cid in career.clubs) {
    if (cid === career.clubId) continue;
    const c = career.clubs[cid];
    for (const p of c.squad) pushItem(p, c.short);
  }
  list.sort((a, b) => b.player.ovr - a.player.ovr);
  return list.slice(0, 140);
}

export function loanPlayerIn(career, targetId) {
  normalizeCareer(career);
  if (!isTransferWindowOpen(career)) {
    return { status: 'rejected', message: 'La ventana de fichajes está cerrada.' };
  }
  const myClub = career.clubs[career.clubId];
  if (myClub.squad.length >= 26) {
    return { status: 'rejected', message: 'Plantilla completa (26 jugadores).' };
  }
  let target = null, sellerClub = null;
  for (const cid in career.clubs) {
    if (cid === career.clubId) continue;
    const found = career.clubs[cid].squad.find((p) => p.id === targetId);
    if (found) { target = found; sellerClub = career.clubs[cid]; break; }
  }
  if (!target || !sellerClub) return { status: 'rejected', message: 'Solo puedes pedir cedidos a jugadores pertenecientes a otro club.' };
  if (sellerClub.squad.length <= 13) return { status: 'rejected', message: `${sellerClub.name} no puede ceder jugadores por plantilla corta.` };
  if (target.pos === 'GK' && sellerClub.squad.filter((x) => x.pos === 'GK').length <= 1) return { status: 'rejected', message: `${sellerClub.name} no puede ceder a su único portero.` };
  if (target.ovr >= 89) return { status: 'rejected', message: `${sellerClub.name} no contempla ceder a una figura clave (89+ MED) como ${target.short}.` };

  const loanFee = Math.round(clamp(target.value * 0.16, 0.2, 2.2) * 10) / 10;
  if (career.budget < loanFee) return { status: 'rejected', message: `Necesitas $${loanFee.toFixed(1)}M de cargo por cesión.` };
  const curWages = myClub.squad.reduce((s, x) => s + x.wage, 0);
  if (curWages + target.wage > career.wageCap + 35) return { status: 'rejected', message: 'Masa salarial excedida.' };

  career.budget = Math.round((career.budget - loanFee) * 10) / 10;
  sellerClub.squad = sellerClub.squad.filter((x) => x.id !== target.id);
  const used = new Set(myClub.squad.map((x) => x.number));
  let num = target.number;
  if (used.has(num)) { num = 21; while (used.has(num) && num < 99) num++; }
  target.number = num;
  target.clubId = myClub.id;
  target.onLoanFrom = sellerClub.id;
  target.listed = false;
  target.morale = 82;
  myClub.squad.push(target);
  recalcClubRatings(myClub);
  recalcClubRatings(sellerClub);
  career.shortlist = career.shortlist.filter((id) => id !== target.id);
  career.careerStats.transfersDone = (career.careerStats.transfersDone || 0) + 1;
  career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: `Cesión: ${target.short} (${sellerClub.short})`, amount: -loanFee });
  addInbox(career, `Cesión cerrada: ${target.name}`, `${target.name} llega a préstamo desde ${sellerClub.name} hasta fin de temporada ($${loanFee.toFixed(1)}M).`, 'success');
  return { status: 'accepted', message: `¡${target.name} llegó cedido hasta final de temporada!`, player: target };
}

export function attemptTransfer(career, targetId, offerMode = 'fair', swapPlayerId = null) {
  normalizeCareer(career);
  if (!isTransferWindowOpen(career)) {
    return { status: 'rejected', message: 'La ventana de fichajes está cerrada. Abre en Fechas 1-3 y Fechas 5-6 de Liga.' };
  }
  const myClub = career.clubs[career.clubId];
  if (myClub.squad.length >= 26 && !swapPlayerId) {
    return { status: 'rejected', message: 'Plantilla completa (26 jugadores). Vende o intercambia un jugador antes.' };
  }

  let target = career.freeAgents.find((p) => p.id === targetId);
  let sellerClub = null;
  if (!target) {
    for (const cid in career.clubs) {
      if (cid === career.clubId) continue;
      const found = career.clubs[cid].squad.find((p) => p.id === targetId);
      if (found) { target = found; sellerClub = career.clubs[cid]; break; }
    }
  }
  if (!target) return { status: 'rejected', message: 'El jugador ya no está disponible.' };

  if (sellerClub && sellerClub.squad.length <= 13) {
    return { status: 'rejected', message: `${sellerClub.name} no puede vender más jugadores por plantilla corta.` };
  }
  if (sellerClub && target.pos === 'GK' && sellerClub.squad.filter((x) => x.pos === 'GK').length <= 1) {
    return { status: 'rejected', message: `${sellerClub.name} no puede traspasar a su único portero.` };
  }

  const curWages = myClub.squad.reduce((s, x) => s + x.wage, 0);
  if (curWages + target.wage > career.wageCap + 35) {
    return { status: 'rejected', message: 'Masa salarial excedida. Vende jugadores o libera salarios primero.' };
  }

  // Agente libre
  if (!sellerClub) {
    const dirDisc = 1 - ((career.staff?.director || 1) - 1) * 0.06;
    const signFee = Math.round(clamp(target.value * 0.18 * dirDisc, 0.1, 2.2) * 10) / 10;
    if (career.budget < signFee) {
      return { status: 'rejected', message: `Necesitas $${signFee.toFixed(1)}M de prima para fichar a ${target.short}.` };
    }
    career.budget = Math.round((career.budget - signFee) * 10) / 10;
    career.freeAgents = career.freeAgents.filter((x) => x.id !== target.id);
    const used = new Set(myClub.squad.map((x) => x.number));
    let num = target.number;
    if (used.has(num)) { num = 19; while (used.has(num) && num < 99) num++; }
    target.number = num;
    target.clubId = myClub.id;
    target.contract = 3;
    target.morale = 84;
    myClub.squad.push(target);
    recalcClubRatings(myClub);
    career.shortlist = career.shortlist.filter((id) => id !== target.id);
    career.careerStats.transfersDone = (career.careerStats.transfersDone || 0) + 1;
    career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: `Fichaje libre: ${target.short}`, amount: -signFee });
    addInbox(career, `Nuevo refuerzo: ${target.name}`, `${target.name} (${target.pos}, ${target.ovr} MED) firmó como agente libre con el #${target.number}.`, 'success');
    return { status: 'accepted', message: `¡${target.name} se incorpora a ${myClub.name}!`, player: target };
  }

  // Traspaso entre clubes (con descuento del Director Deportivo y contrato expirando)
  let swapPlayer = null;
  let swapCredit = 0;
  if (offerMode === 'swap' && swapPlayerId) {
    swapPlayer = myClub.squad.find((x) => x.id === swapPlayerId);
    if (!swapPlayer) return { status: 'rejected', message: 'Jugador de intercambio inválido.' };
    if (swapPlayer.onLoanFrom) return { status: 'rejected', message: 'No puedes incluir un jugador cedido en un intercambio.' };
    if (myClub.squad.length <= 13) return { status: 'rejected', message: 'No puedes quedarte con menos de 13 jugadores.' };
    if (swapPlayer.pos === 'GK' && myClub.squad.filter((x) => x.pos === 'GK').length <= 1) return { status: 'rejected', message: 'No puedes entregar a tu único portero.' };
    swapCredit = Math.round(swapPlayer.value * 0.85 * 10) / 10;
  }

  const dirDisc = 1 - ((career.staff?.director || 1) - 1) * 0.06;
  const contractMult = target.contract <= 1 ? 0.85 : 1.0;
  const asking = Math.round(target.value * (target.ovr >= 83 ? 1.15 : 1.05) * dirDisc * contractMult * 10) / 10;
  let cashOffer = asking;
  if (offerMode === 'bargain') cashOffer = Math.round(target.value * 0.88 * dirDisc * contractMult * 10) / 10;
  else if (offerMode === 'release') cashOffer = Math.round((target.clause || target.value * 1.22) * dirDisc * 10) / 10;
  else if (offerMode === 'swap') cashOffer = Math.max(0, Math.round((asking - swapCredit) * 10) / 10);

  if (career.budget < cashOffer) {
    return { status: 'rejected', message: `Presupuesto insuficiente ($${cashOffer.toFixed(1)}M requeridos).` };
  }

  const dirLuck = ((career.staff?.director || 1) - 1) * 0.07;
  const rng = new RNG((hashString(target.id) ^ (career.dateIdx * 313) ^ offerMode.length) >>> 0);
  let accepted = false;
  if (offerMode === 'release' || offerMode === 'counter') accepted = true;
  else if (offerMode === 'fair') accepted = rng.chance(0.76 + dirLuck);
  else if (offerMode === 'swap') accepted = rng.chance(0.72 + dirLuck);
  else if (offerMode === 'bargain') accepted = rng.chance(0.32 + dirLuck);

  if (!accepted) {
    const counterPrice = Math.round(asking * 1.08 * 10) / 10;
    return {
      status: 'counter',
      counterPrice,
      message: `${sellerClub.name} rechazó $${cashOffer.toFixed(1)}M, pero acepta cerrar el pase por $${counterPrice.toFixed(1)}M.`,
    };
  }

  career.budget = Math.round((career.budget - cashOffer) * 10) / 10;
  sellerClub.squad = sellerClub.squad.filter((x) => x.id !== target.id);
  if (swapPlayer) {
    myClub.squad = myClub.squad.filter((x) => x.id !== swapPlayer.id);
    swapPlayer.clubId = sellerClub.id;
    swapPlayer.listed = false;
    sellerClub.squad.push(swapPlayer);
  }
  const used = new Set(myClub.squad.map((x) => x.number));
  let num = target.number;
  if (used.has(num)) { num = 19; while (used.has(num) && num < 99) num++; }
  target.number = num;
  target.clubId = myClub.id;
  target.onLoanFrom = null;
  target.contract = 3;
  target.listed = false;
  target.morale = 86;
  myClub.squad.push(target);

  recalcClubRatings(myClub);
  recalcClubRatings(sellerClub);
  career.shortlist = career.shortlist.filter((id) => id !== target.id);
  career.careerStats.transfersDone = (career.careerStats.transfersDone || 0) + 1;
  career.ledger.unshift({
    season: career.season,
    dateIdx: career.dateIdx + 1,
    label: `Fichaje: ${target.short}${swapPlayer ? ` (+${swapPlayer.short})` : ''}`,
    amount: -cashOffer,
  });
  if (!career.careerStats.bestSign || target.ovr > career.careerStats.bestSign.ovr) {
    career.careerStats.bestSign = { name: target.name, ovr: target.ovr, fee: cashOffer };
  }
  addInbox(
    career,
    `¡Fichaje cerrado: ${target.name}!`,
    `Llega procedente de ${sellerClub.name} por $${cashOffer.toFixed(1)}M${swapPlayer ? ` y el pase de ${swapPlayer.short}` : ''}. Vestirá el #${target.number}.`,
    'success'
  );
  return { status: 'accepted', message: `¡${target.name} fichado por $${cashOffer.toFixed(1)}M!`, player: target };
}

export function counterIncomingOffer(career, offerId) {
  normalizeCareer(career);
  const offer = career.pendingOffers.find((o) => o.id === offerId);
  if (!offer) return { ok: false, msg: 'La oferta ya expiró.' };
  if (offer.countered) return { ok: false, msg: 'Ya renegociaste esta oferta.' };
  offer.countered = true;
  const rng = new RNG((hashString(offer.id) ^ (career.dateIdx * 43)) >>> 0);
  const chance = 0.62 + ((career.staff?.director || 1) - 1) * 0.09;
  if (rng.chance(chance)) {
    offer.amount = Math.round(offer.amount * 1.14 * 10) / 10;
    return { ok: true, msg: `${offer.buyerShort} aceptó subir su oferta por ${offer.playerShort} a $${offer.amount.toFixed(1)}M.` };
  }
  career.pendingOffers = career.pendingOffers.filter((o) => o.id !== offerId);
  return { ok: false, msg: `${offer.buyerShort} retiró su oferta tras pedir más dinero.` };
}

export function respondIncomingOffer(career, offerId, accept) {
  const idx = career.pendingOffers.findIndex((o) => o.id === offerId);
  if (idx < 0) return { ok: false, msg: 'La oferta ya expiró.' };
  const [offer] = career.pendingOffers.splice(idx, 1);
  if (!accept) {
    return { ok: true, msg: `Rechazaste la oferta de ${offer.buyerShort} por ${offer.playerShort}.` };
  }
  const myClub = career.clubs[career.clubId];
  const buyer = career.clubs[offer.buyerId];
  const p = myClub.squad.find((x) => x.id === offer.playerId);
  if (!p || !buyer) return { ok: false, msg: 'El jugador ya no pertenece al club.' };
  if (myClub.squad.length <= 13) return { ok: false, msg: 'Plantilla mínima alcanzada (13 jugadores).' };
  if (p.pos === 'GK' && myClub.squad.filter((x) => x.pos === 'GK').length <= 1) {
    return { ok: false, msg: 'No puedes vender a tu único portero.' };
  }
  myClub.squad = myClub.squad.filter((x) => x.id !== p.id);
  p.clubId = buyer.id;
  p.listed = false;
  buyer.squad.push(p);
  recalcClubRatings(myClub);
  recalcClubRatings(buyer);
  career.budget = Math.round((career.budget + offer.amount) * 10) / 10;
  career.ledger.unshift({ season: career.season, dateIdx: career.dateIdx + 1, label: `Venta: ${p.short} → ${buyer.short}`, amount: offer.amount });
  addInbox(career, `Venta completada: ${p.short}`, `${buyer.name} abonó $${offer.amount.toFixed(1)}M por ${p.name}.`, 'success');
  return { ok: true, msg: `Vendiste a ${p.short} por $${offer.amount.toFixed(1)}M.` };
}

function simSingleFixture(homeClub, awayClub, rng, allowDraw = true, diffMod = 0) {
  const hPow = homeClub.ovr + 2.2 + diffMod;
  const aPow = awayClub.ovr;
  const diff = (hPow - aPow) / 7;
  const expH = clamp(1.28 + diff * 0.55 + rng.range(-0.25, 0.35), 0.25, 4.2);
  const expA = clamp(1.05 - diff * 0.5 + rng.range(-0.25, 0.35), 0.2, 4.0);
  const poisson = (lam) => {
    let L = Math.exp(-lam), k = 0, p = 1;
    do { k++; p *= rng.next(); } while (p > L && k < 8);
    return k - 1;
  };
  const sa = poisson(expH), sb = poisson(expA);
  let pen = null;
  if (!allowDraw && sa === sb) {
    const pa = 3 + rng.int(0, 2);
    let pb = 3 + rng.int(0, 2);
    if (pa === pb) pb += rng.chance(0.5) ? 1 : -1;
    pen = [Math.max(1, pa), Math.max(1, pb)];
  }
  const pickScorers = (club, count) => {
    const list = [];
    const attackers = club.squad.filter((p) => p.pos !== 'GK' && p.injured <= 0 && p.suspended <= 0);
    if (!attackers.length) return list;
    const weighted = attackers.map((p) => ({
      p,
      w: (LINE_OF[p.pos] === 'ATT' ? 5 : LINE_OF[p.pos] === 'MID' ? 2.5 : 0.7) * (0.7 + p.ovr / 100),
    }));
    const tot = weighted.reduce((s, x) => s + x.w, 0) || 1;
    for (let g = 0; g < count; g++) {
      let r = rng.next() * tot, chosen = weighted[0].p;
      for (const x of weighted) { r -= x.w; if (r <= 0) { chosen = x.p; break; } }
      let assister = null;
      if (rng.chance(0.72) && attackers.length > 1) {
        const mates = attackers.filter((x) => x.id !== chosen.id);
        assister = rng.pick(mates);
      }
      list.push({ player: chosen, assister, minute: rng.int(2, 90) });
    }
    return list;
  };

  const goalsH = pickScorers(homeClub, sa);
  const goalsA = pickScorers(awayClub, sb);
  for (const p of [...homeClub.squad.slice(0, 11), ...awayClub.squad.slice(0, 11)]) p.stats.apps++;
  for (const g of goalsH) { g.player.stats.goals++; if (g.assister) g.assister.stats.assists++; }
  for (const g of goalsA) { g.player.stats.goals++; if (g.assister) g.assister.stats.assists++; }
  const gkH = homeClub.squad.find((x) => x.pos === 'GK');
  const gkA = awayClub.squad.find((x) => x.pos === 'GK');
  if (gkH) {
    if (sb === 0) gkH.stats.cleanSheets = (gkH.stats.cleanSheets || 0) + 1;
    gkH.stats.saves = (gkH.stats.saves || 0) + clamp(Math.round((sb === 0 ? 3 : 2) + rng.next() * 4.2 + (gkH.ovr - 74) * 0.08 - sb * 0.35), 1, 10);
  }
  if (gkA) {
    if (sa === 0) gkA.stats.cleanSheets = (gkA.stats.cleanSheets || 0) + 1;
    gkA.stats.saves = (gkA.stats.saves || 0) + clamp(Math.round((sa === 0 ? 3 : 2) + rng.next() * 4.2 + (gkA.ovr - 74) * 0.08 - sa * 0.35), 1, 10);
  }

  const winnerId = sa > sb ? homeClub.id : sb > sa ? awayClub.id : (pen ? (pen[0] > pen[1] ? homeClub.id : awayClub.id) : null);
  return { sa, sb, pen, winnerId, goalsH, goalsA };
}

function updateLeagueRow(row, gf, ga) {
  row.p++;
  row.gf += gf;
  row.ga += ga;
  if (gf > ga) { row.w++; row.pts += 3; row.form.push('V'); }
  else if (gf < ga) { row.l++; row.form.push('D'); }
  else { row.d++; row.pts += 1; row.form.push('E'); }
  if (row.form.length > 5) row.form.shift();
}

function maybeGenerateDecision(career, rng) {
  const unresolvedCount = career.inbox.filter((m) => m.kind === 'decision' && m.meta && !m.meta.resolved).length;
  if (unresolvedCount >= 2 || career.seasonDone || !rng.chance(0.45)) return;
  const myClub = career.clubs[career.clubId];
  const roll = rng.int(0, 3);
  if (roll === 0) {
    const young = myClub.squad.filter((p) => p.age <= 24 && p.lineupPref !== 'starter');
    const star = young.length ? rng.pick(young) : rng.pick(myClub.squad);
    if (!star) return;
    addInbox(career, `Charla con ${star.short}`, `${star.name} (#${star.number}) tocó la puerta de tu oficina pidiendo más protagonismo en el once titular.`, 'decision', {
      resolved: false,
      chosen: null,
      choices: [
        { label: `Garantizar titularidad a ${star.short}`, kind: 'player_happy', playerId: star.id },
        { label: 'Rotar según mérito semanal', kind: 'discipline_hold', playerId: star.id },
      ],
    });
  } else if (roll === 1) {
    addInbox(career, 'Atención a la Prensa', 'Los medios preguntan por el estado del equipo antes de la próxima jornada.', 'decision', {
      resolved: false,
      chosen: null,
      choices: [
        { label: 'Motivar al vestuario (+1 Forma)', kind: 'form_boost' },
        { label: 'Respaldo institucional (+6% Confianza)', kind: 'conf_up' },
      ],
    });
  } else if (roll === 2) {
    addInbox(career, 'Propuesta del Área Comercial', 'Un socio regional ofrece organizar un evento con hinchas antes del próximo partido.', 'decision', {
      resolved: false,
      chosen: null,
      choices: [
        { label: 'Aceptar evento (+$0.7M taquilla)', kind: 'budget_gain' },
        { label: 'Priorizar descanso (+10% Energía plantel)', kind: 'fit_boost' },
      ],
    });
  } else {
    addInbox(career, 'Jornada de Puertas Abiertas en Cantera', 'La Academia propone realizar una prueba regional de talentos.', 'decision', {
      resolved: false,
      chosen: null,
      choices: [
        { label: 'Captar nueva promesa', kind: 'youth_boost' },
        { label: 'Subir ánimo del plantel (+5 Moral)', kind: 'morale_up' },
      ],
    });
  }
}

function processClubAfterDate(career, rng, { isUserHome, userGF, userGA, userShootoutWin, opponentId, oppName, userCards = [], matchPlayersStats = [] }) {
  const myClub = career.clubs[career.clubId];
  const sp = SPONSORS.find((s) => s.id === career.sponsorId) || SPONSORS[1];
  const win = userGF > userGA || !!userShootoutWin;
  const draw = userGF === userGA && !userShootoutWin;

  // Finanzas semanales
  let income = sp.fixedPerMatch;
  if (win) income += sp.winBonus;
  if (userGA === 0) income += sp.cleanBonus;
  income += userGF * sp.goalBonus;
  if (isUserHome) {
    const gate = (0.38 + career.facilities.stadium * 0.24) * (0.85 + career.boardConfidence / 350);
    income += gate;
  }
  const wageBill = Math.round(myClub.squad.reduce((s, p) => s + p.wage, 0) * 0.00055 * 100) / 100;
  const net = Math.round((income - wageBill) * 100) / 100;
  career.budget = Math.max(0, Math.round((career.budget + net) * 10) / 10);
  career.ledger.unshift({
    season: career.season,
    dateIdx: career.dateIdx + 1,
    label: `Jornada ${career.dateIdx + 1} (Taquilla/Patr. - Salarios)`,
    amount: net,
  });
  if (career.ledger.length > 28) career.ledger.length = 28;

  // H2H
  career.h2h.unshift({ season: career.season, oppId: opponentId, oppName, gf: userGF, ga: userGA, win });
  if (career.h2h.length > 30) career.h2h.length = 30;
  if (win) {
    const diff = userGF - userGA;
    const bw = career.careerStats.biggestWin;
    if (!bw || diff > bw.diff || (diff === bw.diff && userGF > bw.gf)) {
      career.careerStats.biggestWin = { oppName, score: `${userGF}-${userGA}`, diff, gf: userGF };
    }
  }

  // Recuperación, fatiga, tarjetas y lesiones (con bonus de Preparador Físico + Cuerpo Médico)
  const medBonus = (career.facilities.medical - 1) * 0.05 + ((career.staff?.fitness || 1) - 1) * 0.04;
  const playedIds = new Set(matchPlayersStats.map((x) => x.id));
  const cardMap = new Map();
  for (const c of userCards) cardMap.set(c.id, c);

  for (const p of myClub.squad) {
    if (p.injured > 0) p.injured--;
    if (p.suspended > 0) p.suspended--;
    if (playedIds.has(p.id)) {
      const mInfo = matchPlayersStats.find((x) => x.id === p.id);
      const drop = mInfo && typeof mInfo.fatigue === 'number' ? Math.max(0.08, mInfo.fatigue * 0.44) : 0.14;
      p.fitness = clamp(p.fitness - drop + 0.08 + medBonus, 0.45, 1.0);
      p.form = win ? clamp((p.form || 0) + 1, -2, 2) : draw ? p.form : clamp((p.form || 0) - 1, -2, 2);
      p.morale = clamp(p.morale + (win ? 3 : draw ? 0 : -3), 40, 100);
    } else {
      p.fitness = clamp(p.fitness + 0.25 + medBonus, 0.5, 1.0);
      if (p.lineupPref === 'starter') p.morale = clamp(p.morale + 1, 40, 100);
    }
    const c = cardMap.get(p.id);
    if (c) {
      if (c.red) {
        p.stats.red++;
        const isSecondYellow = (c.yellow || 0) >= 2;
        const banMatches = isSecondYellow ? 1 : 2;
        p.suspended = Math.max(p.suspended, banMatches);
        if (isSecondYellow) p.yellowAcc = 0;
        addInbox(
          career,
          `Sanción: ${p.short} (${banMatches} ${banMatches === 1 ? 'fecha' : 'fechas'})`,
          isSecondYellow
            ? `Por doble amarilla, ${p.name} cumplirá 1 partido de suspensión.`
            : `Tras su tarjeta roja directa, ${p.name} cumplirá 2 partidos de suspensión.`,
          'alert',
        );
      } else if (c.yellow > 0) {
        p.stats.yellow += c.yellow;
        p.yellowAcc += c.yellow;
        if (p.yellowAcc >= 3) {
          p.yellowAcc = 0;
          p.suspended = Math.max(p.suspended, 1);
          addInbox(career, `Acumulación de amarillas: ${p.short}`, `${p.name} alcanzó 3 tarjetas amarillas y descansará por sanción la próxima fecha.`, 'alert');
        }
      }
    }
    const mInfo = playedIds.has(p.id) ? matchPlayersStats.find((x) => x.id === p.id) : null;
    const minsPlayed = mInfo && typeof mInfo.minutes === 'number' ? mInfo.minutes : (playedIds.has(p.id) ? 75 : 0);
    const minsFactor = clamp(minsPlayed / 90, 0.25, 1.35);
    const fatFactor = p.fitness < 0.88 ? 1 + clamp((0.88 - p.fitness) * 2.6, 0, 2.3) : 0.45;
    const medDiv = career.facilities.medical + ((career.staff?.fitness || 1) - 1) * 0.45;
    const injRisk = clamp((0.032 * minsFactor * fatFactor) / medDiv, 0.005, 0.28);
    if (playedIds.has(p.id) && p.injured === 0 && (p.fitness < 0.82 || minsPlayed >= 65) && rng.chance(injRisk)) {
      const severe = p.fitness < 0.56 && minsPlayed >= 75 && rng.chance(0.32);
      const med = !severe && p.fitness < 0.68 && rng.chance(0.45);
      p.injured = severe ? rng.int(3, 5) : med ? rng.int(2, 3) : 1;
      const injName = severe ? 'lesión muscular grave' : med ? 'esguince / distensión' : 'sobrecarga muscular';
      addInbox(
        career,
        `Parte médico: ${p.short}`,
        `${p.name} (${Math.round(minsPlayed)} min, ${Math.round(p.fitness * 100)}% forma) sufrió ${injName} y será baja ${p.injured} ${p.injured === 1 ? 'partido' : 'partidos'}.`,
        'alert',
      );
    }
  }

  career.boardConfidence = clamp(career.boardConfidence + (win ? 4 : draw ? 0 : -4) + (userGF - userGA), 15, 100);
  career.managerPrestige = Math.round(clamp((career.managerPrestige || 2.0) + (win ? 0.08 : draw ? 0.01 : -0.05), 1.0, 5.0) * 10) / 10;
  career.matchBonusActive = false;

  // Ofertas entrantes
  if (isTransferWindowOpen(career) && career.pendingOffers.length < 3 && rng.chance(0.45)) {
    const candidates = myClub.squad.filter((p) => !p.onLoanFrom && (p.listed || (p.ovr >= 78 && rng.chance(0.35))));
    if (candidates.length) {
      const target = rng.pick(candidates);
      const buyers = Object.values(career.clubs).filter((c) => c.id !== myClub.id && c.ovr >= target.ovr - 6);
      if (buyers.length) {
        const buyer = rng.pick(buyers);
        const mult = target.listed ? rng.range(0.92, 1.08) : rng.range(1.05, 1.25);
        const amount = Math.round(target.value * mult * 10) / 10;
        const offer = {
          id: `off-${career.nextMsgId++}`,
          buyerId: buyer.id,
          buyerShort: buyer.short,
          buyerName: buyer.name,
          playerId: target.id,
          playerShort: target.short,
          playerName: target.name,
          ovr: target.ovr,
          amount,
          countered: false,
        };
        career.pendingOffers.push(offer);
        addInbox(career, `Oferta por ${target.short}: $${amount.toFixed(1)}M`, `${buyer.name} quiere fichar a ${target.name} (${target.ovr} MED). Revisa Fichajes → Ofertas Recibidas.`, 'offer');
      }
    }
  }

  // Canterano espontáneo
  if (career.youth.length < 5 && rng.chance(0.22 + (career.facilities.academy - 1) * 0.1)) {
    const y = generateYouthProspect(career, rng, 0);
    career.youth.push(y);
    addInbox(career, `Nueva joya en Academia: ${y.short}`, `Los ojeadores descubrieron a ${y.name} (${y.pos}, ${y.pot} POT).`, 'info');
  }

  maybeGenerateDecision(career, rng);
}

function simulateLeagueRoundOtherMatches(career, roundIdx, skipMatchIdx, division, rng) {
  const rounds = division === 2 ? career.secondLeagueRounds : career.leagueRounds;
  const tbl = division === 2 ? career.secondTable : career.table;
  const round = rounds[roundIdx] || [];
  for (let i = 0; i < round.length; i++) {
    if (division === career.userDivision && i === skipMatchIdx) continue;
    const m = round[i];
    if (m.played) continue;
    const sim = simSingleFixture(career.clubs[m.a], career.clubs[m.b], rng, true, 0);
    m.sa = sim.sa; m.sb = sim.sb; m.played = true;
    updateLeagueRow(tbl[m.a], sim.sa, sim.sb);
    updateLeagueRow(tbl[m.b], sim.sb, sim.sa);
  }
}

function finalizeCareerMatchResult(career, fixture, res, userCards = [], playedStats = [], mvpName = null) {
  normalizeCareer(career);
  const rng = new RNG((career.seed ^ ((career.dateIdx + 1) * 6151) ^ (res.sa * 31 + res.sb)) >>> 0);
  const myClub = career.clubs[career.clubId];
  const oppClub = career.clubs[fixture.opponentId];
  const userGF = fixture.isHome ? res.sa : res.sb;
  const userGA = fixture.isHome ? res.sb : res.sa;
  const userShootoutWin = !!(res.pen && res.winnerId === career.clubId);

  if (fixture.type === 'LIGA') {
    const userDiv = fixture.division || career.userDivision || 1;
    const rounds = userDiv === 2 ? career.secondLeagueRounds : career.leagueRounds;
    const tbl = userDiv === 2 ? career.secondTable : career.table;
    const um = rounds[fixture.roundNum][fixture.matchIdx];
    um.sa = res.sa; um.sb = res.sb; um.played = true;
    updateLeagueRow(tbl[um.a], um.sa, um.sb);
    updateLeagueRow(tbl[um.b], um.sb, um.sa);
    // Simular ambas divisiones
    simulateLeagueRoundOtherMatches(career, fixture.roundNum, fixture.matchIdx, userDiv, rng);
    simulateLeagueRoundOtherMatches(career, fixture.roundNum, -1, userDiv === 1 ? 2 : 1, rng);
  } else if (fixture.type === 'COPA' && career.cup) {
    const rIdx = fixture.roundNum;
    const round = career.cup.rounds[rIdx];
    const um = round[fixture.matchIdx];
    um.sa = res.sa; um.sb = res.sb; um.pen = res.pen || null;
    um.winner = res.winnerId || (um.sa >= um.sb ? um.a : um.b);
    for (let i = 0; i < round.length; i++) {
      if (i === fixture.matchIdx) continue;
      const m = round[i];
      if (m.winner) continue;
      const sim = simSingleFixture(career.clubs[m.a], career.clubs[m.b], rng, false, 0);
      m.sa = sim.sa; m.sb = sim.sb; m.pen = sim.pen; m.winner = sim.winnerId;
    }
    if (rIdx < 2) {
      const nextR = career.cup.rounds[rIdx + 1];
      for (let i = 0; i < nextR.length; i++) {
        nextR[i].a = round[i * 2].winner;
        nextR[i].b = round[i * 2 + 1].winner;
      }
      career.cup.round = rIdx + 1;
    } else {
      career.cup.round = 3;
      career.cup.championId = um.winner;
      if (um.winner === career.clubId) {
        const sp = SPONSORS.find((s) => s.id === career.sponsorId) || SPONSORS[1];
        const cupTitle = career.cup.name || (career.region === 'eu' ? 'Champions League' : 'Copa Libertadores');
        const prize = Math.round((4.5 + sp.titleBonus * 0.65) * 10) / 10;
        career.budget = Math.round((career.budget + prize) * 10) / 10;
        career.trophies.unshift({ season: career.season, name: cupTitle, club: myClub.name });
        career.careerStats.titles++;
        career.boardConfidence = clamp(career.boardConfidence + 18, 0, 100);
        addInbox(career, `¡CAMPEÓN DE LA ${cupTitle.toUpperCase()}!`, `Levantaste el trofeo continental y recibiste $${prize.toFixed(1)}M en premios.`, 'success');
      }
    }
  } else if (fixture.type === 'SUPERCOPA') {
    const cur = career.dates[career.dateIdx];
    cur.sa = res.sa; cur.sb = res.sb; cur.pen = res.pen || null;
    cur.winner = res.winnerId || (res.sa >= res.sb ? cur.a : cur.b);
    if (cur.winner === career.clubId) {
      const sMeta = getRegionalCupMeta(career.region || getTeamRegion(career.clubId), 'top');
      career.budget = Math.round((career.budget + 2.5) * 10) / 10;
      career.trophies.unshift({ season: career.season, name: sMeta.superName, club: myClub.name });
      career.careerStats.titles++;
      addInbox(career, `¡Campeón de la ${sMeta.superName}!`, 'Arrancas la temporada levantando un título oficial (+$2.5M).', 'success');
    }
  }

  const cs = career.careerStats;
  cs.played++;
  cs.gf += userGF;
  cs.ga += userGA;
  if (userGF > userGA || userShootoutWin) cs.won++;
  else if (userGF < userGA || (res.pen && !userShootoutWin)) cs.lost++;
  else cs.drawn++;

  processClubAfterDate(career, rng, {
    isUserHome: fixture.isHome,
    userGF, userGA, userShootoutWin,
    opponentId: fixture.opponentId,
    oppName: oppClub?.short || '',
    userCards,
    matchPlayersStats: playedStats,
  });

  career.lastMatchReport = {
    label: fixture.label,
    homeName: career.clubs[fixture.homeId].name,
    awayName: career.clubs[fixture.awayId].name,
    sa: res.sa,
    sb: res.sb,
    pen: res.pen || null,
    mvp: mvpName,
  };

  career.dateIdx++;
  career.trainedThisWeek = false;
  if (career.dateIdx >= career.dates.length) {
    finishSeason(career, rng);
  }
}

export function simulateUserMatch(career) {
  normalizeCareer(career);
  const fixture = getNextUserFixture(career);
  if (!fixture) return { ok: false, msg: 'No hay partido programado para tu club en esta fecha.' };
  const diffBias = { facil: 5, normal: 0, dificil: -2.5, experto: -4.5, imposible: -7 }[career.difficulty] || 0;
  const bonus = career.matchBonusActive ? 1.8 : 0;
  const rng = new RNG((career.seed ^ ((career.dateIdx + 1) * 4099) ^ Date.now()) >>> 0);
  const home = career.clubs[fixture.homeId];
  const away = career.clubs[fixture.awayId];
  const sim = simSingleFixture(home, away, rng, fixture.tiebreaker === 'none', fixture.isHome ? (diffBias + bonus) : -(diffBias + bonus));

  const userClub = career.clubs[career.clubId];
  const userCards = [];
  for (const p of userClub.squad.slice(0, 11)) {
    if (rng.chance(0.11)) userCards.push({ id: p.id, yellow: 1, red: false });
  }
  const playedStats = userClub.squad.slice(0, 11).map((p) => ({ id: p.id, fatigue: 0.34 }));
  const mvpPool = (sim.winnerId === career.clubId ? userClub : career.clubs[fixture.opponentId]).squad.slice(0, 11);
  const mvp = mvpPool.sort((a, b) => b.ovr - a.ovr)[0];

  finalizeCareerMatchResult(career, fixture, sim, userCards, playedStats, mvp ? mvp.name : null);
  return { ok: true, report: career.lastMatchReport };
}

// =========================================================================
// SIMULADOR VISUAL 2D FC IQ (MINUTO A MINUTO CON CAMBIOS Y ÓRDENES)
// =========================================================================
export function createLiveSimSession(career) {
  normalizeCareer(career);
  const fixture = getNextUserFixture(career);
  if (!fixture) return null;
  const home = career.clubs[fixture.homeId];
  const away = career.clubs[fixture.awayId];
  const userClub = career.clubs[career.clubId];
  const avail = userClub.squad
    .filter((p) => p.injured <= 0 && p.suspended <= 0)
    .sort((a, b) => {
      const pa = a.lineupPref === 'starter' ? 30 : a.lineupPref === 'bench' ? -30 : 0;
      const pb = b.lineupPref === 'starter' ? 30 : b.lineupPref === 'bench' ? -30 : 0;
      return (b.ovr + pb) - (a.ovr + pa);
    });
  const starters = avail.slice(0, 11);
  const bench = avail.slice(11, 18);

  return {
    fixture,
    homeName: home.name,
    homeShort: home.short,
    awayName: away.name,
    awayShort: away.short,
    minute: 0,
    maxMin: 90,
    sa: 0,
    sb: 0,
    pen: null,
    mentality: clamp(career.tactics.mentality || 0, -2, 2),
    instruction: 'balanced',
    ballZone: 50,
    ballLane: 50,
    momentum: 0,
    possH: 50,
    shotsH: 0,
    shotsA: 0,
    xgH: 0,
    xgA: 0,
    liveSubsLeft: 5,
    liveSubBoost: 0,
    subsMade: [],
    onPitchIds: starters.map((p) => p.id),
    benchIds: bench.map((p) => p.id),
    events: [{ min: 0, text: `Inicio del encuentro: ${home.short} vs ${away.short}.`, kind: 'info' }],
    scorersH: [],
    scorersA: [],
    userCardsMap: {},
    done: false,
    committed: false,
  };
}

export function setLiveInstruction(session, instrId) {
  if (!session || !LIVE_INSTRUCTIONS.some((i) => i.id === instrId)) return false;
  session.instruction = instrId;
  return true;
}

export function makeLiveSub(career, session, outId, benchId) {
  if (!session || session.done) return { ok: false, msg: 'El partido ya terminó.' };
  if (session.liveSubsLeft <= 0) return { ok: false, msg: 'Agotaste las 5 sustituciones.' };
  const userClub = career.clubs[career.clubId];
  const outIdx = session.onPitchIds.indexOf(outId);
  const inIdx = session.benchIds.indexOf(benchId);
  if (outIdx < 0 || inIdx < 0) return { ok: false, msg: 'Selección de cambio inválida.' };
  const pOut = userClub.squad.find((x) => x.id === outId);
  const pIn = userClub.squad.find((x) => x.id === benchId);
  if (!pOut || !pIn) return { ok: false, msg: 'Jugador no encontrado.' };
  if (pOut.pos === 'GK' && pIn.pos !== 'GK') return { ok: false, msg: 'Solo otro portero puede reemplazar al arquero.' };

  session.onPitchIds[outIdx] = benchId;
  session.benchIds.splice(inIdx, 1);
  session.liveSubsLeft--;
  session.liveSubBoost = clamp((session.liveSubBoost || 0) + 0.7, 0, 3.2);
  session.subsMade.push({ outId, inId: benchId, min: session.minute });
  session.events.unshift({ min: session.minute, text: `Cambio en ${userClub.short}: entra ${pIn.short} (#${pIn.number}) por ${pOut.short}.`, kind: 'info' });
  return { ok: true, msg: `${pIn.short} ingresó por ${pOut.short}.` };
}

export function stepLiveSimMinute(career, session, stepCount = 1) {
  if (!session || session.done) return session;
  const f = session.fixture;
  const home = career.clubs[f.homeId];
  const away = career.clubs[f.awayId];
  const userIsHome = f.isHome;
  const instr = LIVE_INSTRUCTIONS.find((i) => i.id === session.instruction) || LIVE_INSTRUCTIONS[0];
  const tacFit = computeTacticalFit(career);
  const iqBoost = (tacFit.pct - 72) * 0.04;
  const rng = new RNG((career.seed ^ ((career.dateIdx + 1) * 8191) ^ (session.minute * 131 + session.mentality + 9)) >>> 0);

  const pickActor = (club, attBias = true) => {
    const isUser = club.id === career.clubId;
    let avail = club.squad.filter((p) => p.pos !== 'GK' && p.injured <= 0 && p.suspended <= 0);
    if (isUser && session.onPitchIds?.length) {
      const onP = avail.filter((p) => session.onPitchIds.includes(p.id));
      if (onP.length) avail = onP;
    }
    if (!avail.length) return club.squad[0];
    if (!attBias) return rng.pick(avail);
    const att = avail.filter((p) => LINE_OF[p.pos] === 'ATT' || LINE_OF[p.pos] === 'MID');
    return att.length && rng.chance(0.82) ? rng.pick(att) : rng.pick(avail);
  };

  for (let s = 0; s < stepCount && !session.done; s++) {
    session.minute++;
    const m = session.minute;
    const diffBias = { facil: 3.5, normal: 0, dificil: -2, experto: -3.5, imposible: -5.5 }[career.difficulty] || 0;
    const bonus = career.matchBonusActive ? 1.8 : 0;
    const uMent = session.mentality; // -2..+2
    const uBoost = diffBias + bonus + iqBoost + (session.liveSubBoost || 0) + instr.attMod + uMent * 1.4;
    const hBonus = userIsHome ? uBoost : (-uMent * 0.9);
    const aBonus = !userIsHome ? uBoost : (-uMent * 0.9);
    const hStr = home.ovr + 2.0 + hBonus;
    const aStr = away.ovr + aBonus;

    const possShift = clamp((hStr - aStr) * 0.85 + (userIsHome ? instr.possMod : -instr.possMod) * 0.45, -18, 18);
    session.possH = Math.round(clamp(50 + possShift + rng.range(-3, 3), 30, 70));

    // Movimiento táctico en cancha 2D (Visual Sim)
    const dirBias = ((session.possH - 50) * 0.72) + rng.range(-24, 24);
    session.ballZone = Math.round(clamp(50 + dirBias, 10, 90));
    session.ballLane = Math.round(clamp((session.ballLane || 50) * 0.55 + rng.range(16, 84) * 0.45, 16, 84));
    session.momentum = clamp((session.momentum || 0) * 0.82 + (session.ballZone - 50) * 0.014, -1, 1);

    const attRateH = clamp(0.068 + (hStr - aStr) * 0.004 + (userIsHome ? uMent * 0.011 : 0), 0.025, 0.16);
    const attRateA = clamp(0.062 + (aStr - hStr) * 0.004 + (!userIsHome ? uMent * 0.011 : 0), 0.025, 0.16);

    // Ataque Local
    if (rng.chance(attRateH)) {
      session.shotsH++;
      session.ballZone = Math.round(rng.range(74, 92));
      const xg = rng.range(0.06, 0.36);
      session.xgH = Math.round((session.xgH + xg) * 100) / 100;
      const shooter = pickActor(home, true);
      if (rng.chance(clamp(0.18 + (hStr - aStr) * 0.011, 0.09, 0.34))) {
        session.sa++;
        session.momentum = clamp(session.momentum + 0.5, -1, 1);
        const mate = pickActor(home, false);
        session.scorersH.push({ player: shooter, assister: mate && mate.id !== shooter.id && rng.chance(0.7) ? mate : null });
        session.events.unshift({ min: m, text: `¡GOL DE ${home.short}! ${shooter.short} define tras gran jugada.`, kind: 'goal' });
      } else if (rng.chance(0.45)) {
        session.events.unshift({ min: m, text: `Ocasión clara de ${shooter.short} (${home.short}), ataja el arquero.`, kind: 'shot' });
      }
    }

    // Ataque Visitante
    if (rng.chance(attRateA)) {
      session.shotsA++;
      session.ballZone = Math.round(rng.range(8, 26));
      const xg = rng.range(0.06, 0.36);
      session.xgA = Math.round((session.xgA + xg) * 100) / 100;
      const shooter = pickActor(away, true);
      if (rng.chance(clamp(0.17 + (aStr - hStr) * 0.011, 0.09, 0.34))) {
        session.sb++;
        session.momentum = clamp(session.momentum - 0.5, -1, 1);
        const mate = pickActor(away, false);
        session.scorersA.push({ player: shooter, assister: mate && mate.id !== shooter.id && rng.chance(0.7) ? mate : null });
        session.events.unshift({ min: m, text: `¡GOL DE ${away.short}! ${shooter.short} marca para el visitante.`, kind: 'goal' });
      } else if (rng.chance(0.45)) {
        session.events.unshift({ min: m, text: `Remate peligroso de ${shooter.short} (${away.short}).`, kind: 'shot' });
      }
    }

    // Tarjeta ocasional al usuario
    if (rng.chance(0.018 + (uMent < 0 ? 0.005 : 0))) {
      const userClub = career.clubs[career.clubId];
      const off = pickActor(userClub, false);
      if (off) {
        const rec = session.userCardsMap[off.id] || (session.userCardsMap[off.id] = { id: off.id, yellow: 0, red: false });
        if (!rec.red) {
          rec.yellow++;
          if (rec.yellow >= 2) {
            rec.red = true;
            session.events.unshift({ min: m, text: `Tarjeta roja por doble amarilla para ${off.short} (${userClub.short}).`, kind: 'card' });
          } else {
            session.events.unshift({ min: m, text: `Tarjeta amarilla para ${off.short} (${userClub.short}).`, kind: 'card' });
          }
        }
      }
    }

    if (m === 45) session.events.unshift({ min: 45, text: `Descanso: ${home.short} ${session.sa} - ${session.sb} ${away.short}.`, kind: 'info' });

    if (m >= session.maxMin) {
      if (f.tiebreaker !== 'none' && session.sa === session.sb && session.maxMin === 90) {
        session.maxMin = 120;
        session.events.unshift({ min: 90, text: `Empate ${session.sa}-${session.sb}. ¡El partido va a prórroga!`, kind: 'info' });
      } else {
        if (f.tiebreaker !== 'none' && session.sa === session.sb) {
          const pa = 3 + rng.int(0, 2);
          let pb = 3 + rng.int(0, 2);
          if (pa === pb) pb += rng.chance(0.5) ? 1 : -1;
          session.pen = [Math.max(1, pa), Math.max(1, pb)];
          session.events.unshift({ min: session.maxMin, text: `Tanda de penaltis: ${home.short} ${session.pen[0]} - ${session.pen[1]} ${away.short}.`, kind: 'goal' });
        } else {
          session.events.unshift({ min: session.maxMin, text: `Final del encuentro: ${home.short} ${session.sa} - ${session.sb} ${away.short}.`, kind: 'info' });
        }
        session.done = true;
      }
    }
  }
  if (session.events.length > 36) session.events.length = 36;
  return session;
}

export function commitLiveSimResult(career, session) {
  if (!session || !session.done || session.committed) return null;
  session.committed = true;
  const f = session.fixture;
  const home = career.clubs[f.homeId];
  const away = career.clubs[f.awayId];
  const userClub = career.clubs[career.clubId];
  const instr = LIVE_INSTRUCTIONS.find((i) => i.id === session.instruction) || LIVE_INSTRUCTIONS[0];

  const userUsed = new Set(session.onPitchIds || []);
  for (const sm of (session.subsMade || [])) userUsed.add(sm.outId);
  const userStarterPool = userUsed.size ? userClub.squad.filter((p) => userUsed.has(p.id)) : userClub.squad.slice(0, 11);
  const oppClub = f.isHome ? away : home;

  for (const p of [...userStarterPool, ...oppClub.squad.slice(0, 11)]) p.stats.apps++;
  for (const g of session.scorersH) { g.player.stats.goals++; if (g.assister) g.assister.stats.assists++; }
  for (const g of session.scorersA) { g.player.stats.goals++; if (g.assister) g.assister.stats.assists++; }
  const gkH = home.squad.find((x) => x.pos === 'GK');
  const gkA = away.squad.find((x) => x.pos === 'GK');
  if (gkH) {
    if (session.sb === 0) gkH.stats.cleanSheets = (gkH.stats.cleanSheets || 0) + 1;
    gkH.stats.saves = (gkH.stats.saves || 0) + clamp(Math.round((session.sb === 0 ? 3.5 : 2.2) + Math.random() * 4 - session.sb * 0.3), 1, 10);
  }
  if (gkA) {
    if (session.sa === 0) gkA.stats.cleanSheets = (gkA.stats.cleanSheets || 0) + 1;
    gkA.stats.saves = (gkA.stats.saves || 0) + clamp(Math.round((session.sa === 0 ? 3.5 : 2.2) + Math.random() * 4 - session.sa * 0.3), 1, 10);
  }

  const winnerId = session.sa > session.sb
    ? home.id
    : session.sb > session.sa
      ? away.id
      : (session.pen ? (session.pen[0] > session.pen[1] ? home.id : away.id) : null);

  const userCards = Object.values(session.userCardsMap);
  const baseFat = (session.maxMin > 90 ? 0.44 : 0.34) + (instr.fatMod || 0);
  const playedStats = userStarterPool.map((p) => ({
    id: p.id,
    fatigue: session.subsMade?.some((sm) => sm.inId === p.id) ? baseFat * 0.55 : baseFat,
  }));
  const mvpScorer = (f.isHome ? session.scorersH[0]?.player : session.scorersA[0]?.player);
  const mvpName = mvpScorer ? mvpScorer.name : userStarterPool.sort((a, b) => b.ovr - a.ovr)[0]?.name || null;

  finalizeCareerMatchResult(career, f, { sa: session.sa, sb: session.sb, pen: session.pen, winnerId }, userCards, playedStats, mvpName);
  return career.lastMatchReport;
}

export function advanceNonUserDate(career) {
  normalizeCareer(career);
  if (career.seasonDone) return { ok: false };
  const cur = career.dates[career.dateIdx];
  if (!cur || getNextUserFixture(career)) return { ok: false };
  const rng = new RNG((career.seed ^ ((career.dateIdx + 1) * 9137)) >>> 0);

  if (cur.type === 'LIGA') {
    simulateLeagueRoundOtherMatches(career, cur.round, -1, 1, rng);
    simulateLeagueRoundOtherMatches(career, cur.round, -1, 2, rng);
  } else if (cur.type === 'COPA' && career.cup) {
    const rIdx = cur.round;
    const round = career.cup.rounds[rIdx];
    for (const m of round) {
      if (m.winner || !m.a || !m.b) continue;
      const sim = simSingleFixture(career.clubs[m.a], career.clubs[m.b], rng, false, 0);
      m.sa = sim.sa; m.sb = sim.sb; m.pen = sim.pen; m.winner = sim.winnerId;
    }
    if (rIdx < 2) {
      const nextR = career.cup.rounds[rIdx + 1];
      for (let i = 0; i < nextR.length; i++) {
        nextR[i].a = round[i * 2].winner;
        nextR[i].b = round[i * 2 + 1].winner;
      }
      career.cup.round = rIdx + 1;
    } else {
      career.cup.round = 3;
      career.cup.championId = round[0].winner;
      const cupTitle = career.cup.name || 'Copa Internacional';
      addInbox(career, `Campeón de Copa: ${career.clubs[career.cup.championId]?.name}`, `Finalizó la ${cupTitle} de esta temporada.`, 'info');
    }
  }

  const myClub = career.clubs[career.clubId];
  for (const p of myClub.squad) {
    if (p.injured > 0) p.injured--;
    p.fitness = clamp(p.fitness + 0.25, 0.5, 1.0);
  }
  career.dateIdx++;
  career.trainedThisWeek = false;
  if (career.dateIdx >= career.dates.length) finishSeason(career, rng);
  return { ok: true };
}

export function recordPlayedMatch(career, match, winnerSide) {
  normalizeCareer(career);
  const fixture = getNextUserFixture(career);
  if (!fixture || !match) return null;
  const [h, a] = match.teams;
  const userSide = fixture.isHome ? 0 : 1;
  const userTeam = match.teams[userSide];
  const myClub = career.clubs[career.clubId];
  const oppClub = career.clubs[fixture.opponentId];

  const addGoalsFromSide = (teamObj, clubObj) => {
    const scorers = match.scorers.filter((s) => s.team === teamObj && !s.own);
    const rng = new RNG((match.tick + 17) >>> 0);
    for (const s of scorers) {
      const cp = clubObj.squad.find((x) => x.id === s.scorer.data.id);
      if (cp) cp.stats.goals++;
      if (s.assister) {
        const ap = clubObj.squad.find((x) => x.id === s.assister.data.id);
        if (ap) ap.stats.assists++;
      } else {
        const mates = clubObj.squad.filter((x) => x.id !== cp?.id && x.pos !== 'GK');
        if (mates.length && rng.chance(0.5)) rng.pick(mates).stats.assists++;
      }
    }
    const gkObj = clubObj.squad.find((x) => x.id === teamObj.gk?.data?.id) || clubObj.squad.find((x) => x.pos === 'GK');
    if (gkObj) {
      if (teamObj.opponent.score === 0) gkObj.stats.cleanSheets = (gkObj.stats.cleanSheets || 0) + 1;
      const realSaves = teamObj.gk?.matchStats?.saves || 0;
      gkObj.stats.saves = (gkObj.stats.saves || 0) + realSaves;
    }
  };
  addGoalsFromSide(userTeam, myClub);
  addGoalsFromSide(userTeam.opponent, oppClub);

  const playedStats = [];
  const userCards = [];
  for (const p of [...userTeam.players, ...userTeam.dismissed]) {
    const cp = myClub.squad.find((x) => x.id === p.data.id);
    if (cp) {
      cp.stats.apps++;
      if (p.matchStats) cp.stats.passesOk = (cp.stats.passesOk || 0) + (p.matchStats.passesOk || 0);
    }
    playedStats.push({ id: p.data.id, fatigue: p.fatigue, minutes: Math.round(p.minutesPlayed || 45) });
    if (p.sentOff || p.yellow > 0) userCards.push({ id: p.data.id, yellow: p.yellow, red: !!p.sentOff });
  }
  for (const d of (userTeam.subbedOut || [])) {
    const cp = myClub.squad.find((x) => x.id === d.id);
    if (cp) {
      cp.stats.apps++;
      if (d.matchStats) cp.stats.passesOk = (cp.stats.passesOk || 0) + (d.matchStats.passesOk || 0);
    }
    playedStats.push({ id: d.id, fatigue: d.fatigue ?? 0.28, minutes: Math.round(d.minutesPlayed || 35) });
    if (d.sentOff || d.yellow > 0) userCards.push({ id: d.id, yellow: d.yellow || 0, red: !!d.sentOff });
  }

  let pen = null;
  let winnerId = null;
  if (match.shootout) {
    pen = [...match.shootout.score];
    winnerId = winnerSide !== null ? (winnerSide === 0 ? fixture.homeId : fixture.awayId) : (pen[0] >= pen[1] ? fixture.homeId : fixture.awayId);
  } else if (winnerSide !== null) {
    winnerId = winnerSide === 0 ? fixture.homeId : fixture.awayId;
  } else if (h.score !== a.score) {
    winnerId = h.score > a.score ? fixture.homeId : fixture.awayId;
  }

  const mvp = match.manOfTheMatch ? match.manOfTheMatch() : null;
  if (mvp) {
    const mp = myClub.squad.find((x) => x.name === mvp.name);
    if (mp) mp.stats.mvp++;
  }

  finalizeCareerMatchResult(career, fixture, { sa: h.score, sb: a.score, pen, winnerId }, userCards, playedStats, mvp ? mvp.name : null);
  return {
    leagueChampion: !!(career.seasonDone && career.userDivision === 1 && career.lastChampLeague === career.clubId),
    cupChampion: !!(career.seasonDone && career.lastChampCup === career.clubId),
    doubleChampion: !!(career.seasonDone && career.userDivision === 1 && career.lastChampLeague === career.clubId && career.lastChampCup === career.clubId),
    promoted: !!(career.seasonDone && career.seasonSummary?.promoted),
  };
}

function finishSeason(career) {
  normalizeCareer(career);
  career.seasonDone = true;
  const table1 = sortedStandings(career, 1);
  const table2 = sortedStandings(career, 2);
  const userDiv = career.userDivision || 1;
  const userTable = userDiv === 2 ? table2 : table1;

  const champLeague = table1[0]?.id || career.leagueIds[0];
  const champSecond = table2[0]?.id || career.secondLeagueIds[0];
  const champCup = career.cup?.championId || null;
  career.lastChampLeague = champLeague;
  career.lastChampCup = champCup;

  const userRank = Math.max(1, userTable.findIndex((r) => r.id === career.clubId) + 1);
  const userRow = userTable[userRank - 1];
  const myClub = career.clubs[career.clubId];
  const sp = SPONSORS.find((s) => s.id === career.sponsorId) || SPONSORS[1];
  const region = career.region || getTeamRegion(career.clubId);

  const posPrize = Math.round(clamp((userTable.length + 1 - userRank) * (userDiv === 1 ? 0.9 : 0.65), 0.8, 12.0) * 10) / 10;
  let titleBonus = 0;
  const swapCount = Math.min(2, Math.max(1, Math.floor(Math.min(table1.length, table2.length) / 3)));
  const wonLeague = userDiv === 1 && champLeague === career.clubId;
  const wonSecond = userDiv === 2 && champSecond === career.clubId;
  const promoted = userDiv === 2 && userRank <= swapCount;
  const relegated = userDiv === 1 && table1.length >= 5 && userRank > table1.length - swapCount;

  // Clasificación a Copas Internacionales (SOLO Top 3 de Primera División)
  let cupQualification = { qualified: false, cupId: null, cupName: null, cupType: null, rank: userRank };
  if (userDiv === 1 && !relegated && userRank <= 3) {
    const cType = userRank === 3 ? 'sub' : 'top';
    const cMeta = getRegionalCupMeta(region, cType);
    cupQualification = { qualified: true, cupId: cMeta.id, cupName: cMeta.name, cupType: cType, rank: userRank };
  }
  career.cupQualification = cupQualification;

  if (wonLeague) {
    titleBonus += sp.titleBonus;
    career.trophies.unshift({ season: career.season, name: `${career.leagueName || 'Primera División'} (1.ª Div)`, club: myClub.name });
    career.careerStats.titles++;
  } else if (wonSecond) {
    titleBonus += Math.round(sp.titleBonus * 0.55 * 10) / 10;
    career.trophies.unshift({ season: career.season, name: `${career.secondLeagueName || 'Segunda División'} (Ascenso)`, club: myClub.name });
    career.careerStats.titles++;
  }
  const totalEndPrize = Math.round((posPrize + titleBonus) * 10) / 10;
  career.budget = Math.round((career.budget + totalEndPrize) * 10) / 10;
  career.ledger.unshift({ season: career.season, dateIdx: career.dates.length, label: `Premio ${userDiv === 1 ? 'Primera' : 'Segunda'} (${userRank}.º)`, amount: totalEndPrize });

  const metGoal = userRank <= career.expectation.targetPos;
  career.boardConfidence = clamp(career.boardConfidence + (metGoal ? 16 : -14), 20, 100);
  const prestigeDelta = (wonLeague ? 0.65 : wonSecond || promoted ? 0.4 : metGoal ? 0.2 : -0.25) + (champCup === career.clubId ? 0.45 : 0);
  career.managerPrestige = Math.round(clamp((career.managerPrestige || 2.0) + prestigeDelta, 1.0, 5.0) * 10) / 10;

  const awards = computeClubCareerSeasonAwards(career);
  const goldenBoot = awards.goldenBoot?.winner;
  const ballonDor = awards.ballonDor?.winner;
  const bestKeeper = awards.bestKeeper?.winner;
  career.history.unshift({
    season: career.season,
    division: userDiv,
    clubId: career.clubId,
    clubName: myClub.name,
    rank: userRank,
    pts: userRow?.pts || 0,
    champLeagueName: career.clubs[champLeague]?.name || '',
    champCupName: champCup ? career.clubs[champCup]?.name : '—',
    topScorer: goldenBoot ? `${goldenBoot.short} (${goldenBoot.goals})` : '—',
    ballonDor: ballonDor ? `${ballonDor.short} (${ballonDor.goals}G+${ballonDor.assists}A)` : '—',
    bestKeeper: bestKeeper ? `${bestKeeper.short} (${bestKeeper.cleanSheets}V/${bestKeeper.saves}A)` : '—',
  });

  // Ofertas de otros clubes según prestigio FC 2027
  const jobOffers = [];
  if (userRank <= 6 || champCup === career.clubId || promoted || (career.managerPrestige || 2) >= 2.8) {
    for (const j of getAvailableJobs(career).slice(0, 3)) {
      jobOffers.push(j);
    }
  }

  // Ascensos y descensos registrados para aplicar en startNextSeason
  const relegatingIds = table1.length >= 5 ? table1.slice(-swapCount).map((r) => r.id) : [];
  const promotingIds = table2.length >= swapCount ? table2.slice(0, swapCount).map((r) => r.id) : [];

  career.seasonSummary = {
    season: career.season,
    userDiv,
    userRank,
    pts: userRow?.pts || 0,
    wonLeague,
    wonSecond,
    wonCup: champCup === career.clubId,
    promoted,
    relegated,
    relegatingIds,
    promotingIds,
    relegatedNames: relegatingIds.map((id) => career.clubs[id]?.name || id),
    promotedNames: promotingIds.map((id) => career.clubs[id]?.name || id),
    cupQualification,
    cupName: career.cup?.name || (region === 'eu' ? 'Champions League' : 'Copa Libertadores'),
    champLeagueName: career.clubs[champLeague]?.name || '',
    champSecondName: career.clubs[champSecond]?.name || '',
    champCupName: champCup ? career.clubs[champCup]?.name : '—',
    prize: totalEndPrize,
    metGoal,
    goldenBoot: goldenBoot ? `${goldenBoot.name} (${goldenBoot.clubShort}, ${goldenBoot.goals}G · ${goldenBoot.assists}A)` : '—',
    ballonDor: ballonDor ? `${ballonDor.name} (${ballonDor.clubShort}, ${ballonDor.goals}G+${ballonDor.assists}A)` : '—',
    bestKeeper: bestKeeper ? `${bestKeeper.name} (${bestKeeper.clubShort}, ${bestKeeper.cleanSheets} vallas · ${bestKeeper.saves} atajadas)` : '—',
    awards,
    awardsShown: false,
    jobOffers,
  };
}

export function startNextSeason(career, newClubId = null) {
  normalizeCareer(career);
  const rng = new RNG((career.seed ^ ((career.season + 1) * 12997)) >>> 0);
  const prevSummary = career.seasonSummary;
  career.season++;

  // Aplicar ascensos y descensos entre Primera y Segunda División
  if (prevSummary?.relegatingIds?.length && prevSummary?.promotingIds?.length) {
    const rel = prevSummary.relegatingIds;
    const prom = prevSummary.promotingIds;
    career.leagueIds = career.leagueIds.filter((id) => !rel.includes(id)).concat(prom);
    career.secondLeagueIds = career.secondLeagueIds.filter((id) => !prom.includes(id)).concat(rel);
  }

  // Retorno de jugadores cedidos IN y OUT
  for (const cid in career.clubs) {
    const c = career.clubs[cid];
    const stay = [];
    for (const p of c.squad) {
      if (p.onLoanFrom && career.clubs[p.onLoanFrom]) {
        p.clubId = p.onLoanFrom;
        p.onLoanFrom = null;
        career.clubs[p.clubId].squad.push(p);
      } else {
        stay.push(p);
      }
    }
    c.squad = stay;
  }

  const myClubBeforeSwap = career.clubs[career.clubId];
  for (const lo of career.loansOut) {
    const p = lo.player;
    const grow = rng.int(2, 4);
    const cap = Math.min(p.pot, p.ovr + grow);
    while (p.ovr < cap) {
      for (const k of rng.pick([ATTR_KEYS, ['ritmo', 'tiro', 'pase', 'control', 'defensa']])) {
        if (p.attrs[k] < 96) p.attrs[k]++;
      }
      if (p.pos === 'GK') p.attrs.porteria = Math.min(96, (p.attrs.porteria || p.ovr) + 1);
      p.ovr = computePlayerOvr(p);
    }
    p.clubId = myClubBeforeSwap.id;
    p.fitness = 1.0;
    p.morale = 84;
    myClubBeforeSwap.squad.push(p);
    addInbox(career, `Regreso de cesión: ${p.short}`, `${p.name} volvió de ${lo.toClubShort} con +${grow} puntos de experiencia (${p.ovr} MED).`, 'success');
  }
  career.loansOut = [];

  // Cambio de club si aceptó oferta
  if (newClubId && career.clubs[newClubId]) {
    career.clubId = newClubId;
    const base = getTeam(newClubId);
    const nc = career.clubs[newClubId];
    career.budget = Math.round(clamp((nc.ovr - 65) * 1.2, 12, 36) * 10) / 10;
    career.tactics = { ...base.style, customSlots: {} };
    career.facilities = { training: 1, academy: 1, stadium: 1, medical: 1 };
    career.staff = { fitness: 1, coach: 1, chiefScout: 1, director: 1 };
    career.boardConfidence = 75;
    career.youth = [];
    for (let i = 0; i < 3; i++) career.youth.push(generateYouthProspect(career, rng, 1));
    const ncBase = getTeam(newClubId);
    const ncTier = getLeagueTier(ncBase);
    const ncLeague = getLeague(ncBase.leagueId);
    const ncFirst = ncTier === 2 ? (getParentLeague(ncBase.leagueId) || ncLeague) : ncLeague;
    const ncSecond = getChildLeague(ncFirst?.id);
    if (ncFirst && ncFirst.id !== career.leagueId) {
      career.region = getTeamRegion(ncBase);
      career.leagueId = ncFirst.id;
      career.secondLeagueId = ncSecond?.id || `${ncFirst.id}2`;
      career.leagueName = ncFirst.name;
      career.secondLeagueName = ncSecond?.name || 'Segunda División';
      career.leagueIds = teamsByLeague(ncFirst.id).map((t) => t.id);
      career.secondLeagueIds = ncSecond ? teamsByLeague(ncSecond.id).map((t) => t.id) : buildSecondDivisionFromClubs(career.clubs, career.leagueIds, ncTier === 2 ? newClubId : null);
      career.cupQualification = null;
    } else if (!career.leagueIds.includes(newClubId) && !career.secondLeagueIds.includes(newClubId)) {
      career.leagueIds[career.leagueIds.length - 1] = newClubId;
    }
  }

  // Sincronizar división del club usuario
  career.userDivision = career.secondLeagueIds.includes(career.clubId) ? 2 : 1;

  // Envejecimiento, evolución, retiros
  for (const cid in career.clubs) {
    const club = career.clubs[cid];
    const kept = [];
    for (const p of club.squad) {
      p.age++;
      p.injured = 0;
      p.suspended = 0;
      p.yellowAcc = 0;
      p.fitness = 1.0;
      p.form = 0;
      p.stats = { apps: 0, goals: 0, assists: 0, passesOk: 0, cleanSheets: 0, saves: 0, yellow: 0, red: 0, mvp: 0 };

      if (p.age <= 24 && p.ovr < p.pot) {
        const gain = rng.int(1, cid === career.clubId ? 2 + (career.facilities.training - 1) : 2);
        const cap = Math.min(p.pot, p.ovr + gain);
        while (p.ovr < cap) {
          for (const k of rng.pick([ATTR_KEYS, ['ritmo', 'tiro', 'pase', 'control', 'defensa']])) {
            if (p.attrs[k] < 98) p.attrs[k]++;
          }
          if (p.pos === 'GK') p.attrs.porteria = Math.min(98, (p.attrs.porteria || p.ovr) + 1);
          p.ovr = computePlayerOvr(p);
        }
      } else if (p.age >= 32) {
        for (const k of ['ritmo', 'aceleracion', 'resistencia']) p.attrs[k] = Math.max(40, p.attrs[k] - rng.int(1, 3));
        p.ovr = computePlayerOvr(p);
      }

      if (cid !== career.clubId) p.contract = Math.max(1, p.contract - 1);
      else p.contract = Math.max(0, p.contract - 1);

      if (p.age >= 35 && club.squad.length > 15 && rng.chance(0.45)) {
        if (cid === career.clubId) addInbox(career, `Retiro: ${p.name}`, `${p.name} colgó los botines a los ${p.age} años tras una gran trayectoria.`, 'info');
        continue;
      }
      if (cid === career.clubId && p.contract === 0) {
        if (kept.length < 15) {
          p.contract = 1;
          addInbox(career, `Prórroga automática: ${p.short}`, `El contrato de ${p.name} expiraba pero se activó 1 año opcional para mantener la plantilla.`, 'alert');
        } else {
          p.clubId = null;
          career.freeAgents.push(p);
          addInbox(career, `Fin de contrato: ${p.short}`, `${p.name} quedó libre al vencer su vínculo.`, 'alert');
          continue;
        }
      }
      p.value = calcMarketValue(p.ovr, p.age, p.pot);
      p.clause = computeReleaseClause(p.ovr, p.value);
      p.wage = calcWeeklyWage(p.ovr, p.age);
      kept.push(p);
    }
    club.squad = kept;
    recalcClubRatings(club);
  }

  for (const y of career.youth) y.age++;
  career.freeAgents = generateFreeAgents(career, rng, 18);
  career.pendingOffers = [];
  career.scoutedIds = [];
  career.lastTrainingReport = null;
  career.lastMatchReport = null;

  const myClub = career.clubs[career.clubId];
  const divIds = career.userDivision === 2 ? career.secondLeagueIds : career.leagueIds;
  career.wageCap = Math.round(Math.max(career.wageCap, myClub.squad.reduce((s, p) => s + p.wage, 0) * 1.28));
  career.expectation = boardExpectation(myClub, divIds.map((id) => career.clubs[id]), career.userDivision);

  buildSeasonDates(career, rng, [career.lastChampLeague, career.lastChampCup]);
  addInbox(
    career,
    `Temporada ${career.season} · ${career.userDivision === 1 ? (career.leagueName || 'Primera División') : (career.secondLeagueName || 'Segunda División')}`,
    `Objetivo en ${myClub.name}: "${career.expectation.label}".${career.cupQualified && career.cupName ? ` Clasificado a ${career.cupName}.` : (career.userDivision === 2 ? ' Top 2 ascienden a Primera.' : ' Top 3 clasifican a Copas Internacionales.')}`,
    'success'
  );
  return career;
}
