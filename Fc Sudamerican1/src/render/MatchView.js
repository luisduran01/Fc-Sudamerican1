// Vista 3D del partido: monta la escena (estadio, figuras, balón, marcas) y
// la dibuja a partir de "fotogramas" de simulación, ya sean en directo o de
// una repetición. No contiene reglas ni lógica de juego.

import { lerp, lerpAngle, angDiff, clamp, hexToRgb } from '../core/MathUtils.js';
import { BALL } from '../core/Config.js';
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
export function viewSetup(match, weather, quality, extra = {}) {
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
    roster, bench, weather: weather || 'soleado', quality,
    pitchSize: extra.pitchSize, atlasSize: extra.atlasSize, fxScale: extra.fxScale,
  };
}

export class MatchView {
  constructor(renderer, setup) {
    const r = renderer;
    this.r = r;
    this.setup = setup;
    this.fxScale = setup.fxScale ?? 1;
    this.scene = new Scene();
    this.cam = new Camera();
    this.director = new CameraDirector(this.cam);
    this.env = environment(setup.weather);
    this.stadium = buildStadium(r, this.scene, {
      home: setup.home, away: setup.away, weather: setup.weather, night: setup.weather === 'noche', quality: setup.quality ?? 1,
      pitchSize: setup.pitchSize,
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
    const atlasCell = setup.atlasSize || ((setup.quality ?? 1) >= 1 ? 384 : 192);
    const atlas = kitAtlas(entries, atlasCell);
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
    this._ballLast = [0, 0, 0];
    this._trailPool = Array.from({ length: 9 }, () => [0, 0, 0]);
    this._trailLen = 0;
    this._meta = Array.from({ length: ENTITIES }, (_, i) => ({
      snap: false, fwdDot: 1, latDot: 0, turnRate: 0, accel: 0,
      ballYaw: 0, ballPitch: 0, ballDist: 30, cutForce: 0, seed: i,
    }));

    // Partículas de césped, salpicaduras y chispas de disparo
    this.fxGeo = r.geometry(unitBox());
    this.fxBatch = r.batch(this.fxGeo, 180);
    this.scene.add({ geo: this.fxGeo, batch: this.fxBatch, mat: { blend: 'alpha', noShadow: true } });
    this.fx = Array.from({ length: 180 }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, s: 0.05 }));
    this.fxHead = 0;
    this.prevStates = new Int8Array(ENTITIES);
    this.kin = Array.from({ length: ENTITIES }, () => ({
      has: false, x: 0, z: 0, facing: 0, fwd: 1, lat: 0, turn: 0, accel: 0, prevSp: 0,
    }));

    // Sombras de contacto, marcas de desgaste del césped y señalización
    this.quadGeo = r.geometry(groundQuad());
    this.blobTex = r.texture(blobTexture());
    this.wearCap = this.fxScale <= 0.45 ? 72 : 160;
    this.wearBatch = r.batch(this.quadGeo, this.wearCap);
    this.scene.add({ geo: this.quadGeo, batch: this.wearBatch, mat: { map: this.blobTex, blend: 'alpha', unlit: true, noShadow: true, offset: true } });
    this.wearPool = Array.from({ length: this.wearCap }, () => ({ x: 0, z: 0, ang: 0, len: 1, wid: 0.5, a: 0, r: 0.2, g: 0.22, b: 0.1 }));
    this.wearHead = 0;
    this.wearCount = 0;
    this.wearDirty = false;
    this.blobs = r.batch(this.quadGeo, ENTITIES + 4);
    this.scene.add({ geo: this.quadGeo, batch: this.blobs, mat: { map: this.blobTex, blend: 'alpha', unlit: true, noShadow: true, offset: true } });
    this.marks = r.batch(this.quadGeo, 96);
    this.markTex = r.texture(markersTexture());
    this.scene.add({ geo: this.quadGeo, batch: this.marks, mat: { map: this.markTex, blend: 'alpha', unlit: true, noShadow: true, offset: true } });
    this.billGeo = r.geometry(billboardQuad());
    this.bills = r.batch(this.billGeo, 6);
    this.scene.add({ geo: this.billGeo, batch: this.bills, mat: { map: this.markTex, blend: 'alpha', unlit: true, noShadow: true, doubleSided: true, noDepth: true } });

    // Cola circular de snapshots online para interpolación con jitter buffer
    this.netBuf = Array.from({ length: 16 }, () => ({ t: 0, tick: 0, serverTime: 0, frame: new Float32Array(FRAME_SIZE) }));
    this.netHead = 0;
    this.netLen = 0;
    this.netLastArrival = 0;
    this.netJitterMs = 12;
    this.netDelayMs = 46;
    this._extrapFrame = new Float32Array(FRAME_SIZE);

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
    this.netWave = {
      west: { amp: 0, t: 0, zHit: 0 },
      east: { amp: 0, t: 0, zHit: 0 },
    };
  }

  triggerNetRipple(x, speed = 16, z = 0) {
    const side = x < 0 ? 'west' : 'east';
    const w = this.netWave[side];
    w.amp = Math.max(w.amp * 0.4, clamp((speed || 14) / 20, 0.28, 1.05));
    w.t = 0;
    w.zHit = clamp((z || 0) / 3.66, -1, 1);
    if (this.setup.weather === 'lluvia') this.spawnFX(x, 1.2, z, 10, 'turf');
  }

  triggerPostHit(x, y, z, speed = 14) {
    if (speed > 4) this.spawnFX(x, y, z, 9, 'spark');
    this.triggerNetRipple(x, speed * 0.45, z);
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

  /** Registra snapshot autoritativo con marca de tiempo local para jitter buffer. */
  pushOnlineFrame(frame, tick = 0, serverTime = 0, nowMs = performance.now()) {
    if (this.netLastArrival > 0) {
      const dtArr = nowMs - this.netLastArrival;
      const err = Math.min(80, Math.abs(dtArr - 33.3));
      this.netJitterMs = this.netJitterMs * 0.85 + err * 0.15;
      this.netDelayMs = clamp(36 + this.netJitterMs * 1.45, 40, 92);
    }
    this.netLastArrival = nowMs;
    const slot = this.netBuf[this.netHead];
    slot.t = nowMs;
    slot.tick = tick;
    slot.serverTime = serverTime;
    slot.frame.set(frame);
    this.netHead = (this.netHead + 1) % this.netBuf.length;
    if (this.netLen < this.netBuf.length) this.netLen++;
    if (!this.hasPrev) {
      this.prev.set(frame);
      this.cur.set(frame);
      this.hasPrev = true;
    }
  }

  /** Selecciona el par de snapshots para interpolación o extrapolación acotada (sin rubber-banding). */
  sampleOnlineState(nowMs = performance.now()) {
    if (this.netLen === 0) return 1;
    const cap = this.netBuf.length;
    const newestIdx = (this.netHead - 1 + cap) % cap;
    const newest = this.netBuf[newestIdx];
    if (this.netLen === 1) {
      this.prev.set(newest.frame);
      this.cur.set(newest.frame);
      return 1;
    }
    const oldestIdx = (this.netHead - this.netLen + cap) % cap;
    const oldest = this.netBuf[oldestIdx];
    const targetT = nowMs - this.netDelayMs;
    if (targetT <= oldest.t) {
      this.prev.set(oldest.frame);
      this.cur.set(oldest.frame);
      return 0;
    }
    if (targetT >= newest.t) {
      const prevIdx = (newestIdx - 1 + cap) % cap;
      const prevSnap = this.netBuf[prevIdx];
      const dtSpan = Math.max(12, newest.t - prevSnap.t);
      const extrapMs = Math.min(65, targetT - newest.t);
      const frac = extrapMs / dtSpan;
      const a = prevSnap.frame, b = newest.frame, ex = this._extrapFrame;
      // Extrapolación lineal acotada del balón y jugadores sin saltos bruscos
      if (Math.hypot(b[0] - a[0], b[2] - a[2]) < 4) {
        ex[0] = b[0] + (b[0] - a[0]) * frac;
        ex[1] = Math.max(0.11, b[1] + (b[1] - a[1]) * frac);
        ex[2] = b[2] + (b[2] - a[2]) * frac;
        ex[3] = b[3];
      } else {
        ex[0] = b[0]; ex[1] = b[1]; ex[2] = b[2]; ex[3] = b[3];
      }
      for (let e = 0, k = HEADER; e < ENTITIES; e++, k += STRIDE) {
        for (let j = 0; j < STRIDE; j++) ex[k + j] = b[k + j];
        if (b[k + 6] < 0 || a[k + 6] < 0) continue;
        if (Math.abs(b[k] - a[k]) < 3 && Math.abs(b[k + 2] - a[k + 2]) < 3) {
          ex[k] = b[k] + (b[k] - a[k]) * frac;
          ex[k + 2] = b[k + 2] + (b[k + 2] - a[k + 2]) * frac;
        }
      }
      this.prev.set(b);
      this.cur.set(ex);
      return 1;
    }
    for (let i = 0; i < this.netLen - 1; i++) {
      const i0 = (oldestIdx + i) % cap;
      const i1 = (oldestIdx + i + 1) % cap;
      const A = this.netBuf[i0], B = this.netBuf[i1];
      if (targetT >= A.t && targetT <= B.t) {
        this.prev.set(A.frame);
        this.cur.set(B.frame);
        return clamp((targetT - A.t) / Math.max(1, B.t - A.t), 0, 1);
      }
    }
    this.prev.set(newest.frame);
    this.cur.set(newest.frame);
    return 1;
  }

  /** Sincroniza marcas persistentes de tracción, frenadas y barridas sobre el césped. */
  syncWear(match) {
    if (!match || !Array.isArray(match.wearEvents) || match.wearEvents.length === 0) return;
    const isRain = this.setup.weather === 'lluvia';
    const isSnow = this.setup.weather === 'nieve';
    while (match.wearEvents.length > 0) {
      const ev = match.wearEvents.shift();
      const slot = this.wearPool[this.wearHead];
      this.wearHead = (this.wearHead + 1) % this.wearCap;
      if (this.wearCount < this.wearCap) this.wearCount++;
      slot.x = ev.x;
      slot.z = ev.z;
      slot.ang = ev.ang || 0;
      const st = ev.strength || 0.5;
      if (ev.kind === 'slide' || ev.kind === 'dive') {
        slot.len = 2.0 + st * 1.4;
        slot.wid = 0.65 + st * 0.25;
        slot.a = isRain ? 0.42 : 0.34;
      } else if (ev.kind === 'turn' || ev.kind === 'brake') {
        slot.len = 1.15 + st * 0.7;
        slot.wid = 0.46 + st * 0.16;
        slot.a = isRain ? 0.32 : 0.24;
      } else {
        slot.len = 0.85;
        slot.wid = 0.42;
        slot.a = 0.18;
      }
      if (isSnow) {
        slot.r = 0.26; slot.g = 0.32; slot.b = 0.22;
      } else if (isRain) {
        slot.r = 0.16; slot.g = 0.14; slot.b = 0.08;
      } else {
        slot.r = 0.24; slot.g = 0.21; slot.b = 0.11;
      }
      this.wearDirty = true;
    }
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
    f[0] = lerp(a[0], b[0], alpha); f[1] = lerp(a[1], b[1], alpha); f[2] = lerp(a[2], b[2], alpha);
    for (let e = 0, k = HEADER; e < ENTITIES; e++, k += STRIDE) {
      const sa = a[k + 6], sb = b[k + 6];
      f[k + 6] = sb;
      if (sb < 0) continue;
      const jump = sa < 0 || Math.abs(b[k] - a[k]) > 3 || Math.abs(b[k + 2] - a[k + 2]) > 3; // recolocación
      const t = jump ? 1 : alpha;
      f[k] = lerp(a[k], b[k], t);
      f[k + 1] = lerp(a[k + 1], b[k + 1], t);
      f[k + 2] = lerp(a[k + 2], b[k + 2], t);
      f[k + 3] = lerpAngle(a[k + 3], b[k + 3], t);
      f[k + 4] = lerp(a[k + 4], b[k + 4], t);
      f[k + 5] = lerp(a[k + 5], b[k + 5], t);
      f[k + 7] = sa === sb && b[k + 7] >= a[k + 7] ? lerp(a[k + 7], b[k + 7], t) : b[k + 7];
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
    if (this.wearDirty) {
      this.wearDirty = false;
      this.wearBatch.reset();
      for (let i = 0; i < this.wearCount; i++) {
        const w = this.wearPool[i];
        M.fromTranslation(T, w.x, 0.008, w.z);
        M.rotateY(T, T, -w.ang);
        M.scale(T, T, w.len, 1, w.wid);
        this.wearBatch.push(T, w.r, w.g, w.b, w.a);
      }
    }
    this.blobs.reset();
    this.marks.reset();
    this.bills.reset();
    const night = this.env.night;
    const blobA = night ? 0.85 : 0.5;

    const bx = f[0], by = f[1], bz = f[2], spinY = f[3] || 0;

    // Cámara actualizada antes de emitir figuras para culling en frustum sin latencia
    const fo = this.focusOverride;
    this.focus.x = fo ? fo.x : bx; this.focus.y = fo ? fo.y : by; this.focus.z = fo ? fo.z : bz;
    this.cam.aspect = this.r.canvas.width / this.r.canvas.height;
    this.director.update(dt, this.focus);
    const nearVisible = this.cam.pos[2] < 47;
    for (const it of this.stadium.near) it.visible = nearVisible;
    const sfX = this.focus.x * 0.8, sfZ = this.focus.z * 0.6;
    this.env.shadowFocus[0] = sfX;
    this.env.shadowFocus[1] = sfZ;
    const hasShadows = this.r.shadowSize > 0 && this.env.shadows !== false;
    const sr = (this.env.shadowRange || 46) + 3;
    const vp = this.cam.vp;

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
        const kKin = 1 - Math.exp(-14 * dt);
        const kTurn = 1 - Math.exp(-11 * dt);
        kin.fwd += (targetFwd - kin.fwd) * kKin;
        kin.lat += (targetLat - kin.lat) * kKin;
        kin.turn += (rawTurn - kin.turn) * kTurn;
        kin.accel += (rawAccel - kin.accel) * kTurn;
        kin.x = x; kin.z = z; kin.facing = facing; kin.prevSp = sp;
      }
      const bdx = bx - x, bdz = bz - z;
      const ballDist = Math.hypot(bdx, bdz);
      const ballYaw = ballDist > 0.15 ? angDiff(facing, Math.atan2(bdz, bdx)) : 0;
      const ballPitch = Math.atan2((by - (y + 1.5)), Math.max(0.5, ballDist));
      const cutForce = sp > 2.2 ? clamp((1 - kin.fwd) * 0.65 + Math.abs(kin.turn) * 0.09, 0, 1.2) : 0;

      const meta = this._meta[e];
      meta.snap = relocated;
      meta.fwdDot = kin.fwd;
      meta.latDot = kin.lat;
      meta.turnRate = kin.turn;
      meta.accel = kin.accel;
      meta.ballYaw = ballYaw;
      meta.ballPitch = ballPitch;
      meta.ballDist = ballDist;
      meta.cutForce = cutForce;

      const cw = vp[3] * x + vp[7] * (y + 1.0) + vp[11] * z + vp[15];
      let inView;
      if (cw > 0.15) {
        const invW = 1 / cw;
        const ndcX = (vp[0] * x + vp[4] * (y + 1.0) + vp[8] * z + vp[12]) * invW;
        const ndcY = (vp[1] * x + vp[5] * (y + 1.0) + vp[9] * z + vp[13]) * invW;
        inView = Math.abs(ndcX) <= 1.38 && Math.abs(ndcY) <= 1.48;
      } else {
        inView = cw > -3.5;
      }
      const inShadow = hasShadows && Math.abs(x - sfX) <= sr && Math.abs(z - sfZ) <= sr;
      if (!inView && !inShadow) {
        this.prevStates[e] = st;
        continue;
      }

      fig.emit(this.looks[e], x, y, z, facing, sp, f[k + 5], st, f[k + 7], f[k + 8], time, dt, meta);
      if (inView) {
        M.fromTranslation(T, x, 0.012, z);
        const s = st === 3 || st === 4 || st === 6 ? 1.55 : st === 5 ? 1.15 : 0.95;
        M.scale(T, T, s, 1, s);
        this.blobs.push(T, 1, 1, 1, blobA * Math.max(0.3, 1 - y * 0.5));
      }

      const prevSt = this.prevStates[e];
      this.prevStates[e] = st;
      if (!inView) continue;
      const auxRaw = Math.round(f[k + 8]);
      const flags = Math.floor(auxRaw / 100);
      const auxCode = (auxRaw % 10) - 2;
      if (st === 1 && prevSt !== 1) {
        const kx = x + Math.cos(f[k + 3]) * 0.45, kz = z + Math.sin(f[k + 3]) * 0.45;
        if (auxCode >= 4 || auxCode <= -1) {
          this.spawnFX(kx, 0.16, kz, 8, 'turf');
          this.spawnFX(kx, 0.22, kz, 3, 'gold');
        } else {
          this.spawnFX(kx, 0.14, kz, 5, 'turf');
        }
      }
      else if (st === 2 && prevSt !== 2) this.spawnFX(x + Math.cos(f[k + 3]) * 0.45, 0.08, z + Math.sin(f[k + 3]) * 0.45, 4, 'turf');
      else if (st === 3 && Math.sin(time * 47 + e) > 0.25) this.spawnFX(x, 0.08, z, 2, 'turf');
      else if (prevSt === 5 && st !== 5) this.spawnFX(x, 0.06, z, 4, 'turf');
      else if (st === 9 && auxCode === 2 && sp > 0.4 && Math.sin(time * 45 + e) > 0.15) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 6 && prevSt !== 6) this.spawnFX(x, 0.18, z, 8, 'turf');
      else if (prevSt === 6 && st === 4) this.spawnFX(x, 0.08, z, 6, 'turf');
      else if (st === 4 && auxCode >= 2 && sp > 1.4 && Math.sin(time * 48 + e) > 0.3) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 0 && auxCode >= 1 && auxCode <= 7 && Math.sin(time * 42 + e) > 0.65) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 0 && (flags & 128) && sp > 6.5 && Math.sin(time * 58 + e) > 0.35) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 0 && (flags & 32) && Math.sin(time * 40 + e) > 0.82) this.spawnFX(x, 0.05, z, 1, 'turf');
      else if (st === 0 && sp > 7.4 && Math.sin(time * 53 + e * 3) > 0.88) this.spawnFX(x, 0.05, z, 1, 'turf');
    }

    // Balón: rueda según desplazamiento y spin lateral + estela de disparo potente o con efecto
    const pool = this._trailPool;
    const prevTrail = this._trailLen > 0 ? pool[0] : null;
    const bSpeed = prevTrail && dt > 0 ? Math.hypot(bx - prevTrail[0], by - prevTrail[1], bz - prevTrail[2]) / Math.max(dt, 1 / 120) : 0;
    this.rollBall(bx, by, bz, spinY, dt);
    M.fromTranslation(T, bx, by + (BALL_VIS - BALL.R), bz);
    M.multiply(T, T, this.quatMatrix());
    M.scale(T, T, BALL_VIS, BALL_VIS, BALL_VIS);
    this.ballBatch.reset();
    this.ballBatch.push(T, 1, 1, 1, 1);
    const curved = Math.abs(spinY) > 0.42 && bSpeed > 11;
    if (bSpeed > 18 || overlay.trailGold || curved) {
      const nextLen = Math.min(pool.length, this._trailLen + 1);
      for (let i = nextLen - 1; i > 0; i--) {
        pool[i][0] = pool[i - 1][0];
        pool[i][1] = pool[i - 1][1];
        pool[i][2] = pool[i - 1][2];
      }
      pool[0][0] = bx; pool[0][1] = by + (BALL_VIS - BALL.R); pool[0][2] = bz;
      this._trailLen = nextLen;
      for (let i = 1; i < nextLen; i++) {
        const pt = pool[i];
        const k = 1 - i / nextLen;
        const sc = BALL_VIS * (0.35 + 0.55 * k);
        M.fromTranslation(T, pt[0], pt[1], pt[2]);
        M.scale(T, T, sc, sc, sc);
        if (overlay.trailGold) this.ballBatch.push(T, 1, 0.84, 0.24, k * 0.42);
        else if (curved) this.ballBatch.push(T, 0.45, 0.86, 1, k * 0.32);
        else this.ballBatch.push(T, 0.88, 0.96, 1, k * 0.34);
      }
      if (overlay.trailGold && Math.sin(time * 60) > 0.2) this.spawnFX(bx, by + 0.1, bz, 1, 'gold');
    } else if (this._trailLen) {
      this._trailLen = 0;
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

    // Ambiente
    const ex = this.exciteNow, et = this.exciteTarget;
    for (let i = 0; i < 2; i++) ex[i] += (et[i] - ex[i]) * Math.min(1, dt * 3);
    if (this.exciteHold > 0) this.exciteHold -= dt;
    else { et[0] += (0.02 - et[0]) * Math.min(1, dt * 0.6); et[1] += (0.02 - et[1]) * Math.min(1, dt * 0.6); }
    this.env.excite = ex;
    this.updateGoalNets(dt);
    updateGlow(this.stadium, this.cam);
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
    let l = this.ballLast;
    if (!l) {
      l = this._ballLast;
      l[0] = x; l[1] = y; l[2] = z;
      this.ballLast = l;
      return;
    }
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

  updateGoalNets(dt) {
    const nets = this.stadium && this.stadium.goalNets;
    if (!nets || !dt || dt <= 0) return;
    for (const key of ['west', 'east']) {
      const w = this.netWave[key], net = nets[key];
      if (!net || w.amp <= 0.002) continue;
      w.t += dt;
      w.amp *= Math.exp(-3.3 * dt);
      if (w.amp <= 0.002) w.amp = 0;
      const osc = Math.sin(w.t * 21) * w.amp;
      const sx = 1 + Math.max(-0.08, osc * 0.24);
      const sy = 1 - Math.abs(osc) * 0.032;
      const sz = 1 + osc * 0.03;
      M.fromTranslation(T, net.baseX, 0, w.zHit * osc * 0.05);
      M.scale(T, T, sx, sy, sz);
      net.batch.reset();
      net.batch.push(T, 1, 1, 1, 1);
    }
  }

  spawnFX(x, y, z, count, kind) {
    const n = Math.round(count * this.fxScale);
    if (n <= 0) return;
    const w = this.setup.weather;
    for (let i = 0; i < n; i++) {
      const p = this.fx[this.fxHead];
      this.fxHead = (this.fxHead + 1) % this.fx.length;
      const a = Math.random() * Math.PI * 2;
      const sp = kind === 'spark' ? 2.2 + Math.random() * 3.8 : 0.9 + Math.random() * 2.8;
      p.x = x + (Math.random() - 0.5) * 0.22;
      p.y = y;
      p.z = z + (Math.random() - 0.5) * 0.22;
      p.vx = Math.cos(a) * sp;
      p.vy = (kind === 'spark' ? 1.8 : 1.1) + Math.random() * 2.4;
      p.vz = Math.sin(a) * sp;
      p.max = kind === 'spark' ? 0.22 + Math.random() * 0.16 : 0.28 + Math.random() * 0.26;
      p.life = p.max;
      p.s = kind === 'gold' ? 0.065 : kind === 'spark' ? 0.048 : 0.04 + Math.random() * 0.035;
      if (kind === 'gold') {
        p.r = 1; p.g = 0.85; p.b = 0.24;
      } else if (kind === 'spark') {
        p.r = 0.96; p.g = 0.98; p.b = 1.0;
      } else if (w === 'lluvia') {
        p.r = 0.72; p.g = 0.86; p.b = 0.96;
      } else if (w === 'nieve') {
        p.r = 0.92; p.g = 0.96; p.b = 1;
      } else {
        p.r = 0.16; p.g = 0.44 + Math.random() * 0.16; p.b = 0.16;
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
      p.vy -= 9.8 * step;
      p.x += p.vx * step;
      p.y = Math.max(0.02, p.y + p.vy * step);
      p.z += p.vz * step;
      const k = p.life / p.max;
      M.fromTranslation(T, p.x, p.y, p.z);
      M.scale(T, T, p.s * (0.6 + 0.4 * k), p.s * (0.6 + 0.4 * k), p.s * (0.6 + 0.4 * k));
      this.fxBatch.push(T, p.r, p.g, p.b, k * 0.78);
    }
  }
}
