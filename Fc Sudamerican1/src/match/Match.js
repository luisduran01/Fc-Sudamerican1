// El partido: máquina de estados, bucle de simulación y conexión entre
// balón, jugadores, IA, porteros, árbitro y reglamento.

import { RNG, clamp, angDiff, colorDistance, lerp } from '../core/MathUtils.js';
import { PITCH, TURF, STATE, SET_PIECES } from '../core/Config.js';
import { EventBus } from '../core/EventBus.js';
import { GK_KITS } from '../data/TeamsData.js';
import { DIFFICULTIES, TEAMMATE_PROFILE, LIVE_PLANS } from './Tactics.js';
import { Ball } from './Ball.js';
import { Team } from './Team.js';
import { TeamAI } from './TeamAI.js';
import { GoalkeeperAI } from './Goalkeeper.js';
import { Referee, GESTURE } from './Referee.js';
import { MatchRules } from './MatchRules.js';
import { Replay, HEADER, STRIDE } from './Replay.js';
import { PSTATE } from './Player.js';
import { computeReception, resolvePlayerCollisions } from './Physics.js';
import * as Act from './Actions.js';

const { HL, HW } = PITCH;
const PASS_TYPES = new Set(['pass', 'through', 'lob', 'cross', 'throw', 'header']);

/** Decide qué equipación viste cada equipo evitando que se confundan. */
export function resolveKits(home, away, homeChoice, awayChoice) {
  const hk = homeChoice === 'away' ? home.away : home.home;
  let ak;
  if (awayChoice === 'home') ak = away.home;
  else if (awayChoice === 'away') ak = away.away;
  else ak = colorDistance(hk.shirt, away.home.shirt) < 0.5 ? away.away : away.home;
  if (!awayChoice && colorDistance(hk.shirt, ak.shirt) < 0.4) ak = away.home;
  const taken = [hk.shirt, ak.shirt, '#2e7d32'];
  const pickGk = () => {
    let best = GK_KITS[0], bs = -1;
    for (const k of GK_KITS) {
      let s = 9;
      for (const c of taken) s = Math.min(s, colorDistance(k.shirt, c));
      if (s > bs) { bs = s; best = k; }
    }
    taken.push(best.shirt);
    return best;
  };
  return { home: hk, away: ak, homeGk: pickGk(), awayGk: pickGk() };
}

export class Match {
  /**
   * o: { home, away, homeTactics, awayTactics, homeKit, awayKit, difficulty,
   *      halfMinutes, userSide (0, 1 o null), seed, external }
   */
  constructor(o) {
    this.opts = o;
    this.rng = new RNG(o.seed ?? ((Date.now() ^ (Math.random() * 1e9)) >>> 0));
    this.bus = new EventBus();
    this.halfLen = (o.halfMinutes ?? 5) * 60;
    this.external = !!o.external; // hay un Game que gestiona repeticiones y pausas
    this.tiebreaker = o.tiebreaker || 'none';
    this.startMode = o.startMode || 'match';
    const diff = DIFFICULTIES[o.difficulty] || DIFFICULTIES.normal;
    const kits = resolveKits(o.home, o.away, o.homeKit, o.awayKit);
    this.kits = kits;
    const prof = (side) => (o.profiles ? DIFFICULTIES[o.profiles[side]] : o.userSide === side ? TEAMMATE_PROFILE : diff);
    this.teams = [
      new Team(o.home, 0, o.homeTactics, kits.home, kits.homeGk, prof(0)),
      new Team(o.away, 1, o.awayTactics, kits.away, kits.awayGk, prof(1)),
    ];
    this.teams[0].opponent = this.teams[1];
    this.teams[1].opponent = this.teams[0];
    this.userTeam = o.userSide === 0 || o.userSide === 1 ? this.teams[o.userSide] : null;
    if (this.userTeam) this.userTeam.isUser = true;
    this.roster = [...this.teams[0].players, ...this.teams[1].players];
    const weather = o.stadiumWeather || (o.night ? 'noche' : 'soleado');
    for (const player of this.roster) player.surface = weather;
    this.active = this.roster.slice();
    this.ball = new Ball();
    this.ball.surface = weather;
    this.ballPrev = { x: 0, y: 0, z: 0 };
    this.turfNX = TURF.NX;
    this.turfNZ = TURF.NZ;
    this.turfWear = new Float32Array(this.turfNX * this.turfNZ);
    this.turfMoisture = new Float32Array(this.turfNX * this.turfNZ);
    this.wearEvents = [];
    this._ballEnv = { windX: 0, windZ: 0, airDensity: 1, restMul: 1, dragMul: 1, rollMul: 1 };
    this.initTurfAndWeather(weather, o.altitude || 0);
    this.rules = new MatchRules(this);
    this.referee = new Referee(this);
    this.ais = [new TeamAI(this.teams[0], this), new TeamAI(this.teams[1], this)];
    this.gks = [new GoalkeeperAI(this.teams[0], this), new GoalkeeperAI(this.teams[1], this)];
    this.replay = new Replay(this);
    this.user = null;          // UserControl, si hay jugador humano
    this.remoteUser = null;
    this.remoteTeam = o.remoteSide === 0 || o.remoteSide === 1 ? this.teams[o.remoteSide] : null;
    this.remoteControlled = null;
    this.controlled = null;
    this.possession = null;
    this.setPiece = null;
    this.next = null;
    this.deadDur = 0;
    this.live = false;
    this.tick = 0;
    this.clock = 0;            // tiempo total de simulación
    this.time = 0;             // tiempo de juego en la parte actual
    this.half = 1;
    this.stoppageSec = 0;
    this.addedMin = 1;
    this.addedAnnounced = false;
    this.nextPhase = null;
    this.momentum = 0;         // -1 visitante .. +1 local
    this.advantage = null;
    this.shotsLog = [];
    this.shootout = null;
    this.shootoutWinner = null;
    this.training = this.startMode === 'training' ? { drill: 'open', shots: 0, goals: 0 } : null;
    this.scorers = [];
    this.goalInfo = null;
    this.foulInfo = null;
    this.refSpot = null;
    this.sprayInfo = null;
    this.lastShooter = null;
    this.chanceFlag = null;
    this.replayRequest = null;
    this.switchT = 99;
    this.switchIdx = 0;
    this.remoteSwitchT = 99;
    this.remoteSwitchIdx = 0;
    this.planIdx = [0, 0];
    this.firstKickoff = this.rng.chance(0.5) ? this.teams[0] : this.teams[1];
    this.kickoffNext = this.firstKickoff;
    this.state = STATE.INTRO;
    this.stateT = 0;
    this.setPiece = this.rules.setup({ type: 'KICKOFF', team: this.firstKickoff });
    this.setPiece.intro = true;
    if (this.userTeam) this.setControlled(this.userTeam === this.firstKickoff ? this.setPiece.taker : null);
    if (this.remoteTeam) this.setRemoteControlled(this.remoteTeam === this.firstKickoff ? this.setPiece.taker : null);
    this.bus.on('save', (d) => {
      if (!d.catch && (d.xg > 0.2 || d.speed > 20)) this.chanceFlag = { time: this.clock };
      if (d.gk) this.shiftMomentum(d.gk.team.side, 0.12);
    });
    this.bus.on('shot', (d) => {
      if (d.team) this.shiftMomentum(d.team.side, d.onTarget ? 0.12 : 0.06);
    });
    this.bus.on('tackle', (d) => {
      if (d.clean && d.player) this.shiftMomentum(d.player.team.side, 0.05);
    });
    this.bus.on('goal', (d) => {
      if (d.team) this.shiftMomentum(d.team.side, 0.34);
      this.addStoppage(1.5);
    });
    this.bus.on('cramp', () => this.addStoppage(0.9));
  }

  initTurfAndWeather(weather, altitudeMeters = 0) {
    const nx = this.turfNX, nz = this.turfNZ;
    const baseMoist = weather === 'lluvia' ? 0.42 : weather === 'nieve' ? 0.30 : weather === 'noche' ? 0.14 : 0.04;
    for (let j = 0; j < nz; j++) {
      const z = -HW + (j + 0.5) * TURF.CELL_D;
      for (let i = 0; i < nx; i++) {
        const x = -HL + (i + 0.5) * TURF.CELL_W;
        const idx = j * nx + i;
        const patch = 0.5 + 0.5 * Math.sin(x * 0.17 + z * 0.13) * Math.cos(x * 0.09 - z * 0.21);
        this.turfMoisture[idx] = clamp(baseMoist + (weather === 'lluvia' ? patch * 0.38 : patch * 0.12), 0, 1);
        // Desgaste inicial realista en áreas chicas, puntos de penalti y círculo central
        let wear = 0;
        for (const k of [-1, 1]) {
          const dSix = Math.hypot(x - k * (HL - 2.9), z);
          if (dSix < 8.0) wear = Math.max(wear, (1 - dSix / 8.0) * 0.36);
          const dPen = Math.hypot(x - k * (HL - PITCH.PEN_SPOT), z);
          if (dPen < 1.8) wear = Math.max(wear, 0.28);
        }
        const dMid = Math.hypot(x, z);
        if (dMid < 2.8) wear = Math.max(wear, 0.18);
        this.turfWear[idx] = wear;
      }
    }
    const windAng = this.rng.next() * Math.PI * 2;
    const windMag = (weather === 'lluvia' ? 2.4 : weather === 'nieve' ? 2.0 : 1.1) + this.rng.next() * 1.4;
    this.windBaseX = Math.cos(windAng) * windMag;
    this.windBaseZ = Math.sin(windAng) * windMag;
    this.airDensity = clamp(1 - (altitudeMeters / 9500) - (weather === 'soleado' ? 0.01 : -0.02), 0.78, 1.08);
  }

  turfCell(x, z) {
    const ix = clamp(Math.floor((x + HL) / TURF.CELL_W), 0, this.turfNX - 1);
    const iz = clamp(Math.floor((z + HW) / TURF.CELL_D), 0, this.turfNZ - 1);
    return iz * this.turfNX + ix;
  }

  addTurfWear(x, z, amount, ang = 0, kind = 0) {
    if (Math.abs(x) > HL || Math.abs(z) > HW) return;
    const idx = this.turfCell(x, z);
    const prev = this.turfWear[idx];
    this.turfWear[idx] = Math.min(1, prev + amount);
    if (amount >= 0.045 && this.wearEvents.length < 240) {
      this.wearEvents.push({ x, z, ang, kind, strength: clamp(amount * 6, 0.35, 1) });
    }
  }

  turfGripAt(x, z) {
    if (Math.abs(x) > HL + 1 || Math.abs(z) > HW + 1) return 1;
    const idx = this.turfCell(x, z);
    const wear = this.turfWear[idx];
    const moist = this.turfMoisture[idx];
    return clamp(1 - wear * 0.16 - moist * 0.12, 0.72, 1);
  }

  ballEnvAt(x, z) {
    const env = this._ballEnv;
    const gust = 1 + 0.28 * Math.sin(this.clock * 0.23) + 0.14 * Math.cos(this.clock * 0.57);
    env.windX = this.windBaseX * gust;
    env.windZ = this.windBaseZ * gust;
    env.airDensity = this.airDensity;
    const idx = this.turfCell(x, z);
    const wear = this.turfWear[idx];
    const moist = this.turfMoisture[idx];
    env.restMul = clamp(1 - wear * 0.16 - moist * 0.14, 0.65, 1);
    env.dragMul = clamp(1 - wear * 0.10 - moist * 0.06, 0.76, 1);
    env.rollMul = clamp(1 + wear * 0.28 + moist * 0.16, 1, 1.55);
    return env;
  }

  addStoppage(sec) {
    if (this.training || this.state === STATE.SHOOTOUT) return;
    this.stoppageSec = clamp(this.stoppageSec + sec, 0, 8);
  }

  addedMinutes() {
    if (this.addedMin && this.external && this.stoppageSec === 0) return this.addedMin;
    const scale = this.half >= 3 ? 0.45 : 0.68;
    return clamp(Math.round(Math.max(1, this.stoppageSec * scale)), 1, 5);
  }

  emit(type, data) {
    this.bus.emit(type, data);
  }

  on(type, fn) {
    return this.bus.on(type, fn);
  }

  shiftMomentum(side, amount) {
    const sign = side === 0 ? 1 : -1;
    this.momentum = clamp(this.momentum + sign * amount, -1, 1);
  }

  currentHalfLen() {
    return this.half >= 3 ? this.halfLen * 0.34 : this.halfLen;
  }

  // -------------------------------------------------------------------------
  // Reloj
  // -------------------------------------------------------------------------
  minute() {
    const k = Math.min(1, this.time / this.currentHalfLen());
    if (this.half === 1) return Math.floor(k * 45);
    if (this.half === 2) return Math.floor(45 + k * 45);
    if (this.half === 3) return Math.floor(90 + k * 15);
    return Math.floor(105 + k * 15);
  }

  clockText() {
    if (this.state === STATE.SHOOTOUT) return 'PENALTIS';
    if (this.training) return 'ENTRENO';
    const hl = this.currentHalfLen();
    const k = Math.min(this.time, hl) / hl;
    let total = 0;
    if (this.half === 1) total = k * 45 * 60;
    else if (this.half === 2) total = 45 * 60 + k * 45 * 60;
    else if (this.half === 3) total = 90 * 60 + k * 15 * 60;
    else total = 105 * 60 + k * 15 * 60;
    const mm = Math.floor(total / 60), ss = Math.floor(total % 60);
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  get isSetPiece() {
    return SET_PIECES.has(this.state);
  }

  // -------------------------------------------------------------------------
  // Control del usuario
  // -------------------------------------------------------------------------
  setControlled(p) {
    if (!this.userTeam) { this.controlled = null; return; }
    if (!p || p.team !== this.userTeam || p.sentOff) p = this.bestToControl(null);
    if (this.controlled !== p) {
      if (this.controlled) this.controlled.shielding = false;
      this.controlled = p;
      this.emit('controlChange', { player: p });
    }
  }

  setRemoteControlled(p) {
    if (!this.remoteTeam) { this.remoteControlled = null; return; }
    if (!p || p.team !== this.remoteTeam || p.sentOff) p = this.bestToControl(null, this.remoteTeam);
    if (this.remoteControlled !== p) {
      if (this.remoteControlled) this.remoteControlled.shielding = false;
      this.remoteControlled = p;
      this.emit('remoteControlChange', { player: p });
    }
  }

  bestToControl(exclude, team = this.userTeam) {
    const b = this.ball;
    let best = null, bd = 1e9;
    for (const p of team.players) {
      if (p === exclude || p.sentOff || (p.isGK && b.owner !== p)) continue;
      const d = Math.hypot(p.x - b.x, p.z - b.z) + (p.state !== 'free' ? 4 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    return best || team.players[0];
  }

  /** Cambio manual de jugador estilo FIFA (prioriza cobertura entre balón y portería al defender). */
  switchPlayer() {
    if (!this.userTeam) return;
    const b = this.ball, team = this.userTeam;
    if (b.owner && b.owner.team === team) { this.setControlled(b.owner); return; }
    const defending = this.possession && this.possession !== team;
    const score = (p) => p.ai.eta + (defending ? ((b.x - p.x) * team.dir < 1.2 ? -0.35 : 0.42) : 0);
    const list = team.players.filter((p) => !p.isGK && !p.sentOff).sort((a, c) => score(a) - score(c));
    if (!list.length) return;
    if (this.switchT > 0.9) this.switchIdx = 0;
    this.switchT = 0;
    let pick = list[this.switchIdx % list.length];
    if (pick === this.controlled && list.length > 1) pick = list[++this.switchIdx % list.length];
    this.switchIdx++;
    this.setControlled(pick);
  }

  switchRemotePlayer() {
    if (!this.remoteTeam) return;
    const b = this.ball, team = this.remoteTeam;
    if (b.owner && b.owner.team === team) { this.setRemoteControlled(b.owner); return; }
    const defending = this.possession && this.possession !== team;
    const score = (p) => p.ai.eta + (defending ? ((b.x - p.x) * team.dir < 1.2 ? -0.35 : 0.42) : 0);
    const list = team.players.filter((p) => !p.isGK && !p.sentOff).sort((a, c) => score(a) - score(c));
    if (!list.length) return;
    if (this.remoteSwitchT > 0.9) this.remoteSwitchIdx = 0;
    this.remoteSwitchT = 0;
    let pick = list[this.remoteSwitchIdx % list.length];
    if (pick === this.remoteControlled && list.length > 1) pick = list[++this.remoteSwitchIdx % list.length];
    this.remoteSwitchIdx++;
    this.setRemoteControlled(pick);
  }

  /** ¿Debe la IA mover por un momento al jugador controlado? (recepción asistida) */
  assist(p) {
    const b = this.ball;
    const u = p === this.controlled ? this.user : p === this.remoteControlled ? this.remoteUser : null;
    return !!u && u.idle && !b.owner && b.passTarget === p && p.state === 'free';
  }

  // -------------------------------------------------------------------------
  // Posesión y control del balón
  // -------------------------------------------------------------------------
  giveBall(p, steal) {
    const b = this.ball;
    const prev = b.lastKicker, type = b.kickType;
    if (prev && prev !== p && PASS_TYPES.has(type)) {
      if (prev.team === p.team) {
        p.team.stats.passesOk++;
        p.ai.from = prev;
        this.emit('passComplete', { from: prev, to: p, type });
      } else {
        this.emit('interception', { player: p, from: prev });
      }
    }
    const changed = this.possession && this.possession !== p.team;
    if (prev && prev.team !== p.team && (prev.u < -HL + 38 || b.kickType === 'error')) {
      prev.mistakeShakeT = Math.max(prev.mistakeShakeT, 5.5);
    }
    b.owner = p;
    b.held = false;
    b.frozen = false;
    b.lastTouch = p;
    b.passTarget = null;
    b.kickType = null;
    b.shot = null;
    b.offside = null;
    if (steal) b.touchBounceT = 0;
    if (!b.touchBounceT) b.vy = 0;
    b.inNet = 0;
    const ai = p.ai;
    ai.holdT = 0;
    ai.decT = p.team.profile.reaction * (0.45 + this.rng.next() * 0.65);
    ai.runTo = null;
    ai.dribX = p.team.dir; ai.dribZ = 0; ai.dribSprint = false;
    if (this.userTeam === p.team) this.setControlled(p);
    else if (this.userTeam && this.controlled && changed) {
      // Pérdida: si el jugador controlado está lejos o en el suelo, pasa al mejor situado
      const c = this.controlled;
      const best = this.bestToControl(null, this.userTeam);
      const dc = Math.hypot(c.x - b.x, c.z - b.z), db = Math.hypot(best.x - b.x, best.z - b.z);
      if (c.state === 'down' || c.state === 'stun' || dc > db + 14) this.setControlled(best);
    }
    if (this.remoteTeam === p.team) this.setRemoteControlled(p);
    else if (this.remoteTeam && this.remoteControlled && changed) {
      const c = this.remoteControlled;
      const best = this.bestToControl(null, this.remoteTeam);
      const dc = Math.hypot(c.x - b.x, c.z - b.z), db = Math.hypot(best.x - b.x, best.z - b.z);
      if (c.state === 'down' || c.state === 'stun' || dc > db + 14) this.setRemoteControlled(best);
    }
    this.emit('control', { player: p, steal: !!steal });
  }

  updatePossession(dt) {
    const b = this.ball;
    let t = null;
    if (b.owner) t = b.owner.team;
    else if (b.passTarget) t = b.passTarget.team;
    else if (b.lastKicker && this.clock - b.kickTime < 2.5 && (b.kickType === 'shot' || b.kickType === 'cross' || b.kickType === 'lob' || b.kickType === 'through')) t = b.lastKicker.team;
    this.possession = t;
    if (this.state === STATE.PLAYING && b.owner) b.owner.team.stats.possT += dt;
  }

  /** Recepciones, controles defectuosos, rechaces y cortes con el cuerpo. */
  updateControl() {
    const b = this.ball, rng = this.rng;
    if (b.owner) {
      const o = b.owner;
      if (o.state === 'down' || o.state === 'slide' || o.sentOff) {
        b.owner = null; b.held = false; b.touchBounceT = 0;
      } else if (b.touchBounceT > 0 && !b.held) {
        if (Math.hypot(b.x - o.x, b.z - o.z) > 1.75 || b.y > 1.85) {
          b.owner = null;
          b.touchBounceT = 0;
        }
      }
      return;
    }
    if (b.frozen || b.y > 1.56) return;
    let best = null, bd = b.y > 1.25 ? 0.74 : 0.9;
    const all = this.active;
    // Cortar un balón rápido del rival es más difícil que recibir uno propio:
    // hay que estar de verdad en la trayectoria, y hace falta un instante para reaccionar.
    const kteam = b.lastKicker ? b.lastKicker.team : null;
    const bsp = Math.hypot(b.vx, b.vz);
    const fresh = this.clock - b.kickTime < 0.22;
    let limbBlocker = null, limbDist = 1.08;
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (p.cooldownControl > 0) continue;
      // Evaluación de piernas extendidas en entradas/bloqueos para desvíos reales
      if ((p.state === 'tackle' || p.state === 'slide') && (!kteam || p.team !== kteam) && b.y < 0.85) {
        const extX = p.x + Math.cos(p.tackleDir) * (p.state === 'slide' ? 0.92 : 0.72);
        const extZ = p.z + Math.sin(p.tackleDir) * (p.state === 'slide' ? 0.92 : 0.72);
        const dl = Math.hypot(b.x - extX, b.z - extZ);
        if (dl < limbDist) { limbDist = dl; limbBlocker = p; }
        continue;
      }
      if (p.state !== 'free' && p.state !== 'jump') continue;
      if (p.state === 'jump' && b.y > 1.08) continue;
      if (p.isGK && this.gks[p.team.side].inBox(p.x, p.z)) continue;
      let d = Math.hypot(b.x - (p.x + p.dirX * 0.3), b.z - (p.z + p.dirZ * 0.3));
      if (kteam && p.team !== kteam && bsp > 7) {
        const perp = Math.abs((p.x - b.x) * b.vz - (p.z - b.z) * b.vx) / bsp;
        if (perp > (fresh ? 0.42 : 0.62)) continue;
        if (!fresh && bsp > 9.5 && b.y < 0.34 && perp < 0.21 && p.speed > 2.4 && p.state === 'free'
          && rng.chance(clamp(0.18 + (b.lastKicker ? (b.lastKicker.a.pase - p.a.defensa) * 0.004 : 0), 0.06, 0.36))) {
          p.cooldownControl = 0.36;
          p.setState('stun', 0.3, 0);
          this.emit('nutmeg', { victim: p, passer: b.lastKicker });
          continue;
        }
        d += 0.12;
      }
      if (d < bd) { bd = d; best = p; }
    }
    if (!best && limbBlocker) {
      // Pierna extendida bloquea o desvía el balón físicamente
      const p = limbBlocker;
      const nx = Math.cos(p.tackleDir + (rng.next() - 0.5) * 0.5);
      const nz = Math.sin(p.tackleDir + (rng.next() - 0.5) * 0.5);
      const sp = Math.max(4.5, bsp * 0.45);
      b.vx = nx * sp; b.vz = nz * sp; b.vy = clamp(Math.abs(b.vy) * 0.3 + 1.1, 0.3, 3.4);
      b.spinY *= 0.25; b.lift = 0;
      b.lastTouch = p; b.predTick = -1;
      p.cooldownControl = 0.32;
      p.tackleResolved = true;
      this.emit('block', { player: p, speed: bsp });
      return;
    }
    if (!best) return;
    const p = best;
    if (this.rules.onTouch(p)) return;
    if (p.queued) {
      const u = this.user && p === this.controlled ? this.user : (this.remoteUser && p === this.remoteControlled ? this.remoteUser : null);
      if (u) {
        b.touchBounceT = 0;
        this.giveBall(p, false);
        if (u.fireQueued(p)) return;
      }
    }
    const rel = Math.hypot(b.vx - p.vx, b.vy, b.vz - p.vz);
    const backOff = bsp > 4.5 ? Math.abs(angDiff(p.facing, Math.atan2(-b.vz, -b.vx))) : 0;
    const backPenalty = backOff > 0.85 ? clamp((backOff - 0.85) * 0.24, 0, 0.38) : 0;
    const aerialPenalty = Math.abs(b.vy) > 3.0 ? clamp((Math.abs(b.vy) - 3.0) * 0.08, 0, 0.22) : 0;
    const pres = Act.pressure(this, p);
    let diff = rel / (10 + p.a.control * 0.22) + pres * 0.14 + (b.y > 0.6 ? 0.2 : 0) +
      backPenalty + aerialPenalty + (p.speed > 6.5 ? 0.1 : 0) +
      rng.next() * 0.35 * (1.3 - p.a.control / 100) + p.fatigue * 0.12 +
      (p.mistakeShakeT > 0 ? 0.1 : 0) + clamp(1 - p.localGrip, 0, 0.25) * 0.4;
    if (b.passTarget === p) diff -= 0.18;
    if (p.intent.sprint) diff += 0.08;
    if (p.shielding) diff -= 0.08;
    const enemyShot = b.kickType === 'shot' && b.lastKicker && b.lastKicker.team !== p.team;
    if (enemyShot) diff += 0.5;

    const hasMove = !!(p.intent.mx || p.intent.mz);
    const isHuman = (this.user && p === this.controlled) || (this.remoteUser && p === this.remoteControlled);
    const receiveAngle = p.intent.face !== null ? p.intent.face
      : (isHuman && hasMove) ? Math.atan2(p.intent.mz, p.intent.mx)
        : (hasMove ? Math.atan2(p.intent.mz, p.intent.mx) : p.facing);
    const firstTouchKnock = diff < 1 && isHuman && p.intent.sprint && hasMove && !enemyShot
      && (Math.abs(angDiff(Math.atan2(b.vz, b.vx), receiveAngle)) > 0.35 || Act.nearestOpponentDist(p.team, p.x, p.z) < 3.6);

    const rec = computeReception(b, p, receiveAngle, diff, firstTouchKnock, enemyShot);
    if (!rec.loose) {
      // Recepción física: velocidad relativa + rebote amortiguado según estadística de control
      const snap = firstTouchKnock ? 0.42 : 0.35;
      b.x = lerp(b.x, p.x + Math.cos(receiveAngle) * rec.touchDist, snap);
      b.z = lerp(b.z, p.z + Math.sin(receiveAngle) * rec.touchDist, snap);
      if (firstTouchKnock) {
        const pushSp = Math.min(p.topSpeed() * 0.94, 5.4 + p.a.control * 0.012);
        p.vx = Math.cos(receiveAngle) * pushSp;
        p.vz = Math.sin(receiveAngle) * pushSp;
        p.facing = receiveAngle;
        p.knockOnT = 0.22;
      } else {
        p.turnToward(receiveAngle, 18, 0.04, true);
        if (rec.relSpeed > 6.5 && !enemyShot) p.softTouchT = 0.22;
      }
      b.vx = rec.nvx;
      b.vy = rec.nvy;
      b.vz = rec.nvz;
      b.spinY = rec.nspin;
      b.touchBounceT = rec.bounceDur;
      if (b.y >= 0.48 && !enemyShot && !firstTouchKnock && p.state === 'free') {
        p.trapDur = 0.34;
        p.trapT = 0.34;
        this.emit('trap', { player: p, height: b.y });
      }
      this.giveBall(p, false);
      return;
    }

    // Control largo o rechace físico
    b.vx = rec.nvx;
    b.vy = rec.nvy;
    b.vz = rec.nvz;
    b.spinY = rec.nspin;
    b.touchBounceT = 0;
    b.lastTouch = p;
    b.predTick = -1;
    p.cooldownControl = 0.3;
    if (enemyShot && !p.isGK && p.state === 'free' && p.cooldownTackle <= 0 && rel > 12) {
      p.tackleDir = Math.atan2(b.z - p.z, b.x - p.x);
      p.tackleResolved = true;
      p.setState('tackle', 0.28, 2);
      this.emit('block', { player: p, speed: rel });
      if (Math.abs(b.x) > HL - 1.85 && Math.abs(b.z) < PITCH.GOAL_HW + 0.55 && b.y < PITCH.GOAL_H + 0.3) {
        this.emit('goalLineSave', { player: p, team: p.team, gk: false });
      }
    }
    if (b.passTarget && b.passTarget.team !== p.team) b.passTarget = null;
    this.emit('touch', { player: p, block: enemyShot, speed: rel });
  }

  /** Juego aéreo: saltos disputados (IA), saltos manuales (usuario) y cabezazos dirigidos. */
  updateAerial() {
    const b = this.ball;
    if (b.owner || b.frozen) return;
    const all = this.active;
    const check = this.tick % 3 === 0 && b.y > 0.8;
    const pred = check ? b.predict(this.tick) : null;
    let win = null, runnerUp = null, ws = -1e9, rs = -1e9;
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (p.cooldownControl > 0) continue;
      if (p.isGK && this.gks[p.team.side].inBox(p.x, p.z)) continue;
      if (p.state !== 'free' && p.state !== 'jump') continue;
      const isHuman = (this.user && p === this.controlled) || (this.remoteUser && p === this.remoteControlled);
      const u = p === this.controlled ? this.user : p === this.remoteControlled ? this.remoteUser : null;
      const jumping = p.state === 'jump';
      const hasIntent = !!(p.queued || (u && u.charge));
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      const head = 1.78 * (p.data.height || 1) + p.y;
      const maxReach = jumping ? head + 0.34 : head + 0.04;
      const minH = jumping ? 1.32 : 1.58;
      const reachDist = jumping ? (p.speed > 3.2 ? 0.96 : 0.88) : 0.76;

      // Colisión de brazos extendidos en saltos/disputas aéreas: desvío o mano ocasional
      if (jumping && !p.isGK && d > 0.55 && d < 0.96 && b.y > head - 0.55 && b.y < head - 0.08 && b.vy < 5.5) {
        if (b.lastKicker && b.lastKicker.team !== p.team && this.rng.chance(0.085)) {
          b.vx *= -0.35; b.vz *= -0.35; b.vy = 1.1; b.spinY *= 0.2;
          p.cooldownControl = 0.45;
          const closestOpp = p.team.opponent.players.find((o) => !o.isGK) || b.lastKicker;
          this.rules.foul(p, closestOpp, { handball: true, behind: false, late: false, relativeSpeed: 4 });
          return;
        }
      }

      if (d < reachDist && b.y >= minH && b.y <= maxReach && b.vy < 4.5) {
        // El jugador humano NO cabecea balones automáticamente si no saltó ni pulsó una acción aérea.
        if (isHuman && !jumping && !hasIntent) continue;

        const jp = jumping && p.stateDur > 0 ? p.stateT / p.stateDur : 0.5;
        const jumpBonus = jumping
          ? (18 + p.jumpH * 15 - Math.abs(jp - 0.5) * 8)
          : Math.max(0, 4 - Math.abs(b.y - head) * 6);
        const facing = Math.max(0, p.dirX * b.vx + p.dirZ * b.vz) * 0.25;
        const heightBonus = ((p.data.height || 1) - 1) * 45;
        const manualBonus = isHuman && jumping ? 5 : 0;
        const s = (p.a.fisico + p.a.fuerza) * 0.5 + jumpBonus + facing + heightBonus + manualBonus + this.rng.next() * 14 - d * 26;
        if (s > ws) {
          rs = ws; runnerUp = win;
          ws = s; win = p;
        } else if (s > rs) {
          rs = s; runnerUp = p;
        }
      } else if (pred && p.state === 'free' && !isHuman) {
        // Solo la IA salta por iniciativa propia a disputar balones altos (altura escalada por fatiga)
        const y3 = pred.y[3], y4 = pred.y[4];
        const near3 = y3 > 1.70 && y3 < 2.9 && Math.hypot(pred.x[3] - p.x, pred.z[3] - p.z) < 1.35;
        const near4 = y4 > 1.74 && y4 < 2.9 && Math.hypot(pred.x[4] - p.x, pred.z[4] - p.z) < 1.25;
        if (near3 || near4) {
          const targetY = near3 ? y3 : y4;
          const jumpX = near3 ? pred.x[3] : pred.x[4];
          const jumpZ = near3 ? pred.z[3] : pred.z[4];
          p.facing = Math.atan2(jumpZ - p.z, jumpX - p.x);
          const energyJump = (0.78 + 0.22 * p.stamina) * (1 - 0.18 * p.fatigue);
          p.jumpH = clamp((0.38 + p.a.fisico * 0.0042) * energyJump, 0.34, 0.78);
          const diving = p.speed > 4.0 && targetY < 2.1;
          p.setState('jump', 0.62, diving ? 2 : 0);
        }
      }
    }
    if (!win) return;
    if (this.rules.onTouch(win)) return;
    const isHumanWin = (this.user && win === this.controlled) || (this.remoteUser && win === this.remoteControlled);
    const winUser = win === this.controlled ? this.user : win === this.remoteControlled ? this.remoteUser : null;
    const jp = win.state === 'jump' && win.stateDur > 0 ? win.stateT / win.stateDur : 0.5;
    const headBase = 1.78 * (win.data.height || 1) + win.y;
    const timingQuality = win.state === 'jump'
      ? clamp(1.06 - Math.abs(jp - 0.5) * 0.9 - Math.abs(b.y - headBase) * 0.45, 0.55, 1.05)
      : 0.78;
    const liveMv = winUser ? winUser.input.move : null;
    const hasLiveDir = !!(liveMv && (liveMv.x || liveMv.z));
    let mode, opts = { timingQuality };

    if (win.queued && isHumanWin) {
      const q = win.queued;
      mode = q.type === 'shot' || q.type === 'powerShot' || q.type === 'outsideShot' || q.type === 'chip' ? 'shot'
        : q.type === 'lob' ? 'clear' : 'pass';
      const dx = hasLiveDir ? liveMv.x : q.x;
      const dz = hasLiveDir ? liveMv.z : q.z;
      opts = { dirx: dx, dirz: dz, power: q.power, exactDir: !!(dx || dz), timingQuality };
      win.queued = null;
    } else if (winUser && winUser.charge && isHumanWin) {
      const ch = winUser.charge;
      mode = ch.type === 'shoot' || ch.type === 'powerShot' || ch.type === 'outsideShot' || ch.type === 'chip' ? 'shot'
        : ch.type === 'lob' ? 'clear' : 'pass';
      const dx = hasLiveDir ? liveMv.x : 0;
      const dz = hasLiveDir ? liveMv.z : 0;
      opts = { dirx: dx, dirz: dz, power: winUser.power, exactDir: !!(dx || dz), timingQuality };
      winUser.charge = null;
    } else if (isHumanWin) {
      const dx = hasLiveDir ? liveMv.x : Math.cos(win.facing);
      const dz = hasLiveDir ? liveMv.z : Math.sin(win.facing);
      mode = win.u < -HL + 28 ? 'clear' : 'pass';
      opts = { dirx: dx, dirz: dz, power: 0.36, exactDir: true, timingQuality };
    } else {
      const u = win.u;
      mode = u > HL - 21 && Math.abs(win.v) < 16 ? 'shot' : u < -HL + 30 ? 'clear' : 'pass';
    }
    Act.header(this, win, mode, opts);
    if (runnerUp && runnerUp.team !== win.team && Math.hypot(b.x - runnerUp.x, b.z - runnerUp.z) < 1.25) {
      runnerUp.cooldownControl = Math.max(runnerUp.cooldownControl, 0.38);
      if (runnerUp.state === 'free' && runnerUp.a.fuerza < win.a.fuerza) runnerUp.setState('stun', 0.25, 0);
    }
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (p !== win && Math.hypot(b.x - p.x, b.z - p.z) < 1.25) p.cooldownControl = Math.max(p.cooldownControl, 0.32);
    }
  }

  /** Colisiones físicas por cápsulas/cilindros con masa y desequilibrio corporal. */
  separate() {
    const all = this.active;
    const res = resolvePlayerCollisions(all, this.ball.owner);
    const b = this.ball;
    for (let k = 0; k < res.count; k++) {
      const o = k * 4;
      const pA = all[res.pairs[o] | 0];
      const pB = all[res.pairs[o + 1] | 0];
      if (!pA || !pB) continue;
      const impact = res.pairs[o + 2];
      const spill = res.pairs[o + 3] | 0;
      if (spill === 1 || spill === 2) {
        const carrier = spill === 1 ? pA : pB;
        const hitter = spill === 1 ? pB : pA;
        if (b.owner === carrier && !b.held) {
          const dx = carrier.x - hitter.x, dz = carrier.z - hitter.z;
          const d = Math.hypot(dx, dz) || 1;
          b.owner = null;
          b.touchBounceT = 0;
          b.vx = carrier.vx * 1.15 + (dx / d) * 2.4;
          b.vz = carrier.vz * 1.15 + (dz / d) * 2.4;
          b.vy = 0.45;
          b.lastTouch = carrier;
          b.predTick = -1;
          carrier.cooldownControl = 0.32;
        }
      }
      if (impact > 4.6 && pA.team !== pB.team && !pA.fixed && !pB.fixed) {
        // Cargas limpias hombro con hombro no son falta; empujón violento por la espalda sí
        const spA = pA.speed, spB = pB.speed;
        const charger = spA >= spB ? pA : pB;
        const target = charger === pA ? pB : pA;
        const cx = target.x - charger.x, cz = target.z - charger.z;
        const cl = Math.hypot(cx, cz) || 1;
        const behindTarget = (target.dirX * (charger.x - target.x) + target.dirZ * (charger.z - target.z)) / cl < -0.55;
        if (behindTarget && this.rng.chance(0.55)) {
          this.rules.foul(charger, target, { shoulder: true, behind: true, late: true, relativeSpeed: impact });
        }
      }
      if (pA.cooldownBump <= 0 && pB.cooldownBump <= 0 && impact > 2.5) {
        pA.cooldownBump = 0.42;
        pB.cooldownBump = 0.42;
        this.emit('tackle', { player: pA, victim: pB, clean: false, shoulder: true });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Transiciones de estado
  // -------------------------------------------------------------------------
  setState(s) {
    this.state = s;
    this.stateT = 0;
    this.live = s === STATE.PLAYING;
    this.emit('state', { state: s });
  }

  /** Detiene el juego durante dur segundos y luego prepara el saque `next`. */
  deadBall(state, dur, next) {
    this.next = next;
    this.deadDur = dur;
    this.setState(state);
    if (state === STATE.BALL_OUT) this.addStoppage(0.24);
    if (this.chanceFlag && this.clock - this.chanceFlag.time < 8 && state === STATE.BALL_OUT) {
      this.replayRequest = { reason: 'chance' };
    }
    this.chanceFlag = null;
    for (const p of this.active) { p.queued = null; p.shielding = false; }
  }

  startSetPiece(next) {
    for (const p of this.active) p.ai.wall = false;
    this.setPiece = this.rules.setup(next);
    this.setState(next.type);
    const sp = this.setPiece;
    if (this.userTeam) this.setControlled(this.userTeam === sp.team ? sp.taker : null);
    if (this.remoteTeam) this.setRemoteControlled(this.remoteTeam === sp.team ? sp.taker : null);
    this.emit('setPiece', {
      type: sp.type, team: sp.team, taker: sp.taker,
      direct: !!sp.direct, indirect: !!sp.indirect,
      bx: sp.bx, bz: sp.bz,
    });
  }

  setPieceTaken(p, meta) {
    const sp = this.setPiece;
    if (!sp) return;
    this.setPiece = null;
    sp.taker.fixed = false;
    if (this.sprayInfo) this.sprayInfo.fade = true;
    for (const q of this.active) q.ai.wall = false;
    if (sp.runners && sp.runners.length) {
      for (const r of sp.runners) {
        if (r.ai.setRun) {
          r.ai.runTo = { x: r.ai.setRun.tx, z: r.ai.setRun.tz, until: this.clock + 2.4 };
          r.ai.setRun = null;
        }
      }
    }
    this.setState(STATE.PLAYING);
    if (sp.type === 'PENALTY') {
      const defending = sp.team.opponent;
      let side = null;
      if (this.userTeam === defending && this.user) side = this.user.penaltySide();
      else if (this.remoteTeam === defending && this.remoteUser) side = this.remoteUser.penaltySide();
      this.gks[defending.side].penaltyDive(side);
    }
    this.emit('restart', { type: sp.type, team: sp.team, player: p });
  }

  goal(team) {
    const b = this.ball;
    team.score++;
    if (this.training) this.training.goals++;
    if (this.lastShooter && this.clock - this.lastShooter.time < 4 && this.shotsLog[this.lastShooter.logIdx]) {
      this.shotsLog[this.lastShooter.logIdx].goal = true;
    }
    const last = b.lastTouch, ls = this.lastShooter;
    let scorer = null, own = false;
    if (last && last.team === team) scorer = last;
    else if (ls && ls.team === team && this.clock - ls.time < 4) scorer = ls.player;
    else if (last) { scorer = last; own = true; }
    else scorer = team.players[team.players.length - 1];
    const info = { team, scorer, own, minute: this.minute() + 1, score: [this.teams[0].score, this.teams[1].score] };
    this.goalInfo = info;
    this.scorers.push(info);
    this.advantage = null;
    this.kickoffNext = team.opponent;
    this.setState(STATE.GOAL);
    this.chanceFlag = null;
    this.replayRequested = false;
    // Celebración: 5 coreografías distintas (deslizamiento, salto con giro, avión+oído, acrobacia, baile)
    const hero = own ? null : scorer;
    const cornerZ = b.z >= 0 ? HW - 4.0 : -(HW - 4.0);
    const cx = clamp(Math.sign(b.x) * (HL - 7.5), -HL + 6, HL - 6);
    const cz = cornerZ;
    const celebration = this.rng.int(0, 6);
    this.celebStyle = celebration;
    let i = 0;
    for (const p of team.players) {
      const isHero = p === hero;
      p.setState('celeb', 0, isHero ? 0 : -1);
      p.ai.cx = cx; p.ai.cz = cz;
      p.ai.celebStyle = celebration;
      p.ai.slot = i++;
    }
    for (const p of team.opponent.players) if (p.state !== 'free') p.setState('free');
    this.celebHero = hero || team.players[team.players.length - 1];
    this.referee.signal(GESTURE.point, 1.5);
    this.emit('whistle', { kind: 'goal' });
    this.emit('goal', info);
  }

  updateCelebration(dt) {
    const info = this.goalInfo, team = info.team, hero = this.celebHero;
    const style = this.celebStyle ?? 0;
    const t = this.stateT;
    const setAux = (p, nextAux) => {
      if (p.aux !== nextAux) {
        p.aux = nextAux;
        p.stateT = 0;
      }
    };
    for (const p of team.players) {
      const it = p.intent;
      if (p === hero) {
        const dx = p.ai.cx - p.x, dz = p.ai.cz - p.z, d = Math.hypot(dx, dz);
        if (style === 0) {
          // 0: Carrera con puño -> deslizamiento de rodillas -> saludo al cielo
          if (t < 1.85 && d > 1.4) {
            it.mx = dx / d; it.mz = dz / d; it.speed = 1; it.sprint = true; it.face = null;
            setAux(p, 0);
          } else if (t < 3.65) {
            const dirA = Math.atan2(dz, dx);
            const decel = Math.max(0, 1 - (t - 1.85) / 1.8);
            it.mx = Math.cos(dirA) * decel; it.mz = Math.sin(dirA) * decel;
            it.speed = decel * 0.92; it.sprint = false; it.face = dirA;
            setAux(p, 2);
          } else {
            it.mx = 0; it.mz = 0; it.speed = 0; it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 3);
          }
        } else if (style === 1) {
          // 1: Carrera rápida -> Salto con giro 180º y caída firme ("SIUUU") -> saludo
          if (t < 1.7 && d > 1.8) {
            it.mx = dx / d; it.mz = dz / d; it.speed = 1; it.sprint = true; it.face = null;
            setAux(p, 0);
          } else if (t < 4.4) {
            it.mx = 0; it.mz = 0; it.speed = 0;
            it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 4);
          } else {
            it.mx = 0; it.mz = 0; it.speed = 0; it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 3);
          }
        } else if (style === 2) {
          // 2: Planeador con brazos abiertos hacia la banda -> mano al oído escuchando al estadio
          if (t < 2.5 && d > 1.2) {
            it.mx = dx / d; it.mz = dz / d; it.speed = 1; it.sprint = false; it.face = null;
            setAux(p, 1);
          } else {
            it.mx = 0; it.mz = 0; it.speed = 0;
            it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 5);
          }
        } else if (style === 3) {
          // 3: Carrera corta -> voltereta acrobática -> señalar al cielo
          if (t < 1.5 && d > 2.0) {
            it.mx = dx / d; it.mz = dz / d; it.speed = 1; it.sprint = true; it.face = null;
            setAux(p, 0);
          } else if (t < 3.4) {
            it.mx = 0; it.mz = 0; it.speed = 0;
            it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 6);
          } else {
            it.mx = 0; it.mz = 0; it.speed = 0;
            it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 3);
          }
        } else if (style === 4) {
          // 4: Carrera hacia los compañeros -> baile rítmico sudamericano
          if (t < 1.5 && d > 2.2) {
            it.mx = dx / d; it.mz = dz / d; it.speed = 1; it.sprint = false; it.face = null;
            setAux(p, 0);
          } else {
            it.mx = 0; it.mz = 0; it.speed = 0;
            it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 7);
          }
        } else if (style === 5) {
          // 5: Deslizamiento largo al córner -> mano al oído provocando a la grada
          if (t < 1.55 && d > 1.6) {
            it.mx = dx / d; it.mz = dz / d; it.speed = 1; it.sprint = true; it.face = null;
            setAux(p, 1);
          } else if (t < 3.35) {
            const dirA = Math.atan2(dz, dx);
            const decel = Math.max(0, 1 - (t - 1.55) / 1.8);
            it.mx = Math.cos(dirA) * decel; it.mz = Math.sin(dirA) * decel;
            it.speed = decel * 0.95; it.sprint = false; it.face = dirA;
            setAux(p, 2);
          } else {
            it.mx = 0; it.mz = 0; it.speed = 0; it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 5);
          }
        } else {
          // 6: Avión hacia la banda -> beso al escudo -> salto con giro 180º
          if (t < 1.6 && d > 1.8) {
            it.mx = dx / d; it.mz = dz / d; it.speed = 1; it.sprint = true; it.face = null;
            setAux(p, 1);
          } else if (t < 3.0) {
            it.mx = 0; it.mz = 0; it.speed = 0; it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 3);
          } else {
            it.mx = 0; it.mz = 0; it.speed = 0; it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 4);
          }
        }
        continue;
      }
      if (p.isGK) {
        it.mx = 0; it.mz = 0; it.speed = 0; it.face = Math.atan2(hero.z - p.z, hero.x - p.x);
        setAux(p, -1);
        continue;
      }
      const angle = (p.ai.slot * 0.85) + 0.4;
      const rad = 1.65 + (p.ai.slot % 3) * 0.65;
      const tx = hero.x + Math.cos(angle) * rad;
      const tz = hero.z + Math.sin(angle) * rad;
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      if (d > 1.0 && t < 5.5) {
        it.mx = dx / d; it.mz = dz / d; it.speed = 1; it.sprint = d > 4; it.face = null;
        setAux(p, 0);
      } else {
        it.mx = 0; it.mz = 0; it.speed = 0;
        it.face = Math.atan2(hero.z - p.z, hero.x - p.x);
        setAux(p, (style === 4 && p.ai.slot % 2 === 0) ? 7 : (p.ai.slot % 2 === 0 ? 3 : -1));
      }
    }
    this.ais[team.opponent.side].update(dt);
  }

  resumeAfterGoal() {
    if (this.state !== STATE.GOAL) return;
    this.goalInfo = null;
    if (this.training) {
      this.resetTrainingDrill(this.training.drill || 'open');
      return;
    }
    this.startSetPiece({ type: 'KICKOFF', team: this.kickoffNext });
  }

  endHalf() {
    const b = this.ball;
    b.owner = null; b.held = false; b.passTarget = null; b.offside = null;
    this.setPiece = null;
    this.advantage = null;
    for (const p of this.active) { p.fixed = false; p.stop(); p.queued = null; if (p.state !== 'free') p.setState('free'); }
    const [h, a] = this.teams;
    const tied = h.score === a.score;
    if (this.half === 1) {
      this.nextPhase = 'half2';
      this.setState(STATE.HALF_TIME);
      this.emit('whistle', { kind: 'half' });
      this.emit('halfTime', { half: 1, extraTime: false });
    } else if (this.half === 2) {
      if (tied && (this.tiebreaker === 'extra' || this.tiebreaker === 'extra_penalties')) {
        this.nextPhase = 'extra1';
        this.setState(STATE.HALF_TIME);
        this.emit('whistle', { kind: 'half' });
        this.emit('halfTime', { half: 2, extraTime: true });
      } else if (tied && this.tiebreaker === 'penalties') {
        this.emit('whistle', { kind: 'half' });
        this.startShootout();
      } else {
        this.setState(STATE.FULL_TIME);
        this.emit('whistle', { kind: 'full' });
        this.emit('fullTime', { winner: h.score > a.score ? h : a.score > h.score ? a : null });
      }
    } else if (this.half === 3) {
      this.nextPhase = 'extra2';
      this.setState(STATE.HALF_TIME);
      this.emit('whistle', { kind: 'half' });
      this.emit('halfTime', { half: 3, extraTime: true });
    } else {
      if (tied && this.tiebreaker === 'extra_penalties') {
        this.emit('whistle', { kind: 'half' });
        this.startShootout();
      } else {
        this.setState(STATE.FULL_TIME);
        this.emit('whistle', { kind: 'full' });
        this.emit('fullTime', { winner: h.score > a.score ? h : a.score > h.score ? a : null });
      }
    }
  }

  startSecondHalf() {
    if (this.state !== STATE.HALF_TIME) return;
    if (this.half === 1) this.half = 2;
    else if (this.half === 2) this.half = 3;
    else if (this.half === 3) this.half = 4;
    this.time = 0;
    this.stoppageSec = 0;
    this.addedMin = 1;
    this.addedAnnounced = false;
    const isET = this.half >= 3;
    for (const t of this.teams) {
      t.dir = -t.dir;
      for (const p of t.players) {
        p.stamina = Math.min(1, p.stamina + (isET ? 0.32 : 0.5));
        p.fatigue *= isET ? 0.88 : 0.8;
      }
    }
    const kickoffTeam = this.half % 2 === 1 ? this.firstKickoff : this.firstKickoff.opponent;
    this.startSetPiece({ type: 'KICKOFF', team: kickoffTeam });
    this.emit('secondHalf', { half: this.half });
  }

  // -------------------------------------------------------------------------
  // Tácticas en directo, sustituciones y entrenamiento
  // -------------------------------------------------------------------------
  substitute(side, outPlayerId, benchPlayerId) {
    const t = this.teams[side];
    if (!t) return null;
    const res = t.substitute(outPlayerId, benchPlayerId);
    if (!res) return null;
    const slotIndex = this.roster.indexOf(res.player);
    this.emit('sub', {
      side, team: t, outPlayer: res.outData, inPlayer: res.inData,
      slotIndex, benchLookIdx: res.benchLookIdx, subsUsed: res.subsUsed,
    });
    return { ...res, slotIndex };
  }

  adjustMentality(side, delta) {
    const t = this.teams[side];
    if (!t) return null;
    const next = clamp((t.tactics.mentality || 0) + delta, -2, 2);
    if (next === t.tactics.mentality) return next;
    t.tactics.mentality = next;
    this.emit('tacticsChange', { side, team: t, mentality: next });
    return next;
  }

  triggerOffsideTrap(side) {
    const ai = this.ais[side];
    if (!ai) return;
    ai.offsideTrapT = 4.5;
    this.emit('tacticalCall', { side, team: this.teams[side], kind: 'offsideTrap' });
  }

  triggerTeamPress(side) {
    const ai = this.ais[side];
    if (!ai) return;
    ai.teamPressT = 5.5;
    this.emit('tacticalCall', { side, team: this.teams[side], kind: 'teamPress' });
  }

  /** Lanza manualmente a un compañero al desmarque hacia el hueco (L1 / Teammate Run). */
  callTeammateRun(side, fromPlayer, dirx = 0, dirz = 0) {
    const team = this.teams[side];
    if (!team || !fromPlayer) return null;
    const hasDir = dirx !== 0 || dirz !== 0;
    const a0 = hasDir ? Math.atan2(dirz, dirx) : fromPlayer.facing;
    let best = null, bs = 1e9;
    for (const mate of team.players) {
      if (mate === fromPlayer || mate.isGK || mate.sentOff) continue;
      const dx = mate.x - fromPlayer.x, dz = mate.z - fromPlayer.z;
      const d = Math.hypot(dx, dz);
      if (d < 3 || d > 38) continue;
      const ang = Math.abs(angDiff(a0, Math.atan2(dz, dx)));
      const s = ang * 2.2 + d * 0.06 - (mate.u - fromPlayer.u) * 0.05;
      if (s < bs) { bs = s; best = mate; }
    }
    if (!best) return null;
    const tx = clamp(best.x + team.dir * 18, -HL + 4, HL - 4);
    const tz = clamp(best.z + (hasDir ? dirz * 6 : 0), -HW + 3, HW - 3);
    best.ai.runMode = 'run';
    best.ai.runT = 2.8;
    best.ai.runV = clamp(tz * team.dir, -HW + 4, HW - 4);
    best.ai.runTo = { x: tx, z: tz, until: this.clock + 2.8 };
    this.emit('tacticalCall', { side, team, kind: 'callRun', label: best.data.short });
    return best;
  }

  /** Cambia el plan táctico en directo (Equilibrada, Contraataque, Tiki-Taka, Presión Alta, Cerrojo). */
  cycleTacticPreset(side) {
    const t = this.teams[side];
    if (!t) return null;
    this.planIdx[side] = (this.planIdx[side] + 1) % LIVE_PLANS.length;
    const plan = LIVE_PLANS[this.planIdx[side]];
    t.tactics.mentality = plan.mentality;
    t.tactics.width = plan.width;
    t.tactics.depth = plan.depth;
    t.tactics.pressing = plan.pressing;
    t.tactics.tempo = plan.tempo;
    t.tactics.line = plan.line;
    this.emit('tacticalCall', { side, team: t, kind: 'plan', label: plan.name });
    return plan;
  }

  resetTrainingDrill(drill = 'open') {
    if (!this.training) this.training = { drill, shots: 0, goals: 0 };
    this.training.drill = drill;
    const userT = this.userTeam || this.teams[0];
    const oppT = userT.opponent;
    userT.dir = 1;
    oppT.dir = -1;
    this.setPiece = null;
    this.advantage = null;
    this.goalInfo = null;
    this.foulInfo = null;
    for (const p of this.active) {
      p.fixed = false; p.stop(); p.queued = null; p.stamina = 1; p.fatigue = 0; p.crampT = 0;
      if (p.state !== 'free') p.setState('free');
    }
    if (drill === 'freekick') {
      const bx = HL - 22, bz = 5;
      this.startSetPiece({ type: 'FREE_KICK', team: userT, x: bx, z: bz });
      return;
    }
    if (drill === 'penalty') {
      this.startSetPiece({ type: 'PENALTY', team: userT });
      return;
    }
    // Ataque abierto: 3 atacantes vs 2 defensas + portero
    this.ball.reset(12, 0);
    const out = userT.players.filter((p) => !p.isGK);
    const defs = oppT.players.filter((p) => !p.isGK);
    userT.gk.place(-HL + 3, 0, 0);
    oppT.gk.place(HL - 1.2, 0, Math.PI);
    out.forEach((p, i) => {
      if (i === out.length - 1) p.place(11.5, 0, 0);
      else if (i === out.length - 2) p.place(18, -9, 0);
      else if (i === out.length - 3) p.place(18, 9, 0);
      else p.place(-10 - i * 3, ((i % 5) - 2) * 8, 0);
    });
    defs.forEach((p, i) => {
      if (i < 2) p.place(32, i === 0 ? -4.5 : 4.5, Math.PI);
      else p.place(-20 + i * 2, ((i % 4) - 1.5) * 9, Math.PI);
    });
    const carrier = out[out.length - 1] || userT.players[1];
    this.giveBall(carrier, false);
    this.setState(STATE.PLAYING);
    this.emit('trainingDrill', { drill });
  }

  // -------------------------------------------------------------------------
  // Tanda de penaltis
  // -------------------------------------------------------------------------
  startShootout() {
    this.setPiece = null;
    this.advantage = null;
    this.goalInfo = null;
    this.foulInfo = null;
    this.shootout = {
      round: 1,
      turn: 0,
      kicks: [[], []],
      score: [0, 0],
      phase: 'ready',
      phaseT: 0,
      suddenDeath: false,
      takers: [0, 0],
      team: this.teams[0],
      taker: null,
      keeper: this.teams[1].gk,
      keeperUserSide: null,
      lastResult: null,
    };
    this.setState(STATE.SHOOTOUT);
    this.setupShootoutKick();
  }

  setupShootoutKick() {
    const so = this.shootout;
    if (!so) return;
    const kickTeam = this.teams[so.turn];
    const defTeam = kickTeam.opponent;
    kickTeam.dir = 1;
    defTeam.dir = -1;
    for (const p of this.active) {
      p.fixed = false; p.stop(); p.queued = null;
      if (p.state !== 'free') p.setState('free');
    }
    const candidates = kickTeam.players.filter((p) => !p.isGK && !p.sentOff)
      .sort((a, b) => b.a.tiro - a.a.tiro);
    const idx = so.takers[so.turn]++ % Math.max(1, candidates.length);
    const taker = candidates[idx] || kickTeam.players[0];
    const spotX = HL - PITCH.PEN_SPOT;
    this.ball.reset(spotX, 0);
    this.ball.owner = taker;
    this.ball.lastTouch = taker;
    taker.place(spotX - 0.65, 0, 0);
    taker.fixed = true;
    defTeam.gk.place(HL - 0.15, 0, Math.PI);
    kickTeam.gk.place(-4, -8, 0);
    let k = 0;
    for (const T of this.teams) {
      for (const p of T.players) {
        if (p === taker || p.isGK) continue;
        p.place(-3 - Math.floor(k / 5) * 2.5, ((k % 5) - 2) * 3.2, 0);
        k++;
      }
    }
    so.team = kickTeam;
    so.taker = taker;
    so.keeper = defTeam.gk;
    so.keeperUserSide = null;
    so.keeperDived = false;
    so.phase = 'ready';
    so.phaseT = 0;
    if (this.userTeam) this.setControlled(this.userTeam === kickTeam ? taker : defTeam.gk);
    if (this.remoteTeam) this.setRemoteControlled(this.remoteTeam === kickTeam ? taker : defTeam.gk);
    this.emit('shootoutReady', { round: so.round, turn: so.turn, team: kickTeam, taker, score: [...so.score], kicks: so.kicks });
  }

  shootoutKeeperInput(side, dirZ) {
    const so = this.shootout;
    if (!so || this.state !== STATE.SHOOTOUT || so.phase !== 'ready') return;
    if (so.team.opponent.side !== side) return;
    so.keeperUserSide = Math.abs(dirZ) > 0.25 ? Math.sign(dirZ) : null;
  }

  takeShootoutKick(p, o = {}) {
    const so = this.shootout;
    if (!so || this.state !== STATE.SHOOTOUT || so.phase !== 'ready' || p !== so.taker) return false;
    p.fixed = false;
    so.phase = 'flight';
    so.phaseT = 0;
    so.keeperDived = false;
    const z = o.aimZ !== undefined ? o.aimZ : (Math.abs(o.dirz || 0) > 0.28 ? Math.sign(o.dirz) * (2.1 + (o.power ?? 0.5) * 1.1) : (this.rng.next() - 0.5) * 2.0);
    const pow = clamp(0.35 + (o.power ?? 0.55) * 0.5, 0.3, 0.92);
    Act.shoot(this, p, { power: pow, aimZ: z, aimY: 0.2 + (o.power ?? 0.5) * 1.9, sigmaMul: 0.72 + (o.power ?? 0.5) * 0.55 });
    return true;
  }

  finishShootoutKick(scored) {
    const so = this.shootout;
    if (!so || so.phase === 'result') return;
    so.phase = 'result';
    so.phaseT = 0;
    so.kicks[so.turn].push(scored);
    if (scored) so.score[so.turn]++;
    so.lastResult = { side: so.turn, scored, taker: so.taker.data.short };
    this.emit('whistle', { kind: scored ? 'goal' : 'short' });
    this.emit('shootoutKick', { side: so.turn, scored, score: [...so.score], kicks: so.kicks, taker: so.taker, round: so.round });
  }

  stepShootout(dt) {
    const so = this.shootout, b = this.ball;
    if (!so) return;
    so.phaseT += dt;
    this.ballPrev.x = b.x; this.ballPrev.y = b.y; this.ballPrev.z = b.z;

    if (so.phase === 'ready') {
      const userTakes = (this.userTeam === so.team && this.user) || (this.remoteTeam === so.team && this.remoteUser);
      if (this.user) this.user.update(dt);
      if (this.remoteUser) this.remoteUser.update(dt);
      for (const p of this.active) p.update(dt, this);
      b.update(dt, this);
      const limit = userTakes ? 12 : 1.7;
      if (so.phaseT >= limit) {
        const z = (this.rng.chance(0.5) ? 1 : -1) * (1.5 + this.rng.next() * 1.7);
        this.takeShootoutKick(so.taker, { power: 0.45 + this.rng.next() * 0.3, aimZ: z });
      }
      return;
    }

    if (so.phase === 'flight') {
      const defTeam = so.team.opponent;
      for (const p of this.active) p.update(dt, this);
      this.gks[defTeam.side].update(dt);
      b.update(dt, this);
      if (!so.keeperDived && !b.owner && b.kickType === 'shot') {
        so.keeperDived = true;
        let side = so.keeperUserSide;
        if (side === null) {
          if (this.userTeam === defTeam && this.user) side = this.user.penaltySide();
          else if (this.remoteTeam === defTeam && this.remoteUser) side = this.remoteUser.penaltySide();
        }
        this.gks[defTeam.side].penaltyDive(side);
      }
      if (b.inNet && Math.abs(b.x) > HL + 0.11) {
        this.finishShootoutKick(true);
      } else if (so.phaseT > 0.25 && (b.owner === so.keeper || b.x > HL + 0.6 || Math.abs(b.z) > HW || (b.vx < 0.25 && b.speed < 2.2) || so.phaseT > 2.8)) {
        this.finishShootoutKick(false);
      }
      return;
    }

    if (so.phase === 'result') {
      for (const p of this.active) { p.stop(); p.update(dt, this); }
      b.update(dt, this);
      if (so.phaseT >= 1.5) {
        const k0 = so.kicks[0].length, k1 = so.kicks[1].length;
        const s0 = so.score[0], s1 = so.score[1];
        let decided = false;
        if (!so.suddenDeath) {
          const rem0 = 5 - k0, rem1 = 5 - k1;
          if (s0 > s1 + rem1 || s1 > s0 + rem0) decided = true;
          else if (k0 === 5 && k1 === 5 && s0 === s1) so.suddenDeath = true;
        } else if (k0 === k1 && s0 !== s1) {
          decided = true;
        }
        if (decided) {
          const winner = s0 > s1 ? this.teams[0] : this.teams[1];
          this.shootoutWinner = winner;
          this.setState(STATE.FULL_TIME);
          this.emit('whistle', { kind: 'full' });
          this.emit('fullTime', { winner, shootout: so });
        } else {
          so.turn = 1 - so.turn;
          if (so.turn === 0) so.round++;
          this.setupShootoutKick();
        }
      }
    }
  }

  /** Termina la presentación y deja listo el saque inicial. */
  beginPlay() {
    if (this.state !== STATE.INTRO) return;
    this.setPiece.intro = false;
    // La presentación fija al lanzador; al comenzar el partido todos deben
    // volver a aceptar la locomoción normal.
    for (const p of this.active) p.fixed = false;
    if (this.startMode === 'shootout') {
      this.emit('matchStart', {});
      this.startShootout();
      return;
    }
    if (this.startMode === 'training') {
      this.emit('matchStart', {});
      this.resetTrainingDrill('open');
      return;
    }
    this.setState(STATE.KICKOFF);
    this.emit('matchStart', {});
    this.emit('setPiece', { type: 'KICKOFF', team: this.setPiece.team, taker: this.setPiece.taker });
  }

  // -------------------------------------------------------------------------
  // Avisos del balón
  // -------------------------------------------------------------------------
  onBallBounce(v) {
    this.emit('bounce', { v });
  }

  onBallFrame(kind, hit) {
    const b = this.ball;
    if (kind === 3) { this.emit('net', { speed: hit }); return; }
    this.emit('post', { bar: kind === 2, speed: hit });
    if (b.kickType === 'shot' && hit > 6) {
      this.chanceFlag = { time: this.clock };
      if (this.lastShooter && this.clock - this.lastShooter.time < 2.5 && this.lastShooter.player.state === 'free') {
        this.lastShooter.player.setState('gesture', 0.95, -1);
      }
    }
    b.predTick = -1;
  }

  // -------------------------------------------------------------------------
  // Bucle de simulación (paso fijo)
  // -------------------------------------------------------------------------
  step(dt) {
    this.tick++;
    this.clock += dt;
    this.stateT += dt;
    this.switchT += dt;
    this.remoteSwitchT += dt;
    this.momentum *= Math.exp(-dt * 0.03);
    const st = this.state;
    const b = this.ball;

    if (st === STATE.SHOOTOUT) {
      this.stepShootout(dt);
      this.referee.update(dt);
      this.replay.record();
      return;
    }

    if (st === STATE.INTRO) {
      if (!this.external && this.stateT > 1) this.beginPlay();
      this.replay.record();
      return;
    }
    if (st === STATE.FULL_TIME || st === STATE.HALF_TIME) {
      for (const p of this.active) { p.stop(); p.update(dt, this); }
      b.update(dt, this);
      this.referee.update(dt);
      this.replay.record();
      if (st === STATE.HALF_TIME && !this.external && this.stateT > 1) this.startSecondHalf();
      return;
    }

    this.ballPrev.x = b.x; this.ballPrev.y = b.y; this.ballPrev.z = b.z;
    this.updatePossession(dt);

    const sp = this.setPiece;
    if (this.sprayInfo && this.sprayInfo.fade) {
      this.sprayInfo.alpha -= dt / 8.5;
      if (this.sprayInfo.alpha <= 0) this.sprayInfo = null;
    }
    if (st === STATE.GOAL) {
      this.updateCelebration(dt);
    } else if (sp) {
      // Esperando el saque: la mayoría vigila el balón; en córners los rematadores inician desmarques escalonados
      const runnerSet = sp.type === 'CORNER' && sp.t > 0.65 && sp.runners && sp.runners.length ? new Set(sp.runners) : null;
      for (const p of this.active) {
        if (p === sp.taker || p === this.controlled || p === this.remoteControlled) continue;
        if (runnerSet && runnerSet.has(p) && p.ai.setRun) {
          const rx = p.ai.setRun.tx - p.x, rz = p.ai.setRun.tz - p.z;
          const rd = Math.hypot(rx, rz);
          if (rd > 0.45) {
            p.intent.mx = rx / rd;
            p.intent.mz = rz / rd;
            p.intent.speed = clamp(rd / 2.2, 0.35, 0.78);
            p.intent.sprint = false;
            p.intent.face = Math.atan2(b.z - p.z, b.x - p.x);
            continue;
          }
        }
        p.stop();
        if (!p.isGK && !p.ai.wall) p.intent.face = Math.atan2(b.z - p.z, b.x - p.x);
      }
      this.gks[0].update(dt);
      this.gks[1].update(dt);
    } else {
      this.ais[0].update(dt);
      this.ais[1].update(dt);
      this.gks[0].update(dt);
      this.gks[1].update(dt);
    }
    if (this.user) this.user.update(dt);
    if (this.remoteUser) this.remoteUser.update(dt);

    const all = this.active;
    const playing = st === STATE.PLAYING;
    const fk = dt / (2 * this.halfLen);
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      p.localGrip = playing ? this.turfGripAt(p.x, p.z) : 1;
      p.update(dt, this);
      if (playing && !this.training) {
        const effort = 0.42 + (0.95 * p.speed) / 8 + (p.anaerobicDebt || 0) * 0.72;
        p.fatigue = Math.min(1, p.fatigue + fk * effort * (1.55 - p.a.resistencia / 100));
        // Registro persistente de desgaste y huellas de tracción en el césped
        if (p.state === 'slide' && p.speed > 2.5) {
          if (this.tick % 3 === 0) this.addTurfWear(p.x, p.z, 0.055, p.tackleDir, 1);
        } else if (p.state === 'dive' && p.y < 0.15) {
          if (this.tick % 4 === 0) this.addTurfWear(p.x, p.z, 0.048, p.facing, 2);
        } else if (p.speed > 4.6 && p.comHeight < 0.88 && this.tick % 4 === 0) {
          this.addTurfWear(p.x, p.z, 0.025, Math.atan2(p.vz, p.vx), 0);
        } else if (p.speed > 6.2 && this.tick % 10 === 0) {
          this.addTurfWear(p.x, p.z, 0.012, p.facing, 0);
        }
      }
    }
    if (this.active.length !== this.teams[0].players.length + this.teams[1].players.length) {
      this.active = [...this.teams[0].players, ...this.teams[1].players];
    }
    this.separate();
    b.update(dt, this);

    if (this.state === STATE.PLAYING) {
      this.updateControl();
      if (this.advantage && this.state === STATE.PLAYING) {
        this.advantage.t -= dt;
        const advTeam = this.advantage.team;
        if (b.owner && b.owner.team !== advTeam) {
          this.rules.triggerAdvantageFoul(this.advantage);
        } else if (b.kickType === 'shot' && b.lastKicker && b.lastKicker.team === advTeam) {
          this.advantage = null;
        } else if (this.advantage.t <= 0) {
          const gained = b.owner && b.owner.team === advTeam && (b.x - this.advantage.x) * advTeam.dir > 5.5;
          if (!gained && (!b.owner || b.owner.team !== advTeam)) this.rules.triggerAdvantageFoul(this.advantage);
          else this.advantage = null;
        }
      }
      if (this.state === STATE.PLAYING) this.updateAerial();
      if (this.state === STATE.PLAYING) this.rules.checkBall();
      if (this.state === STATE.PLAYING && !this.training) {
        this.time += dt;
        const hl = this.currentHalfLen();
        if (this.time >= hl) {
          if (!this.addedAnnounced) {
            this.addedAnnounced = true;
            this.stoppageSec = Math.max(this.stoppageSec, 1.5);
            this.addedMin = this.addedMinutes();
            this.emit('addedTime', { minutes: this.addedMin, half: this.half });
          }
          const addedEnd = hl + Math.max(1.5, this.stoppageSec);
          const lastAttack = Math.abs(b.x) > HL - 28 || b.kickType === 'shot' || !!b.inNet || !!this.advantage;
          if (this.time >= addedEnd && (!lastAttack || this.time >= addedEnd + 4.5)) {
            this.endHalf();
          }
        }
      }
    } else if (this.setPiece && this.state !== STATE.GOAL) {
      this.updateSetPiece(dt);
    } else if (st === STATE.GOAL) {
      if (this.training && this.stateT > 2.2) {
        this.resumeAfterGoal();
      } else {
        if (this.stateT > 4.5 && !this.replayRequested) {
          this.replayRequested = true;
          this.replayRequest = { reason: 'goal' };
        }
        if (this.stateT > (this.external ? 12 : 5)) this.resumeAfterGoal();
      }
    } else if (st === STATE.BALL_OUT || st === STATE.OFFSIDE || st === STATE.FOUL) {
      if (st === STATE.FOUL && this.stateT > 1.0) this.rules.showCard();
      if (this.stateT >= this.deadDur) {
        if (st === STATE.FOUL) this.rules.applyCard();
        if (this.active.length !== this.teams[0].players.length + this.teams[1].players.length) {
          this.active = [...this.teams[0].players, ...this.teams[1].players];
        }
        if (this.training) this.resetTrainingDrill(this.training.drill || 'open');
        else this.startSetPiece(this.next);
      }
    }

    this.referee.update(dt);
    this.replay.record();
  }

  updateSetPiece(dt) {
    const sp = this.setPiece, b = this.ball;
    sp.t += dt;
    // Red de seguridad: el balón de un saque pertenece siempre al lanzador
    if (b.owner !== sp.taker && sp.taker.state === 'free') {
      b.owner = sp.taker;
      b.vx = 0; b.vy = 0; b.vz = 0;
      if (sp.type !== 'THROW_IN') { b.x = sp.bx; b.z = sp.bz; b.y = 0.11; b.held = false; } else b.held = true;
    }
    // Los rivales respetan la distancia aunque el usuario intente acercarse
    for (const p of sp.team.opponent.players) {
      if (p.isGK && sp.type === 'PENALTY') continue;
      const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz);
      if (d < sp.minDist - 0.3) {
        const k = (sp.minDist - 0.3) / (d || 1);
        p.x = b.x + dx * k; p.z = b.z + dz * k;
        p.vx = 0; p.vz = 0;
      }
    }
    const userTakes = (this.userTeam === sp.team && this.user) || (this.remoteTeam === sp.team && this.remoteUser);
    const limit = userTakes ? 12 : sp.delay;
    if (sp.t >= limit && sp.taker.state === 'free' && (!sp.tried || sp.t - sp.tried > 1.5)) {
      sp.tried = sp.t;
      this.rules.aiTake(sp);
    }
  }

  // -------------------------------------------------------------------------
  // Fotograma para el render y las repeticiones
  // -------------------------------------------------------------------------
  writeFrame(arr, o) {
    const b = this.ball;
    arr[o] = b.x; arr[o + 1] = b.y; arr[o + 2] = b.z; arr[o + 3] = clamp(b.spinY || 0, -2, 2);
    let k = o + HEADER;
    for (let i = 0; i < 22; i++, k += STRIDE) {
      const p = this.roster[i];
      if (p.sentOff) { arr[k + 6] = -1; continue; }
      arr[k] = p.x; arr[k + 1] = p.y; arr[k + 2] = p.z;
      arr[k + 3] = p.facing;
      arr[k + 4] = p.speed;
      arr[k + 5] = p.runPhase;
      arr[k + 6] = PSTATE[p.state];
      arr[k + 7] = p.stateDur > 0 ? Math.min(1, p.stateT / p.stateDur) : p.stateT;
      const holds = b.owner === p && b.held ? (p.holdHigh || p.state === 'throw' ? 2 : 1) : 0;
      const tired = p.crampT > 0 || (p.fatigue > 0.72 && p.speed < 4.5);
      const gkReady = p.isGK && !holds && p.state === 'free' && Math.abs(b.x - p.x) < 28 && (!b.owner || b.owner.team !== p.team);
      const captain = !!(p.team.tactics && p.data && p.team.tactics.captainId === p.data.id);
      const dribbling = b.owner === p && !b.held && p.state === 'free';
      const flags = (p.shielding ? 100 : 0) + (tired ? 200 : 0) + (gkReady ? 400 : 0) +
        (captain ? 800 : 0) + (dribbling ? 1600 : 0) + (p.trapT > 0 ? 3200 : 0) +
        (p.agile ? 6400 : 0) + (p.knockOnT > 0 ? 12800 : 0) + (p.softTouchT > 0 ? 25600 : 0) +
        (p.ai.wall ? 51200 : 0);
      arr[k + 8] = p.aux + 2 + holds * 10 + flags;
    }
    const offs = [this.referee.ref, this.referee.lines[0], this.referee.lines[1]];
    for (let i = 0; i < 3; i++, k += STRIDE) {
      const p = offs[i];
      arr[k] = p.x; arr[k + 1] = 0; arr[k + 2] = p.z;
      arr[k + 3] = p.facing;
      arr[k + 4] = p.speed;
      arr[k + 5] = p.runPhase;
      arr[k + 6] = PSTATE[p.state];
      arr[k + 7] = p.stateDur > 0 ? Math.min(1, p.stateT / p.stateDur) : p.stateT;
      arr[k + 8] = p.aux + 2;
    }
  }

  possessionPct() {
    const a = this.teams[0].stats.possT, c = this.teams[1].stats.possT;
    const s = a + c;
    if (s < 1) return [50, 50];
    const h = Math.round((a / s) * 100);
    return [h, 100 - h];
  }

  manOfTheMatch() {
    const scores = new Map();
    const add = (p, pts) => { if (p) scores.set(p, (scores.get(p) || 0) + pts); };
    for (const s of this.scorers) {
      if (!s.own && s.scorer) add(s.scorer, 12);
    }
    const [h, a] = this.teams;
    const winSide = h.score > a.score ? 0 : a.score > h.score ? 1 : -1;
    for (const p of this.roster) {
      if (p.sentOff) continue;
      let pts = (p.data.ovr - 70) * 0.25 + p.dist * 0.002;
      if (p.team.side === winSide) pts += 3;
      if (p.isGK && p.team.opponent.score === 0) pts += 6 + p.team.stats.saves * 1.4;
      add(p, pts);
    }
    let best = this.roster[0], bs = -1e9;
    for (const [p, sc] of scores.entries()) {
      if (sc > bs) { bs = sc; best = p; }
    }
    const goals = this.scorers.filter((s) => !s.own && s.scorer === best).length;
    return best ? { name: best.data.name, short: best.data.short, number: best.data.number, team: best.team.short, ovr: best.data.ovr, goals } : null;
  }
}
