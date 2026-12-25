// Dirección de cámaras: retransmisión (TV), cercana, repeticiones desde varios
// ángulos, cámara de gol, presentación y fondo del menú.

import { clamp } from '../core/MathUtils.js';
import { PITCH } from '../core/Config.js';
import { computeBroadcastZoom, computeBroadcastBreath } from './BroadcastCam.js';

const { HL, HW } = PITCH;
const DEG = Math.PI / 180;

export const CAMERA_STYLES = {
  tv: { name: 'RETRANSMISIÓN', h: 26, d: 58, fov: 24 },
  dinamica: { name: 'DINÁMICA PRO', h: 19, d: 47, fov: 28 },
  cercana: { name: 'CERCANA', h: 15, d: 41, fov: 30 },
  panoramica: { name: 'PANORÁMICA', h: 36, d: 70, fov: 25 },
  aerea: { name: 'TÁCTICA ÁGUILA', h: 46, d: 76, fov: 25 },
  pro: { id: 'pro', name: 'JUGADOR PRO', h: 4.4, d: 11.8, fov: 44 },
};

export const REPLAY_ANGLES = ['tvzoom', 'behind', 'lateral', 'close'];

export class CameraDirector {
  constructor(cam) {
    this.cam = cam;
    this.mode = 'tv';
    this.style = CAMERA_STYLES.tv;
    this.t = 0;
    this.snap = true;
    this.px = 0; this.py = 30; this.pz = 66;
    this.tx = 0; this.ty = 0; this.tz = 0;
    this.fov = 24;
    this.params = {};
    this.shakeT = 0;
    this.shakeDur = 0.25;
    this.shakeMag = 0;
    this.velX = 0;
    this.velZ = 0;
    this.prevFocusX = 0;
    this.prevFocusZ = 0;
    this.hasFocus = false;
  }

  setStyle(id) {
    this.style = CAMERA_STYLES[id] || CAMERA_STYLES.tv;
  }

  shake(mag = 0.35, dur = 0.28) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeDur = dur;
    this.shakeT = dur;
  }

  /** Cambia de plano. Con cut=true no hay transición suave. */
  setMode(mode, params = {}, cut = true) {
    this.mode = mode;
    this.params = params;
    this.t = 0;
    if (cut) {
      this.snap = true;
      this.hasFocus = false;
      this.velX = 0;
      this.velZ = 0;
    }
  }

  /**
   * focus: { x, y, z } (normalmente el balón). dt en segundos reales.
   */
  update(dt, focus) {
    this.t += dt;
    const p = this.params;
    let px, py, pz, tx, ty, tz, fov, rate = 4;
    const fx = focus.x, fy = focus.y, fz = focus.z;
    if (this.hasFocus && dt > 0.0005) {
      const dx = fx - this.prevFocusX, dz = fz - this.prevFocusZ;
      if (Math.hypot(dx, dz) > 12) {
        this.velX = 0;
        this.velZ = 0;
      } else {
        const vx = clamp(dx / dt, -26, 26);
        const vz = clamp(dz / dt, -20, 20);
        const kv = 1 - Math.exp(-5.5 * dt);
        this.velX += (vx - this.velX) * kv;
        this.velZ += (vz - this.velZ) * kv;
      }
    } else {
      this.hasFocus = true;
      this.velX = 0;
      this.velZ = 0;
    }
    this.prevFocusX = fx;
    this.prevFocusZ = fz;

    switch (this.mode) {
      case 'intro': {
        const a = -Math.PI / 2 + 0.5 + this.t * 0.22;
        px = Math.cos(a) * 60; pz = Math.sin(a) * 42; py = 20 - Math.min(8, this.t * 1.1);
        tx = 0; ty = 2; tz = 0; fov = 40;
        rate = 50;
        break;
      }
      case 'menu': {
        const a = this.t * 0.06 + 0.6;
        px = Math.cos(a) * 46; pz = Math.sin(a) * 30; py = 7.5 + Math.sin(this.t * 0.11) * 2.5;
        tx = Math.cos(a + 2.4) * 10; ty = 2.5; tz = Math.sin(a + 2.4) * 6; fov = 42;
        rate = 50;
        break;
      }
      case 'goal': {
        // Órbita cercana alrededor del goleador
        const a = 1.1 + this.t * 0.35;
        px = fx + Math.cos(a) * 7.5; pz = Math.min(HW + 3, fz + Math.sin(a) * 7.5 + 2); py = 2.6;
        tx = fx; ty = 1.3; tz = fz; fov = 34;
        rate = 5;
        break;
      }
      case 'replay': {
        const k = p.angle;
        const side = p.goalSide || (fx >= 0 ? 1 : -1);
        if (k === 'behind') {
          px = side * (HL + 8.5); py = 4.2; pz = clamp(fz * 0.35, -6, 6);
          tx = fx; ty = fy * 0.6 + 0.8; tz = fz; fov = 36;
        } else if (k === 'lateral') {
          px = clamp(fx - side * 5, -HL, HL); py = 2.0; pz = HW + 4.6;
          tx = fx; ty = fy * 0.6 + 0.9; tz = fz; fov = 32;
        } else if (k === 'close') {
          px = fx - side * 11; py = 4; pz = fz + 7;
          tx = fx + side * 2; ty = fy * 0.5 + 1; tz = fz; fov = 32;
        } else {
          px = clamp(fx, -46, 46) * 0.8; py = 26; pz = 62;
          tx = fx; ty = 1; tz = fz; fov = 13;
        }
        rate = 6;
        break;
      }
      case 'penalty': {
        const side = p.side || 1;
        px = side * (HL - 21.8); py = 2.68; pz = side * 1.1;
        tx = side * HL; ty = 1.18; tz = 0; fov = 36;
        rate = 5.4;
        break;
      }
      case 'freekick': {
        const dir = p.dir || (p.bx >= 0 ? 1 : -1);
        const bx = p.bx ?? fx, bz = p.bz ?? fz;
        const gx = dir * HL, gz = 0;
        const ang = Math.atan2(gz - bz, gx - bx);
        const sideSign = bz >= 0 ? -1 : 1;
        px = clamp(bx - Math.cos(ang) * 7.4 - Math.sin(ang) * 1.15 * sideSign, -HL - 6, HL + 6);
        pz = clamp(bz - Math.sin(ang) * 7.4 + Math.cos(ang) * 1.15 * sideSign, -HW - 5.5, HW + 5.5);
        py = 2.45;
        tx = gx; ty = 1.3; tz = clamp(-bz * 0.15, -2.5, 2.5);
        fov = 34;
        rate = 4.6;
        break;
      }
      case 'corner': {
        const bx = p.bx ?? fx, bz = p.bz ?? fz;
        const sx = Math.sign(bx || 1);
        const sz = Math.sign(bz || 1);
        px = sx * (HL + 4.8);
        py = 6.4;
        pz = sz * (HW + 4.6);
        tx = sx * (HL - 8.5);
        ty = 1.35;
        tz = 0;
        fov = 36;
        rate = 4.4;
        break;
      }
      case 'targets': {
        px = clamp(fx - 8.5, -2, HL - 11);
        py = 2.65;
        pz = fz * 0.72 + (fz >= 0 ? 1.2 : -1.2);
        tx = HL;
        ty = 1.35;
        tz = fz * 0.2;
        fov = 36;
        rate = 6;
        break;
      }
      case 'pro': {
        // Cámara trasera especial para Modo Carrera de Jugador:
        // sigue la espalda del futbolista controlado con leve desplazamiento sobre el hombro,
        // orientada hacia la portería rival o suavemente hacia el balón.
        const hx = p.px ?? fx;
        const hz = p.pz ?? fz;
        const gDir = p.goalDir || 1;
        const toBallX = fx - hx;
        const toBallZ = fz - hz;
        const dBall = Math.hypot(toBallX, toBallZ);
        const goalAng = Math.atan2(-hz * 0.48, gDir * HL - hx);
        const ballAng = dBall > 1.8 ? Math.atan2(toBallZ, toBallX) : goalAng;
        const hasBall = dBall < 2.6;
        const facing = Number.isFinite(p.facing) ? p.facing : goalAng;
        // Mezcla ángulo: con balón prioriza la dirección hacia el arco; sin balón acompaña balón y arco.
        const baseX = Math.cos(goalAng) * (hasBall ? 0.62 : 0.46) + Math.cos(ballAng) * (hasBall ? 0.14 : 0.44) + Math.cos(facing) * (hasBall ? 0.24 : 0.10);
        const baseZ = Math.sin(goalAng) * (hasBall ? 0.62 : 0.46) + Math.sin(ballAng) * (hasBall ? 0.14 : 0.44) + Math.sin(facing) * (hasBall ? 0.24 : 0.10);
        const lookAng = Math.atan2(baseZ, baseX);
        const cosL = Math.cos(lookAng), sinL = Math.sin(lookAng);
        const sprintBoost = clamp(p.sprint || 0, 0, 1);
        const backDist = (this.style.id === 'pro' ? this.style.d : 11.8) + sprintBoost * 1.45;
        const camH = (this.style.id === 'pro' ? this.style.h : 4.4) + (hasBall ? 0.22 : 0.65);
        // Pequeño desplazamiento lateral para visión despejada del control y los desmarques
        const sideShift = 0.72 * (hz >= 0 ? -1 : 1);
        px = clamp(hx - cosL * backDist - sinL * sideShift, -HL - 8.5, HL + 8.5);
        pz = clamp(hz - sinL * backDist + cosL * sideShift, -HW - 7.5, HW + 7.5);
        py = camH;
        const lookAhead = hasBall ? 14.5 : clamp(6.0 + dBall * 0.42, 6.0, 18.0);
        tx = clamp(hx + cosL * lookAhead, -HL - 2, HL + 2);
        ty = hasBall ? 1.25 : 1.05 + clamp(fy * 0.3, 0, 1.2);
        tz = clamp(hz + sinL * lookAhead, -HW - 2, HW + 2);
        fov = 44 + sprintBoost * 3.8 + (p.epicTime ? -1.4 : 0);
        rate = hasBall ? 6.2 : 4.8;
        break;
      }
      default: {
        // Si el usuario eligió el estilo 'pro' manualmente con TAB, usa la cámara trasera
        if (this.style && this.style.id === 'pro') {
          const hx = p.px ?? fx;
          const hz = p.pz ?? fz;
          const gDir = p.goalDir || 1;
          const goalAng = Math.atan2(-hz * 0.48, gDir * HL - hx);
          const dBall = Math.hypot(fx - hx, fz - hz);
          const ballAng = dBall > 1.8 ? Math.atan2(fz - hz, fx - hx) : goalAng;
          const lookAng = Math.atan2(
            Math.sin(goalAng) * 0.56 + Math.sin(ballAng) * 0.44,
            Math.cos(goalAng) * 0.56 + Math.cos(ballAng) * 0.44,
          );
          const cosL = Math.cos(lookAng), sinL = Math.sin(lookAng);
          const sprintBoost = clamp(p.sprint || 0, 0, 1);
          px = clamp(hx - cosL * (11.8 + sprintBoost * 1.4), -HL - 8.5, HL + 8.5);
          pz = clamp(hz - sinL * (11.8 + sprintBoost * 1.4), -HW - 7.5, HW + 7.5);
          py = 4.6;
          tx = clamp(hx + cosL * 13.5, -HL - 2, HL + 2);
          ty = 1.2;
          tz = clamp(hz + sinL * 13.5, -HW - 2, HW + 2);
          fov = 44 + sprintBoost * 3.5;
          rate = 5.4;
          break;
        }
        // Retransmisión: lateral elevada con zoom contextual y respiración en tensión
        const s = this.style;
        const ballSp = Math.hypot(this.velX, this.velZ);
        const leadX = clamp(this.velX * 0.36, -5.2, 5.2);
        const leadZ = clamp(this.velZ * 0.22, -2.4, 2.4);
        const breath = computeBroadcastBreath(this.t, p.tension || (p.epicTime ? 0.65 : 0.1));
        const cx = clamp(fx + leadX + breath.dx, -48.5, 48.5);
        const cz = clamp(fz + leadZ, -HW, HW);
        tx = cx; ty = 0.5 + breath.dy; tz = cz * (p.zk ?? 0.6) - 1.5;
        px = cx * 0.82; py = s.h; pz = s.d + clamp(fz + leadZ * 0.5, -HW, HW) * 0.12;
        const tvZoom = computeBroadcastZoom(fx, fz, ballSp, !!p.epicTime);
        fov = s.fov + tvZoom + (p.zoom || 0) + (p.fovDelta || 0);
        rate = 3.8;
      }
    }
    if (this.snap) {
      this.px = px; this.py = py; this.pz = pz; this.tx = tx; this.ty = ty; this.tz = tz; this.fov = fov;
      this.snap = false;
    } else {
      const k = 1 - Math.exp(-rate * dt);
      this.px += (px - this.px) * k; this.py += (py - this.py) * k; this.pz += (pz - this.pz) * k;
      this.tx += (tx - this.tx) * k; this.ty += (ty - this.ty) * k; this.tz += (tz - this.tz) * k;
      this.fov += (fov - this.fov) * Math.min(1, k * 0.7);
    }
    let sx = 0, sy = 0, sz = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      const decay = this.shakeT / Math.max(0.01, this.shakeDur);
      const mag = this.shakeMag * decay;
      sx = Math.sin(this.t * 67) * mag;
      sy = Math.cos(this.t * 53) * mag * 0.7;
      sz = Math.sin(this.t * 43) * mag;
      if (this.shakeT === 0) this.shakeMag = 0;
    }
    const c = this.cam;
    c.pos[0] = this.px + sx; c.pos[1] = this.py + sy; c.pos[2] = this.pz + sz;
    c.target[0] = this.tx + sx * 0.4; c.target[1] = this.ty + sy * 0.4; c.target[2] = this.tz + sz * 0.4;
    c.fov = this.fov * DEG;
    c.update();
  }
}
