// Reglamento: balón fuera, goles, fuera de juego, faltas, tarjetas y la
// colocación de los jugadores en cada saque.

import { clamp, angDiff } from '../core/MathUtils.js';
import { PITCH, FUTSAL_PITCH, BALL, STATE } from '../core/Config.js';
import { LINE_OF } from '../data/TeamsData.js';
import { predictGoalCross } from './Physics.js';
import * as Act from './Actions.js';
import { decide } from './PlayerAI.js';
import { GESTURE } from './Referee.js';
import { evaluateDissentYellowCard, evaluateVARReview, ensureRealismState } from './MatchController.js';
import { computeTimeWastingBehavior } from './TacticalAI.js';
import {
  solveFreeKickWallArr,
  evalAdvantagePlayProArr,
  evalRefereePersonalityCallArr,
  solveCornerRoutineProArr,
  solvePenaltyMindgameArr,
  evalGkWallCoordArr,
  solveThrowInTacticsArr,
} from './PhysicsBridge.js';

const { HL, HW, GOAL_HW, GOAL_H, BOX_D, BOX_HW, SIX_D, PEN_SPOT, CIRCLE_R } = PITCH;
const _fkOut = new Float64Array(5);
const _advOut = new Float64Array(3);
const _refOut = new Float64Array(4);
const _corBuf4 = new Float64Array(44);
const _corOut = new Float64Array(5);
const _penAtkOut = new Float64Array(4);
const _wallOut = new Float64Array(4);
const _thrBuf4 = new Float64Array(44);
const _thrOut = new Float64Array(4);

export class MatchRules {
  constructor(match) {
    this.m = match;
  }

  // -------------------------------------------------------------------------
  // Golpeos: foto del fuera de juego y registro de tiros
  // -------------------------------------------------------------------------
  onKick(p, meta) {
    const m = this.m, ball = m.ball;
    const sp = m.setPiece;
    let noOffside = m.isFutsal || meta.type === 'tackle' || !!meta.shot?.isPen;
    const spType = sp ? sp.type : null;
    if (sp) {
      if (sp.type === 'THROW_IN' || sp.type === 'CORNER' || sp.type === 'GOAL_KICK' || sp.type === 'PENALTY' || sp.type === 'KICKOFF') {
        noOffside = true;
      }
      if (sp.type === 'THROW_IN') ball.entering = true;
      m.setPieceTaken(p, meta);
    }
    ball.lastKickSetPiece = spType;
    ball.offside = null;
    ball.lastPassOffsideClose = false;
    if (!noOffside) {
      const team = p.team, dir = team.dir;
      let a = -99, c = -99;
      let defA = null, defC = null;
      const opp = team.opponent.players;
      for (let i = 0; i < opp.length; i++) {
        const u = opp[i].x * dir;
        if (u > a) { c = a; defC = defA; a = u; defA = opp[i]; }
        else if (u > c) { c = u; defC = opp[i]; }
      }
      const line = Math.max(c, ball.x * dir, 0);
      const lineX = line * dir;
      let set = null;
      let closeCall = false;
      for (const t of team.players) {
        if (t === p) continue;
        const margin = t.x * dir - line;
        if (margin > -0.35 && margin <= 1.4 && (meta.type === 'pass' || meta.type === 'through' || meta.type === 'lob' || meta.type === 'cross' || meta.type === 'header')) {
          closeCall = true;
        }
        if (margin > 0.28) (set || (set = [])).push({ p: t, x: t.x, z: t.z, lineX, margin, defender: defC ? defC.data.short : '' });
      }
      if (set) ball.offside = { team, set, lineX, passer: p };
      ball.lastPassOffsideClose = closeCall;
    }
    if (p && p.matchStats) {
      if (meta.type === 'pass' || meta.type === 'through' || meta.type === 'lob' || meta.type === 'cross') {
        p.matchStats.passes = (p.matchStats.passes || 0) + 1;
      } else if (meta.type === 'shot') {
        p.matchStats.shots = (p.matchStats.shots || 0) + 1;
      }
    }
    if (meta.type === 'shot' && meta.shot) {
      const team = p.team;
      team.stats.shots++;
      const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
      const g = predictGoalCross(ball, F.HL * team.dir, 3);
      const on = !!g && Math.abs(g.z) < F.GOAL_HW - 0.05 && g.y < F.GOAL_H - 0.05;
      meta.shot.onTarget = on;
      if (on) team.stats.onTarget++;
      const speedKmh = Math.round(Math.hypot(ball.vx, ball.vy, ball.vz) * 3.6);
      const entry = {
        side: team.side,
        x: +(ball.x * team.dir).toFixed(2),
        z: +(ball.z * team.dir).toFixed(2),
        xg: +meta.shot.xg.toFixed(3),
        onTarget: on,
        kind: meta.shot.kind,
        perfect: !!meta.shot.perfect,
        speedKmh,
        minute: m.minute() + 1,
        goal: false,
      };
      m.shotsLog.push(entry);
      if (m.training) m.training.shots++;
      if (m.advantage && m.advantage.team === team) m.advantage = null;
      m.lastShooter = { player: p, team, time: m.clock, xg: meta.shot.xg, onTarget: on, logIdx: m.shotsLog.length - 1 };
      m.emit('shot', { player: p, team, xg: meta.shot.xg, onTarget: on, kind: meta.shot.kind, dist: meta.shot.dist, speedKmh, perfect: !!meta.shot.perfect });
    }
    // El control pasa al destinatario para que el usuario pueda recibir (incluidos córners/centros a balón parado)
    if (m.userTeam === p.team && meta.target && (!sp || sp.type === 'CORNER' || (sp.type === 'FREE_KICK' && !sp.direct))) {
      m.setControlled(meta.target);
    }
    if (m.remoteTeam === p.team && meta.target && (!sp || sp.type === 'CORNER' || (sp.type === 'FREE_KICK' && !sp.direct))) {
      m.setRemoteControlled(meta.target);
    }
  }

  /**
   * Un jugador toca el balón. Devuelve true si se ha pitado fuera de juego.
   */
  /** Determina si un jugador en posición ilegal interfiere activamente en la jugada (evita pitar offside pasivo). */
  isOffsideInterfering(entry, receiver, ball) {
    if (!entry || !entry.p) return false;
    const op = entry.p;
    // Participación directa: toca o recibe el balón
    if (op === receiver) return true;
    // Interferencia en la línea de tiro/pase o estorbo inmediato al portero o defensor cercano
    if (ball.passTarget === op && Math.hypot(ball.x - op.x, ball.z - op.z) < 4.5) return true;
    const dBall = Math.hypot(ball.x - op.x, ball.z - op.z);
    if (dBall < 2.2) return true;
    const oppGk = op.team?.opponent?.gk;
    if (oppGk && ball.kickType === 'shot' && Math.hypot(oppGk.x - op.x, oppGk.z - op.z) < 3.6) return true;
    return false;
  }

  onTouch(p) {
    const m = this.m, ball = m.ball, off = ball.offside;
    if (m.isFutsal || !off) return false;
    if (off.team !== p.team) {
      ball.offside = null;
      ball.lastPassOffsideClose = false;
      return false;
    }
    if (m.state !== STATE.PLAYING) return false;
    if (ball.lastKickSetPiece === 'PENALTY' || ball.lastKickSetPiece === 'CORNER' || ball.lastKickSetPiece === 'THROW_IN' || ball.lastKickSetPiece === 'GOAL_KICK' || ball.lastKickSetPiece === 'KICKOFF') {
      ball.offside = null;
      ball.lastPassOffsideClose = false;
      return false;
    }
    let passiveCount = 0;
    for (const e of off.set) {
      if (this.isOffsideInterfering(e, p, ball)) {
        this.offside(e.p, e.x, e.z, e.margin ?? 0.6, e.lineX ?? off.lineX ?? e.x, e.defender || '');
        return true;
      }
      passiveCount++;
    }
    if (passiveCount > 0) {
      off.passive = true;
      ball.offside = null;
      ball.lastPassOffsideClose = false;
      m.emit('offsidePassive', { receiver: p, team: p.team, count: passiveCount, lineX: off.lineX });
    }
    return false;
  }

  offside(p, x, z, margin = 0.6, lineX = x, defender = '') {
    const m = this.m;
    const isTight = margin <= 1.1;
    if (m.external && !m.varCheck && isTight && m.rng.chance(0.24)) {
      m.ball.offside = null;
      m.ball.lastPassOffsideClose = false;
      m.triggerVarCheck('FUERA DE JUEGO', p.team, `Revisando posición de ${p.data.short} (${margin.toFixed(2)}m)`, () => {
        if (m.rng.chance(0.28)) {
          p.cooldownControl = 0;
          if (!m.ball.owner && Math.hypot(m.ball.x - p.x, m.ball.z - p.z) < 6) {
            m.giveBall(p, false);
          }
          return { decision: 'ANULADO', detail: `${p.data.short} estaba habilitado · ¡SIGA!` };
        }
        p.team.stats.offsides++;
        m.ball.owner = null;
        m.ball.passTarget = null;
        m.referee.flag(lineX);
        m.referee.signal(GESTURE.whistle, 1.4);
        m.deadBall(STATE.OFFSIDE, 1.2, { type: 'FREE_KICK', team: p.team.opponent, x: clamp(x, -HL + 1, HL - 1), z: clamp(z, -HW + 1, HW - 1), indirect: true });
        m.addStoppage(0.35);
        if (p.state === 'free') p.setState('gesture', 1.25, -2);
        m.emit('offside', { player: p, team: p.team, x, z, lineX, margin, defender });
        m.emit('whistle', { kind: 'short' });
        return { decision: 'CONFIRMADO', detail: `Fuera de juego confirmado · ${p.data.short} (+${margin.toFixed(2)}m)` };
      });
      return;
    }
    p.team.stats.offsides++;
    m.ball.offside = null;
    m.ball.lastPassOffsideClose = false;
    m.ball.owner = null;
    m.ball.passTarget = null;
    m.referee.flag(lineX);
    m.referee.signal(GESTURE.whistle, 1.4);
    m.deadBall(STATE.OFFSIDE, 1.2, { type: 'FREE_KICK', team: p.team.opponent, x: clamp(x, -HL + 1, HL - 1), z: clamp(z, -HW + 1, HW - 1), indirect: true });
    m.addStoppage(0.35);
    if (p.state === 'free') p.setState('gesture', 1.25, -2);
    const lateFlag = !m.isFutsal && margin <= 1.35 && Math.abs(x) > HL - 34;
    m.emit('offside', { player: p, team: p.team, x, z, lineX, margin, defender, lateFlag });
    m.emit('whistle', { kind: 'short' });
  }

  // -------------------------------------------------------------------------
  // Balón fuera y goles
  // -------------------------------------------------------------------------
  checkBall() {
    const m = this.m, b = m.ball;
    if (m.targetMode || m.isFutsal) return;
    if (b.held) return;
    const R = BALL.R;
    if (b.entering) {
      // Tras un saque de banda el balón sale de fuera del campo: aún no cuenta
      if (Math.abs(b.z) < HW && Math.abs(b.x) < HL) b.entering = false;
      else if (m.clock - b.kickTime > 1.2) b.entering = false;
      else return;
    }
    const last = b.lastTouch ? b.lastTouch.team : m.teams[0];
    if (b.inNet && Math.abs(b.x) > HL + R) {
      const scoring = m.teams[0].dir === b.inNet ? m.teams[0] : m.teams[1];
      m.goal(scoring);
      return;
    }
    if (Math.abs(b.z) > HW + R && Math.abs(b.x) <= HL + R) {
      const x = clamp(b.x, -HL + 0.5, HL - 0.5), z = Math.sign(b.z) * HW;
      const restartTeam = last.opponent;
      const tw = computeTimeWastingBehavior(m, restartTeam);
      const extraDelay = tw.active ? 0.35 : 0;
      if (tw.active && m.addStoppage) m.addStoppage(tw.delaySec);
      if (tw.active && !m.training && m.rng.chance(0.08)) {
        const offender = restartTeam.players.find((pl) => !pl.isGK && !pl.sentOff && pl.yellow < 1);
        if (offender) {
          offender.yellow = (offender.yellow || 0) + 1;
          restartTeam.stats.yellow = (restartTeam.stats.yellow || 0) + 1;
          if (m.referee) m.referee.recordFoul(restartTeam.side, true);
          ensureRealismState(m).timeWastingBookings++;
          m.emit('card', { player: offender, team: restartTeam, card: 'yellow', reason: 'time_wasting' });
        }
      }
      m.referee.signal(GESTURE.point, 1.2);
      m.deadBall(STATE.BALL_OUT, 0.8 + extraDelay, { type: 'THROW_IN', team: restartTeam, x, z });
      m.emit('out', { kind: 'THROW_IN', team: restartTeam, lastKicker: b.lastKicker, kickType: b.kickType, timeWasting: tw.active });
      return;
    }
    if (Math.abs(b.x) > HL + R && !b.inNet) {
      const s = Math.sign(b.x);
      const defending = m.teams[0].dir === -s ? m.teams[0] : m.teams[1];
      const kz = b.z >= 0 ? 1 : -1;
      m.referee.signal(GESTURE.point, 1.2);
      if (last === defending) {
        defending.opponent.stats.corners++;
        m.deadBall(STATE.BALL_OUT, 0.9, { type: 'CORNER', team: defending.opponent, x: s * HL, z: kz * HW });
        m.emit('out', { kind: 'CORNER', team: defending.opponent });
      } else {
        const tw = computeTimeWastingBehavior(m, defending);
        const extraDelay = tw.active ? 0.45 : 0;
        if (tw.active && m.addStoppage) m.addStoppage(tw.delaySec);
        if (tw.active && !m.training && defending.gk && defending.gk.yellow < 1 && m.rng.chance(0.10)) {
          defending.gk.yellow = (defending.gk.yellow || 0) + 1;
          defending.stats.yellow = (defending.stats.yellow || 0) + 1;
          if (m.referee) m.referee.recordFoul(defending.side, true);
          ensureRealismState(m).timeWastingBookings++;
          m.emit('card', { player: defending.gk, team: defending, card: 'yellow', reason: 'time_wasting' });
        }
        m.deadBall(STATE.BALL_OUT, 0.9 + extraDelay, { type: 'GOAL_KICK', team: defending, x: s * (HL - SIX_D), z: kz * 5.5 });
        if (m.lastShooter && m.clock - m.lastShooter.time < 2.5 && m.lastShooter.xg > 0.16 && m.lastShooter.player.state === 'free') {
          m.lastShooter.player.setState('gesture', 0.95, -1);
        }
        m.emit('out', { kind: 'GOAL_KICK', team: defending, lastKicker: b.lastKicker, kickType: b.kickType, timeWasting: tw.active });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Faltas y tarjetas
  // -------------------------------------------------------------------------
  foul(offender, victim, info) {
    const m = this.m, rng = m.rng;
    if (!offender || !victim || offender.sentOff || victim.sentOff) return;
    if (m.state !== STATE.PLAYING || m.arcadeMode === 'nofoul' || m.targetMode) return;
    const team = offender.team;
    const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
    const x = clamp(victim.x, -F.HL + 0.5, F.HL - 0.5), z = clamp(victim.z, -F.HW + 0.5, F.HW - 0.5);
    const dir = team.dir;
    let coverers = 0;
    for (const d of team.players) {
      if (d.isGK || d === offender) continue;
      if (d.x * dir < victim.x * dir - 1) coverers++;
    }
    const lastMan = coverers === 0 && victim.x * dir < -F.HL + (m.isFutsal ? 14 : 30) && Math.abs(victim.z) < (m.isFutsal ? 10 : 18) && !info.noBall && !info.handball;
    const aiBias = m.ais?.[team.side]?.coachPlan?.tacticalFoulBias || 0;
    const tactical = !lastMan && !info.noBall && !info.handball && victim.x * dir > (m.isFutsal ? -8 : -14) && victim.x * dir < (m.isFutsal ? 12 : 26) && coverers <= 1 && victim.speed > (4.2 - aiBias * 1.1) && (info.behind || info.late || (aiBias > 0.2 && rng.chance(aiBias * 0.4)));
    if (tactical && !m.training) ensureRealismState(m).tacticalFouls++;
    const sevBoost = info.cardSeverity ? Math.max(0, info.cardSeverity - 1) * 0.14 : 0;
    const danger = Math.max(0, (info.relativeSpeed || 0) - 3) * 0.025 + sevBoost;
    const u = x * dir;
    const penalty = m.isFutsal
      ? Math.hypot(u + FUTSAL_PITCH.HL, z) <= FUTSAL_PITCH.BOX_R
      : (u <= -HL + BOX_D && Math.abs(z) <= BOX_HW);
    const hl = m.currentHalfLen ? m.currentHalfLen() : 300;
    const timeNorm = clamp(((m.half - 1) * 0.5) + (m.time / Math.max(1, hl)) * 0.5, 0, 1);
    const sevRaw = clamp((info.cardSeverity || (info.slide ? 2 : 1)) + (info.behind ? 0.65 : 0) + (info.late ? 0.35 : 0), 0.3, 3.6);
    const refSideIdx = team.side === 1 ? 1 : 0;
    const prevFouls = m.referee ? m.referee.teamFouls[refSideIdx] : team.stats.fouls;
    const prevYellows = m.referee ? m.referee.teamYellows[refSideIdx] : team.stats.yellow;
    evalRefereePersonalityCallArr(
      m.referee ? m.referee.strictness : 0.55,
      timeNorm,
      Math.abs(m.teams[0].score - m.teams[1].score),
      sevRaw,
      prevFouls,
      prevYellows,
      penalty ? 1 : 0,
      lastMan ? 1 : 0,
      Math.abs(m.momentum || 0),
      _refOut,
    );
    const strictMul = _refOut[0];
    const pY = (info.handball ? 0.14 : 0.12 + (info.slide ? 0.26 : 0) + (info.behind ? 0.2 : 0) + (info.late ? 0.12 : 0) + (info.noBall ? 0.15 : 0) + danger) * strictMul;
    const pR = (info.handball ? 0 : (info.slide && info.behind ? 0.07 : 0.004) + (info.late && !info.ballFirst ? 0.025 : 0) + (lastMan ? 0.3 : 0) + (info.cardSeverity >= 3 ? 0.08 : 0)) * strictMul;
    const r = rng.next();
    let card = null;
    if (r < pR || (_refOut[1] >= 2.8 && lastMan)) card = 'red';
    else if (r < pR + pY || tactical || evaluateDissentYellowCard(m, offender)) card = 'yellow';
    if (card === 'yellow' && offender.yellow >= 1) card = 'second';
    if (m.referee) m.referee.recordFoul(team.side, !!card);
    const b = m.ball;
    const hard = !info.handball && !!(info.slide || info.behind || (info.relativeSpeed || 0) > 5.5);

    // Ley de la ventaja evaluada con valor espacial/numérico (C++20 #27)
    if (!penalty && !info.handball && card !== 'red' && card !== 'second' && !m.advantage) {
      let minMate = 99, minOpp = 99, nearbyAtk = 0, nearbyDef = 0;
      for (const q of victim.team.players) {
        if (q === victim || q.isGK) continue;
        const d = Math.hypot(q.x - b.x, q.z - b.z);
        if (d < minMate) minMate = d;
        if (d < 14) nearbyAtk++;
      }
      for (const o of team.players) {
        const d = Math.hypot(o.x - b.x, o.z - b.z);
        if (d < minOpp) minOpp = d;
        if (d < 14) nearbyDef++;
      }
      const mateHasBall = !!(b.owner && b.owner.team === victim.team && b.owner !== victim);
      const victimKeeps = b.owner === victim && sevRaw < 2.25 && !info.behind;
      const carrier = mateHasBall ? b.owner : victim;
      const dangerZone = clamp((x * victim.team.dir + HL) / (2 * HL), 0, 1);
      // En el tercio ofensivo cerca del área penal, penalizar menos la ventaja si hay compañero libre
      const fkDanger = (x * victim.team.dir > HL - 28 && Math.abs(z) < 20) ? 0.65 : (dangerZone * 0.25);
      evalAdvantagePlayProArr(
        x, z, victim.team.dir, carrier.vx, carrier.vz, sevRaw,
        fkDanger, nearbyAtk, nearbyDef, minOpp, timeNorm, _advOut,
      );
      const looseAdvantage = !b.owner && minMate < 5.0 && minMate + 0.85 < minOpp;
      const keepsBall = mateHasBall || victimKeeps || looseAdvantage;
      if (keepsBall && _advOut[0] > 0.5) {
        if (!victimKeeps) victim.setState('stun', 0.48, 2);
        else victim.balance = Math.max(0.35, (victim.balance ?? 1) - 0.18);
        const advDur = clamp(_advOut[1], 1.8, Math.max(2.6, _refOut[2] || 3.1));
        m.advantage = {
          offender, victim, card, penalty: false, tactical, hard,
          x, z, t: advDur, team: victim.team,
        };
        if (m.referee) {
          m.referee.recordAdvantage(false);
          m.referee.signal(GESTURE.advantage, 2.0);
        }
        m.emit('advantage', { team: victim.team, offender, victim, value: _advOut[2], duration: advDur });
        return;
      }
    }

    this.applyFoulStop(offender, victim, card, penalty, x, z, team, tactical, hard);
  }

  triggerAdvantageFoul(adv) {
    if (!adv || this.m.state !== STATE.PLAYING) return;
    if (this.m.referee) this.m.referee.recordAdvantage(true);
    this.applyFoulStop(adv.offender, adv.victim, adv.card, false, adv.x, adv.z, adv.offender.team, !!adv.tactical, !!adv.hard);
  }

  applyFoulStop(offender, victim, card, penalty, x, z, team, tactical = false, hard = false) {
    const m = this.m;
    const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
    team.stats.fouls++;
    team.stats.periodFouls = (team.stats.periodFouls || 0) + 1;
    let doublePenalty = false;
    if (m.isFutsal && !penalty && team.stats.periodFouls >= 6) {
      penalty = true;
      doublePenalty = true;
    }
    const tw = computeTimeWastingBehavior(m, team);
    if (tw.active && m.addStoppage) m.addStoppage(tw.delaySec);
    const hitAng = Math.atan2(offender.z - victim.z, offender.x - victim.x);
    const fromBehind = Math.abs(angDiff(victim.facing, hitAng)) > 1.9;
    const victimVar = fromBehind ? 1 : (tactical && !hard) ? 2 : 0;
    victim.setState('down', hard ? 1.95 : 1.45, 0, victimVar);
    if (offender.state === 'free') {
      const gAux = (!card && !penalty) ? 7 : -2;
      offender.setState('gesture', card ? 1.75 : 1.35, gAux);
    }
    // Un compañero cercano al infractor protesta brevemente si es tarjeta o penalti
    if (card || penalty) {
      const protester = this.nearestOutfield(team, x, z, (q) => q !== offender && q.state === 'free');
      if (protester && Math.hypot(protester.x - x, protester.z - z) < 14) {
        protester.facing = Math.atan2(z - protester.z, x - protester.x);
        protester.setState('gesture', 1.45, -2);
      }
    }
    if (penalty && !doublePenalty) {
      const penVar = evaluateVARReview(m, 'penalty', { teamSide: victim.team.side });
      if (penVar && penVar.overturned) {
        penalty = false;
        // Reglamento: si el VAR anula el penalti por infracción previa fuera del área,
        // el tiro libre se saca SIEMPRE fuera del área grande, nunca dentro.
        const defDir = team.dir;
        if (x * defDir <= -HL + BOX_D && Math.abs(z) <= BOX_HW) {
          x = clamp((-HL + BOX_D + 1.35) * defDir, -HL + 2, HL - 2);
        }
      }
    } else if (card === 'red') {
      const redVar = evaluateVARReview(m, 'red', { teamSide: team.side });
      if (redVar && redVar.overturned) card = offender.yellow >= 1 ? 'second' : 'yellow';
    }
    if (card === 'yellow') {
      offender.yellow++;
      team.stats.yellow++;
    } else if (card === 'second') {
      offender.yellow++;
      team.stats.yellow++;
      team.stats.red++;
    } else if (card === 'red') {
      team.stats.red++;
    }
    const b = m.ball;
    const dir = team.dir;
    b.owner = null;
    b.held = false;
    b.passTarget = null;
    b.offside = null;
    b.lastPassOffsideClose = false;
    b.lastKickSetPiece = null;
    b.vx *= 0.25; b.vz *= 0.25;
    m.advantage = null;
    const rx = clamp(x + (dir > 0 ? 2.4 : -2.4), -F.HL + 2.2, F.HL - 2.2);
    const rz = clamp(z + (z > 0 ? -2.0 : 2.0), -F.HW + 2.0, F.HW - 2.0);
    m.refSpot = { x: rx, z: rz, lookX: offender.x, lookZ: offender.z };
    const atkDir = victim.team.dir;
    const dGoal = Math.hypot(F.HL * atkDir - x, z);
    const nearBox = !penalty && (m.isFutsal
      ? (dGoal < 14 && Math.abs(z) < 10 && dGoal > 7.4)
      : (dGoal < 25 && Math.abs(z) < 20 && dGoal > 13));
    m.foulInfo = { offender, victim, card, penalty, doublePenalty, periodFouls: team.stats.periodFouls, tactical, hard, nearBox, x, z };
    const next = penalty
      ? { type: 'PENALTY', team: victim.team, doublePenalty }
      : { type: 'FREE_KICK', team: victim.team, x, z };
    m.deadBall(STATE.FOUL, card ? 2.6 : (hard ? 1.6 : 1.25), next);
    m.addStoppage(card ? 1.25 : 0.65);
    if (Math.abs(z) > F.HW - (m.isFutsal ? 3 : 6)) m.referee.flag(x);
    m.emit('whistle', { kind: 'long' });
    m.emit('foul', { offender, victim, card, penalty, doublePenalty, periodFouls: team.stats.periodFouls, tactical: tactical && !penalty, nearBox, hard, team });
  }

  /** A mitad de la pausa por falta: el árbitro enseña la tarjeta. */
  showCard() {
    const m = this.m, f = m.foulInfo;
    if (!f || !f.card || f.shown) return;
    f.shown = true;
    const dx = f.offender.x - m.referee.ref.x, dz = f.offender.z - m.referee.ref.z;
    const d = Math.hypot(dx, dz) || 1;
    m.refSpot = {
      x: clamp(f.offender.x - (dx / d) * 2.2, -HL + 3, HL - 3),
      z: clamp(f.offender.z - (dz / d) * 2.2, -HW + 3, HW - 3),
      lookX: f.offender.x,
      lookZ: f.offender.z,
    };
    m.referee.signal(f.card === 'yellow' ? GESTURE.yellow : GESTURE.red, 1.85);
    m.emit('card', { player: f.offender, card: f.card, team: f.offender.team });
  }

  /** Al terminar la pausa: el expulsado abandona el campo. */
  applyCard() {
    const m = this.m, f = m.foulInfo;
    if (!f) return;
    if (f.card === 'red' || f.card === 'second') {
      const p = f.offender, team = p.team;
      p.sentOff = true;
      team.remove(p);
      if (p.isGK && team.players.length) {
        // Un jugador de campo se pone bajo palos
        const sub = team.players.reduce((a, b) => ((a.a.defensa + a.a.fisico) > (b.a.defensa + b.a.fisico) ? a : b));
        sub.isGK = true;
        sub.role = 'GK';
        sub.slot = { role: 'GK', d: -0.5, w: 0 };
        sub.a.porteria = 52;
        team.gk = sub;
      }
      if (m.controlled === p) m.setControlled(null);
    }
    m.foulInfo = null;
    m.refSpot = null;
  }

  // -------------------------------------------------------------------------
  // Colocación para los saques
  // -------------------------------------------------------------------------

  /** Coloca a los dos equipos según su táctica con el balón en (bx,bz). */
  placeGeneric(team, bx, bz, minDist, opts = {}) {
    const m = this.m, ball = m.ball;
    ball.x = bx; ball.z = bz;
    const order = [team.opponent, team];
    for (const T of order) {
      const ai = m.ais[T.side], dir = T.dir;
      ai.attackness = T === team ? (opts.attack ?? 0.8) : (opts.defend ?? 0.15);
      ai.computeShape();
      for (const p of T.players) {
        if (p.isGK) {
          const gkX = m.isFutsal ? (-FUTSAL_PITCH.HL + 1.1) * dir : (-HL + 2.5) * dir;
          p.place(gkX, clamp(bz * 0.05, -1.6, 1.6), dir > 0 ? 0 : Math.PI);
          continue;
        }
        ai.anchor(p);
        let u = p.ai.au, v = p.ai.av;
        if (m.isFutsal) {
          // ai.anchor() ya devuelve coordenadas nativas de FUTSAL_PITCH
          u = clamp(u, -FUTSAL_PITCH.HL + 2.8, FUTSAL_PITCH.HL - 2.8);
          v = clamp(v, -FUTSAL_PITCH.HW + 2.4, FUTSAL_PITCH.HW - 2.4);
        }
        if (T === team) u = Math.min(u, m.isFutsal ? FUTSAL_PITCH.HL - 2.8 : ai.offsideU - 0.8);
        if (opts.ownHalf) u = Math.min(u, -1);
        let x = u * dir, z = v * dir;
        const dx = x - bx, dz = z - bz;
        const d = Math.hypot(dx, dz);
        const min = T === team ? (m.isFutsal ? 2.2 : 3) : minDist;
        if (d < min) {
          const k = min / (d || 1);
          x = bx + (d ? dx : -dir) * k;
          z = bz + (d ? dz : 0.5) * k;
        }
        if (opts.outOfBox && T !== team) {
          // Nadie del rival dentro del área en un saque de puerta
          const s = Math.sign(bx);
          if (s * x > HL - BOX_D - 1.5 && Math.abs(z) < BOX_HW + 1.5) x = s * (HL - BOX_D - 2 - m.rng.next() * 3);
        }
        const limX = m.isFutsal ? FUTSAL_PITCH.HL - 0.8 : HL - 1;
        const limZ = m.isFutsal ? FUTSAL_PITCH.HW - 0.8 : HW - 1;
        x = clamp(x, -limX, limX);
        z = clamp(z, -limZ, limZ);
        p.place(x, z, Math.atan2(bz - z, bx - x));
        p.ai.runMode = 'rest';
        p.ai.runTo = null;
      }
    }
  }

  nearestOutfield(team, x, z, filter) {
    let best = null, bd = 1e9;
    for (const p of team.players) {
      if (p.isGK || (filter && !filter(p))) continue;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  /** Prepara un saque. Devuelve el descriptor que guarda el partido. */
  setup(next) {
    const m = this.m, ball = m.ball, rng = m.rng;
    const team = next.team, dir = team.dir;
    const type = next.type;
    ball.reset(ball.x, ball.z);
    ball.offside = null;
    ball.lastPassOffsideClose = false;
    ball.lastKickSetPiece = type;
    for (const T of m.teams) for (const p of T.players) {
      p.fixed = false; p.holdHigh = false; p.ai.wall = false; p.ai.setRun = null;
    }
    let taker = null, minDist = CIRCLE_R, bx = next.x, bz = next.z, face = 0;
    const sp = {
      type, team, taker: null, decoy: null, shortMate: null, runners: [],
      minDist, t: 0, delay: 0.35 + rng.next() * 0.15, direct: false, indirect: !!next.indirect,
      wall: [],
    };
    m.refSpot = null;

    if (type === 'KICKOFF') {
      bx = 0; bz = 0;
      this.placeGeneric(team, 0, 0, CIRCLE_R + 0.3, { attack: 0.35, defend: 0.3, ownHalf: true });
      // El rival también en su campo
      for (const p of team.opponent.players) {
        if (p.isGK) continue;
        if (p.x * team.opponent.dir > -1) p.x = -1.2 * team.opponent.dir;
        const d = Math.hypot(p.x, p.z);
        if (d < CIRCLE_R + 0.3) { const k = (CIRCLE_R + 0.5) / (d || 1); p.x *= k; p.z = (p.z || 1) * k; }
      }
      const fw = team.players.filter((p) => !p.isGK).sort((a, b) => b.slot.d - a.slot.d);
      taker = fw[0];
      taker.place(-0.5 * dir, 0.15, dir > 0 ? Math.PI : 0);
      if (fw[1]) fw[1].place((m.isFutsal ? -2.4 : -3.5) * dir, m.isFutsal ? 3.2 : 5, dir > 0 ? 0 : Math.PI);
      if (m.isFutsal) {
        // Rombo de fútbol sala 1-2-1 ordenado en cancha compacta
        const out = team.players.filter((p) => !p.isGK && p !== fw[0] && p !== fw[1]);
        if (out[0]) out[0].place(-11.5 * dir, 0, dir > 0 ? 0 : Math.PI);
        if (out[1]) out[1].place(-5.5 * dir, -5.2, dir > 0 ? 0 : Math.PI);
        const oppOut = team.opponent.players.filter((p) => !p.isGK);
        const oppSlots = [[12.5, 0], [6.5, -5.2], [6.5, 5.2], [4.4, 0]];
        oppOut.forEach((p, idx) => {
          const sl = oppSlots[idx] || [8, (idx - 1) * 4];
          p.place(sl[0] * dir, sl[1], dir > 0 ? Math.PI : 0);
        });
      }
      face = taker.facing;
      sp.delay = m.isFutsal ? 0.25 : 0.3;
    } else if (type === 'THROW_IN') {
      minDist = 2.5;
      this.placeGeneric(team, bx, bz, minDist, { attack: 0.7, defend: 0.2 });
      taker = this.nearestOutfield(team, bx, bz, (p) => p.role !== 'CB' && p.role !== 'ST') || this.nearestOutfield(team, bx, bz);
      const k = Math.sign(bz);
      face = Math.atan2(-k, dir * 0.35);
      taker.place(bx, k * (HW + 0.35), face);
      // Dos apoyos cercanos para el saque
      const near = team.players.filter((p) => !p.isGK && p !== taker)
        .sort((a, b) => Math.hypot(a.x - bx, a.z - bz) - Math.hypot(b.x - bx, b.z - bz));
      if (near[0]) near[0].place(clamp(bx + dir * 7, -HL + 2, HL - 2), k * (HW - 7), Math.atan2(k, 0));
      if (near[1]) near[1].place(clamp(bx - dir * 5, -HL + 2, HL - 2), k * (HW - 9), Math.atan2(k, 0));
      sp.delay = 0.3 + rng.next() * 0.15;
    } else if (type === 'GOAL_KICK') {
      this.placeGeneric(team, bx, bz, CIRCLE_R, { attack: 0.55, defend: 0.35, outOfBox: true });
      taker = team.gk;
      face = dir > 0 ? 0 : Math.PI;
      taker.place(bx - dir * 0.5, bz, face);
      // Centrales abiertos para salir jugando
      const cbs = team.players.filter((p) => p.role === 'CB');
      cbs.forEach((p, i) => {
        const k = cbs.length === 1 ? 0 : (i / (cbs.length - 1)) * 2 - 1;
        p.place((-HL + BOX_D + 1.5) * dir, k * 15 * dir, face);
      });
    } else if (type === 'CORNER') {
      const s = Math.sign(bx), k = Math.sign(bz);
      bx = s * (HL - 0.45); bz = k * (HW - 0.45);
      this.placeCorner(team, bx, bz, sp);
      taker = sp.taker;
      face = Math.atan2(-k * 0.92, -s * 0.28);
      taker.place(s * (HL + 0.32), k * (HW + 0.65), face);
      m.refSpot = { x: s * (HL - 14), z: k * (HW - 11), lookX: bx, lookZ: bz };
      sp.delay = 0.45 + rng.next() * 0.15;
    } else if (type === 'PENALTY') {
      const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
      const penSpotDist = m.isFutsal ? (next.doublePenalty ? F.PEN2_SPOT : F.PEN_SPOT) : PEN_SPOT;
      bx = (F.HL - penSpotDist) * dir; bz = 0;
      sp.doublePenalty = !!next.doublePenalty;
      this.placePenalty(team, bx, sp);
      taker = sp.taker;
      const sideSign = (taker.data.number || 0) % 2 === 1 ? 1 : -1;
      const runBack = m.isFutsal ? 2.8 : 3.85;
      const sx = bx - dir * runBack;
      const sz = sideSign * (m.isFutsal ? 0.95 : 1.18);
      face = Math.atan2(-sz, bx - sx);
      taker.place(sx, sz, face);
      m.refSpot = {
        x: clamp(bx - dir * (m.isFutsal ? 4.2 : 5.2), -F.HL + 2, F.HL - 2),
        z: clamp(-sideSign * (m.isFutsal ? 5.6 : 7.8), -F.HW + 1.5, F.HW - 1.5),
        lookX: bx, lookZ: 0,
      };
      m.sprayInfo = { x: bx, z: 0, alpha: 1, fade: false };
      sp.delay = 0.65 + rng.next() * 0.2;
      sp.direct = true;
      sp.penSideSign = sideSign;
    } else {
      // FREE_KICK
      const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
      const wallDist = m.isFutsal ? 5.0 : CIRCLE_R;
      minDist = m.isFutsal ? 5.0 : CIRCLE_R + 0.2;
      const dGoal = Math.hypot(F.HL * dir - bx, bz);
      const wideCross = !m.isFutsal && !next.indirect && dGoal >= 26 && dGoal < 40 && Math.abs(bz) > 11 && bx * dir > 8;
      const direct = !next.indirect && (m.isFutsal
        ? (dGoal < 19 && Math.abs(bz) < 11 && dGoal > 6.5)
        : (dGoal < 31 && Math.abs(bz) < 22 && dGoal > 13));
      this.placeGeneric(team, bx, bz, minDist, { attack: bx * dir > 0 ? 0.88 : 0.6, defend: 0.1 });
      sp.direct = direct;
      if (direct) {
        const desig = team.tactics.fkTakerId && team.players.find((p) => !p.isGK && !p.sentOff && p.data.id === team.tactics.fkTakerId);
        taker = desig || team.best((p) => p.a.tiro * 0.6 + p.a.pase * 0.4);
        evalGkWallCoordArr(bx, bz, F.HL * dir, dGoal, 2, clamp(1 - dGoal / (m.isFutsal ? 22 : 38), 0.25, 0.95), _wallOut);
        const wallCount = m.isFutsal ? clamp(_wallOut[0] | 0, 1, 2) : clamp(_wallOut[0] | 0, 2, 5);
        const wallInfo = this.buildWall(team.opponent, bx, bz, wallCount);
        sp.wall = wallInfo.players;
        m.sprayInfo = {
          x: bx, z: bz,
          wallX: wallInfo.cx, wallZ: wallInfo.cz,
          wallAngle: wallInfo.ang, wallLen: wallInfo.len,
          alpha: 1, fade: false,
        };
        // Segundo lanzador / amago al lado opuesto para descolocar al portero o tocar en corto
        const decoy = this.nearestOutfield(team, bx, bz, (p) => p !== taker && p.role !== 'CB');
        face = Math.atan2(-bz * 0.88, F.HL * dir - bx);
        if (decoy) {
          const perpSide = bz >= 0 ? -1 : 1;
          const dx = clamp(bx - Math.cos(face) * 1.15 - Math.sin(face) * 1.25 * perpSide, -F.HL + 1.5, F.HL - 1.5);
          const dz = clamp(bz - Math.sin(face) * 1.15 + Math.cos(face) * 1.25 * perpSide, -F.HW + 1.5, F.HW - 1.5);
          decoy.place(dx, dz, face);
          sp.decoy = decoy;
        }
        // Atacantes al borde del área listos para atacar el rechace
        const rushSpots = m.isFutsal
          ? [[F.HL - F.BOX_R - 1.4, -3.2], [F.HL - F.BOX_R - 1.2, 3.2]]
          : [[HL - BOX_D - 0.9, -4.8], [HL - BOX_D - 0.8, 0.4], [HL - BOX_D - 1.1, 4.9], [HL - BOX_D - 2.6, -8.5]];
        let rs = 0;
        for (const p of team.players) {
          if (p.isGK || p === taker || p === decoy || (!m.isFutsal && LINE_OF[p.role] === 'DEF')) continue;
          if (rs >= rushSpots.length) break;
          const spSpot = rushSpots[rs++];
          const rx = spSpot[0] * dir, rz = spSpot[1] * dir;
          if (Math.hypot(rx - bx, rz - bz) > (m.isFutsal ? 2.8 : 4.2)) {
            p.place(rx, rz, Math.atan2(-rz, F.HL * dir - rx));
            p.ai.setRun = { tx: (F.HL - (m.isFutsal ? 4.5 : 6.5)) * dir, tz: clamp(rz * 0.72, -F.GOAL_HW - 1.2, F.GOAL_HW + 1.2) };
            sp.runners.push(p);
          }
        }
        // Portero rival perfilado hacia el palo largo según coordinación con la barrera
        const defDir = team.opponent.dir;
        const farZ = clamp(_wallOut[3], -F.GOAL_HW + 0.55, F.GOAL_HW - 0.55);
        team.opponent.gk.place((-F.HL + (m.isFutsal ? 0.85 : 1.1)) * defDir, farZ, Math.atan2(bz - farZ, bx - (-F.HL * defDir)));
        // Árbitro vigilando la barrera en diagonal sin estorbar la línea de tiro
        const sideSign = bz >= 0 ? -1 : 1;
        m.refSpot = {
          x: clamp(bx + Math.cos(face) * (m.isFutsal ? 3.2 : 4.5) - Math.sin(face) * (m.isFutsal ? 4.2 : 6.8) * sideSign, -F.HL + 2.2, F.HL - 2.2),
          z: clamp(bz + Math.sin(face) * (m.isFutsal ? 3.2 : 4.5) + Math.cos(face) * (m.isFutsal ? 4.2 : 6.8) * sideSign, -F.HW + 2.2, F.HW - 2.2),
          lookX: wallInfo.cx,
          lookZ: wallInfo.cz,
        };
      } else {
        if (wideCross) {
          const wallInfo = this.buildWall(team.opponent, bx, bz, 2);
          sp.wall = wallInfo.players;
          m.sprayInfo = {
            x: bx, z: bz,
            wallX: wallInfo.cx, wallZ: wallInfo.cz,
            wallAngle: wallInfo.ang, wallLen: wallInfo.len,
            alpha: 1, fade: false,
          };
          taker = team.best((p) => p.a.pase);
          // Rematadores preparados en la frontal para falta lateral colgada
          const crossSpots = [[HL - 11.5, -3.6], [HL - 12.2, 0.2], [HL - 11.2, 4.1], [HL - 17.5, -1.5]];
          let cs = 0;
          for (const p of team.players) {
            if (p.isGK || p === taker || p.role === 'RB' || p.role === 'LB') continue;
            if (cs >= crossSpots.length) break;
            const spot = crossSpots[cs++];
            const ux = spot[0] * dir, vz = spot[1] * dir;
            p.place(clamp(ux - dir * 3.5, -HL + 4, HL - 4), vz, Math.atan2(bz - vz, bx - ux));
            p.ai.setRun = { tx: ux + dir * 3.5, tz: vz * 0.85 };
            sp.runners.push(p);
          }
        } else if (bx * dir < -F.HL + (m.isFutsal ? 12 : 30)) {
          taker = this.nearestOutfield(team, bx, bz, (p) => LINE_OF[p.role] === 'DEF') || this.nearestOutfield(team, bx, bz);
        } else {
          taker = bx * dir > (m.isFutsal ? 4 : 10) ? team.best((p) => p.a.pase) : this.nearestOutfield(team, bx, bz);
        }
        if (!wideCross) m.sprayInfo = null;
        face = Math.atan2(-bz * 0.25, F.HL * dir - bx);
      }
      const runBack = direct ? (m.isFutsal ? 0.82 : 0.96) : 0.55;
      taker.place(bx - Math.cos(face) * runBack, bz - Math.sin(face) * runBack, face);
      sp.delay = direct ? (m.isFutsal ? 0.45 : 0.55) + rng.next() * 0.15 : (m.isFutsal ? 0.25 : 0.35) + rng.next() * 0.15;
    }

    sp.taker = taker;
    sp.minDist = minDist;
    sp.bx = bx; sp.bz = bz;
    taker.fixed = true;
    ball.x = bx; ball.z = bz; ball.y = BALL.R;
    ball.owner = taker;
    ball.lastTouch = taker;
    if (type === 'THROW_IN') {
      ball.held = true;
      taker.holdHigh = true;
    } else if (type !== 'PENALTY') {
      const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
      const standDist = (type === 'CORNER' || sp.direct) ? (m.isFutsal ? 0.78 : 0.92) : 0.45;
      taker.x = clamp(bx - Math.cos(face) * standDist, -F.HL - (m.isFutsal ? -0.5 : 1.2), F.HL + (m.isFutsal ? -0.5 : 1.2));
      taker.z = clamp(bz - Math.sin(face) * standDist, -F.HW - (m.isFutsal ? -0.5 : 1.2), F.HW + (m.isFutsal ? -0.5 : 1.2));
      // En tiros libres directos, ligera angulación lateral estilo lanzador profesional
      if (sp.direct && type === 'FREE_KICK') {
        const lefty = (taker.data.number || 0) % 2 === 1 ? 1 : -1;
        taker.x = clamp(taker.x - Math.sin(face) * 0.28 * lefty, -F.HL + 0.6, F.HL - 0.6);
        taker.z = clamp(taker.z + Math.cos(face) * 0.28 * lefty, -F.HW + 0.6, F.HW - 0.6);
      }
    }
    return sp;
  }

  buildWall(defTeam, bx, bz, n) {
    const m = this.m;
    const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
    const wallDist = m.isFutsal ? 5.0 : CIRCLE_R;
    const dir = defTeam.dir; // su portería está en -F.HL*dir
    const gx = -F.HL * dir;
    // La barrera tapa el palo corto con precisión angular
    const nearZ = Math.sign(bz || 1) * (F.GOAL_HW - (m.isFutsal ? 0.55 : 0.95));
    let wx = gx - bx, wz = nearZ - bz;
    const l = Math.hypot(wx, wz) || 1;
    wx /= l; wz /= l;
    const cx = bx + wx * wallDist, cz = bz + wz * wallDist;
    const px = -wz, pz = wx;
    const cands = defTeam.players.filter((p) => !p.isGK)
      .sort((a, b) => (Math.hypot(a.x - cx, a.z - cz) - (a.role === 'ST' ? 2.5 : 0)) - (Math.hypot(b.x - cx, b.z - cz) - (b.role === 'ST' ? 2.5 : 0)))
      .slice(0, n);
    cands.forEach((p, i) => {
      const o = (i - (n - 1) / 2) * 0.58;
      p.place(clamp(cx + px * o, -F.HL + 0.9, F.HL - 0.9), clamp(cz + pz * o, -F.HW + 0.9, F.HW - 0.9), Math.atan2(-wz, -wx));
      p.ai.wall = true;
    });
    return {
      players: cands,
      cx, cz,
      ang: Math.atan2(wz, wx),
      len: Math.max(m.isFutsal ? 0.95 : 1.2, (cands.length - 1) * 0.58 + 0.75),
      dist: wallDist,
      height: m.isFutsal ? (F.WALL_H || 1.15) : 1.85,
    };
  }

  wallJump(defTeam, shouldJump = true) {
    if (!shouldJump) return;
    const isF = !!this.m.isFutsal;
    for (const q of defTeam.players) {
      if (q.ai.wall && q.state === 'free') {
        q.jumpH = isF ? (0.18 + this.m.rng.next() * 0.08) : (0.38 + this.m.rng.next() * 0.1);
        q.setState('jump', isF ? 0.38 : (0.54 + this.m.rng.next() * 0.1), 0);
      }
    }
  }

  placeCorner(team, bx, bz, sp) {
    const m = this.m, dir = team.dir, opp = team.opponent;
    const kv = Math.sign(bz * dir); // lado del córner en coordenadas del atacante
    const taker = team.best((p) => p.a.pase + (LINE_OF[p.role] === 'DEF' ? -15 : 0));
    sp.taker = taker;
    const rest = team.players.filter((p) => !p.isGK && p !== taker);

    // Compañero para saque en corto cerca del vértice del área / cuadrante
    const shortCand = rest.slice().sort((a, b) => (a.a.regate + a.a.pase) - (b.a.regate + b.a.pase)).pop();
    if (shortCand) {
      const sx = bx - Math.sign(bx) * 8.2;
      const sz = bz - Math.sign(bz) * 4.8;
      shortCand.place(sx, sz, Math.atan2(bz - sz, bx - sx));
      sp.shortMate = shortCand;
    }

    const pool = rest.filter((p) => p !== shortCand);
    const aerial = (p) => p.a.fisico + p.a.fuerza + (p.role === 'CB' || p.role === 'ST' ? 14 : 0);
    pool.sort((a, b) => aerial(b) - aerial(a));

    // Posición de partida escalonada + desmarque coordinado al 1er palo, punto penalti, 2º palo y frontal
    const cornerRoutines = [
      { start: [HL - 12.2, kv * 4.8], end: [HL - 5.2, kv * 3.1] },     // 1er palo (arranque desde atrás)
      { start: [HL - 15.2, 0.2], end: [HL - 10.2, 0.0] },             // Punto de penalti
      { start: [HL - 14.2, -kv * 6.4], end: [HL - 5.8, -kv * 4.7] },  // 2º palo
      { start: [HL - 11.5, -kv * 2.2], end: [HL - 6.8, -kv * 1.0] },  // Zona intermedia
      { start: [HL - 19.5, -kv * 2.5], end: [HL - 17.2, -kv * 1.4] }, // Frontal para rechace / volea
    ];
    const attackers = [];
    let i = 0;
    for (; i < cornerRoutines.length && i < pool.length; i++) {
      const p = pool[i];
      const rt = cornerRoutines[i];
      const sx = rt.start[0] * dir, sz = rt.start[1] * dir;
      const ex = rt.end[0] * dir, ez = rt.end[1] * dir;
      p.place(sx, sz, Math.atan2(bz - sz, bx - sx));
      p.ai.setRun = { tx: ex, tz: ez };
      sp.runners.push(p);
      attackers.push(p);
    }
    const others = pool.slice(i).sort((a, b) => b.a.ritmo - a.a.ritmo);
    const spots = [[-1, 9], [-3, -10], [HL - 24, kv * 4], [HL - 27, -kv * 6]];
    others.forEach((p, k) => {
      const s = spots[k] || [-4, -kv * 8];
      p.place(s[0] * dir, s[1] * dir, Math.atan2(bz - s[1] * dir, bx - s[0] * dir));
    });
    team.gk.place((-HL + 15) * dir, 0, dir > 0 ? 0 : Math.PI);

    // Organización defensiva: palo corto, zona aérea, marcaje individual y vigilancia de saque en corto
    const odir = opp.dir, gx = -HL * odir;
    opp.gk.place(gx + odir * 1.35, Math.sign(bz) * 0.65, Math.atan2(bz - Math.sign(bz) * 0.65, bx - (gx + odir * 1.35)));
    const defs = opp.players.filter((p) => !p.isGK).sort((a, b) => (b.a.defensa + b.a.fuerza) - (a.a.defensa + a.a.fuerza));
    let k = 0;
    const zones = [
      [gx + odir * 0.75, Math.sign(bz) * (GOAL_HW - 0.45)],           // palo corto
      [gx + odir * 5.2, Math.sign(bz) * 1.2],                         // zona área pequeña
      [bx + Math.sign(-bx) * 9.6, bz - Math.sign(bz) * 6.4],          // vigila saque en corto (respetando 9.15m)
    ];
    for (let z = 0; z < zones.length && k < defs.length; z++, k++) {
      defs[k].place(zones[z][0], zones[z][1], Math.atan2(bz - zones[z][1], bx - zones[z][0]));
    }
    for (const a of attackers) {
      const d = defs[k++];
      if (!d) break;
      let gdx = gx - a.x, gdz = -a.z;
      const gl = Math.hypot(gdx, gdz) || 1;
      d.place(a.x + (gdx / gl) * 1.05, a.z + (gdz / gl) * 1.05, Math.atan2(bz - a.z, bx - a.x));
      if (a.ai.setRun) {
        d.ai.setRun = { tx: a.ai.setRun.tx + (gdx / gl) * 0.9, tz: a.ai.setRun.tz + (gdz / gl) * 0.9, mark: a };
        sp.runners.push(d);
      }
    }
    const counters = [[gx + odir * 42, Math.sign(bz) * 8], [gx + odir * 48, -Math.sign(bz) * 10]];
    for (let e = 0; k < defs.length; k++, e++) {
      const s = counters[e] || [gx + odir * 20, 0];
      defs[k].place(s[0], s[1], Math.atan2(bz - s[1], bx - s[0]));
    }
    m.ais[team.side].attackness = 0.9;
    m.ais[opp.side].attackness = 0.1;
  }

  placePenalty(team, bx, sp) {
    const m = this.m, dir = team.dir, opp = team.opponent;
    const desig = team.tactics.penTakerId && team.players.find((p) => !p.isGK && !p.sentOff && p.data.id === team.tactics.penTakerId);
    const taker = desig || team.best((p) => p.a.tiro);
    sp.taker = taker;
    if (m.isFutsal) {
      const F = FUTSAL_PITCH;
      // En doble penalti (10m) el portero puede adelantarse hasta 5m de la línea de gol
      const gkAdv = sp.doublePenalty ? 2.6 : 0.25;
      opp.gk.place(F.HL * dir - dir * gkAdv, 0, dir > 0 ? Math.PI : 0);
      team.gk.place((-F.HL + 2.5) * dir, 0, dir > 0 ? 0 : Math.PI);
      const others = [];
      for (const T of m.teams) for (const p of T.players) if (!p.isGK && p !== taker) others.push(p);
      const n = others.length;
      const spotU = sp.doublePenalty ? F.HL - F.PEN2_SPOT : F.HL - F.PEN_SPOT;
      others.forEach((p, i) => {
        const v = (i - (n - 1) / 2) * 2.15;
        const u = clamp(spotU - 3.6 - (i % 2) * 1.4, -F.HL + 4, spotU - 2.6);
        p.place(u * dir, clamp(v, -F.HW + 2, F.HW - 2), Math.atan2(-v, bx - u * dir));
      });
    } else {
      opp.gk.place(HL * dir - dir * 0.15, 0, dir > 0 ? Math.PI : 0);
      team.gk.place((-HL + 6) * dir, 0, dir > 0 ? 0 : Math.PI);
      const others = [];
      for (const T of m.teams) for (const p of T.players) if (!p.isGK && p !== taker) others.push(p);
      const n = others.length;
      others.forEach((p, i) => {
        const v = (i - (n - 1) / 2) * 2.1;
        const u = HL - BOX_D - (Math.abs(v) < 9 ? 4.2 : 1) - (i % 2) * 1.2;
        p.place(u * dir, v, Math.atan2(-v, bx - u * dir));
      });
    }
    m.ais[team.side].attackness = 0.9;
    m.ais[opp.side].attackness = 0.1;
  }

  // -------------------------------------------------------------------------
  // Saques ejecutados por la IA
  // -------------------------------------------------------------------------
  aiTake(sp) {
    const m = this.m, rng = m.rng, p = sp.taker, team = sp.team, dir = team.dir;
    switch (sp.type) {
      case 'KICKOFF': {
        const t = team.players.filter((q) => !q.isGK && q !== p && LINE_OF[q.role] === 'MID')
          .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0];
        Act.pass(m, p, { target: t || undefined, power: 0.2 });
        break;
      }
      case 'THROW_IN': {
        const mates = [];
        let ti = 0;
        for (const t of team.players) {
          if (t === p || t.isGK || ti >= 10) continue;
          _thrBuf4[ti * 4] = t.x;
          _thrBuf4[ti * 4 + 1] = t.z;
          _thrBuf4[ti * 4 + 2] = t.vx;
          _thrBuf4[ti * 4 + 3] = t.vz;
          mates.push(t);
          ti++;
        }
        solveThrowInTacticsArr(p.x, p.z, dir, _thrBuf4, ti, p.a.fuerza || 72, _thrOut);
        const bi = _thrOut[0] | 0;
        const best = (bi >= 0 && bi < mates.length) ? mates[bi] : null;
        Act.throwIn(m, p, { target: best || undefined, long: _thrOut[1] > 0.5 });
        break;
      }
      case 'GOAL_KICK':
        m.gks[team.side].distribute(true);
        break;
      case 'CORNER': {
        if (sp.shortMate && rng.chance(0.16)) {
          Act.pass(m, p, { target: sp.shortMate, power: 0.28 });
        } else {
          const mates = [];
          let ci = 0;
          for (const t of team.players) {
            if (t === p || t.isGK || ci >= 10) continue;
            _corBuf4[ci * 4] = t.x;
            _corBuf4[ci * 4 + 1] = t.z;
            _corBuf4[ci * 4 + 2] = t.a.tiro || 72;
            _corBuf4[ci * 4 + 3] = t.a.fisico || 74;
            mates.push(t);
            ci++;
          }
          const oppGk = team.opponent.gk;
          const sideSign = Math.sign(p.z * dir) || 1;
          solveCornerRoutineProArr(
            p.x, p.z, HL * dir, dir, sideSign,
            oppGk ? oppGk.x : HL * dir, oppGk ? oppGk.z : 0,
            _corBuf4, ci, p.a.pase || 75, _corOut,
          );
          const ciPick = _corOut[0] | 0;
          const target = (ciPick >= 0 && ciPick < mates.length) ? mates[ciPick] : undefined;
          const zone = Math.abs(_corOut[1]) > HL - 6.8 ? 'near' : Math.abs(_corOut[2]) > 3.2 ? 'far' : 'spot';
          Act.cross(m, p, { target, zone, driven: _corOut[3] < 0.3, curl: _corOut[4] || sideSign * 0.62 });
        }
        break;
      }
      case 'PENALTY': {
        if (sp.penRunup) break;
        const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
        const maxPenZ = F.GOAL_HW - (m.isFutsal ? 0.30 : 0.51);
        const maxPenY = F.GOAL_H - (m.isFutsal ? 0.25 : 0.39);
        const oppGk = team.opponent.gk;
        const hl = m.currentHalfLen ? m.currentHalfLen() : 300;
        const pressure = clamp(m.time / Math.max(1, hl), 0.3, 1);
        solvePenaltyMindgameArr(
          p.a.tiro || 75, p.a.control || 75,
          oppGk ? (oppGk.a.porteria || 72) : 72,
          team.opponent.profile.gkReach || 0.9,
          pressure, 0, rng.chance(0.5) ? 1 : -1, rng.next() * 2 - 1,
          _penAtkOut,
        );
        m.startPenaltyRunup(p, {
          power: clamp(_penAtkOut[2] * 0.78, 0.35, 0.88),
          aimZ: clamp(_penAtkOut[0], -maxPenZ, maxPenZ),
          aimY: clamp(_penAtkOut[1], 0.20, maxPenY),
          sigmaMul: 0.72,
          isAI: true,
        });
        break;
      }
      default: {
        // FREE_KICK
        const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
        const b = m.ball;
        if (sp.direct) {
          const gk = team.opponent.gk;
          if (sp.decoy && rng.chance(0.18)) {
            Act.pass(m, p, { target: sp.decoy, power: 0.22 });
          } else {
            const zSpan = m.isFutsal ? (1.2 + rng.next() * 0.75) : (2.35 + rng.next() * 0.85);
            const z = (gk.z > 0 ? -1 : 1) * Math.min(F.GOAL_HW - 0.25, zSpan);
            const wallX = m.sprayInfo?.wallX ?? (b.x + Math.sign(F.HL * dir - b.x) * (m.isFutsal ? 5.0 : CIRCLE_R));
            const wallZ = m.sprayInfo?.wallZ ?? b.z * 0.7;
            solveFreeKickWallArr(b.x, b.z, z, dir, p.a.tiro, wallX, wallZ, _fkOut);
            const strat = _fkOut[0] | 0;
            if (strat === 2 && rng.chance(0.45)) {
              Act.shoot(m, p, { power: 0.44, aimZ: z * 0.85, aimY: _fkOut[3], underWall: true, sigmaMul: 0.8 });
              this.wallJump(team.opponent, true);
            } else if (strat === 1 || (p.a.tiro >= 82 && rng.chance(0.32))) {
              Act.shoot(m, p, { power: 0.82, aimZ: z, aimY: Math.min(F.GOAL_H - 0.22, _fkOut[3] + rng.next() * 0.25), style: 'power', lift: _fkOut[2], overWall: true, sigmaMul: 0.84 });
              this.wallJump(team.opponent, true);
            } else {
              Act.shoot(m, p, {
                power: 0.46 + rng.next() * 0.16,
                aimZ: clamp(z + _fkOut[4], -F.GOAL_HW + 0.22, F.GOAL_HW - 0.22),
                aimY: Math.min(F.GOAL_H - 0.22, _fkOut[3] + rng.next() * 0.22),
                curl: _fkOut[1],
                lift: _fkOut[2],
                overWall: true,
                sigmaMul: 0.82,
              });
              this.wallJump(team.opponent, true);
            }
          }
        } else if (!m.isFutsal && b.x * dir > HL - 36 && Math.abs(b.z) > 10) {
          Act.cross(m, p, { zone: rng.pick(['near', 'spot', 'far']) });
        } else {
          const act = decide(m, p, m.ais[team.side], 0);
          if (act.type === 'pass') Act.pass(m, p, { target: act.t, power: 0.3 });
          else if (act.type === 'lob') Act.lob(m, p, { target: act.t });
          else if (act.type === 'through') Act.throughPass(m, p, { plan: act.plan });
          else if (act.type === 'cross') Act.cross(m, p, { zone: act.zone });
          else {
            const t = this.nearestOutfield(team, p.x, p.z, (q) => q !== p && Math.hypot(q.x - p.x, q.z - p.z) > 5);
            if (b.x * dir < -15 && rng.chance(0.5)) Act.lob(m, p, { dirx: dir, dirz: 0, power: 0.8 });
            else Act.pass(m, p, { target: t || undefined, power: 0.3 });
          }
        }
      }
    }
  }
}
