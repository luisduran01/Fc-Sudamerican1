// Vista 3D del partido: monta la escena (estadio, figuras, balón, marcas) y
// la dibuja a partir de "fotogramas" de simulación, ya sean en directo o de
// una repetición. No contiene reglas ni lógica de juego.

import { lerp, lerpAngle, angDiff, clamp, hexToRgb } from '../core/MathUtils.js';
import { BALL, resolveTurf } from '../core/Config.js';
import { turfWearAt } from '../match/Physics.js';
import { REFEREE_KIT } from '../data/TeamsData.js';
import { FRAME_SIZE, HEADER, STRIDE, ENTITIES } from '../match/Replay.js';
import * as M from './Mat4.js';
import { Scene, Camera } from './GL.js';
import { unitSphere, groundQuad, billboardQuad, unitBox } from './Geo.js';
import { ballTexture, blobTexture, markersTexture, kitAtlas, drawScoreboard } from './Textures.js';
import { buildStadium, environment, updateGlow } from './Stadium.js';
import { Figures, makeLook } from './PlayerModel.js';
import { CameraDirector } from './Camera.js';

const T = M.create(), Q = M.create();
const BALL_VIS = BALL.R * 1.18;

/** Datos que necesita la vista a partir de un partido. */
export function viewSetup(match, weather, quality) {
  if (typeof weather === 'boolean') weather = weather ? 'noche' : 'soleado';
  const roster = match.roster.map((p) => ({
    data: p.data,
    kit: p.isGK ? p.team.gkKit : p.team.kit,
    team: p.team.data,
    isGK: p.isGK,
  }));
  const bench = match.teams.map((t) => (t.initialBench || t.bench || []).map((b) => ({
    data: b,
    kit: b.role === 'GK' ? t.gkKit : t.kit,
    team: t.data,
    isGK: b.role === 'GK',
  })));
  return {
    home: match.teams[0].data, away: match.teams[1].data,
    awayKit: match.teams[1].kit,
    roster, bench, weather: weather || 'soleado',
    turfCondition: match.turf || 'auto',
    quality,
  };
}

export class MatchView {
  constructor(renderer, setup) {
    const r = renderer;
    this.r = r;
    this.setup = setup;
    this.scene = new Scene();
    this.cam = new Camera();
    this.director = new CameraDirector(this.cam);
    this.env = environment(setup.weather);
    this.turf = resolveTurf(setup.turfCondition || 'auto', setup.weather);
    this.stadium = buildStadium(r, this.scene, {
      home: setup.home, away: setup.away, weather: setup.weather, night: setup.weather === 'noche', quality: setup.quality ?? 1,
      awayColor: setup.awayKit ? setup.awayKit.shirt : undefined, awayKit: setup.awayKit,
    });

    // Camisetas: 22 titulares + suplentes + árbitro + 2 asistentes
    const entries = setup.roster.map((e) => ({ kit: e.kit, number: e.data.number, name: e.data.short, team: e.team }));
    const benchOffsets = [entries.length, 0];
    const benchList0 = (setup.bench && setup.bench[0]) || [];
    for (const e of benchList0) entries.push({ kit: e.kit, number: e.data.number, name: e.data.short, team: e.team });
    benchOffsets[1] = entries.length;
    const benchList1 = (setup.bench && setup.bench[1]) || [];
    for (const e of benchList1) entries.push({ kit: e.kit, number: e.data.number, name: e.data.short, team: e.team });
    const refOffset = entries.length;
    for (let i = 0; i < 3; i++) entries.push({ kit: REFEREE_KIT, number: '' });
    const atlas = kitAtlas(entries, (setup.quality ?? 1) >= 1 ? 384 : 192);
    this.atlasTex = r.texture(atlas.canvas, { aniso: 4 });
    this.figures = new Figures(r, this.scene, this.atlasTex, ENTITIES + 2);
    this.looks = setup.roster.map((e, i) => makeLook(e.data, e.kit, atlas.rects[i], e.isGK, i));
    this.benchLooks = [
      benchList0.map((e, i) => makeLook(e.data, e.kit, atlas.rects[benchOffsets[0] + i], e.isGK, i + 30)),
      benchList1.map((e, i) => makeLook(e.data, e.kit, atlas.rects[benchOffsets[1] + i], e.isGK, i + 50)),
    ];
    const refData = { height: 1, skin: '#d9a57e', hair: '#22201c', hairStyle: 0, number: 0 };
    for (let i = 0; i < 3; i++) {
      const look = makeLook({ ...refData, hairStyle: i === 1 ? 1 : 0 }, REFEREE_KIT, atlas.rects[refOffset + i], false, i + 3);
      look.boots = [0.08, 0.08, 0.09];
      if (i > 0) look.flag = i === 1 ? [0.95, 0.85, 0.1] : [0.95, 0.3, 0.1];
      this.looks.push(look);
    }

    // Balón (+ estela para tiros potentes; naranja en nieve)
    this.ballGeo = r.geometry(unitSphere(20, 14));
    this.ballBatch = r.batch(this.ballGeo, 16);
    this.scene.add({ geo: this.ballGeo, batch: this.ballBatch, mat: { map: r.texture(ballTexture(setup.weather === 'nieve'), { aniso: 4 }), spec: 0.45 }, castShadow: true });
    this.ballQ = [0, 0, 0, 1];
    this.ballLast = null;
    this.ballTrail = [];

    // Partículas de césped (briznas), polvo de terreno, salpicaduras de agua, nieve y chispas
    this.fxGeo = r.geometry(unitBox());
    this.fxBatch = r.batch(this.fxGeo, 420);
    this.scene.add({ geo: this.fxGeo, batch: this.fxBatch, mat: { blend: 'alpha', noShadow: true } });
    this.fx = Array.from({ length: 420 }, () => ({
      life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      r: 1, g: 1, b: 1, s: 0.05, sx: 1, sy: 1, sz: 1, rot: 0, spin: 0, kind: 'blade',
    }));
    this.fxHead = 0;
    this.prevStates = new Int8Array(ENTITIES);
    this.kin = Array.from({ length: ENTITIES }, () => ({
      has: false, x: 0, z: 0, facing: 0, fwd: 1, lat: 0, turn: 0, accel: 0, prevSp: 0,
      prevY: 0, wasAir: false, landImpact: 0, prevState: 0,
    }));

    // Sombras de contacto y marcas sobre el césped
    this.quadGeo = r.geometry(groundQuad());
    this.blobs = r.batch(this.quadGeo, ENTITIES + 4);
    this.scene.add({ geo: this.quadGeo, batch: this.blobs, mat: { map: r.texture(blobTexture()), blend: 'alpha', unlit: true, noShadow: true, offset: true } });
    this.marks = r.batch(this.quadGeo, 96);
    this.markTex = r.texture(markersTexture());
    this.scene.add({ geo: this.quadGeo, batch: this.marks, mat: { map: this.markTex, blend: 'alpha', unlit: true, noShadow: true, offset: true } });
    this.billGeo = r.geometry(billboardQuad());
    this.bills = r.batch(this.billGeo, 6);
    this.scene.add({ geo: this.billGeo, batch: this.bills, mat: { map: this.markTex, blend: 'alpha', unlit: true, noShadow: true, doubleSided: true, noDepth: true } });

    this.prev = new Float32Array(FRAME_SIZE);
    this.cur = new Float32Array(FRAME_SIZE);
    this.f = new Float32Array(FRAME_SIZE);
    this.hasPrev = false;
    this.exciteTarget = [0.02, 0.02];
    this.exciteNow = [0.02, 0.02];
    this.focus = { x: 0, y: 0, z: 0 };
    this.focusOverride = null;
    this.sbInfo = null;
    this.sbKey = '';
    this.colors = {
      home: hexToRgb(setup.home.home.shirt),
      mark: [1, 0.86, 0.2],
    };
  }

  triggerNetImpact(x, y, z, vx = 0, vy = 0, vz = 0) {
    const nets = this.stadium && this.stadium.goalNets;
    const net = nets ? (x < 0 ? nets.west : nets.east) : null;
    if (net && net.xpbd) {
      net.xpbd.applyBallImpact(x, y, z, vx, vy, vz, BALL.R);
    }
    if (this.turf.moisture > 0.65 && Math.hypot(vx, vy, vz) > 8) {
      this.spawnFX(x, Math.max(0.25, y), z, 10, 'water');
    }
  }

  triggerNetRipple(x, speed = 16, z = 0) {
    const nets = this.stadium && this.stadium.goalNets;
    const net = nets ? (x < 0 ? nets.west : nets.east) : null;
    if (net && net.xpbd) {
      const sign = x < 0 ? -1 : 1;
      net.xpbd.applyBallImpact(x, 1.15, z, sign * (speed || 14), 1.5, 0, BALL.R);
    }
    if (this.turf.moisture > 0.65) this.spawnFX(x, 1.2, z, 8, 'water');
  }

  triggerPostHit(x, y, z, speed = 14) {
    if (speed > 4) this.spawnFX(x, y, z, 11, 'spark');
    const nets = this.stadium && this.stadium.goalNets;
    const net = nets ? (x < 0 ? nets.west : nets.east) : null;
    if (net && net.xpbd) net.xpbd.applyPostVibration(speed);
  }

  triggerBounce(x, z, v = 3) {
    if (v < 1.2) return;
    const w = this.setup.weather;
    const wear = turfWearAt(x, z);
    if (this.turf.moisture > 0.6) {
      this.spawnFX(x, 0.06, z, Math.round(clamp(v * 0.9, 3, 14)), 'water');
    } else if (w === 'nieve') {
      this.spawnFX(x, 0.06, z, Math.round(clamp(v * 0.8, 3, 10)), 'snow');
    } else {
      const blades = Math.round(clamp(v * 0.55, 2, 7));
      this.spawnFX(x, 0.05, z, blades, 'blade');
      if (wear > 0.1 || this.turf.moisture < 0.14) {
        this.spawnFX(x, 0.06, z, Math.round(clamp(v * 0.6, 2, 8)), 'dust');
      }
    }
  }

  applySub(slotIndex, side, benchLookIdx) {
    if (slotIndex < 0 || slotIndex >= 22) return;
    const bl = this.benchLooks[side] && this.benchLooks[side][benchLookIdx];
    if (bl) this.looks[slotIndex] = bl;
  }

  /** Guarda el estado actual de la simulación como fotograma más reciente. */
  capture(match) {
    const t = this.prev;
    this.prev = this.cur;
    this.cur = t;
    match.writeFrame(this.cur, 0);
    if (!this.hasPrev) {
      this.prev.set(this.cur);
      this.hasPrev = true;
      for (let i = 0; i < ENTITIES; i++) this.kin[i].has = false;
    }
  }

  /** Fotogramas arbitrarios (repeticiones, escena del menú). */
  setFrames(a, aOff, b, bOff) {
    this.prev.set(a.subarray(aOff, aOff + FRAME_SIZE));
    this.cur.set(b.subarray(bOff, bOff + FRAME_SIZE));
    this.hasPrev = true;
  }

  /** Recibe un fotograma de red autoritativo e interpola suavemente hacia él. */
  pushFrame(frame) {
    const t = this.prev;
    this.prev = this.cur;
    this.cur = t;
    this.cur.set(frame);
    if (!this.hasPrev) { this.prev.set(this.cur); this.hasPrev = true; }
  }

  /** Asigna directamente dos fotogramas de red para interpolación por tiempo real. */
  setOnlineFrames(frameA, frameB) {
    this.prev.set(frameA);
    this.cur.set(frameB);
    this.hasPrev = true;
  }

  /** Reacción del público: valores 0..1 para afición local y visitante. */
  excite(home, away, hold = 0) {
    this.exciteTarget[0] = home;
    this.exciteTarget[1] = away;
    this.exciteHold = hold;
  }

  setScoreboard(info) {
    const key = `${info.score[0]}-${info.score[1]}-${info.clock}-${info.banner || ''}`;
    if (key === this.sbKey) return;
    this.sbKey = key;
    drawScoreboard(this.stadium.scoreboard.canvas, info);
    this.r.updateTexture(this.stadium.scoreboard.tex, this.stadium.scoreboard.canvas);
  }

  interpolate(alpha) {
    const a = this.prev, b = this.cur, f = this.f;
    const extAlpha = Math.max(0, Math.min(1.25, alpha));
    const clampedAlpha = Math.max(0, Math.min(1, alpha));
    const ballJump = Math.abs(b[0] - a[0]) > 4 || Math.abs(b[2] - a[2]) > 4;
    const bt = ballJump ? 1 : extAlpha;
    f[0] = lerp(a[0], b[0], bt); f[1] = Math.max(0.11, lerp(a[1], b[1], bt)); f[2] = lerp(a[2], b[2], bt);
    for (let e = 0, k = HEADER; e < ENTITIES; e++, k += STRIDE) {
      const sa = a[k + 6], sb = b[k + 6];
      f[k + 6] = sb;
      if (sb < 0) continue;
      const jump = sa < 0 || Math.abs(b[k] - a[k]) > 3 || Math.abs(b[k + 2] - a[k + 2]) > 3; // recolocación
      const t = jump ? 1 : extAlpha;
      const tc = jump ? 1 : clampedAlpha;
      f[k] = lerp(a[k], b[k], t);
      f[k + 1] = Math.max(0, lerp(a[k + 1], b[k + 1], tc));
      f[k + 2] = lerp(a[k + 2], b[k + 2], t);
      f[k + 3] = lerpAngle(a[k + 3], b[k + 3], tc);
      f[k + 4] = lerp(a[k + 4], b[k + 4], tc);
      f[k + 5] = lerp(a[k + 5], b[k + 5], tc);
      f[k + 7] = sa === sb && b[k + 7] >= a[k + 7] ? lerp(a[k + 7], b[k + 7], tc) : b[k + 7];
      f[k + 8] = b[k + 8];
    }
    return f;
  }

  /**
   * Dibuja un fotograma.
   * overlay: { controlled, target, aim: { x, z, angle, power }, hideMarks }
   */
  draw(alpha, dt, time, overlay = {}) {
    const f = this.interpolate(alpha);
    const fig = this.figures;
    fig.begin();
    this.blobs.reset();
    this.marks.reset();
    this.bills.reset();
    const night = this.env.night;
    const blobA = night ? 0.85 : 0.5;

    const bx0 = f[0], by0 = f[1], bz0 = f[2];
    const isStorm = this.setup.weather === 'lluvia' || this.setup.weather === 'nieve';
    const windBase = isStorm ? 4.8 : 2.1;
    const windX = Math.cos(time * 0.45) * windBase + Math.sin(time * 1.35) * 0.85;
    const windZ = Math.sin(time * 0.38 + 0.7) * windBase * 0.65 + Math.cos(time * 1.1) * 0.6;
    const a = this.prev, b = this.cur;
    for (let e = 0, k = HEADER; e < ENTITIES; e++, k += STRIDE) {
      const st = f[k + 6];
      const kin = this.kin[e];
      if (st < 0) { kin.has = false; continue; }
      const x = f[k], y = f[k + 1], z = f[k + 2], facing = f[k + 3], sp = f[k + 4];
      const relocated = !kin.has || Math.abs(x - kin.x) > 3.5 || Math.abs(z - kin.z) > 3.5;
      if (relocated || dt <= 0) {
        kin.has = true;
        kin.x = x; kin.z = z; kin.facing = facing;
        kin.fwd = 1; kin.lat = 0; kin.turn = 0; kin.accel = 0; kin.prevSp = sp;
        kin.prevY = y; kin.wasAir = false; kin.landImpact = 0; kin.prevState = st;
      } else {
        const simDx = b[k] - a[k], simDz = b[k + 2] - a[k + 2];
        const simDist = Math.hypot(simDx, simDz);
        let targetFwd = 1, targetLat = 0;
        if (simDist > 0.002 && sp > 0.25) {
          const mx = simDx / simDist, mz = simDz / simDist;
          const fx = Math.cos(facing), fz = Math.sin(facing);
          targetFwd = mx * fx + mz * fz;
          targetLat = -mx * fz + mz * fx;
        }
        const dFace = angDiff(kin.facing, facing);
        const rawTurn = dt > 0.001 ? clamp(dFace / dt, -10, 10) : 0;
        const rawAccel = dt > 0.001 ? clamp((sp - kin.prevSp) / dt, -18, 18) : 0;
        const vy = dt > 0.001 ? clamp((y - kin.prevY) / dt, -15, 15) : 0;
        const inAirNow = y > 0.08 || st === 5 || st === 6;
        if (kin.wasAir && !inAirNow && st !== 5 && st !== 6) {
          kin.landImpact = clamp(Math.max(0.75, -vy * 0.25), 0.75, 1.55);
        } else if ((kin.prevState === 5 && st === 0) || (kin.prevState === 6 && st === 4)) {
          kin.landImpact = Math.max(kin.landImpact, 1.15);
        } else {
          kin.landImpact = Math.max(0, kin.landImpact - dt * 5.0);
        }
        const kKin = 1 - Math.exp(-14 * dt);
        const kTurn = 1 - Math.exp(-11 * dt);
        kin.fwd += (targetFwd - kin.fwd) * kKin;
        kin.lat += (targetLat - kin.lat) * kKin;
        kin.turn += (rawTurn - kin.turn) * kTurn;
        kin.accel += (rawAccel - kin.accel) * kTurn;
        kin.x = x; kin.z = z; kin.facing = facing; kin.prevSp = sp;
        kin.prevY = y; kin.wasAir = inAirNow; kin.prevState = st;
      }
      const bdx = bx0 - x, bdz = bz0 - z;
      const ballDist = Math.hypot(bdx, bdz);
      const ballYaw = ballDist > 0.15 ? angDiff(facing, Math.atan2(bdz, bdx)) : 0;
      const ballPitch = Math.atan2((by0 - (y + 1.5)), Math.max(0.5, ballDist));
      const cutForce = sp > 2.2 ? clamp((1 - kin.fwd) * 0.65 + Math.abs(kin.turn) * 0.09, 0, 1.2) : 0;

      fig.emit(this.looks[e], x, y, z, facing, sp, f[k + 5], st, f[k + 7], f[k + 8], time, dt, {
        snap: relocated,
        fwdDot: kin.fwd,
        latDot: kin.lat,
        turnRate: kin.turn,
        accel: kin.accel,
        ballYaw,
        ballPitch,
        ballDist,
        cutForce,
        landImpact: kin.landImpact,
        windX,
        windZ,
        seed: e,
      });
      M.fromTranslation(T, x, 0.012, z);
      const s = st === 3 || st === 4 || st === 6 ? 1.55 : st === 5 ? 1.15 : 0.95;
      M.scale(T, T, s, 1, s);
      this.blobs.push(T, 1, 1, 1, blobA * Math.max(0.3, 1 - y * 0.5));

      const prevSt = this.prevStates[e];
      this.prevStates[e] = st;
      const auxRaw = Math.round(f[k + 8]);
      const flags = Math.floor(auxRaw / 100);
      const varCode = (flags >> 10) & 7;
      const auxCode = (auxRaw % 10) - 2;
      if (st === 1 && prevSt !== 1) {
        const kx = x + Math.cos(f[k + 3]) * 0.45, kz = z + Math.sin(f[k + 3]) * 0.45;
        if (varCode === 1 && (auxCode === -2 || auxCode === 4)) {
          this.spawnFX(kx, 0.45, kz, 6, 'spark');
          this.spawnFX(kx, 0.25, kz, 6, 'gold');
        } else if (auxCode >= 4 || auxCode <= -1) {
          this.spawnFX(kx, 0.16, kz, 9, 'turf');
          this.spawnFX(kx, 0.22, kz, 4, 'gold');
        } else {
          this.spawnFX(kx, 0.14, kz, 5, 'turf');
        }
      }
      else if (st === 2 && prevSt !== 2) this.spawnFX(x + Math.cos(f[k + 3]) * 0.45, 0.08, z + Math.sin(f[k + 3]) * 0.45, auxCode === 4 ? 7 : 5, 'turf');
      else if (st === 3 && Math.sin(time * 47 + e) > 0.1) this.spawnFX(x, 0.08, z, 3, 'turf');
      else if (st === 5 && prevSt !== 5 && auxCode === 5) this.spawnFX(x, 0.08, z, 5, 'turf');
      else if (st === 5 && prevSt !== 5 && auxCode === 4) this.spawnFX(x, 1.85, z, 5, 'spark');
      else if (prevSt === 5 && st !== 5) this.spawnFX(x, 0.06, z, 5, 'turf');
      else if (st === 9 && auxCode === 2 && sp > 0.4 && Math.sin(time * 45 + e) > 0.05) this.spawnFX(x, 0.06, z, 3, 'turf');
      else if (st === 6 && prevSt !== 6) this.spawnFX(x, 0.18, z, varCode === 1 ? 7 : 9, varCode === 1 ? 'spark' : 'turf');
      else if (prevSt === 6 && st === 4) this.spawnFX(x, 0.08, z, 7, 'turf');
      else if (st === 4 && prevSt !== 4 && auxCode === 0) this.spawnFX(x, 0.08, z, 6, 'turf');
      else if (st === 4 && auxCode >= 2 && sp > 1.4 && Math.sin(time * 48 + e) > 0.2) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 0 && cutForce > 0.52 && Math.sin(time * 52 + e) > 0.35) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 0 && auxCode >= 1 && auxCode <= 7 && Math.sin(time * 42 + e) > 0.65) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 0 && (flags & 128) && sp > 6.5 && Math.sin(time * 58 + e) > 0.35) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 0 && (flags & 32) && Math.sin(time * 40 + e) > 0.82) this.spawnFX(x, 0.05, z, 1, 'turf');
      else if (st === 0 && sp > 7.4 && Math.sin(time * 53 + e * 3) > 0.85) this.spawnFX(x, 0.05, z, 2, 'turf');
    }

    // Balón: rueda según desplazamiento y spin lateral + estela de disparo potente o con efecto
    const bx = f[0], by = f[1], bz = f[2], spinY = f[3] || 0;
    const prevTrail = this.ballTrail[0];
    const bSpeed = prevTrail && dt > 0 ? Math.hypot(bx - prevTrail[0], by - prevTrail[1], bz - prevTrail[2]) / Math.max(dt, 1 / 120) : 0;
    this.rollBall(bx, by, bz, spinY, dt);
    M.fromTranslation(T, bx, by + (BALL_VIS - BALL.R), bz);
    M.multiply(T, T, this.quatMatrix());
    M.scale(T, T, BALL_VIS, BALL_VIS, BALL_VIS);
    this.ballBatch.reset();
    this.ballBatch.push(T, 1, 1, 1, 1);
    const curved = Math.abs(spinY) > 0.42 && bSpeed > 11;
    if (bSpeed > 18 || overlay.trailGold || curved) {
      this.ballTrail.unshift([bx, by + (BALL_VIS - BALL.R), bz]);
      if (this.ballTrail.length > 9) this.ballTrail.length = 9;
      for (let i = 1; i < this.ballTrail.length; i++) {
        const pt = this.ballTrail[i];
        const k = 1 - i / this.ballTrail.length;
        const sc = BALL_VIS * (0.35 + 0.55 * k);
        M.fromTranslation(T, pt[0], pt[1], pt[2]);
        M.scale(T, T, sc, sc, sc);
        if (overlay.trailGold) this.ballBatch.push(T, 1, 0.84, 0.24, k * 0.42);
        else if (curved) this.ballBatch.push(T, 0.45, 0.86, 1, k * 0.32);
        else this.ballBatch.push(T, 0.88, 0.96, 1, k * 0.34);
      }
      if (overlay.trailGold && Math.sin(time * 60) > 0.2) this.spawnFX(bx, by + 0.1, bz, 1, 'gold');
    } else if (this.ballTrail.length) {
      this.ballTrail.length = 0;
    }
    if (by <= BALL.R + 0.08 && bSpeed > 11.5 && this.turf.moisture > 0.6 && Math.sin(time * 65) > 0.05) {
      this.spawnFX(bx, 0.05, bz, 2, 'water');
    }
    this.updateFX(dt);
    M.fromTranslation(T, bx, 0.014, bz);
    const bs = 0.36 + by * 0.12;
    M.scale(T, T, bs, 1, bs);
    this.blobs.push(T, 1, 1, 1, Math.max(0.25, 0.95 - by * 0.07));

    // Spray evanescente de libre / penalti sobre el césped
    if (overlay.spray) {
      const sp = overlay.spray;
      const aSp = clamp(sp.alpha ?? 1, 0, 1);
      if (aSp > 0.02) {
        M.fromTranslation(T, sp.x, 0.016, sp.z);
        M.scale(T, T, 0.92, 1, 0.92);
        this.marks.push(T, 0.96, 0.98, 1, 0.65 * aSp, 0.5, 0, 0.25, 1);
        if (sp.wallX !== undefined) {
          const wLen = sp.wallLen || 3.2;
          const wAng = sp.wallAngle || 0;
          const pxDir = -Math.sin(wAng);
          const pzDir = Math.cos(wAng);
          const dots = 7;
          for (let i = 0; i < dots; i++) {
            const off = ((i / (dots - 1)) - 0.5) * wLen;
            M.fromTranslation(T, sp.wallX + pxDir * off, 0.016, sp.wallZ + pzDir * off);
            M.scale(T, T, 0.44, 1, 0.44);
            this.marks.push(T, 0.96, 0.98, 1, 0.55 * aSp, 0.5, 0, 0.25, 1);
          }
        }
      }
    }

    // Marcas del jugador controlado (J1 amarillo, J2 / rival humano cian)
    if (!overlay.hideMarks) {
      const mc = this.colors.mark;
      const mc2 = [0.22, 0.74, 0.97];
      if (Array.isArray(overlay.arc)) {
        const arcPts = overlay.arc;
        for (let i = 0; i < arcPts.length && i < 14; i++) {
          const pt = arcPts[i];
          const sc = pt.s || 0.45;
          M.fromTranslation(T, pt.x, Math.max(0.022, pt.y || 0.022), pt.z);
          M.scale(T, T, sc, 1, sc);
          this.marks.push(T, mc[0], mc[1], mc[2], pt.a ?? 0.78, 0.5, 0, 0.25, 1);
        }
      }
      const drawControlled = (idx, color) => {
        if (idx === undefined || idx < 0) return;
        const k = HEADER + idx * STRIDE;
        if (f[k + 6] < 0) return;
        const x = f[k], z = f[k + 2];
        M.fromTranslation(T, x, 0.02, z);
        M.scale(T, T, 1.5, 1, 1.5);
        this.marks.push(T, color[0], color[1], color[2], 0.95, 0, 0, 0.25, 1);
        this.billboard(T, x, f[k + 1] + 2.25, z, 0.42);
        this.bills.push(T, color[0], color[1], color[2], 0.95, 0.75, 0, 0.25, 1);
      };
      drawControlled(overlay.controlled, mc);
      drawControlled(overlay.controlled2, mc2);
      if (overlay.target !== undefined && overlay.target >= 0) {
        const k = HEADER + overlay.target * STRIDE;
        M.fromTranslation(T, f[k], 0.02, f[k + 2]);
        M.scale(T, T, 1.3, 1, 1.3);
        this.marks.push(T, 1, 1, 1, 0.5, 0.5, 0, 0.25, 1);
      }
      if (overlay.target2 !== undefined && overlay.target2 >= 0 && overlay.target2 !== overlay.target) {
        const k = HEADER + overlay.target2 * STRIDE;
        M.fromTranslation(T, f[k], 0.02, f[k + 2]);
        M.scale(T, T, 1.3, 1, 1.3);
        this.marks.push(T, mc2[0], mc2[1], mc2[2], 0.5, 0.5, 0, 0.25, 1);
      }
      const drawAim = (a, color) => {
        if (!a) return;
        const len = 2.2 + (a.power || 0) * 4.5;
        M.fromTranslation(T, a.x + Math.cos(a.angle) * (len / 2 + 0.7), 0.025, a.z + Math.sin(a.angle) * (len / 2 + 0.7));
        M.rotateY(T, T, -a.angle);
        M.scale(T, T, len, 1, 1.1);
        this.marks.push(T, color[0], color[1], color[2], 0.85, 0.25, 0, 0.25, 1);
      };
      drawAim(overlay.aim, mc);
      drawAim(overlay.aim2, mc2);
    }

    // Cámara
    const fo = this.focusOverride;
    this.focus.x = fo ? fo.x : bx; this.focus.y = fo ? fo.y : by; this.focus.z = fo ? fo.z : bz;
    this.cam.aspect = this.r.canvas.width / this.r.canvas.height;
    this.director.update(dt, this.focus);
    const nearVisible = this.cam.pos[2] < 47;
    for (const it of this.stadium.near) it.visible = nearVisible;
    this.updateCloth(dt, windX, windZ, bx, by, bz);
    updateGlow(this.stadium, this.cam);

    // Ambiente
    const ex = this.exciteNow, et = this.exciteTarget;
    for (let i = 0; i < 2; i++) ex[i] += (et[i] - ex[i]) * Math.min(1, dt * 3);
    if (this.exciteHold > 0) this.exciteHold -= dt;
    else { et[0] += (0.02 - et[0]) * Math.min(1, dt * 0.6); et[1] += (0.02 - et[1]) * Math.min(1, dt * 0.6); }
    this.env.excite = ex;
    this.env.shadowFocus[0] = this.focus.x * 0.8;
    this.env.shadowFocus[1] = this.focus.z * 0.6;
    this.r.render(this.scene, this.cam, this.env, time);
  }

  billboard(o, x, y, z, s) {
    const v = this.cam.view;
    o[0] = v[0] * s; o[1] = v[4] * s; o[2] = v[8] * s; o[3] = 0;
    o[4] = v[1] * s; o[5] = v[5] * s; o[6] = v[9] * s; o[7] = 0;
    o[8] = v[2]; o[9] = v[6]; o[10] = v[10]; o[11] = 0;
    o[12] = x; o[13] = y; o[14] = z; o[15] = 1;
  }

  rollBall(x, y, z, spinY = 0, dt = 0) {
    const l = this.ballLast;
    if (!l) { this.ballLast = [x, y, z]; return; }
    const dx = x - l[0], dz = z - l[2];
    l[0] = x; l[1] = y; l[2] = z;
    const d = Math.hypot(dx, dz);
    const q = this.ballQ;
    if (d >= 1e-5 && d <= 3) {
      // Eje de giro: vertical x dirección de avance
      const ax = dz / d, az = -dx / d;
      const half = (d / BALL.R) * 0.5;
      const s = Math.sin(half), c = Math.cos(half);
      const rx = ax * s, rz = az * s, rw = c;
      const nx = rw * q[0] + rx * q[3] - rz * q[1];
      const ny = rw * q[1] - rx * q[2] + rz * q[0];
      const nz = rw * q[2] + rx * q[1] + rz * q[3];
      const nw = rw * q[3] - rx * q[0] - rz * q[2];
      const n = Math.hypot(nx, ny, nz, nw) || 1;
      q[0] = nx / n; q[1] = ny / n; q[2] = nz / n; q[3] = nw / n;
    }
    if (Math.abs(spinY) > 0.02 && dt > 0) {
      const halfY = (-spinY * 14 * Math.min(dt, 0.05)) * 0.5;
      const ry = Math.sin(halfY), rw = Math.cos(halfY);
      const nx = rw * q[0] + ry * q[2];
      const ny = rw * q[1] + ry * q[3];
      const nz = rw * q[2] - ry * q[0];
      const nw = rw * q[3] - ry * q[1];
      const n = Math.hypot(nx, ny, nz, nw) || 1;
      q[0] = nx / n; q[1] = ny / n; q[2] = nz / n; q[3] = nw / n;
    }
  }

  quatMatrix() {
    const [x, y, z, w] = this.ballQ;
    const o = Q;
    o[0] = 1 - 2 * (y * y + z * z); o[1] = 2 * (x * y + z * w); o[2] = 2 * (x * z - y * w); o[3] = 0;
    o[4] = 2 * (x * y - z * w); o[5] = 1 - 2 * (x * x + z * z); o[6] = 2 * (y * z + x * w); o[7] = 0;
    o[8] = 2 * (x * z + y * w); o[9] = 2 * (y * z - x * w); o[10] = 1 - 2 * (x * x + y * y); o[11] = 0;
    o[12] = 0; o[13] = 0; o[14] = 0; o[15] = 1;
    return o;
  }

  updateCloth(dt, windX = 1.4, windZ = 0.6, bx = 0, by = 0, bz = 0) {
    if (!dt || dt <= 0 || !this.stadium) return;
    const nets = this.stadium.goalNets;
    if (nets) {
      for (const key of ['west', 'east']) {
        const net = nets[key];
        if (net && net.xpbd && net.xpbd.step(dt, windX, windZ, bx, by, bz)) {
          this.r.updateGeometry(net.geo, net.xpbd.vertices);
        }
      }
    }
    const flags = this.stadium.cornerFlags;
    if (flags) {
      for (let i = 0; i < flags.length; i++) {
        const fl = flags[i];
        fl.sim.step(dt, windX, windZ, bx, by, bz);
        this.r.updateGeometry(fl.geo, fl.sim.vertices);
      }
    }
  }

  spawnFX(x, y, z, count, kind = 'turf') {
    const w = this.setup.weather;
    const moisture = this.turf ? this.turf.moisture : 0.22;
    const wear = turfWearAt(x, z);
    for (let i = 0; i < count; i++) {
      let k = kind;
      if (k === 'turf') {
        if (moisture > 0.6) k = Math.random() < 0.78 ? 'water' : 'blade';
        else if (w === 'nieve') k = 'snow';
        else if (wear > 0.14 || moisture < 0.14) k = Math.random() < 0.55 ? 'blade' : 'dust';
        else k = Math.random() < 0.8 ? 'blade' : 'dust';
      }
      const p = this.fx[this.fxHead];
      this.fxHead = (this.fxHead + 1) % this.fx.length;
      const a = Math.random() * Math.PI * 2;
      const sp = k === 'spark' ? 2.4 + Math.random() * 4.0
        : k === 'water' ? 1.4 + Math.random() * 3.4
          : k === 'dust' ? 0.4 + Math.random() * 1.4
            : 1.0 + Math.random() * 2.8;
      p.kind = k;
      p.x = x + (Math.random() - 0.5) * 0.24;
      p.y = y;
      p.z = z + (Math.random() - 0.5) * 0.24;
      p.vx = Math.cos(a) * sp;
      p.vy = (k === 'spark' ? 1.8 : k === 'water' ? 1.3 : k === 'dust' ? 0.5 : 1.15) + Math.random() * (k === 'dust' ? 1.1 : 2.5);
      p.vz = Math.sin(a) * sp;
      p.max = k === 'spark' ? 0.22 + Math.random() * 0.16 : k === 'dust' ? 0.42 + Math.random() * 0.34 : 0.28 + Math.random() * 0.28;
      p.life = p.max;
      p.rot = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 14;
      p.s = k === 'gold' ? 0.065 : k === 'spark' ? 0.045 : k === 'dust' ? 0.06 + Math.random() * 0.05 : 0.036 + Math.random() * 0.03;
      if (k === 'blade') {
        p.sx = 0.022; p.sy = 0.065 + Math.random() * 0.04; p.sz = 0.012;
        p.r = 0.14; p.g = 0.44 + Math.random() * 0.18; p.b = 0.14;
      } else if (k === 'water') {
        p.sx = p.s * 0.72; p.sy = p.s * 1.25; p.sz = p.s * 0.72;
        p.r = 0.76; p.g = 0.9; p.b = 1.0;
      } else if (k === 'dust') {
        p.sx = p.s; p.sy = p.s * 0.65; p.sz = p.s;
        p.r = 0.56; p.g = 0.48; p.b = 0.34;
      } else if (k === 'snow') {
        p.sx = p.s; p.sy = p.s; p.sz = p.s;
        p.r = 0.93; p.g = 0.97; p.b = 1;
      } else if (k === 'gold') {
        p.sx = p.s; p.sy = p.s; p.sz = p.s;
        p.r = 1; p.g = 0.85; p.b = 0.24;
      } else if (k === 'spark') {
        p.sx = p.s * 1.6; p.sy = p.s * 0.65; p.sz = p.s * 0.65;
        p.r = 0.98; p.g = 0.98; p.b = 1.0;
      } else {
        p.sx = p.s; p.sy = p.s; p.sz = p.s;
        p.r = 0.2; p.g = 0.5; p.b = 0.2;
      }
    }
  }

  updateFX(dt) {
    this.fxBatch.reset();
    if (!dt || dt <= 0) return;
    const step = Math.min(dt, 0.05);
    for (let i = 0; i < this.fx.length; i++) {
      const p = this.fx[i];
      if (p.life <= 0) continue;
      p.life -= step;
      if (p.life <= 0) continue;
      const g = p.kind === 'dust' ? 1.8 : p.kind === 'snow' ? 4.5 : 9.8;
      p.vy -= g * step;
      if (p.kind === 'dust') {
        const d = Math.exp(-3.2 * step);
        p.vx *= d; p.vz *= d;
      }
      p.x += p.vx * step;
      p.y = Math.max(0.02, p.y + p.vy * step);
      p.z += p.vz * step;
      p.rot += p.spin * step;
      const k = p.life / p.max;
      M.fromTranslation(T, p.x, p.y, p.z);
      if (p.kind === 'blade') {
        M.rotateY(T, T, p.rot);
        M.rotateX(T, T, p.rot * 0.7);
        const sc = 0.6 + 0.4 * k;
        M.scale(T, T, p.sx * sc, p.sy * sc, p.sz * sc);
        this.fxBatch.push(T, p.r, p.g, p.b, k * 0.88);
      } else if (p.kind === 'dust') {
        const grow = 1.65 - 0.65 * k;
        M.scale(T, T, p.sx * grow, p.sy * grow, p.sz * grow);
        this.fxBatch.push(T, p.r, p.g, p.b, k * 0.42);
      } else {
        const sc = 0.6 + 0.4 * k;
        M.scale(T, T, p.sx * sc, p.sy * sc, p.sz * sc);
        this.fxBatch.push(T, p.r, p.g, p.b, k * 0.78);
      }
    }
  }
}
