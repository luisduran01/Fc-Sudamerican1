// IA colectiva: forma del equipo según formación y táctica, reparto de roles
// (quién va al balón, quién presiona, quién marca, quién apoya, quién se
// desmarca) y movimiento sin balón de cada jugador.

import { clamp, lerp, smoothstep } from '../core/MathUtils.js';
import { PITCH, FUTSAL_PITCH } from '../core/Config.js';
import { LINE_OF } from '../data/TeamsData.js';
import { carrierAI, pressAI } from './PlayerAI.js';
import { nearestOpponentDist } from './Actions.js';
import {
  computeZonalTacticalOverlay,
  computeMicroSupportRole,
  computeModernCounterPressWindow,
  evaluateAdaptiveCoachPlan,
  tryAdaptiveCoachSubstitution,
} from './TacticalAI.js';
import { evaluateHumanError, ensureRealismState } from './MatchController.js';
import { computeFIFA16InterceptionTarget } from './FIFA16Gameplay.js';
import { evaluateFCIQRoleBias, computeSupportTriangleOffset, ensureNextGenStats } from './NextGenGameplay.js';
import {
  evalPressingTrapArr,
  scoreSupportRunsArr,
  evalOffsideTrapTimingArr,
  evalCounterAttackTriggerArr,
  solveDefensiveCompactnessArr,
  evalManMarkingShadowArr,
  evalStaminaRecoveryBudgetArr,
  evalTacticalTempoShiftArr,
} from './PhysicsBridge.js';

const { HL, HW } = PITCH;
const FULLBACKS = new Set(['LB', 'RB', 'LWB', 'RWB']);
const HI = { x: 0, z: 0, t: 0 };
const _trapOut = new Float64Array(4);
const _supOppBuf = new Float64Array(24);
const _supOut = new Float64Array(4);
const _offOut = new Float64Array(3);
const _caTeamOut = new Float64Array(3);
const _compOut = new Float64Array(3);
const _markOut = new Float64Array(3);
const _stamOut = new Float64Array(3);
const _tempoOut = new Float64Array(4);

/** Primer punto de la trayectoria prevista al que el jugador llega antes que el balón. */
export function interceptTime(p, pred, out, maxY = 2.0) {
  const sp = p.topSpeed() * 0.92;
  const n = pred.n;
  for (let i = 0; i < n; i++) {
    if (pred.y[i] > maxY) continue;
    const d = Math.hypot(p.x - pred.x[i], p.z - pred.z[i]);
    const t = i * pred.dt;
    if ((d - 0.6) / sp + 0.12 <= t || (i === 0 && d < 0.7)) {
      out.x = pred.x[i]; out.z = pred.z[i]; out.t = t;
      return t;
    }
  }
  const j = n - 1;
  out.x = pred.x[j]; out.z = pred.z[j];
  out.t = Math.max(j * pred.dt, Math.hypot(p.x - out.x, p.z - out.z) / sp);
  return out.t;
}

export class TeamAI {
  constructor(team, match) {
    this.team = team;
    this.m = match;
    this.attackness = 0.5;   // 0 = replegado, 1 = desplegado en ataque
    this.lostT = 99;
    this.wonT = 99;
    this.lastPoss = null;
    this.chaser = null;
    this.second = null;
    this.pressers = [];
    this.engage = true;
    this.sorted = [];
    this.offsideU = 0;
    this.ballU = 0; this.ballV = 0;
    this.defLine = -20; this.len = 30; this.wide = 0.7; this.vShift = 0;
    this.boxMode = false;
    this.teammatePress = false; // el usuario pide presión de un compañero
    this.offsideTrapT = 0;
    this.teamPressT = 0;
    this.trapCd = 6;
    this.dynTempo = team.tactics.tempo;
    this.dynLine = team.tactics.line;
    this.dynPress = team.tactics.pressing;
    this.sprintBudget = 1;
    this.pressCap = 1;
    this.counterBoost = 0;
  }

  update(dt) {
    const m = this.m, team = this.team, opp = team.opponent, ball = m.ball;
    if (this.offsideTrapT > 0) this.offsideTrapT = Math.max(0, this.offsideTrapT - dt);
    if (this.teamPressT > 0) this.teamPressT = Math.max(0, this.teamPressT - dt);
    if (this.trapCd > 0) this.trapCd = Math.max(0, this.trapCd - dt);
    const poss = m.possession;
    const mine = poss === team, theirs = poss === opp;
    if (poss !== this.lastPoss) {
      if (this.lastPoss === team && theirs) this.lostT = 0;
      if (mine && this.lastPoss !== team) {
        if (this.cpActive && this.lostT < 5.0 && !m.training && !m.isFutsal) {
          ensureRealismState(m).counterPressRecoveries++;
        }
        this.wonT = 0;
      }
      this.lastPoss = poss;
    }
    this.lostT += dt;
    this.wonT += dt;
    this.cpWindow = computeModernCounterPressWindow(this);
    this.cpActive = !!this.cpWindow.active;

    // Cambio dinámico de ritmo, altura y presión táctica + presupuesto energético (#47, #40)
    const hl = m.currentHalfLen ? m.currentHalfLen() : 300;
    const timeNorm = clamp(((m.half - 1) * 0.5) + (m.time / Math.max(1, hl)) * 0.5, 0, 1);
    const scoreDiff = team.score - opp.score;
    const ownRed = Math.max(0, 11 - team.players.length);
    const oppRed = Math.max(0, 11 - opp.players.length);
    const momSign = team.side === 0 ? (m.momentum || 0) : -(m.momentum || 0);
    evalTacticalTempoShiftArr(
      timeNorm, scoreDiff, ownRed, oppRed, momSign,
      team.tactics.tempo, team.tactics.line, team.tactics.pressing, _tempoOut,
    );
    const coach = evaluateAdaptiveCoachPlan(this);
    this.coachPlan = coach;
    const isAICoach = (!m.userTeam || m.userTeam !== team) && (!m.remoteTeam || m.remoteTeam !== team);
    if (isAICoach && coach.mode !== 'balanced') {
      const rs = ensureRealismState(m);
      if (this._lastCoachMode !== coach.mode) {
        this._lastCoachMode = coach.mode;
        rs.coachAdaptations.push({ side: team.side, team: team.short || team.name, label: coach.label, min: m.minute ? m.minute() : 0 });
        m.emit('coachAdapt', { side: team.side, teamName: team.short || team.name, label: coach.label, mode: coach.mode });
      }
      if (coach.wantsFreshWinger && (m.tick % 90 === 0)) {
        const subDone = tryAdaptiveCoachSubstitution(m, team, coach);
        if (subDone) rs.aiSubs++;
      }
    }
    this.dynTempo = clamp(_tempoOut[0] + (isAICoach ? coach.tempoShift : 0), 0.15, 0.98);
    this.dynLine = clamp(_tempoOut[1] + (isAICoach ? coach.lineShift : 0), 0.18, 0.95);
    this.dynPress = clamp(_tempoOut[2] + (isAICoach ? coach.pressShift : 0), 0.15, 0.98);

    let stamSum = 0, fatSum = 0, outCount = 0;
    for (const p of team.players) {
      if (p.isGK) continue;
      stamSum += p.stamina;
      fatSum += p.fatigue;
      outCount++;
    }
    const stamAvg = outCount ? stamSum / outCount : 1;
    const fatAvg = outCount ? fatSum / outCount : 0;
    evalStaminaRecoveryBudgetArr(
      stamAvg, fatAvg, timeNorm, scoreDiff, stamAvg,
      this.dynPress, mine ? 1 : 0, (this.wonT < 4 || this.lostT < 4) ? 1 : 0, _stamOut,
    );
    this.sprintBudget = _stamOut[0];
    this.pressCap = _stamOut[1];

    const target = mine ? 1 : theirs ? 0 : ball.x * team.dir > 0 ? 0.6 : 0.35;
    this.attackness += clamp(target - this.attackness, -dt * 1.6, dt * 1.6);
    this.computeShape();
    if (!mine && theirs && m.live && this.trapCd <= 0 && this.dynLine > 0.52 && this.dynPress > 0.48
      && ball.owner && ball.owner.team === opp && this.ballU > -18 && this.ballU < 12
      && (!m.userTeam || m.userTeam !== team)
      && (!m.remoteTeam || m.remoteTeam !== team)) {
      if ((this.offsideTrapSuggested && m.rng.next() < 0.85 * dt) || (ball.owner.speed < 3.6 && m.rng.next() < 0.22 * dt)) {
        this.offsideTrapT = 2.4;
        this.trapCd = 16;
      }
    }
    this.assignRoles(dt);
    const ps = team.players;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (p.isGK) continue;
      if ((p === m.controlled || p === m.remoteControlled) && !m.assist(p)) continue;
      this.steer(p, dt);
    }
  }

  computeShape() {
    const t = this.team, dir = t.dir, b = this.m.ball, tac = t.tactics;
    const lineVal = this.dynLine ?? tac.line;
    const pressVal = this.dynPress ?? tac.pressing;
    this.ballU = b.x * dir;
    this.ballV = b.z * dir;
    // Línea de fuera de juego para nuestros atacantes: penúltimo rival
    let a = -99, c = -99;
    const opp = t.opponent.players;
    let leadRunner = null, leadU = -99;
    for (let i = 0; i < opp.length; i++) {
      const u = opp[i].x * dir;
      if (u > a) { c = a; a = u; } else if (u > c) c = u;
      if (!opp[i].isGK && (-opp[i].x * dir) > leadU) {
        leadU = -opp[i].x * dir;
        leadRunner = opp[i];
      }
    }
    this.offsideU = Math.max(c, this.ballU, 0);
    const m = tac.mentality, A = this.attackness;
    const carrier = b.owner && b.owner.team === t.opponent ? b.owner : null;
    const counterpress = this.lostT < 4 && (pressVal > 0.45 || this.teamPressT > 0);
    let lineReact = 0;
    if (carrier) {
      const cPres = nearestOpponentDist(t.opponent, carrier.x, carrier.z);
      const facingAtk = carrier.dirX * (-dir);
      evalPressingTrapArr(
        cPres,
        facingAtk,
        carrier.speed,
        this.ballU,
        lineVal,
        pressVal,
        t.profile.pressers,
        counterpress ? 1 : 0,
        this.teamPressT > 0 ? 1 : 0,
        _trapOut,
      );
      lineReact = _trapOut[0];
      this.trapScore = _trapOut[1];
    } else {
      this.trapScore = 0;
    }
    // Ajuste fino del paso adelante (trampa del fuera de juego C++20 #22)
    evalOffsideTrapTimingArr(
      b.x, b.z, -dir, this.defLine * dir,
      leadRunner ? leadRunner.x : b.x, leadRunner ? leadRunner.z : b.z,
      leadRunner ? leadRunner.vx : 0, leadRunner ? leadRunner.vz : 0,
      carrier && carrier.state === 'kick' ? 1 : 0,
      carrier && leadRunner ? Math.hypot(leadRunner.x - carrier.x, leadRunner.z - carrier.z) : 14,
      lineVal, t.profile.marking || 0.7, _offOut,
    );
    this.offsideTrapSuggested = _offOut[1] > 0.5;
    const zonal = computeZonalTacticalOverlay(this);
    this.zonal = zonal;
    if (this.m.isFutsal) {
      const F = FUTSAL_PITCH;
      this.offsideU = F.HL;
      this.offsideTrapSuggested = false;
      const defA = clamp(this.ballU - 12 + m * 2.2 + lineVal * 3.5, -F.HL + 7.5, 4.5);
      const defD = clamp(this.ballU - 5.5 - (1 - lineVal) * 3.5 + m * 1.2 + lineReact * 0.35, -F.HL + 5.2, 2.5);
      this.defLine = lerp(defD, defA, A);
      this.len = lerp(11 + tac.depth * 3.5, 15 + tac.depth * 4.5, A);
      this.wide = lerp(0.46 + tac.width * 0.14, 0.56 + tac.width * 0.16, A);
      this.vShift = this.ballV * lerp(0.36, 0.16, A);
      this.engage = counterpress || this.teamPressT > 0 || this.ballU < -4 + pressVal * 22;
      this.counterpress = counterpress;
      return;
    }
    const midBlockDrop = (this.cpWindow && this.cpWindow.dropToMidBlock) ? -3.2 : 0;
    const defA = clamp(this.ballU - 30 + m * 3 + lineVal * 8 + zonal.lineDelta * 0.65, -38, 12 + lineVal * 12);
    const defD = clamp(this.ballU - 13 - (1 - lineVal) * 9 + m * 1.5 + lineReact + _offOut[0] * 0.5 + zonal.lineDelta * 0.45 + midBlockDrop, -46.5, 7 + lineVal * 10);
    this.defLine = lerp(defD, defA, A) + (this.offsideTrapT > 0 ? 8.5 : 0);
    this.len = lerp(25 + tac.depth * 9, 33 + tac.depth * 13, A) * (1 + m * 0.03);
    this.wide = lerp(0.48 + tac.width * 0.2, 0.7 + tac.width * 0.3, A) * zonal.widthScale;
    this.vShift = this.ballV * lerp(0.42, 0.12, A);
    // Zona a partir de la cual el equipo sale a morder (incluye presión tras pérdida 5s)
    this.engage = counterpress || this.cpActive || this.teamPressT > 0 || this.ballU < -15 + pressVal * 55 * zonal.pressScale;
    this.counterpress = counterpress || this.cpActive;
  }

  /** Posición base del jugador según formación, táctica y posición del balón. */
  anchor(p) {
    const s = p.slot, tac = this.team.tactics, ai = p.ai;
    const A = this.attackness, m = tac.mentality;
    const line = LINE_OF[p.role];
    if (this.m.isFutsal) {
      const F = FUTSAL_PITCH;
      // En fútbol sala se trabaja en coordenadas nativas de la cancha 48x28,
      // manteniendo forma compacta por carriles interiores lejos de las esquinas.
      let u = this.defLine + s.d * this.len;
      let v = s.w * F.HW * this.wide + this.vShift * (1 - Math.abs(s.w) * 0.25);
      if (A > 0.5) {
        const k = (A - 0.5) * 2;
        if (line === 'ATT') {
          ai.isPivot = true;
          // Pívot clásico de sala: fijado entre líneas cerca del área para recibir de espaldas y descargar pared
          u = Math.max(u, clamp(this.ballU + 6.5, 4.5, F.HL - 5.8));
          v = lerp(v, clamp(this.ballV * 0.22, -5.2, 5.2), 0.55 * k);
        } else {
          ai.isPivot = false;
        }
        if (line === 'MID') u = Math.max(u, this.ballU - 4.5 + s.d * 3.5);
        if (line === 'DEF') u = clamp(u + k * 2.5, -F.HL + 7.5, Math.min(3.5, this.ballU - 4.5));
        // Alas se mantienen abiertas a una distancia segura de las vallas
        if (Math.abs(s.w) > 0.35) v = lerp(v, Math.sign(s.w) * Math.min(F.HW - 3.6, 8.2), k * 0.35);
      } else {
        ai.isPivot = line === 'ATT';
        // Bloque defensivo compacto protegiendo el carril central frente al arco
        v *= 0.78;
        if (this.ballU < -F.HL + 12) {
          u = clamp(u, -F.HL + 5.0, -F.HL + 14.5);
          v = clamp(v, -6.2, 6.2);
        }
      }
      const noise = this.team.profile.anchorNoise * 0.35;
      if (noise > 0.05) {
        if (ai.nx === undefined) { ai.nx = 0; ai.nz = 0; ai.nT = 0; ai.ntx = 0; ai.ntz = 0; }
        ai.nT -= 1 / 60;
        if (ai.nT <= 0) {
          ai.nT = 2 + this.m.rng.next() * 2.5;
          ai.ntx = this.m.rng.gauss() * noise;
          ai.ntz = this.m.rng.gauss() * noise;
        }
        ai.nx += (ai.ntx - ai.nx) * 0.015;
        ai.nz += (ai.ntz - ai.nz) * 0.015;
        u += ai.nx; v += ai.nz;
      }
      ai.microTag = '';
      // Repulsión suave de las cuatro esquinas en la posición base
      if (Math.abs(u) > F.HL - 5.5 && Math.abs(v) > F.HW - 4.8) {
        u = Math.sign(u) * (F.HL - 5.5);
        v *= 0.68;
      }
      ai.au = clamp(u, -F.HL + 3.2, F.HL - 4.2);
      ai.av = clamp(v, -F.HW + 2.8, F.HW - 2.8);
      return;
    }
    let u = this.defLine + s.d * this.len;
    let v = s.w * HW * this.wide + this.vShift * (1 - Math.abs(s.w) * 0.3);
    if (A > 0.5) {
      const k = (A - 0.5) * 2;
      if (FULLBACKS.has(p.role)) {
        const same = Math.sign(s.w) === Math.sign(this.ballV) || Math.abs(this.ballV) < 8;
        const push = clamp(0.5 + m * 0.25, 0, 1) * (same ? 1 : 0.5) * smoothstep(-25, 10, this.ballU);
        u += push * 16 * k;
        v = lerp(v, s.w * HW * 0.9, k * 0.6);
      }
      if (line === 'ATT') u = Math.max(u, Math.min(this.offsideU - 1.5, this.ballU + 10));
      if (line === 'MID') u = Math.max(u, this.ballU - 16 + s.d * 10);
    }
    // Colocación imperfecta en dificultades bajas (deriva lenta)
    const noise = this.team.profile.anchorNoise;
    if (noise > 0.05) {
      if (ai.nx === undefined) { ai.nx = 0; ai.nz = 0; ai.nT = 0; ai.ntx = 0; ai.ntz = 0; }
      ai.nT -= 1 / 60;
      if (ai.nT <= 0) {
        ai.nT = 2 + this.m.rng.next() * 3;
        ai.ntx = this.m.rng.gauss() * noise;
        ai.ntz = this.m.rng.gauss() * noise;
      }
      ai.nx += (ai.ntx - ai.nx) * 0.01;
      ai.nz += (ai.ntz - ai.nz) * 0.01;
      u += ai.nx; v += ai.nz;
    }
    if (A < 0.6) {
      const b = this.m.ball;
      const dir = this.team.dir;
      solveDefensiveCompactnessArr(
        b.x, b.z, dir, u * dir, v * dir,
        this.defLine * dir, tac.width, clamp(0.65 + (1 - tac.width) * 0.4, 0.5, 1.15),
        0.72, _compOut,
      );
      const compW = clamp((0.6 - A) * 0.7, 0.1, 0.42);
      u = lerp(u, _compOut[0] * dir, compW);
      v = lerp(v, _compOut[1] * dir, compW);
    }
    const micro = computeMicroSupportRole(this, p);
    u += micro.du;
    v += micro.dv;
    if (this.coachPlan && this.coachPlan.doubleStriker && (p.role === 'CAM' || p.role === 'LW' || p.role === 'RW') && A > 0.45) {
      u += 8.5;
      v *= 0.65;
    }
    if (line === 'DEF' && A < 0.5 && this.m.tick % 120 === (p.index || 0) % 120) {
      const defSlip = evaluateHumanError(this.m, p, 'defLine', 0.35);
      if (defSlip.triggered) {
        u += defSlip.lineDrift;
      }
    }
    if (micro.tag === 'inverted_pivot' && (this.m.tick % 90 === 0) && !this.m.training) {
      ensureRealismState(this.m).invertedBuildUps++;
    } else if (micro.tag === 'half_space' && (this.m.tick % 90 === 0) && !this.m.training) {
      ensureRealismState(this.m).halfSpaceEntries++;
    }
    ai.microTag = micro.tag;
    ai.au = clamp(u, -HL + 4, HL - 3);
    ai.av = clamp(v, -HW + 1.5, HW - 1.5);
  }

  assignRoles(dt) {
    const m = this.m, ball = m.ball, team = this.team, prof = team.profile, tac = team.tactics;
    const ps = team.players;
    const owner = ball.owner;
    const pred = owner ? null : ball.predict(m.tick);
    const sorted = this.sorted;
    const oppSorted = m.ais[team.opponent.side].sorted;
    const oppBest = oppSorted.length ? oppSorted[0].ai.eta : 9;
    sorted.length = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i], ai = p.ai;
      this.anchor(p);
      ai.mark = null;
      ai.support = false;
      ai.boxSpot = null;
      if (owner) {
        ai.eta = Math.hypot(p.x - owner.x, p.z - owner.z) / p.topSpeed();
      } else {
        // Sin rivales cerca se espera a que el balón baje; si hay disputa, se va al salto
        ai.eta = interceptTime(p, pred, ai.icept, 1.25);
        if (oppBest < ai.eta + 0.4) {
          const hi = interceptTime(p, pred, HI, 2.0);
          if (hi < ai.eta) { ai.eta = hi; ai.icept.x = HI.x; ai.icept.z = HI.z; ai.icept.t = HI.t; }
        }
      }
      if (p.state !== 'free') ai.eta += 0.8;
      if (!p.isGK) sorted.push(p);
    }
    sorted.sort((a, b) => a.ai.eta - b.ai.eta);
    this.chaser = null;
    this.second = null;
    this.pressers.length = 0;
    const poss = m.possession;
    const userHere = (m.controlled && m.controlled.team === team) ? m.controlled
      : (m.remoteControlled && m.remoteControlled.team === team) ? m.remoteControlled : null;

    if (!m.live) {
      // Balón parado: nadie lo persigue, todos vuelven a su sitio
    } else if (!owner) {
      const pt = ball.passTarget;
      if (pt && pt.team === team && ps.includes(pt) && !pt.isGK) {
        this.chaser = pt;
        if (sorted[0] !== pt && sorted[0].ai.eta < pt.ai.eta - 0.6) this.chaser = sorted[0];
      } else if (pt && pt.team === team && pt.isGK) {
        this.chaser = null;
      } else {
        this.chaser = sorted[0] || null;
        if (poss !== team && sorted.length > 1 && sorted[1].ai.eta < sorted[0].ai.eta + 0.45) this.second = sorted[1];
      }
    } else if (owner.team !== team && !(owner.isGK && ball.held)) {
      const cPres = nearestOpponentDist(team.opponent, owner.x, owner.z);
      evalPressingTrapArr(
        cPres,
        owner.dirX * (-team.dir),
        owner.speed,
        this.ballU,
        tac.line,
        tac.pressing,
        prof.pressers,
        this.counterpress ? 1 : 0,
        this.teamPressT > 0 ? 1 : 0,
        _trapOut,
      );
      let n = _trapOut[2] | 0;
      if (this.cpActive && !m.isFutsal && this.cpWindow.intensity > 0.55) {
        n = Math.min(3, Math.max(n, 2 + (this.cpWindow.intensity > 0.85 ? 1 : 0)));
      }
      if (this.ballU < -25 && !prof.cover) n = Math.max(1, n - 1);
      if (userHere) {
        // El usuario es el primer hombre; los compañeros solo ayudan si lo pide
        // o si el jugador controlado está muy lejos de la jugada.
        const far = userHere.ai.eta > (sorted[0] ? sorted[0].ai.eta : 0) + 1.3;
        n = this.teammatePress || this.teamPressT > 0 || far ? 1 : 0;
        // En campo propio siempre ayuda un compañero, salvo que el usuario ya esté encima
        if (this.ballU < 0 && n === 0 && userHere.ai.eta > 0.45) n = 1;
        if ((this.ballU < -28 && this.teammatePress) || this.teamPressT > 0) n = 2;
      }
      const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
      const gx = -F.HL * team.dir;
      // Preferencia por quien ya está entre el balón y la portería
      const cand = sorted.slice(0, 5).map((p) => {
        const goalSide = Math.hypot(p.x - gx, p.z) < Math.hypot(owner.x - gx, owner.z) + 1;
        return { p, s: p.ai.eta + (goalSide ? 0 : 0.55) };
      }).sort((a, b) => a.s - b.s);
      for (let i = 0; i < cand.length && this.pressers.length < n; i++) {
        if (cand[i].p === userHere) continue;
        this.pressers.push(cand[i].p);
      }
    }

    const A = this.attackness;
    // Marcajes en defensa
    if (A < 0.55) {
      const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
      const dir = team.dir;
      const opp = team.opponent.players;
      const threats = [];
      const markLim = m.isFutsal ? 8 : 14;
      for (let i = 0; i < opp.length; i++) {
        const o = opp[i];
        if (o.isGK || o === owner) continue;
        const uo = o.x * dir;
        if (uo < markLim) threats.push(o);
      }
      threats.sort((a, b) => a.x * dir - b.x * dir);
      for (let k = 0; k < threats.length; k++) {
        const o = threats[k];
        let best = null, bd = m.isFutsal ? 12 : 16;
        for (let i = 0; i < ps.length; i++) {
          const p = ps[i];
          if (p.isGK || p.ai.mark || this.pressers.includes(p) || p === this.chaser || p === userHere) continue;
          const line = LINE_OF[p.role];
          if (line === 'ATT') continue;
          let d = Math.hypot(p.ai.au * dir - o.x, p.ai.av * dir - o.z);
          if (line === 'MID' && o.x * dir < -F.HL + (m.isFutsal ? 10 : 22)) d += m.isFutsal ? 2 : 3;
          if (d < bd) { bd = d; best = p; }
        }
        if (best) best.ai.mark = o;
      }
    }

    // Roles de ataque
    if (A > 0.45) {
      const carrier = owner && owner.team === team ? owner : (ball.passTarget && ball.passTarget.team === team ? ball.passTarget : null);
      this.carrier = carrier;
      const cu = carrier ? carrier.u : this.ballU, cv = carrier ? carrier.v : this.ballV;
      if (m.isFutsal) {
        const F = FUTSAL_PITCH;
        this.boxMode = Math.abs(cv) > 6.2 && cu > F.HL - 11.5;
        if (this.boxMode) {
          const side = cv > 0 ? 1 : -1;
          const spots = [
            [F.HL - 4.4, side * 2.1], [F.HL - 7.8, -side * 0.6], [F.HL - 5.2, -side * 3.0],
          ];
          const cands = ps.filter((p) => !p.isGK && p !== carrier && LINE_OF[p.role] !== 'DEF');
          cands.sort((a, b) => b.u - a.u);
          const use = cands.slice(0, 3);
          for (let k = 0; k < spots.length && use.length; k++) {
            let bi = 0, bd = 1e9;
            for (let i = 0; i < use.length; i++) {
              const d = Math.hypot(use[i].u - spots[k][0], use[i].v - spots[k][1]);
              if (d < bd) { bd = d; bi = i; }
            }
            use[bi].ai.boxSpot = spots[k];
            use.splice(bi, 1);
          }
        }
      } else {
        this.boxMode = Math.abs(cv) > 14 && cu > HL - 26;
        if (this.boxMode) {
          const side = cv > 0 ? 1 : -1;
          const spots = [
            [HL - 5.5, side * 3.2], [HL - 10.5, -side * 0.5], [HL - 6.5, -side * 5], [HL - 19, side * 2],
          ];
          const cands = [];
          for (let i = 0; i < ps.length; i++) {
            const p = ps[i];
            if (p.isGK || p === carrier) continue;
            const line = LINE_OF[p.role];
            if (line === 'DEF' || p.role === 'CDM') continue;
            if (Math.hypot(p.x - (carrier ? carrier.x : ball.x), p.z - (carrier ? carrier.z : ball.z)) < 9 && Math.abs(p.v) > 12) continue;
            cands.push(p);
          }
          cands.sort((a, b) => b.u - a.u);
          const use = cands.slice(0, 4);
          for (let k = 0; k < spots.length && use.length; k++) {
            let bi = 0, bd = 1e9;
            for (let i = 0; i < use.length; i++) {
              const d = Math.hypot(use[i].u - spots[k][0], use[i].v - spots[k][1]);
              if (d < bd) { bd = d; bi = i; }
            }
            use[bi].ai.boxSpot = spots[k];
            use.splice(bi, 1);
          }
        }
      }
      if (carrier) {
        // Dos apoyos cercanos
        let n = 0;
        const byDist = ps.filter((p) => !p.isGK && p !== carrier && !p.ai.boxSpot && LINE_OF[p.role] !== 'ATT')
          .sort((a, b) => Math.hypot(a.x - carrier.x, a.z - carrier.z) - Math.hypot(b.x - carrier.x, b.z - carrier.z));
        for (let i = 0; i < byDist.length && n < 2; i++) {
          byDist[i].ai.support = true;
          n++;
        }
      }
    } else {
      this.carrier = null;
      this.boxMode = false;
    }
  }

  /** Busca un punto de apoyo con línea de pase limpia y valor xT cerca del poseedor. */
  supportSpot(p, carrier) {
    const team = this.team;
    const opp = team.opponent.players;
    const nOpp = Math.min(opp.length, 12);
    for (let i = 0; i < nOpp; i++) {
      _supOppBuf[i * 2] = opp[i].x;
      _supOppBuf[i * 2 + 1] = opp[i].z;
    }
    const ok = scoreSupportRunsArr(
      p.x,
      p.z,
      p.ai.au,
      p.ai.av,
      carrier.x,
      carrier.z,
      this.offsideU,
      team.dir,
      team.tactics.tempo,
      _supOppBuf,
      nOpp,
      _supOut,
    );
    return ok ? { x: _supOut[0], z: _supOut[1] } : null;
  }

  goTo(p, x, z, sprint, arrive = 2.5) {
    const it = p.intent;
    const dx = x - p.x, dz = z - p.z;
    const d = Math.hypot(dx, dz);
    const ball = this.m.ball;
    if (d < 0.4) {
      it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false;
      it.face = Math.atan2(ball.z - p.z, ball.x - p.x);
      return;
    }
    it.mx = dx / d; it.mz = dz / d;
    it.speed = clamp(d / arrive, 0.22, 1);
    const allowSprint = (this.sprintBudget ?? 1) > 0.34 || p.stamina > 0.36;
    it.sprint = (sprint || d > 16) && p.stamina > 0.18 && allowSprint;
    it.face = (!it.sprint && d < 5.2) ? Math.atan2(ball.z - p.z, ball.x - p.x) : null;
  }

  steer(p, dt) {
    const m = this.m, ball = m.ball, team = this.team, dir = team.dir, prof = team.profile;
    const ai = p.ai;
    if (p.state !== 'free') return;

    // Nunca invadir al jugador humano controlado (solo asistencia suave al recibir un pase)
    const isHuman = p === m.controlled || p === m.remoteControlled;
    if (isHuman) {
      if (!m.assist(p)) return;
      const ic = ai.icept;
      const dIcept = Math.hypot(ic.x - p.x, ic.z - p.z);
      const easyReceive = ball.passTarget === p && dIcept < 2.2;
      this.goTo(p, ic.x, ic.z, !easyReceive, easyReceive ? 1.35 : 0.9);
      return;
    }

    // 1. Lleva el balón
    if (ball.owner === p) {
      if (!m.live) { p.stop(); return; }
      carrierAI(m, p, this, dt);
      return;
    }
    // 2. Va a por el balón (receptor o más cercano)
    if (this.chaser === p || this.second === p) {
      const ic = ai.icept;
      const dIcept = Math.hypot(ic.x - p.x, ic.z - p.z);
      const easyReceive = ball.passTarget === p && dIcept < 2.2;
      this.goTo(p, ic.x, ic.z, !easyReceive, easyReceive ? 1.35 : 0.9);
      return;
    }
    // 3. Carrera a un pase al hueco
    if (ai.runTo) {
      if (m.clock < ai.runTo.until && !ball.owner) {
        this.goTo(p, ai.runTo.x, ai.runTo.z, true, 1);
        return;
      }
      ai.runTo = null;
    }
    // 4. Presión sobre el poseedor
    const pi = this.pressers.indexOf(p);
    if (pi >= 0 && pressAI(m, p, this, dt, pi)) return;

    // 4b. FIFA 16: lectura proactiva e intercepción de líneas de pase
    if (!ball.owner && ball.passTarget && ball.passTarget.team !== team && !p.isGK) {
      const cut = computeFIFA16InterceptionTarget(ball, p);
      if (cut) {
        this.goTo(p, cut.x, cut.z, cut.sprint, 0.85);
        return;
      }
    }

    // 5. Posicional
    let tu = ai.au, tv = ai.av, sprint = false;
    const A = this.attackness;
    const line = LINE_OF[p.role];

    const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
    if (A < 0.55) {
      // --- FC IQ Roles++ defensivo (Holding++ / Stopper++) + repliegue rápido ---
      if (!m.isFutsal) {
        const defIq = evaluateFCIQRoleBias(p, false, this.ballU, this.ballV);
        const transitionDrop = (this.lostT < 3.5 && (line === 'DEF' || p.role === 'CDM' || p.role === 'CM')) ? -3.2 : 0;
        tu = clamp(tu + defIq.du + transitionDrop, -HL + 3, HL - 3);
        tv = clamp(tv + defIq.dv * 0.35, -HW + 2, HW - 2);
      } else {
        const transitionDrop = (this.lostT < 2.4 && (line === 'DEF' || line === 'MID')) ? -1.8 : 0;
        tu = clamp(tu + transitionDrop, -F.HL + 3.2, F.HL - 4.2);
        tv = clamp(tv, -F.HW + 2.8, F.HW - 2.8);
      }
      // --- Defensa: sombra de pase + compacidad (C++20 #35) ---
      const o = ai.mark;
      if (o) {
        const gx = -F.HL * dir;
        if (m.isFutsal) {
          // Marca futsal compacta: siempre entre el rival y el arco propio, sin irse a las esquinas
          const dxG = gx - o.x, dzG = -o.z;
          const gl = Math.hypot(dxG, dzG) || 1;
          const gap = line === 'DEF' ? 1.8 : 2.3;
          const mx = (o.x + (dxG / gl) * gap) * dir;
          const mv = (o.z + (dzG / gl) * gap) * dir;
          const w = (line === 'DEF' ? 0.72 : 0.48) * prof.marking * smoothstep(8, -10, o.x * dir);
          tu = lerp(tu, mx, w);
          tv = lerp(tv, mv, w);
          if (o.speed > 5 && Math.hypot(o.x - p.x, o.z - p.z) < 6) sprint = true;
        } else {
          evalManMarkingShadowArr(p.x, p.z, ball.x, ball.z, o.x, o.z, gx, p.a.defensa || 72, prof.marking || 0.7, _markOut);
          const mx = _markOut[0] * dir;
          const mv = _markOut[1] * dir;
          const w = (line === 'DEF' ? 0.82 : 0.58) * prof.marking * smoothstep(16, -22, o.x * dir);
          tu = lerp(tu, mx, w);
          tv = lerp(tv, mv, w);
          // Seguir al que rompe a la espalda
          const ou = o.x * dir;
          if (ou < tu) tu = lerp(tu, ou - 1.2, prof.trackRunners);
          if (o.speed > 6 && Math.hypot(o.x - p.x, o.z - p.z) < 9) sprint = true;
        }
      }
      // Cobertura: si un defensa ha salido a presionar, el vecino cierra el hueco
      if (prof.cover && line === 'DEF' && this.pressers.length) {
        const pr = this.pressers[0];
        if (pr !== p && LINE_OF[pr.role] === 'DEF') {
          const gap = pr.ai.av - tv;
          if (Math.abs(gap) < (m.isFutsal ? 10 : 22)) tv += gap * 0.45;
        }
      }
      // Contraataque: el punta más adelantado aguanta arriba
      if (line === 'ATT' && this.lostT > 4 && team.tactics.mentality <= 0) tu = Math.max(tu, this.ballU + (m.isFutsal ? 6 : 14));
    } else {
      // --- Ataque ---
      const carrier = this.carrier;
      const cu = carrier ? carrier.u : this.ballU, cv = carrier ? carrier.v : this.ballV;
      const tac = team.tactics;
      let limitOff = !m.isFutsal;
      if (m.isFutsal) {
        // En fútbol sala se apoya cerca del balón en triángulos cortos y diagonales interiores
        if (ai.boxSpot) {
          tu = ai.boxSpot[0]; tv = ai.boxSpot[1];
          sprint = Math.hypot(tu - p.u, tv - p.v) > 3.5;
        } else if (ai.support && carrier && carrier !== p) {
          const sideSign = p.slot.w !== 0 ? Math.sign(p.slot.w) : (p.v >= cv ? 1 : -1);
          tu = clamp(cu + (line === 'ATT' ? 4.8 : (line === 'DEF' ? -4.2 : 1.5)), -F.HL + 5, F.HL - 5.2);
          tv = clamp(cv * 0.3 + sideSign * 5.2, -F.HW + 3.2, F.HW - 3.2);
        } else if (line === 'ATT' || p.role === 'CAM') {
          ai.runT -= dt;
          if (ai.runMode === 'run') {
            tu = clamp(Math.min(F.HL - 5.5, cu + 7.5), -F.HL + 8, F.HL - 5.5);
            tv = ai.runV;
            sprint = p.stamina > 0.22;
            if (ai.runT <= 0 || p.stamina < 0.14) { ai.runMode = 'rest'; ai.runT = (1.6 + m.rng.next() * 2.0) / Math.max(0.4, prof.runs); }
          } else if (ai.runT <= 0) {
            if (carrier && carrier !== p && p.stamina > 0.24 && cu > -F.HL + 8) {
              ai.runMode = 'run';
              ai.runT = 1.2 + m.rng.next() * 0.8;
              // Desmarque al carril central/interior, nunca hacia la esquina
              ai.runV = clamp(p.v * 0.45 + m.rng.gauss() * 2.6, -F.HW + 4.4, F.HW - 4.4);
            } else ai.runT = 0.45;
          }
        }
      } else {
        const atkIq = evaluateFCIQRoleBias(p, true, cu, cv);
        const triOff = carrier && carrier !== p ? computeSupportTriangleOffset(p, carrier, team.opponent.players) : { du: 0, dv: 0 };
        tu = clamp(tu + atkIq.du * 0.55 + triOff.du, -HL + 3, HL - 3);
        tv = clamp(tv + atkIq.dv * 0.55 + triOff.dv, -HW + 2, HW - 2);
        if (atkIq.runBoost && (m.tick % 90 === 0)) ensureNextGenStats(m).fciqRuns++;
        if (ai.boxSpot) {
          tu = ai.boxSpot[0]; tv = ai.boxSpot[1];
          sprint = Math.hypot(tu - p.u, tv - p.v) > 5;
        } else if (FULLBACKS.has(p.role) && carrier && carrier !== p && p.stamina > 0.26 &&
          Math.sign(p.slot.w) === Math.sign(cv) && Math.abs(cv) > 12 && cu > -5 &&
          (tac.mentality >= 0 || (tac.mentality === -1 && cu > 20)) && cu - p.u < 22) {
          // Desdoblamiento por banda según mentalidad y energía restante
          tu = Math.min(cu + 9, HL - 8);
          tv = Math.sign(p.slot.w) * (HW - 3);
          sprint = tu - p.u > 5;
        } else if (line === 'ATT' || p.role === 'CAM') {
          // Desmarques de ruptura y transición vertical (C++20 #33)
          ai.runT -= dt;
          if (this.wonT < 4.5 && carrier) {
            evalCounterAttackTriggerArr(carrier.x, carrier.z, dir, 3, 2, carrier.speed, 10, this.dynTempo ?? tac.tempo, _caTeamOut);
            this.counterBoost = _caTeamOut[2];
          } else {
            this.counterBoost = 0;
          }
          if (ai.runMode === 'run') {
            tu = Math.min(HL - 8, this.offsideU + 10);
            tv = ai.runV;
            sprint = p.stamina > 0.22;
            if (ai.runT <= 0 || p.stamina < 0.12) { ai.runMode = 'rest'; ai.runT = (2 + m.rng.next() * 2.5) / prof.runs; }
          } else if (ai.runT <= 0) {
            const gap = p.u - cu;
            if (carrier && carrier !== p && p.stamina > 0.24 && cu > -25 && gap > 3 && gap < 38) {
              ai.runMode = 'run';
              ai.runT = 1.6 + m.rng.next();
              ai.runV = clamp(p.v * 0.75 + m.rng.gauss() * 5, -HW + 6, HW - 6);
              ai.runOff = m.rng.chance(1 - prof.offsideDiscipline) ? 1.3 : -0.3;
            } else ai.runT = 0.5;
          }
          if (ai.runMode !== 'run' && this.wonT < 5 && ((this.dynTempo ?? tac.tempo) > 0.6 || (this.counterBoost || 0) > 1.05)) sprint = tu - p.u > 5;
        } else if (ai.support && carrier && carrier !== p) {
          ai.supT -= dt;
          if (ai.supT <= 0 || !ai.sp) {
            ai.supT = 0.35;
            ai.sp = prof.support > m.rng.next() * 0.9 ? this.supportSpot(p, carrier) : null;
          }
          if (ai.sp) { tu = ai.sp.x * dir; tv = ai.sp.z * dir; }
        }
        // No caer en fuera de juego
        if (limitOff && tu > this.offsideU + (ai.runOff ?? -0.3) && this.ballU < tu) {
          tu = Math.min(tu, this.offsideU + (ai.runMode === 'run' ? (ai.runOff ?? -0.3) : -0.6));
        }
      }
    }
    if (m.isFutsal) {
      // Repulsión activa de las esquinas: nadie corre ni defiende pegado al rincón
      if (Math.abs(tu) > F.HL - 5.2 && Math.abs(tv) > F.HW - 4.6) {
        tu = Math.sign(tu) * (F.HL - 5.4);
        tv = Math.sign(tv) * (F.HW - 4.8);
      }
      tu = clamp(tu, -F.HL + 2.4, F.HL - 2.4);
      tv = clamp(tv, -F.HW + 2.2, F.HW - 2.2);
    } else {
      tu = clamp(tu, -HL + 2, HL - 2);
      tv = clamp(tv, -HW + 1, HW - 1);
    }
    // Durante un saque los rivales respetan la distancia
    let x = tu * dir, z = tv * dir;
    const sp = m.setPiece;
    if (sp && sp.team !== team) {
      const dx = x - ball.x, dz = z - ball.z;
      const d = Math.hypot(dx, dz), min = sp.minDist;
      if (d < min) {
        const k = min / (d || 1);
        x = ball.x + (d ? dx : -dir) * k; z = ball.z + dz * k;
      }
    }
    this.goTo(p, x, z, sprint);
  }
}
