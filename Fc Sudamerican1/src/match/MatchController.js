// Módulo MatchController: orquesta fatiga/precisión/riesgo de lesión en vivo,
// condiciones climáticas legibles y un snapshot unificado de estadísticas para
// el marcador televisivo y el HUD de XP/calificación del Modo Carrera de Jugador.

import { clamp } from '../core/MathUtils.js';
import { getSurfacePhysicsProfile } from './BallPhysics.js';
import { getMentalityProfile } from './TacticalAI.js';

/**
 * Conecta resistencia/fatiga/calambre con velocidad, dispersión de precisión,
 * estabilidad física y riesgo de lesión muscular.
 */
export function getStaminaImpact(player) {
  if (!player) {
    return { speedMul: 1, errorMul: 1, balanceMul: 1, injuryRisk: 0 };
  }
  const st = clamp(player.stamina ?? 1, 0, 1);
  const fat = clamp(player.fatigue ?? 0, 0, 1);
  const cramp = player.crampT > 0 ? 1 : 0;

  const speedMul = clamp((0.8 + 0.2 * Math.pow(st, 0.55)) * (1 - 0.1 * fat) * (cramp ? 0.72 : 1), 0.55, 1.05);
  const errorMul = clamp(1 + (1 - st) * 0.34 + fat * 0.28 + cramp * 0.45, 1, 2.1);
  const balanceMul = clamp(1 - (1 - st) * 0.24 - fat * 0.2, 0.52, 1);
  const injuryRisk = (st < 0.2 && fat > 0.65 && player.intent?.sprint) ? (0.002 + (fat - 0.65) * 0.009) : 0;
  return { speedMul, errorMul, balanceMul, injuryRisk };
}

/**
 * Evalúa durante el partido si un jugador exhausto sufre un tirón o calambre real.
 * Emite el evento `cramp` para aviso/audio sin romper los guardados de carrera.
 */
export function tickInMatchInjuryRisk(match, dt) {
  if (!match || match.training || match.targetMode || (match.tick & 31) !== 0) return;
  const all = match.active;
  const effDt = dt * 32;
  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    if (p.isGK || p.sentOff || p.crampT > 0 || p.crampCd > 0) continue;
    const imp = getStaminaImpact(p);
    if (imp.injuryRisk <= 0) continue;
    if (match.rng.chance(imp.injuryRisk * effDt)) {
      p.crampT = 5.5 + match.rng.next() * 4.5;
      p.crampCd = 45;
      p.balance = Math.max(0.25, (p.balance ?? 1) - 0.25);
      match.emit('cramp', { player: p, team: p.team });
    }
  }
}

/**
 * Snapshot en tiempo real del partido para el HUD televisivo y el seguimiento
 * en vivo del Modo Carrera de Jugador (XP y calificación proyectada).
 */
export function buildLiveMatchStats(match) {
  if (!match) return null;
  const h = match.teams[0], a = match.teams[1];
  const hs = h.stats || {}, as = a.stats || {};
  const totPoss = Math.max(0.01, (hs.possT || 0) + (as.possT || 0));
  const possH = Math.round(((hs.possT || 0) / totPoss) * 100);
  const possA = 100 - possH;

  const uSide = match.userTeam ? match.userTeam.side : 0;
  const uTeam = match.teams[uSide];
  const ment = getMentalityProfile(uTeam?.tactics?.mentality || 0);
  const surface = getSurfacePhysicsProfile(match.currentWeather || 'soleado', match.turf || 'auto');

  let proLive = null;
  if (match.playerCareerMode && uTeam) {
    const pro = uTeam.players.find((pl) => pl.data && pl.data.isCareerPro);
    if (pro) {
      const goals = match.scorers.filter((sc) => !sc.own && sc.scorer === pro).length;
      const passes = pro.matchStats?.passesOk || 0;
      const skills = pro.matchStats?.skills || 0;
      const shots = pro.matchStats?.shots || 0;
      const rating = clamp(6.0 + goals * 0.95 + passes * 0.055 + skills * 0.22 + shots * 0.14 + (uTeam.score > uTeam.opponent.score ? 0.35 : -0.15), 5.0, 10.0);
      const xpEst = Math.round(35 + goals * 42 + passes * 3 + skills * 10 + (rating - 6.0) * 18);
      proLive = {
        name: pro.data.short || pro.data.name,
        staminaPct: Math.round((pro.stamina ?? 1) * 100),
        goals,
        passes,
        skills,
        shots,
        rating: Number(rating.toFixed(1)),
        xpEst: Math.max(20, xpEst),
      };
    }
  }

  return {
    minute: match.minute ? match.minute() : 0,
    addedMin: match.addedAnnounced ? (match.addedMin || 1) : 0,
    score: [h.score, a.score],
    possession: [possH, possA],
    shots: [hs.shots || 0, as.shots || 0],
    onTarget: [hs.onTarget || 0, as.onTarget || 0],
    passesOk: [hs.passesOk || 0, as.passesOk || 0],
    fouls: [match.referee?.teamFouls?.[0] || 0, match.referee?.teamFouls?.[1] || 0],
    yellows: [match.referee?.teamYellows?.[0] || 0, match.referee?.teamYellows?.[1] || 0],
    corners: [hs.corners || 0, as.corners || 0],
    offsides: [hs.offsides || 0, as.offsides || 0],
    blocks: [hs.blocks || 0, as.blocks || 0],
    mentality: ment.label,
    surfaceLabel: surface.label,
    subAlert: suggestTacticalSub(match, uSide),
    proLive,
  };
}

const HM_COLS = 12;
const HM_ROWS = 8;

function ensureHeatmapState(match) {
  if (!match._heatmap) {
    match._heatmap = {
      grid: new Array(HM_COLS * HM_ROWS).fill(0),
      keyActions: [],
      sampleAcc: 0,
      playerName: '',
    };
  }
  return match._heatmap;
}

/** Registra muestras de posición del jugador principal (Carrera Pro o usuario). */
export function recordPlayerHeatmapSample(match, dt) {
  if (!match || !match.userTeam) return;
  const hm = ensureHeatmapState(match);
  hm.sampleAcc += dt;
  if (hm.sampleAcc < 0.22) return;
  hm.sampleAcc = 0;

  const pro = match.userTeam.players.find((pl) => pl.data && pl.data.isCareerPro) || match.controlled;
  if (!pro || pro.sentOff) return;
  hm.playerName = pro.data?.short || pro.data?.name || 'Tu jugador';

  const dir = match.userTeam.dir || 1;
  const ux = clamp((pro.x * dir + 52.5) / 105, 0, 0.999);
  const uz = clamp((pro.z * dir + 34) / 68, 0, 0.999);
  const col = Math.floor(ux * HM_COLS);
  const row = Math.floor(uz * HM_ROWS);
  hm.grid[row * HM_COLS + col] += 1;
}

/** Registra una acción clave (gol, tiro, asistencia, regate, entrada, control aéreo). */
export function recordMatchKeyAction(match, player, kind) {
  if (!match || !player || !match.userTeam || player.team !== match.userTeam) return;
  const hm = ensureHeatmapState(match);
  const dir = match.userTeam.dir || 1;
  if (hm.keyActions.length >= 28) hm.keyActions.shift();
  hm.keyActions.push({
    kind,
    min: match.minute ? match.minute() : 0,
    x: clamp((player.x * dir + 52.5) / 105, 0.03, 0.97),
    z: clamp((player.z * dir + 34) / 68, 0.05, 0.95),
  });
}

/** Devuelve los datos del mapa de calor y acciones clave listos para el informe post-partido. */
export function buildPlayerHeatmapReport(match) {
  if (!match || !match._heatmap) return null;
  const hm = match._heatmap;
  const maxVal = Math.max(0, ...hm.grid);
  if (maxVal <= 0 && hm.keyActions.length === 0) return null;
  return {
    playerName: hm.playerName || 'Tu jugador',
    cols: HM_COLS,
    rows: HM_ROWS,
    grid: hm.grid,
    maxVal: Math.max(1, maxVal),
    keyActions: hm.keyActions.slice(-16),
  };
}

/**
 * Protestas y reiteración: si un jugador acumula faltas y no tiene tarjeta,
 * el árbitro puede mostrar amarilla por reiteración/protesta leve.
 */
export function evaluateDissentYellowCard(match, offender) {
  if (!match || !offender || offender.yellow >= 1 || offender.sentOff) return false;
  offender._foulCount = (offender._foulCount || 0) + 1;
  const strict = match.referee ? match.referee.strictness : 0.55;
  if (offender._foulCount >= 3 && match.rng.chance(0.45 + strict * 0.4)) {
    return true;
  }
  return false;
}

/** Detecta jugadores cansados en cancha para sugerir un cambio táctico real. */
export function suggestTacticalSub(match, side = 0) {
  const team = match?.teams?.[side];
  if (!team) return null;
  let tired = null;
  for (const p of team.players) {
    if (p.isGK || p.sentOff) continue;
    if ((p.stamina ?? 1) < 0.3 && (!tired || p.stamina < tired.stamina)) {
      tired = p;
    }
  }
  if (!tired) return null;
  return {
    player: tired.data?.short || tired.role,
    staminaPct: Math.round((tired.stamina ?? 0) * 100),
  };
}

