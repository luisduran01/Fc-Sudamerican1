// IA individual: qué hace el jugador con balón (pasar, tirar, regatear, centrar,
// despejar) y cómo defiende al poseedor (acosar, temporizar, entrar).

import { clamp, pointSeg } from '../core/MathUtils.js';
import { PITCH, FUTSAL_PITCH } from '../core/Config.js';
import { LINE_OF } from '../data/TeamsData.js';
import * as Act from './Actions.js';
import { evalPitchXt, evalDribbleEvasionConeArr, evalCounterAttackTriggerArr } from './PhysicsBridge.js';
import { FIFA16_TUNING } from './FIFA16Gameplay.js';
import { getGameplayTuning, detectPlayStylesPlus } from './NextGenGameplay.js';

const { HL, HW, BOX_D, BOX_HW } = PITCH;
const _oppBuf4 = new Float64Array(48);
const _dribOut = new Float64Array(4);
const _caOut = new Float64Array(3);

/** Valor posicional de un punto del campo para el equipo atacante (0..1+). */
export function fieldValue(u, v, isFutsal = false) {
  if (isFutsal) {
    const F = FUTSAL_PITCH;
    const prog = clamp((u + F.HL) / (2 * F.HL), 0, 1);
    const center = 1 - clamp(Math.abs(v) / F.HW, 0, 1);
    let val = 0.56 * Math.pow(prog, 1.25) + 0.28 * prog * center;
    if (u > F.HL - 12 && Math.abs(v) < 6.2) val += 0.20;
    // Penalización fuerte en las esquinas para no encerrarse
    if (Math.abs(u) > F.HL - 4.8 && Math.abs(v) > F.HW - 4.2) val -= 0.30;
    return val;
  }
  const prog = clamp((u + HL) / (2 * HL), 0, 1);
  const xt = evalPitchXt(u, v);
  let val = 0.46 * Math.pow(prog, 1.4) + 0.18 * prog * (1 - (Math.abs(v) / HW) * 0.6) + xt * 2.15;
  if (u > HL - 18 && Math.abs(v) < 13) val += 0.12;
  return val;
}

function inOwnBox(p, m = null) {
  if (m && m.isFutsal) {
    const F = FUTSAL_PITCH;
    return Math.hypot(p.u + F.HL, p.v) <= F.BOX_R;
  }
  return p.u < -HL + BOX_D && Math.abs(p.v) < BOX_HW;
}

/** Mejor dirección para conducir: hacia portería evitando rivales y esquinas (C++20 #24). */
function bestDribble(m, p, press) {
  const dir = p.team.dir;
  const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
  const gx = F.HL * dir;
  const base = Math.atan2(-p.z * (m.isFutsal ? 0.85 : 0.5), gx - p.x);
  const opp = p.team.opponent.players;
  let coneDx = Math.cos(base), coneDz = Math.sin(base), feintUrgency = 0;
  if (!m.isFutsal) {
    const n = Math.min(opp.length, 12);
    for (let i = 0; i < n; i++) {
      _oppBuf4[i * 4] = opp[i].x;
      _oppBuf4[i * 4 + 1] = opp[i].z;
      _oppBuf4[i * 4 + 2] = opp[i].vx;
      _oppBuf4[i * 4 + 3] = opp[i].vz;
    }
    evalDribbleEvasionConeArr(
      p.x, p.z, p.vx, p.vz, dir, gx,
      p.a.regate || 72, p.a.aceleracion || 72,
      _oppBuf4, n, _dribOut,
    );
    coneDx = _dribOut[0];
    coneDz = _dribOut[1];
    feintUrgency = _dribOut[2];
  } else if (press > 0.45) {
    feintUrgency = clamp(press, 0, 1);
  }
  let best = { score: -9, dx: coneDx, dz: coneDz, space: 0, cos: 1, feintUrgency };
  const angles = [0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.5, -2.5];
  const probe = m.isFutsal ? 4.5 : 7;
  const wallPadX = m.isFutsal ? 2.4 : 1.5;
  const wallPadZ = m.isFutsal ? 2.2 : 1.5;
  for (let i = 0; i < angles.length; i++) {
    const a = base + angles[i];
    const dx = Math.cos(a), dz = Math.sin(a);
    let space = m.isFutsal ? 7.5 : 12;
    for (let k = 0; k < opp.length; k++) {
      const o = opp[k];
      const rx = o.x - p.x, rz = o.z - p.z;
      const along = rx * dx + rz * dz;
      if (along < -0.5 || along > (m.isFutsal ? 8 : 12)) continue;
      const perp = Math.abs(rx * dz - rz * dx);
      const eff = along + perp * 1.6 - 1.2;
      if (perp < 2.8 + along * 0.22 && eff < space) space = Math.max(0, eff);
    }
    const ax = p.x + dx * probe, az = p.z + dz * probe;
    let wallPen = 0;
    if (Math.abs(ax) > F.HL - wallPadX || Math.abs(az) > F.HW - wallPadZ) {
      space = Math.min(space, 0.8);
      wallPen += m.isFutsal ? 0.26 : 0.05;
    }
    if (m.isFutsal && Math.abs(ax) > F.HL - 5.2 && Math.abs(az) > F.HW - 4.6) {
      space = Math.min(space, 0.5);
      wallPen += 0.38;
    }
    const c = Math.cos(angles[i]);
    const coneAlign = dx * coneDx + dz * coneDz;
    const score = space * 0.032 + c * 0.10 + coneAlign * (m.isFutsal ? 0.11 : 0.08) - wallPen;
    if (score > best.score) best = { score, dx, dz, space, cos: c, feintUrgency };
  }
  return best;
}

/** Elige la mejor acción para el poseedor del balón. */
export function decide(m, p, tai, press) {
  const team = p.team, prof = team.profile, tac = team.tactics, rng = m.rng;
  const dir = team.dir;
  const u = p.u, v = p.v;
  const isF = !!m.isFutsal;
  const F = isF ? FUTSAL_PITCH : PITCH;
  const dGoal = Math.hypot(F.HL * dir - p.x, p.z);
  const myVal = fieldValue(u, v, isF);

  // Detección de transición rápida / contragolpe (C++20 #33)
  let atkAhead = 0, defBehind = 0;
  for (const t of team.players) if (!t.isGK && t.u > u + (isF ? 2.5 : 4)) atkAhead++;
  for (const o of team.opponent.players) if (!o.isGK && o.u < -u + 2) defBehind++;
  evalCounterAttackTriggerArr(p.x, p.z, dir, atkAhead, defBehind, p.speed, Math.max(2, 16 - press * 8), tac.tempo, _caOut);
  const counterBoost = _caOut[0] > 0.55 ? _caOut[1] : 0;

  let best = null, bestScore = -1e9;
  const consider = (score, act) => {
    score += rng.gauss() * prof.decisionNoise;
    if (score > bestScore) { bestScore = score; best = act; }
  };

  // Tiro
  const maxShotDist = isF ? 21 : 33;
  if (dGoal < maxShotDist) {
    const q = Act.shotQuality(m, p);
    const mp = Act.matchPressure(m, p);
    let s = q.xg * 3.2 - (isF ? 0.10 : 0.15) + (dGoal < (isF ? 11.5 : 11) ? 0.35 : 0) - (dGoal > (isF ? 16 : 24) ? 0.25 : 0) - mp.nerv * 0.22;
    if (q.blockers > 1) s -= 0.2;
    consider(s, { type: 'shot', q });
    // Vaselina si el portero ha salido mucho
    const gk = team.opponent.gk;
    if (gk && dGoal > (isF ? 8 : 14) && dGoal < (isF ? 19 : 30)) {
      const out = Math.hypot(gk.x - F.HL * dir, gk.z);
      if (out > (isF ? 4.2 : FIFA16_TUNING.chipMinGkDist) && Math.hypot(gk.x - p.x, gk.z - p.z) < dGoal - (isF ? 2.8 : 4.5)) {
        consider(0.60 + out * 0.032, { type: 'chip' });
      }
    }
  }

  // Pases (ritmo calibrado por modo)
  const ngTune = getGameplayTuning(m.gameplayMode);
  const mates = team.players;
  const tempoK = (0.58 + tac.tempo * 0.76 + counterBoost * 0.28) * ngTune.tempoFactor;
  const minPassD = isF ? 2.2 : 4;
  const maxPassD = isF ? 29 : 55;
  for (let i = 0; i < mates.length; i++) {
    const t = mates[i];
    if (t === p) continue;
    const d = Math.hypot(t.x - p.x, t.z - p.z);
    if (d < minPassD || d > maxPassD) continue;
    if (d > (isF ? 14 : 22) && rng.next() > prof.vision) continue;
    const tu = t.u, tv = t.v;
    const lr = Act.laneRisk(team, p.x, p.z, t.x, t.z, isF ? 14 : 16);
    const open = Math.min(Act.nearestOpponentDist(team, t.x, t.z), isF ? 4.8 : 7) / (isF ? 4.8 : 7);
    const gain = fieldValue(tu, tv, isF) - myVal;
    let s = 0.42 + gain * 1.6 * tempoK + open * 0.24 - lr * 0.95 - (d > (isF ? 18 : 30) ? 0.12 : 0) + press * 0.28 * (1 - lr);
    if (gain > 0.03 && lr < 0.24 && open > 0.42) s += 0.10;
    // Pase atrás peligroso (cutback) desde cerca de la línea de fondo
    if (u > F.HL - (isF ? 9 : 16) && Math.abs(v) > (isF ? 4.5 : 8) && tu > F.HL - (isF ? 11.5 : 20) && Math.abs(tv) < (isF ? 5.5 : 9.5) && open > 0.3 && lr < 0.45) {
      s += 0.32;
    }
    if (t.isGK) s -= 0.25 + (press < 0.5 ? 0.4 : 0);
    if (tu - u < (isF ? -3.5 : -5)) s -= 0.06 * tac.tempo;
    if (p.ai.from === t && p.ai.holdT < (isF ? 1.2 : 2)) s -= 0.18;
    const offside = !isF && tu > tai.offsideU + 0.2 && tu > u;
    if (offside) s -= prof.offsideDiscipline;
    consider(s, { type: 'pass', t });
    if (!isF && d > 26 && lr > 0.6 && open > 0.7 && !offside && !t.isGK) {
      // Cambio de juego por arriba: solo en fútbol 11
      consider(0.2 + gain * 1.1 + open * 0.12 - (1 - p.a.pase / 100) * 0.3 + (press > 0.8 ? 0.1 : 0), { type: 'lob', t });
    }
    // Pase al hueco
    if (!t.isGK && tu >= u - (isF ? 3.5 : 6) && (isF || LINE_OF[t.role] !== 'DEF') && !offside) {
      const plan = Act.throughPlan(m, p, t, isF ? 0.35 : 0.45);
      if (plan && plan.adv > (isF ? 0.10 : 0.15)) {
        const pu = plan.x * dir, pv = plan.z * dir;
        const plr = Act.laneRisk(team, p.x, p.z, plan.x, plan.z, isF ? 15 : 17);
        const pg = fieldValue(pu, pv, isF) - myVal;
        const run = t.ai.runMode === 'run' ? 0.12 : 0;
        consider(0.44 + Math.min(plan.adv, 1.2) * 0.3 + pg * 1.5 * tempoK - plr * 0.75 + run + counterBoost * 0.18, { type: 'through', plan });
      }
    }
  }

  // Centro (solo en fútbol 11; en fútbol sala se busca pase atrás/raso al centro)
  if (!isF && u > HL - 24 && Math.abs(v) > 13) {
    let n = 0;
    for (let i = 0; i < mates.length; i++) {
      const t = mates[i];
      if (t !== p && t.u > HL - 18 && Math.abs(t.v) < 13) n++;
    }
    if (n > 0) {
      const side = v > 0 ? 1 : -1;
      let zone = 'spot', zs = -9;
      const zones = { near: [HL - 6, side * 3.4], spot: [HL - 11, 0], far: [HL - 6.5, -side * 4.8] };
      for (const k in zones) {
        const zx = zones[k][0] * dir, zz = zones[k][1] * dir;
        let md = 12;
        for (const t of mates) if (t !== p && !t.isGK) md = Math.min(md, Math.hypot(t.x - zx, t.z - zz));
        const od = Act.nearestOpponentDist(team, zx, zz);
        const sc = -md * 0.5 + Math.min(od, 4) * 0.3 + rng.next() * 0.6;
        if (sc > zs) { zs = sc; zone = k; }
      }
      consider(0.5 + n * 0.14 + (u > HL - 12 ? 0.15 : 0) - press * 0.1, { type: 'cross', zone });
    }
  }

  // Despeje bajo presión cerca de la propia área
  if (u < -F.HL + (isF ? 9.5 : 28) && press > (isF ? 0.72 : 0.6)) consider(0.3 + press * 0.28, { type: 'clear' });

  // Conducción / regate
  const dr = bestDribble(m, p, press);
  let ds = 0.38 + dr.space * 0.03 + (p.a.regate - 75) * 0.004 + dr.cos * 0.1 - press * 0.18 - tac.tempo * 0.06 + counterBoost * 0.08;
  if (u < -F.HL + (isF ? 10 : 30)) ds -= 0.1;
  consider(ds, {
    type: 'dribble',
    dx: dr.dx,
    dz: dr.dz,
    sprint: (dr.space > (isF ? 4.5 : 7) || counterBoost > 0.45) && dr.cos > 0.3 && p.stamina > 0.28,
    feint: (press > 0.7 || (dr.feintUrgency || 0) > 0.58) && dr.space > (isF ? 2.0 : 3),
  });

  return best;
}

/** Control del jugador de la IA que lleva el balón. */
export function carrierAI(m, p, tai, dt) {
  const ai = p.ai, prof = p.team.profile, rng = m.rng;
  const it = p.intent;
  ai.holdT += dt;
  ai.decT -= dt;
  const press = Act.pressure(m, p);
  if (press > 0.75 && ai.decT > 0.08 && prof.vision > 0.7) ai.decT = 0.08;
  if (ai.dribX === undefined) {
    ai.dribX = p.team.dir; ai.dribZ = 0; ai.dribSprint = false;
  }
  if (ai.decT <= 0) {
    ai.decT = prof.decisionInterval * (0.7 + rng.next() * 0.6);
    const act = decide(m, p, tai, press);
    switch (act.type) {
      case 'shot': {
        const d = act.q.d;
        const power = clamp(0.32 + d / 45 + rng.gauss() * 0.1, 0.15, 0.9);
        const ps = detectPlayStylesPlus(p);
        if (d > 19 && d < 29 && act.q.blockers === 0 && rng.chance(ps.includes('Power Shot+') ? 0.36 : 0.24)) {
          if (p.a.tiro >= 78 && rng.chance(0.5)) Act.outsideShot(m, p, { power: clamp(0.58 + rng.next() * 0.25, 0.5, 0.9) });
          else Act.powerShot(m, p, { power: clamp(0.78 + rng.next() * 0.2, 0.76, 0.98) });
        } else if (d < 16.5 && ps.includes('Low Driven+') && rng.chance(0.34)) {
          Act.shoot(m, p, { power: clamp(0.58 + rng.next() * 0.22, 0.55, 0.8), style: 'driven' });
        } else {
          const finChance = ps.includes('Finesse Shot+') ? 0.54 : 0.32;
          Act.shoot(m, p, { power, finesse: d < 21 && rng.chance(finChance) });
        }
        return;
      }
      case 'chip': Act.chip(m, p, {}); return;
      case 'pass': {
        const dPass = Math.hypot(act.t.x - p.x, act.t.z - p.z);
        const pow = clamp(0.18 + dPass / 46, 0.18, 0.72);
        const driven = dPass > 14.5 && p.a.pase >= 72 && Act.laneRisk(p.team, p.x, p.z, act.t.x, act.t.z, 17) > 0.20;
        const oneTwo = p.u > -10 && prof.vision > 0.74 && act.t.u > p.u - 2 && rng.chance(0.24);
        Act.pass(m, p, { target: act.t, power: pow, driven, oneTwo });
        ai.lastPassTo = act.t;
        return;
      }
      case 'lob': Act.lob(m, p, { target: act.t }); return;
      case 'through': {
        const oneTwo = p.u > -10 && prof.vision > 0.74 && rng.chance(0.18);
        Act.throughPass(m, p, { plan: act.plan, oneTwo });
        return;
      }
      case 'cross': Act.cross(m, p, { zone: act.zone, driven: rng.chance(0.22) }); return;
      case 'clear': Act.clearBall(m, p, {}); return;
      default:
        ai.dribX = act.dx; ai.dribZ = act.dz; ai.dribSprint = act.sprint;
        if (m.isFutsal && p.cooldownFeint <= 0 && rng.chance(0.55 + p.a.regate / 240)) {
          const side = rng.chance(0.5) ? 1 : -1;
          const sx = act.dx - act.dz * 0.75 * side, sz = act.dz + act.dx * 0.75 * side;
          Act.skillMove(m, p, sx, sz);
        } else if (act.sprint && p.a.ritmo >= 80 && p.stamina > 0.45 && p.knockOnT <= 0 && Math.abs(p.u) < (m.isFutsal ? FUTSAL_PITCH.HL - 7 : HL - 16) && rng.chance(0.06)) {
          Act.knockOn(m, p, act.dx, act.dz);
        } else if (act.feint && p.cooldownFeint <= 0 && rng.chance(0.35 + p.a.regate / 300)) {
          const side = rng.chance(0.5) ? 1 : -1;
          const sx = act.dx - act.dz * 0.7 * side, sz = act.dz + act.dx * 0.7 * side;
          if (p.a.regate >= 78 && rng.chance(0.42)) Act.skillMove(m, p, sx, sz);
          else Act.feint(m, p, sx, sz);
        }
    }
  }
  it.mx = ai.dribX; it.mz = ai.dribZ;
  it.speed = 1;
  it.sprint = ai.dribSprint && p.stamina > 0.26;
  it.face = null;
}

/** Defensor que acosa al poseedor. idx 0 = primer hombre, 1 = ayuda. */
export function pressAI(m, p, tai, dt, idx) {
  const ball = m.ball, c = ball.owner;
  const it = p.intent, prof = p.team.profile, rng = m.rng;
  const dir = p.team.dir;
  if (!c) return false;
  const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
  const gx = -F.HL * dir;
  const d = Math.hypot(c.x - p.x, c.z - p.z);
  let gdx = gx - c.x, gdz = -c.z;
  const gl = Math.hypot(gdx, gdz) || 1;
  gdx /= gl; gdz /= gl;
  let tx, tz, sprint = false;
  if (idx === 0) {
    if (!tai.engage && d < (m.isFutsal ? 6 : 9)) {
      // Fuera de la zona de presión: temporiza a distancia
      tx = c.x + gdx * (m.isFutsal ? 3.5 : 5.5); tz = c.z + gdz * (m.isFutsal ? 3.5 : 5.5);
    } else {
      const lead = clamp(d / 10, 0, 0.42);
      const off = d > 4 ? (m.isFutsal ? 1.45 : 1.85) : 1.15;
      tx = c.x + c.vx * lead + gdx * off;
      tz = c.z + c.vz * lead + gdz * off;
      sprint = d > (m.isFutsal ? 2.8 : 3.8);
      if (p.cooldownTackle <= 0 && p.state === 'free') {
        const box = inOwnBox(p, m);
        const carrierGoalDist = Math.hypot(gx - c.x, c.z);
        if (c.state === 'kick' && carrierGoalDist < (m.isFutsal ? 15 : 24) && d < 2.6) {
          const shotBlockRate = prof.tackleRate * (box ? 0.65 : 0.85) * (p.team.isUser ? 0.8 : 1);
          if (rng.next() < shotBlockRate * dt) {
            Act.startTackle(m, p, d > 1.75 && !box, 0, 0, { shotBlock: true });
          }
        } else if (d < 1.55) {
          const exposed = c.speed > 6.5 ? 0.55 : 0;
          let rate = prof.tackleRate * (0.85 + exposed) * (box ? 0.55 : 1);
          if (p.team.isUser) rate *= 0.65; // los compañeros del usuario entran con más prudencia
          if (rng.next() < rate * dt) Act.startTackle(m, p, false);
        } else if (d < 3.1 && !box) {
          // Entrada deslizante si el rival se escapa
          const away = (c.vx * (c.x - p.x) + c.vz * (c.z - p.z)) / (d || 1);
          if (away > 6.0 && rng.next() < 0.22 * prof.tackleRate * dt) Act.startTackle(m, p, true);
        }
      }
    }
  } else {
    // Segundo hombre: tapa la mejor línea de pase o cierra por dentro
    let recv = null, rs = 1e9;
    if (prof.laneBlock) {
      for (const t of c.team.players) {
        if (t === c || t.isGK) continue;
        const dd = Math.hypot(t.x - c.x, t.z - c.z);
        if (dd > (m.isFutsal ? 18 : 26)) continue;
        const threat = Math.hypot(t.x - gx, t.z) + dd * 0.3;
        if (threat < rs) { rs = threat; recv = t; }
      }
    }
    if (recv) {
      tx = c.x + (recv.x - c.x) * 0.42; tz = c.z + (recv.z - c.z) * 0.42;
    } else {
      tx = c.x + gdx * (m.isFutsal ? 3.2 : 4.5); tz = c.z + gdz * (m.isFutsal ? 3.2 : 4.5) + (p.z > c.z ? 1.4 : -1.4);
    }
    sprint = Math.hypot(tx - p.x, tz - p.z) > (m.isFutsal ? 3.8 : 5);
  }
  if (m.isFutsal) {
    tx = clamp(tx, -F.HL + 1.8, F.HL - 1.8);
    tz = clamp(tz, -F.HW + 1.6, F.HW - 1.6);
  }
  const dx = tx - p.x, dz = tz - p.z;
  const dd = Math.hypot(dx, dz);
  if (dd > 0.25) {
    it.mx = dx / dd; it.mz = dz / dd;
    it.speed = clamp(dd / 1.6, 0.3, 1);
  } else {
    it.mx = 0; it.mz = 0; it.speed = 0;
  }
  it.sprint = sprint && p.stamina > 0.15;
  it.face = d < 8 ? Math.atan2(ball.z - p.z, ball.x - p.x) : null;
  return true;
}

/** ¿Hay línea de pase limpia entre a y b? (para apoyos) */
export function laneOpen(team, ax, az, bx, bz) {
  const opp = team.opponent.players;
  let min = 9;
  for (let i = 0; i < opp.length; i++) {
    const r = pointSeg(opp[i].x, opp[i].z, ax, az, bx, bz);
    if (r.t > 0.05 && r.t < 0.97 && r.d < min) min = r.d;
  }
  return clamp(min / 4, 0, 1);
}
