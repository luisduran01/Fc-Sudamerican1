// IA individual: qué hace el jugador con balón (pasar, tirar, regatear, centrar,
// despejar) y cómo defiende al poseedor (acosar, temporizar, entrar).

import { clamp, pointSeg, angDiff } from '../core/MathUtils.js';
import { PITCH, FUTSAL_PITCH } from '../core/Config.js';
import { LINE_OF } from '../data/TeamsData.js';
import * as Act from './Actions.js';
import { evalPitchXt, evalDribbleEvasionConeArr, evalCounterAttackTriggerArr, evalCrowdMomentumWaveArr, evalPhysicsAiDecisionArr } from './PhysicsBridge.js';
import { FIFA16_TUNING } from './FIFA16Gameplay.js';
import { getGameplayTuning, detectPlayStylesPlus } from './NextGenGameplay.js';

const { HL, HW, BOX_D, BOX_HW } = PITCH;
const _oppBuf4 = new Float64Array(48);
const _dribOut = new Float64Array(4);
const _caOut = new Float64Array(3);
const _momAiOut = new Float64Array(3);
const _physAiOut = new Float64Array(4);

function roleGroup(role) {
  const r = String(role || '').toUpperCase();
  if (r === 'GK' || r === 'POR') return 'GK';
  if (r === 'LB' || r === 'RB' || r === 'LWB' || r === 'RWB') return 'FB';
  if (r === 'CB' || r === 'SW' || LINE_OF[r] === 'DEF') return 'DEF';
  if (r === 'LW' || r === 'RW' || r === 'LM' || r === 'RM') return 'WING';
  if (r === 'ST' || r === 'CF' || r === 'LS' || r === 'RS' || LINE_OF[r] === 'FWD') return 'FWD';
  return 'MID';
}

/** Valor posicional contextual según rol y fase de juego ('build' | 'transition' | 'attack'). */
export function fieldValue(u, v, isFutsal = false, ctx = null) {
  const phase = ctx?.phase || 'attack';
  const rGrp = ctx?.role ? roleGroup(ctx.role) : null;
  if (isFutsal) {
    const F = FUTSAL_PITCH;
    const prog = clamp((u + F.HL) / (2 * F.HL), 0, 1);
    const center = 1 - clamp(Math.abs(v) / F.HW, 0, 1);
    const wideBonus = rGrp === 'WING' || rGrp === 'FB' ? 0.10 * prog * (1 - center) : 0;
    const phaseProgW = phase === 'transition' ? 0.64 : phase === 'build' ? 0.48 : 0.56;
    let val = phaseProgW * Math.pow(prog, 1.25) + 0.28 * prog * center + wideBonus;
    if (u > F.HL - 12 && Math.abs(v) < 6.2) val += rGrp === 'FWD' ? 0.26 : 0.20;
    if (Math.abs(u) > F.HL - 4.8 && Math.abs(v) > F.HW - 4.2) val -= 0.30;
    return val;
  }
  const prog = clamp((u + HL) / (2 * HL), 0, 1);
  const absVNorm = clamp(Math.abs(v) / HW, 0, 1);
  const xt = evalPitchXt(u, v);
  // Pesos diferenciados por fase
  let wProg = 0.46, wCenter = 0.18, wXt = 2.15, wWide = 0;
  if (phase === 'build') {
    wProg = 0.36; wCenter = 0.24; wXt = 1.55;
  } else if (phase === 'transition') {
    wProg = 0.58; wCenter = 0.14; wXt = 2.45;
  }
  // Pesos diferenciados por rol táctico
  if (rGrp === 'DEF') {
    wProg *= 0.86; wCenter += 0.08; wXt *= 0.82;
  } else if (rGrp === 'FB') {
    wWide = 0.14 * prog * (absVNorm > 0.42 ? 1 : 0.25);
    wCenter *= 0.65;
  } else if (rGrp === 'WING') {
    wWide = 0.16 * prog * (absVNorm > 0.36 ? 1 : 0.35);
    wXt *= 1.08;
  } else if (rGrp === 'FWD') {
    wProg *= 1.08; wCenter += 0.08; wXt *= 1.22;
  }
  let val = wProg * Math.pow(prog, 1.4) + wCenter * prog * (1 - absVNorm * 0.6) + xt * wXt + wWide;
  if (u > HL - 18 && Math.abs(v) < 13) val += rGrp === 'FWD' ? 0.18 : 0.12;
  if (rGrp === 'DEF' && u < -HL + 18 && absVNorm < 0.38) val -= 0.05; // evita riesgo central atrás
  return val;
}

/** Ruido de decisión contextual según marcador, minuto, momentum y temple (clutch/choke). */
function decisionNoiseFor(m, p, press) {
  const base = p.team?.profile?.decisionNoise ?? 0.08;
  const oppTeam = p.team?.opponent;
  const diff = oppTeam ? (p.team.score - oppTeam.score) : 0;
  const hl = m.currentHalfLen ? m.currentHalfLen() : (m.halfLen || 300);
  const timeNorm = clamp(((m.half - 1) * 0.5) + ((m.time || 0) / Math.max(1, hl)) * 0.5, 0, 1);
  const momRaw = m.momentum || 0;
  // Consulta la onda de momentum del estadio para el equipo actual
  const homeDiff = (m.teams?.[0]?.score ?? 0) - (m.teams?.[1]?.score ?? 0);
  evalCrowdMomentumWaveArr(momRaw, 0, 0.08, timeNorm, homeDiff, 0.016, _momAiOut);
  const sideSign = p.team?.side === 0 ? 1 : -1;
  const momForMe = _momAiOut[0] * sideSign; // >0 a favor, <0 en contra
  const closeLate = Math.abs(diff) <= 1 ? (0.45 + timeNorm * 0.85) : 0.15;
  const trailStress = diff < 0 ? clamp(Math.abs(diff) * 0.18 + timeNorm * 0.22, 0, 0.45) : 0;
  const clutchAttr = clamp(((p.a?.compostura ?? p.a?.pase ?? 72) - 55) / 42, 0, 1);
  const composureLive = clamp(p._composure ?? 0.82, 0.35, 1);
  // Jugadores de alto carácter reducen su ruido bajo presión; los de baja compostura se desestabilizan
  const characterMul = 1.28 - (clutchAttr * 0.38 + composureLive * 0.24);
  const momentumMul = clamp(1 - momForMe * 0.16, 0.82, 1.24);
  const pressureMul = 1 + clamp(press, 0, 1.5) * 0.22 + closeLate * 0.22 + trailStress;
  return clamp(base * pressureMul * momentumMul * characterMul, base * 0.42, base * 2.15);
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
  const prevAng = p.ai?.dribAng;
  const hasPrev = Number.isFinite(prevAng);
  let best = { score: -9, dx: coneDx, dz: coneDz, ang: base, space: 0, cos: 1, feintUrgency, mode: 'orient' };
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
    // Memoria de intención / histéresis para evitar zig-zag cuando dos ángulos empatan
    const persist = hasPrev ? Math.max(0, Math.cos(a - prevAng)) * 0.048 : 0;
    const score = space * 0.032 + c * 0.10 + coneAlign * (m.isFutsal ? 0.11 : 0.08) + persist - wallPen;
    if (score > best.score) best = { score, dx, dz, ang: a, space, cos: c, feintUrgency, mode: 'orient' };
  }
  // Diferencia explícita entre regate de ruptura (arranque largo), conducción orientada y control pegado
  if ((best.space > (m.isFutsal ? 4.2 : 6.8) && press < 0.58 && best.cos > 0.32 && p.stamina > 0.32)) {
    best.mode = 'burst';
  } else if (press >= 0.65 || best.space < (m.isFutsal ? 2.4 : 3.6)) {
    best.mode = 'tight';
  } else {
    best.mode = 'orient';
  }
  if (p.ai) {
    p.ai.dribAng = best.ang;
    p.ai.dribMode = best.mode;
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
  // Fase de juego actual para ponderar el valor espacial según rol táctico
  let atkAhead = 0, defBehind = 0;
  for (const t of team.players) if (!t.isGK && t.u > u + (isF ? 2.5 : 4)) atkAhead++;
  for (const o of team.opponent.players) if (!o.isGK && o.u < -u + 2) defBehind++;
  evalCounterAttackTriggerArr(p.x, p.z, dir, atkAhead, defBehind, p.speed, Math.max(2, 16 - press * 8), tac.tempo, _caOut);
  const counterBoost = _caOut[0] > 0.55 ? _caOut[1] : 0;
  const phase = counterBoost > 0.35 ? 'transition' : (u < -F.HL * 0.18 ? 'build' : 'attack');
  const myCtx = { role: p.role, phase };
  const myVal = fieldValue(u, v, isF, myCtx);
  const ctxNoise = decisionNoiseFor(m, p, press);

  let best = null, bestScore = -1e9;
  const consider = (score, act) => {
    score += rng.gauss() * ctxNoise;
    if (score > bestScore) { bestScore = score; best = act; }
  };

  const physRollDrag = isF ? 0.84 : (m.ball?.turfRollDragMul || 1.0);
  const physWet = isF ? 0 : (m.ball?.wetness || (m.currentWeather === 'lluvia' ? 0.85 : 0.14));
  const myKickStab = p.bio ? p.bio.kickStability : 0.85;
  const myComMargin = p.bio ? p.bio.comMargin : 0.90;

  // Tiro
  const maxShotDist = isF ? 21 : 33;
  if (dGoal < maxShotDist) {
    const q = Act.shotQuality(m, p);
    const mp = Act.matchPressure(m, p);
    evalPhysicsAiDecisionArr(dGoal, 22, physRollDrag, myKickStab, myComMargin, 0.5, 0.8, dGoal / 22, 1.0, physWet, _physAiOut);
    let s = q.xg * 3.2 - (isF ? 0.10 : 0.15) + (dGoal < (isF ? 11.5 : 11) ? 0.35 : 0) - (dGoal > (isF ? 16 : 24) ? 0.25 : 0) - mp.nerv * 0.22 + _physAiOut[1] * 0.65;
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
    const opps = team.opponent.players;
    let nearOppD = 99, nearOppTurnCap = 1.0;
    for (let k = 0; k < opps.length; k++) {
      const o = opps[k];
      if (o.isGK || o.sentOff) continue;
      const od = Math.hypot(o.x - t.x, o.z - t.z);
      if (od < nearOppD) {
        nearOppD = od;
        nearOppTurnCap = o.bio ? o.bio.turnCap : 1.0;
      }
    }
    const open = Math.min(nearOppD, isF ? 4.8 : 7) / (isF ? 4.8 : 7);
    const gain = fieldValue(tu, tv, isF, { role: t.role, phase }) - myVal;
    const estPassSpd = isF ? 17 : 18.5;
    const flightT = d / estPassSpd;
    const defTime = nearOppD / 6.5;
    evalPhysicsAiDecisionArr(
      d, estPassSpd, physRollDrag, myKickStab, myComMargin,
      t.bio ? t.bio.brakeDist : 0.6, defTime, flightT,
      nearOppTurnCap, physWet, _physAiOut,
    );
    const physFeasMod = (_physAiOut[0] - 0.85) * 0.32 - _physAiOut[2] * 0.14;
    let s = 0.42 + gain * 1.6 * tempoK + open * 0.24 - lr * 0.95 - (d > (isF ? 18 : 30) ? 0.12 : 0) + press * 0.28 * (1 - lr) + physFeasMod;
    if (gain > 0.03 && lr < 0.24 && open > 0.42) s += 0.10;
    // Pase atrás peligroso (cutback) desde cerca de la línea de fondo
    if (u > F.HL - (isF ? 9 : 16) && Math.abs(v) > (isF ? 4.5 : 8) && tu > F.HL - (isF ? 11.5 : 20) && Math.abs(tv) < (isF ? 5.5 : 9.5) && open > 0.3 && lr < 0.45) {
      s += 0.32;
    }
    if (t.isGK) s -= (isF && team.powerPlay) ? -0.18 : (0.25 + (press < 0.5 ? 0.4 : 0));
    // Pívot de espaldas a portería en fútbol sala: prioriza pared rápida con el ala/cierre que llega de cara
    const toGoalAngP = Math.atan2(-p.z, F.HL * dir - p.x);
    const pivotHold = isF && (p.ai?.isPivot || p.role === 'ST' || p.role === 'CF') && u > 4 && Math.abs(angDiff(p.facing || 0, toGoalAngP)) > 1.55;
    if (pivotHold && t.u < u + 1.5 && t.u > u - 14 && lr < 0.42 && open > 0.25) {
      s += 0.34;
    }
    if (tu - u < (isF ? -3.5 : -5)) s -= 0.06 * tac.tempo;
    if (p.ai.from === t && p.ai.holdT < (isF ? 1.2 : 2)) s -= 0.18;
    // Offside activo vs pasivo: solo penaliza al receptor objetivo si está adelantado y va hacia el balón
    const offsidePos = !isF && tu > tai.offsideU + 0.2 && tu > u;
    const retreating = (t.vx * dir) < -1.2;
    const offside = offsidePos && !retreating;
    if (offside) s -= prof.offsideDiscipline;
    else if (offsidePos && retreating) s -= prof.offsideDiscipline * 0.35;
    consider(s, { type: 'pass', t, pivotWall: pivotHold, weightMul: _physAiOut[3] });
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
        const pg = fieldValue(pu, pv, isF, { role: t.role, phase }) - myVal;
        const run = t.ai.runMode === 'run' ? 0.12 : 0;
        consider(0.44 + Math.min(plan.adv, 1.2) * 0.3 + pg * 1.5 * tempoK - plr * 0.75 + run + counterBoost * 0.18, { type: 'through', plan });
      }
    }
  }

  // Centro con modelado de timing de llegada (compañero vs defensor vs vuelo del balón)
  if (!isF && u > HL - 24 && Math.abs(v) > 13) {
    let n = 0;
    for (let i = 0; i < mates.length; i++) {
      const t = mates[i];
      if (t !== p && !t.isGK && t.u > HL - 22 && Math.abs(t.v) < 15) n++;
    }
    if (n > 0) {
      const side = v > 0 ? 1 : -1;
      let zone = 'spot', zs = -9;
      const zones = { near: [HL - 6, side * 3.4], spot: [HL - 11, 0], far: [HL - 6.5, -side * 4.8] };
      const opps = team.opponent.players;
      for (const k in zones) {
        const zx = zones[k][0] * dir, zz = zones[k][1] * dir;
        const dCross = Math.hypot(zx - p.x, zz - p.z);
        const tBall = clamp(dCross / (k === 'near' ? 19.5 : k === 'far' ? 16.5 : 18.0), 0.45, 1.65);
        let bestMateT = 9.9, bestMateLead = 0;
        for (const t of mates) {
          if (t === p || t.isGK) continue;
          const mx = t.x + (t.vx || 0) * tBall * 0.65;
          const mz = t.z + (t.vz || 0) * tBall * 0.65;
          const spM = Math.max(4.5, t.topSpeed ? t.topSpeed() * 0.92 : 6.8);
          const tMate = Math.hypot(mx - zx, mz - zz) / spM;
          const matchErr = Math.abs(tMate - tBall);
          if (tMate + matchErr * 0.35 < bestMateT) {
            bestMateT = tMate + matchErr * 0.35;
            bestMateLead = Math.hypot(t.vx || 0, t.vz || 0) * 0.04;
          }
        }
        let bestDefT = 9.9;
        for (const o of opps) {
          if (o.isGK) continue;
          const ox = o.x + (o.vx || 0) * tBall * 0.55;
          const oz = o.z + (o.vz || 0) * tBall * 0.55;
          const spD = Math.max(4.2, o.topSpeed ? o.topSpeed() * 0.9 : 6.5);
          const tDef = Math.hypot(ox - zx, oz - zz) / spD;
          if (tDef < bestDefT) bestDefT = tDef;
        }
        const arrivalAdv = clamp(bestDefT - bestMateT, -1.2, 1.2);
        const sc = arrivalAdv * 0.85 - Math.abs(bestMateT - tBall) * 0.48 + bestMateLead + (bestMateT < tBall + 0.55 ? 0.35 : -0.45);
        if (sc > zs) { zs = sc; zone = k; }
      }
      if (zs > -0.55) {
        consider(0.46 + n * 0.13 + clamp(zs, -0.4, 0.8) * 0.25 + (u > HL - 12 ? 0.14 : 0) - press * 0.1, { type: 'cross', zone });
      }
    }
  }

  // Despeje bajo presión cerca de la propia área
  if (u < -F.HL + (isF ? 9.5 : 28) && press > (isF ? 0.72 : 0.6)) consider(0.3 + press * 0.28, { type: 'clear' });

  // Conducción / regate diferenciando explícitamente 'burst', 'orient' y 'tight'
  const dr = bestDribble(m, p, press);
  let ds = 0.38 + dr.space * 0.03 + (p.a.regate - 75) * 0.004 + dr.cos * 0.1 - press * 0.18 - tac.tempo * 0.06 + counterBoost * 0.08;
  if (u < -F.HL + (isF ? 10 : 30)) ds -= 0.1;
  consider(ds, {
    type: 'dribble',
    dx: dr.dx,
    dz: dr.dz,
    mode: dr.mode,
    sprint: dr.mode === 'burst' || ((dr.space > (isF ? 4.5 : 7) || counterBoost > 0.45) && dr.cos > 0.3 && p.stamina > 0.28),
    feint: dr.mode === 'tight' && (press > 0.65 || (dr.feintUrgency || 0) > 0.56) && dr.space > (isF ? 1.8 : 2.6),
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
        const pow = clamp(0.18 + dPass / (m.isFutsal ? 34 : 46), 0.18, 0.72);
        const driven = dPass > (m.isFutsal ? 8.5 : 14.5) && p.a.pase >= 72 && Act.laneRisk(p.team, p.x, p.z, act.t.x, act.t.z, m.isFutsal ? 15 : 17) > 0.20;
        const oneTwo = !!act.pivotWall || (p.u > (m.isFutsal ? 2 : -10) && prof.vision > 0.72 && act.t.u > p.u - 3 && rng.chance(m.isFutsal ? 0.36 : 0.24));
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
      default: {
        ai.dribX = act.dx;
        ai.dribZ = act.dz;
        ai.dribMode = act.mode || 'orient';
        ai.dribSprint = ai.dribMode === 'burst' || (act.sprint && ai.dribMode !== 'tight');
        const isPivotBack = m.isFutsal && (p.ai?.isPivot || p.role === 'ST' || p.role === 'CF') && p.u > 4
          && Math.abs(angDiff(p.facing || 0, Math.atan2(-p.z, FUTSAL_PITCH.HL * p.team.dir - p.x))) > 1.5;
        if (ai.dribMode === 'tight' || (isPivotBack && press > 0.42)) {
          p.softTouchT = Math.max(p.softTouchT || 0, 0.28);
          p.shielding = (press > 0.78 || isPivotBack) && p.a.fuerza >= 64;
        } else {
          p.shielding = false;
        }
        if (m.isFutsal && p.cooldownFeint <= 0 && rng.chance(isPivotBack ? 0.72 : (0.55 + p.a.regate / 240))) {
          const side = rng.chance(0.5) ? 1 : -1;
          const sx = act.dx - act.dz * 0.75 * side, sz = act.dz + act.dx * 0.75 * side;
          Act.skillMove(m, p, sx, sz, isPivotBack ? { mod: 'shield' } : {});
        } else if (ai.dribMode === 'burst' && p.a.ritmo >= 76 && p.stamina > 0.38 && p.knockOnT <= 0 && Math.abs(p.u) < (m.isFutsal ? FUTSAL_PITCH.HL - 7 : HL - 16) && rng.chance(0.24)) {
          // Regate de ruptura: primer toque largo para arrancar
          Act.knockOn(m, p, act.dx, act.dz);
        } else if (act.feint && p.cooldownFeint <= 0 && rng.chance(0.38 + p.a.regate / 280)) {
          const side = rng.chance(0.5) ? 1 : -1;
          const sx = act.dx - act.dz * 0.7 * side, sz = act.dz + act.dx * 0.7 * side;
          if (p.a.regate >= 78 && rng.chance(0.42)) Act.skillMove(m, p, sx, sz);
          else Act.feint(m, p, sx, sz);
        }
      }
    }
  }
  it.mx = ai.dribX; it.mz = ai.dribZ;
  it.speed = ai.dribMode === 'tight' ? 0.72 : 1;
  it.sprint = ai.dribSprint && ai.dribMode !== 'tight' && p.stamina > 0.26;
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
        // Ángulo de aproximación del defensor relativo al avance/orientación del atacante
        const cDirX = c.speed > 0.8 ? c.vx / c.speed : Math.cos(c.facing || 0);
        const cDirZ = c.speed > 0.8 ? c.vz / c.speed : Math.sin(c.facing || 0);
        const defToCarX = (c.x - p.x) / (d || 1);
        const defToCarZ = (c.z - p.z) / (d || 1);
        // align > 0.45 => entrando por detrás; align < -0.35 => frontal limpio; intermedio => lateral
        const align = defToCarX * cDirX + defToCarZ * cDirZ;
        const fromBehind = align > 0.45;
        const cleanFront = align < -0.25;
        const angleFactor = fromBehind ? (box ? 0.16 : 0.34) : (cleanFront ? 1.24 : 0.96);
        if (c.state === 'kick' && carrierGoalDist < (m.isFutsal ? 15 : 24) && d < 2.6) {
          const shotBlockRate = prof.tackleRate * (box ? 0.65 : 0.85) * (p.team.isUser ? 0.8 : 1) * (fromBehind ? 0.45 : 1.05);
          if (rng.next() < shotBlockRate * dt) {
            Act.startTackle(m, p, d > 1.75 && !box, 0, 0, { shotBlock: true });
          }
        } else if (d < 1.55) {
          const exposed = c.speed > 6.5 ? 0.55 : 0;
          let rate = prof.tackleRate * (0.85 + exposed) * (box ? 0.55 : 1) * angleFactor;
          if (p.team.isUser) rate *= 0.65;
          if (rng.next() < rate * dt) Act.startTackle(m, p, false);
        } else if (d < 3.1 && !box && !fromBehind) {
          // Entrada deslizante solo cuando hay ángulo lateral/frontal razonable (evita barridas ciegas por detrás)
          const away = (c.vx * (c.x - p.x) + c.vz * (c.z - p.z)) / (d || 1);
          if (away > 5.4 && rng.next() < 0.24 * prof.tackleRate * angleFactor * dt) Act.startTackle(m, p, true);
        }
      }
    }
  } else {
    // Segundo hombre: triángulo de cobertura real + rotación según cercanía y las 2 amenazas principales
    let threat1 = null, threat2 = null, s1 = 1e9, s2 = 1e9;
    if (prof.laneBlock) {
      for (const t of c.team.players) {
        if (t === c || t.isGK) continue;
        const dd = Math.hypot(t.x - c.x, t.z - c.z);
        if (dd > (m.isFutsal ? 18 : 26)) continue;
        // Ponderación dinámica: peligro a portería + cercanía al balón + si se acerca a recibir
        const closing = ((c.x - t.x) * (t.vx || 0) + (c.z - t.z) * (t.vz || 0)) / (dd || 1);
        const threat = Math.hypot(t.x - gx, t.z) + dd * 0.32 - Math.max(0, closing) * 1.4;
        if (threat < s1) { s2 = s1; threat2 = threat1; s1 = threat; threat1 = t; }
        else if (threat < s2) { s2 = threat; threat2 = t; }
      }
    }
    const coverPt = (c.x + gdx * (m.isFutsal ? 3.2 : 4.8));
    const coverPz = (c.z + gdz * (m.isFutsal ? 3.2 : 4.8));
    // Punto medio del triángulo entre cobertura al poseedor y la amenaza más peligrosa (o rotación a la 2.ª)
    let recv = threat1;
    if (threat1 && threat2) {
      const d1 = Math.hypot(threat1.x - p.x, threat1.z - p.z);
      const d2 = Math.hypot(threat2.x - p.x, threat2.z - p.z);
      const dCarrier = Math.hypot(c.x - threat1.x, c.z - threat1.z);
      // Si el segundo hombre está mucho más cerca de la segunda amenaza o la primera está lejos de recibir, rota
      if (d2 + 2.5 < d1 || dCarrier > 18) recv = threat2;
    }
    if (recv) {
      const lx = c.x + (recv.x - c.x) * 0.44;
      const lz = c.z + (recv.z - c.z) * 0.44;
      // Triángulo real: mezcla la línea de pase con la bisectriz defensiva hacia portería
      const triW = threat2 ? 0.62 : 0.72;
      tx = lx * triW + coverPt * (1 - triW);
      tz = lz * triW + coverPz * (1 - triW);
    } else {
      tx = coverPt + (p.z > c.z ? 1.4 : -1.4);
      tz = coverPz + (p.x > c.x ? -0.9 : 0.9);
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

/** ¿Hay línea de pase limpia entre a y b considerando conos de interceptación con velocidad? */
export function laneOpen(team, ax, az, bx, bz, ballSpeed = 15) {
  const opp = team.opponent.players;
  const segX = bx - ax, segZ = bz - az;
  const len = Math.hypot(segX, segZ) || 1;
  const safeSp = Math.max(4, ballSpeed);
  let min = 9;
  for (let i = 0; i < opp.length; i++) {
    const o = opp[i];
    const r = pointSeg(o.x, o.z, ax, az, bx, bz);
    if (r.t > 0.05 && r.t < 0.97) {
      if (r.d < min) min = r.d;
      const tb = Math.max(0, (r.t * len) / safeSp - 0.14);
      const px = o.x + (o.vx || 0) * tb;
      const pz = o.z + (o.vz || 0) * tb;
      const rp = pointSeg(px, pz, ax, az, bx, bz);
      if (rp.t > 0.05 && rp.t < 0.97 && rp.d < min) min = rp.d;
    }
  }
  return clamp(min / 4, 0, 1);
}
