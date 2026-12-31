// Control del jugador humano: convierte la entrada en movimiento y acciones
// del futbolista seleccionado, tanto en juego abierto como en saques y penaltis.

import { clamp, angDiff } from '../core/MathUtils.js';
import { PITCH, FUTSAL_PITCH, STATE } from '../core/Config.js';
import * as Act from './Actions.js';
import { triggerNoTouchDribble, trySlideTackleCancel } from './FIFA16Gameplay.js';
import {
  computeMatchUpTarget,
  triggerQuickStepBurst,
  applySmartAssistPass,
  getPrimaryPlayStyleLabel,
} from './NextGenGameplay.js';

const { HL } = PITCH;
const CHARGE_TIME = 0.85;

export class UserControl {
  constructor(match, input, side = match.userTeam && match.userTeam.side) {
    this.m = match;
    this.input = input;
    this.side = side;
    this.team = match.teams[side];
    this.charge = null;   // { type, t, finesse, driven, dink, drivenCross, oneTwo }
    this.idle = true;
    this.lastKind = '';
    this.lastPerfect = false;
    this.lastShootTap = -99;
    this.lastPassTap = -99;
    this.lastThroughTap = -99;
    this.pendingThrough = null;
    this.lastLobTap = -99;
    this.lastSprintTap = -99;
    this.burstSprint = false;
    this.feintHoldT = 0;
    this.feintComboUsed = false;
    this.penAimZ = 0;
    this.penAimY = 0.22;
    this.penAimKey = '';
  }

  get power() {
    return this.charge ? clamp(this.charge.t / CHARGE_TIME, 0, 1) : 0;
  }

  get inSweetSpot() {
    if (!this.charge) return false;
    const t = this.charge.type;
    if (t !== 'shoot' && t !== 'finesseShot' && t !== 'liftedShot' && t !== 'powerShot' && t !== 'outsideShot' && t !== 'cometShot' && t !== 'roarShot') return false;
    const pow = this.power;
    return pow >= 0.72 && pow <= 0.87;
  }

  cameraMovement(p, move = this.input.move) {
    if (this.side !== this.m.userTeam?.side) return move;
    const b = this.m.cameraBasis;
    if (b && (b.fx || b.fz)) {
      const up = -move.z;
      const rt = move.x;
      return { x: b.fx * up - b.fz * rt, z: b.fz * up + b.fx * rt };
    }
    if (!this.m.playerCareerMode || !this.m.playerCareerCamera) return move;
    const dir = p.team.dir || 1;
    return { x: -move.z * dir, z: move.x * dir };
  }

  /** Lado al que se tira el portero del usuario en un penalti (o null = decide la IA). */
  penaltySide(atkDir = null) {
    const mv = this.input.move;
    if (atkDir !== null) {
      if (Math.abs(mv.x) > 0.24) return Math.sign(mv.x) * atkDir;
    } else if (Math.abs(mv.x) > 0.24) {
      const m = this.m;
      const d = (m.setPiece && m.setPiece.team) ? m.setPiece.team.dir : (m.shootout ? 1 : 1);
      return Math.sign(mv.x) * d;
    }
    return Math.abs(mv.z) > 0.28 ? Math.sign(mv.z) : null;
  }

  updatePenaltyAim(p, dt) {
    const m = this.m;
    const key = m.state === STATE.SHOOTOUT
      ? `so_${m.shootout ? m.shootout.round : 0}_${m.shootout ? m.shootout.turn : 0}`
      : `sp_${m.setPiece ? m.setPiece.t < 0.05 && m.clock.toFixed(1) : 'x'}_${m.setPiece ? Math.round(m.setPiece.bx) : 0}`;
    if (this.penAimKey !== key && (m.state === STATE.SHOOTOUT || (m.setPiece && m.setPiece.t < 0.12))) {
      this.penAimKey = key;
      this.penAimZ = 0;
      this.penAimY = 0.22;
    }
    const mv = this.input.move;
    const dir = p.team.dir || 1;
    // Cámara detrás del lanzador: pantalla izquierda/derecha = mv.x * dir -> eje Z mundial
    if (Math.abs(mv.x) > 0.08) {
      const maxZ = m.isFutsal ? FUTSAL_PITCH.GOAL_HW - 0.18 : 3.28;
      this.penAimZ = clamp(this.penAimZ + mv.x * dir * (m.isFutsal ? 5.6 : 7.6) * dt, -maxZ, maxZ);
    }
    // W/↑ (mv.z < 0) eleva el tiro hacia la escuadra; S/↓ (mv.z > 0) lo ajusta raso
    if (Math.abs(mv.z) > 0.08) {
      const maxY = m.isFutsal ? FUTSAL_PITCH.GOAL_H - 0.28 : PITCH.GOAL_H - 0.30;
      this.penAimY = clamp(this.penAimY - mv.z * 3.1 * dt, 0.14, maxY);
    }
  }

  canPlay(p) {
    const b = this.m.ball;
    if (b.owner === p) return true;
    if (b.owner) return false;
    return Math.hypot(b.x - p.x, b.z - p.z) < 1.38 && b.y < 1.45;
  }

  update(dt) {
    const m = this.m, inp = this.input;
    const p = m.userTeam && this.side === m.userTeam.side ? m.controlled : m.remoteControlled;
    const rawMove = inp.move;
    this.idle = !(rawMove.x || rawMove.z);

    // Atajos tácticos y habilidades en directo
    if (m.state === STATE.PLAYING || m.isSetPiece) {
      if (inp.pressed('mentDown')) m.adjustMentality(this.side, -1);
      if (inp.pressed('mentUp')) m.adjustMentality(this.side, 1);
      if (inp.pressed('offsideTrap')) m.triggerOffsideTrap(this.side);
      if (inp.pressed('teamPress')) m.triggerTeamPress(this.side);
      if (inp.pressed('tacticPreset')) m.cycleTacticPreset(this.side);
      if (inp.pressed('ultimate')) m.activateUltimate(this.side);
      if (inp.pressed('coachCheer')) m.coachBoost(this.side, 'cheer');
      if (inp.pressed('lockPlayer')) m.togglePlayerLock(this.side);
    }

    // Desafío Portero Heroico: control directo del guardameta bajo palos
    if (m.gkChallengeMode && m.gkChallenge && m.state === STATE.PLAYING) {
      const gk = m.controlled;
      if (gk && gk.isGK) {
        gk.intent.mx = rawMove.x * 0.4;
        gk.intent.mz = rawMove.z;
        gk.intent.speed = Math.hypot(rawMove.x * 0.4, rawMove.z) > 0.1 ? 1 : 0;
        gk.intent.sprint = inp.down('sprint');
        gk.intent.face = 0;
        if (gk.state === 'free' && (inp.pressed('shoot') || inp.pressed('jump') || inp.pressed('pass'))) {
          const diveDir = Math.abs(rawMove.z) > 0.2 ? Math.sign(rawMove.z) : (m.ball.z > gk.z ? 1 : -1);
          m.gkChallengeDive(diveDir);
        }
      }
      inp.endStep();
      return;
    }

    // Modo Tanda de penaltis
    if (m.state === STATE.SHOOTOUT && m.shootout) {
      const so = m.shootout;
      if (so.phase === 'ready') {
        if (so.team.side === this.side && so.taker) {
          this.shootoutAttackInput(so.taker, dt);
        } else if (so.team.opponent.side === this.side) {
          m.shootoutKeeperInput(this.side, rawMove.x, rawMove.z);
        }
      } else {
        this.charge = null;
      }
      inp.endStep();
      return;
    }

    if (!p) { inp.endStep(); return; }
    const st = m.state, sp = m.setPiece, ball = m.ball;
    const mv = this.cameraMovement(p, rawMove);
    this.idle = !(mv.x || mv.z);
    if (st === STATE.GOAL || p.state === 'celeb') { this.charge = null; inp.endStep(); return; }
    const taking = !!sp && sp.taker === p;
    const it = p.intent;

    if (inp.pressed('switch') && !taking && !m.playerCareerMode && !(m.playerLock && m.playerLock[this.side])) {
      if (m.userTeam && this.side === m.userTeam.side) m.switchPlayer();
      else m.switchRemotePlayer();
    }

    // --- Movimiento ---
    if (taking) {
      p.stop();
      if (sp.type === 'PENALTY') {
        if (!sp.penRunup) this.updatePenaltyAim(p, dt);
      } else if (!this.idle) {
        p.turnToward(Math.atan2(mv.z, mv.x), 3.6, dt);
        if (!ball.held) {
          const standDist = (sp.type === 'CORNER' || sp.direct) ? 0.92 : 0.45;
          p.x = sp.bx - Math.cos(p.facing) * standDist;
          p.z = sp.bz - Math.sin(p.facing) * standDist;
        }
      }
    } else if (!this.idle) {
      if (m.isFutsal && p.isGK && ball.owner === p && ball.held) {
        ball.held = false;
        if (p.state === 'hold') p.setState('free');
      }
      it.mx = mv.x; it.mz = mv.z;
      it.speed = 1;
      it.sprint = inp.down('sprint');
      it.face = null;
    } else if (!m.assist(p) && !(p.isGK && ball.owner === p && ball.held)) {
      p.stop();
      it.face = null;
    }

    if (st === STATE.PLAYING && p.fixed) p.fixed = false;

    const canAct = st === STATE.PLAYING || (taking && !sp.intro && !sp.penRunup && st !== STATE.INTRO);
    if (!canAct) {
      m.gks[this.side].userRush = false;
      this.charge = null;
      inp.endStep();
      return;
    }

    const has = ball.owner === p;
    const isLocked = !!(m.playerCareerMode && this.side === m.userTeam?.side) || !!(m.playerLock && m.playerLock[this.side]);
    if (isLocked && !has && !taking && ball.owner && ball.owner.team === p.team && (inp.pressed('pass') || inp.pressed('through'))) {
      m.requestPassToLocked(this.side);
      inp.endStep();
      return;
    }
    if (p.state === 'kick' && p.pending && p.pending.isShot && !p.pending.timedDone && inp.pressed('shoot')) {
      const grade = Act.applyTimedFinish(m, p);
      if (grade) this.lastKind = grade === 'green' ? 'TIMING VERDE!' : grade === 'red' ? 'TIMING MALO' : 'TIMING';
    }
    const canPlay = this.canPlay(p);
    const attacking = canPlay || m.possession === p.team;
    const isPad = !!(inp.padUsing || inp.pad);
    const padDown = (a) => !!(inp.isPadDown ? inp.isPadDown(a) : (inp.pad && inp.down(a)));

    if (st === STATE.PLAYING && !taking && inp.pressed('callRun')) {
      m.callTeammateRun(this.side, p, mv.x, mv.z);
    }

    // Super Cancel (PES/FIFA): anula acción en cola en pleno desplazamiento para retomar control manual
    let superCanceled = false;
    const aerialFree = !ball.owner && ball.y > 0.95;
    if (!has && !taking && p.queued && ((inp.pressed('feint') && !isPad && !aerialFree) || (inp.down('sprint') && inp.pressed('shield')) || (inp.pressed('sprint') && inp.down('shield')))) {
      p.queued = null;
      this.charge = null;
      this.lastKind = 'CANCEL';
      superCanceled = true;
      m.emit('tacticalCall', { side: this.side, team: this.team, kind: 'cancel' });
    }

    // Turbo sprint / autopase en carrera (doble toque de R2 / RT / Shift)
    if (!taking && st === STATE.PLAYING && inp.pressed('sprint')) {
      if (m.clock - this.lastSprintTap < 0.36 && p.stamina > 0.08 && (mv.x || mv.z || p.speed > 1.2)) {
        this.burstSprint = true;
        this.lastKind = 'TURBO SPRINT';
        this.lastSprintTap = -99;
        if (has && !ball.held) Act.knockOn(m, p, mv.x, mv.z);
        m.emit('tacticalCall', { side: this.side, team: this.team, kind: 'turbo' });
      } else {
        this.lastSprintTap = m.clock;
        if (has && !ball.held && triggerQuickStepBurst(m, p, mv.x, mv.z, m.gameplayMode)) {
          this.lastKind = getPrimaryPlayStyleLabel(p) === 'Quick Step+' ? 'QUICK STEP+' : 'ARRANQUE';
        }
      }
    }
    if (!inp.down('sprint') || p.stamina <= 0.05 || this.idle || taking || st !== STATE.PLAYING) {
      this.burstSprint = false;
    }
    it.burstSprint = this.burstSprint;

    // Salto manual explícito (J / L3) en cualquier momento sin balón
    if (st === STATE.PLAYING && !has && !taking && inp.pressed('jump')) {
      this.tryManualJump(p, mv.x, mv.z);
    }

    // Salida manual del portero al pulsar gkRush o mantener Y/△ (mando) mientras se defiende
    m.gks[this.side].userRush = !attacking && (inp.down('gkRush') || padDown('through'));

    // --- Protección del balón y regate ágil (L2 shield / R1 Agile Dribble) ---
    p.shielding = false;
    p.agile = false;
    if (has && !taking && !ball.held && inp.down('shield')) {
      let near = null, nd = 4.5;
      for (const o of p.team.opponent.players) {
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        if (d < nd) { nd = d; near = o; }
      }
      if (near) {
        p.shielding = true;
        p.shieldX = (p.x - near.x) / (nd || 1);
        p.shieldZ = (p.z - near.z) / (nd || 1);
        it.face = Math.atan2(p.shieldZ, p.shieldX);
      } else if (!this.idle) {
        p.agile = true;
      }
    }
    if (has && !taking && !ball.held && padDown('feint') && !this.idle && !p.shielding) {
      p.agile = true;
    }
    // --- FIFA 16 No-Touch Dribbling (Q / LB / L1 llevando el balón en juego abierto) ---
    if (has && !taking && !ball.held && st === STATE.PLAYING && (isPad ? padDown('switch') : inp.down('switch')) && !this.charge) {
      if (triggerNoTouchDribble(m, p, mv.x, mv.z)) {
        this.lastKind = 'NO-TOUCH';
      }
    }
    // --- Match-Up (eFootball 26) + Jockey defensivo (FC 26) ---
    p._matchUpActive = false;
    if (!attacking && inp.down('shield')) {
      p.shielding = true;
      p._matchUpActive = true;
      const mu = computeMatchUpTarget(ball, p, ball.owner && ball.owner.team !== p.team ? ball.owner : null, m.gameplayMode);
      if (mu) {
        if (this.idle) {
          const dx = mu.x - p.x, dz = mu.z - p.z, d = Math.hypot(dx, dz);
          if (d > 0.28) { it.mx = dx / d; it.mz = dz / d; it.speed = clamp(d / 1.9, 0.34, 1); it.sprint = mu.sprint; }
        } else it.speed = 0.84;
        it.face = mu.face;
      } else {
        it.face = Math.atan2(ball.z - p.z, ball.x - p.x);
      }
      if (!this.lastKind || this.lastKind === 'NO-TOUCH' || this.lastKind === 'JOCKEY') {
        this.lastKind = m.gameplayMode === 'fifa16' ? 'JOCKEY' : 'MATCH-UP';
      }
    }
    // Presión del 2.º jugador: R1/RB en mando o Y/ALT en teclado
    m.ais[p.team.side].teammatePress = !attacking && (isPad ? padDown('feint') : inp.down('through'));

    if (attacking) {
      this.attackInput(p, taking, dt, superCanceled, isPad, padDown, mv);
    } else {
      if (m.possession && m.possession !== p.team && p.queued && ball.owner) p.queued = null;
      this.defenseInput(p);
    }
    inp.endStep();
  }

  shootoutAttackInput(p, dt) {
    const m = this.m, inp = this.input;
    const isPad = !!(inp.padUsing || inp.pad);
    const padDown = (a) => (inp.isPadDown ? inp.isPadDown(a) : false);
    this.updatePenaltyAim(p, dt);
    if (!this.charge) {
      for (const type of ['shoot', 'finesseShot', 'liftedShot', 'chip', 'powerShot']) {
        if (inp.pressed(type)) {
          let effType = type;
          let finesse = type === 'finesseShot';
          if (type === 'shoot') {
            if (isPad) {
              if (padDown('switch')) effType = 'chip';
              else if (padDown('feint')) finesse = true;
            } else {
              finesse = inp.down('shield');
            }
          }
          this.charge = { type: effType, btn: type, t: 0, finesse, driven: false, aimZ: this.penAimZ, aimY: this.penAimY };
          break;
        }
      }
    }
    const c = this.charge;
    if (c) {
      c.t += dt;
      c.aimZ = this.penAimZ;
      c.aimY = this.penAimY;
      if (c.type === 'shoot' && (isPad ? padDown('feint') : inp.down('shield'))) c.finesse = true;
      this.lastKind = c.type === 'chip' ? 'PANENKA' : c.type === 'powerShot' ? 'PENALTI POTENTE' : c.finesse ? 'PENALTI COLOCADO' : 'PENALTI';
      const btn = c.btn || c.type;
      if (inp.released(btn) || !inp.down(btn) || c.t > CHARGE_TIME + 0.15) {
        const power = this.power;
        const style = c.type === 'powerShot' ? 'power' : '';
        const chip = c.type === 'chip';
        const finesse = !!c.finesse;
        const aimZ = c.aimZ;
        const aimY = c.aimY;
        this.charge = null;
        m.takeShootoutKick(p, { power, aimZ, aimY, finesse, chip, style });
      }
    }
  }

  attackInput(p, taking, dt, superCanceled = false, isPad = false, padDown = () => false, mv = this.input.move) {
    const m = this.m, inp = this.input;
    if (isPad) {
      if (padDown('feint')) {
        if (inp.pressed('feint')) { this.feintHoldT = 0; this.feintComboUsed = false; }
        else this.feintHoldT += dt;
      }
    } else {
      this.feintHoldT = 0;
      this.feintComboUsed = false;
    }

    let canceledFakeShot = false;
    // Amago de tiro: cancelar disparo o centro en carga pulsando pase o recorte
    if (this.charge && (this.charge.type === 'shoot' || this.charge.type === 'finesseShot' || this.charge.type === 'liftedShot' || this.charge.type === 'lob' || this.charge.type === 'powerShot' || this.charge.type === 'outsideShot' || this.charge.type === 'chip')
      && !taking && (inp.pressed('pass') || inp.pressed('feint'))) {
      this.charge = null;
      this.lastKind = 'AMAGO';
      this.feintComboUsed = true;
      Act.fakeShot(m, p, mv.x, mv.z);
      canceledFakeShot = true;
    }

    if (!this.charge && !canceledFakeShot) {
      for (const type of ['pass', 'lob', 'shoot', 'chip', 'liftedShot', 'finesseShot', 'powerShot', 'outsideShot', 'cometShot', 'roarShot']) {
        if (inp.pressed(type)) {
          let effType = type;
          let finesse = type === 'finesseShot';
          let driven = false, dink = false, drivenCross = false, whippedCross = false, floatedCross = false;
          let oneTwo = inp.down('oneTwo');
          if (type === 'shoot') {
            driven = (m.clock - this.lastShootTap) < 0.28;
            this.lastShootTap = m.clock;
            if (isPad) {
              if (padDown('shield') && padDown('switch')) {
                effType = 'cometShot';
              } else if (padDown('shield') && padDown('feint')) {
                effType = 'roarShot';
                this.feintComboUsed = true;
              } else if (padDown('switch') && padDown('feint')) {
                effType = 'powerShot';
                this.feintComboUsed = true;
              } else if (padDown('switch')) {
                effType = 'chip';
              } else if (padDown('shield')) {
                effType = 'outsideShot';
              } else if (padDown('feint')) {
                finesse = true;
                this.feintComboUsed = true;
              }
            } else {
              finesse = inp.down('shield');
            }
          } else if (type === 'chip') {
            if (inp.down('shield')) effType = 'liftedShot';
          } else if (type === 'pass') {
            // El pase normal (X / Espacio) va SIEMPRE raso por el piso; nunca se levanta por tocar rápido.
            dink = false;
            this.pendingThrough = null;
            this.lastPassTap = m.clock;
            driven = isPad ? padDown('feint') : inp.down('shield');
            if (isPad && padDown('feint')) this.feintComboUsed = true;
            if (isPad && padDown('switch')) oneTwo = true;
          } else if (type === 'lob') {
            drivenCross = (m.clock - this.lastLobTap) < 0.28 || (isPad && padDown('feint'));
            whippedCross = !drivenCross && (isPad ? padDown('shield') : inp.down('shield'));
            floatedCross = !drivenCross && !whippedCross && (isPad ? padDown('switch') : inp.down('switch'));
            if (isPad && padDown('feint')) this.feintComboUsed = true;
            this.lastLobTap = m.clock;
          }
          const startMag = Math.hypot(mv.x, mv.z);
          this.charge = {
            type: effType, btn: type, t: 0, finesse, driven,
            dink, drivenCross, whippedCross, floatedCross, oneTwo,
            aimX: startMag > 0.12 ? mv.x : 0,
            aimZ: startMag > 0.12 ? mv.z : 0,
            aimMag: startMag,
            aimRefAng: startMag > 0.12 ? Math.atan2(mv.z, mv.x) : 0,
            aimHoldT: startMag >= 0.72 ? dt : 0,
            aimStrong: false,
            target: null,
          };
          this.pendingThrough = null;
          break;
        }
      }
    }
    const c = this.charge;
    if (c) {
      c.t += dt;
      const btnCheck = c.btn || c.type;
      const isReleasingNow = inp.released(btnCheck) || !inp.down(btnCheck) || c.t > CHARGE_TIME + 0.2;
      const mvMag = Math.hypot(mv.x, mv.z);
      if (!isReleasingNow && mvMag > 0.16) {
        const curAng = Math.atan2(mv.z, mv.x);
        const aligned = c.aimMag > 0.16 && Math.abs(angDiff(c.aimRefAng, curAng)) < 0.42;
        c.aimX = mv.x;
        c.aimZ = mv.z;
        c.aimMag = Math.max(c.aimMag * 0.6, mvMag);
        if (mvMag >= 0.72) {
          c.aimHoldT = aligned ? c.aimHoldT + dt : dt;
          c.aimRefAng = curAng;
        } else {
          c.aimHoldT = Math.max(0, c.aimHoldT - dt * 1.5);
          c.aimRefAng = curAng;
        }
      }
      c.aimStrong = c.aimMag >= 0.72 && c.aimHoldT >= 0.08;
      if (c.type === 'pass' || c.type === 'lob') {
        const assist = m.passAssist || 'assisted';
        const qOpts = c.type === 'lob'
          ? { pref: 20 + this.power * 32, min: 9, max: 68, passAssist: assist, strongDir: c.aimStrong, dirMag: c.aimMag }
          : { passAssist: assist, strongDir: c.aimStrong, dirMag: c.aimMag };
        c.target = assist === 'manual' ? null : Act.findPassTarget(m, p, c.aimX, c.aimZ, this.power, qOpts);
      } else {
        c.target = null;
      }
      if (c.type === 'shoot') {
        if (isPad ? padDown('feint') : inp.down('shield')) {
          c.finesse = true;
          if (isPad) this.feintComboUsed = true;
        }
      }
      if (c.type === 'pass') {
        if (isPad ? padDown('feint') : inp.down('shield')) {
          c.driven = true;
          if (isPad) this.feintComboUsed = true;
        }
        if (inp.down('oneTwo') || (isPad && padDown('switch'))) c.oneTwo = true;
      }
      if (c.type === 'lob') {
        if (isPad ? padDown('feint') : false) {
          c.drivenCross = true;
          c.whippedCross = false;
          c.floatedCross = false;
          this.feintComboUsed = true;
        } else if (!c.drivenCross && (isPad ? padDown('shield') : inp.down('shield'))) {
          c.whippedCross = true;
          c.floatedCross = false;
        } else if (!c.drivenCross && !c.whippedCross && (isPad ? padDown('switch') : inp.down('switch'))) {
          c.floatedCross = true;
        }
      }
      const pow = this.power;
      const sp = m.setPiece;
      if (taking && sp && sp.type === 'PENALTY') {
        this.lastKind = c.type === 'chip' ? 'PANENKA' : c.type === 'powerShot' ? 'PENALTI POTENTE' : c.finesse ? 'PENALTI COLOCADO' : 'PENALTI';
      } else if (taking && sp && sp.type === 'CORNER' && (c.type === 'lob' || c.type === 'shoot')) {
        const zLbl = pow < 0.35 ? '1.ER PALO' : pow < 0.72 ? 'PENALTI' : '2.º PALO';
        const mod = c.drivenCross ? ' TENSO' : c.whippedCross ? ' CON ROSCA' : c.floatedCross ? ' BOMBEADO' : c.finesse ? ' CERRADO' : '';
        this.lastKind = `CÓRNER ${zLbl}${mod}`;
      } else if (taking && sp && sp.type === 'FREE_KICK' && sp.direct && (c.type === 'shoot' || c.type === 'finesseShot' || c.type === 'powerShot' || c.type === 'outsideShot' || c.type === 'liftedShot')) {
        if (c.type === 'outsideShot') this.lastKind = 'TRIVELA';
        else if (c.type === 'liftedShot') this.lastKind = 'LIBRE LEVANTADO';
        else if (c.type === 'powerShot' || pow >= 0.76) this.lastKind = 'FOLHA SECA';
        else if (pow < 0.25 && !c.finesse) this.lastKind = 'POR DEBAJO BARRERA';
        else this.lastKind = c.finesse ? 'LIBRE COLOCADO' : 'TIRO LIBRE';
      } else if (c.type === 'chip') {
        this.lastKind = 'VASELINA';
      } else if (c.type === 'liftedShot') {
        this.lastKind = 'TIRO LEVANTADO';
      } else if (c.type === 'finesseShot') {
        this.lastKind = 'COLOCADO';
      } else if (c.type === 'shoot') {
        const style = c.driven ? 'driven' : '';
        const baseLbl = Act.SHOT_NAMES[Act.shotKind(pow, c.finesse, style)];
        this.lastKind = c.driven ? 'RASO POTENTE' : c.finesse ? 'COLOCADO' : baseLbl;
      } else if (c.type === 'powerShot') {
        this.lastKind = Act.SHOT_NAMES[Act.shotKind(clamp(0.76 + pow * 0.24, 0.76, 1), false, 'power')];
      } else if (c.type === 'outsideShot') {
        this.lastKind = Act.SHOT_NAMES.trivela;
      } else if (c.type === 'cometShot') {
        this.lastKind = Act.SHOT_NAMES.cometDrop;
      } else if (c.type === 'roarShot') {
        this.lastKind = Act.SHOT_NAMES.roarCannon;
      } else if (c.type === 'lob') {
        const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
        const isWing = p.u > (m.isFutsal ? F.HL - 14 : F.HL - 34) && Math.abs(p.v) > (m.isFutsal ? 4.5 : 9.5);
        this.lastKind = isWing
          ? (c.drivenCross ? 'CENTRO TENSO' : c.whippedCross ? 'CENTRO CON ROSCA' : c.floatedCross ? 'CENTRO BOMBEADO' : 'CENTRO')
          : 'PASE AÉREO';
      } else if (c.type === 'pass') {
        this.lastKind = (pow >= 0.86 && m.gameplayMode !== 'fifa16') ? 'PASE POTENTE' : (c.driven || pow > 0.72) ? 'PASE TENSO' : c.oneTwo ? 'PARED' : 'PASE RASO';
      }
      const btn = c.btn || c.type;
      if (inp.released(btn) || !inp.down(btn) || c.t > CHARGE_TIME + 0.2) {
        const power = this.power;
        const isShot = c.type === 'shoot' || c.type === 'finesseShot' || c.type === 'liftedShot' || c.type === 'powerShot' || c.type === 'outsideShot' || c.type === 'cometShot' || c.type === 'roarShot';
        const perfect = isShot && !taking && power >= 0.72 && power <= 0.87;
        const style = c.type === 'cometShot' ? 'cometDrop' : c.type === 'roarShot' ? 'roarCannon' : c.type === 'liftedShot' ? 'lifted' : c.type === 'powerShot' ? 'power' : c.type === 'outsideShot' ? 'outside' : c.driven ? 'driven' : '';
        const hasChargeDir = !!(c.aimX || c.aimZ);
        const extra = {
          driven: !!c.driven,
          dink: !!c.dink,
          drivenCross: !!c.drivenCross,
          whippedCross: !!c.whippedCross,
          floatedCross: !!c.floatedCross,
          oneTwo: !!(c.oneTwo || inp.down('oneTwo') || (isPad && padDown('switch'))),
          dirx: hasChargeDir ? c.aimX : (mv.x || 0),
          dirz: hasChargeDir ? c.aimZ : (mv.z || 0),
          hasChargeDir,
          dirMag: c.aimMag || Math.hypot(mv.x, mv.z),
          strongDir: !!c.aimStrong,
        };
        this.lastPerfect = perfect;
        this.charge = null;
        this.fire(p, c.type, power, c.finesse || c.type === 'finesseShot', style, perfect, extra);
      }
    }
    if (this.pendingThrough) {
      if (m.state !== STATE.PLAYING || m.ball.owner !== p || m.ball.held) {
        this.pendingThrough = null;
      } else {
        this.pendingThrough.t -= dt;
        if (mv.x || mv.z) {
          this.pendingThrough.dirx = mv.x;
          this.pendingThrough.dirz = mv.z;
        }
        if (this.pendingThrough.t <= 0) {
          const pt = this.pendingThrough;
          this.pendingThrough = null;
          this.lastKind = pt.oneTwo ? 'PARED FILTRADO' : 'FILTRADO RASO';
          this.fire(p, 'through', 0.48, false, '', false, {
            oneTwo: pt.oneTwo,
            lofted: false,
            dirx: pt.dirx,
            dirz: pt.dirz,
          });
        }
      }
    }
    if (inp.pressed('through')) {
      const modLoft = isPad ? padDown('switch') : inp.down('shield');
      const oneTwo = inp.down('oneTwo');
      const isDoubleTap = (m.clock - this.lastThroughTap) < 0.34;
      this.lastThroughTap = m.clock;
      if (modLoft || isDoubleTap || this.pendingThrough) {
        // El doble toque conserva el pase filtrado raso y solo ejecuta antes.
        const pt = this.pendingThrough;
        this.pendingThrough = null;
        this.lastKind = 'FILTRADO RASO';
        this.fire(p, 'through', 0.52, false, '', false, {
          oneTwo: oneTwo || !!(pt && pt.oneTwo),
          lofted: false,
          dirx: (mv.x || mv.z) ? mv.x : (pt ? pt.dirx : 0),
          dirz: (mv.x || mv.z) ? mv.z : (pt ? pt.dirz : 0),
        });
      } else if (m.ball.owner === p && !m.ball.held && !taking) {
        // Breve ventana (0.17s) para detectar doble toque de △ antes de soltar el filtrado raso
        this.pendingThrough = { t: 0.17, oneTwo, dirx: mv.x, dirz: mv.z };
      } else {
        // Si está recibiendo o en saque, encola/ejecuta al instante el filtrado raso
        this.lastKind = oneTwo ? 'PARED FILTRADO' : 'FILTRADO RASO';
        this.fire(p, 'through', 0.48, false, '', false, {
          oneTwo,
          lofted: false,
          dirx: mv.x,
          dirz: mv.z,
        });
      }
    }
    const ball = m.ball;
    const dAir = Math.hypot(ball.x - p.x, ball.z - p.z);
    const inAir = !ball.owner && !taking && (ball.y > 0.95 || ball.vy > 1.1) && dAir < 4.8;
    if (!canceledFakeShot && !superCanceled && !taking) {
      if (inAir && !isPad && inp.pressed('feint')) {
        const mode = p.u > HL - 28 && Math.abs(p.v) < 18 ? 'shot' : 'pass';
        p.queued = {
          type: 'header', mode, manualHeader: true,
          power: 0.72, finesse: false, x: mv.x, z: mv.z, t: 0.52,
        };
        this.lastKind = 'CABEZA';
        this.tryManualJump(p, mv.x, mv.z);
      } else if (isPad) {
        if (inp.released('feint') && this.feintHoldT < 0.22 && !this.feintComboUsed) {
          Act.feint(m, p, mv.x, mv.z);
        }
      } else if (inp.pressed('feint')) {
        Act.feint(m, p, mv.x, mv.z);
      }
    }
    if (inp.pressed('skill') && !taking) {
      const useRs = !!(inp._rsSkill && inp._rsDir && (inp._rsDir.x || inp._rsDir.z));
      const sw = isPad ? padDown('switch') : inp.down('switch');
      const sp = inp.down('sprint');
      const mod = (sw && sp) ? 'acro'
        : sw ? 'switch'
          : (isPad ? padDown('shield') : inp.down('shield')) ? 'shield'
            : (isPad ? padDown('feint') : inp.down('feint')) ? 'feint'
              : sp ? 'sprint' : '';
      Act.skillMove(m, p, useRs ? inp._rsDir.x : mv.x, useRs ? inp._rsDir.z : mv.z, { mod, fromUser: true });
    }
  }

  tryManualJump(p, dirX, dirZ) {
    const m = this.m, b = m.ball;
    if (!p || p.state !== 'free' || b.owner === p) return false;
    const hasDir = Math.hypot(dirX || 0, dirZ || 0) > 0.15;
    const face = hasDir ? Math.atan2(dirZ, dirX) : (!b.owner ? Math.atan2(b.z - p.z, b.x - p.x) : p.facing);
    p.facing = face;
    p.intent.face = face;
    p.jumpH = clamp(0.42 + p.a.fisico * 0.0044, 0.44, 0.82);
    const diving = !b.owner && p.speed > 3.8 && b.y > 0.9 && b.y < 2.18 && Math.hypot(b.x - p.x, b.z - p.z) < 4.2;
    if (diving) {
      p.vx += Math.cos(face) * 1.15;
      p.vz += Math.sin(face) * 1.15;
    }
    p.manualJump = true;
    p.setState('jump', diving ? 0.56 : 0.62, diving ? 2 : 0);
    return true;
  }

  defenseInput(p) {
    const m = this.m, inp = this.input, mv = this.cameraMovement(p), b = m.ball;
    const isPad = !!(inp.padUsing || inp.pad);
    this.charge = null;
    const dBall = Math.hypot(b.x - p.x, b.z - p.z);
    const aerial = !b.owner && (b.y > 0.95 || b.vy > 1.1) && dBall < 4.4;
    const c = b.owner;
    const shotBlock = !!(c && c.team !== p.team && c.state === 'kick' && Math.hypot(c.x - p.x, c.z - p.z) < 3.4);

    // --- FIFA 16 Slide-Tackle Cancel (sprint o contención tras barrida) ---
    if ((p.state === 'slide' || (p.state === 'down' && p.aux === 1)) && (inp.pressed('sprint') || inp.pressed('shield'))) {
      if (trySlideTackleCancel(m, p)) {
        this.lastKind = 'CANCELAR BARRIDA';
        return;
      }
    }

    if (inp.pressed('lob')) {
      if (aerial) {
        p.queued = { type: 'lob', manualHeader: true, mode: 'clear', power: 0.72, finesse: false, x: mv.x, z: mv.z, t: 0.45 };
        this.lastKind = 'CABEZA';
        this.tryManualJump(p, mv.x, mv.z);
      } else {
        Act.startTackle(m, p, false, mv.x, mv.z, { shoulder: inp.down('shield'), shotBlock });
      }
    }
    if (aerial) {
      if (!isPad && inp.pressed('feint')) {
        const mode = p.u < -HL + 30 ? 'clear' : 'pass';
        p.queued = { type: 'header', mode, manualHeader: true, power: 0.72, finesse: false, x: mv.x, z: mv.z, t: 0.5 };
        this.lastKind = 'CABEZA';
        this.tryManualJump(p, mv.x, mv.z);
        return;
      }
      if (inp.pressed('pass')) {
        p.queued = { type: 'pass', manualHeader: true, mode: 'pass', power: 0.58, finesse: false, x: mv.x, z: mv.z, t: 0.45 };
        this.lastKind = 'CABEZA';
        this.tryManualJump(p, mv.x, mv.z);
      } else if (inp.pressed('shoot')) {
        const mode = p.u > HL - 30 ? 'shot' : 'clear';
        p.queued = { type: 'lob', manualHeader: true, mode, power: 0.85, finesse: false, x: mv.x, z: mv.z, t: 0.45 };
        this.lastKind = 'CABEZA';
        this.tryManualJump(p, mv.x, mv.z);
      }
      return;
    }
    if (inp.pressed('pass')) Act.startTackle(m, p, false, mv.x, mv.z, { shoulder: inp.down('shield'), shotBlock });
    else if (inp.pressed('shoot')) Act.startTackle(m, p, true, mv.x, mv.z, { shotBlock });
  }

  fire(p, type, power, finesse, style = '', perfect = false, extra = {}) {
    const m = this.m, ball = m.ball, mv = this.cameraMovement(p);
    if (!this.canPlay(p)) {
      const dBall = Math.hypot(ball.x - p.x, ball.z - p.z);
      const looseOrOwnTeam = !ball.owner || ball.owner.team === p.team;
      const isAerialBall = !ball.owner && (ball.y > 0.95 || ball.vy > 1.15) && dBall < 4.8;
      if (looseOrOwnTeam && dBall < 12.5) {
        p.queued = {
          type, power, finesse, style, perfect,
          manualHeader: isAerialBall,
          driven: !!extra.driven,
          dink: !!extra.dink, drivenCross: !!extra.drivenCross,
          oneTwo: !!extra.oneTwo, lofted: !!extra.lofted,
          x: mv.x, z: mv.z, t: 0.5,
        };
      }
      if (isAerialBall && p.state === 'free') {
        this.tryManualJump(p, mv.x, mv.z);
      }
      return;
    }
    if (p.state !== 'free' && p.state !== 'hold') return;
    const sp = m.setPiece;
    const assist = m.passAssist || 'assisted';
    // Respeta la dirección sostenida durante toda la carga en vez del último frame al soltar
    const rawDx = extra.hasChargeDir ? (extra.dirx || 0) : ((mv.x || mv.z) ? mv.x : (extra.dirx || 0));
    const rawDz = extra.hasChargeDir ? (extra.dirz || 0) : ((mv.x || mv.z) ? mv.z : (extra.dirz || 0));
    const dirMag = extra.dirMag !== undefined ? extra.dirMag : Math.hypot(rawDx, rawDz);
    const strongDir = !!extra.strongDir || dirMag >= 0.78;
    const sa = (type === 'pass' || type === 'through') && !sp
      ? applySmartAssistPass(m, p, rawDx, rawDz, m.gameplayMode, { passAssist: assist, strongDir })
      : { dirx: rawDx, dirz: rawDz };
    const dirx = sa.dirx;
    const dirz = sa.dirz;
    const o = {
      dirx, dirz, power, finesse, style, perfect,
      driven: !!extra.driven,
      dink: !!extra.dink,
      drivenCross: !!extra.drivenCross,
      whippedCross: !!extra.whippedCross,
      floatedCross: !!extra.floatedCross,
      oneTwo: !!extra.oneTwo, lofted: !!extra.lofted,
      passAssist: assist, dirMag, strongDir,
    };
    if (sp && sp.taker === p) { this.fireSetPiece(p, sp, type, o); return; }
    if (ball.owner === p && ball.held) {
      if (type === 'pass' || type === 'through') {
        if (p.state === 'hold') p.setState('free');
        Act.gkThrow(m, p, o);
      } else {
        Act.dropKick(m, p, { ...o, power: Math.max(0.65, power) });
      }
      return;
    }
    this.openPlay(p, type, o);
  }

  openPlay(p, type, o) {
    const m = this.m;
    switch (type) {
      case 'pass': return Act.pass(m, p, o);
      case 'through': return Act.throughPass(m, p, o);
      case 'lob': {
        const u = p.u, v = p.v;
        const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
        const first = !!o.firstTouch || m.ball.owner !== p;
        const inWingZone = m.isFutsal
          ? (u > F.HL - 14 && Math.abs(v) > 4.5)
          : (u > F.HL - 34 && Math.abs(v) > 9.5);
        if (inWingZone) {
          return Act.cross(m, p, {
            power: o.power,
            driven: !!o.drivenCross,
            whipped: !!o.whippedCross,
            floated: !!o.floatedCross,
            firstTouch: first,
          });
        }
        if (u < -F.HL + (m.isFutsal ? 10 : 26) && (first || Act.pressure(m, p) > 0.7)) return Act.clearBall(m, p, o);
        return Act.lob(m, p, o);
      }
      case 'shoot': return Act.shoot(m, p, o);
      case 'finesseShot': return Act.shoot(m, p, { ...o, finesse: true });
      case 'liftedShot': return Act.liftedShot(m, p, o);
      case 'powerShot': return Act.powerShot(m, p, { ...o, power: clamp(0.76 + (o.power ?? 0.5) * 0.24, 0.76, 1) });
      case 'outsideShot': return Act.outsideShot(m, p, { ...o, power: clamp(0.36 + (o.power ?? 0.5) * 0.58, 0.36, 0.94) });
      case 'cometShot': return Act.cometShot(m, p, { ...o, power: clamp(0.68 + (o.power ?? 0.5) * 0.32, 0.68, 1) });
      case 'roarShot': return Act.roarShot(m, p, { ...o, power: clamp(0.86 + (o.power ?? 0.5) * 0.14, 0.86, 1) });
      case 'chip': return Act.chip(m, p, o);
      default: return false;
    }
  }

  /** Acción que quedó en cola y se ejecuta al primer contacto con el balón. */
  fireQueued(p) {
    const q = p.queued;
    p.queued = null;
    if (!q || (p.state !== 'free' && p.state !== 'jump')) return false;
    const mv = this.cameraMovement(p);
    const has = mv.x || mv.z;
    const effType = q.type === 'header' ? (q.mode === 'shot' ? 'shoot' : q.mode === 'clear' ? 'lob' : 'pass') : q.type;
    return !!this.openPlay(p, effType, {
      dirx: has ? mv.x : q.x, dirz: has ? mv.z : q.z,
      power: q.power, finesse: q.finesse, style: q.style || '', perfect: !!q.perfect,
      driven: !!q.driven, dink: !!q.dink, drivenCross: !!q.drivenCross,
      oneTwo: !!q.oneTwo, lofted: !!q.lofted, firstTouch: true,
    });
  }

  fireSetPiece(p, sp, type, o) {
    const m = this.m;
    const dir = p.team.dir;
    switch (sp.type) {
      case 'THROW_IN':
        Act.throwIn(m, p, { dirx: o.dirx, dirz: o.dirz, long: type === 'lob' || type === 'shoot' });
        break;
      case 'PENALTY': {
        if (type !== 'shoot' && type !== 'finesseShot' && type !== 'liftedShot' && type !== 'chip' && type !== 'powerShot' && type !== 'outsideShot') return;
        const F = m.isFutsal ? FUTSAL_PITCH : PITCH;
        const maxZ = F.GOAL_HW - (m.isFutsal ? 0.18 : 0.38);
        const maxY = F.GOAL_H - (m.isFutsal ? 0.28 : 0.30);
        const aimZ = clamp(this.penAimZ, -maxZ, maxZ);
        const aimY = clamp(this.penAimY, 0.14, maxY);
        m.startPenaltyRunup(p, {
          power: o.power,
          aimZ,
          aimY,
          finesse: !!(o.finesse || type === 'finesseShot'),
          chip: type === 'chip',
          style: type === 'powerShot' ? 'power' : type === 'outsideShot' ? 'outside' : type === 'liftedShot' ? 'lifted' : '',
        });
        break;
      }
      case 'CORNER':
        if (type === 'pass' || type === 'through') {
          Act.pass(m, p, sp.shortMate && !(o.dirx || o.dirz) ? { ...o, target: sp.shortMate, power: 0.26 } : o);
        } else {
          const side = Math.sign(p.z * dir);
          const inswing = !!(o.finesse || o.whippedCross || o.dirx * dir > 0.22);
          const olympic = !!(o.finesse && o.dirx * dir > 0.7 && o.power > 0.62);
          const zone = o.power < 0.35 ? 'near' : o.power < 0.72 ? 'spot' : 'far';
          Act.cross(m, p, {
            zone,
            power: o.power,
            driven: !!(o.drivenCross || o.driven),
            whipped: !!o.whippedCross,
            floated: !!o.floatedCross,
            olympic,
            curl: (inswing ? 1 : -1) * side * (olympic ? 0.92 : 0.64),
          });
        }
        break;
      case 'GOAL_KICK':
        if (type === 'pass' || type === 'through') Act.pass(m, p, o);
        else Act.lob(m, p, { ...o, power: Math.max(0.6, o.power) });
        break;
      case 'KICKOFF':
        Act.pass(m, p, o);
        break;
      default: {
        // FREE_KICK
        if (type === 'pass') {
          Act.pass(m, p, sp.decoy && !(o.dirx || o.dirz) ? { ...o, target: sp.decoy, power: 0.22 } : o);
        } else if (type === 'through') {
          Act.throughPass(m, p, o);
        } else if (type === 'lob') {
          if (p.u > HL - 38 && Math.abs(p.v) > 9) Act.cross(m, p, { power: o.power, driven: !!o.drivenCross });
          else Act.lob(m, p, o);
        } else {
          const gk = p.team.opponent.gk;
          const gx = HL * dir;
          const dxG = gx - m.ball.x;
          let z;
          if (Math.abs(o.dirz) > 0.22) {
            z = Math.sign(o.dirz) * (2.5 + o.power * 0.75);
          } else if (Math.cos(p.facing) * dir > 0.35) {
            const projZ = m.ball.z + Math.tan(p.facing) * dxG;
            z = clamp(projZ, -3.25, 3.25);
          } else {
            z = gk && gk.z > 0 ? -2.75 : 2.75;
          }
          const underWall = sp.direct && type === 'shoot' && o.power < 0.25 && !o.finesse;
          if (underWall) {
            Act.shoot(m, p, {
              power: 0.44,
              aimZ: clamp(z * 0.92, -3.05, 3.05),
              aimY: 0.16,
              underWall: true,
              sigmaMul: 0.85,
            });
            m.rules.wallJump(p.team.opponent, true);
          } else if (type === 'powerShot' || (type === 'shoot' && o.power >= 0.78 && !o.finesse)) {
            Act.shoot(m, p, {
              power: clamp(0.76 + o.power * 0.2, 0.76, 0.96),
              aimZ: z,
              aimY: 1.5 + o.power * 0.75,
              style: 'power',
              overWall: sp.direct,
              sigmaMul: 0.86,
            });
            if (sp.direct) m.rules.wallJump(p.team.opponent, true);
          } else if (type === 'outsideShot') {
            Act.shoot(m, p, {
              power: clamp(0.45 + o.power * 0.4, 0.45, 0.85),
              aimZ: z,
              aimY: 1.35 + o.power * 0.85,
              style: 'outside',
              dirz: o.dirz,
              overWall: sp.direct,
              sigmaMul: 0.85,
            });
            if (sp.direct) m.rules.wallJump(p.team.opponent, true);
          } else {
            const curveSign = -Math.sign(z || 1) * dir;
            Act.shoot(m, p, {
              power: clamp(0.38 + o.power * 0.32, 0.38, 0.74),
              aimZ: z,
              aimY: 1.38 + o.power * 0.9,
              finesse: true,
              curl: curveSign * (o.finesse ? 1.08 : 0.78),
              lift: -0.26,
              overWall: sp.direct,
              sigmaMul: 0.82,
            });
            if (sp.direct) m.rules.wallJump(p.team.opponent, true);
          }
        }
      }
    }
  }
}
