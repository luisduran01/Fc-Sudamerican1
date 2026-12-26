// Módulo BallPhysics: capa especializada de física realista del balón.
// Encapsula perfiles de superficie/humedad, efecto natural según pie hábil y
// bloqueos/desvíos continuos contra cuerpos y extremidades de los futbolistas.

import { clamp } from '../core/MathUtils.js';
import { BALL, resolveTurf } from '../core/Config.js';
import { syncSpin3D } from './Physics.js';

const R = BALL.R;

/**
 * Devuelve un perfil legible de cómo el clima y el césped afectan al bote,
 * la fricción de rodadura y el agarre aerodinámico del balón.
 */
export function getSurfacePhysicsProfile(weather = 'soleado', turfMode = 'auto') {
  const turf = resolveTurf(turfMode, weather);
  const moisture = turf.moisture ?? (weather === 'lluvia' ? 0.85 : weather === 'nieve' ? 0.45 : 0.14);
  const label = weather === 'lluvia'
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
  const styleBoost = meta.type === 'shot' && meta.shot && (meta.shot.kind === 'finesse' || meta.shot.kind === 'trivela') ? 1.14 : 1.0;
  return clamp(raw * weakFactor * styleBoost, -1.9, 1.9);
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

  for (let i = 0; i < all.length; i++) {
    const p = all[i];
    if (p.sentOff || p.isGK || p.state === 'down') continue;
    if (fresh && p === b.lastKicker) continue;
    if (p.cooldownControl > 0 && p === b.lastTouch) continue;

    const dx = b.x - p.x;
    const dz = b.z - p.z;
    const d = Math.hypot(dx, dz);
    const bodyR = (p.radius || 0.34) + R + (p.state === 'slide' || p.state === 'tackle' ? 0.22 : 0.08);
    if (d > bodyR || d < 0.001) continue;

    const height = 1.82 * ((p.data && p.data.height) || 1);
    if (b.y > height + R) continue;

    // Solo rebota si se dirige hacia el cuerpo (producto punto negativo con la normal)
    const nx = dx / d;
    const nz = dz / d;
    const vn = b.vx * nx + b.vz * nz;
    if (vn >= -1.2) continue;

    // Los propios compañeros solo bloquean tiros muy cercanos si están de espaldas; rivales siempre
    const isEnemy = !b.lastKicker || p.team !== b.lastKicker.team;
    const isShot = b.kickType === 'shot';
    if (!isEnemy && (!isShot || sp < 14 || match.clock - b.kickTime < 0.25)) continue;

    // Restitución realista según zona de impacto (pecho absorbe más, espinilla/pierna rechaza seco)
    const chestHit = b.y >= height * 0.56 && b.y <= height * 0.85;
    const restitution = chestHit ? 0.42 : (p.state === 'slide' ? 0.56 : 0.52);
    const impulse = -(1 + restitution) * vn;

    b.x = p.x + nx * (bodyR + 0.04);
    b.z = p.z + nz * (bodyR + 0.04);
    b.vx = b.vx + nx * impulse + p.vx * 0.25;
    b.vz = b.vz + nz * impulse + p.vz * 0.25;
    b.vy = Math.max(b.vy * 0.55, chestHit ? 1.8 : 2.6 + Math.min(3.5, Math.abs(vn) * 0.14));

    // Transferencia tangencial de giro (desvío envenenado)
    const tx = -nz;
    const tz = nx;
    const vt = b.vx * tx + b.vz * tz;
    b.spinY = clamp((b.spinY || 0) * 0.45 + vt * 0.055, -1.6, 1.6);
    syncSpin3D(b);

    b.lastTouch = p;
    b.passTarget = null;
    b.predTick = -1;
    p.cooldownControl = Math.max(p.cooldownControl, 0.22);

    if (isEnemy && isShot && p.team) {
      if (p.team.stats) p.team.stats.blocks = (p.team.stats.blocks || 0) + 1;
      match.emit('touch', { player: p, block: true, speed: sp, gk: false });
      if (match.audio && match.audio.bounce) match.audio.bounce(Math.min(12, sp * 0.65), b);
    } else {
      match.emit('touch', { player: p, block: false, deflect: true, speed: sp, gk: false });
    }
    return { player: p, speed: sp, chestHit, isShot };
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

/**
 * Lluvia y zonas desgastadas del césped alteran trayectorias rasas:
 * - Césped húmedo acelera el bote raso (skid) al deslizar.
 * - Parches gastados introducen un leve bote irregular y desvío lateral.
 */
export function applyTurfWearDeflection(ball, weather = 'soleado', turfMode = 'auto', turfWear = null) {
  if (!ball || ball.owner || ball.frozen || ball.held) return false;
  if (ball.y > 0.26) return false;
  const sp = Math.hypot(ball.vx, ball.vz);
  if (sp < 4.5) return false;

  const wet = weather === 'lluvia' || turfMode === 'humedo';
  const heavy = weather === 'nieve' || turfMode === 'pesado';
  // Desgaste progresivo en zonas críticas (centro y áreas)
  const inHomeBox = ball.x < -36 && Math.abs(ball.z) < 18;
  const inAwayBox = ball.x > 36 && Math.abs(ball.z) < 18;
  const inCenter = Math.hypot(ball.x, ball.z) < 11;
  const dynWear = turfWear
    ? (inHomeBox ? (turfWear.homeBox || 0) : inAwayBox ? (turfWear.awayBox || 0) : inCenter ? (turfWear.center || 0) : 0)
    : 0;
  const baseWear = (inHomeBox || inAwayBox) ? 0.22 : inCenter ? 0.18 : 0.05;
  const wear = clamp(baseWear + dynWear * 0.45, 0.05, 0.78);

  if (wet) {
    // El balón se desliza más rápido y bajo sobre césped mojado
    ball.vx *= 1.0012;
    ball.vz *= 1.0012;
    if (ball.vy > 0.4) ball.vy *= 0.92;
  } else if (heavy) {
    ball.vx *= 0.9968;
    ball.vz *= 0.9968;
  }

  if (wear > 0.15 && sp > 7.0) {
    // Leve bote irregular determinista-rápido que empeora con el césped castigado
    const jitter = Math.sin(ball.x * 1.9 + ball.z * 2.3) * 0.055 * wear;
    const tx = -ball.vz / sp;
    const tz = ball.vx / sp;
    ball.vx += tx * jitter;
    ball.vz += tz * jitter;
    const isGroundPass = ball.kickType === 'pass' || ball.kickType === 'through' || ball.kickType === 'lob' || ball.kickType === 'cross';
    if (!isGroundPass && ball.vy <= 0.12 && Math.abs(jitter) > 0.007) ball.vy += 0.2 * wear;
    return true;
  }
  return wet || heavy;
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
    const base = Math.abs(spin) > 0.08 ? spin : natSign * 0.85;
    return { spinY: clamp(applyPreferredFootCurve(player, base, { type: 'shot', shot: { kind: 'finesse' } }), -1.9, 1.9), lift: -0.18 };
  }
  if (strikeKind === 'vaselina_picada') {
    return { spinY: clamp(spin * 0.35, -0.4, 0.4), lift: 0.24 };
  }
  if (strikeKind === 'volea_primera') {
    return { spinY: clamp(spin * 0.55, -1.0, 1.0), lift: -0.28 };
  }
  if (strikeKind === 'centro_globo') {
    return { spinY: clamp(spin * 1.05, -1.75, 1.75), lift: 0.14 };
  }
  if (strikeKind === 'filtrado') {
    return { spinY: clamp(applyPreferredFootCurve(player, spin, { type: 'through' }), -1.4, 1.4), lift: 0 };
  }
  return { spinY: clamp(applyPreferredFootCurve(player, spin, { type: 'pass' }), -1.1, 1.1), lift: 0 };
}


