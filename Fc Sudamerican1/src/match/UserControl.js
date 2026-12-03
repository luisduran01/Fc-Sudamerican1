// Control del jugador humano: convierte la entrada en movimiento y acciones
// del futbolista seleccionado, tanto en juego abierto como en saques y penaltis.

import { clamp } from '../core/MathUtils.js';
import { PITCH, STATE } from '../core/Config.js';
import * as Act from './Actions.js';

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
    this.lastLobTap = -99;
    this.lastSprintTap = -99;
  }

  get power() {
    return this.charge ? clamp(this.charge.t / CHARGE_TIME, 0, 1) : 0;
  }

  get inSweetSpot() {
    if (!this.charge) return false;
    const t = this.charge.type;
    if (t !== 'shoot' && t !== 'powerShot' && t !== 'outsideShot') return false;
    const pow = this.power;
    return pow >= 0.72 && pow <= 0.87;
  }

  /** Lado al que se tira el portero del usuario en un penalti (o null = decide la IA). */
  penaltySide() {
    const z = this.input.move.z;
    return Math.abs(z) > 0.3 ? Math.sign(z) : null;
  }

  canPlay(p) {
    const b = this.m.ball;
    if (b.owner === p) return true;
    if (b.owner) return false;
    return Math.hypot(b.x - p.x, b.z - p.z) < 1.38 && b.y < 1.3;
  }

  update(dt) {
    const m = this.m, inp = this.input;
    const p = m.userTeam && this.side === m.userTeam.side ? m.controlled : m.remoteControlled;
    const mv = inp.move;
    this.idle = !(mv.x || mv.z);

    // Atajos tácticos en directo
    if (m.state === STATE.PLAYING || m.isSetPiece) {
      if (inp.pressed('mentDown')) m.adjustMentality(this.side, -1);
      if (inp.pressed('mentUp')) m.adjustMentality(this.side, 1);
      if (inp.pressed('offsideTrap')) m.triggerOffsideTrap(this.side);
      if (inp.pressed('teamPress')) m.triggerTeamPress(this.side);
      if (inp.pressed('tacticPreset')) m.cycleTacticPreset(this.side);
    }

    // Modo Tanda de penaltis
    if (m.state === STATE.SHOOTOUT && m.shootout) {
      const so = m.shootout;
      if (so.phase === 'ready') {
        if (so.team.side === this.side && so.taker) {
          this.shootoutAttackInput(so.taker, dt);
        } else if (so.team.opponent.side === this.side) {
          m.shootoutKeeperInput(this.side, mv.z);
        }
      } else {
        this.charge = null;
      }
      inp.endStep();
      return;
    }

    if (!p) { inp.endStep(); return; }
    const st = m.state, sp = m.setPiece, ball = m.ball;
    if (st === STATE.GOAL || p.state === 'celeb') { this.charge = null; inp.endStep(); return; }
    const taking = !!sp && sp.taker === p;
    const it = p.intent;

    if (inp.pressed('switch') && !taking) {
      if (m.userTeam && this.side === m.userTeam.side) m.switchPlayer();
      else m.switchRemotePlayer();
    }

    // --- Movimiento ---
    if (taking) {
      p.stop();
      if (!this.idle) {
        p.turnToward(Math.atan2(mv.z, mv.x), 4, dt);
        if (!ball.held) {
          p.x = sp.bx - Math.cos(p.facing) * 0.42;
          p.z = sp.bz - Math.sin(p.facing) * 0.42;
        }
      }
    } else if (!this.idle) {
      it.mx = mv.x; it.mz = mv.z;
      it.speed = 1;
      it.sprint = inp.down('sprint');
      it.face = null;
    } else if (!m.assist(p) && !(p.isGK && ball.owner === p && ball.held)) {
      p.stop();
      it.face = null;
    }

    if (st === STATE.PLAYING && p.fixed) p.fixed = false;

    const canAct = st === STATE.PLAYING || (taking && !sp.intro && st !== STATE.INTRO);
    if (!canAct) {
      m.gks[this.side].userRush = false;
      this.charge = null;
      inp.endStep();
      return;
    }

    const has = ball.owner === p;
    const canPlay = this.canPlay(p);
    const attacking = canPlay || m.possession === p.team;

    if (st === STATE.PLAYING && !taking && inp.pressed('callRun')) {
      m.callTeammateRun(this.side, p, mv.x, mv.z);
    }

    // Super Cancel (PES): anula acción en cola en pleno desplazamiento para retomar control manual
    let superCanceled = false;
    if (!has && !taking && p.queued && (inp.pressed('feint') || (inp.down('sprint') && inp.pressed('shield')) || (inp.pressed('sprint') && inp.down('shield')))) {
      p.queued = null;
      this.charge = null;
      this.lastKind = 'CANCEL';
      superCanceled = true;
      m.emit('tacticalCall', { side: this.side, team: this.team, kind: 'cancel' });
    }

    // Autopase en carrera (doble toque de sprint)
    if (has && !taking && !ball.held && inp.pressed('sprint')) {
      if (m.clock - this.lastSprintTap < 0.3 && (mv.x || mv.z || p.speed > 2)) {
        Act.knockOn(m, p, mv.x, mv.z);
        this.lastSprintTap = -99;
      } else {
        this.lastSprintTap = m.clock;
      }
    }

    // Salida manual del portero al pulsar gkRush mientras se defiende
    m.gks[this.side].userRush = !attacking && inp.down('gkRush');

    // --- Protección del balón y regate ágil (R1/Finesse Dribble) ---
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
    // --- Contención (jockey defensivo) ---
    if (!attacking && inp.down('shield')) {
      p.shielding = true;
      if (ball.owner && ball.owner.team !== p.team) {
        const c = ball.owner;
        const gx = -HL * p.team.dir;
        let gdx = gx - c.x, gdz = -c.z;
        const gl = Math.hypot(gdx, gdz) || 1;
        const tx = c.x + (gdx / gl) * 2.3 + c.vx * 0.2, tz = c.z + (gdz / gl) * 2.3 + c.vz * 0.2;
        if (this.idle) {
          const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
          if (d > 0.3) { it.mx = dx / d; it.mz = dz / d; it.speed = clamp(d / 2, 0.3, 1); it.sprint = d > 6; }
        } else it.speed = 0.8;
      }
      it.face = Math.atan2(ball.z - p.z, ball.x - p.x);
    }
    m.ais[p.team.side].teammatePress = !attacking && inp.down('through');

    if (attacking) this.attackInput(p, taking, dt, superCanceled);
    else this.defenseInput(p);
    inp.endStep();
  }

  shootoutAttackInput(p, dt) {
    const m = this.m, inp = this.input, mv = inp.move;
    if (!this.charge && inp.pressed('shoot')) {
      this.charge = { type: 'shoot', t: 0, finesse: false, driven: false };
    }
    const c = this.charge;
    if (c) {
      c.t += dt;
      this.lastKind = 'PENALTI';
      if (inp.released('shoot') || !inp.down('shoot') || c.t > CHARGE_TIME + 0.15) {
        const power = this.power;
        this.charge = null;
        m.takeShootoutKick(p, { dirz: mv.z, power });
      }
    }
  }

  attackInput(p, taking, dt, superCanceled = false) {
    const m = this.m, inp = this.input, mv = inp.move;
    let canceledFakeShot = false;
    // Amago de tiro: cancelar disparo o centro en carga pulsando pase o recorte
    if (this.charge && (this.charge.type === 'shoot' || this.charge.type === 'lob' || this.charge.type === 'powerShot' || this.charge.type === 'outsideShot')
      && !taking && (inp.pressed('pass') || inp.pressed('feint'))) {
      this.charge = null;
      this.lastKind = 'AMAGO';
      Act.fakeShot(m, p, mv.x, mv.z);
      canceledFakeShot = true;
    }

    if (!this.charge && !canceledFakeShot) {
      for (const type of ['pass', 'lob', 'shoot', 'powerShot', 'outsideShot']) {
        if (inp.pressed(type)) {
          let driven = false, dink = false, drivenCross = false;
          if (type === 'shoot') {
            driven = (m.clock - this.lastShootTap) < 0.28;
            this.lastShootTap = m.clock;
          } else if (type === 'pass') {
            dink = (m.clock - this.lastPassTap) < 0.28;
            this.lastPassTap = m.clock;
          } else if (type === 'lob') {
            drivenCross = (m.clock - this.lastLobTap) < 0.28;
            this.lastLobTap = m.clock;
          }
          this.charge = {
            type, t: 0, finesse: false, driven: type === 'pass' ? inp.down('shield') : driven,
            dink, drivenCross,
            oneTwo: inp.down('oneTwo'),
          };
          break;
        }
      }
    }
    const c = this.charge;
    if (c) {
      c.t += dt;
      if ((c.type === 'shoot' || c.type === 'lob') && inp.down('shield')) c.finesse = true;
      if (c.type === 'pass') {
        if (inp.down('shield')) c.driven = true;
        if (inp.down('oneTwo')) c.oneTwo = true;
      }
      const pow = this.power;
      if (c.type === 'shoot') {
        const style = c.driven ? 'driven' : '';
        this.lastKind = Act.SHOT_NAMES[Act.shotKind(pow, c.finesse, style)];
      } else if (c.type === 'powerShot') {
        this.lastKind = Act.SHOT_NAMES[Act.shotKind(clamp(0.76 + pow * 0.24, 0.76, 1), false, 'power')];
      } else if (c.type === 'outsideShot') {
        this.lastKind = Act.SHOT_NAMES.trivela;
      } else if (c.type === 'pass') {
        this.lastKind = (c.driven || pow > 0.68) ? 'PASE TENSO' : c.oneTwo ? 'PARED' : c.dink ? 'PASE PICADO' : 'PASE';
      }
      if (inp.released(c.type) || !inp.down(c.type) || c.t > CHARGE_TIME + 0.2) {
        const power = this.power;
        const isShot = c.type === 'shoot' || c.type === 'powerShot' || c.type === 'outsideShot';
        const perfect = isShot && !taking && power >= 0.72 && power <= 0.87;
        const style = c.type === 'powerShot' ? 'power' : c.type === 'outsideShot' ? 'outside' : c.driven ? 'driven' : '';
        const extra = {
          driven: !!c.driven,
          dink: !!c.dink,
          drivenCross: !!c.drivenCross,
          oneTwo: !!(c.oneTwo || inp.down('oneTwo')),
        };
        this.lastPerfect = perfect;
        this.charge = null;
        this.fire(p, c.type, power, c.finesse, style, perfect, extra);
      }
    }
    if (inp.pressed('through')) {
      const lofted = inp.down('shield');
      const oneTwo = inp.down('oneTwo');
      this.lastKind = lofted ? 'HUECO ALTO' : oneTwo ? 'PARED HUECO' : 'AL HUECO';
      this.fire(p, 'through', 0.5, false, '', false, {
        oneTwo,
        lofted,
      });
    }
    if (inp.pressed('chip')) this.fire(p, 'chip', 0.5, false);
    if (!canceledFakeShot && !superCanceled && inp.pressed('feint') && !taking) Act.feint(m, p, mv.x, mv.z);
    if (inp.pressed('skill') && !taking) Act.skillMove(m, p, mv.x, mv.z);
  }

  defenseInput(p) {
    const m = this.m, inp = this.input, mv = inp.move, b = m.ball;
    this.charge = null;
    if (inp.pressed('pass')) Act.startTackle(m, p, false, mv.x, mv.z, { shoulder: inp.down('shield') });
    else if (inp.pressed('shoot')) Act.startTackle(m, p, true, mv.x, mv.z);
    if (inp.pressed('lob')) {
      p.queued = { type: 'lob', power: 0.65, finesse: false, x: mv.x, z: mv.z, t: 0.9 };
      if (!b.owner && b.y > 1.22 && Math.hypot(b.x - p.x, b.z - p.z) < 2.85 && p.state === 'free') {
        p.facing = Math.atan2(b.z - p.z, b.x - p.x);
        p.jumpH = clamp(0.4 + p.a.fisico * 0.0042, 0.44, 0.78);
        p.setState('jump', 0.58, p.speed > 4.0 && b.y < 2.15 ? 2 : 0);
      }
    }
  }

  fire(p, type, power, finesse, style = '', perfect = false, extra = {}) {
    const m = this.m, ball = m.ball, mv = this.input.move;
    if (!this.canPlay(p)) {
      p.queued = {
        type, power, finesse, style, perfect,
        driven: !!extra.driven,
        dink: !!extra.dink, drivenCross: !!extra.drivenCross,
        oneTwo: !!extra.oneTwo, lofted: !!extra.lofted,
        x: mv.x, z: mv.z, t: 0.78,
      };
      if (!ball.owner && ball.y > 1.22 && Math.hypot(ball.x - p.x, ball.z - p.z) < 2.85 && p.state === 'free') {
        p.facing = Math.atan2(ball.z - p.z, ball.x - p.x);
        p.jumpH = clamp(0.38 + p.a.fisico * 0.0042, 0.42, 0.78);
        const diving = p.speed > 4.0 && ball.y < 2.15;
        p.setState('jump', 0.58, diving ? 2 : 0);
      }
      return;
    }
    if (p.state !== 'free' && p.state !== 'hold') return;
    const sp = m.setPiece;
    const o = {
      dirx: mv.x, dirz: mv.z, power, finesse, style, perfect,
      driven: !!extra.driven,
      dink: !!extra.dink, drivenCross: !!extra.drivenCross,
      oneTwo: !!extra.oneTwo, lofted: !!extra.lofted,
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
        const first = !!o.firstTouch || m.ball.owner !== p;
        if (u > HL - 30 && Math.abs(v) > 11) return Act.cross(m, p, { power: o.power, driven: !!(o.finesse || o.drivenCross), firstTouch: first });
        if (u < -HL + 26 && (first || Act.pressure(m, p) > 0.7)) return Act.clearBall(m, p, o);
        return Act.lob(m, p, o);
      }
      case 'shoot': return Act.shoot(m, p, o);
      case 'powerShot': return Act.powerShot(m, p, { ...o, power: clamp(0.76 + (o.power ?? 0.5) * 0.24, 0.76, 1) });
      case 'outsideShot': return Act.outsideShot(m, p, { ...o, power: clamp(0.36 + (o.power ?? 0.5) * 0.58, 0.36, 0.94) });
      case 'chip': return Act.chip(m, p, o);
      default: return false;
    }
  }

  /** Acción que quedó en cola y se ejecuta al primer contacto con el balón. */
  fireQueued(p) {
    const q = p.queued;
    p.queued = null;
    if (!q || (p.state !== 'free' && p.state !== 'jump')) return false;
    const mv = this.input.move;
    const has = mv.x || mv.z;
    return !!this.openPlay(p, q.type, {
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
        if (type !== 'shoot' && type !== 'chip') return;
        const z = Math.abs(o.dirz) > 0.3 ? Math.sign(o.dirz) * (2.1 + o.power * 1.1) : (m.rng.next() - 0.5) * 1.6;
        Act.shoot(m, p, { power: clamp(0.35 + o.power * 0.5, 0, 0.9), aimZ: z, aimY: 0.2 + o.power * 2.0, sigmaMul: 0.75 + o.power * 0.6 });
        break;
      }
      case 'CORNER':
        if (type === 'pass' || type === 'through') Act.pass(m, p, o);
        else {
          const side = Math.sign(p.z * dir);
          const inswing = o.dirx * dir > 0.3;
          Act.cross(m, p, { power: o.power, curl: (inswing ? 1 : -1) * side * 0.42 });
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
        if (type === 'pass') Act.pass(m, p, o);
        else if (type === 'through') Act.throughPass(m, p, o);
        else if (type === 'lob') {
          if (p.u > HL - 36 && Math.abs(p.v) > 10) Act.cross(m, p, { power: o.power });
          else Act.lob(m, p, o);
        } else {
          const gk = p.team.opponent.gk;
          const z = Math.abs(o.dirz) > 0.3 ? Math.sign(o.dirz) * 2.9 : (gk && gk.z > 0 ? -2.7 : 2.7);
          Act.shoot(m, p, {
            power: 0.3 + o.power * 0.35, aimZ: z, aimY: 1.2 + o.power * 1.3,
            curl: o.finesse ? -Math.sign(z) * dir * 0.5 : -Math.sign(z) * dir * 0.2, sigmaMul: 0.9,
          });
          m.rules.wallJump(p.team.opponent);
        }
      }
    }
  }
}
