// Física del balón (cuerpo rígido 3D con inercia, velocidad angular, aerodinámica
// y contacto/fricción con césped según estado del terreno), contacto pie-balón,
// colisión con portería y solvers predictivos para pases, centros y tiros.

import { BALL, PITCH, resolveTurf } from '../core/Config.js';
import { clamp } from '../core/MathUtils.js';

const R = BALL.R;
const MASS = BALL.MASS;
const INERTIA = BALL.INERTIA;
const SPIN_RAD = 14.0; // escala entre spinY (-1.5..1.5) y rad/s reales

/** Desgaste espacial del terreno (0 = intacto, 0..0.38 = zonas castigadas). */
export function turfWearAt(x, z) {
  const ax = Math.abs(x), az = Math.abs(z);
  let w = 0;
  // Áreas pequeñas frente a porterías
  const dBox = Math.hypot(Math.max(0, ax - (PITCH.HL - 5.2)), Math.max(0, az - 6.8));
  if (dBox < 3.6) w = Math.max(w, 0.36 * (1 - dBox / 3.6));
  // Puntos de penalti y punto central
  const dPen = Math.hypot(ax - (PITCH.HL - PITCH.PEN_SPOT), az);
  if (dPen < 1.8) w = Math.max(w, 0.28 * (1 - dPen / 1.8));
  const dCtr = Math.hypot(x, z);
  if (dCtr < 2.2) w = Math.max(w, 0.22 * (1 - dCtr / 2.2));
  return w;
}

/** Sincroniza wx/wy/wz a partir de spinY/lift cuando lo fijan solvers heredados. */
export function syncSpin3D(s) {
  const hs = Math.hypot(s.vx, s.vz);
  s.wy = (s.spinY || 0) * SPIN_RAD;
  if (hs > 0.25 && Math.abs(s.lift || 0) > 1e-4) {
    // ω_horiz perpendicular a v para generar fuerza vertical (ω × v)_y = wz*vx - wx*vz
    const ux = s.vx / hs, uz = s.vz / hs;
    const wMag = (s.lift || 0) * 18.0;
    s.wx = -uz * wMag;
    s.wz = ux * wMag;
  } else {
    s.wx = s.wx || 0;
    s.wz = s.wz || 0;
  }
}

/**
 * Calcula la transferencia física pie-balón en el punto de impacto:
 * velocidad relativa, superficie de golpeo, ángulo, potencia y torque 3D resultante.
 */
export function computeFootBallContact(player, ball, aimAng, speed, elev, opts = {}) {
  const surface = opts.surface || 'instep'; // instep | inside | outside | chip | header | sole
  const power = clamp(opts.power ?? 0.5, 0, 1);
  const bal = clamp(player.balance ?? 1, 0.25, 1.05);
  const footMass = 1.35 + ((player.a?.fuerza || 75) / 100) * 0.45;
  const eRest = surface === 'inside' ? 0.62 : surface === 'outside' ? 0.70 : surface === 'header' ? 0.54 : 0.74;
  const massFactor = (footMass * (1 + eRest)) / (footMass + MASS);

  const ca = Math.cos(aimAng), sa = Math.sin(aimAng);
  const ce = Math.cos(elev), se = Math.sin(elev);
  const dirX = ca * ce, dirY = se, dirZ = sa * ce;

  // Velocidad del pie en la dirección del golpeo compensando la velocidad relativa actual
  const bProj = ball.vx * dirX + ball.vy * dirY + ball.vz * dirZ;
  const targetRel = Math.max(0, speed - bProj * 0.16);
  const footSpeed = (targetRel / Math.max(0.5, massFactor)) * (0.94 + 0.06 * bal);
  const imp = massFactor * footSpeed;

  const outSpeed = clamp(imp * (0.95 + 0.08 * power), 2.5, 42);
  const vx = dirX * outSpeed + player.vx * 0.05;
  const vy = dirY * outSpeed;
  const vz = dirZ * outSpeed + player.vz * 0.05;

  // Brazo de palanca en la esfera respecto al centro del balón -> torque τ = r × J -> Δω = τ / I
  const rightX = -sa, rightZ = ca;
  let latOff = 0; // desplazamiento lateral del punto de impacto (m)
  let vertOff = 0; // desplazamiento vertical (m)
  if (surface === 'inside') {
    latOff = (opts.spinSign || 1) * 0.028 * (0.5 + 0.5 * power);
    vertOff = -0.008;
  } else if (surface === 'outside') {
    latOff = (opts.spinSign || 1) * 0.036;
    vertOff = -0.006;
  } else if (surface === 'chip') {
    vertOff = -0.042;
  } else if (surface === 'instep') {
    vertOff = power > 0.75 ? 0.014 : -0.004;
    latOff = (opts.spinSign || 0) * 0.016;
  } else if (surface === 'header') {
    vertOff = power > 0.5 ? 0.018 : -0.012;
  }

  // Magnitud de torque escalada para convertir brazo de golpeo en rad/s naturales
  const spinTorque = (outSpeed * MASS * 0.24) / INERTIA;
  const wy = -latOff * spinTorque * 0.16;
  const wTop = vertOff * spinTorque * 0.18;
  const wx = -sa * wTop;
  const wz = ca * wTop;

  return {
    vx, vy, vz,
    wx, wy, wz,
    spinY: clamp(wy / SPIN_RAD, -1.65, 1.65),
    lift: clamp(-vertOff * 5.2, -0.45, 0.45),
    contact: { ox: -dirX * R + rightX * latOff, oy: vertOff, oz: -dirZ * R + rightZ * latOff },
  };
}

/**
 * Avanza el estado del balón un paso dt (cuerpo rígido 3D, aerodinámica, Magnus y fricción).
 * Devuelve la velocidad de impacto vertical si ha botado (0 si no).
 * s: { x, y, z, vx, vy, vz, wx, wy, wz, spinY, lift }
 */
export function stepBall(s, dt, surface = 'soleado', turfMode = 'auto') {
  let bounce = 0;
  const turf = typeof surface === 'object' && surface ? surface : resolveTurf(turfMode, surface);
  const wear = turfWearAt(s.x, s.z);
  const rollAMul = turf.rollA * (1 + wear * 0.22);
  const rollKMul = turf.rollK * (1 + wear * 0.18);
  const restMul = turf.rest * (1 - wear * 0.12);
  const bFricMul = turf.bounceFric;
  const muKinetic = BALL.KINETIC_MU * turf.mu * (1 + wear * 0.14);
  const muStatic = BALL.STATIC_MU * turf.mu;

  if (s.wx === undefined || s.wy === undefined || s.wz === undefined) syncSpin3D(s);

  if (s.y <= R + 1e-4 && s.vy === 0) {
    // Contacto continuo sobre el césped: fricción cinética si desliza, resistencia de rodadura si rueda.
    const hs = Math.hypot(s.vx, s.vz);
    if (hs > 1e-3) {
      // Velocidad del punto inferior de la esfera respecto al suelo: v_cp = v + ω × (0, -R, 0) = (vx - wz*R, vz + wx*R)
      const slipX = s.vx - (s.wz || 0) * R;
      const slipZ = s.vz + (s.wx || 0) * R;
      const slipSp = Math.hypot(slipX, slipZ);
      if (slipSp > 0.35) {
        const slipFric = Math.min(slipSp, muKinetic * BALL.G * dt * 1.45);
        const ux = slipX / slipSp, uz = slipZ / slipSp;
        s.vx -= ux * slipFric * 0.45;
        s.vz -= uz * slipFric * 0.45;
        const dw = (slipFric * MASS * R) / INERTIA;
        s.wz = (s.wz || 0) + ux * dw * 0.65;
        s.wx = (s.wx || 0) - uz * dw * 0.65;
      }
      const nhs = Math.hypot(s.vx, s.vz);
      if (nhs > 1e-3) {
        const decel = (BALL.ROLL_A * rollAMul + BALL.ROLL_K * rollKMul * nhs) * dt;
        const nh = Math.max(0, nhs - decel);
        const k = nh / nhs;
        s.vx *= k;
        s.vz *= k;
        // Rosca residual sobre el césped (atenuada en terreno mojado)
        const spinGrip = turf.moisture > 0.7 ? 0.62 : 1;
        const curl = (s.spinY || 0) * 0.058 * spinGrip * dt;
        if (Math.abs(curl) > 1e-6) {
          const rx = s.vx * Math.cos(curl) - s.vz * Math.sin(curl);
          s.vz = s.vx * Math.sin(curl) + s.vz * Math.cos(curl);
          s.vx = rx;
        }
      }
      // Sincroniza rotación de rodadura pura suave
      s.wz = (s.wz || 0) * 0.8 + (s.vx / R) * 0.2;
      s.wx = (s.wx || 0) * 0.8 - (s.vz / R) * 0.2;
    } else {
      s.vx = 0; s.vz = 0;
      s.wx = 0; s.wz = 0;
    }
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    s.y = R;
    s.spinY = (s.spinY || 0) * Math.exp(-3 * dt);
    s.wy = s.spinY * SPIN_RAD;
    s.lift = 0;
  } else {
    // Vuelo 3D: gravedad + arrastre cuadrático + crisis de arrastre + Magnus 3D (ω × v) + knuckle flutter
    const sp = Math.hypot(s.vx, s.vy, s.vz);
    const hs = Math.hypot(s.vx, s.vz);
    // Ligero ajuste aerodinámico de densidad / crisis de arrastre a alta velocidad
    const reFactor = sp > 18 ? 0.88 + 0.12 * Math.exp(-(sp - 18) * 0.14) : 1;
    const drag = BALL.DRAG * reFactor * sp;

    const wyEff = (s.spinY || 0) * SPIN_RAD;
    // Fuerza Magnus lateral y vertical combinando solver clásico (spinY/lift) y 3D ω×v
    const mLatX = -s.vz * (s.spinY || 0) * BALL.MAGNUS;
    const mLatZ = s.vx * (s.spinY || 0) * BALL.MAGNUS;
    const magVert3D = ((s.wz || 0) * s.vx - (s.wx || 0) * s.vz) * BALL.MAGNUS_3D * 0.35;
    const mLiftY = (s.lift || 0) * BALL.LIFT * hs + magVert3D;

    // Vibración aérea en disparos muy potentes sin rotación (efecto folha seca / knuckleball)
    let knuckX = 0, knuckZ = 0, knuckY = 0;
    const totalSpin = Math.abs(wyEff) + Math.abs(s.wx || 0) + Math.abs(s.wz || 0);
    if (sp > 22 && totalSpin < 4.5 && hs > 2) {
      const ph = (s.x * 0.85 + s.z * 0.65 + s.y * 1.4);
      const amp = clamp((sp - 22) / 10, 0, 1) * (1 - totalSpin / 4.5) * 2.1;
      knuckX = (-s.vz / hs) * Math.sin(ph * 3.1) * amp;
      knuckZ = (s.vx / hs) * Math.sin(ph * 3.1) * amp;
      knuckY = Math.cos(ph * 2.4) * amp * 0.6;
    }

    const ax = -drag * s.vx + mLatX + knuckX;
    const az = -drag * s.vz + mLatZ + knuckZ;
    const ay = -drag * s.vy - BALL.G + mLiftY + knuckY;

    s.vx += ax * dt;
    s.vy += ay * dt;
    s.vz += az * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.z += s.vz * dt;

    const d = Math.exp(-BALL.SPIN_DECAY * dt);
    s.spinY = (s.spinY || 0) * d;
    s.lift = (s.lift || 0) * d;
    s.wx = (s.wx || 0) * d;
    s.wy = s.spinY * SPIN_RAD;
    s.wz = (s.wz || 0) * d;

    if (s.y <= R) {
      s.y = R;
      if (s.vy < 0) {
        if (s.vy > -1.3) {
          s.vy = 0;
          s.wz = s.vx / R;
          s.wx = -s.vz / R;
        } else {
          bounce = -s.vy;
          // Impulso de rebote vertical + fricción estática/cinética en el punto de contacto
          const e = BALL.REST * restMul;
          const jN = MASS * (1 + e) * bounce;
          s.vy = bounce * e;

          const slipX = s.vx - (s.wz || 0) * R;
          const slipZ = s.vz + (s.wx || 0) * R;
          const slipSp = Math.hypot(slipX, slipZ);
          const mu = slipSp < 1.2 ? muStatic : muKinetic;
          // Fricción tangencial limitada por Coulomb y transferencia al spin
          const jTMax = mu * jN;
          const reqJ = slipSp / (1 / MASS + (R * R) / INERTIA);
          const jT = Math.min(jTMax, reqJ * 0.55);
          if (slipSp > 1e-4 && jT > 0) {
            const ux = slipX / slipSp, uz = slipZ / slipSp;
            s.vx -= (jT / MASS) * ux;
            s.vz -= (jT / MASS) * uz;
            s.wz = (s.wz || 0) + (jT * R * ux) / INERTIA;
            s.wx = (s.wx || 0) - (jT * R * uz) / INERTIA;
          }
          // Conserva equilibrio con BOUNCE_FRICTION del terreno y patinaje húmedo (hydroplaning en tiros rasos)
          const skim = turf.moisture > 0.7 && hs > 14 ? 1.07 : 1;
          const fric = clamp(BALL.BOUNCE_FRICTION * bFricMul * skim, 0.72, 0.96);
          s.vx *= fric;
          s.vz *= fric;
          // Pequeño desvío lateral por spinY al morder el césped (menor si está mojado)
          if (Math.abs(s.spinY) > 0.1 && hs > 0.5) {
            const bite = (turf.moisture > 0.7 ? 0.28 : 0.62) * (s.spinY || 0) * Math.min(1, bounce / 8);
            s.vx += (-s.vz / hs) * bite * 0.35;
            s.vz += (s.vx / hs) * bite * 0.35;
          }
          s.spinY *= 0.52;
          s.wy = s.spinY * SPIN_RAD;
          s.lift *= 0.3;
        }
      }
    }
  }
  return bounce;
}

/**
 * Colisión con postes, larguero y red. b necesita además b.inNet (0, -1 o +1).
 * Devuelve 0 (nada), 1 (poste), 2 (larguero) o 3 (red).
 */
export function collideGoal(b, px, py, pz, onNetHit = null) {
  let ev = 0;
  const { HL, GOAL_HW, GOAL_H, GOAL_D, POST_R } = PITCH;
  const s = b.x >= 0 ? 1 : -1;
  const gx = s * HL;
  if (Math.abs(b.x - gx) > 4 || Math.abs(b.z) > GOAL_HW + 3) return 0;
  const min = R + POST_R;

  // Postes metálicos (restitución 0.76 + fricción tangencial -> spin al rozar)
  if (b.y < GOAL_H + POST_R) {
    for (let k = -1; k <= 1; k += 2) {
      const dx = b.x - gx, dz = b.z - k * GOAL_HW;
      const d = Math.hypot(dx, dz);
      if (d < min && d > 1e-6) {
        const nx = dx / d, nz = dz / d;
        const vn = b.vx * nx + b.vz * nz;
        if (vn < 0) {
          const tx = -nz, tz = nx;
          const vt = b.vx * tx + b.vz * tz;
          b.vx -= 1.74 * vn * nx + 0.18 * vt * tx;
          b.vz -= 1.74 * vn * nz + 0.18 * vt * tz;
          b.spinY = clamp((b.spinY || 0) + vt * 0.08, -1.6, 1.6);
          b.wy = b.spinY * SPIN_RAD;
          b.hit = -vn;
          ev = 1;
        }
        b.x = gx + nx * min;
        b.z = k * GOAL_HW + nz * min;
      }
    }
  }
  // Larguero
  if (Math.abs(b.z) < GOAL_HW + POST_R) {
    const dx = b.x - gx, dy = b.y - GOAL_H;
    const d = Math.hypot(dx, dy);
    if (d < min && d > 1e-6) {
      const nx = dx / d, ny = dy / d;
      const vn = b.vx * nx + b.vy * ny;
      if (vn < 0) {
        b.vx -= 1.74 * vn * nx;
        b.vy -= 1.74 * vn * ny;
        b.hit = -vn;
        ev = 2;
      }
      b.x = gx + nx * min;
      b.y = GOAL_H + ny * min;
    }
  }

  // Red (absorbe energía cinética de forma progresiva y notifica punto/velocidad de impacto)
  const depth = s * (b.x - gx);
  const pdepth = s * (px - gx);
  if (b.inNet === s) {
    if (depth > GOAL_D - R) {
      b.x = gx + s * (GOAL_D - R);
      if (s * b.vx > 0) {
        b.hit = Math.abs(b.vx);
        if (onNetHit) onNetHit(b.x, b.y, b.z, b.vx, b.vy, b.vz);
        b.vx *= -0.10; b.vy *= 0.42; b.vz *= 0.34;
        b.spinY *= 0.3;
        ev = 3;
      }
    }
    if (Math.abs(b.z) > GOAL_HW - R) {
      const k = b.z > 0 ? 1 : -1;
      b.z = k * (GOAL_HW - R);
      if (b.vz * k > 0) {
        b.hit = Math.abs(b.vz);
        if (onNetHit) onNetHit(b.x, b.y, b.z, b.vx, b.vy, b.vz);
        b.vz *= -0.10; b.vx *= 0.34;
        ev = 3;
      }
    }
    if (b.y > GOAL_H - R) {
      b.y = GOAL_H - R;
      if (b.vy > 0) {
        b.hit = Math.abs(b.vy);
        if (onNetHit) onNetHit(b.x, b.y, b.z, b.vx, b.vy, b.vz);
        b.vy *= -0.10;
        ev = 3;
      }
    }
    if (depth < -0.4) b.inNet = 0;
  } else if (depth > 0 && depth < GOAL_D && Math.abs(b.z) < GOAL_HW && b.y < GOAL_H) {
    if (pdepth <= 0) {
      b.inNet = s; // ha entrado por la boca de la portería
    } else if (Math.abs(pz) >= GOAL_HW) {
      const k = pz > 0 ? 1 : -1;
      b.z = k * (GOAL_HW + R);
      if (onNetHit) onNetHit(b.x, b.y, b.z, b.vx, b.vy, b.vz);
      b.vz = -b.vz * 0.2;
      b.vx *= 0.5;
      ev = 3;
    } else if (py >= GOAL_H) {
      b.y = GOAL_H + R;
      if (onNetHit) onNetHit(b.x, b.y, b.z, b.vx, b.vy, b.vz);
      b.vy = Math.abs(b.vy) * 0.2;
      b.vx *= 0.6; b.vz *= 0.6;
      ev = 3;
    } else {
      b.x = gx + s * (GOAL_D + R);
      if (onNetHit) onNetHit(b.x, b.y, b.z, b.vx, b.vy, b.vz);
      b.vx = -b.vx * 0.2;
      ev = 3;
    }
  }
  return ev;
}

// ---------------------------------------------------------------------------
// Rodadura: fórmulas cerradas (dv/dt = -(A + K v)).
// ---------------------------------------------------------------------------
const A = BALL.ROLL_A, K = BALL.ROLL_K, C = A / K;

function rollDistAt(v0, t) {
  const tStop = Math.log((v0 + C) / C) / K;
  const tt = Math.min(t, tStop);
  return ((v0 + C) * (1 - Math.exp(-K * tt))) / K - C * tt;
}

/** Velocidad inicial para recorrer d metros y llegar con velocidad vEnd. */
export function rollSpeedFor(d, vEnd = 3) {
  let lo = vEnd, hi = 45;
  for (let i = 0; i < 22; i++) {
    const v0 = (lo + hi) / 2;
    const te = Math.log((v0 + C) / (vEnd + C)) / K;
    if (rollDistAt(v0, te) < d) lo = v0;
    else hi = v0;
  }
  return hi;
}

/** Velocidad inicial para recorrer d metros en un tiempo t. */
export function rollSpeedForTime(d, t) {
  let lo = 0, hi = 45;
  for (let i = 0; i < 22; i++) {
    const v0 = (lo + hi) / 2;
    if (rollDistAt(v0, t) < d) lo = v0;
    else hi = v0;
  }
  return hi;
}

/** Tiempo que tarda un balón raso lanzado a v0 en recorrer d (Infinity si no llega). */
export function rollTime(v0, d) {
  const tStop = Math.log((v0 + C) / C) / K;
  if (rollDistAt(v0, tStop) < d) return Infinity;
  let lo = 0, hi = tStop;
  for (let i = 0; i < 22; i++) {
    const t = (lo + hi) / 2;
    if (rollDistAt(v0, t) < d) lo = t;
    else hi = t;
  }
  return hi;
}

// ---------------------------------------------------------------------------
// Vuelo: simulación numérica en un sistema local (avance, altura, desvío).
// ---------------------------------------------------------------------------
const tmp = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, spinY: 0, lift: 0 };

/** Simula un golpeo y devuelve dónde cae (o dónde baja hasta hEnd). */
function flight(speed, angle, spinY, lift, h0, hEnd) {
  const s = tmp;
  s.x = 0; s.y = h0; s.z = 0;
  s.vx = speed * Math.cos(angle); s.vy = speed * Math.sin(angle); s.vz = 0;
  s.spinY = spinY; s.lift = lift;
  syncSpin3D(s);
  const dt = 1 / 90;
  let t = 0;
  for (let i = 0; i < 700; i++) {
    const py = s.y;
    stepBall(s, dt);
    t += dt;
    if ((s.vy <= 0 && s.y <= hEnd && py >= s.y) || s.y <= R + 1e-3) break;
  }
  return { range: s.x, lateral: s.z, time: t };
}

/**
 * Calcula el vector velocidad para enviar el balón por el aire desde (fx,fz)
 * hasta (tx,tz) con un ángulo de salida dado. Compensa el efecto lateral.
 */
export function aimVelocity(fx, fz, tx, tz, angle, spinY = 0, lift = 0, h0 = R, hEnd = R) {
  const d = Math.hypot(tx - fx, tz - fz);
  let lo = 3, hi = 46, res = null;
  for (let i = 0; i < 18; i++) {
    const v = (lo + hi) / 2;
    res = flight(v, angle, spinY, lift, h0, hEnd);
    if (Math.hypot(res.range, res.lateral) < d) lo = v;
    else hi = v;
  }
  const speed = (lo + hi) / 2;
  res = flight(speed, angle, spinY, lift, h0, hEnd);
  const yaw = Math.atan2(tz - fz, tx - fx) - Math.atan2(res.lateral, res.range);
  const ch = Math.cos(angle) * speed;
  return {
    vx: Math.cos(yaw) * ch, vy: Math.sin(angle) * speed, vz: Math.sin(yaw) * ch,
    speed, time: res.time, yaw,
  };
}

/** Altura y desvío lateral del balón al recorrer una distancia horizontal D. */
function heightAt(speed, elev, spinY, h0, D, lift = 0) {
  const s = tmp;
  s.x = 0; s.y = h0; s.z = 0;
  s.vx = speed * Math.cos(elev); s.vy = speed * Math.sin(elev); s.vz = 0;
  s.spinY = spinY; s.lift = lift;
  syncSpin3D(s);
  if (s.y <= R && s.vy <= 0) { s.y = R; s.vy = 0; }
  const dt = 1 / 90;
  let t = 0;
  for (let i = 0; i < 400; i++) {
    stepBall(s, dt);
    t += dt;
    if (s.x >= D) return { y: s.y, lateral: s.z, time: t, reached: true };
    if (Math.abs(s.vx) < 0.3) break;
  }
  return { y: s.y, lateral: s.z, time: t, reached: false };
}

/**
 * Tiro a puerta: dada la velocidad, busca la elevación que hace pasar el balón
 * a la altura targetY tras recorrer D metros.
 */
export function solveShot(D, speed, targetY, spinY = 0, h0 = R, lift = 0) {
  let lo = -0.12, hi = 0.78, r = null;
  for (let i = 0; i < 16; i++) {
    const e = (lo + hi) / 2;
    r = heightAt(speed, e, spinY, h0, D, lift);
    if (!r.reached || r.y < targetY) lo = e;
    else hi = e;
  }
  const elev = (lo + hi) / 2;
  r = heightAt(speed, elev, spinY, h0, D, lift);
  return { elev, yawFix: -Math.atan2(r.lateral, D), time: r.time };
}

/**
 * Predice por dónde cruzará el balón la línea de fondo x = gx.
 * Devuelve { z, y, t } o null si no llega en maxT segundos.
 */
export function predictGoalCross(b, gx, maxT = 3) {
  const s = {
    x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz,
    wx: b.wx || 0, wy: b.wy || 0, wz: b.wz || 0, spinY: b.spinY, lift: b.lift,
  };
  const sg = gx > 0 ? 1 : -1;
  if (sg * s.vx <= 0.5) return null;
  const dt = 1 / 120;
  for (let t = 0; t < maxT; t += dt) {
    const px = s.x, py = s.y, pz = s.z;
    stepBall(s, dt, b.surface || 'soleado', b.turf || 'auto');
    if (sg * (s.x - gx) >= 0) {
      const k = (gx - px) / (s.x - px || 1e-9);
      return { z: pz + (s.z - pz) * k, y: py + (s.y - py) * k, t: t + dt * k };
    }
    if (Math.hypot(s.vx, s.vz) < 0.2) return null;
  }
  return null;
}
