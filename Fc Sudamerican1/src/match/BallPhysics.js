// Módulo BallPhysics: capa especializada de física realista del balón.
// Encapsula perfiles de superficie/humedad, efecto natural según pie hábil y
// bloqueos/desvíos continuos contra cuerpos y extremidades de los futbolistas.

import { clamp } from '../core/MathUtils.js';
import { BALL, resolveTurf } from '../core/Config.js';
import { syncSpin3D } from './Physics.js';
import { solveBallLimbCollisionProArr, evalDynamicTurfFrictionArr } from './PhysicsBridge.js';

const R = BALL.R;
const _collOut = new Float64Array(11);
const _turfDynOut = new Float64Array(5);
const ZONE_NAMES = ['leg', 'chest', 'shoulder', 'head'];

/** Consulta el desgaste real acumulado en una celda concreta del campo (0..1). */
export function getDynamicTurfCellWear(turfWear, x, z) {
  if (!turfWear) return 0;
  if (turfWear.grid && turfWear.grid.length > 0) {
    const cols = turfWear.cols || TURF_GRID_COLS;
    const rows = turfWear.rows || TURF_GRID_ROWS;
    const gx = clamp(Math.floor(((x + 52.5) / 105) * cols), 0, cols - 1);
    const gz = clamp(Math.floor(((z + 34) / 68) * rows), 0, rows - 1);
    return clamp(turfWear.grid[gz * cols + gx] || 0, 0, 1);
  }
  const inHomeBox = x < -36 && Math.abs(z) < 18;
  const inAwayBox = x > 36 && Math.abs(z) < 18;
  const inCenter = Math.hypot(x, z) < 11;
  return clamp(
    inHomeBox ? (turfWear.homeBox || 0) : inAwayBox ? (turfWear.awayBox || 0) : inCenter ? (turfWear.center || 0) : 0,
    0,
    0.78,
  );
}

/**
 * Devuelve un perfil legible de cómo el clima y el césped afectan al bote,
 * la fricción de rodadura y el agarre aerodinámico del balón.
 */
export function getSurfacePhysicsProfile(weather = 'soleado', turfMode = 'auto', isFutsal = false) {
  const turf = resolveTurf(turfMode, weather, isFutsal);
  const indoor = !!turf.indoor || isFutsal || turfMode === 'parquet';
  const moisture = indoor ? 0 : (turf.moisture ?? (weather === 'lluvia' ? 0.85 : weather === 'nieve' ? 0.45 : 0.14));
  const label = indoor
    ? 'PARQUET · Rodadura veloz y bote controlado'
    : weather === 'lluvia'
      ? 'HÚMEDO · Bote rápido y bajo'
      : weather === 'nieve'
        ? 'PESADO · Mayor fricción'
        : turfMode === 'seco'
          ? 'SECO · Fricción media-alta'
          : turfMode === 'humedo'
            ? 'REGADO · Rodadura veloz'
            : 'ÓPTIMO · Bote equilibrado';
  return {
    moisture,
    indoor,
    restitution: turf.rest ?? 0.62,
    rollDrag: turf.rollA ?? BALL.ROLL_A,
    bounceFriction: turf.bounceFric ?? 0.14,
    grip: turf.grip ?? 0.92,
    label,
  };
}

/**
 * Ajusta el efecto/comba (spinY) según el pie hábil del lanzador y el tipo de golpeo.
 * Si el jugador golpea con su pierna natural, el balón adquiere una rosca más limpia y marcada;
 * si fuerza con la pierna menos hábil, el efecto disminuye ligeramente.
 */
export function applyPreferredFootCurve(player, spinY, meta = {}) {
  const raw = Number.isFinite(spinY) ? spinY : 0;
  if (!player || Math.abs(raw) < 0.01) return raw;
  const foot = (player.data && player.data.preferredFoot) || 'right';
  const dir = player.team ? player.team.dir : 1;
  // Conducción/tiro con el interior del pie natural genera efecto hacia dentro
  const naturalSign = foot === 'left' ? -dir : dir;
  const withNatural = Math.sign(raw) === naturalSign;
  const weakFactor = foot === 'both' ? 1.06 : (withNatural ? 1.12 : 0.88);
  const styleBoost = meta.type === 'shot' && meta.shot && (meta.shot.kind === 'finesse' || meta.shot.kind === 'trivela') ? 1.08 : 1.0;
  const maxAbs = (meta.type === 'shot' || meta.shot) ? 1.02 : 1.6;
  return clamp(raw * weakFactor * styleBoost, -maxAbs, maxAbs);
}

/**
 * Comprueba desvíos y bloqueos realistas cuando un balón libre a velocidad media-alta
 * impacta en el torso, piernas o espalda de un jugador sin que llegue a controlarlo.
 * Evita que los remates atraviesen defensas y genera rechaces con transferencia de spin.
 */
export function resolveBallBodyDeflections(match) {
  const b = match.ball;
  if (!b || b.owner || b.frozen || b.held) return null;
  const sp = Math.hypot(b.vx, b.vy, b.vz);
  if (sp < 6.8 || b.y > 2.05) return null;
  const fresh = (match.clock - b.kickTime) < 0.14;
  const all = match.active;

  const bx0 = Number.isFinite(b.prevX) ? b.prevX : (b.x - b.vx * (1 / 60));
  const by0 = Number.isFinite(b.prevY) ? b.prevY : (b.y - b.vy * (1 / 60));
  const bz0 = Number.isFinite(b.prevZ) ? b.prevZ : (b.z - b.vz * (1 / 60));

  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    if (p.sentOff || p.isGK || p.state === 'down') continue;
    if (fresh && p === b.lastKicker) continue;
    if (p.cooldownControl > 0 && p === b.lastTouch) continue;

    // Los propios compañeros solo bloquean tiros muy cercanos si están de espaldas; rivales siempre
    const isEnemy = !b.lastKicker || p.team !== b.lastKicker.team;
    const isShot = b.kickType === 'shot';
    if (!isEnemy && (!isShot || sp < 14 || match.clock - b.kickTime < 0.25)) continue;

    const height = 1.82 * ((p.data && p.data.height) || 1);
    const hit = solveBallLimbCollisionProArr(
      bx0, by0, bz0, b.x, b.y, b.z,
      b.vx, b.vy, b.vz, b.wx || 0, b.wy || 0, b.wz || 0,
      p.x, p.z, p.vx || 0, p.vz || 0,
      p.radius || 0.34, height, p.mass || 72,
      p.facing || 0, p.state === 'slide', R, _collOut,
    );
    if (!hit) continue;

    const zoneIdx = _collOut[10] | 0;
    const chestHit = zoneIdx === 1;
    b.x = _collOut[0];
    b.z = _collOut[1];
    b.vx = _collOut[2];
    b.vy = _collOut[3];
    b.vz = _collOut[4];
    b.wx = _collOut[5];
    b.wy = _collOut[6];
    b.wz = _collOut[7];
    b.spinY = clamp(b.wy / 14.0, -1.6, 1.6);

    // Impulso de retroceso físico al cuerpo del defensor/bloqueador
    const rx = _collOut[8], rz = _collOut[9];
    const recoilMag = Math.hypot(rx, rz);
    if (recoilMag > 0.02) {
      p.impulseX = (p.impulseX || 0) + rx;
      p.impulseZ = (p.impulseZ || 0) + rz;
      p.balance = Math.max(0.18, (p.balance ?? 1) - Math.min(0.18, recoilMag * 0.08));
      p._hitImpactPulse = Math.min(1.8, (p._hitImpactPulse || 0) + Math.min(1.1, recoilMag * 0.45));
    }

    b.lastTouch = p;
    b.lastDeflectTime = match.clock;
    b.lastDeflectBy = p;
    b.lastDeflectZone = ZONE_NAMES[zoneIdx] || 'leg';
    b.passTarget = null;
    b.predTick = -1;
    p.cooldownControl = Math.max(p.cooldownControl, 0.22);

    if (isEnemy && isShot && p.team) {
      if (p.team.stats) p.team.stats.blocks = (p.team.stats.blocks || 0) + 1;
      match.emit('touch', { player: p, block: true, speed: sp, gk: false, zone: b.lastDeflectZone });
      if (match.audio && match.audio.bounce) match.audio.bounce(Math.min(12, sp * 0.65), b);
    } else {
      match.emit('touch', { player: p, block: false, deflect: true, speed: sp, gk: false, zone: b.lastDeflectZone });
    }
    return { player: p, speed: sp, chestHit, isShot, zone: b.lastDeflectZone };
  }
  return null;
}

/**
 * Micro-sistema de First Touch: selecciona amortiguación según altura del balón
 * (empeine / muslo / pecho), penaliza controles largos bajo presión rival y
 * favorece orientar el primer toque hacia el pie hábil o espacio libre.
 */
export function evaluateFirstTouchProfile(player, ball, pressureLevel = 0, receiveAngle = 0) {
  const y = ball?.y ?? R;
  const h = (player?.data && player.data.height) || 1;
  const relH = y / Math.max(0.85, h);
  const bodyPart = relH >= 0.62 ? 'pecho' : relH >= 0.31 ? 'muslo' : 'empeine';

  const ctrl = clamp((player?.a?.control ?? 72) / 100, 0.45, 0.99);
  const fat = clamp(player?.fatigue ?? 0, 0, 1);
  const press = clamp(pressureLevel, 0, 1.6);

  // Bajo presión alta y balón veloz, el control se alarga si no hay gran técnica
  const speed = ball ? Math.hypot(ball.vx, ball.vz) : 0;
  const heavyPenalty = clamp(press * 0.24 + Math.max(0, speed - 10) * 0.025 + fat * 0.14 - ctrl * 0.22, 0, 0.58);
  const partCushion = bodyPart === 'pecho' ? 0.78 : bodyPart === 'muslo' ? 0.84 : 0.92;
  const settleMul = clamp(partCushion - heavyPenalty * 0.22, 0.52, 0.95);
  const touchDistance = clamp(0.32 + heavyPenalty * 0.65 + (bodyPart === 'empeine' ? 0.04 : 0.1), 0.28, 1.15);

  // Sutil orientación hacia el pie hábil cuando no hay rival encima
  const foot = (player?.data && player.data.preferredFoot) || 'right';
  const dir = player?.team ? player.team.dir : 1;
  const footBias = (foot === 'both' || press > 0.7) ? 0 : (foot === 'left' ? -0.09 : 0.09) * dir;
  const orientedAngle = receiveAngle + footBias;

  return {
    bodyPart,
    settleMul,
    touchDistance,
    orientedAngle,
    heavyTouchPenalty: heavyPenalty,
  };
}

export const TURF_GRID_COLS = 21;
export const TURF_GRID_ROWS = 14;

/**
 * Lluvia y desgaste REAL acumulado por celda de grid alteran trayectorias rasas:
 * - Césped húmedo acelera el bote raso (skid) al deslizar.
 * - Solo las celdas realmente pisadas/castigadas durante el partido desvían el balón
 *   usando el desgaste acumulado y su gradiente local respecto a las celdas vecinas.
 */
export function applyTurfWearDeflection(ball, weather = 'soleado', turfMode = 'auto', turfWear = null, isFutsal = false) {
  if (!ball || ball.owner || ball.frozen || ball.held) return false;
  const indoor = isFutsal || !!ball.isFutsal || turfMode === 'parquet';
  if (indoor) {
    // Parquet liso de Fútbol Sala: cero desgaste ni charcos; efecto arrastre raso tras pases fuertes
    const sp = Math.hypot(ball.vx, ball.vz);
    if (ball.y <= 0.24 && sp > 5.0) {
      const isGroundPass = ball.kickType === 'pass' || ball.kickType === 'through' || ball.kickType === 'clear';
      if (isGroundPass) {
        // Conserva velocidad horizontal con sutil efecto arrastre y aplasta mini-botes en madera pulida
        ball.vx *= 1.0018;
        ball.vz *= 1.0018;
        if (ball.vy > 0.1 && ball.vy < 1.35) ball.vy *= 0.82;
      }
      // Sutil mordida lateral del efecto sobre el barniz
      const spin = ball.spinY || 0;
      if (Math.abs(spin) > 0.08) {
        const tx = -ball.vz / sp;
        const tz = ball.vx / sp;
        const skid = clamp(spin * 0.022, -0.045, 0.045);
        ball.vx += tx * skid;
        ball.vz += tz * skid;
      }
      return true;
    }
    return false;
  }
  if (ball.y > 0.26) return false;
  const sp = Math.hypot(ball.vx, ball.vz);
  if (sp < 4.5) return false;

  const wet = weather === 'lluvia' || turfMode === 'humedo';
  const heavy = weather === 'nieve' || turfMode === 'pesado';
  const moisture = clamp(ball.wetness || (wet ? 0.85 : heavy ? 0.45 : 0.14), 0, 1);
  const tempC = Number.isFinite(ball.tempC) ? ball.tempC : 20;

  let wear = 0;
  let gradX = 0;
  let gradZ = 0;
  let diagDiff = 0;
  let eventPhase = 0;
  if (turfWear && turfWear.grid && turfWear.grid.length > 0) {
    const cols = turfWear.cols || TURF_GRID_COLS;
    const rows = turfWear.rows || TURF_GRID_ROWS;
    const grid = turfWear.grid;
    const gx = clamp(Math.floor(((ball.x + 52.5) / 105) * cols), 0, cols - 1);
    const gz = clamp(Math.floor(((ball.z + 34) / 68) * rows), 0, rows - 1);
    const gxL = Math.max(0, gx - 1);
    const gxR = Math.min(cols - 1, gx + 1);
    const gzU = Math.max(0, gz - 1);
    const gzD = Math.min(rows - 1, gz + 1);
    wear = clamp(grid[gz * cols + gx] || 0, 0, 1);
    const wL = grid[gz * cols + gxL] || 0;
    const wR = grid[gz * cols + gxR] || 0;
    const wU = grid[gzU * cols + gx] || 0;
    const wD = grid[gzD * cols + gx] || 0;
    const wNW = grid[gzU * cols + gxL] || 0;
    const wNE = grid[gzU * cols + gxR] || 0;
    const wSW = grid[gzD * cols + gxL] || 0;
    const wSE = grid[gzD * cols + gxR] || 0;
    gradX = wR - wL;
    gradZ = wD - wU;
    diagDiff = (wSE - wNW) - (wSW - wNE);
    const evt = turfWear.events || 0;
    eventPhase = ((evt & 1) ? 1 : -1) * Math.min(1, evt / 40);
  } else if (turfWear) {
    wear = getDynamicTurfCellWear(turfWear, ball.x, ball.z);
  }

  // Fricción dinámica anisotrópica C++20 #64 (celdas reales, charcos y grano de corte)
  evalDynamicTurfFrictionArr(ball.x, ball.z, ball.vx, ball.vz, wear, moisture, tempC, 0.94, false, _turfDynOut);
  const rollDragMul = _turfDynOut[0];
  const skidBoost = _turfDynOut[2];
  const bounceRestMul = _turfDynOut[3];
  const divotPop = _turfDynOut[4];
  ball.turfRollDragMul = rollDragMul;

  if (wet && wear > 0.28) {
    // Charco real en zona muy pisada: frena el balón en seco y mata el efecto
    const puddleDrag = clamp(1 - (wear - 0.22) * 0.032, 0.968, 0.996);
    ball.vx *= puddleDrag;
    ball.vz *= puddleDrag;
    ball.spinY = (ball.spinY || 0) * 0.96;
    if (ball.vy > 0.25) ball.vy *= 0.86;
  } else if (skidBoost > 0 && wet) {
    ball.vx *= 1 + skidBoost * 0.65;
    ball.vz *= 1 + skidBoost * 0.65;
    if (ball.vy > 0.4) ball.vy *= Math.min(0.95, bounceRestMul);
  } else if (rollDragMul > 1.01) {
    const dragStep = Math.max(0.992, 1 - (rollDragMul - 1) * 0.0045);
    ball.vx *= dragStep;
    ball.vz *= dragStep;
  } else if (rollDragMul < 0.99) {
    const fastStep = Math.min(1.003, 1 + (1 - rollDragMul) * 0.0028);
    ball.vx *= fastStep;
    ball.vz *= fastStep;
  }

  if (heavy && rollDragMul < 1.15) {
    ball.vx *= 0.9975;
    ball.vz *= 0.9975;
  }

  if (wear > 0.08 && sp > 7.0) {
    const tx = -ball.vz / sp;
    const tz = ball.vx / sp;
    // Desvío lateral guiado únicamente por el historial real de desgaste del partido
    const gradProj = gradX * tx + gradZ * tz;
    const lateral = (gradProj * 0.095 + diagDiff * 0.04 + eventPhase * 0.012 * wear) * wear;
    ball.vx += tx * lateral;
    ball.vz += tz * lateral;
    const isGroundPass = ball.kickType === 'pass' || ball.kickType === 'through' || ball.kickType === 'lob' || ball.kickType === 'cross';
    if (!isGroundPass && ball.vy <= 0.12 && divotPop > 0.01) {
      ball.vy += divotPop * (0.5 + Math.min(1, (Math.hypot(gradX, gradZ) + Math.abs(diagDiff)) * 2.5));
    }
    return true;
  }
  return wet || heavy || Math.abs(rollDragMul - 1) > 0.03;
}

/**
 * Calcula la separación y cadencia lateral de conducción según velocidad,
 * sprint, fatiga, pivote 180° y pie hábil del jugador.
 */
export function computeDribbleTouchOffset(player, speed = 0, sprinting = false, stridePhase = 0) {
  const control = clamp((player?.a?.control ?? 72) / 100, 0.45, 0.99);
  const fat = clamp(player?.fatigue ?? 0, 0, 1);
  const pivoting = (player?._pivotT || 0) > 0;
  const strideSin = Math.sin(stridePhase * 2);
  const touch = 0.5 + 0.5 * strideSin;
  const foot = (player?.data && player.data.preferredFoot) || 'right';
  const footSign = foot === 'left' ? -1 : 1;

  // Al caminar/trotar o en pivote el balón va más pegado; en sprint se adelanta más
  const touchLead = sprinting ? (0.14 + (1 - control) * 0.18 + fat * 0.08) : (pivoting ? 0.04 : 0.072);
  const baseLead = pivoting ? 0.28 : 0.32;
  const lead = baseLead + speed * (sprinting ? 0.095 : 0.068) + touch * speed * touchLead;
  const latAmp = sprinting ? 0.046 : pivoting ? 0.06 : 0.094;
  const lat = (Math.sin(stridePhase) * latAmp + footSign * 0.036) * Math.min(1, speed / 2.0);
  const hop = (speed > 2.8 && !pivoting) ? Math.max(0, strideSin) * 0.022 * Math.min(1, speed / 6.5) : 0;

  return { lead, lat, hop, tight: pivoting || !sprinting };
}

/**
 * Perfila el efecto (spinY) y el empuje vertical (lift) según tipo de golpeo
 * y pie hábil del ejecutor:
 * - 'raso_interno': ligero efecto natural de borde interno
 * - 'filtrado': curva sutil para esquivar al central
 * - 'centro_globo': backspin suave para que el centro caiga en zona
 * - 'potente_empeine': menos spin lateral + caída (knuckle/dip)
 * - 'colocado_rosca': comba acentuada con pie natural
 * - 'vaselina_picada': backspin alto para frenar al botar
 * - 'volea_primera': golpe seco descendente
 */
export function applyStrikeSpinProfile(player, strikeKind, rawSpin = 0, power = 0.5) {
  const foot = (player?.data && player.data.preferredFoot) || 'right';
  const dir = player?.team ? player.team.dir : 1;
  const natSign = foot === 'left' ? -dir : dir;
  const spin = Number.isFinite(rawSpin) ? rawSpin : 0;

  if (strikeKind === 'potente_empeine') {
    return { spinY: clamp(spin * 0.22, -0.45, 0.45), lift: -0.22 - power * 0.14 };
  }
  if (strikeKind === 'colocado_rosca') {
    const base = Math.abs(spin) > 0.08 ? spin : natSign * 0.54;
    return { spinY: clamp(base, -0.78, 0.78), lift: -0.14 };
  }
  if (strikeKind === 'vaselina_picada') {
    return { spinY: clamp(spin * 0.35, -0.45, 0.45), lift: 0.18 };
  }
  if (strikeKind === 'levantado_controlado') {
    return { spinY: clamp(spin * 0.48, -0.75, 0.75), lift: -0.14 - power * 0.10 };
  }
  if (strikeKind === 'volea_primera') {
    return { spinY: clamp(spin * 0.55, -1.0, 1.0), lift: -0.28 };
  }
  if (strikeKind === 'centro_globo') {
    return { spinY: clamp(spin * 1.05, -1.75, 1.75), lift: 0.08 };
  }
  if (strikeKind === 'filtrado') {
    return { spinY: clamp(applyPreferredFootCurve(player, spin, { type: 'through' }), -1.4, 1.4), lift: 0 };
  }
  return { spinY: clamp(applyPreferredFootCurve(player, spin, { type: 'pass' }), -1.1, 1.1), lift: 0 };
}


