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
