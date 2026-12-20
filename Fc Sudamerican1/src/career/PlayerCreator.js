// Módulo PlayerCreator: catálogo de personalización, arquitectura lista para
// assets gratuitos y construcción/normalización del futbolista del usuario.

import { TEAMS, getTeam, ATTR_KEYS } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';

export const PLAYER_CAREER_ASSETS = {
  lockerBanner: '/src/assets/images/player_career_locker_1797799471216.jpg',
  creatorBackdrop: '/src/assets/images/player_creator_backdrop_1797799471181.jpg',
  trainingBanner: '/src/assets/images/training_pitch_banner_1797799472220.jpg',
  transferBanner: '/src/assets/images/transfer_desk_banner_1797799471713.jpg',
  // Placeholders extensibles para integrar sprites/retratos externos gratuitos en el futuro
  portraitFallback: null,
  bootsTexturePack: null,
  tattooOverlayPack: null,
};

export const CAREER_POSITIONS = [
  { id: 'ST', label: 'Delantero Centro (DC)', line: 'ATT', base: { ritmo: 72, aceleracion: 73, tiro: 75, pase: 62, regate: 70, defensa: 36, fisico: 68, resistencia: 68, control: 71, fuerza: 69 } },
  { id: 'LW', label: 'Extremo Izquierdo (EI)', line: 'ATT', base: { ritmo: 76, aceleracion: 77, tiro: 68, pase: 67, regate: 75, defensa: 38, fisico: 60, resistencia: 71, control: 74, fuerza: 58 } },
  { id: 'RW', label: 'Extremo Derecho (ED)', line: 'ATT', base: { ritmo: 76, aceleracion: 77, tiro: 68, pase: 67, regate: 75, defensa: 38, fisico: 60, resistencia: 71, control: 74, fuerza: 58 } },
  { id: 'CAM', label: 'Mediapunta (MCO)', line: 'MID', base: { ritmo: 69, aceleracion: 71, tiro: 69, pase: 75, regate: 75, defensa: 44, fisico: 60, resistencia: 70, control: 76, fuerza: 58 } },
  { id: 'CM', label: 'Mediocentro (MC)', line: 'MID', base: { ritmo: 66, aceleracion: 67, tiro: 63, pase: 74, regate: 70, defensa: 62, fisico: 67, resistencia: 75, control: 73, fuerza: 65 } },
  { id: 'CDM', label: 'Pivote Defensivo (MCD)', line: 'MID', base: { ritmo: 63, aceleracion: 64, tiro: 56, pase: 70, regate: 64, defensa: 74, fisico: 73, resistencia: 74, control: 68, fuerza: 72 } },
  { id: 'LB', label: 'Lateral Izquierdo (LI)', line: 'DEF', base: { ritmo: 74, aceleracion: 74, tiro: 52, pase: 67, regate: 66, defensa: 71, fisico: 66, resistencia: 75, control: 66, fuerza: 64 } },
  { id: 'RB', label: 'Lateral Derecho (LD)', line: 'DEF', base: { ritmo: 74, aceleracion: 74, tiro: 52, pase: 67, regate: 66, defensa: 71, fisico: 66, resistencia: 75, control: 66, fuerza: 64 } },
  { id: 'CB', label: 'Defensa Central (DFC)', line: 'DEF', base: { ritmo: 63, aceleracion: 61, tiro: 42, pase: 62, regate: 54, defensa: 76, fisico: 76, resistencia: 68, control: 60, fuerza: 76 } },
];

export const FOOT_OPTIONS = [
  { id: 'right', label: 'Derecho' },
  { id: 'left', label: 'Izquierdo' },
  { id: 'both', label: 'Ambidiestro' },
];

export const FACE_PRESETS = [
  { id: 0, label: 'Clásico', jaw: 0, brows: 'firm', beard: 'none' },
  { id: 1, label: 'Atlético', jaw: -2, brows: 'sharp', beard: 'stubble' },
  { id: 2, label: 'Juvenil', jaw: 2, brows: 'soft', beard: 'none' },
  { id: 3, label: 'Veterano', jaw: -3, brows: 'heavy', beard: 'full' },
  { id: 4, label: 'Perfilado', jaw: -1, brows: 'arched', beard: 'goatee' },
  { id: 5, label: 'Fuerte', jaw: 4, brows: 'firm', beard: 'stubble' },
];

export const SKIN_TONES = [
  { id: '#f3cfb3', label: 'Clara' },
  { id: '#e5b28c', label: 'Trigueña' },
  { id: '#cc9268', label: 'Bronceada' },
  { id: '#ad7048', label: 'Morena' },
  { id: '#855132', label: 'Oscura' },
  { id: '#59331e', label: 'Ébano' },
];

export const HAIR_STYLES = [
  { id: 0, label: 'Corto Deportivo' },
  { id: 1, label: 'Degradado Urbano' },
  { id: 2, label: 'Rizado Volumen' },
  { id: 3, label: 'Melena / Cinta' },
  { id: 4, label: 'Rapado Clásico' },
];

export const HAIR_COLORS = [
  { id: '#161311', label: 'Negro' },
  { id: '#3a2618', label: 'Castaño' },
  { id: '#7a5230', label: 'Castaño Claro' },
  { id: '#d4a64e', label: 'Rubio' },
  { id: '#b94426', label: 'Cobrizo' },
  { id: '#cfd4dc', label: 'Platino' },
  { id: '#1f77b4', label: 'Azul Fantasía' },
];

export const EYE_COLORS = [
  { id: '#3b2416', label: 'Café' },
  { id: '#1e1612', label: 'Oscuro' },
  { id: '#356840', label: 'Verde' },
  { id: '#2d68a8', label: 'Azul' },
  { id: '#8b6832', label: 'Ámbar' },
  { id: '#6e7682', label: 'Gris' },
];

export const TATTOO_OPTIONS = [
  { id: 'none', label: 'Sin tatuajes' },
  { id: 'arm_l', label: 'Brazo izquierdo' },
  { id: 'arm_r', label: 'Brazo derecho' },
  { id: 'both_arms', label: 'Ambos brazos' },
  { id: 'neck', label: 'Cuello / Nuca' },
  { id: 'calf', label: 'Gemelos' },
  { id: 'full_tribal', label: 'Pack completo' },
];

export const BOOT_COLORS = [
  { id: '#111827', label: 'Negro Ónix' },
  { id: '#f8fafc', label: 'Blanco Puro' },
  { id: '#f97316', label: 'Naranja Fuego' },
  { id: '#06b6d4', label: 'Cian Eléctrico' },
  { id: '#eab308', label: 'Dorado' },
  { id: '#dc2626', label: 'Rojo Carmesí' },
  { id: '#22c55e', label: 'Verde Neón' },
];

export const SOCK_STYLES = [
  { id: 'normal', label: 'Normales' },
  { id: 'high', label: 'Altas (rodilla)' },
  { id: 'low', label: 'Bajas' },
  { id: 'taped', label: 'Con vendaje' },
];

export const SHIRT_FITS = [
  { id: 'normal', label: 'Normal' },
  { id: 'fitted', label: 'Ajustada' },
];

export const CELEBRATION_OPTIONS = [
  { id: 0, label: 'Deslizamiento de rodillas' },
  { id: 1, label: 'Salto imperial' },
  { id: 2, label: 'Modo avión' },
  { id: 3, label: 'Voltereta acrobática' },
  { id: 4, label: 'Baile de fiesta' },
  { id: 5, label: 'Saludo a la grada' },
];

export const ROLE_STYLE_MAP = {
  ST: ['Cazagoles', 'Delantero de Área', 'Segundo Punta'],
  LW: ['Extremo Explosivo', 'Interior Invertido', 'Regateador'],
  RW: ['Extremo Explosivo', 'Interior Invertido', 'Regateador'],
  CAM: ['Enganche Clásico', 'Creador de Juego', 'Llegador'],
  CM: ['Todoterreno', 'Organizador', 'Interior Mixto'],
  CDM: ['Recuperador', 'Pivote posicional', 'Ancla'],
  LB: ['Carrilero Largo', 'Lateral Defensivo', 'Apoyo Interior'],
  RB: ['Carrilero Largo', 'Lateral Defensivo', 'Apoyo Interior'],
  CB: ['Marcador Férreo', 'Central con Salida', 'Líbero'],
};

export function getPosDef(posId) {
  return CAREER_POSITIONS.find((p) => p.id === posId) || CAREER_POSITIONS[0];
}

export function computePlayerOvr(attrs, posId = 'ST') {
  const def = getPosDef(posId);
  const wByLine = {
    ATT: { tiro: 0.24, ritmo: 0.16, aceleracion: 0.13, regate: 0.16, control: 0.12, pase: 0.08, fisico: 0.06, resistencia: 0.03, fuerza: 0.02 },
    MID: { pase: 0.22, control: 0.16, regate: 0.15, resistencia: 0.12, tiro: 0.1, defensa: 0.1, ritmo: 0.07, aceleracion: 0.04, fuerza: 0.04 },
    DEF: { defensa: 0.28, fisico: 0.16, fuerza: 0.14, ritmo: 0.12, pase: 0.1, resistencia: 0.09, control: 0.06, aceleracion: 0.05 },
  };
  const w = wByLine[def.line] || wByLine.ATT;
  let sum = 0;
  let totalW = 0;
  for (const [k, wt] of Object.entries(w)) {
    sum += (attrs[k] || 60) * wt;
    totalW += wt;
  }
  return Math.round(clamp(sum / (totalW || 1), 40, 99));
}

export function calcMarketValue(ovr, age = 19, form = 70) {
  const ovrFactor = Math.pow(Math.max(1, ovr - 52), 2.15) * 0.028;
  const ageMul = age <= 21 ? 1.38 : age <= 24 ? 1.2 : age <= 28 ? 1.0 : age <= 31 ? 0.78 : 0.52;
  const formMul = clamp(0.82 + (form - 60) * 0.008, 0.72, 1.35);
  return Math.round(clamp(ovrFactor * ageMul * formMul, 0.25, 165) * 100) / 100;
}

export function calcWeeklyWage(ovr, marketValue) {
  const raw = 1.5 + marketValue * 1.4 + Math.max(0, ovr - 65) * 0.45;
  return Math.round(clamp(raw, 1.2, 240) * 10) / 10; // en miles de USD / semana
}

export function defaultCreatorDraft(teamId = null) {
  const firstClub = teamId ? getTeam(teamId) : TEAMS[0];
  return {
    name: 'Mateo Rivera',
    short: 'M. Rivera',
    age: 19,
    nationality: firstClub?.country || 'Argentina',
    number: 10,
    clubId: firstClub?.id || TEAMS[0].id,
    pos: 'CAM',
    roleStyle: ROLE_STYLE_MAP.CAM[0],
    foot: 'right',
    heightCm: 178,
    appearance: {
      skin: '#cc9268',
      facePreset: 1,
      hairStyle: 1,
      hairColor: '#161311',
      hairGradient: '#3a2618',
      hairFade: 0.45,
      eyeColor: '#3b2416',
      tattoo: 'arm_l',
      bootPrimary: '#06b6d4',
      bootAccent: '#f8fafc',
      sockStyle: 'high',
      shirtFit: 'fitted',
      celebration: 1,
    },
  };
}

export function createPlayerProfile(draft) {
  const base = defaultCreatorDraft(draft?.clubId);
  const posDef = getPosDef(draft?.pos || base.pos);
  const attrs = {};
  for (const k of ATTR_KEYS) {
    let val = posDef.base[k] ?? 65;
    const h = clamp(Number(draft?.heightCm ?? base.heightCm), 162, 202);
    if (k === 'fuerza' || k === 'fisico') val += Math.round((h - 178) * 0.25);
    if (k === 'aceleracion' || k === 'regate') val -= Math.round((h - 178) * 0.16);
    attrs[k] = clamp(val, 40, 88);
  }
  const ovr = computePlayerOvr(attrs, posDef.id);
  const age = clamp(Number(draft?.age ?? base.age), 16, 36);
  const name = String(draft?.name || base.name).trim().slice(0, 26) || 'Jugador';
  const parts = name.split(/\s+/);
  const short = parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}`.slice(0, 14) : name.slice(0, 14);
  const marketValue = calcMarketValue(ovr, age, 72);
  const wageK = calcWeeklyWage(ovr, marketValue);

  return {
    name,
    short,
    age,
    nationality: String(draft?.nationality || base.nationality).slice(0, 20),
    number: clamp(Number(draft?.number ?? 10), 1, 99),
    pos: posDef.id,
    roleStyle: draft?.roleStyle || (ROLE_STYLE_MAP[posDef.id]?.[0] || 'Equilibrado'),
    foot: ['right', 'left', 'both'].includes(draft?.foot) ? draft.foot : 'right',
    heightCm: clamp(Number(draft?.heightCm ?? base.heightCm), 162, 202),
    appearance: {
      ...base.appearance,
      ...(draft?.appearance || {}),
    },
    attrs,
    ovr,
    potential: clamp(ovr + Math.max(8, 28 - age), ovr + 4, 98),
    level: 1,
    xp: 0,
    xpNeed: 220,
    skillPoints: 2,
    marketValue,
    wageK,
    form: 72,        // 0..100
    morale: 78,      // 0..100
    fitness: 100,    // 0..100 (100 = fresco, bajo = fatiga)
    injuryWeeks: 0,
    injuryName: '',
    seasonStats: {
      apps: 0, goals: 0, assists: 0, passes: 0, dribbles: 0, ratingSum: 0, avgRating: 0,
    },
    careerStats: {
      apps: 0, goals: 0, assists: 0, trophies: 0, bestRating: 0,
    },
  };
}

/** Convierte el futbolista creado al formato de plantilla compatible con el motor 3D de partidos. */
export function toMatchPlayerData(player) {
  const heightNorm = clamp((player.heightCm || 178) / 178, 0.9, 1.14);
  return {
    id: 'career_pro_user',
    name: player.name,
    short: player.short,
    number: player.number || 10,
    pos: player.pos || 'CAM',
    ovr: player.ovr || computePlayerOvr(player.attrs, player.pos),
    age: player.age || 19,
    foot: player.foot || 'right',
    height: heightNorm,
    skin: player.appearance?.skin || '#cc9268',
    hair: player.appearance?.hairColor || '#161311',
    hairStyle: player.appearance?.hairStyle ?? 1,
    hairGradient: player.appearance?.hairGradient || player.appearance?.hairColor || '#3a2618',
    hairFade: player.appearance?.hairFade ?? 0.4,
    eyeColor: player.appearance?.eyeColor || '#3b2416',
    tattoo: player.appearance?.tattoo || 'none',
    bootPrimary: player.appearance?.bootPrimary || '#06b6d4',
    bootAccent: player.appearance?.bootAccent || '#f8fafc',
    sockStyle: player.appearance?.sockStyle || 'high',
    shirtFit: player.appearance?.shirtFit || 'fitted',
    celebration: player.appearance?.celebration ?? 0,
    attrs: { ...player.attrs },
    isCareerPro: true,
  };
}

/** Inyecta al jugador creado dentro de la plantilla del club manteniendo compatibilidad total con Match.js. */
export function injectPlayerIntoTeam(teamBase, player) {
  const proData = toMatchPlayerData(player);
  const squad = teamBase.squad.map((p) => ({ ...p, attrs: { ...(p.attrs || {}) } }));
  // Buscar titular con la misma posición para reemplazar (o el primero no-arquero)
  let slot = squad.findIndex((p, idx) => idx < 11 && p.pos === proData.pos);
  if (slot < 0) slot = squad.findIndex((p, idx) => idx < 11 && p.pos !== 'GK');
  if (slot < 0) slot = 9;
  squad[slot] = { ...squad[slot], ...proData };
  return { ...teamBase, squad };
}
