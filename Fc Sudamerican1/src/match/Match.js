// El partido: máquina de estados, bucle de simulación y conexión entre
// balón, jugadores, IA, porteros, árbitro y reglamento.

import { RNG, clamp, angDiff, colorDistance, lerp } from '../core/MathUtils.js';
import { PITCH, FUTSAL_PITCH, BALL, STATE, SET_PIECES } from '../core/Config.js';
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
import * as Act from './Actions.js';
import { getBallDef } from '../core/Progression.js';
import { resolveBallBodyDeflections, evaluateFirstTouchProfile, applyTurfWearDeflection, getDynamicTurfCellWear } from './BallPhysics.js';
import { computeAerialDuelMicroBonus } from './TacticalAI.js';
import {
  tickInMatchInjuryRisk, buildLiveMatchStats,
  recordPlayerHeatmapSample, recordMatchKeyAction, buildPlayerHeatmapReport,
  evaluatePlayerComposure, evaluateHumanError,
  tickProgressiveTurfWear, ensureRealismState, recordTurfEvent,
  evaluateVARReview, buildRealismReport,
} from './MatchController.js';
import {
  stepNoTouchDribble,
  evaluateFIFA16DrivenReception,
  ensureFIFA16Stats,
  buildFIFA16Report,
} from './FIFA16Gameplay.js';
import {
  GAMEPLAY_MODES,
  cycleGameplayMode,
  stepQuickStepBurst,
  evaluateNextGenFirstTouch,
  computeOrientedFirstTouch,
  ensureNextGenStats,
  buildNextGenReport,
} from './NextGenGameplay.js';
import {
  resolvePlayerCollisionsArr,
  solveMultiBodyImpulseProArr,
  computeReceptionArr,
  solveFirstTouchProArr,
  solveAerialDuelProArr,
  evalCrowdMomentumWaveArr,
  solveWeatherBallAeroArr,
  evalSwitchPlayerPriorityArr,
  solveInjuryTimeUrgencyArr,
  solvePenaltyMindgameArr,
  surfaceCode,
} from './PhysicsBridge.js';

const { HL, HW } = PITCH;
const PASS_TYPES = new Set(['pass', 'through', 'lob', 'cross', 'throw', 'header']);
const _ftOut = new Float64Array(4);
const _rcIn = new Float64Array(16);
const _rcOut = new Float64Array(10);
const _aerOut = new Float64Array(4);
const _momOut = new Float64Array(3);
const _wxOut = new Float64Array(5);
const _swOut = new Float64Array(2);
const _injOut = new Float64Array(4);
const _soPenOut = new Float64Array(4);
const _MAX_COLL_P = 32;
const _MAX_PAIRS = 48;
const _pBuf = new Float64Array(_MAX_COLL_P * 16);
const _pPairs = new Float64Array(_MAX_PAIRS * 4);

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
    this.tiebreaker = (o.tiebreaker && o.tiebreaker !== 'none')
      ? o.tiebreaker
      : (o.knockout ? 'extra_penalties' : 'none');
    this.startMode = o.startMode || 'match';
    this.arcadeMode = o.arcadeMode || 'classic';
    this.isFutsal = !!o.isFutsal || this.arcadeMode === 'futsal';
    this.targetMode = this.startMode === 'targets';
    this.freekickMode = this.startMode === 'freekick_challenge';
    this.gkChallengeMode = this.startMode === 'gk_challenge';
    this.ballStyle = o.ballStyle || 'clasico';
    this.gameplayMode = GAMEPLAY_MODES[o.gameplayMode] ? o.gameplayMode : 'hybrid26';
    this.smartAssist = o.smartAssist !== undefined ? !!o.smartAssist : true;
    this.passAssist = (o.passAssist === 'manual' || o.passAssist === 'semi' || o.passAssist === 'assisted')
      ? o.passAssist
      : 'assisted';
    this.challenge = o.challenge || null;
    this.mutators = { ...(o.mutators || {}) };
    this.rouletteMod = null;
    this.rouletteT = 18;
    this.liveEvent = null;
    this.liveEventCd = 24;
    this.isBigHead = !!this.mutators.bigHead;
    this.isLowGrav = this.arcadeMode === 'lowgrav' || !!this.mutators.lowGrav;
    this.isGiantBall = this.arcadeMode === 'giantball' || !!this.mutators.giantBall;
    this.isWindChaos = !!this.mutators.windChaos;
    this.isGoldenHour = !!this.mutators.goldenHour;
    const diff = DIFFICULTIES[o.difficulty] || DIFFICULTIES.normal;
    const kits = resolveKits(o.home, o.away, o.homeKit, o.awayKit);
    this.kits = kits;
    const prof = (side) => (o.profiles ? DIFFICULTIES[o.profiles[side]] : (o.userSide === side || o.remoteSide === side) ? TEAMMATE_PROFILE : diff);
    this.teams = [
      new Team(o.home, 0, o.homeTactics, kits.home, kits.homeGk, prof(0), this.isFutsal),
      new Team(o.away, 1, o.awayTactics, kits.away, kits.awayGk, prof(1), this.isFutsal),
    ];
    this.teams[0].opponent = this.teams[1];
    this.teams[1].opponent = this.teams[0];
    this.userTeam = o.userSide === 0 || o.userSide === 1 ? this.teams[o.userSide] : null;
    if (this.userTeam) this.userTeam.isUser = true;
    if (o.userKitOverride && this.userTeam && !o.online) {
      this.userTeam.kit = { ...this.userTeam.kit, ...o.userKitOverride };
    }
    if (o.skillBonuses && this.userTeam && !o.online && !o.local2p) {
      for (const p of this.userTeam.players) {
        const na = { ...p.a };
        for (const [k, delta] of Object.entries(o.skillBonuses)) {
          if (na[k] !== undefined) na[k] = clamp(Math.round(na[k] + delta), 40, 99);
        }
        p.a = na;
      }
    }
    this.roster = [...this.teams[0].players, ...this.teams[1].players];
    if (this.arcadeMode === 'rush5v5' && !this.isFutsal) {
      // Rush 5v5 clásico sobre cancha 11v11
      const keepIdx = new Set([0, 2, 6, 7, 9]);
      for (const t of this.teams) {
        const kept = [];
        t.players.forEach((pl, idx) => {
          if (keepIdx.has(idx) && kept.length < 5) kept.push(pl);
          else {
            pl.sentOff = true;
            pl.place(-140, -140, 0);
          }
        });
        t.players = kept;
      }
    }
    const rawWeather = o.stadiumWeather || (o.night ? 'noche' : 'soleado');
    this.weatherDynamic = rawWeather === 'dinamico';
    const weather = this.weatherDynamic ? 'tarde' : rawWeather;
    this.currentWeather = weather;
    this.turf = this.isFutsal ? 'parquet' : (o.turfCondition || 'auto');
    this.weatherCode = this.isFutsal ? 0 : surfaceCode(weather);
    this.windBaseX = this.isFutsal ? 0 : (weather === 'lluvia' ? 2.1 : weather === 'nieve' ? -1.4 : 0.6);
    this.windBaseZ = this.isFutsal ? 0 : (weather === 'lluvia' ? 1.5 : weather === 'nieve' ? 1.9 : 0.4);
    this.crowdIntensity = 0.52;
    this.urgencyMul = 1;
    this.gkGoUpCorner = false;
    for (const player of this.roster) {
      player.surface = weather;
      player.turf = this.turf;
      if (this.challenge && Number.isFinite(this.challenge.staminaStart)) {
        player.stamina = clamp(this.challenge.staminaStart, 0.35, 1);
      }
    }
    this.active = [...this.teams[0].players, ...this.teams[1].players];
    this.ball = new Ball(this.isFutsal);
    this.ball.surface = weather;
    this.ball.turf = this.turf;
    this.ball.wind.x = this.windBaseX;
    this.ball.wind.z = this.windBaseZ;
    this.altitudeM = this.isFutsal ? 50 : Math.max(0, Number(o.home?.altitudeM) || 50);
    this.isHighAltitude = !this.isFutsal && this.altitudeM >= 2000;
    this.ball.altitudeKm = this.isFutsal ? 0 : (this.altitudeM / 1000);
    this.ball.gravityScale = this.isLowGrav ? 0.46 : 1;
    this.ball.radiusScale = this.isGiantBall ? 2.2 : 1;
    this.ball.stylePhysics = this.isFutsal
      ? { spinMul: 1.14, dragMul: 0.92, bounceMul: 1.0, powerMul: 1.05 }
      : { ...getBallDef(this.ballStyle).physics };
    this.ball.setFutsalMode(this.isFutsal);
    this.chemistry = [this.computeChemistry(this.teams[0]), this.computeChemistry(this.teams[1])];
    this.playerCareerMode = !!o.playerCareerMode;
    this.playerCareerCamera = this.playerCareerMode;
    this.cameraBasis = null;
    this.playerLock = [!!o.lockPlayer, false];
    this.lockedPlayer = [null, null];
    if (this.playerCareerMode && this.userTeam) {
      const side = this.userTeam.side;
      let pro = this.userTeam.players.find((pl) => pl.data && (pl.data.isCareerPro || pl.data.id === 'career_pro_user'));
      if (!pro) {
        // Garantía absoluta: si el jugador creado quedó en el banquillo, subirlo por el titular más compatible
        const benchPro = (this.userTeam.bench || []).find((b) => b && (b.isCareerPro || b.id === 'career_pro_user'))
          || (this.userTeam.data?.squad || []).find((b) => b && (b.isCareerPro || b.id === 'career_pro_user'));
        if (benchPro) {
          const outPl = this.userTeam.players.find((pl) => !pl.isGK && pl.data?.pos === benchPro.pos)
            || this.userTeam.players.find((pl) => !pl.isGK);
          if (outPl) {
            outPl.data = { ...benchPro, isCareerPro: true };
            outPl.number = benchPro.number || outPl.number;
            outPl.pos = benchPro.pos || outPl.pos;
            pro = outPl;
          }
        }
      }
      if (!pro) pro = this.userTeam.players.find((pl) => !pl.isGK);
      if (pro) {
        this.playerLock[side] = true;
        this.lockedPlayer[side] = pro;
        this.controlled = pro;
      }
    }
    this.varCheck = null;
    this.varCount = 0;
    this.ballPrev = { x: 0, y: 0, z: 0 };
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
    this.subEntry = null;
    if (this.challenge && this.userTeam) {
      const uSide = this.userTeam.side;
      this.teams[uSide].score = this.challenge.startScore[0] || 0;
      this.teams[1 - uSide].score = this.challenge.startScore[1] || 0;
      this.half = 2;
      const min = clamp(this.challenge.startMinute || 60, 45, 88);
      this.time = ((min - 45) / 45) * this.currentHalfLen();
    } else if (o.subEntry && this.userTeam) {
      const uSide = this.userTeam.side;
      const oSide = 1 - uSide;
      const min = clamp(Number(o.subEntry.entryMinute) || 65, 55, 80);
      const sFor = Math.max(0, Math.round(Number(o.subEntry.scoreFor) || 0));
      const sAgainst = Math.max(0, Math.round(Number(o.subEntry.scoreAgainst) || 0));
      this.half = 2;
      this.time = ((min - 45) / 45) * this.currentHalfLen();
      for (const t of this.teams) {
        t.dir = -t.dir;
        for (const pl of t.players) {
          const isPro = this.lockedPlayer[uSide] && pl === this.lockedPlayer[uSide];
          if (isPro) {
            pl.stamina = 0.96;
            pl.fatigue = 0.04;
          } else {
            const drained = clamp(1 - (min / 90) * 0.42 + (this.rng.next() - 0.5) * 0.1, 0.50, 0.78);
            pl.stamina = drained;
            pl.fatigue = clamp(1 - drained, 0.18, 0.55);
          }
        }
      }
      this.teams[uSide].score = sFor;
      this.teams[oSide].score = sAgainst;
      this.subEntry = {
        entryMinute: min,
        scoreFor: sFor,
        scoreAgainst: sAgainst,
        objective: o.subEntry.objective || null,
        achieved: false,
      };
    }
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
    this.targetGame = this.targetMode ? { round: 0, maxRounds: 10, score: 0, hits: 0, streak: 0, phase: 'aim', phaseT: 0, targets: [] } : null;
    this.freekickGame = this.freekickMode ? { round: 0, maxRounds: 8, score: 0, goals: 0, topBins: 0, streak: 0, phase: 'aim', phaseT: 0 } : null;
    this.gkChallenge = this.gkChallengeMode ? { round: 0, maxRounds: 8, score: 0, saves: 0, conceded: 0, streak: 0, phase: 'ready', phaseT: 0, shotFired: false, taker: null } : null;
    this.powerups = [];
    this.powerupCd = 4.5;
    this._puSeq = 1;
    this.ultimateMeter = [0, 0];
    this.ultimateActive = [0, 0];
    this.coachCd = [0, 0];
    this.combo = { side: -1, count: 0, lastPlayer: null, expiresAt: 0 };
    this.maxCombo = 0;
    this.maxShotKmh = 0;
    this.longestGoalM = 0;
    this.outsideGoalsUser = 0;
    this.perfectShotsUser = 0;
    this.topBinsCount = 0;
    this.onFireCount = 0;
    this.celebrationBonus = false;
    this.epicTime = false;
    this.goldenGoalWin = false;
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
    if (this.subEntry && this.userTeam) {
      const seedGoals = (team, count) => {
        const pool = team.players.filter((pl) => !pl.isGK && pl !== this.lockedPlayer[team.side]);
        for (let i = 0; i < count; i++) {
          const sc = pool.length ? pool[(i * 3 + Math.floor(this.rng.next() * pool.length)) % pool.length] : null;
          const gMin = clamp(10 + Math.floor(((this.subEntry.entryMinute - 16) / Math.max(1, count)) * (i + 0.55)), 4, this.subEntry.entryMinute - 2);
          this.scorers.push({ team, scorer: sc, assister: null, own: false, isPen: false, minute: gMin, simulatedPrior: true });
        }
      };
      seedGoals(this.teams[this.userTeam.side], this.subEntry.scoreFor);
      seedGoals(this.teams[1 - this.userTeam.side], this.subEntry.scoreAgainst);
    }
    this.firstKickoff = this.subEntry && this.userTeam
      ? this.userTeam
      : (this.rng.chance(0.5) ? this.teams[0] : this.teams[1]);
    this.kickoffNext = this.firstKickoff;
    this.state = STATE.INTRO;
    this.stateT = 0;
    this.setPiece = this.rules.setup({ type: 'KICKOFF', team: this.firstKickoff });
    this.setPiece.intro = true;
    if (this.userTeam) this.setControlled(this.userTeam === this.firstKickoff ? this.setPiece.taker : null);
    if (this.remoteTeam) this.setRemoteControlled(this.remoteTeam === this.firstKickoff ? this.setPiece.taker : null);
    this.bus.on('save', (d) => {
      if (!d.catch && (d.xg > 0.2 || d.speed > 20)) this.chanceFlag = { time: this.clock };
      if (d.gk) {
        this.shiftMomentum(d.gk.team.side, 0.12);
        d.gk.matchStats.saves++;
        this.addUltimateCharge(d.gk.team.side, 15);
        this.adjustPlayerRating(d.gk, 0.3, 'PARADA');
      }
    });
    this.bus.on('goalLineSave', (d) => {
      if (d.player) this.adjustPlayerRating(d.player, 0.45, 'SALVADA');
    });
    this.bus.on('passComplete', (d) => {
      if (!d.from || !d.to || d.from.team !== d.to.team) return;
      d.from.matchStats.passesOk++;
      d.from.matchStats.passes = Math.max(d.from.matchStats.passes || 0, d.from.matchStats.passesOk);
      this.adjustPlayerRating(d.from, 0.15, 'PASE');
      d.to._lastPassFrom = d.from;
      d.to._lastPassAt = this.clock;
      recordMatchKeyAction(this, d.from, 'pass');
      const side = d.to.team.side;
      this.addUltimateCharge(side, 6);
      if (this.combo.side === side && this.clock < this.combo.expiresAt) {
        this.combo.count++;
      } else {
        this.combo.side = side;
        this.combo.count = 1;
      }
      this.combo.lastPlayer = d.to;
      const chemBonus = (this.chemistry && this.chemistry[side] >= 80) ? 0.7 : 0;
      this.combo.expiresAt = this.clock + 4.5 + chemBonus;
      if (this.userTeam && d.to.team === this.userTeam) {
        this.maxCombo = Math.max(this.maxCombo, this.combo.count);
      }
      if (this.combo.count >= 5) d.to.stamina = Math.min(1, d.to.stamina + 0.04);
      if (this.combo.count >= 3) {
        this.emit('combo', { count: this.combo.count, team: d.to.team, player: d.to });
      }
    });
    this.bus.on('shot', (d) => { if (d.player) recordMatchKeyAction(this, d.player, 'shot'); });
    this.bus.on('goal', (d) => { if (d.scorer) recordMatchKeyAction(this, d.scorer, 'goal'); });
    this.bus.on('block', (d) => { if (d.player) recordMatchKeyAction(this, d.player, 'block'); });
    this.bus.on('trap', (d) => { if (d.player) recordMatchKeyAction(this, d.player, 'trap'); });
    this.bus.on('interception', (d) => {
      if (d.player) {
        d.player.matchStats.tackles++;
        this.addUltimateCharge(d.player.team.side, 8);
        this.adjustPlayerRating(d.player, 0.18, 'QUITE');
      }
      if (d.from && d.player && d.from.team !== d.player.team) {
        d.from.matchStats.turnovers = (d.from.matchStats.turnovers || 0) + 1;
        d.from._lastTurnoverAt = this.clock;
        this.adjustPlayerRating(d.from, -0.22, 'PASE MAL');
      }
      if (d.player && d.player.team.side !== this.combo.side) {
        this.combo = { side: -1, count: 0, lastPlayer: null, expiresAt: 0 };
      }
    });
    this.bus.on('feint', (d) => {
      if (!d.player) return;
      if (d.kind === 'failed') {
        d.player.matchStats.turnovers = (d.player.matchStats.turnovers || 0) + 1;
        this.adjustPlayerRating(d.player, -0.14, 'REGATE MAL');
        return;
      }
      d.player.matchStats.skills++;
      this.addUltimateCharge(d.player.team.side, 8);
      this.adjustPlayerRating(d.player, 0.10, 'REGATE');
    });
    this.bus.on('nutmeg', (d) => {
      if (!d.passer) return;
      d.passer.matchStats.skills += 2;
      this.adjustPlayerRating(d.passer, 0.25, 'CAÑO');
      if (d.victim) this.adjustPlayerRating(d.victim, -0.12, 'CAÑO');
      const side = d.passer.team.side;
      this.addUltimateCharge(side, 16);
      if (this.combo.side === side) this.combo.count += 2;
      else this.combo = { side, count: 2, lastPlayer: d.passer, expiresAt: this.clock + 4.5 };
      if (this.userTeam && d.passer.team === this.userTeam) {
        this.maxCombo = Math.max(this.maxCombo, this.combo.count);
      }
      this.bumpFire(d.passer, 2);
      this.emit('combo', { count: this.combo.count, team: d.passer.team, player: d.passer, nutmeg: true });
    });
    this.bus.on('shot', (d) => {
      if (d.team) this.shiftMomentum(d.team.side, d.onTarget ? 0.12 : 0.06);
      const kmh = d.speedKmh || ((d.speed || 0) * 3.6);
      const shooter = d.shooter || d.player;
      if (shooter) {
        shooter.matchStats.shots++;
        shooter.matchStats.maxShotKmh = Math.max(shooter.matchStats.maxShotKmh || 0, Math.round(kmh));
        this.adjustPlayerRating(
          shooter,
          d.onTarget ? (d.perfect ? 0.22 : 0.16) : -0.10,
          d.onTarget ? (d.perfect ? 'TIRO ★' : 'TIRO') : 'TIRO FUERA'
        );
      }
      if (d.team) this.addUltimateCharge(d.team.side, d.onTarget ? 15 : 8);
      if (!this.userTeam || d.team === this.userTeam) {
        this.maxShotKmh = Math.max(this.maxShotKmh, kmh);
      }
      if (d.perfect && shooter && (!this.userTeam || d.team === this.userTeam)) {
        this.perfectShotsUser++;
        this.bumpFire(shooter, 1);
      }
    });
    this.bus.on('tackle', (d) => {
      if (d.clean && d.player) {
        d.player.matchStats.tackles++;
        this.shiftMomentum(d.player.team.side, 0.05);
        this.addUltimateCharge(d.player.team.side, 10);
        this.adjustPlayerRating(d.player, 0.2, 'QUITE');
      } else if (d.clean === false && d.player) {
        this.adjustPlayerRating(d.player, -0.08, d.slip ? 'RESBALÓN' : 'ENTRADA MAL');
      }
      if (d.victim && d.victim.team !== d.player?.team && d.victim.matchStats) {
        d.victim.matchStats.tacklesReceived = (d.victim.matchStats.tacklesReceived || 0) + 1;
      }
      if (d.clean && d.victim && d.victim.team !== d.player?.team && (this.clock - (d.victim._lastTurnoverAt || -99)) > 0.35) {
        d.victim.matchStats.turnovers = (d.victim.matchStats.turnovers || 0) + 1;
        d.victim._lastTurnoverAt = this.clock;
        this.adjustPlayerRating(d.victim, -0.2, 'PÉRDIDA');
      }
    });
    this.bus.on('goal', (d) => {
      if (d.team) this.shiftMomentum(d.team.side, 0.34);
      this.addStoppage(1.5);
      if (d.own && d.scorer) {
        this.adjustPlayerRating(d.scorer, -0.8, 'AUTOGOL');
      } else if (!d.own) {
        if (d.scorer) this.adjustPlayerRating(d.scorer, (d.spectacular || d.outsideBox) ? 1.5 : 1.2, 'GOL');
        if (d.assister) this.adjustPlayerRating(d.assister, 0.8, 'ASIST.');
      }
      if (!d.own && d.scorer && (!this.userTeam || d.team === this.userTeam)) {
        this.bumpFire(d.scorer, 2);
        if (d.distM) this.longestGoalM = Math.max(this.longestGoalM, d.distM);
        if (d.outsideBox) this.outsideGoalsUser++;
      }
    });
    this.bus.on('foul', (d) => {
      if (d.offender) this.adjustPlayerRating(d.offender, -0.18, 'FALTA');
    });
    this.bus.on('card', (d) => {
      if (d.player) this.adjustPlayerRating(d.player, d.card === 'red' ? -1.0 : -0.35, d.card === 'red' ? 'ROJA' : 'AMARILLA');
    });
    this.bus.on('offside', (d) => {
      if (d.player) this.adjustPlayerRating(d.player, -0.12, 'OFFSIDE');
    });
    this.bus.on('out', (d) => {
      if (d.lastKicker && PASS_TYPES.has(d.kickType)) {
        d.lastKicker.matchStats.turnovers = (d.lastKicker.matchStats.turnovers || 0) + 1;
        this.adjustPlayerRating(d.lastKicker, -0.2, 'PASE FUERA');
      }
    });
    this.bus.on('cramp', () => this.addStoppage(0.9));
  }

  adjustPlayerRating(player, delta, reason = '') {
    if (!player || !Number.isFinite(delta) || delta === 0) return;
    const prev = Number.isFinite(player.matchRating) ? player.matchRating : 6.0;
    const next = clamp(prev + delta, 3.0, 10.0);
    player.matchRating = next;
    player.lastRatingDelta = delta;
    player.lastRatingAt = this.clock;
    player.lastRatingReason = reason;
    player.ratingSeq = (player.ratingSeq || 0) + 1;
  }

  bumpFire() {
    // Partido normal realista: sin estados arcade "en racha" con superpoderes.
  }

  addStoppage(sec) {
    if (this.training || this.state === STATE.SHOOTOUT) return;
    this.stoppageSec = clamp(this.stoppageSec + sec, 0, 12);
  }

  addedMinutes() {
    if (this.addedMin && this.external && this.stoppageSec === 0) return this.addedMin;
    const scale = this.half >= 3 ? 0.5 : 0.72;
    return clamp(Math.round(Math.max(1, this.stoppageSec * scale)), 1, 8);
  }

  emit(type, data) {
    this.bus.emit(type, data);
  }

  on(type, fn) {
    return this.bus.on(type, fn);
  }

  shiftMomentum(side, amount) {
    const sign = side === 0 ? 1 : -1;
    const hl = this.currentHalfLen ? this.currentHalfLen() : 300;
    const timeNorm = clamp(((this.half - 1) * 0.5) + (this.time / Math.max(1, hl)) * 0.5, 0, 1);
    evalCrowdMomentumWaveArr(
      this.momentum || 0, sign * amount, 0.14, timeNorm,
      this.teams[0].score - this.teams[1].score, 0.12, _momOut,
    );
    this.momentum = _momOut[0];
    this.crowdIntensity = _momOut[1];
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
    if (this.targetMode) return 'DIANAS';
    if (this.freekickMode) return 'FALTAS';
    if (this.gkChallengeMode) return 'PORTERO';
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
  computeChemistry(team) {
    if (!team || !team.players || !team.players.length) return 75;
    let fit = 0;
    for (const p of team.players) {
      if (p.data?.pos === p.role) fit += 2.2;
      else fit += 0.9;
    }
    const base = 62 + Math.min(24, fit);
    const capBonus = team.hasCaptainOnPitch() ? 6 : 0;
    const altHome = team.side === 0 && this.isHighAltitude ? 5 : 0;
    return clamp(Math.round(base + capBonus + altHome), 55, 99);
  }

  togglePlayerLock(side) {
    if (this.playerCareerMode && this.userTeam && side === this.userTeam.side) {
      return true; // En Modo Carrera de Jugador siempre controlas únicamente a tu futbolista
    }
    if (!this.playerLock) this.playerLock = [false, false];
    if (!this.lockedPlayer) this.lockedPlayer = [null, null];
    const next = !this.playerLock[side];
    this.playerLock[side] = next;
    if (next) {
      const team = this.teams[side];
      const cur = (this.userTeam === team ? this.controlled : this.remoteControlled);
      const star = (cur && !cur.isGK && !cur.sentOff) ? cur
        : team.players.filter((p) => !p.isGK && !p.sentOff).sort((a, b) => (b.data?.ovr || 0) - (a.data?.ovr || 0))[0] || team.players[0];
      this.lockedPlayer[side] = star || null;
      if (this.userTeam === team && star) this.setControlled(star, true);
      else if (this.remoteTeam === team && star) this.setRemoteControlled(star, true);
      this.emit('lockToggle', { side, active: true, player: star });
    } else {
      this.lockedPlayer[side] = null;
      this.emit('lockToggle', { side, active: false, player: null });
    }
    return next;
  }

  requestPassToLocked(side) {
    const team = this.teams[side];
    const locked = this.lockedPlayer && this.lockedPlayer[side];
    const carrier = this.ball.owner;
    if (!team || !locked || !carrier || carrier.team !== team || carrier === locked) return false;
    Act.pass(this, carrier, { target: locked, power: 0.45 });
    this.emit('callPass', { side, player: locked, from: carrier });
    return true;
  }

  triggerVarCheck(reason, team, detail = '', onResolve = null) {
    if (this.varCheck || this.training || this.targetMode || this.freekickMode || this.gkChallengeMode) return false;
    if (!this.external) return false;
    this.varCount++;
    const check = {
      reason,
      team,
      detail,
      t: 0,
      dur: 2.35,
      decision: null,
      onResolve,
    };
    this.varCheck = check;
    this.emit('varCheck', { reason, team, detail, dur: check.dur });
    return true;
  }

  setControlled(p, force = false) {
    if (!this.userTeam) { this.controlled = null; return; }
    const side = this.userTeam.side;
    const locked = this.lockedPlayer && this.lockedPlayer[side];
    if (this.playerCareerMode && locked && !locked.sentOff) {
      p = locked;
    } else if (!force && this.playerLock && this.playerLock[side] && locked && !locked.sentOff && !this.setPiece) {
      p = locked;
    }
    if (!p || p.team !== this.userTeam || p.sentOff) p = this.bestToControl(null);
    if (this.controlled !== p) {
      if (this.controlled) {
        this.controlled.shielding = false;
        this.controlled.agile = false;
        this.controlled.queued = null;
      }
      this.controlled = p;
      this.emit('controlChange', { player: p });
    }
  }

  setRemoteControlled(p) {
    if (!this.remoteTeam) { this.remoteControlled = null; return; }
    if (!p || p.team !== this.remoteTeam || p.sentOff) p = this.bestToControl(null, this.remoteTeam);
    if (this.remoteControlled !== p) {
      if (this.remoteControlled) {
        this.remoteControlled.shielding = false;
        this.remoteControlled.agile = false;
        this.remoteControlled.queued = null;
      }
      this.remoteControlled = p;
      this.emit('remoteControlChange', { player: p });
    }
  }

  bestToControl(exclude, team = this.userTeam) {
    const b = this.ball;
    let best = null, bd = 1e9;
    for (const p of team.players) {
      if (p === exclude || p.sentOff || (!this.isFutsal && p.isGK && b.owner !== p)) continue;
      const d = Math.hypot(p.x - b.x, p.z - b.z) + (p.state !== 'free' ? 4 : 0);
      if (d < bd) { bd = d; best = p; }
    }
    return best || team.players[0];
  }

  /** Cambio manual de jugador estilo FIFA/C++20 (prioriza cobertura e intersección real). */
  switchPlayer() {
    if (!this.userTeam || this.playerCareerMode) return;
    const b = this.ball, team = this.userTeam;
    if (b.owner && b.owner.team === team) { this.setControlled(b.owner); return; }
    const gx = -HL * team.dir;
    const score = (p) => {
      const behindBall = (b.x - p.x) * team.dir < 1.2 ? 1 : 0;
      evalSwitchPlayerPriorityArr(
        p.x, p.z, p.vx, p.vz, b.x, b.z, b.vx, b.vz,
        gx, p.a.defensa || 72, behindBall, _swOut,
      );
      return -_swOut[0];
    };
    const list = team.players.filter((p) => (this.isFutsal || !p.isGK) && !p.sentOff).sort((a, c) => score(a) - score(c));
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
    const gx = -HL * team.dir;
    const score = (p) => {
      const behindBall = (b.x - p.x) * team.dir < 1.2 ? 1 : 0;
      evalSwitchPlayerPriorityArr(
        p.x, p.z, p.vx, p.vz, b.x, b.z, b.vx, b.vz,
        gx, p.a.defensa || 72, behindBall, _swOut,
      );
      return -_swOut[0];
    };
    const list = team.players.filter((p) => (this.isFutsal || !p.isGK) && !p.sentOff).sort((a, c) => score(a) - score(c));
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
    const prevOwner = b.owner;
    if (prev && prev !== p && PASS_TYPES.has(type)) {
      if (prev.team === p.team) {
        p.team.stats.passesOk++;
        p.ai.from = prev;
        this.emit('passComplete', { from: prev, to: p, type });
      } else {
        this.emit('interception', { player: p, from: prev });
      }
    } else if (steal && prevOwner && prevOwner !== p && prevOwner.team !== p.team && (this.clock - (prevOwner._lastTurnoverAt || -99)) > 0.35) {
      prevOwner.matchStats.turnovers = (prevOwner.matchStats.turnovers || 0) + 1;
      prevOwner._lastTurnoverAt = this.clock;
      this.adjustPlayerRating(prevOwner, -0.2, 'PÉRDIDA');
    }
    const changed = this.possession && this.possession !== p.team;
    b.owner = p;
    b.held = false;
    b.frozen = false;
    b.lastTouch = p;
    b.passTarget = null;
    b.kickType = null;
    b.shot = null;
    b.offside = null;
    b.lastPassOffsideClose = false;
    b.lastKickSetPiece = null;
    b.vy = 0;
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
      if (o.state === 'down' || o.state === 'slide' || o.sentOff) { b.owner = null; b.held = false; }
      return;
    }
    if (b.frozen || b.y > 2.22) return;
    let best = null, bd = b.y > 1.25 ? 0.88 : 0.92;
    const all = this.active;
    // Cortar un balón rápido del rival es más difícil que recibir uno propio:
    // hay que estar de verdad en la trayectoria, y hace falta un instante para reaccionar.
    const kteam = b.lastKicker ? b.lastKicker.team : null;
    const bsp = Math.hypot(b.vx, b.vz);
    const fresh = this.clock - b.kickTime < 0.22;
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (p.cooldownControl > 0) continue;
      if (p.state !== 'free' && p.state !== 'jump') continue;
      const isHumanCand = (this.user && p === this.controlled) || (this.remoteUser && p === this.remoteControlled);
      const uCand = p === this.controlled ? this.user : p === this.remoteControlled ? this.remoteUser : null;
      const hasManualHead = !!(p.queued && (p.queued.manualHeader || p.queued.type === 'header')) || !!(uCand && uCand.charge);
      // Balones muy altos (1.56m–2.22m): solo recepción de pecho para el jugador humano que NO pulsó cabezazo.
      if (b.y > 1.56 && !(isHumanCand && !hasManualHead && b.vy < 4.5)) continue;
      if (p.state === 'jump' && b.y > 1.08 && !(isHumanCand && !hasManualHead)) continue;
      if (p.isGK && this.gks[p.team.side].inBox(p.x, p.z)) continue;
      let d = Math.hypot(b.x - (p.x + p.dirX * 0.3), b.z - (p.z + p.dirZ * 0.3));
      const isIntendedReceiver = b.passTarget === p && b.y < 1.08 && kteam === p.team;
      if (isIntendedReceiver && d < 1.28) {
        // Suaviza el enganche del pase dirigido para que la recepción se sienta fluida y precisa
        d *= 0.72;
      }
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
    if (!best) return;
    const p = best;
    if (this.rules.onTouch(p)) return;
    if (p.queued) {
      const u = this.user && p === this.controlled ? this.user : (this.remoteUser && p === this.remoteControlled ? this.remoteUser : null);
      const fromOpponent = !!(kteam && kteam !== p.team);
      if (u && (!fromOpponent || p.queued.t > 0.12)) {
        this.giveBall(p, false);
        if (u.fireQueued(p)) return;
      } else {
        p.queued = null;
      }
    }
    const rel = Math.hypot(b.vx - p.vx, b.vy, b.vz - p.vz);
    const turf = p.turfProfile ? p.turfProfile() : null;
    const turfMoisture = turf ? turf.moisture : 0;
    const press = Act.pressure(this, p);
    const passTarget = b.passTarget === p ? 1 : 0;
    const sameTeamPass = !passTarget && b.lastKicker && b.lastKicker.team === p.team && PASS_TYPES.has(b.kickType) ? 1 : 0;
    const enemyShot = b.kickType === 'shot' && b.lastKicker && b.lastKicker.team !== p.team;
    solveFirstTouchProArr(
      rel,
      p.a.control,
      press,
      b.y,
      p.speed,
      p.fatigue,
      p.balance ?? 1,
      turfMoisture,
      passTarget,
      sameTeamPass,
      p.intent.sprint ? 1 : 0,
      p.shielding ? 1 : 0,
      enemyShot ? 1 : 0,
      _ftOut,
    );
    const f16Recv = evaluateFIFA16DrivenReception(p, b, press);
    const ngRecv = evaluateNextGenFirstTouch(p, b, press, this.gameplayMode);
    const diff = _ftOut[0] + f16Recv.diffAdd + ngRecv.diffAdd + rng.next() * 0.35 * (1.3 - p.a.control / 100);
    if (f16Recv.heavy) ensureFIFA16Stats(this).heavyDrivenTouches++;
    if (ngRecv.playStyle) ensureNextGenStats(this).playStyleTriggers++;
    const hasMove = !!(p.intent.mx || p.intent.mz);
    const isHuman = (this.user && p === this.controlled) || (this.remoteUser && p === this.remoteControlled);
    const receiveAngle = p.intent.face !== null ? p.intent.face
      : (isHuman && hasMove) ? Math.atan2(p.intent.mz, p.intent.mx)
        : (hasMove ? Math.atan2(p.intent.mz, p.intent.mx) : p.facing);
    const firstTouchKnock = diff < 1 && isHuman && p.intent.sprint && hasMove && !enemyShot
      && (Math.abs(angDiff(Math.atan2(b.vz, b.vx), receiveAngle)) > 0.35 || Act.nearestOpponentDist(p.team, p.x, p.z) < 3.6);

    _rcIn[0] = b.x; _rcIn[1] = b.y; _rcIn[2] = b.z;
    _rcIn[3] = b.vx; _rcIn[4] = b.vy; _rcIn[5] = b.vz;
    _rcIn[6] = b.spinY;
    _rcIn[7] = p.vx; _rcIn[8] = p.vz;
    _rcIn[9] = p.a.control;
    _rcIn[10] = receiveAngle;
    _rcIn[11] = diff;
    _rcIn[12] = firstTouchKnock ? 1 : 0;
    _rcIn[13] = enemyShot ? 1 : 0;
    _rcIn[14] = this.weatherCode || 0;
    _rcIn[15] = -1; // auto body part: 0=empeine, 1=interior, 2=pecho, 3=cabeza
    computeReceptionArr(_rcIn, _rcOut);
    const BODY_PARTS = ['empeine', 'interior', 'pecho', 'cabeza'];
    const rcBodyPart = BODY_PARTS[_rcOut[8] | 0] || 'interior';
    const rcRest = _rcOut[9] || 0.4;

    // Control de pecho garantizado para el jugador humano si recibe un balón aéreo sin pedir cabezazo manual.
    const ftProf = evaluateFirstTouchProfile(p, b, press, receiveAngle);
    const ftComp = evaluatePlayerComposure(this, p, press);
    const recvErr = evaluateHumanError(this, p, 'receive', press);
    const forceChest = isHuman && b.y > 1.1 && !enemyShot && !firstTouchKnock;
    if (forceChest || (diff < 1 && _rcOut[5] < 0.5)) {
      // Control orientado: amortiguación pecho/muslo/empeine en carrera hacia el espacio elegido
      const oriented = computeOrientedFirstTouch(p, b, receiveAngle, this.gameplayMode);
      const settle = _ftOut[1] * ftProf.settleMul * (1 - ftComp.nervesPenalty * 0.14);
      const touchAngle = firstTouchKnock ? receiveAngle : (oriented.crisp && hasMove ? receiveAngle : (ftProf.orientedAngle + recvErr.angleJitter));
      const baseDist = firstTouchKnock
        ? Math.max(0.58, _rcOut[7])
        : (passTarget ? Math.min(oriented.touchDist, Math.max(_rcOut[7], ftProf.touchDistance * 0.92)) : clamp(Math.max(_rcOut[7], ftProf.touchDistance) * (1 + ftComp.nervesPenalty * 0.18), 0.28 + (1 - settle) * 0.16, 1.08));
      const touchDistance = baseDist * f16Recv.touchDistMul * ngRecv.touchDistMul;
      const snap = firstTouchKnock ? 0.72 : (f16Recv.heavy ? 0.44 : (passTarget && oriented.crisp ? 0.68 : 0.58));
      b.x = lerp(b.x, p.x + Math.cos(touchAngle) * touchDistance, snap);
      b.z = lerp(b.z, p.z + Math.sin(touchAngle) * touchDistance, snap);
      if (firstTouchKnock) {
        const pushSp = Math.min(p.topSpeed() * 0.94, 5.4 + p.a.control * 0.012);
        p.vx = Math.cos(receiveAngle) * pushSp;
        p.vz = Math.sin(receiveAngle) * pushSp;
        p.facing = receiveAngle;
        p.knockOnT = 0.22;
        b.vx = _rcOut[0];
        b.vz = _rcOut[2];
      } else {
        p.turnToward(touchAngle, 20, 0.04, true);
        if (passTarget && !enemyShot) {
          b.vx = lerp(_rcOut[0], oriented.carryVx, oriented.cushionRatio);
          b.vz = lerp(_rcOut[2], oriented.carryVz, oriented.cushionRatio);
        } else {
          b.vx = lerp(_rcOut[0], p.vx * settle, 0.45);
          b.vz = lerp(_rcOut[2], p.vz * settle, 0.45);
        }
        if (rel > 6.5 && !enemyShot) p.softTouchT = Math.max(0.22, _rcOut[4]);
      }
      b.vy = f16Recv.heavy ? Math.max(0, f16Recv.bounceVy) : (rcBodyPart === 'cabeza' ? Math.max(0, _rcOut[1] * 0.65) : (rcBodyPart === 'empeine' && b.y > 0.25 ? Math.max(0, _rcOut[1] * 0.42) : 0));
      b.spinY = _rcOut[3];
      if ((forceChest || b.y >= 0.42 || rcBodyPart === 'cabeza') && !enemyShot && !firstTouchKnock) {
        const chest = forceChest || rcBodyPart === 'pecho' || ftProf.bodyPart === 'pecho';
        const usedPart = chest ? 'pecho' : rcBodyPart;
        if (chest && b.y > 1.05) b.y = 1.05;
        p.trapDur = chest ? 0.42 : (usedPart === 'cabeza' ? 0.28 : ftProf.bodyPart === 'muslo' ? 0.34 : 0.24);
        p.trapT = p.trapDur;
        p.animVar = chest ? 2 : 1;
        if (chest) {
          p.softTouchT = Math.max(p.softTouchT, 0.28);
          b.vx = lerp(b.vx, p.vx * 0.82, 0.5);
          b.vz = lerp(b.vz, p.vz * 0.82, 0.5);
        }
        this.emit('trap', { player: p, height: b.y, chest, bodyPart: usedPart, restitution: rcRest });
      }
      this.giveBall(p, false);
      return;
    }
    // Control largo o rechace físico (absorbe parte de la energía e imprime giro por rebote)
    const dev = rng.gauss() * 0.55;
    const defAng = Math.atan2(_rcOut[2], _rcOut[0]) + dev;
    const sp = Math.hypot(_rcOut[0], _rcOut[2]);
    b.vx = Math.cos(defAng) * sp;
    b.vz = Math.sin(defAng) * sp;
    b.vy = _rcOut[1];
    b.spinY = clamp(_rcOut[3] - Math.sin(dev) * 0.75, -1.4, 1.4);
    b.wy = b.spinY * 14.0;
    b.wx = -b.vz * 0.6;
    b.wz = b.vx * 0.6;
    b.lastTouch = p;
    b.predTick = -1;
    p.cooldownControl = 0.3;
    if (enemyShot && !p.isGK && p.state === 'free' && p.cooldownTackle <= 0 && rel > 11) {
      p.balance = Math.max(0.25, (p.balance ?? 1) - clamp(rel * 0.012, 0.08, 0.35));
      p.tackleDir = Math.atan2(b.z - p.z, b.x - p.x);
      p.tackleResolved = true;
      p.setState('tackle', 0.32, 4);
      this.emit('block', { player: p, speed: rel });
      if (Math.abs(b.x) > HL - 1.85 && Math.abs(b.z) < PITCH.GOAL_HW + 0.55 && b.y < PITCH.GOAL_H + 0.3) {
        this.emit('goalLineSave', { player: p, team: p.team, gk: false });
      }
    }
    if (b.passTarget && b.passTarget.team !== p.team) {
      ensureFIFA16Stats(this).interceptions++;
      if (p.shielding || p._matchUpActive) ensureNextGenStats(this).matchUpBlocks++;
      b.passTarget = null;
    }
    this.emit('touch', { player: p, block: enemyShot, speed: rel, bodyPart: rcBodyPart, restitution: rcRest });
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
      const hasManualHead = !!(p.queued && (p.queued.manualHeader || p.queued.type === 'header')) || !!(u && u.charge);
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      const head = 1.78 * (p.data.height || 1) + p.y;
      const maxReach = jumping ? head + 0.34 : head + 0.04;
      const minH = jumping ? (this.isFutsal ? 1.56 : 1.32) : (this.isFutsal ? 1.72 : 1.58);
      const reachDist = jumping ? (p.speed > 3.2 ? 0.96 : 0.88) : 0.76;
      const indoorSuppressed = this.isFutsal && Math.abs(b.x) < FUTSAL_PITCH.HL - 9.5 && !hasManualHead;

      if (!indoorSuppressed && d < reachDist && b.y >= minH && b.y <= maxReach && b.vy < (this.isFutsal ? 2.6 : 4.5)) {
        // Cero cabezazos automáticos para el jugador humano: requiere pulsar acción aérea / X;
        // si no pulsa nada, el balón baja y lo recibe de pecho en updateControl().
        if (isHuman && !hasManualHead) continue;

        const jp = jumping && p.stateDur > 0 ? p.stateT / p.stateDur : 0.5;
        solveAerialDuelProArr(
          p.a.fisico,
          p.a.fuerza,
          p.data.height || 1,
          p.jumpH,
          jumping ? 1 : 0,
          jp,
          d,
          b.y,
          p.dirX * b.vx + p.dirZ * b.vz,
          isHuman && jumping ? 1 : 0,
          _aerOut,
        );
        const s = _aerOut[0] + computeAerialDuelMicroBonus(p, b) + this.rng.next() * 14;
        if (s > ws) {
          rs = ws; runnerUp = win;
          ws = s; win = p;
        } else if (s > rs) {
          rs = s; runnerUp = p;
        }
      } else if (!this.isFutsal && pred && p.state === 'free' && !isHuman) {
        // Solo la IA salta por iniciativa propia a disputar balones altos (en fútbol sala el juego aéreo es mínimo)
        const y3 = pred.y[3], y4 = pred.y[4];
        const near3 = y3 > 1.70 && y3 < 2.9 && Math.hypot(pred.x[3] - p.x, pred.z[3] - p.z) < 1.35;
        const near4 = y4 > 1.74 && y4 < 2.9 && Math.hypot(pred.x[4] - p.x, pred.z[4] - p.z) < 1.25;
        if (near3 || near4) {
          const targetY = near3 ? y3 : y4;
          const jumpX = near3 ? pred.x[3] : pred.x[4];
          const jumpZ = near3 ? pred.z[3] : pred.z[4];
          p.facing = Math.atan2(jumpZ - p.z, jumpX - p.x);
          p.jumpH = clamp(0.38 + p.a.fisico * 0.0042, 0.42, 0.78);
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
    solveAerialDuelProArr(
      win.a.fisico,
      win.a.fuerza,
      win.data.height || 1,
      win.jumpH,
      win.state === 'jump' ? 1 : 0,
      jp,
      Math.hypot(b.x - win.x, b.z - win.z),
      b.y,
      win.dirX * b.vx + win.dirZ * b.vz,
      isHumanWin && win.state === 'jump' ? 1 : 0,
      _aerOut,
    );
    const timingQuality = _aerOut[1];
    const liveMv = winUser ? winUser.input.move : null;
    const hasLiveDir = !!(liveMv && (liveMv.x || liveMv.z));
    let mode, opts = { timingQuality };

    if (win.queued && isHumanWin) {
      const q = win.queued;
      mode = q.mode || (q.type === 'shot' || q.type === 'powerShot' || q.type === 'outsideShot' || q.type === 'chip' ? 'shot'
        : q.type === 'lob' ? 'clear' : 'pass');
      const dx = hasLiveDir ? liveMv.x : (q.x || Math.cos(win.facing));
      const dz = hasLiveDir ? liveMv.z : (q.z || Math.sin(win.facing));
      opts = { dirx: dx, dirz: dz, power: q.power ?? 0.68, exactDir: true, manual: true, timingQuality };
      win.queued = null;
    } else if (winUser && winUser.charge && isHumanWin) {
      const ch = winUser.charge;
      mode = ch.type === 'shoot' || ch.type === 'powerShot' || ch.type === 'outsideShot' || ch.type === 'chip' ? 'shot'
        : ch.type === 'lob' ? 'clear' : 'pass';
      const dx = hasLiveDir ? liveMv.x : Math.cos(win.facing);
      const dz = hasLiveDir ? liveMv.z : Math.sin(win.facing);
      opts = { dirx: dx, dirz: dz, power: winUser.power, exactDir: true, manual: true, timingQuality };
      winUser.charge = null;
    } else if (isHumanWin) {
      // Resguardo defensivo: nunca ejecutar cabezazos automáticos para humanos.
      return;
    } else {
      const u = win.u;
      mode = u > HL - 21 && Math.abs(win.v) < 16 ? 'shot' : u < -HL + 30 ? 'clear' : 'pass';
    }
    Act.header(this, win, mode, opts);
    if (runnerUp && runnerUp.team !== win.team && Math.hypot(b.x - runnerUp.x, b.z - runnerUp.z) < 1.25) {
      const cdx = runnerUp.x - win.x, cdz = runnerUp.z - win.z;
      const clen = Math.hypot(cdx, cdz) || 1;
      const push = clamp(1.1 + ((win.a.fuerza || 72) - (runnerUp.a.fuerza || 72)) * 0.03, 0.7, 2.2);
      runnerUp.impulseX = (runnerUp.impulseX || 0) + (cdx / clen) * push;
      runnerUp.impulseZ = (runnerUp.impulseZ || 0) + (cdz / clen) * push;
      runnerUp.balance = Math.max(0.28, (runnerUp.balance ?? 1) - 0.22);
      runnerUp.cooldownControl = Math.max(runnerUp.cooldownControl, 0.38);
      if (runnerUp.state === 'free' && runnerUp.a.fuerza < win.a.fuerza) runnerUp.setState('stun', 0.25, 0);
    }
    for (let i = 0; i < all.length; i++) {
      const p = all[i];
      if (p !== win && Math.hypot(b.x - p.x, b.z - p.z) < 1.25) p.cooldownControl = Math.max(p.cooldownControl, 0.32);
    }
  }

  /** Colisión entre cápsulas 3D: separación por masa, transferencia de momento y pérdida de equilibrio hombro con hombro. */
  separate() {
    const all = this.active;
    const n = Math.min(all.length, _MAX_COLL_P);
    if (n < 2) return;
    const owner = this.ball.owner;
    for (let i = 0; i < n; i++) {
      const p = all[i];
      const o = i * 16;
      _pBuf[o] = p.x;
      _pBuf[o + 1] = p.y;
      _pBuf[o + 2] = p.z;
      _pBuf[o + 3] = p.vx;
      _pBuf[o + 4] = p.vz;
      _pBuf[o + 5] = p.radius || 0.34;
      _pBuf[o + 6] = 1.8 * (p.data.height || 1);
      _pBuf[o + 7] = p.mass || 72;
      _pBuf[o + 8] = p.a.fuerza || 75;
      _pBuf[o + 9] = (p.fixed || p.state === 'down') ? 1 : 0;
      _pBuf[o + 10] = p.team.side;
      _pBuf[o + 11] = owner === p ? 1 : 0;
      _pBuf[o + 12] = p.shielding ? 1 : 0;
      _pBuf[o + 13] = 0;
      _pBuf[o + 14] = 0;
      _pBuf[o + 15] = 0;
    }
    const pairCount = resolvePlayerCollisionsArr(_pBuf, n, _pPairs, _MAX_PAIRS);
    if (pairCount >= 2) {
      // Estabilización iterativa Gauss-Seidel para melés y córners con 3+ cuerpos en contacto
      solveMultiBodyImpulseProArr(_pBuf, n, 16, 3, 1 / 60);
    }
    for (let i = 0; i < n; i++) {
      const p = all[i];
      const o = i * 16;
      p.x = _pBuf[o];
      p.z = _pBuf[o + 2];
      p.vx = _pBuf[o + 3];
      p.vz = _pBuf[o + 4];
      const imb = _pBuf[o + 13];
      if (imb > 0 && this.state !== STATE.GOAL) {
        p.impulseX += _pBuf[o + 14] * 0.78;
        p.impulseZ += _pBuf[o + 15] * 0.78;
        p.balance = Math.max(0.08, (p.balance ?? 1) - imb);
        if (p.balance < 0.22 && p.state === 'free' && !p.isGK && owner !== p) {
          p.setState('stun', 0.38, imb > 0.24 ? 2 : 1);
          p.balance = 0.46;
        }
      }
    }
    for (let k = 0; k < pairCount; k++) {
      const po = k * 4;
      const idxA = _pPairs[po] | 0;
      const idxB = _pPairs[po + 1] | 0;
      const impact = _pPairs[po + 2];
      const spill = _pPairs[po + 3] | 0;
      if (spill === 1 || spill === 2) {
        const victim = all[spill === 1 ? idxA : idxB];
        if (victim && victim === this.ball.owner && victim.state === 'free') {
          this.ball.owner = null;
          this.ball.held = false;
          this.ball.vx = victim.vx * 0.88 + (this.rng.next() - 0.5) * 1.6;
          this.ball.vz = victim.vz * 0.88 + (this.rng.next() - 0.5) * 1.6;
          victim.cooldownControl = Math.max(victim.cooldownControl, 0.30);
          victim.setState('stun', 0.36, 1);
        }
      }
      if (impact > 3.2 && all[idxA] && all[idxB]) {
        recordTurfEvent(this, (all[idxA].x + all[idxB].x) * 0.5, (all[idxA].z + all[idxB].z) * 0.5, Math.min(0.12, impact * 0.018));
        this.emit('bodyDuel', { a: all[idxA], b: all[idxB], impact, spill });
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
    // Córner agónico en el descuento: el portero que va perdiendo sube a rematar (#48)
    if (sp.type === 'CORNER' && this.half >= 2 && this.time > this.currentHalfLen() * 0.92
      && sp.team.score + 1 === sp.team.opponent.score && sp.team.gk) {
      const gk = sp.team.gk;
      gk.place((HL - 11.5) * sp.team.dir, 1.5, Math.atan2(sp.bz - 1.5, sp.bx - (HL - 11.5) * sp.team.dir));
      gk.ai.setRun = { tx: (HL - 6.2) * sp.team.dir, tz: -Math.sign(sp.bz || 1) * 1.6 };
      sp.runners.push(gk);
    }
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
    if (sp.type === 'PENALTY' || sp.type === 'CORNER' || (sp.type === 'FREE_KICK' && sp.direct)) {
      this.emit('setPieceStrike', { type: sp.type, team: sp.team, player: p, x: this.ball.x, z: this.ball.z });
    }
    if (sp.type === 'PENALTY') {
      const defending = sp.team.opponent;
      let side = null;
      if (this.userTeam === defending && this.user) side = this.user.penaltySide(sp.team.dir);
      else if (this.remoteTeam === defending && this.remoteUser) side = this.remoteUser.penaltySide(sp.team.dir);
      this.gks[defending.side].penaltyDive(side);
    }
    this.emit('restart', { type: sp.type, team: sp.team, player: p });
  }

  goal(team) {
    if (this.targetMode || this.freekickMode || this.gkChallengeMode) return;
    const b = this.ball;
    const bShot = b.shot;
    const ls = this.lastShooter;
    const isOutside = !!(bShot ? bShot.outsideBox : (ls && this.clock - ls.time < 4 && ls.outsideBox));
    const distM = bShot ? (bShot.dist || 0) : (ls && this.clock - ls.time < 4 ? (ls.dist || 0) : 0);
    if (ls && this.clock - ls.time < 4 && this.shotsLog[ls.logIdx]) {
      this.shotsLog[ls.logIdx].goal = true;
    }
    const last = b.lastTouch;
    let scorer = null, own = false;
    if (last && last.team === team) scorer = last;
    else if (ls && ls.team === team && this.clock - ls.time < 4) scorer = ls.player;
    else if (last) { scorer = last; own = true; }
    else scorer = team.players[team.players.length - 1];
    const doubleValue = !own && this.arcadeMode === 'longshot2' && isOutside;
    const isPenGoal = !!(bShot?.isPen || b.lastKickSetPiece === 'PENALTY');
    const spOrigin = bShot?.fromSetPiece || b.lastKickSetPiece;
    const isDirectSetPieceGoal = !!(
      isPenGoal
      || bShot?.isFK
      || spOrigin === 'PENALTY'
      || spOrigin === 'CORNER'
      || spOrigin === 'FREE_KICK'
      || spOrigin === 'THROW_IN'
      || spOrigin === 'GOAL_KICK'
      || spOrigin === 'KICKOFF'
    );
    const hasOffsideCandidate = !this.isFutsal && !own && !isDirectSetPieceGoal && !!(b.lastPassOffsideClose || b.offside);
    const goalVar = hasOffsideCandidate
      ? evaluateVARReview(this, 'goal', {
          own,
          isPenalty: isPenGoal,
          isSetPieceDirect: isDirectSetPieceGoal,
          hasOffsideCandidate,
          closeCall: hasOffsideCandidate,
          teamSide: team.side,
        })
      : null;
    if (goalVar && goalVar.overturned) {
      // Gol anulado por el VAR solo cuando existió realmente una jugada al límite de fuera de juego
      const defendTeam = team.opponent;
      this.advantage = null;
      this.chanceFlag = null;
      b.offside = null;
      b.lastPassOffsideClose = false;
      b.lastKickSetPiece = null;
      this.referee.signal(GESTURE.flag, 1.8);
      this.deadBall(STATE.OFFSIDE, 2.2, { type: 'FREE_KICK', team: defendTeam, x: clamp(b.x * 0.85, -HL + 8, HL - 8), z: clamp(b.z, -HW + 4, HW - 4), indirect: true });
      this.emit('whistle', { kind: 'long' });
      this.emit('offside', { player: scorer, playerShort: scorer?.data?.short || '', team: team, x: b.x, z: b.z, varCall: true });
      return;
    }
    b.offside = null;
    b.lastPassOffsideClose = false;
    b.lastKickSetPiece = null;
    b.owner = null;
    b.held = false;
    b.passTarget = null;
    team.score += doubleValue ? 2 : 1;
    if (this.training) this.training.goals++;
    const topBins = !own && Math.abs(b.z) >= PITCH.GOAL_HW - 0.88 && b.y >= PITCH.GOAL_H - 0.88;
    const superNova = !own && !!(bShot && bShot.superNova);
    const speedKmh = Math.round(Math.max(b.speed * 3.6, (ls && this.clock - ls.time < 4 ? (ls.speedKmh || 0) : 0), scorer?.matchStats?.maxShotKmh || 0));
    const spectacular = !own && (topBins || superNova || distM >= 23 || (bShot && (bShot.kind === 'bicycle' || bShot.kind === 'scorpion' || bShot.kind === 'scissor' || bShot.kind === 'volley')));
    if (topBins && (!this.userTeam || team === this.userTeam)) this.topBinsCount++;
    const goldEventBonus = !!(this.liveEvent && this.liveEvent.kind === 'gold_goal' && (!this.userTeam || team === this.userTeam));
    let assister = null;
    if (!own && !isPenGoal && scorer) {
      if (scorer.matchStats) scorer.matchStats.goals = (scorer.matchStats.goals || 0) + 1;
      if (scorer._lastPassFrom && scorer._lastPassFrom !== scorer && scorer._lastPassFrom.team === team && (this.clock - (scorer._lastPassAt || -99)) <= 8) {
        assister = scorer._lastPassFrom;
      } else if (scorer.ai?.from && scorer.ai.from !== scorer && scorer.ai.from.team === team) {
        assister = scorer.ai.from;
      }
      if (assister && assister.matchStats) {
        assister.matchStats.assists = (assister.matchStats.assists || 0) + 1;
      }
      scorer._lastPassFrom = null;
    }
    const info = {
      team, scorer, assister, own, isPen: isPenGoal, minute: this.minute() + 1,
      score: [this.teams[0].score, this.teams[1].score],
      outsideBox: isOutside, distM, doubleValue, topBins, superNova, spectacular,
      speedKmh, kind: isPenGoal ? 'penalty' : (bShot?.kind || 'goal'), goldEventBonus, varConfirmed: !!(goalVar && !goalVar.overturned),
    };
    this.goalInfo = info;
    this.scorers.push(info);
    this.advantage = null;
    this.kickoffNext = team.opponent;
    this.setState(STATE.GOAL);
    this.chanceFlag = null;
    this.replayRequested = false;
    // Reinicio seguro de ambos porteros y jugadores: evita que el arquero salga volando en plena estirada
    for (const gkAI of this.gks) {
      if (!gkAI) continue;
      gkAI.threat = null;
      gkAI.userRush = false;
      gkAI.reactT = 0;
      gkAI.handled = -1;
      gkAI.handledDeflect = -1;
      gkAI.saveCd = 0.6;
    }
    const F = this.isFutsal ? FUTSAL_PITCH : PITCH;
    const netMaxX = F.HL + Math.max(0.9, (F.GOAL_D || 2.0) - 0.42);
    const resetAirborne = (p, hardStop) => {
      const wasAir = p.y > 0.01 || p.state === 'dive' || p.state === 'jump' || p.state === 'down' || p.state === 'slide' || p.state === 'tackle';
      p.dive = null;
      p.impulseX = 0;
      p.impulseZ = 0;
      p.comLagX = 0;
      p.comLagZ = 0;
      p.pending = null;
      p.queued = null;
      p.manualJump = false;
      p.y = 0;
      if (hardStop || wasAir || p.isGK) {
        p.vx = 0;
        p.vz = 0;
      } else {
        p.vx *= 0.38;
        p.vz *= 0.38;
      }
      if (p.isGK && Math.abs(p.x) > netMaxX) {
        p.x = Math.sign(p.x || 1) * (F.HL - 0.4);
      }
    };
    if (b.inNet) {
      b.vx *= 0.32;
      b.vz *= 0.32;
      b.vy *= 0.3;
    }
    // Celebración: coreografías distintas + reacción realista del equipo que encaja el gol
    const hero = own ? null : scorer;
    const cornerZ = b.z >= 0 ? HW - 4.0 : -(HW - 4.0);
    const cx = clamp(Math.sign(b.x) * (HL - 7.5), -HL + 6, HL - 6);
    const cz = cornerZ;
    const celebration = hero && hero.data && hero.data.celebration !== undefined
      ? clamp(Number(hero.data.celebration), 0, 6)
      : (hero ? Math.abs((hero.data?.number || 0) * 7 + (hero.index || 0) * 3) % 7 : this.rng.int(0, 6));
    this.celebStyle = celebration;
    let i = 0;
    for (const p of team.players) {
      const isHero = p === hero;
      resetAirborne(p, p.isGK);
      p.stop();
      p.setState('celeb', 0, isHero ? 0 : -1);
      p.ai.cx = cx; p.ai.cz = cz;
      p.ai.celebStyle = celebration;
      p.ai.slot = i++;
    }
    let j = 0;
    for (const p of team.opponent.players) {
      resetAirborne(p, true);
      p.stop();
      p.setState('celeb', 0, -2);
      p.ai.slot = j++;
    }
    this.celebHero = hero || team.players[team.players.length - 1];
    this.referee.signal(GESTURE.point, 1.5);
    this.emit('whistle', { kind: 'goal' });
    if (this.ball.shot && this.ball.shot.chip) {
      ensureFIFA16Stats(this).chipGoals++;
    }
    if (this.ball.shot && this.ball.shot.stunning) {
      ensureNextGenStats(this).stunningGoals++;
    }
    this.emit('goal', info);
    if (topBins) this.emit('topBins', { team, scorer, speedKmh });
    if (this.arcadeMode === 'roulette') this.rouletteT = 0.25;
  }

  setInteractiveCelebration(idx) {
    if (this.state !== STATE.GOAL) return false;
    const style = clamp(Math.floor(idx), 0, 6);
    this.celebStyle = style;
    if (this.celebHero) {
      this.celebHero.ai.celebStyle = style;
      this.celebHero.stateT = Math.min(this.celebHero.stateT, 0.2);
    }
    this.celebrationBonus = true;
    const names = ['DESLIZAMIENTO', 'SIUUU 180°', 'AVIÓN', 'VOLTERETA', 'SAMBA', 'OÍDO A LA GRADA', 'BESO AL ESCUDO'];
    this.emit('celebSwitch', { style, name: names[style] || 'CELEBRACIÓN' });
    return true;
  }

  updateCelebration(dt) {
    const info = this.goalInfo, team = info.team, hero = this.celebHero;
    const style = this.celebStyle ?? 0;
    const t = this.stateT;
    const b = this.ball;
    const F = this.isFutsal ? FUTSAL_PITCH : PITCH;
    // Amortiguación realista del balón dentro del bolsillo de la red
    if (b.inNet) {
      const dampXZ = Math.exp(-3.4 * dt);
      b.vx *= dampXZ;
      b.vz *= dampXZ;
      if (b.y > 0.14) b.vy *= Math.exp(-2.2 * dt);
      const maxNetX = F.HL + Math.max(0.85, (F.GOAL_D || 2.0) - 0.3);
      if (Math.abs(b.x) > maxNetX) { b.x = Math.sign(b.x) * maxNetX; b.vx *= -0.15; }
      const maxNetZ = (F.GOAL_HW || 3.66) - 0.24;
      if (Math.abs(b.z) > maxNetZ) { b.z = Math.sign(b.z) * maxNetZ; b.vz *= -0.15; }
    }
    const setAux = (p, nextAux) => {
      if (p.aux !== nextAux) {
        p.aux = nextAux;
        p.stateT = 0;
      }
    };
    const heroFatigue = clamp(hero?.fatigue || 0, 0, 1);
    const heroSprintOk = heroFatigue < 0.72;
    const heroPaceMul = heroFatigue > 0.65 ? 0.76 : 1;
    for (const p of team.players) {
      if (p.y > 0) p.y = 0;
      p.dive = null;
      const it = p.intent;
      if (p === hero) {
        const dx = p.ai.cx - p.x, dz = p.ai.cz - p.z, d = Math.hypot(dx, dz);
        if (style === 0) {
          // 0: Carrera con puño -> deslizamiento de rodillas -> saludo al cielo
          if (t < 1.85 && d > 1.4) {
            it.mx = dx / d; it.mz = dz / d; it.speed = heroPaceMul; it.sprint = heroSprintOk; it.face = null;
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
            it.mx = dx / d; it.mz = dz / d; it.speed = heroPaceMul; it.sprint = heroSprintOk; it.face = null;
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
            it.mx = dx / d; it.mz = dz / d; it.speed = heroPaceMul; it.sprint = false; it.face = null;
            setAux(p, 1);
          } else {
            it.mx = 0; it.mz = 0; it.speed = 0;
            it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 5);
          }
        } else if (style === 3) {
          // 3: Carrera corta -> voltereta acrobática -> señalar al cielo
          if (t < 1.5 && d > 2.0) {
            it.mx = dx / d; it.mz = dz / d; it.speed = heroPaceMul; it.sprint = heroSprintOk; it.face = null;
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
            it.mx = dx / d; it.mz = dz / d; it.speed = heroPaceMul; it.sprint = false; it.face = null;
            setAux(p, 0);
          } else {
            it.mx = 0; it.mz = 0; it.speed = 0;
            it.face = Math.sign(p.z || 1) * Math.PI * 0.5;
            setAux(p, 7);
          }
        } else if (style === 5) {
          // 5: Deslizamiento largo al córner -> mano al oído provocando a la grada
          if (t < 1.55 && d > 1.6) {
            it.mx = dx / d; it.mz = dz / d; it.speed = heroPaceMul; it.sprint = heroSprintOk; it.face = null;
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
            it.mx = dx / d; it.mz = dz / d; it.speed = heroPaceMul; it.sprint = heroSprintOk; it.face = null;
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
        // Arquero goleador se queda en su área celebrando con aplausos sin cruzar toda la cancha
        it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false;
        it.face = Math.atan2(hero.z - p.z, hero.x - p.x);
        setAux(p, -1);
        continue;
      }
      const tiredMate = (p.fatigue || 0) > 0.65;
      const angle = (p.ai.slot * 0.85) + 0.4;
      const rad = 1.65 + (p.ai.slot % 3) * 0.65;
      const tx = hero.x + Math.cos(angle) * rad;
      const tz = hero.z + Math.sin(angle) * rad;
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
      // Los compañeros cansados o muy lejanos celebran aplaudiendo desde su zona
      if (d > 1.0 && t < 5.5 && !(tiredMate && d > 24)) {
        it.mx = dx / d; it.mz = dz / d;
        it.speed = tiredMate ? 0.62 : (d < 8 ? 0.92 : 0.85);
        it.sprint = !tiredMate && d > 6 && d < 22;
        it.face = null;
        setAux(p, 0);
      } else {
        it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false;
        it.face = Math.atan2(hero.z - p.z, hero.x - p.x);
        setAux(p, (style === 4 && p.ai.slot % 2 === 0) ? 7 : (p.ai.slot % 2 === 0 ? 3 : -1));
      }
    }
    // Reacción realista del equipo rival: manos en la cintura/cabeza gacha, sin IA activa ni porteros volando
    for (const p of team.opponent.players) {
      if (p.y > 0) p.y = 0;
      p.dive = null;
      p.impulseX = 0;
      p.impulseZ = 0;
      if (p.state !== 'celeb') p.setState('celeb', 0, -2);
      const it = p.intent;
      if (p.isGK) {
        // El arquero vencido queda dentro de su área chica mirando hacia el goleador o el balón
        const gkGoalX = -F.HL * team.opponent.dir;
        const maxBack = F.HL - 0.55;
        if (Math.abs(p.x) > maxBack) p.x = Math.sign(p.x || gkGoalX) * maxBack;
        p.vx *= Math.exp(-9 * dt);
        p.vz *= Math.exp(-9 * dt);
        it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false;
        it.face = Math.atan2(hero.z - p.z, hero.x - p.x);
        setAux(p, -2);
      } else if (t > 1.6 && (p.ai.slot % 3 === 0)) {
        // Algunos jugadores caminan despacio hacia el círculo central para reanudar
        const rx = -p.x, rz = -p.z, rd = Math.hypot(rx, rz);
        if (rd > 6.0) {
          it.mx = rx / rd; it.mz = rz / rd; it.speed = 0.28; it.sprint = false; it.face = null;
          setAux(p, -2);
        } else {
          it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false;
          it.face = Math.atan2(hero.z - p.z, hero.x - p.x);
          setAux(p, -2);
        }
      } else {
        it.mx = 0; it.mz = 0; it.speed = 0; it.sprint = false;
        it.face = Math.atan2(hero.z - p.z, hero.x - p.x);
        setAux(p, -2);
      }
    }
  }

  resumeAfterGoal() {
    if (this.state !== STATE.GOAL) return;
    this.goalInfo = null;
    for (const gkAI of this.gks) {
      if (!gkAI) continue;
      gkAI.threat = null;
      gkAI.userRush = false;
      gkAI.reactT = 0;
      gkAI.handled = -1;
      gkAI.handledDeflect = -1;
    }
    for (const p of this.active) {
      p.y = 0;
      p.vx = 0;
      p.vz = 0;
      p.dive = null;
      p.impulseX = 0;
      p.impulseZ = 0;
      p.pending = null;
      p.queued = null;
      p.manualJump = false;
    }
    if (this.arcadeMode === 'goldengoal' && !this.training && !this.targetMode) {
      const [h, a] = this.teams;
      this.goldenGoalWin = true;
      this.setState(STATE.FULL_TIME);
      this.emit('whistle', { kind: 'full' });
      this.emit('fullTime', { winner: h.score > a.score ? h : a.score > h.score ? a : null, goldenGoal: true });
      return;
    }
    if (this.training) {
      this.resetTrainingDrill(this.training.drill || 'open');
      return;
    }
    this.startSetPiece({ type: 'KICKOFF', team: this.kickoffNext });
  }

  endHalf() {
    const b = this.ball;
    b.owner = null; b.held = false; b.passTarget = null; b.offside = null;
    b.lastPassOffsideClose = false; b.lastKickSetPiece = null;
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
      t.stats.periodFouls = 0;
      for (const p of t.players) {
        p.stamina = Math.min(1, p.stamina + (isET ? 0.32 : 0.5));
        p.fatigue *= isET ? 0.88 : 0.8;
      }
    }
    if (this.weatherDynamic && this.half === 2) {
      const nextW = this.rng.chance(0.65) ? 'lluvia' : 'noche';
      this.currentWeather = nextW;
      this.weatherCode = surfaceCode(nextW);
      this.windBaseX = nextW === 'lluvia' ? 2.4 : 0.7;
      this.windBaseZ = nextW === 'lluvia' ? 1.8 : 0.5;
      this.ball.surface = nextW;
      for (const p of this.roster) p.surface = nextW;
      this.emit('weatherChange', { weather: nextW });
    }
    const kickoffTeam = this.half % 2 === 1 ? this.firstKickoff : this.firstKickoff.opponent;
    this.startSetPiece({ type: 'KICKOFF', team: kickoffTeam });
    this.emit('secondHalf', { half: this.half });
  }

  // -------------------------------------------------------------------------
  // Tácticas en directo, sustituciones y entrenamiento
  // -------------------------------------------------------------------------
  subsRemaining(side) {
    const t = this.teams[side];
    if (!t) return 0;
    if (this.isFutsal) return Infinity;
    return Math.max(0, (t.maxSubs || 5) - (t.subsUsed || 0));
  }

  togglePowerPlay(side, force) {
    if (!this.isFutsal) return false;
    const t = this.teams[side];
    if (!t) return false;
    const next = force !== undefined ? !!force : !t.powerPlay;
    if (t.powerPlay === next) return next;
    t.powerPlay = next;
    this.emit('powerPlay', { side, active: next, team: t });
    return next;
  }

  substitute(side, outPlayerId, benchPlayerId) {
    if (this.state === STATE.FULL_TIME || this.state === STATE.SHOOTOUT) return null;
    const t = this.teams[side];
    if (!t) return null;
    const isHalfTime = this.state === STATE.HALF_TIME;
    const windowKey = `${this.half}:${this.state}:${Math.round(this.clock * 0.25)}`;
    const isNewWindow = !this.isFutsal && !isHalfTime && t._lastSubWindowKey !== windowKey;
    if (isNewWindow && (t.subWindowsUsed || 0) >= (t.maxSubWindows || 3)) {
      return null;
    }
    const res = t.substitute(outPlayerId, benchPlayerId);
    if (!res) return null;
    if (isNewWindow) {
      t.subWindowsUsed = (t.subWindowsUsed || 0) + 1;
      t._lastSubWindowKey = windowKey;
    }
    if (!this.isFutsal && !isHalfTime) this.addStoppage(0.45);
    const slotIndex = this.roster.indexOf(res.player);
    const subsLeft = this.isFutsal ? Infinity : Math.max(0, (t.maxSubs || 5) - res.subsUsed);
    const subWindowsLeft = this.isFutsal ? Infinity : Math.max(0, (t.maxSubWindows || 3) - (t.subWindowsUsed || 0));
    this.emit('sub', {
      side, team: t, outPlayer: res.outData, inPlayer: res.inData,
      slotIndex, benchLookIdx: res.benchLookIdx, subsUsed: res.subsUsed,
      subsLeft, subWindowsUsed: t.subWindowsUsed || 0, subWindowsLeft,
      outFatigue: res.outFatigue ?? res.outData?.fatigue ?? 0,
      freshStamina: res.freshStamina ?? 1, flying: !!this.isFutsal,
    });
    return { ...res, slotIndex, subsLeft, subWindowsUsed: t.subWindowsUsed || 0, subWindowsLeft };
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
  // Minijuego Arcade: Tiro al Blanco (10 rondas 3D)
  // -------------------------------------------------------------------------
  startTargetChallenge() {
    this.targetGame = { round: 0, maxRounds: 10, score: 0, hits: 0, streak: 0, phase: 'aim', phaseT: 0, targets: [] };
    this.setupTargetRound();
  }

  setupTargetRound() {
    const tg = this.targetGame;
    if (!tg) return;
    tg.round++;
    tg.phase = 'aim';
    tg.phaseT = 0;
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
    const out = userT.players.filter((p) => !p.isGK);
    const shooter = out.reduce((a, b) => (b.a.tiro > a.a.tiro ? b : a), out[0] || userT.players[0]);
    // Colocar resto del plantel lejos de la zona de tiro
    let si = 0;
    for (const p of this.active) {
      if (p === shooter) continue;
      p.place(-18 - (si % 4) * 3, -24 + Math.floor(si / 4) * 9, 0);
      si++;
    }
    const r = tg.round;
    const bx = clamp(HL - (19 + (r % 3) * 3.5), HL - 28, HL - 17);
    const bz = r === 1 ? 0 : (this.rng.next() - 0.5) * 14;
    const aimGoal = Math.atan2(-bz, HL - bx);
    this.ball.reset(bx, bz);
    shooter.place(bx - Math.cos(aimGoal) * 0.85, bz - Math.sin(aimGoal) * 0.85, aimGoal);
    this.giveBall(shooter, false);
    this.setControlled(shooter);

    const moving = r >= 4;
    const radiusScale = r >= 7 ? 0.82 : 1.0;
    const spots = r <= 3
      ? [[-2.4, 0.8, 120], [0, 1.35, 220], [2.4, 0.8, 120]]
      : r <= 6
        ? [[-2.75, 1.75, 240], [0, 0.9, 150], [2.75, 1.75, 240]]
        : [[-2.95, 1.9, 320], [0, 1.5, 260], [2.95, 1.9, 320]];
    tg.targets = spots.map(([tz, ty, pts], idx) => ({
      id: `${r}-${idx}`,
      x: HL + 0.08,
      y: ty,
      z: tz,
      baseZ: tz,
      r: (idx === 1 && r > 3 ? 0.62 : 0.72) * radiusScale,
      pts,
      amp: moving ? (idx === 1 ? 1.4 : 0.9) : 0,
      speed: moving ? (1.4 + r * 0.16) : 0,
      phase: idx * 2.1,
      hit: false,
    }));
    this.setState(STATE.PLAYING);
    this.emit('targetRound', { round: tg.round, maxRounds: tg.maxRounds, score: tg.score, targets: tg.targets });
  }

  stepTargets(dt) {
    const tg = this.targetGame, b = this.ball;
    if (!tg) return;
    tg.phaseT += dt;
    for (const t of tg.targets) {
      if (!t.hit && t.amp > 0) {
        t.z = clamp(t.baseZ + Math.sin(this.clock * t.speed + t.phase) * t.amp, -PITCH.GOAL_HW + 0.6, PITCH.GOAL_HW - 0.6);
      }
    }
    const shooter = this.controlled || this.userTeam?.players[this.userTeam.players.length - 1];
    if (this.user) this.user.update(dt);
    for (const p of this.active) {
      if (p !== shooter) { p.stop(); p.vx = 0; p.vz = 0; }
      p.update(dt, this);
    }
    if (shooter && tg.phase === 'aim') {
      shooter.x = clamp(shooter.x, 12, HL - 8);
      shooter.z = clamp(shooter.z, -PITCH.BOX_HW - 4, PITCH.BOX_HW + 4);
    }
    b.update(dt, this);

    if (tg.phase === 'aim') {
      if (!b.owner) {
        tg.phase = 'flight';
        tg.phaseT = 0;
      } else if (tg.phaseT > 22) {
        tg.streak = 0;
        tg.phase = 'result';
        tg.phaseT = 0;
        this.emit('targetMiss', { round: tg.round, total: tg.score });
      }
    } else if (tg.phase === 'flight') {
      if (b.x >= HL - 0.75 && b.x <= HL + 2.4) {
        for (const t of tg.targets) {
          if (t.hit) continue;
          const distYZ = Math.hypot(b.y - t.y, b.z - t.z);
          if (distYZ <= t.r + 0.32) {
            t.hit = true;
            const bonus = tg.streak * 50;
            const pts = t.pts + bonus;
            tg.score += pts;
            tg.hits++;
            tg.streak++;
            tg.phase = 'result';
            tg.phaseT = 0;
            this.emit('targetHit', { pts, total: tg.score, round: tg.round, streak: tg.streak, bullseye: t.pts >= 250 });
            break;
          }
        }
      }
      if (tg.phase === 'flight' && (b.x > HL + 2.0 || Math.abs(b.z) > HW || (tg.phaseT > 0.35 && b.speed < 2.2) || tg.phaseT > 3.2)) {
        tg.streak = 0;
        tg.phase = 'result';
        tg.phaseT = 0;
        this.emit('targetMiss', { round: tg.round, total: tg.score });
      }
    } else if (tg.phase === 'result' && tg.phaseT >= 1.35) {
      if (tg.round >= tg.maxRounds) {
        this.setState(STATE.FULL_TIME);
        this.emit('whistle', { kind: 'full' });
        this.emit('fullTime', { winner: this.userTeam, targets: { ...tg } });
      } else {
        this.setupTargetRound();
      }
    }
  }

  // -------------------------------------------------------------------------
  // Desafío Maestro de Faltas (8 tiros libres con barrera y bonus escuadra)
  // -------------------------------------------------------------------------
  startFreekickChallenge() {
    this.freekickGame = { round: 0, maxRounds: 8, score: 0, goals: 0, topBins: 0, streak: 0, phase: 'aim', phaseT: 0, hitPost: false };
    this.setupFreekickRound();
  }

  setupFreekickRound() {
    const fk = this.freekickGame;
    if (!fk) return;
    fk.round++;
    fk.phase = 'aim';
    fk.phaseT = 0;
    fk.hitPost = false;
    const userT = this.userTeam || this.teams[0];
    const oppT = userT.opponent;
    userT.dir = 1;
    oppT.dir = -1;
    this.setPiece = null;
    this.advantage = null;
    this.goalInfo = null;
    this.foulInfo = null;
    const dist = 19 + ((fk.round - 1) % 4) * 2.2;
    const sideZ = ((fk.round % 3) - 1) * 5.2 + (fk.round >= 5 ? (fk.round % 2 ? 2.4 : -2.4) : 0);
    const bx = HL - dist;
    const bz = clamp(sideZ, -13, 13);
    this.startSetPiece({ type: 'FREE_KICK', team: userT, x: bx, z: bz, direct: true });
    if (this.setPiece) this.setPiece.intro = false;
    this.setState(STATE.FREE_KICK);
    this.emit('freekickRound', { round: fk.round, maxRounds: fk.maxRounds, score: fk.score, goals: fk.goals });
  }

  stepFreekickChallenge(dt) {
    const fk = this.freekickGame, b = this.ball;
    if (!fk) return;
    fk.phaseT += dt;
    if (this.setPiece) {
      if (this.user) this.user.update(dt);
      this.gks[1].update(dt);
      for (const p of this.active) {
        p.update(dt, this);
      }
      b.update(dt, this);
      if (this.setPiece) this.updateSetPiece(dt);
      return;
    }
    this.gks[1].update(dt);
    for (const p of this.active) {
      p.stop();
      p.update(dt, this);
    }
    b.update(dt, this);
    if (fk.phase === 'aim') {
      fk.phase = 'flight';
      fk.phaseT = 0;
    }
    if (fk.phase === 'flight') {
      if (b.inNet && b.x > HL + 0.08) {
        const isTopBins = Math.abs(b.z) >= PITCH.GOAL_HW - 0.88 && b.y >= PITCH.GOAL_H - 0.88;
        fk.goals++;
        fk.streak++;
        const pts = (isTopBins ? 300 : 160) + (fk.streak - 1) * 50;
        fk.score += pts;
        if (isTopBins) { fk.topBins++; this.topBinsCount++; }
        fk.phase = 'result';
        fk.phaseT = 0;
        this.emit('freekickResult', { hit: true, topBins: isTopBins, pts, total: fk.score, round: fk.round, streak: fk.streak });
      } else if (fk.hitPost && !b.inNet && fk.phaseT > 0.45 && (b.x > HL + 1.5 || b.vx < -0.5 || b.speed < 2.2)) {
        fk.streak = 0;
        fk.score += 60;
        fk.phase = 'result';
        fk.phaseT = 0;
        this.emit('freekickResult', { hit: false, post: true, pts: 60, total: fk.score, round: fk.round, streak: 0 });
      } else if (b.x > HL + 1.6 || Math.abs(b.z) > HW || b.owner === oppT(this)?.gk || (fk.phaseT > 0.35 && b.speed < 2.0) || fk.phaseT > 3.2) {
        fk.streak = 0;
        fk.phase = 'result';
        fk.phaseT = 0;
        this.emit('freekickResult', { hit: false, pts: 0, total: fk.score, round: fk.round, streak: 0 });
      }
    } else if (fk.phase === 'result' && fk.phaseT >= 1.45) {
      if (fk.round >= fk.maxRounds) {
        this.setState(STATE.FULL_TIME);
        this.emit('whistle', { kind: 'full' });
        this.emit('fullTime', { winner: fk.goals >= 4 ? (this.userTeam || this.teams[0]) : (this.userTeam || this.teams[0]).opponent, freekickChallenge: { ...fk } });
      } else {
        this.setupFreekickRound();
      }
    }
    function oppT(m) { return (m.userTeam || m.teams[0]).opponent; }
  }

  // -------------------------------------------------------------------------
  // Desafío Portero Heroico (8 disparos al arco controlando al guardameta)
  // -------------------------------------------------------------------------
  startGkChallenge() {
    this.gkChallenge = { round: 0, maxRounds: 8, score: 0, saves: 0, conceded: 0, streak: 0, phase: 'ready', phaseT: 0, shotFired: false, taker: null };
    this.setupGkRound();
  }

  setupGkRound() {
    const gc = this.gkChallenge;
    if (!gc) return;
    gc.round++;
    gc.phase = 'ready';
    gc.phaseT = 0;
    gc.shotFired = false;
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
    const gk = userT.gk;
    const strikers = oppT.players.filter((p) => !p.isGK && !p.sentOff);
    const taker = strikers[gc.round % strikers.length] || oppT.players[1] || oppT.players[0];
    gc.taker = taker;
    let si = 0;
    for (const p of this.active) {
      if (p === gk || p === taker) continue;
      p.place(18 + (si % 4) * 3, -24 + Math.floor(si / 4) * 10, 0);
      si++;
    }
    const dist = 16.5 + (gc.round % 4) * 2.2;
    const bx = -HL + dist;
    const bz = ((gc.round % 3) - 1) * 4.5 + (this.rng.next() - 0.5) * 2.5;
    gk.place(-HL + 0.45, 0, 0);
    this.ball.reset(bx, bz);
    taker.place(bx + 0.65, bz, Math.atan2(-bz, -HL - bx));
    this.giveBall(taker, false);
    this.setControlled(gk);
    this.setState(STATE.PLAYING);
    this.emit('gkRound', { round: gc.round, maxRounds: gc.maxRounds, score: gc.score, saves: gc.saves });
  }

  gkChallengeDive(dirZ = 1) {
    const gc = this.gkChallenge;
    const gk = this.controlled;
    if (!gc || !gk || !gk.isGK || gk.state !== 'free') return false;
    const side = Math.abs(dirZ) > 0.15 ? Math.sign(dirZ) : 1;
    gk.dive = {
      vx: gk.vx * 0.2,
      vz: side * (5.2 + (gk.a.porteria || 75) * 0.025),
      h: 0.92,
      side,
      pc: 0.55,
    };
    gk.setState('dive', 0.68, side > 0 ? 1 : -1, 0);
    return true;
  }

  stepGkChallenge(dt) {
    const gc = this.gkChallenge, b = this.ball;
    if (!gc) return;
    gc.phaseT += dt;
    const gk = (this.userTeam || this.teams[0]).gk;
    const taker = gc.taker;
    if (this.user) this.user.update(dt);
    for (const p of this.active) {
      if (p !== gk) { p.stop(); p.vx = 0; p.vz = 0; }
      p.update(dt, this);
    }
    if (gk && gk.state === 'free') {
      gk.x = clamp(gk.x, -HL + 0.25, -HL + 4.5);
      gk.z = clamp(gk.z, -PITCH.GOAL_HW - 0.3, PITCH.GOAL_HW + 0.3);
    }
    b.update(dt, this);

    if (gc.phase === 'ready') {
      if (!gc.shotFired && gc.phaseT >= 1.25 && taker) {
        gc.shotFired = true;
        const aimZ = clamp((this.rng.next() - 0.5) * 5.8, -PITCH.GOAL_HW + 0.35, PITCH.GOAL_HW - 0.35);
        Act.shoot(this, taker, {
          power: clamp(0.46 + gc.round * 0.055, 0.45, 0.92),
          aimZ,
          aimY: 0.28 + this.rng.next() * 1.65,
          finesse: gc.round % 2 === 0,
          sigmaMul: 0.55,
        });
        gc.phase = 'flight';
        gc.phaseT = 0;
      }
    } else if (gc.phase === 'flight') {
      // Colisión manual simplificada de parada del portero
      const reach = gk.state === 'dive' ? 1.18 : 0.72;
      if (gk && Math.hypot(b.x - gk.x, b.z - gk.z) < reach && b.y < 2.35 && b.vx < -0.5) {
        b.vx = Math.abs(b.vx) * 0.45 + 3.2;
        b.vz = b.vz * 0.65 + (b.z - gk.z) * 3;
        b.vy = Math.max(b.vy * 0.35, 2.2);
        gc.saves++;
        gc.streak++;
        const pts = 150 + (gc.streak - 1) * 50;
        gc.score += pts;
        gc.phase = 'result';
        gc.phaseT = 0;
        this.emit('save', { gk, catch: false, speed: b.speed, xg: 0.45 });
        this.emit('gkResult', { saved: true, pts, total: gc.score, round: gc.round, streak: gc.streak });
        return;
      }
      if (b.inNet && b.x < -HL - 0.08) {
        gc.conceded++;
        gc.streak = 0;
        gc.phase = 'result';
        gc.phaseT = 0;
        this.emit('gkResult', { saved: false, goal: true, pts: 0, total: gc.score, round: gc.round, streak: 0 });
      } else if (b.x < -HL - 1.2 || b.x > -HL + 24 || Math.abs(b.z) > HW || (gc.phaseT > 0.4 && b.speed < 1.8) || gc.phaseT > 3.2) {
        gc.saves++;
        gc.streak++;
        const pts = 120 + (gc.streak - 1) * 40;
        gc.score += pts;
        gc.phase = 'result';
        gc.phaseT = 0;
        this.emit('gkResult', { saved: true, wide: true, pts, total: gc.score, round: gc.round, streak: gc.streak });
      }
    } else if (gc.phase === 'result' && gc.phaseT >= 1.35) {
      if (gc.round >= gc.maxRounds) {
        this.setState(STATE.FULL_TIME);
        this.emit('whistle', { kind: 'full' });
        this.emit('fullTime', { winner: gc.saves >= 4 ? (this.userTeam || this.teams[0]) : (this.userTeam || this.teams[0]).opponent, gkChallenge: { ...gc } });
      } else {
        this.setupGkRound();
      }
    }
  }

  // -------------------------------------------------------------------------
  // Habilidad Modo Leyenda, Ruleta Fiesta, Eventos Vivos y Aliento DT
  // -------------------------------------------------------------------------
  addUltimateCharge() {
    // Partido normal: sin medidor de superpoder Leyenda.
  }

  activateUltimate() {
    return false;
  }

  coachBoost(side, kind = 'cheer') {
    if (side !== 0 && side !== 1) return false;
    if ((this.coachCd[side] || 0) > 0) return false;
    const team = this.teams[side];
    if (!team) return false;
    if (kind === 'press') {
      this.coachCd[side] = 18;
      this.ais[side].teamPressT = 8.0;
      team.tactics.mentality = clamp((team.tactics.mentality || 0) + 1, -2, 2);
      this.emit('coachBoost', { side, team, kind: 'press', label: '⚡ PRESIÓN TOTAL DEL DT' });
    } else {
      this.coachCd[side] = 15;
      for (const p of team.players) {
        if (!p.sentOff) p.stamina = Math.min(1, p.stamina + 0.2);
      }
      this.shiftMomentum(side, 0.16);
      this.emit('coachBoost', { side, team, kind: 'cheer', label: '📣 ALIENTO DESDE EL BANQUILLO (+20% ENERGÍA)' });
    }
    return true;
  }

  spinRoulette() {
    const mods = [
      ['bigHead', '🗿 RULETA: ¡MODO CABEZONES!'],
      ['lowGrav', '🌙 RULETA: ¡GRAVEDAD LUNAR!'],
      ['giantBall', '⚽ RULETA: ¡BALÓN GIGANTE!'],
      ['windChaos', '🌬️ RULETA: ¡HURACÁN EN CANCHA!'],
      ['turboAll', '⚡ RULETA: ¡TURBO GENERAL!'],
    ];
    const pool = mods.filter(([id]) => id !== this.rouletteMod);
    const [mod, label] = pool[this.rng.int(0, pool.length - 1)];
    this.rouletteMod = mod;
    this.rouletteT = 20;
    this.emit('rouletteSpin', { mod, label });
    return mod;
  }

  triggerLiveEvent() {
    // Partido normal realista: sin lluvia de orbes ni eventos arcade aleatorios.
    this.liveEvent = null;
  }

  updateModeEffects(dt) {
    for (let s = 0; s < 2; s++) {
      this.ultimateActive[s] = 0;
      this.ultimateMeter[s] = 0;
      if (this.coachCd[s] > 0) this.coachCd[s] = Math.max(0, this.coachCd[s] - dt);
    }
    this.liveEvent = null;
    this.rouletteMod = null;
    this.isBigHead = false;
    this.isLowGrav = false;
    this.isGiantBall = false;
    this.isWindChaos = false;
    this.isGoldenHour = false;
    this.ball.gravityScale = 1;
    this.ball.radiusScale = 1;
  }

  updatePowerups() {
    // Partido normal realista: sin orbes ni poderes sobre el césped.
    if (this.powerups.length) this.powerups.length = 0;
    for (const p of this.active) {
      if (p.powerup) p.powerup = null;
      if (p.onFire) p.onFire = 0;
    }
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

  startPenaltyRunup(p, o = {}) {
    const sp = this.setPiece;
    if (!sp || sp.type !== 'PENALTY' || sp.penRunup || p !== sp.taker) return false;
    const dir = p.team.dir || 1;
    const sideSign = sp.penSideSign || Math.sign(p.z || 1) || 1;
    sp.penRunup = {
      t: 0,
      dur: 0.62,
      startX: p.x,
      startZ: p.z,
      spotX: sp.bx,
      spotZ: sp.bz,
      dir,
      sideSign,
      opts: { ...o },
      fired: false,
    };
    p.fixed = false;
    return true;
  }

  stepPenaltyRunup(run, p, dt) {
    run.t += dt;
    const u = clamp(run.t / run.dur, 0, 1);
    // Curva natural de aproximación con aceleración progresiva y paso firme antes del golpeo
    const ease = u * u * (3 - 2 * u);
    const arcBow = Math.sin(u * Math.PI) * 0.42 * run.sideSign;
    const endX = run.spotX - run.dir * 0.60;
    const endZ = run.spotZ + run.sideSign * 0.14;
    const nx = run.startX + (endX - run.startX) * ease;
    const nz = run.startZ + (endZ - run.startZ) * ease + arcBow;
    const vx = (nx - p.x) / Math.max(dt, 0.008);
    const vz = (nz - p.z) / Math.max(dt, 0.008);
    const rawSp = Math.hypot(vx, vz);
    const sp = Math.min(6.4, rawSp);
    const k = rawSp > 6.4 ? 6.4 / rawSp : 1;
    p.x = nx;
    p.z = nz;
    p.vx = vx * k;
    p.vz = vz * k;
    p.runPhase += dt * (4.2 + sp * 1.45);
    const aimZ = run.opts.aimZ ?? 0;
    const goalX = run.dir * (this.isFutsal ? FUTSAL_PITCH.HL : HL);
    const targetAng = Math.atan2(aimZ - p.z, goalX - p.x);
    p.facing = run.dir > 0
      ? Math.atan2((run.spotZ - p.z) * (1 - u * 0.6) + (aimZ * 0.15) * u, Math.max(0.25, run.spotX - p.x + 1.4 * u))
      : targetAng;
    return u >= 1;
  }

  firePenaltyKick(p, o = {}) {
    const pow = clamp(o.power ?? 0.55, 0, 1);
    const finesse = !!o.finesse;
    const style = o.style || '';
    const F = this.isFutsal ? FUTSAL_PITCH : PITCH;
    const maxZ = F.GOAL_HW - (this.isFutsal ? 0.18 : 0.38);
    const maxY = F.GOAL_H - (this.isFutsal ? 0.28 : 0.30);
    const aimZ = clamp(o.aimZ ?? 0, -maxZ, maxZ);
    const aimY = clamp(o.aimY ?? (0.28 + pow * 1.45), 0.14, maxY);
    const isChip = !!o.chip;
    const sigmaMul = o.sigmaMul ?? (isChip ? 0.34 : finesse ? 0.36 : pow > 0.9 ? 0.92 : 0.48);
    const shotPower = style === 'power' ? clamp(0.76 + pow * 0.22, 0.76, 0.98) : clamp(0.42 + pow * 0.46, 0.40, 0.90);
    const dir = p.team.dir || 1;
    p.vx = dir * 1.4; p.vz = 0;
    Act.shoot(this, p, {
      power: shotPower,
      aimZ,
      aimY: isChip ? Math.min(maxY - 0.1, 1.38 + pow * 0.32) : aimY,
      finesse,
      chip: isChip,
      chipPen: isChip,
      style: isChip ? 'chip' : style,
      isPen: true,
      sigmaMul,
    });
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
    const F = this.isFutsal ? FUTSAL_PITCH : PITCH;
    const candidates = kickTeam.players.filter((p) => (this.isFutsal || !p.isGK) && !p.sentOff)
      .sort((a, b) => b.a.tiro - a.a.tiro);
    const idx = so.takers[so.turn]++ % Math.max(1, candidates.length);
    const taker = candidates[idx] || kickTeam.players[0];
    const spotX = F.HL - (this.isFutsal ? F.PEN2_SPOT : PITCH.PEN_SPOT);
    const sideSign = (taker.data.number || 0) % 2 === 1 ? 1 : -1;
    this.ball.reset(spotX, 0);
    this.ball.owner = taker;
    this.ball.lastTouch = taker;
    const sx = spotX - (this.isFutsal ? 2.8 : 3.85);
    const sz = sideSign * (this.isFutsal ? 0.95 : 1.18);
    taker.place(sx, sz, Math.atan2(-sz, spotX - sx));
    taker.fixed = true;
    defTeam.gk.place(F.HL - (this.isFutsal ? 0.25 : 0.15), 0, Math.PI);
    kickTeam.gk.place(this.isFutsal ? -2 : -4, this.isFutsal ? -4.5 : -8, 0);
    let k = 0;
    for (const T of this.teams) {
      for (const p of T.players) {
        if (p === taker || p.isGK) continue;
        if (this.isFutsal) {
          p.place(-3 - Math.floor(k / 3) * 2.2, ((k % 3) - 1) * 3.0, 0);
        } else {
          p.place(-3 - Math.floor(k / 5) * 2.5, ((k % 5) - 2) * 3.2, 0);
        }
        k++;
      }
    }
    so.team = kickTeam;
    so.taker = taker;
    so.sideSign = sideSign;
    so.runup = null;
    so.keeper = defTeam.gk;
    so.keeperUserSide = null;
    so.keeperDived = false;
    so.phase = 'ready';
    so.phaseT = 0;
    if (this.userTeam) this.setControlled(this.userTeam === kickTeam ? taker : defTeam.gk);
    if (this.remoteTeam) this.setRemoteControlled(this.remoteTeam === kickTeam ? taker : defTeam.gk);
    this.emit('shootoutReady', { round: so.round, turn: so.turn, team: kickTeam, taker, score: [...so.score], kicks: so.kicks });
  }

  shootoutKeeperInput(side, dirX, dirZ = 0) {
    const so = this.shootout;
    if (!so || this.state !== STATE.SHOOTOUT || so.phase !== 'ready') return;
    if (so.team.opponent.side !== side) return;
    if (Math.abs(dirX) > 0.24) so.keeperUserSide = Math.sign(dirX);
    else if (Math.abs(dirZ) > 0.28) so.keeperUserSide = Math.sign(dirZ);
    else so.keeperUserSide = null;
  }

  takeShootoutKick(p, o = {}) {
    const so = this.shootout;
    if (!so || this.state !== STATE.SHOOTOUT || so.phase !== 'ready' || p !== so.taker) return false;
    p.fixed = false;
    so.phase = 'runup';
    so.phaseT = 0;
    so.keeperDived = false;
    const F = this.isFutsal ? FUTSAL_PITCH : PITCH;
    const maxZ = F.GOAL_HW - (this.isFutsal ? 0.18 : 0.38);
    const z = o.aimZ !== undefined ? clamp(o.aimZ, -maxZ, maxZ)
      : (Math.abs(o.dirx || 0) > 0.24 ? Math.sign(o.dirx) * Math.min(maxZ, (this.isFutsal ? 1.35 : 2.0) + (o.power ?? 0.5) * (this.isFutsal ? 0.72 : 1.15))
        : (Math.abs(o.dirz || 0) > 0.28 ? Math.sign(o.dirz) * Math.min(maxZ, (this.isFutsal ? 1.35 : 2.0) + (o.power ?? 0.5) * (this.isFutsal ? 0.72 : 1.15)) : (this.rng.next() - 0.5) * (this.isFutsal ? 1.2 : 1.6)));
    so.runup = {
      t: 0,
      dur: 0.62,
      startX: p.x,
      startZ: p.z,
      spotX: F.HL - (this.isFutsal ? F.PEN2_SPOT : PITCH.PEN_SPOT),
      spotZ: 0,
      dir: 1,
      sideSign: so.sideSign || 1,
      opts: { ...o, aimZ: z },
      fired: false,
    };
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
      const limit = userTakes ? 15 : 1.5;
      if (so.phaseT >= limit) {
        const zLim = this.isFutsal ? FUTSAL_PITCH.GOAL_HW - 0.35 : 3.15;
        const yLim = this.isFutsal ? FUTSAL_PITCH.GOAL_H - 0.25 : 1.88;
        const taker = so.taker;
        const gk = so.keeper || so.team.opponent?.gk;
        const penStat = taker?.a?.tiro ?? taker?.a?.shot ?? 75;
        const compStat = Math.round(((taker?._composure ?? 0.85) * 100) * 0.55 + (taker?.a?.pase ?? 72) * 0.45);
        const gkRefl = gk?.a?.porteria ?? gk?.a?.gk ?? 72;
        const gkRead = gk?.a?.defensa ?? gk?.a?.porteria ?? 70;
        const pressure = clamp(0.45 + (so.suddenDeath ? 0.50 : so.round * 0.09), 0.45, 1.0);
        const stutter = (taker?.a?.regate ?? 70) >= 78 && this.rng.chance(0.32) ? 1 : 0;
        solvePenaltyMindgameArr(penStat, compStat, gkRefl, gkRead, pressure, stutter, 0, this.rng.next(), _soPenOut);
        const zScale = this.isFutsal ? zLim / (PITCH.GOAL_HW - 0.42) : 1;
        const aimZ = clamp(_soPenOut[0] * zScale, -zLim, zLim);
        const aimY = clamp(_soPenOut[1], 0.28, yLim);
        const power = clamp(((_soPenOut[2] - 0.82) / 0.32) * 0.46 + 0.40, 0.42, 0.88);
        so.gkFakeBias = _soPenOut[3];
        this.takeShootoutKick(taker, { power, aimZ, aimY, sigmaMul: 0.65, mindgame: true });
      }
      return;
    }

    if (so.phase === 'runup') {
      const run = so.runup;
      const done = this.stepPenaltyRunup(run, so.taker, dt);
      for (const p of this.active) {
        if (p !== so.taker) p.update(dt, this);
      }
      b.update(dt, this);
      if (done && !run.fired) {
        run.fired = true;
        this.firePenaltyKick(so.taker, run.opts);
        this.emit('setPieceStrike', { type: 'PENALTY', team: so.team, player: so.taker, x: b.x, z: b.z });
        so.phase = 'flight';
        so.phaseT = 0;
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
          if (this.userTeam === defTeam && this.user) side = this.user.penaltySide(1);
          else if (this.remoteTeam === defTeam && this.remoteUser) side = this.remoteUser.penaltySide(1);
        }
        this.gks[defTeam.side].penaltyDive(side);
      }
      const F = this.isFutsal ? FUTSAL_PITCH : PITCH;
      const inFutsalGoal = this.isFutsal && b.x > F.HL + 0.08 && Math.abs(b.z) < F.GOAL_HW - 0.08 && b.y < F.GOAL_H - 0.08;
      if ((b.inNet && Math.abs(b.x) > F.HL + 0.11) || inFutsalGoal) {
        this.finishShootoutKick(true);
      } else if (so.phaseT > 0.25 && (b.owner === so.keeper || b.x > F.HL + 0.6 || Math.abs(b.z) > F.HW || (b.vx < 0.25 && b.speed < 2.2) || so.phaseT > 2.8)) {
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
    if (this.startMode === 'targets') {
      this.emit('matchStart', {});
      this.startTargetChallenge();
      return;
    }
    if (this.startMode === 'freekick_challenge') {
      this.emit('matchStart', {});
      this.startFreekickChallenge();
      return;
    }
    if (this.startMode === 'gk_challenge') {
      this.emit('matchStart', {});
      this.startGkChallenge();
      return;
    }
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
    this.emit('bounce', { v, x: this.ball.x, z: this.ball.z });
  }

  onBallNetImpact(x, y, z, vx, vy, vz, ripple = 0) {
    this.emit('netImpact', { x, y, z, vx, vy, vz, ripple, side: x < 0 ? 'west' : 'east' });
  }

  onBallFrame(kind, hit) {
    const b = this.ball;
    if (kind === 3) { this.emit('net', { speed: hit }); return; }
    if (this.freekickGame && hit > 4) this.freekickGame.hitPost = true;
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
    if (this.varCheck) {
      const vc = this.varCheck;
      vc.t += dt;
      if (vc.t >= vc.dur) {
        const res = vc.onResolve ? vc.onResolve() : { decision: 'CONFIRMADO', detail: vc.detail };
        this.varCheck = null;
        this.emit('varDecision', {
          reason: vc.reason,
          decision: (res && res.decision) || 'CONFIRMADO',
          detail: (res && res.detail) || vc.detail,
        });
      } else {
        this.replay.record();
        return;
      }
    }
    this.updateModeEffects(dt);
    const hl = this.currentHalfLen();
    const timeNorm = clamp(((this.half - 1) * 0.5) + (this.time / Math.max(1, hl)) * 0.5, 0, 1);
    evalCrowdMomentumWaveArr(
      this.momentum || 0, 0, 0.12, timeNorm,
      this.teams[0].score - this.teams[1].score, dt, _momOut,
    );
    this.momentum = _momOut[0];
    this.crowdIntensity = _momOut[1];
    const st = this.state;
    const b = this.ball;
    if ((this.tick & 7) === 0) {
      const windMul = this.isWindChaos ? 4.8 : 1;
      solveWeatherBallAeroArr(this.weatherCode, b.altitudeKm || 0, b.tempC ?? 20, this.windBaseX * windMul, this.windBaseZ * windMul, this.clock * (this.isWindChaos ? 0.95 : 0.45), _wxOut);
      b.wind.x = _wxOut[3] * (this.isWindChaos ? 2.4 : 1);
      b.wind.z = _wxOut[4] * (this.isWindChaos ? 2.4 : 1);
      b.wind.phase = this.clock * 0.45;
    }

    if (st === STATE.SHOOTOUT) {
      this.stepShootout(dt);
      this.referee.update(dt);
      this.replay.record();
      return;
    }

    if (this.targetMode && st === STATE.PLAYING) {
      this.stepTargets(dt);
      this.replay.record();
      return;
    }

    if (this.freekickMode && (st === STATE.FREE_KICK || st === STATE.PLAYING)) {
      this.stepFreekickChallenge(dt);
      this.replay.record();
      return;
    }

    if (this.gkChallengeMode && st === STATE.PLAYING) {
      this.stepGkChallenge(dt);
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
      const runnerSet = sp.type === 'CORNER' && sp.t > 0.25 && sp.runners && sp.runners.length ? new Set(sp.runners) : null;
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
      p.update(dt, this);
      if (p._noTouchT > 0 || p._noTouchCd > 0 || p._noTouchBurstT > 0) {
        stepNoTouchDribble(this, p, dt);
      }
      if (p._quickStepT > 0 || p._quickStepCd > 0) {
        stepQuickStepBurst(p, dt);
      }
      if (!this.isFutsal) {
        p._cellWear = getDynamicTurfCellWear(ensureRealismState(this).turfWear, p.x, p.z);
      } else {
        p._cellWear = 0;
      }
      if (playing && !this.training) {
        const altDrain = (this.isHighAltitude && p.team.side === 1) ? 1.18 : 1;
        p.fatigue = Math.min(1, p.fatigue + fk * altDrain * (0.4 + (0.9 * p.speed) / 8) * (1.5 - p.a.resistencia / 100));
        p.minutesPlayed = Math.min(125, (p.minutesPlayed || 0) + (dt / Math.max(1, this.halfLen)) * 45);
        if (p.matchStats) p.matchStats.minutes = Math.round(p.minutesPlayed);
      }
    }
    if (this.active.length !== this.teams[0].players.length + this.teams[1].players.length) {
      this.active = [...this.teams[0].players, ...this.teams[1].players];
    }
    this.separate();
    b.update(dt, this);
    if (this.isFutsal) this.enforceFutsalArena();

    if (this.state === STATE.PLAYING) {
      resolveBallBodyDeflections(this);
      if (!this.isFutsal) tickProgressiveTurfWear(this, dt);
      applyTurfWearDeflection(b, this.currentWeather, this.turf, this.isFutsal ? null : ensureRealismState(this).turfWear, this.isFutsal);
      if (this.isFutsal) {
        // Recuperación gradual de suplentes sentados en el banquillo (cambios volantes) + IA Power-Play
        const hlNow = this.currentHalfLen ? this.currentHalfLen() : this.halfLen;
        const lateTrailing = this.half >= 2 && this.time >= hlNow * 0.70;
        for (const t of this.teams) {
          for (const bp of (t.bench || [])) {
            if (Number.isFinite(bp._restStamina)) bp._restStamina = Math.min(1, bp._restStamina + dt * 0.045);
            if (Number.isFinite(bp._restFatigue)) bp._restFatigue = Math.max(0, bp._restFatigue - dt * 0.025);
          }
          if ((!this.userTeam || t !== this.userTeam) && (!this.remoteTeam || t !== this.remoteTeam)) {
            const wantPP = lateTrailing && t.score < t.opponent.score;
            if (wantPP !== !!t.powerPlay) this.togglePowerPlay(t.side, wantPP);
          }
        }
      }
      tickInMatchInjuryRisk(this, dt);
      recordPlayerHeatmapSample(this, dt);
      if (this.combo.count > 0 && this.clock > this.combo.expiresAt) {
        this.combo = { side: -1, count: 0, lastPlayer: null, expiresAt: 0 };
      }
      this.updatePowerups(dt);
      this.updateControl();
      if (this.advantage && this.state === STATE.PLAYING) {
        this.advantage.t -= dt;
        if (b.owner && b.owner.team !== this.advantage.team) {
          this.rules.triggerAdvantageFoul(this.advantage);
        } else if (this.advantage.t <= 0) {
          this.advantage = null;
        }
      }
      if (this.state === STATE.PLAYING) this.updateAerial();
      if (this.state === STATE.PLAYING) this.rules.checkBall();
      if (this.state === STATE.PLAYING && !this.training && !this.targetMode) {
        this.time += dt;
        const epicNow = this.half >= 2 && this.minute() >= 85 && Math.abs(this.teams[0].score - this.teams[1].score) <= 1;
        if (epicNow && !this.epicTime) {
          this.epicTime = true;
          this.emit('epicTime', { active: true });
        } else if (!epicNow && this.epicTime) {
          this.epicTime = false;
        }
        const hl = this.currentHalfLen();
        const trailCorner = !!(this.setPiece && this.setPiece.type === 'CORNER' && this.setPiece.team.score < this.setPiece.team.opponent.score);
        solveInjuryTimeUrgencyArr(
          this.time, hl, this.stoppageSec,
          Math.abs(this.teams[0].score - this.teams[1].score),
          trailCorner ? 1 : 0, Math.abs(this.momentum || 0), _injOut,
        );
        this.urgencyMul = _injOut[1];
        this.gkGoUpCorner = _injOut[2] > 0.5;
        if (this.time >= hl) {
          if (!this.addedAnnounced) {
            this.addedAnnounced = true;
            this.stoppageSec = Math.max(this.stoppageSec, 1.5);
            this.addedMin = this.addedMinutes();
            this.emit('addedTime', { minutes: this.addedMin, half: this.half });
          }
          const addedEnd = hl + Math.max(1.5, _injOut[0] || this.stoppageSec);
          const lastAttack = Math.abs(b.x) > (this.isFutsal ? FUTSAL_PITCH.HL - 12 : HL - 28) || b.kickType === 'shot' || !!b.inNet || !!this.advantage;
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
        if (this.arcadeMode === 'goldengoal' && this.stateT > 3.2) {
          this.resumeAfterGoal();
        } else {
          if (this.stateT > 4.5 && !this.replayRequested) {
            this.replayRequested = true;
            this.replayRequest = { reason: 'goal' };
          }
          if (this.stateT > (this.external ? 12 : 5)) this.resumeAfterGoal();
        }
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

  getLiveMatchStats() {
    return buildLiveMatchStats(this);
  }

  getHeatmapReport() {
    return buildPlayerHeatmapReport(this);
  }

  getRealismReport() {
    return buildRealismReport(this);
  }

  getFIFA16Report() {
    return buildFIFA16Report(this);
  }

  setGameplayMode(mode) {
    this.gameplayMode = GAMEPLAY_MODES[mode] ? mode : cycleGameplayMode(this.gameplayMode);
    this.emit('tacticalCall', { kind: 'gameplayMode', mode: this.gameplayMode, label: GAMEPLAY_MODES[this.gameplayMode].label });
    return this.gameplayMode;
  }

  toggleSmartAssist() {
    this.smartAssist = !this.smartAssist;
    return this.smartAssist;
  }

  setPassAssist(mode) {
    const order = ['assisted', 'semi', 'manual'];
    const next = order.includes(mode)
      ? mode
      : order[(order.indexOf(this.passAssist) + 1) % order.length];
    this.passAssist = next;
    return next;
  }

  getNextGenReport() {
    return buildNextGenReport(this);
  }

  updateSetPiece(dt) {
    const sp = this.setPiece, b = this.ball;
    if (!sp) return;
    sp.t += dt;
    // Carrera curva realista del lanzador de penalti antes de golpear
    if (sp.type === 'PENALTY' && sp.penRunup) {
      if (!sp.penRunup.fired && this.stepPenaltyRunup(sp.penRunup, sp.taker, dt)) {
        sp.penRunup.fired = true;
        this.firePenaltyKick(sp.taker, sp.penRunup.opts);
      }
      return;
    }
    // Red de seguridad: el balón de un saque pertenece siempre al lanzador
    if (b.owner !== sp.taker && sp.taker.state === 'free') {
      b.owner = sp.taker;
      b.vx = 0; b.vy = 0; b.vz = 0;
      if (sp.type !== 'THROW_IN') { b.x = sp.bx; b.z = sp.bz; b.y = 0.11; b.held = false; } else b.held = true;
    }
    // Micro-oscilación realista ("settle") del balón parado al tocar el césped tras colocarlo
    if (sp.type === 'FREE_KICK' || sp.type === 'PENALTY' || sp.type === 'CORNER') {
      if (sp.t < 0.65) {
        const settleAmp = 0.042 * Math.exp(-sp.t * 5.2);
        b.y = 0.11 + Math.abs(Math.sin(sp.t * 18)) * settleAmp;
        b.spinY = Math.sin(sp.t * 11) * 0.08 * Math.exp(-sp.t * 4.5);
        b.wy = b.spinY * 14.0;
      } else if (b.owner === sp.taker) {
        b.y = 0.11;
        b.spinY = 0;
        b.wy = 0;
      }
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
    const userTakes =
      (this.userTeam === sp.team && this.user && sp.taker === this.controlled) ||
      (this.remoteTeam === sp.team && this.remoteUser && sp.taker === this.remoteControlled);
    const limit = userTakes ? (sp.type === 'PENALTY' ? 12 : 9) : sp.delay;
    if (sp.t >= limit && sp.taker.state === 'free' && (!sp.tried || sp.t - sp.tried > 0.25)) {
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
      if (!p || p.sentOff) { arr[k + 6] = -1; continue; }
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
      const varCode = p.feintT > 0 ? (p.skillVar & 7) : ((p.animVar || 0) & 7);
      const flags = (p.shielding ? 100 : 0) + (tired ? 200 : 0) + (gkReady ? 400 : 0) +
        (captain ? 800 : 0) + (dribbling ? 1600 : 0) + (p.trapT > 0 ? 3200 : 0) +
        (p.agile ? 6400 : 0) + (p.knockOnT > 0 ? 12800 : 0) + (p.softTouchT > 0 ? 25600 : 0) +
        (p.ai.wall ? 51200 : 0) + (varCode * 102400);
      arr[k + 8] = clamp(p.aux, -2, 7) + 2 + holds * 10 + flags;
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
      if (!s.own && s.scorer) add(s.scorer, 6);
      if (!s.own && s.assister) add(s.assister, 3.5);
    }
    const [h, a] = this.teams;
    const winSide = h.score > a.score ? 0 : a.score > h.score ? 1 : -1;
    for (const p of this.roster) {
      if (p.sentOff) continue;
      const ms = p.matchStats || {};
      const rating = Number.isFinite(p.matchRating) ? p.matchRating : 6.0;
      let pts = (rating - 5.5) * 4.2 + (p.data.ovr - 70) * 0.08 + (p.dist || 0) * 0.001;
      pts += (ms.tackles || 0) * 0.8 + (ms.saves || 0) * 1.15 + (ms.passesOk || 0) * 0.08;
      if (p.team.side === winSide) pts += 2.2;
      if (p.isGK && p.team.opponent.score === 0) pts += 4 + (ms.saves || 0) * 0.9;
      add(p, pts);
    }
    let best = this.roster[0], bs = -1e9;
    for (const [p, sc] of scores.entries()) {
      if (sc > bs) { bs = sc; best = p; }
    }
    if (!best) return null;
    const goals = this.scorers.filter((s) => !s.own && s.scorer === best).length;
    const assists = this.scorers.filter((s) => !s.own && s.assister === best).length;
    const ms = best.matchStats || {};
    return {
      name: best.data.name,
      short: best.data.short,
      number: best.data.number,
      team: best.team.short,
      ovr: best.data.ovr,
      rating: Number.isFinite(best.matchRating) ? Number(best.matchRating.toFixed(1)) : 6.0,
      goals,
      assists,
      saves: ms.saves || 0,
      tackles: ms.tackles || 0,
    };
  }

  /** Premios locos pospartido calculados desde las estadísticas reales de cancha. */
  computeMatchAwards() {
    const active = this.roster.filter((p) => !p.sentOff);
    if (!active.length) return [];
    const pick = (fn) => active.reduce((a, b) => (fn(b) > fn(a) ? b : a), active[0]);
    const runner = pick((p) => p.dist || 0);
    const sniper = pick((p) => p.matchStats?.maxShotKmh || 0);
    const dribbler = pick((p) => p.matchStats?.skills || 0);
    const wall = pick((p) => (p.matchStats?.saves || 0) * 3 + (p.matchStats?.tackles || 0));
    const awards = [
      { id: 'runner', icon: '🏃', title: 'CORRECAMINOS', player: runner.data.short, team: runner.team.short, stat: `${Math.round(runner.dist || 0)} m` },
      { id: 'sniper', icon: '🔫', title: 'FRANCOTIRADOR', player: sniper.data.short, team: sniper.team.short, stat: `${Math.round(sniper.matchStats?.maxShotKmh || 72)} km/h` },
    ];
    if ((dribbler.matchStats?.skills || 0) > 0) {
      awards.push({ id: 'dribbler', icon: '🎩', title: 'MAGO DEL REGATE', player: dribbler.data.short, team: dribbler.team.short, stat: `${dribbler.matchStats.skills} regates` });
    } else {
      const passer = pick((p) => p.matchStats?.passesOk || 0);
      awards.push({ id: 'passer', icon: '🎯', title: 'ARQUITECTO DEL PASE', player: passer.data.short, team: passer.team.short, stat: `${passer.matchStats?.passesOk || 0} pases` });
    }
    awards.push({
      id: 'wall',
      icon: '🛡️',
      title: 'MURO DE ACERO',
      player: wall.data.short,
      team: wall.team.short,
      stat: wall.isGK ? `${wall.matchStats?.saves || 0} atajadas` : `${wall.matchStats?.tackles || 0} robos`,
    });
    return awards;
  }

  /** Contención física del pabellón de Fútbol Sala: límites de jugadores, rebote en vallas, postes y goles indoor. */
  enforceFutsalArena() {
    const F = FUTSAL_PITCH;
    const R = BALL.R * (this.ball.radiusScale || 1);
    const b = this.ball;
    const maxPX = F.HL - 0.45, maxPZ = F.HW - 0.45;
    for (const p of this.active) {
      if (p.sentOff) continue;
      if (p.x > maxPX) { p.x = maxPX; if (p.vx > 0) p.vx *= -0.2; }
      else if (p.x < -maxPX) { p.x = -maxPX; if (p.vx < 0) p.vx *= -0.2; }
      if (p.z > maxPZ) { p.z = maxPZ; if (p.vz > 0) p.vz *= -0.2; }
      else if (p.z < -maxPZ) { p.z = -maxPZ; if (p.vz < 0) p.vz *= -0.2; }
    }
    if (b.owner || b.held || b.frozen) return;

    // Rebote en vallas laterales (siempre dentro de la cancha en fútbol sala)
    const wallZ = F.HW - R;
    if (Math.abs(b.z) > wallZ) {
      const sgn = Math.sign(b.z);
      b.z = sgn * wallZ;
      if (b.vz * sgn > 0) {
        const imp = Math.abs(b.vz);
        b.vz = -b.vz * 0.78;
        b.vx *= 0.94;
        if (imp > 2.4) this.emit('bounce', { v: imp * 0.7, x: b.x, z: b.z });
      }
    }

    // Fondos: portería de fútbol sala vs vallas de rebote laterales
    const goalLineX = F.HL;
    if (Math.abs(b.x) > goalLineX - R) {
      const sgn = Math.sign(b.x);
      const inMouthZ = Math.abs(b.z) < F.GOAL_HW - R * 0.4;
      const underBar = b.y < F.GOAL_H - R * 0.4;
      if (inMouthZ && underBar) {
        if (Math.abs(b.x) > goalLineX + R * 0.35 && this.state === STATE.PLAYING && !b.inNet) {
          b.inNet = sgn;
          const scoring = this.teams[0].dir === sgn ? this.teams[0] : this.teams[1];
          this.emit('net', { speed: b.speed });
          this.goal(scoring);
        }
        const backX = goalLineX + F.GOAL_D - R;
        if (Math.abs(b.x) > backX) {
          b.x = sgn * backX;
          if (b.vx * sgn > 0) b.vx *= -0.22;
        }
        if (b.y > F.GOAL_H - R) { b.y = F.GOAL_H - R; if (b.vy > 0) b.vy *= -0.3; }
      } else if (Math.abs(b.z) < F.GOAL_HW + 0.14 && b.y < F.GOAL_H + 0.14 && b.vx * sgn > 0) {
        b.x = sgn * (goalLineX - R);
        const sp = b.speed;
        const bar = Math.abs(b.z) < F.GOAL_HW - 0.14;
        b.vx = -b.vx * 0.68;
        if (bar) b.vy = Math.abs(b.vy) * 0.45 + 1.2;
        else b.vz += Math.sign(b.z) * Math.max(1.2, sp * 0.25);
        this.emit('post', { speed: sp, bar });
      } else {
        b.x = sgn * (goalLineX - R);
        if (b.vx * sgn > 0) {
          const imp = Math.abs(b.vx);
          b.vx = -b.vx * 0.76;
          b.vz *= 0.93;
          if (imp > 2.4) this.emit('bounce', { v: imp * 0.7, x: b.x, z: b.z });
        }
      }
    }
    // Chaflán suave en las cuatro esquinas para que el balón salga jugable hacia el centro
    const cornerZoneX = F.HL - 1.35, cornerZoneZ = F.HW - 1.35;
    if (Math.abs(b.x) > cornerZoneX && Math.abs(b.z) > cornerZoneZ) {
      const sx = Math.sign(b.x), sz = Math.sign(b.z);
      const excess = (Math.abs(b.x) - cornerZoneX) + (Math.abs(b.z) - cornerZoneZ);
      if (excess > 0.65) {
        b.x -= sx * (excess - 0.65) * 0.5;
        b.z -= sz * (excess - 0.65) * 0.5;
        const vn = b.vx * sx + b.vz * sz;
        if (vn > 0) {
          b.vx -= sx * vn * 1.15;
          b.vz -= sz * vn * 1.15;
        } else if (b.speed < 1.6) {
          b.vx -= sx * 1.2;
          b.vz -= sz * 1.2;
        }
      }
    }
    if (b.y > 14.2) {
      b.y = 14.2;
      if (b.vy > 0) b.vy *= -0.5;
    }
  }
}
