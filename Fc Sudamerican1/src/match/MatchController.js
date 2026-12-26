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
      p._minorInjuryT = Math.max(p._minorInjuryT || 0, 26 + match.rng.next() * 24);
      p._subRequested = true;
      p.balance = Math.max(0.25, (p.balance ?? 1) - 0.25);
      ensureRealismState(match).minorInjuries++;
      match.emit('cramp', { player: p, team: p.team, minorInjury: true });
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
      const rating = Number.isFinite(pro.matchRating)
        ? clamp(pro.matchRating, 3.0, 10.0)
        : clamp(6.0 + goals * 0.95 + passes * 0.055 + skills * 0.22 + shots * 0.14 + (uTeam.score > uTeam.opponent.score ? 0.35 : -0.15), 5.0, 10.0);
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
    injured: !!(tired._minorInjuryT > 0 || tired._subRequested),
  };
}

// ---------------------------------------------------------------------------
// Micro-sistemas de realismo psicológico, errores humanos, memoria muscular,
// desgaste progresivo de césped y VAR televisivo
// ---------------------------------------------------------------------------

export function ensureRealismState(match) {
  if (!match._realism) {
    match._realism = {
      humanErrors: 0,
      passErrors: 0,
      clearErrors: 0,
      receiveErrors: 0,
      defLineSlips: 0,
      composureSamples: 0,
      composureSum: 0,
      minComposure: 1,
      minorInjuries: 0,
      coachAdaptations: [],
      aiSubs: 0,
      tacticalFouls: 0,
      varChecks: [],
      crowdSilenceCount: 0,
      crowdRoarCount: 0,
      turfWear: { center: 0.04, homeBox: 0.06, awayBox: 0.06, acc: 0 },
    };
  }
  return match._realism;
}

/** Calcula la media global aproximada del jugador desde sus atributos en cancha. */
function estimatePlayerOvr(player) {
  const a = player?.a;
  if (!a) return 72;
  const sum = (a.ritmo || 70) + (a.tiro || 70) + (a.pase || 70) + (a.regate || 70) + (a.defensa || 68) + (a.control || 70);
  return clamp(sum / 6, 48, 96);
}

/**
 * Medidor oculto de compostura/nervios (0.32..1.0):
 * - Cae bajo marca rival cercana, marcador en contra, minutos finales y público hostil
 *   (particularmente en clásicos y finales).
 * - Modula precisión técnica de pases, controles y definición.
 */
export function evaluatePlayerComposure(match, player, press = 0) {
  if (!player) return { composure: 0.9, nervesPenalty: 0, errorMul: 1 };
  const ovr = estimatePlayerOvr(player);
  const baseMental = clamp(0.66 + (ovr - 62) * 0.0095, 0.56, 0.97);
  const team = player.team;
  const opp = team?.opponent;
  const diff = (team && opp) ? (team.score - opp.score) : 0;
  const min = match && match.minute ? match.minute() : 0;
  const isHostile = !!(team && team.side === 1);
  const stakes = match?.opts?.isDerby || match?.opts?.isFinal || match?.opts?.stakes === 'high' ? 1.45 : (match?.opts?.tournament ? 1.2 : 1.0);

  const pressDrop = clamp(press, 0, 1.8) * 0.14;
  const scoreDrop = diff < 0 ? clamp(Math.abs(diff) * 0.055 + (min >= 65 ? 0.05 : 0), 0, 0.16) : (diff > 0 ? -0.04 : 0);
  const crowdDrop = isHostile ? 0.065 * stakes : 0.015 * (stakes - 1);
  const muscleDrop = clamp((player._muscleFatigue || 0) * 0.16, 0, 0.14);

  const target = clamp(baseMental - pressDrop - scoreDrop - crowdDrop - muscleDrop, 0.32, 0.99);
  if (player._composure === undefined) player._composure = target;
  else player._composure = player._composure * 0.85 + target * 0.15;

  const comp = player._composure;
  const nervesPenalty = clamp(1 - comp, 0, 0.68);
  const errorMul = clamp(1 + nervesPenalty * 0.62, 1, 1.52);

  if (match && !match.training) {
    const rs = ensureRealismState(match);
    if (!player.team || player.team === match.userTeam) {
      rs.composureSamples++;
      rs.composureSum += comp;
      if (comp < rs.minComposure) rs.minComposure = comp;
    }
  }
  return { composure: comp, nervesPenalty, errorMul };
}

/**
 * Errores humanos realistas según media del jugador, compostura y presión:
 * - 'receive': mal perfil al controlar
 * - 'pass': pase levemente largo o corto
 * - 'clear': despeje defectuoso bajo acoso
 * - 'defLine': descoordinación puntual en la línea defensiva
 */
export function evaluateHumanError(match, player, kind, press = 0) {
  if (!match || !player || match.training || match.targetMode) {
    return { triggered: false, angleJitter: 0, speedMul: 1, lineDrift: 0 };
  }
  const ovr = estimatePlayerOvr(player);
  const comp = evaluatePlayerComposure(match, player, press);
  const fat = clamp((player.fatigue || 0) + (player._muscleFatigue || 0) * 0.65, 0, 1.2);
  const skillFactor = clamp((92 - ovr) / 42, 0.12, 1.0);
  const baseProb = kind === 'defLine' ? 0.018 : kind === 'clear' ? 0.11 : kind === 'pass' ? 0.095 : 0.085;
  const prob = clamp(baseProb * skillFactor * (0.65 + press * 0.55 + comp.nervesPenalty * 0.8 + fat * 0.45), 0.008, 0.34);

  if (!match.rng.chance(prob)) {
    return { triggered: false, angleJitter: 0, speedMul: 1, lineDrift: 0 };
  }
  const rs = ensureRealismState(match);
  rs.humanErrors++;
  if (kind === 'pass') rs.passErrors++;
  else if (kind === 'clear') rs.clearErrors++;
  else if (kind === 'receive') rs.receiveErrors++;
  else if (kind === 'defLine') rs.defLineSlips++;

  if (kind === 'pass') {
    const overhit = match.rng.chance(0.62) ? (1.07 + match.rng.next() * 0.09) : (0.86 + match.rng.next() * 0.07);
    return { triggered: true, angleJitter: match.rng.gauss() * 0.05, speedMul: overhit, lineDrift: 0 };
  }
  if (kind === 'clear') {
    return { triggered: true, angleJitter: match.rng.gauss() * 0.24, speedMul: 0.78 + match.rng.next() * 0.14, lineDrift: 0 };
  }
  if (kind === 'defLine') {
    return { triggered: true, angleJitter: 0, speedMul: 1, lineDrift: (match.rng.chance(0.5) ? 1 : -1) * (1.8 + match.rng.next() * 2.2) };
  }
  // receive: mal perfil al orientar el cuerpo
  return { triggered: true, angleJitter: match.rng.gauss() * 0.28, speedMul: 1, lineDrift: 0 };
}

/**
 * Memoria muscular y lesiones leves:
 * - Sprints repetidos acumulan fatiga residual (_muscleFatigue).
 * - En los últimos 15 minutos penaliza aceleración y precisión técnica.
 * - Lesión leve obliga a cojear y pedir el cambio.
 */
export function getMuscleMemoryImpact(player, match = null) {
  if (!player) return { accelMul: 1, speedMul: 1, errorMul: 1, limping: false };
  const mf = clamp(player._muscleFatigue || 0, 0, 1);
  const late15 = !!(match && match.half >= 2 && match.minute && match.minute() >= 75);
  const lateScale = late15 ? 1.32 : 1.0;
  const limping = (player._minorInjuryT || 0) > 0;
  const accelMul = clamp(1 - mf * 0.16 * lateScale - (limping ? 0.24 : 0), 0.56, 1);
  const speedMul = clamp(1 - mf * 0.1 * lateScale - (limping ? 0.2 : 0), 0.62, 1);
  const errorMul = clamp(1 + mf * 0.22 * lateScale + (limping ? 0.25 : 0), 1, 1.55);
  return { accelMul, speedMul, errorMul, limping };
}

/** Actualiza el desgaste progresivo del césped en centro y ambas áreas según el tráfico real. */
export function tickProgressiveTurfWear(match, dt) {
  if (!match || match.training || match.targetMode) return;
  const rs = ensureRealismState(match);
  const tw = rs.turfWear;
  tw.acc += dt;
  if (tw.acc < 0.5) return;
  const step = tw.acc;
  tw.acc = 0;

  let cHits = 0, hHits = 0, aHits = 0;
  const all = match.active || [];
  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    if (p.speed < 2.2) continue;
    if (p.x < -36 && Math.abs(p.z) < 18) hHits++;
    else if (p.x > 36 && Math.abs(p.z) < 18) aHits++;
    else if (Math.hypot(p.x, p.z) < 11) cHits++;
  }
  const wetMul = match.currentWeather === 'lluvia' ? 1.85 : match.currentWeather === 'nieve' ? 1.45 : 1.0;
  tw.center = clamp(tw.center + cHits * 0.0022 * step * wetMul, 0, 1);
  tw.homeBox = clamp(tw.homeBox + hHits * 0.0026 * step * wetMul, 0, 1);
  tw.awayBox = clamp(tw.awayBox + aHits * 0.0026 * step * wetMul, 0, 1);
}

/**
 * Sistema VAR televisivo ligero para goles dudosos, penales y rojas directas.
 * Devuelve la decisión lista para emitir en pantalla (`varReview`) y persistir en el resumen.
 */
export function evaluateVARReview(match, kind, context = {}) {
  if (!match || match.training || match.targetMode || match.freekickMode || match.gkChallengeMode) return null;
  const rs = ensureRealismState(match);
  // Evitar saturar con demasiadas revisiones por partido
  if (rs.varChecks.length >= 4) return null;

  let triggerChance = 0;
  if (kind === 'goal') {
    // Nunca revisar por fuera de juego penaltis, goles en propia, tiros libres/córners directos ni jugadas limpias.
    if (context.isPenalty || context.isSetPieceDirect || context.own || !context.hasOffsideCandidate) return null;
    triggerChance = context.closeCall ? 0.42 : 0.0;
  } else if (kind === 'penalty') triggerChance = 0.28;
  else if (kind === 'red') triggerChance = 0.42;
  else return null;

  if (triggerChance <= 0 || !match.rng.chance(triggerChance)) return null;

  const overturnChance = kind === 'goal' ? 0.18 : kind === 'penalty' ? 0.14 : 0.20;
  const overturned = match.rng.chance(overturnChance);
  const min = match.minute ? match.minute() : 0;

  let verdict = 'CONFIRMADO';
  let note = '';
  if (kind === 'goal') {
    verdict = overturned ? 'GOL ANULADO' : 'GOL CONFIRMADO';
    note = overturned ? 'Fuera de juego milimétrico detectado' : 'Posición habilitada en la línea';
  } else if (kind === 'penalty') {
    verdict = overturned ? 'SIN PENALTI' : 'PENALTI CONFIRMADO';
    note = overturned ? 'Falta fuera del área · tiro libre' : 'Infracción confirmada sobre el atacante';
  } else {
    verdict = overturned ? 'SOLO AMARILLA' : 'ROJA CONFIRMADA';
    note = overturned ? 'No se aprecia fuerza excesiva' : 'Expulsión ratificada desde cabina';
  }

  const entry = { kind, min, overturned, verdict, note, teamSide: context.teamSide ?? 0 };
  rs.varChecks.push(entry);
  match.emit('varReview', entry);
  return entry;
}

/** Construye el resumen de realismo para el informe post-partido y el guardado JSON. */
export function buildRealismReport(match) {
  if (!match || !match._realism) return null;
  const rs = match._realism;
  const avgComp = rs.composureSamples > 0 ? Math.round((rs.composureSum / rs.composureSamples) * 100) : 78;
  return {
    avgComposurePct: avgComp,
    minComposurePct: Math.round(clamp(rs.minComposure, 0.3, 1) * 100),
    humanErrors: rs.humanErrors,
    passErrors: rs.passErrors,
    clearErrors: rs.clearErrors,
    receiveErrors: rs.receiveErrors,
    defLineSlips: rs.defLineSlips,
    minorInjuries: rs.minorInjuries,
    aiSubs: rs.aiSubs,
    tacticalFouls: rs.tacticalFouls,
    coachAdaptations: rs.coachAdaptations.slice(-4),
    varChecks: rs.varChecks.slice(-4),
    turfWear: {
      centerPct: Math.round(rs.turfWear.center * 100),
      homeBoxPct: Math.round(rs.turfWear.homeBox * 100),
      awayBoxPct: Math.round(rs.turfWear.awayBox * 100),
    },
  };
}

// ---------------------------------------------------------------------------
// Locomoción orgánica con peso, pivote 180° y perfiles técnicos de golpeo
// ---------------------------------------------------------------------------

/**
 * Calcula banda de marcha (reposo → caminar → trote → sprint), inercia progresiva,
 * penalización por giro de 180° en pleno sprint (paso de frenado/pivote), inclinación
 * lateral en curva y amplitud de braceo sincronizada con velocidad y fatiga.
 */
export function evaluateLocomotionKinematics(player, mx = 0, mz = 0, hasBall = false, dt = 1 / 60) {
  if (!player) {
    return {
      gaitBand: 'reposo',
      isPivot180: false,
      pivotBrakeMul: 1,
      pivotBalanceLoss: 0,
      turnLean: 0,
      armSwingMul: 1,
      inertiaDrag: 1,
    };
  }
  const sp = Math.hypot(player.vx || 0, player.vz || 0);
  const fat = clamp(player.fatigue || 0, 0, 1);
  const mf = clamp(player._muscleFatigue || 0, 0, 1);
  const gaitBand = sp < 0.35 ? 'reposo' : sp < 3.1 ? 'caminar' : sp < 6.0 ? 'trote' : 'sprint';

  const len = Math.hypot(mx, mz);
  let alignment = 1;
  let crossSign = 0;
  if (sp > 0.25 && len > 0.01) {
    const ux = mx / len;
    const uz = mz / len;
    const vxN = player.vx / sp;
    const vzN = player.vz / sp;
    alignment = vxN * ux + vzN * uz;
    crossSign = vxN * uz - vzN * ux;
  }

  // Detectar cambio brusco de dirección (~125°-180°) yendo en sprint/trote alto
  const isPivot180 = sp > 4.6 && len > 0.2 && alignment < -0.45;
  if (isPivot180) {
    player._pivotT = Math.max(player._pivotT || 0, hasBall ? 0.3 : 0.24);
  } else if ((player._pivotT || 0) > 0) {
    player._pivotT = Math.max(0, player._pivotT - dt);
  }

  const ctrlNorm = clamp((player.a?.control ?? 72) / 100, 0.45, 0.99);
  const pivotBrakeMul = isPivot180 ? (hasBall ? 0.62 + ctrlNorm * 0.14 : 0.72) : ((player._pivotT || 0) > 0 ? 0.84 : 1);
  const pivotBalanceLoss = isPivot180 ? (hasBall ? 0.14 : 0.09) * dt * 6 : 0;

  // Inclinación del cuerpo al girar rápido en carrera (se suaviza exponencialmente)
  const targetLean = sp > 1.8 ? clamp(crossSign * clamp(sp / 7.2, 0.25, 1.15) * 0.34, -0.36, 0.36) : 0;
  const prevLean = player._turnLean || 0;
  const leanRate = 1 - Math.exp(-10.5 * dt);
  player._turnLean = prevLean + (targetLean - prevLean) * leanRate;
  player._gaitBand = gaitBand;

  // Balanceo de brazos orgánico sincronizado con velocidad y fatiga (menor tono en fatiga alta)
  const speedNorm = clamp(sp / 7.5, 0, 1);
  const armSwingMul = clamp(0.65 + speedNorm * 0.58 - (fat * 0.14 + mf * 0.1), 0.55, 1.28);
  const inertiaDrag = clamp(1 - (hasBall ? 0.06 : 0) - fat * 0.07 - mf * 0.08, 0.78, 1.0);

  return {
    gaitBand,
    isPivot180,
    pivotBrakeMul,
    pivotBalanceLoss,
    turnLean: player._turnLean,
    armSwingMul,
    inertiaDrag,
  };
}

/**
 * Perfiles técnicos de golpeo para pases y tiros:
 * - Pases: 'raso_interno', 'filtrado', 'centro_globo'
 * - Tiros: 'potente_empeine', 'colocado_rosca', 'vaselina_picada', 'volea_primera'
 * Ajusta windup, follow-through, rotación de cadera, flexión de pierna de apoyo,
 * potencia y precisión según perfil corporal, carrera, equilibrio y fatiga.
 */
export function evaluateKickTechniqueProfile(player, kind, options = {}) {
  const ang = options.ang ?? (player?.facing || 0);
  const power = clamp(options.power ?? 0.5, 0, 1);
  const first = !!options.first;
  const offAxis = player ? Math.abs(Math.atan2(Math.sin(ang - (player.facing || 0)), Math.cos(ang - (player.facing || 0)))) : 0;
  const sp = player ? Math.hypot(player.vx || 0, player.vz || 0) : 0;
  const bal = clamp(player?.balance ?? 1, 0.25, 1);
  const fat = clamp((player?.fatigue || 0) + (player?._muscleFatigue || 0) * 0.45, 0, 1.15);

  const alignedPenalty = offAxis < 0.55 ? 0 : clamp((offAxis - 0.55) / 2.2, 0, 0.85);
  const runPenalty = sp < 4.8 ? 0 : clamp((sp - 4.8) / 5.5, 0, 0.65);
  const offBalancePenalty = clamp(1 - bal, 0, 0.75);

  const PRESETS = {
    raso_interno:    { windup: 0.08, total: 0.30, hipTwist: 0.28, plantBend: 0.24, follow: 0.46, basePow: 1.00, baseErr: 0.94 },
    filtrado:        { windup: 0.095, total: 0.31, hipTwist: 0.34, plantBend: 0.28, follow: 0.56, basePow: 1.03, baseErr: 1.02 },
    centro_globo:    { windup: 0.145, total: 0.40, hipTwist: 0.42, plantBend: 0.36, follow: 0.78, basePow: 1.05, baseErr: 1.08 },
    potente_empeine: { windup: 0.135, total: 0.40, hipTwist: 0.48, plantBend: 0.38, follow: 0.92, basePow: 1.12, baseErr: 1.06 },
    colocado_rosca:  { windup: 0.115, total: 0.37, hipTwist: 0.44, plantBend: 0.32, follow: 0.76, basePow: 0.96, baseErr: 0.86 },
    vaselina_picada: { windup: 0.085, total: 0.30, hipTwist: 0.20, plantBend: 0.30, follow: 0.38, basePow: 0.84, baseErr: 0.92 },
    volea_primera:   { windup: 0.055, total: 0.38, hipTwist: 0.56, plantBend: 0.22, follow: 0.96, basePow: 1.10, baseErr: 1.18 },
  };
  const cfg = PRESETS[kind] || PRESETS.raso_interno;

  const windupSec = (first ? Math.min(cfg.windup, 0.065) : cfg.windup) * (0.9 + power * 0.22 + fat * 0.12);
  const totalSec = (first ? cfg.total * 0.94 : cfg.total) * (0.94 + power * 0.18 + fat * 0.1);
  const powerMul = clamp(cfg.basePow * (1 - alignedPenalty * 0.18 - offBalancePenalty * 0.14 - fat * 0.07), 0.72, 1.2);
  const sigmaMul = clamp(cfg.baseErr * (1 + alignedPenalty * 0.34 + runPenalty * 0.24 + offBalancePenalty * 0.32 + fat * 0.18), 0.78, 1.85);

  return {
    kind,
    windupSec,
    totalSec,
    hipTwist: cfg.hipTwist,
    plantBend: cfg.plantBend,
    followThrough: cfg.follow,
    powerMul,
    sigmaMul,
  };
}



