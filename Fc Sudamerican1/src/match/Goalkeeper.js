// IA del portero: colocación, lectura de la trayectoria, estiradas, salidas,
// blocajes, despejes y saque con la mano o con el pie.

import { clamp, lerp, pointSeg } from '../core/MathUtils.js';
import { PITCH, FUTSAL_PITCH } from '../core/Config.js';
import { predictGoalCross } from './Physics.js';
import {
  solveGkPositionProArr,
  solveGkSaveProArr,
  solveGkSweeperInterceptArr,
  solveGkDistributionVisionArr,
  solvePenaltyMindgameArr,
  evalGkWallCoordArr,
  solveGkDeflectionReactionArr,
} from './PhysicsBridge.js';
import * as Act from './Actions.js';
import { computeGkParryVector } from './TacticalAI.js';
import { FIFA16_TUNING } from './FIFA16Gameplay.js';
import { getGameplayTuning } from './NextGenGameplay.js';
import { ensureRealismState } from './MatchController.js';

const { HL, HW, GOAL_HW, GOAL_H, BOX_D, BOX_HW } = PITCH;
const _gkPosOut = new Float64Array(4);
const _gkSaveOut = new Float64Array(6);
const _sweepOut = new Float64Array(4);
const _distOut = new Float64Array(4);
const _mateBuf5 = new Float64Array(55);
const _penOut = new Float64Array(4);
const _wallOut = new Float64Array(4);
const _gkDeflOut = new Float64Array(5);

export class GoalkeeperAI {
  constructor(team, match) {
    this.team = team;
    this.m = match;
    this.handled = -1;      // último golpeo ya leído
    this.handledDeflect = -1;
    this.reactT = 0;
    this.threat = null;
    this.scanT = 0;
    this.holdT = 0;
    this.smotherCd = 0;
    this.noise = 0;
    this.noiseT = 0;
    this.saveCd = 0;
    this.userRush = false;
    this.lastNerves = 0;
    this.lastReactMul = 1;
    this.lastAngleFactor = 0;
  }

  get gk() { return this.team.gk; }

  inBox(x, z) {
    const u = x * this.team.dir;
    if (this.m.isFutsal) {
      const F = FUTSAL_PITCH;
      return Math.hypot(u + F.HL, z) <= F.BOX_R && u > -F.HL - 0.4;
    }
    return u < -HL + BOX_D && u > -HL - 0.5 && Math.abs(z) < BOX_HW;
  }

  update(dt) {
    const p = this.gk;
    if (!p) return;
    const m = this.m, ball = m.ball, team = this.team, dir = team.dir, prof = team.profile;
    const it = p.intent;
    if (this.smotherCd > 0) this.smotherCd -= dt;
    if (this.saveCd > 0) this.saveCd -= dt;

    if (ball.owner === p) { this.withBall(dt); return; }
    this.holdT = 0;
    if (p.state === 'hold') p.setState('free');

    // Parada por contacto (de pie, saltando o en plena estirada)
    if (!ball.owner && this.saveCd <= 0 && (!m.isFutsal || this.inBox(p.x, p.z))) {
      if (this.checkSave()) return;
    }
    if (p.state !== 'free') return;
    // En Fútbol Sala, cuando el usuario controla al arquero juega completamente libre por toda la cancha
    if (m.isFutsal && (m.controlled === p || m.remoteControlled === p) && !m.setPiece && m.live) {
      return;
    }

    const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
    const gx = -F.HL * dir;
    const sp = m.setPiece;
    if (sp && sp.team !== team) {
      if (sp.type === 'PENALTY') {
        it.mx = 0; it.mz = 0; it.speed = 0;
        it.face = Math.atan2(ball.z - p.z, ball.x - p.x);
        return;
      }
      if (sp.type === 'FREE_KICK' && sp.direct) {
        const distFk = Math.hypot(gx - ball.x, ball.z);
        evalGkWallCoordArr(ball.x, ball.z, gx, distFk, 1, clamp(1 - distFk / 38, 0.25, 0.95), _wallOut);
        const farZ = _wallOut[3];
        const tx = gx + dir * 1.1;
        const dx = tx - p.x, dz = farZ - p.z, d = Math.hypot(dx, dz);
        if (d > 0.25) {
          it.mx = dx / d; it.mz = dz / d; it.speed = clamp(d / 1.5, 0.25, 0.8); it.sprint = false;
        } else {
          it.mx = 0; it.mz = 0; it.speed = 0;
        }
        it.face = Math.atan2(ball.z - p.z, ball.x - p.x);
        return;
      }
      if (sp.type === 'CORNER') {
        const cz = Math.sign(ball.z || 1) * 0.65;
        const tx = gx + dir * 1.35;
        const dx = tx - p.x, dz = cz - p.z, d = Math.hypot(dx, dz);
        if (d > 0.25) {
          it.mx = dx / d; it.mz = dz / d; it.speed = clamp(d / 1.5, 0.25, 0.7); it.sprint = false;
        } else {
          it.mx = 0; it.mz = 0; it.speed = 0;
        }
        it.face = Math.atan2(ball.z - p.z, ball.x - p.x);
        return;
      }
    }
    if (sp && sp.team === team && sp.taker === p) return;

    // --- Lectura de tiros ---
    if (!ball.owner && !ball.frozen) {
      this.scanT -= dt;
      const toward = -ball.vx * dir; // velocidad hacia nuestra portería
      if (toward > 3.5 && this.scanT <= 0) {
        this.scanT = 0.04;
        const g = predictGoalCross(ball, gx, 2.2);
        if (g && Math.abs(g.z) < F.GOAL_HW + 0.85 && g.y < F.GOAL_H + 0.6) {
          const at = predictGoalCross(ball, p.x, 2.2) || g;
          this.threat = { z: at.z, y: at.y, t: at.t, kick: ball.kickId, onTarget: Math.abs(g.z) < F.GOAL_HW && g.y < F.GOAL_H };
          const deflectT = ball.lastDeflectTime ?? -99;
          const deflectAge = m.clock - deflectT;
          const isFreshDeflect = deflectT >= 0 && deflectAge >= 0 && deflectAge < 0.3;
          const needReact = this.handled !== ball.kickId || (isFreshDeflect && this.handledDeflect !== deflectT);
          if (needReact) {
            this.handled = ball.kickId;
            if (isFreshDeflect) this.handledDeflect = deflectT;
            solveGkSaveProArr(
              p.z,
              p.a.porteria || 70,
              prof.gkReach,
              prof.gkReaction,
              ball.x,
              ball.y,
              ball.z,
              ball.vx,
              ball.vy,
              ball.vz,
              dir,
              at.z,
              at.y,
              _gkSaveOut,
            );
            const minReact = prof.gkMinReact ?? 0.07;
            solveGkDeflectionReactionArr(
              _gkSaveOut[0], minReact, prof.id === 'imposible',
              isFreshDeflect ? deflectAge : -1, at.y, this.m.isFutsal,
              p.x, p.z, ball.x, ball.z, gx, p.x, p.z,
              p.fatigue || 0, this.lastNerves || 0,
              _gkDeflOut,
            );
            this.lastReactMul = _gkDeflOut[1];
            const lowShotCap = _gkDeflOut[2];
            const jitter = m.rng.next() * (prof.id === 'imposible' ? 0.015 : 0.04) * _gkDeflOut[1];
            this.reactT = Math.min(_gkDeflOut[0] + jitter, lowShotCap);
          }
        } else this.threat = null;
      } else if (toward <= 3.5) this.threat = null;
      if (this.threat) {
        const th = this.threat;
        th.t -= dt;
        if (this.reactT > 0) this.reactT -= dt;
        else {
          const lat = th.z - p.z;
          if (th.t > 0.6) {
            // Hay tiempo: pasos laterales para llegar de pie
            it.mx = 0; it.mz = Math.sign(lat);
            it.speed = clamp(Math.abs(lat) / 1.5, 0, 1);
            it.sprint = Math.abs(lat) > 2;
            it.face = Math.atan2(ball.z - p.z, ball.x - p.x);
            return;
          }
          if (th.t > 0.03) {
            this.launchSave(p, th.z, th.y, th.t);
            this.threat = null;
            return;
          }
        }
        if (this.reactT > 0) { it.speed = 0; it.mx = 0; it.mz = 0; return; }
      }
    } else this.threat = null;

    // --- Colocación ---
    const bx = ball.x, bz = ball.z;
    const ballU = bx * dir;
    const c = ball.owner;
    const oppCarrier = !!(c && c.team !== team);
    let nearDef = 99;
    if (oppCarrier) {
      for (const d of team.players) {
        if (d.isGK) continue;
        const dd = Math.hypot(d.x - c.x, d.z - c.z);
        if (dd < nearDef) nearDef = dd;
      }
    }
    solveGkPositionProArr(
      bx,
      bz,
      gx,
      dir,
      team.tactics.line,
      m.possession === team ? 1 : 0,
      nearDef,
      oppCarrier ? 1 : 0,
      _gkPosOut,
    );

    const { nerv: gkNerv } = Act.matchPressure(m, p);
    const gkFatigue = clamp(p.fatigue || 0, 0, 1);
    this.lastNerves = gkNerv;
    this.noiseT -= dt;
    if (this.noiseT <= 0) {
      solveGkDeflectionReactionArr(
        0, 0, false, -1, 1.0, m.isFutsal,
        p.x, p.z, bx, bz, gx, _gkPosOut[0], _gkPosOut[1],
        gkFatigue, gkNerv,
        _gkDeflOut,
      );
      const stabilityMul = _gkDeflOut[4];
      this.noiseT = (1.5 + m.rng.next() * 2) * stabilityMul;
      const noiseAmp = prof.gkPosError * (1 + gkFatigue * 0.75 + gkNerv * 1.15);
      this.noise = m.rng.gauss() * noiseAmp;
    }
    let tx = _gkPosOut[0];
    let tz = _gkPosOut[1] + (_gkPosOut[3] > 0.5 ? 0 : this.noise);
    let sprint = _gkPosOut[2] > 0.5;

    // Salida moderna con el arquero como apoyo central abierto cuando el equipo inicia desde atrás
    if (!m.isFutsal && !oppCarrier && m.possession === team && ballU < -4 && c && c.team === team) {
      const passIQ = clamp(((p.a.pase || 62) * 0.55 + (p.a.control || 60) * 0.45) / 100, 0.35, 0.98);
      const stepOut = clamp((5.0 + (team.tactics.line || 0.5) * 4.5) * (0.72 + passIQ * 0.38), 4.5, 10.5);
      const targetBuildX = gx + dir * stepOut;
      // Ofrecer ángulo limpio opuesto al rival que presiona al poseedor
      let nearOpp = null, nd = 99;
      for (const o of team.opponent.players) {
        if (o.isGK) continue;
        const dd = Math.hypot(o.x - c.x, o.z - c.z);
        if (dd < nd) { nd = dd; nearOpp = o; }
      }
      const laneShift = nearOpp ? clamp(-Math.sign((nearOpp.z - c.z) || 1) * 2.2, -3.2, 3.2) : 0;
      const targetBuildZ = clamp(c.z * 0.24 + laneShift, -4.2, 4.2);
      tx = lerp(tx, targetBuildX, 0.65);
      tz = lerp(tz, targetBuildZ, 0.55);
      if (m.tick % 120 === 0 && !m.training) ensureRealismState(m).gkBuildUpOutlets++;
    }

    const computeAngleFactor = (carrier) => {
      if (!carrier) return 0;
      solveGkDeflectionReactionArr(
        0, 0, false, -1, 1.0, m.isFutsal,
        p.x, p.z, carrier.x, carrier.z, gx, _gkPosOut[0], _gkPosOut[1],
        gkFatigue, gkNerv,
        _gkDeflOut,
      );
      return _gkDeflOut[3];
    };

    if (oppCarrier) {
      // Mano a mano: achicar espacios y salida a los pies
      const cu = c.x * dir;
      const rushU = m.isFutsal ? -F.HL + 11 : -HL + 24;
      const rushW = m.isFutsal ? 9 : 16;
      if (cu < rushU && Math.abs(c.z) < rushW) {
        const db = Math.hypot(ball.x - p.x, ball.z - p.z);
        if (db < 1.35 && this.inBox(p.x, p.z) && this.smotherCd <= 0 && ball.y < 1) {
          this.smotherCd = 0.9;
          const angleFactor = computeAngleFactor(c);
          this.lastAngleFactor = angleFactor;
          const smotherMax = prof.id === 'imposible' ? 0.90 : 0.82;
          const prob = clamp(
            0.5 * prof.gkReach
              + (prof.gkSmotherBonus || 0)
              + angleFactor
              + ((p.a.porteria || 70) - c.a.regate) * 0.004
              + (c.feintT > 0 ? -0.2 : 0),
            0.1,
            smotherMax,
          );
          if (m.rng.chance(prob)) {
            c.setState('stun', 0.5);
            c.cooldownControl = 0.6;
            m.giveBall(p, true);
            ball.held = true;
            m.emit('save', { gk: p, shooter: c, claim: true, angleFactor });
            return;
          }
        }
      }
    } else if (!c && !ball.frozen) {
      // Balón suelto o centro: lectura de portero-líbero (#29) + interceptación aérea
      const ic = p.ai.icept;
      let runner = null, oppEta = 9;
      for (const o of team.opponent.players) {
        if (o.ai.eta < oppEta) { oppEta = o.ai.eta; runner = o; }
      }
      let mateEta = 9;
      for (const o of team.players) if (!o.isGK && o.ai.eta < mateEta) mateEta = o.ai.eta;
      solveGkSweeperInterceptArr(
        p.x, p.z, gx,
        ball.x, ball.z, ball.vx, ball.vz,
        runner ? runner.x : ball.x, runner ? runner.z : ball.z,
        runner ? runner.speed : 0,
        p.maxSpeed || 7.2,
        p.a.porteria || 70,
        _sweepOut,
      );
      const sweeperGo = _sweepOut[1] > 0.5 && ball.kickType !== 'throw'
        && (m.isFutsal
          ? ((_sweepOut[2] * dir) < -F.HL + F.BOX_R + 4.5 && Math.abs(_sweepOut[3]) < F.BOX_R + 2.5)
          : ((_sweepOut[2] * dir) < -HL + BOX_D + 11 && Math.abs(_sweepOut[3]) < BOX_HW + 7));
      if (sweeperGo || (this.inBox(ic.x, ic.z) && ball.kickType !== 'throw')) {
        const mine = ball.passTarget === p;
        const winRace = mine || sweeperGo || (p.ai.eta < oppEta - 0.15 && (p.ai.eta < mateEta + 0.3 || oppEta < mateEta + 0.5));
        if (winRace) {
          tx = sweeperGo ? _sweepOut[2] : ic.x;
          tz = sweeperGo ? _sweepOut[3] : ic.z;
          sprint = true;
          const db = Math.hypot(ball.x - p.x, ball.z - p.z);
          if (db < 1.15 && ball.y < 2.45) {
            if (this.inBox(ball.x, ball.z)) {
              const backpass = ball.lastKicker && ball.lastKicker.team === team && ball.kickType === 'pass';
              let contestCount = 0;
              for (const o of team.opponent.players) {
                if (o.sentOff || o.state === 'down') continue;
                const dO = Math.min(Math.hypot(o.x - ball.x, o.z - ball.z), Math.hypot(o.x - p.x, o.z - p.z));
                if (dO < 1.5) contestCount++;
              }
              const contestedCross = !backpass && (ball.kickType === 'cross' || ball.kickType === 'lob') && ball.y > 1.35
                && (contestCount > 0 || Act.nearestOpponentDist(team, ball.x, ball.z) < 2.6);
              if (!backpass && ball.y > 1.0 && contestCount > 0) {
                const gkNorm = clamp((p.a.porteria || 70) / 100, 0.45, 0.99);
                const fumbleProb = clamp(
                  0.08 + contestCount * 0.14 - (gkNorm - 0.65) * 0.38 + (p.fatigue || 0) * 0.12 - ((prof.gkReach || 0.93) - 0.93) * 0.25,
                  0.03,
                  0.62,
                );
                if (m.rng.chance(fumbleProb)) {
                  // Puñetazo errado / rechace suelto en disputa aérea: el balón sigue vivo en el área
                  const sp = 5.2 + m.rng.next() * 4.0;
                  const looseAng = Math.atan2((m.rng.next() - 0.5) * 1.45, dir * (0.45 + m.rng.next() * 0.55));
                  ball.vx = Math.cos(looseAng) * sp;
                  ball.vz = Math.sin(looseAng) * sp;
                  ball.vy = 1.8 + m.rng.next() * 2.1;
                  ball.spinY = 0; ball.lift = 0;
                  ball.lastTouch = p; ball.lastKicker = p;
                  ball.kickType = 'save'; ball.passTarget = null; ball.offside = null; ball.shot = null; ball.predTick = -1;
                  ball.lastDeflectTime = m.clock;
                  p.facing = looseAng;
                  p.jumpH = 0.42;
                  p.setState('jump', 0.48, 4);
                  p.cooldownControl = 0.45;
                  this.saveCd = 0.55;
                  m.emit('gkPunch', { gk: p, speed: sp, fumble: true, contestCount });
                  m.emit('touch', { player: p, block: true, speed: sp, gk: true, fumble: true });
                  return;
                }
              }
              if (contestedCross) {
                const outSide = Math.abs(ball.z) > 1.2 ? Math.sign(ball.z) : (m.rng.chance(0.5) ? 1 : -1);
                const punchAng = Math.atan2(outSide * (0.72 + m.rng.next() * 0.28), dir * (0.65 + m.rng.next() * 0.25));
                const sp = 14.5 + (p.a.porteria || 70) * 0.06;
                ball.vx = Math.cos(punchAng) * sp;
                ball.vz = Math.sin(punchAng) * sp;
                ball.vy = 3.8 + m.rng.next() * 1.4;
                ball.spinY = 0; ball.lift = 0;
                ball.lastTouch = p; ball.lastKicker = p;
                ball.kickType = 'clear'; ball.passTarget = null; ball.offside = null; ball.shot = null; ball.predTick = -1;
                p.facing = punchAng;
                p.jumpH = 0.48;
                p.setState('jump', 0.52, 4);
                for (const o of team.opponent.players) {
                  if (Math.hypot(o.x - p.x, o.z - p.z) < 1.8 && o.state === 'free') {
                    o.setState('stun', 0.35, 1);
                  }
                }
                p.cooldownControl = 0.35;
                this.saveCd = 0.35;
                m.emit('gkPunch', { gk: p, speed: sp, fumble: false, contestCount });
                return;
              }
              m.giveBall(p, false);
              ball.held = !backpass;
              m.emit('gkClaim', { gk: p, contestCount });
              return;
            } else if (ball.y < 1.0 && m.live) {
              // Fuera del área: el portero-líbero despeja con el pie sin usar las manos
              Act.clearBall(m, p);
              return;
            }
          }
        }
      }
    }
    // Salida manual del portero pedida por el usuario
    if (this.userRush && m.live && (!c || c.team !== team)) {
      tx = clamp(bx, -F.HL + 0.5, F.HL - 0.5);
      if (!m.isFutsal && tx * dir > -2) tx = -2 * dir;
      tz = clamp(bz, -F.HW + (m.isFutsal ? 1.2 : 2), F.HW - (m.isFutsal ? 1.2 : 2));
      sprint = true;
      const db = Math.hypot(ball.x - p.x, ball.z - p.z);
      if (c && db < 1.5 && this.inBox(p.x, p.z) && this.smotherCd <= 0 && ball.y < 1.1) {
        this.smotherCd = 0.85;
        const angleFactor = computeAngleFactor(c);
        this.lastAngleFactor = angleFactor;
        const smotherMax = prof.id === 'imposible' ? 0.92 : 0.85;
        const prob = clamp(
          0.55 * prof.gkReach
            + (prof.gkSmotherBonus || 0)
            + angleFactor
            + ((p.a.porteria || 70) - c.a.regate) * 0.004,
          0.15,
          smotherMax,
        );
        if (m.rng.chance(prob)) {
          c.setState('stun', 0.5);
          c.cooldownControl = 0.6;
          m.giveBall(p, true);
          ball.held = true;
          m.emit('save', { gk: p, shooter: c, claim: true, angleFactor });
          return;
        }
      }
    } else if (!(ballU > 0 && m.possession === team)) {
      // No abandonar el área salvo con el equipo volcado (en fútbol sala el arquero puede jugar libremente más adelantado o como portero-jugador)
      if (m.isFutsal) {
        if (team.powerPlay) {
          // Power-play (portero-jugador): con posesión sube como 5.º jugador; sin posesión repliega a toda velocidad
          const atkPP = m.possession === team || (ball.x * dir > -4 && !ball.owner);
          const u = atkPP
            ? clamp(Math.max(ballU - 7.5, -2.5), -F.HL + 2.5, 11.5)
            : clamp(tx * dir, -F.HL + 0.65, -F.HL + F.BOX_R + 2.2);
          tx = u * dir;
          tz = atkPP ? clamp(ball.z * 0.48, -6.5, 6.5) : clamp(tz, -F.GOAL_HW - 1.8, F.GOAL_HW + 1.8);
          sprint = !atkPP;
        } else {
          const u = clamp(tx * dir, -F.HL + 0.55, m.possession === team ? 4 : -F.HL + F.BOX_R + 4.5);
          tx = u * dir;
          tz = clamp(tz, m.possession === team ? -F.HW + 1.5 : -F.GOAL_HW - 2.8, m.possession === team ? F.HW - 1.5 : F.GOAL_HW + 2.8);
        }
      } else {
        const u = clamp(tx * dir, -HL + 0.6, -HL + BOX_D - 1);
        tx = u * dir;
        tz = clamp(tz, -BOX_HW + 2, BOX_HW - 2);
      }
    } else if (m.isFutsal && team.powerPlay) {
      // Con el equipo atacando en campo rival, el portero-jugador fija posición de apoyo central alta
      const u = clamp(Math.max(ballU - 7.0, 0.5), 0.5, 13.0);
      tx = u * dir;
      tz = clamp(ball.z * 0.35, -5.2, 5.2);
      sprint = Math.hypot(tx - p.x, tz - p.z) > 4.5;
    }
    const dx = tx - p.x, dz = tz - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.25) {
      it.mx = dx / d; it.mz = dz / d;
      it.speed = clamp(d / 2, 0.25, 1);
      it.sprint = sprint || d > 6;
    } else { it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false; }
    it.face = Math.atan2(ball.z - p.z, ball.x - p.x);
  }

  /** Lanza la estirada (o el salto) hacia el punto previsto de paso del balón. */
  launchSave(p, cz, cy, ct) {
    const prof = this.team.profile;
    const ball = this.m.ball;
    const dir = this.team.dir;
    const lat = cz - p.z;
    const side = lat >= 0 ? 1 : -1;
    // Orienta ligeramente hacia el ángulo del disparo manteniendo sideSign consistente
    p.facing = Math.atan2((ball.z - p.z) * 0.35, dir * Math.max(4, Math.abs(ball.x - p.x)));
    if (Math.abs(lat) < 0.62) {
      if (cy > 1.72) {
        p.jumpH = clamp(cy - 1.36, 0.34, 0.72);
        p.setState('jump', 0.54, 1);
        return;
      }
      if (cy <= 1.05) {
        // Remate raso/bajo centrado: quedarse firme y bajar el cuerpo al suelo sin despegarse
        const tc = clamp(ct, 0.10, 0.42);
        const dur = tc + 0.24;
        p.dive = {
          vx: dir * 0.85,
          vz: clamp(lat * 2.1, -2.4, 2.4),
          h: 0,
          side,
          y: cy,
          pc: tc / dur,
          armReach: 1.85 * prof.gkReach,
          lowDive: true,
        };
        p.setState('dive', dur, 0, cy < 0.68 ? 1 : 0);
        this.m.emit('dive', { gk: p, kind: cy < 0.68 ? 'split' : 'lowblock', side });
      }
      return;
    }
    const footSplit = cy < 0.74 && ct < 0.42 && Math.abs(lat) >= 0.42 && Math.abs(lat) < 1.98;
    if (footSplit) {
      const tc = clamp(ct, 0.10, 0.38);
      const dur = tc + 0.26;
      const vFoot = Math.min(Math.max(0, Math.abs(lat) - 0.32) / tc, 6.4 * prof.gkReach);
      p.dive = {
        vx: dir * 0.8,
        vz: side * vFoot,
        h: 0,
        side,
        y: cy,
        pc: tc / dur,
        armReach: 2.05 * prof.gkReach,
        lowDive: true,
      };
      p.setState('dive', dur, side, 1);
      this.m.emit('dive', { gk: p, kind: 'split', side });
      return;
    }
    // Bloqueo en abanico / K-Block 1v1 en remates muy cercanos a media altura
    const kBlock = Math.abs(lat) < 1.3 && cy < 1.38 && ct < 0.26 && Math.abs(ball.x - p.x) < 9.5;
    if (kBlock) {
      const tc = clamp(ct, 0.10, 0.26);
      const dur = tc + 0.28;
      p.dive = {
        vx: dir * 1.25,
        vz: clamp(lat * 2.0, -3.2, 3.2),
        h: cy < 0.75 ? 0 : 0.04,
        side,
        y: cy,
        pc: tc / dur,
        armReach: 1.95 * prof.gkReach,
        lowDive: cy < 0.85,
      };
      p.setState('dive', dur, side, 3);
      this.m.emit('dive', { gk: p, kind: 'kblock', side });
      return;
    }
    const tc = clamp(ct, 0.12, 0.68);
    const dur = tc + 0.28;
    const gStat = p.a.porteria || 70;
    const gNorm = clamp(gStat / 100, 0.45, 0.99);
    const shotDist = Math.hypot(ball.x - p.x, ball.z - p.z);
    const shotAng = Math.atan2(ball.z - p.z, dir * Math.max(1.5, Math.abs(ball.x - p.x)));
    const isLow = cy < 0.82;
    const armReach = (2.02 + gNorm * 0.30) * prof.gkReach;
    const maxV = (4.85 + gStat * 0.035) * prof.gkReach * (shotDist > 16 ? 1.05 : (isLow ? 1.08 : 0.98));
    const need = Math.max(0, Math.abs(lat) - 0.68) / tc;
    const v = Math.min(need, maxV);
    const armAngle = Math.atan2(clamp(cy - 1.1, -0.8, 1.35), Math.max(0.35, Math.abs(lat)));
    const cutVx = dir * clamp(1.65 - Math.abs(lat) * 0.28 + Math.cos(shotAng) * 0.25, 0.35, 1.9);
    const diveAux = (Math.abs(lat) < 0.95 && cy < 0.78) ? 0 : (cy > 1.30 ? side * 2 : side);
    let animVar = 0;
    let kind = 'dive';
    if (cy > 1.38 && Math.abs(lat) >= 0.85) {
      animVar = 2; // Estirada a la escuadra con mano cambiada
      kind = 'topcorner';
    } else if (cy < 0.88 && Math.abs(lat) >= 0.95) {
      animVar = 4; // Parada baja rastrera a una mano
      kind = 'lowsweep';
    } else if (cy >= 0.88 && Math.abs(lat) < 1.1 && ball.speed < 19) {
      animVar = 5; // Embolsado aéreo protegido
      kind = 'cradle';
    }
    // Coste físico realista de cada estirada aérea y ajuste por terreno mojado
    p.fatigue = Math.min(0.95, (p.fatigue || 0) + (isLow ? 0.008 : 0.014));
    p.balance = Math.max(0.35, (p.balance ?? 1) - (isLow ? 0.12 : 0.18));
    const wetDiveMul = this.m.currentWeather === 'lluvia' ? 0.96 : 1.0;
    p.dive = {
      vx: cutVx,
      vz: side * v * wetDiveMul,
      h: isLow ? 0 : clamp(cy - 0.48, 0.04, 1.95),
      side,
      y: cy,
      pc: tc / dur,
      armReach,
      armAngle,
      shotDist,
      shotAng,
      lowDive: isLow,
    };
    p.setState('dive', dur, diveAux, animVar);
    this.m.emit('dive', { gk: p, kind, side, armReach, armAngle });
  }

  /** Comprueba si el balón impacta en el portero y resuelve la parada. */
  checkSave() {
    const p = this.gk, m = this.m, ball = m.ball;
    if (ball.lastTouch === p && m.clock - ball.kickTime < 0.4) return false;
    if (ball.lastKicker && ball.lastKicker.team === this.team && ball.kickType !== 'tackle' && ball.speed < 14) {
      return false; // cesiones y pases de compañeros: se juega con el pie / blocaje normal
    }
    if (!this.inBox(p.x, p.z)) return false;
    if (p.state === 'down' || p.state === 'kick' || p.state === 'stun') return false;
    const sp = ball.speed;
    if (sp < 4) return false;
    // Punto por el que el balón cruza el plano del portero durante este tick
    const px = m.ballPrev.x, py = m.ballPrev.y, pz = m.ballPrev.z;
    let cz, cy;
    const d0 = px - p.x, d1 = ball.x - p.x;
    if (d0 * d1 <= 0 && d0 !== d1) {
      const k = d0 / (d0 - d1);
      cz = pz + (ball.z - pz) * k;
      cy = py + (ball.y - py) * k;
    } else if (Math.abs(d1) < (ball.y < 0.72 && sp > 12 ? 0.62 : 0.48)) {
      cz = ball.z; cy = ball.y;
    } else return false;

    let dist, stretch;
    if (p.state === 'dive') {
      const s = p.dive.side;
      const isLowDive = !!(p.dive.lowDive || (p.dive.h <= 0.1) || p.animVar === 1 || p.animVar === 4);
      const backExt = p.aux === 0 ? 0.92 : 0.78;
      const fwdExt = clamp((p.dive.armReach || 1.95) * (isLowDive ? 0.76 : 0.68), 1.28, 1.72);
      const lowY = isLowDive ? Math.max(0, p.y - 0.18) : Math.max(0, p.y + 0.04);
      const highY = isLowDive ? (p.y + (p.animVar === 3 ? 1.15 : 0.76)) : (p.y + 0.62);
      const r = pointSeg(cz, cy, p.z - s * backExt, lowY, p.z + s * fwdExt, highY);
      dist = r.d;
      stretch = r.t;
      const reachTol = (isLowDive && cy < 0.78) ? 0.50 : (Math.abs(p.aux) >= 2 ? 0.42 : 0.40);
      if (dist > reachTol) return false;
    } else {
      const top = (p.state === 'jump' ? 2.45 + p.y : 2.05);
      const r = pointSeg(cz, cy, p.z, 0, p.z, top);
      dist = r.d;
      stretch = Math.abs(cz - p.z) / 0.6;
      if (dist > (cy < 0.65 ? 0.58 : 0.52)) return false;
    }
    this.resolveSave(p, sp, clamp(stretch, 0, 1), cy);
    return true;
  }

  resolveSave(p, sp, stretch, impactY = 1.0) {
    const m = this.m, ball = m.ball, rng = m.rng, dir = this.team.dir;
    const shot = ball.shot;
    const shooter = shot ? shot.shooter : ball.lastKicker;
    const distShot = shooter ? Math.hypot(shooter.x - p.x, shooter.z - p.z) : 14;
    const kSkill = clamp((p.a.porteria || 70) / 100, 0.5, 0.99);
    const ngGk = getGameplayTuning(m.gameplayMode);
    const lowDrivenPen = (shot && shot.driven && impactY < 0.65) ? ngGk.gkLowDrivenVuln * 0.45 : 0;
    const wetGlovePen = m.currentWeather === 'lluvia' ? (sp > 14 ? 0.14 : 0.07) : 0;
    const gkFatPen = clamp(p.fatigue || 0, 0, 1) * 0.08;
    const pc = clamp(0.84 - (sp - 11.5) * 0.042 - stretch * 0.32 - (distShot < (m.isFutsal ? 6.5 : 10.5) ? 0.16 : 0) - lowDrivenPen - wetGlovePen - gkFatPen + ngGk.gkReactionBoost + (kSkill - 0.75) * 0.9, 0.06, 0.94);
    this.saveCd = 0.38;
    this.threat = null;
    // Mano blanda: solo en tiros muy potentes y muy estirados (nunca en bloqueos bajos limpios)
    const weak = impactY < 0.58 ? 0 : clamp((stretch - 0.64) * 1.15, 0, 0.42) * clamp((sp - 17.5) / 12, 0, 1) * (1.55 - kSkill);
    if (rng.chance(weak)) {
      ball.vx *= 0.72; ball.vz = ball.vz * 0.7 + rng.gauss() * 1.2; ball.vy = ball.vy * 0.6 + 0.8;
      ball.lastTouch = p;
      ball.predTick = -1;
      this.saveCd = 1;
      m.emit('touch', { player: p, block: true, speed: sp, gk: true });
      return;
    }
    const lineHL = m.isFutsal ? FUTSAL_PITCH.HL : HL;
    const onLine = !!(shot && shot.team !== this.team && shot.onTarget && Math.abs(p.x) > lineHL - 1.65);
    if (shot && shot.team !== this.team) this.team.stats.saves++;
    if (rng.chance(pc)) {
      m.giveBall(p, false);
      ball.held = true;
      m.emit('save', { gk: p, shooter, catch: true, xg: shot ? shot.xg : 0, speed: sp });
      if (onLine) m.emit('goalLineSave', { player: p, team: this.team, gk: true });
    } else {
      const side = p.state === 'dive' ? p.dive.side : (ball.z >= p.z ? 1 : -1);
      const back = -dir; // hacia nuestra portería
      const tipOver = impactY > 1.78 && sp > 13.0;
      const footParry = impactY < 0.48;
      // Porteros más fiables orientan el rechazo hacia los costados o a córner (sesgo amplio FIFA 16)
      const safeParryProb = clamp(0.38 + kSkill * 0.48 - stretch * 0.32 - (distShot < 9.5 ? 0.18 : 0), 0.14, 0.92) * (0.9 + (FIFA16_TUNING.gkParryWideBias - 0.72));
      const wide = rng.chance(clamp(safeParryProb, 0.14, 0.92));
      solveGkSaveProArr(
        p.z,
        p.a.porteria || 70,
        this.team.profile.gkReach,
        this.team.profile.gkReaction,
        ball.x,
        ball.y,
        ball.z,
        ball.vx,
        ball.vy,
        ball.vz,
        dir,
        ball.z,
        impactY,
        _gkSaveOut,
      );
      const smartParry = computeGkParryVector(p, ball, dir, impactY, kSkill);
      if (tipOver) {
        // Manotazo para enviarla por encima del larguero a córner
        ball.vx = lerp(back * Math.max(2.2, Math.abs(ball.vx) * 0.24), smartParry.vx, 0.5);
        ball.vz = lerp(side * (2.2 + rng.next() * 2.6), smartParry.vz, 0.45);
        ball.vy = Math.max(smartParry.vy, 4.4 + rng.next() * 2.2);
      } else if (footParry) {
        // Parada refleja abajo con el pie hacia un lateral seguro
        ball.vx = -back * (3.5 + rng.next() * 4.5);
        ball.vz = side * (5.2 + rng.next() * 4.2);
        ball.vy = 1.2 + rng.next() * 1.8;
      } else if (wide) {
        // Rechazo dirigido hacia el costado exterior lejos de rivales (vector de desvío nativo + TacticalAI)
        ball.vx = lerp(-back * Math.max(4.5, Math.abs(ball.vx) * 0.25), lerp(_gkSaveOut[2], smartParry.vx, 0.45), 0.65);
        ball.vz = Math.abs(_gkSaveOut[4]) > 4.5 ? Math.sign(side) * Math.abs(_gkSaveOut[4]) : lerp(side * (6.2 + rng.next() * 3.4), smartParry.vz, 0.55);
        ball.vy = _gkSaveOut[3] + rng.next() * 1.6;
      } else {
        // Rechazo al centro por disparo potente a quemarropa o parada muy forzada
        ball.vx = -back * (4.5 + rng.next() * 5.5);
        ball.vz = side * (1.2 + rng.next() * 3.5);
        ball.vy = 1.8 + rng.next() * 3.0;
      }
      if (p.state === 'free') {
        if (footParry) {
          p.facing = Math.atan2((ball.z - p.z) * 0.35, dir * Math.max(4, Math.abs(ball.x - p.x)));
          p.dive = { vx: dir * 0.65, vz: side * 2.5, h: 0.04, side, y: impactY, pc: 0.35 };
          p.setState('dive', 0.38, side, 1);
          m.emit('dive', { gk: p });
        } else if (impactY > 1.75) {
          p.jumpH = 0.38;
          p.setState('jump', 0.44, 1);
        } else {
          const tc = 0.18, dur = 0.46;
          p.facing = Math.atan2((ball.z - p.z) * 0.35, dir * Math.max(4, Math.abs(ball.x - p.x)));
          p.dive = {
            vx: dir * 0.55,
            vz: side * 2.35,
            h: clamp(impactY - 0.55, 0.08, 0.65),
            side,
            y: impactY,
            pc: tc / dur,
          };
          p.setState('dive', dur, impactY > 1.3 ? side * 2 : side);
          m.emit('dive', { gk: p });
        }
      }
      ball.x = p.x - back * 0.35;
      ball.spinY = 0; ball.lift = 0;
      ball.lastTouch = p;
      ball.kickType = 'save';
      ball.passTarget = null;
      ball.offside = null;
      ball.shot = null;
      ball.predTick = -1;
      p.cooldownControl = 0.3;
      m.emit('save', { gk: p, shooter, catch: false, xg: shot ? shot.xg : 0, speed: sp });
      if (onLine) m.emit('goalLineSave', { player: p, team: this.team, gk: true });
    }
  }

  /** Reacción al lanzamiento de un penalti (con duelo psicológico C++20 #32). */
  penaltyDive(userSide) {
    const p = this.gk, m = this.m, ball = m.ball, rng = m.rng, prof = this.team.profile;
    const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
    const gx = -F.HL * this.team.dir;
    this.handled = ball.kickId;
    this.threat = null;
    const g = predictGoalCross(ball, gx, 2);
    const shooter = ball.lastKicker;
    const gkStat = p.a.porteria || 70;
    const pressure = clamp(m.clock / Math.max(1, m.halfDuration * 2), 0.35, 1.0);
    solvePenaltyMindgameArr(
      shooter ? (shooter.a.tiro || 74) : 74,
      shooter ? (shooter.a.control || 74) : 74,
      gkStat,
      clamp(0.45 + (prof.gkReaction ? (0.3 - prof.gkReaction) : 0.1), 0.3, 0.9),
      pressure,
      0,
      g ? Math.sign(g.z || 1) : 1,
      rng.next() * 2 - 1,
      _penOut,
    );
    const read = clamp(0.32 + (gkStat - 70) * 0.008 + (prof.gkReach - 0.84) * 0.9 - (_penOut[3] > 0.5 ? 0.08 : 0), 0.2, 0.66);
    const diveMax = m.isFutsal ? F.GOAL_HW - 0.28 : 2.85;
    let cz, cy;
    if (userSide !== undefined && userSide !== null) {
      cz = userSide * (m.isFutsal ? F.GOAL_HW - 0.35 : 2.6); cy = g ? g.y : 0.8;
    } else if (g && rng.chance(read)) {
      cz = clamp(g.z, -diveMax, diveMax); cy = g.y;
    } else if (rng.chance(0.14)) {
      return; // se queda en el centro
    } else {
      cz = Math.sign(_penOut[0] || (rng.chance(0.5) ? 1 : -1)) * clamp(Math.abs(_penOut[0]) || (diveMax * 0.85), m.isFutsal ? 1.05 : 1.8, diveMax);
      cy = clamp(_penOut[1] || 0.9, 0.25, m.isFutsal ? F.GOAL_H - 0.35 : 1.65);
    }
    this.launchSave(p, cz, cy, g ? g.t * 0.85 : 0.45);
  }

  /** Con el balón en su poder: lo bloca y lo pone en juego. */
  withBall(dt) {
    const p = this.gk, m = this.m, ball = m.ball, team = this.team, dir = team.dir, rng = m.rng;
    const it = p.intent;
    if (m.setPiece && m.setPiece.taker === p) return;
    if (p.state === 'kick') return;
    const isUser = m.controlled === p || m.remoteControlled === p;
    if (!ball.held) {
      // Con los pies (cesión o balón fuera del área): pase seguro o balón largo
      if (p.state === 'free' && !isUser) this.distribute(true);
      return;
    }
    // En Fútbol Sala, si el usuario sale del área o mueve al arquero, el balón baja a los pies para jugar libremente
    if (m.isFutsal && isUser && !this.inBox(p.x, p.z)) {
      ball.held = false;
      if (p.state === 'hold') p.setState('free');
      return;
    }
    if (p.state === 'free') p.setState('hold', 0, 0, Math.floor(rng.next() * 3));
    if (p.state !== 'hold') return;
    this.holdT += dt;
    // Alterna posturas naturales con balón en mano: guardia, rebote en césped y ordenando al equipo
    if (this.holdT < 0.9) p.animVar = 0;
    else if (this.holdT < 2.2) p.animVar = (p.animVar === 2 ? 2 : 1);
    else p.animVar = 2;
    const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
    if (isUser) {
      // En Fútbol Sala el arquero no queda encerrado en el área ni forzado a soltar el balón
      if (m.isFutsal) {
        it.face = dir > 0 ? 0 : Math.PI;
        return;
      }
      // El usuario decide el saque; si no hace nada, el portero saca solo
      const u = clamp(p.x * dir, -HL + 1.5, -HL + BOX_D - 2.5);
      p.x = u * dir;
      p.z = clamp(p.z, -BOX_HW + 2, BOX_HW - 2);
      if (this.holdT > 4.5) this.distribute(false);
      return;
    }
    // Avanza unos pasos hacia el borde del área pequeña
    const tx = (-F.HL + (m.isFutsal ? 3.5 : 7)) * dir, tz = clamp(p.z, m.isFutsal ? -3 : -6, m.isFutsal ? 3 : 6);
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d > 0.5) { it.mx = dx / d; it.mz = dz / d; it.speed = 0.6; } else { it.mx = 0; it.mz = 0; it.speed = 0; }
    it.sprint = false;
    it.face = dir > 0 ? 0 : Math.PI;
    if (this.holdT > 1.3 + (p.ai.wait ?? (p.ai.wait = rng.next() * 1.2))) {
      p.ai.wait = undefined;
      this.distribute(false);
    }
  }

  distribute(feet) {
    const p = this.gk, m = this.m, ball = m.ball, team = this.team, dir = team.dir, rng = m.rng;
    const mates = [];
    let idx = 0;
    for (const t of team.players) {
      if (t === p) continue;
      if (idx >= 10) break;
      const open = Act.nearestOpponentDist(team, t.x, t.z);
      _mateBuf5[idx * 5] = t.x;
      _mateBuf5[idx * 5 + 1] = t.z;
      _mateBuf5[idx * 5 + 2] = t.vx;
      _mateBuf5[idx * 5 + 3] = t.vz;
      _mateBuf5[idx * 5 + 4] = open;
      mates.push(t);
      idx++;
    }
    const pressDist = Act.nearestOpponentDist(team, p.x, p.z);
    solveGkDistributionVisionArr(
      p.x, p.z, dir, pressDist,
      _mateBuf5, idx,
      p.a.pase || 68, p.a.porteria || 70,
      _distOut,
    );
    const bestIdx = _distOut[0] | 0;
    const distMode = _distOut[1] | 0;
    const best = (bestIdx >= 0 && bestIdx < mates.length) ? mates[bestIdx] : null;
    if (p.state === 'hold') p.setState('free');
    if (best && distMode <= 1) {
      const targetPos = { x: _distOut[2], z: _distOut[3] };
      const distT = Math.hypot(best.x - p.x, best.z - p.z);
      if (!feet && distMode === 0 && distT < 29) {
        Act.gkThrow(m, p, { target: best, point: targetPos, power: clamp(distT / 32, 0.35, 0.72) });
      } else {
        ball.held = false;
        ball.y = 0.11;
        ball.x = p.x + p.dirX * 0.5; ball.z = p.z + p.dirZ * 0.5;
        Act.pass(m, p, { target: best, point: targetPos, power: clamp(distT / 44, 0.38, 0.75) });
      }
    } else {
      let far = best;
      if (!far) {
        let fu = -99;
        for (const t of team.players) {
          if (t === p) continue;
          const s = t.u + rng.next() * 12;
          if (s > fu) { fu = s; far = t; }
        }
      }
      if (m.isFutsal) {
        // En pabellón indoor se sale siempre raso o con lanzamiento bajo de mano (evita balones al techo)
        const farDist = far ? Math.hypot(far.x - p.x, far.z - p.z) : 12;
        if (!feet && farDist < 22) {
          Act.gkThrow(m, p, { target: far, power: clamp(farDist / 26, 0.35, 0.68) });
        } else {
          ball.held = false;
          ball.y = 0.098;
          ball.x = p.x + p.dirX * 0.5; ball.z = p.z + p.dirZ * 0.5;
          Act.pass(m, p, { target: far, power: clamp(farDist / 28, 0.42, 0.78), driven: true });
        }
      } else if (!feet) {
        Act.dropKick(m, p, { target: far, power: 0.85 });
      } else {
        ball.held = false;
        ball.y = 0.11;
        ball.x = p.x + p.dirX * 0.5; ball.z = p.z + p.dirZ * 0.5;
        Act.lob(m, p, { target: far, power: 1 });
      }
    }
    this.holdT = 0;
  }
}
