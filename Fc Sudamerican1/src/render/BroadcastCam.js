// Módulo BroadcastCam: dirección televisiva contextual con zoom dinámico según
// zona del campo/velocidad del balón, respiración orgánica en tensión/descuento
// y secuencias cortas de repetición para goles y ocasiones claras.

import { clamp } from '../core/MathUtils.js';
import { PITCH } from '../core/Config.js';

const { HL } = PITCH;

/**
 * Calcula el ajuste de zoom (delta FOV en grados) para la cámara de transmisión:
 * - Acerca el plano en el último tercio, el área rival y en remates rápidos.
 * - Abre ligeramente el plano en transiciones por el mediocampo para mayor lectura táctica.
 */
export function computeBroadcastZoom(fx = 0, fz = 0, ballSpeed = 0, epicTime = false) {
  const boxFactor = clamp((Math.abs(fx) - (HL - 26)) / 24, 0, 1);
  const speedTight = clamp((ballSpeed - 15) / 18, 0, 1);
  const midfieldWide = Math.abs(fx) < 16 && ballSpeed < 11 ? 1.4 : 0;
  const sideBonus = fz < -15 ? -1.1 : fz > 18 ? 0.6 : 0;
  const tensionZoom = epicTime ? -1.15 : 0;
  return clamp(-boxFactor * 3.1 - speedTight * 1.45 + midfieldWide + sideBonus + tensionZoom, -5.2, 2.2);
}

/**
 * Aporta una sutil respiración televisiva (en metros) durante momentos de máxima
 * tensión (tiempo añadido, ocasiones claras, goles).
 */
export function computeBroadcastBreath(t = 0, tension = 0) {
  const amp = clamp(tension, 0, 1) * 0.14;
  return {
    dx: Math.sin(t * 1.9) * amp,
    dy: Math.cos(t * 1.4) * amp * 0.65,
  };
}

/**
 * Secuencia corta y televisiva de ángulos para repeticiones instantáneas.
 */
export function selectReplayAngles(reason = 'goal') {
  if (reason === 'goal') return ['tvzoom', 'behind', 'close'];
  if (reason === 'chance') return ['tvzoom', 'lateral'];
  return ['tvzoom', 'behind'];
}
