// Orquestador: une menús, partido, vista 3D, sonido, repeticiones interactivas,
// torneo, logros, controles táctiles/mando, multijugador (local 2J y online WS) y guardado.

import { PITCH, SIM_DT, STATE, QUALITY_PRESETS, detectRecommendedQuality } from './Config.js';
import { clamp } from './MathUtils.js';
import { Input, P2_KEYMAP } from './Input.js';
import { SaveSystem } from './SaveSystem.js';
import { getTeam, TEAMS, syncCustomClub } from '../data/TeamsData.js';
import { MENTALITIES, tacticsFromStyle } from '../match/Tactics.js';
import { Match } from '../match/Match.js';
import { UserControl } from '../match/UserControl.js';
import { findPassTarget } from '../match/Actions.js';
import { FRAME_SIZE } from '../match/Replay.js';
import { Renderer } from '../render/GL.js';
import { CAMERA_STYLES, REPLAY_ANGLES } from '../render/Camera.js';
import { selectReplayAngles } from '../render/BroadcastCam.js';
import { MatchView, viewSetup } from '../render/MatchView.js';
import { MenuScene, menuSetup } from '../render/MenuScene.js';
import { AudioEngine } from '../audio/Audio.js';
import { UI } from '../ui/UI.js';
import { HUD, ONLINE_EMOTES } from '../ui/HUD.js';
import { Network } from './Network.js';
import { recordPlayedMatch } from './Career.js';
import { loadPlayerCareer, savePlayerCareer, advanceCareerWeek } from '../career/CareerSave.js';
import { evaluateMatchPerformance, resolveMatchObjective } from '../career/ProgressionSystem.js';
import { advanceScoutingReveal } from '../career/PlayerCreator.js';
import { recordMatchNarrative } from '../career/NarrativeSystem.js';
import { updateEcosystemAfterMatch } from '../career/LeagueEcosystem.js';
import { updateLongTermGoals } from '../career/CareerGoals.js';
import {
  ensureMetaState, getBallDef, getShopTheme, getSkillBonuses,
  applyMatchProgression, getArcadeMode, recordGoalHallOfFame,
} from './Progression.js';

const AUTO_ORDER = ['ultrabaja', 'baja', 'media', 'alta'];

const REPLAY_SPEEDS = [0.35, 0.75, 1.0];
const REPLAY_ANGLE_NAMES = {
  tvzoom: 'TV ZOOM',
  behind: 'PORTERÍA',
  lateral: 'LATERAL',
  close: 'PRIMER PLANO',
};

export class Game {
  constructor(els) {
    this.els = els;
    this.canvas = els.canvas;
    this.save = new SaveSystem();
    const s = this.save.settings;
    this.input = new Input(s.controls || {}, {
      gamepadPreset: s.gamepadPreset,
      gamepadBindings: s.gamepadControls,
      gamepadDpadMove: s.gamepadDpadMove,
    });
    this.input2 = null;
    this.audio = new AudioEngine();
    const lowCpu = typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 4) <= 2;
    this.renderer = new Renderer(this.canvas, { shadowSize: 1024, antialias: !lowCpu, lowPower: lowCpu });
    this.autoTier = detectRecommendedQuality(this.renderer.gl);
    this.fpsSamples = 0;
    this.fpsAcc = 0;
    this.fpsValue = 60;
    this.goodT = 0;
    this.ui = new UI(els.ui, this);
    this.hud = new HUD(els.hud);
    this.network = new Network(this);
    this.networkMode = null; // 'host' | 'guest' | null
    this.local2p = false;
    this.onlineMeta = null;
    this.onlineSnapAt = 0;
    this.onlineLastSeq = 0;
    this.onlineSnaps = [];
    this.onlineClockOffset = null;
    this.onlineInterpDelay = 22;
    this.onlineJitter = 0;
    this.onlineMvp = null;
    this.mode = 'splash';
    this.match = null;
    this.view = null;
    this.menuScene = null;
    this.user = null;
    this.user2 = null;
    this.paused = false;
    this.replay = null;
    this.acc = 0;
    this.last = 0;
    this.frameMs = 1000 / (this.save.settings.fps || 60);
    this.time = 0;
    this.resumedAt = 0;
    this.timers = [];
    this.lastCfg = null;
    this.crowdT = 0;
    this.introT = 0;
    this.trailGoldT = 0;
    this.onlineSpray = null;
    this.halftimeBehind = false;
    this.replayAngleIdx = 0;
    this.replaySpeedIdx = Math.max(0, REPLAY_SPEEDS.indexOf(Number(this.save.settings.replaySpeed) || 0.75));
    this.lastMatchSummary = null;
    this.activePlayerCareer = null;
    this.lastPlayerCareerNote = '';
    this._lastVoiceAt = 0;
    this.goalSlowMoT = 0;
    syncCustomClub(this.save.data.customClub);
    ensureMetaState(this.save);
    this.input.onAction((a, e) => this.onAction(a, e));
    this.hud.bindControls({
      input: this.input,
      onEmote: (idx) => this.sendEmote(idx),
      onReplayAngle: () => this.cycleReplayAngle(),
      onReplaySpeed: () => this.cycleReplaySpeed(),
      onReplaySkip: () => { if (this.replay) this.endReplay(); },
      onTrainingDrill: (drill) => this.setTrainingDrill(drill),
      onCelebPick: (idx) => this.setInteractiveCelebration(idx),
      onUltimate: () => this.triggerUltimate(),
      onCoach: (kind) => this.coachAction(kind),
    });
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'match' && !this.paused && !this.networkMode && this.match && this.match.state !== STATE.FULL_TIME) this.pause();
    });
    const unlock = () => this.audio.init();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'match' || this.paused || this.ui.visible || this.replay) return;
      if (this.match && this.match.state === STATE.GOAL && !this.networkMode) {
        const m = /^Digit([1-6])$/.exec(e.code);
        if (m) this.setInteractiveCelebration(Number(m[1]) - 1);
      }
    });

    this.network.onMessage((msg) => {
      if ((msg.type === 'room:closed' || msg.type === 'network:disconnected') && this.mode === 'match') {
        this.quitToMenu(msg.reason || 'Se perdió la conexión con la sala.');
      } else if (msg.type === 'room:peer_left' && this.mode === 'match') {
        this.hud.banner('RIVAL DESCONECTADO', 'La IA continúa en su lugar', 3.5, 'alert');
      } else if (msg.type === 'room:returned_lobby') {
        this.cleanupMatchOnly();
        this.mode = 'menu';
        this.buildMenuScene();
        this.ui.multiplayerLobby();
      } else if (msg.type === 'match:emote' && this.mode === 'match') {
        const text = ONLINE_EMOTES[msg.emoteId];
        if (text) this.hud.emotePop(msg.fromName || 'RIVAL', text);
      }
    });
  }

  boot() {
    this.applySettings();
    this.buildMenuScene();
    this.hud.setVisible(false);
    this.mode = 'menu';
    this.ui.main();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  get quality() {
    const q = this.save.settings.quality;
    if (q === 'auto') return QUALITY_PRESETS[this.autoTier] || QUALITY_PRESETS.media;
    return QUALITY_PRESETS[q] || QUALITY_PRESETS.media;
  }

  isTouchControlsOn() {
    const pref = this.save.settings.touchControls || 'auto';
    if (pref === 'on') return true;
    if (pref === 'off') return false;
    return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  }

  resize() {
    const q = this.quality;
    const device = Math.min(window.devicePixelRatio || 1, 2);
    const dpr = q.dpr < 1 ? Math.min(device, 1) * q.dpr : Math.min(device, q.dpr);
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.resize(w, h, dpr);
  }

  applySettings() {
    const s = this.save.settings;
    const fps = [30, 45, 60].includes(Number(s.fps)) ? Number(s.fps) : 60;
    this.frameMs = 1000 / fps;
    this.input.setGamepadConfig({
      preset: s.gamepadPreset,
      bindings: s.gamepadControls || {},
      dpadMove: !!s.gamepadDpadMove,
    });
    this.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx, crowd: s.crowd });
    this.hud.showRadar = !!s.radar;
    const spIdx = REPLAY_SPEEDS.indexOf(Number(s.replaySpeed));
    if (spIdx >= 0) this.replaySpeedIdx = spIdx;
    if (this.view && this.mode === 'match') {
      this.view.director.setStyle(s.camera);
      this.syncCameraBasis();
    }
    const q = this.quality;
    if (this.renderer.shadowSize !== q.shadows) this.renderer.setShadowSize(q.shadows);
    if (typeof this.renderer.setShadowTaps === 'function') this.renderer.setShadowTaps(q.shadowTaps || 5);
    if (typeof this.renderer.setShadowSkip === 'function') this.renderer.setShadowSkip(q.shadowSkip || 1);
    if (this.view) {
      this.view.qPreset = q;
      this.view.animDetail = q.animDetail;
      this.view.clothEnabled = q.cloth;
    }
    if (this.hud && this.hud.el && this.hud.el.fpsPill) {
      this.hud.el.fpsPill.hidden = !s.showFps;
    }
    this.resize();
  }

  toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else {
        const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) { /* no disponible en este visor */ }
  }

  later(sec, fn) {
    const id = setTimeout(() => { this.timers = this.timers.filter((t) => t !== id); fn(); }, sec * 1000);
    this.timers.push(id);
  }

  clearTimers() {
    this.timers.forEach(clearTimeout);
    this.timers = [];
  }

  cut() {
    const f = this.els.fade;
    f.classList.remove('cut');
    void f.offsetWidth;
    f.classList.add('cut');
  }

  unlockAch(id) {
    const def = this.save.unlockAchievement(id);
    if (def) {
      this.audio.trophyFanfare();
      this.hud.banner('¡LOGRO DESBLOQUEADO!', def.name, 3.2, 'yellow');
    }
  }

  disposeInput2() {
    if (this.input2) {
      this.input2.dispose();
      this.input2 = null;
    }
    this.user2 = null;
  }

  cleanupMatchOnly() {
    this.clearTimers();
    this.audio.crowdStop();
    this.match = null;
    this.user = null;
    this.user2 = null;
    this.replay = null;
    this.paused = false;
    this.onlineMeta = null;
    this.onlineMvp = null;
    this.onlineLastSeq = 0;
    this.onlineSnaps = [];
    this.onlineClockOffset = null;
    this.onlineInterpDelay = 22;
    this.onlineJitter = 0;
    this.trailGoldT = 0;
    this.goalSlowMoT = 0;
    this.onlineSpray = null;
    this.halftimeBehind = false;
    this.disposeInput2();
    this.input.setSplitMode(false);
    this.input.enabled = true;
    this.hud.setVisible(false);
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
    } catch { /* noop */ }
  }

  setInteractiveCelebration(idx) {
    if (this.mode !== 'match' || !this.match || this.networkMode) return;
    this.match.setInteractiveCelebration(idx);
  }

  speakCommentary(text, kind = '', forceVoice = false) {
    if (!text) return;
    if (this.hud && this.mode === 'match') this.hud.comment(text, kind);
    if (!this.save.settings.voiceCommentary) return;
    try {
      if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return;
      const now = performance.now();
      if (!forceVoice && now - this._lastVoiceAt < 3800) return;
      this._lastVoiceAt = now;
      if (forceVoice) window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
      const esVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('es'));
      if (esVoice) u.voice = esVoice;
      u.lang = (esVoice && esVoice.lang) || 'es-ES';
      u.rate = 1.12;
      u.pitch = 1.02;
      u.volume = Math.min(1, Math.max(0.1, this.save.settings.master ?? 0.8));
      window.speechSynthesis.speak(u);
    } catch { /* síntesis no disponible */ }
  }

  // ----------------------------------------------------------------- Menú
  buildMenuScene() {
    const last = this.save.data.last;
    const home = getTeam(last.home), away = getTeam(last.away);
    this.renderer.releaseAll();
    this.view = new MatchView(this.renderer, menuSetup(home, away, true, this.quality));
    this.view.director.setMode('menu');
    this.menuScene = new MenuScene();
    this.view.excite(0.03, 0.03);
  }

  enterMenu() {
    this.audio.init();
    this.audio.ui('ok');
    this.mode = 'menu';
    this.ui.main();
  }

  quitToMenu(notice) {
    this.cleanupMatchOnly();
    this.network.close();
    this.networkMode = null;
    this.local2p = false;
    this.mode = 'menu';
    this.buildMenuScene();
    this.cut();
    this.ui.main(notice);
  }

  // -------------------------------------------------------------- Partido Local
  startMatch(cfg) {
    this.clearTimers();
    this.lastCfg = cfg;
    this.lastMatchSummary = null;
    this.networkMode = null;
    this.local2p = !!cfg.local2p;
    this.onlineMeta = null;
    this.onlineMvp = null;
    this.trailGoldT = 0;
    this.goalSlowMoT = 0;
    this.halftimeBehind = false;
    this.disposeInput2();
    this.renderer.releaseAll();

    syncCustomClub(this.save.data.customClub);
    const meta = ensureMetaState(this.save);
    const hasHuman = !this.local2p && cfg.userSide !== null && cfg.userSide !== undefined;
    const skillBonuses = hasHuman ? getSkillBonuses(this.save) : null;
    const userKitOverride = (hasHuman && !cfg.career && !cfg.tournament)
      ? (getShopTheme(meta.equippedTheme)?.override || null)
      : null;

    this.input.setSplitMode(this.local2p);
    const baseCfg = {
      ...cfg,
      ballStyle: cfg.ballStyle || meta.equippedBall || 'clasico',
      arcadeMode: cfg.arcadeMode || 'classic',
      mutators: cfg.mutators || {},
      skillBonuses,
      userKitOverride,
      external: true,
    };
    const matchCfg = this.local2p
      ? { ...baseCfg, userSide: 0, remoteSide: 1 }
      : baseCfg;

    const match = new Match(matchCfg);
    this.match = match;
    this.user = null;
    this.user2 = null;

    if (match.userTeam) {
      this.user = new UserControl(match, this.input, match.userTeam.side);
      match.user = this.user;
    }
    if (this.local2p && match.remoteTeam) {
      this.input2 = new Input({}, {
        keymap: P2_KEYMAP,
        mouse: false,
        padIndex: 1,
        gamepadPreset: this.save.settings.gamepadPreset || 'alternativo',
      });
      this.user2 = new UserControl(match, this.input2, 1);
      match.remoteUser = this.user2;
    }

    this.view = new MatchView(this.renderer, viewSetup(match, match.currentWeather || cfg.stadiumWeather || (cfg.night ? 'noche' : 'soleado'), this.quality));
    this.view.director.setStyle(cfg.playerCareerMode ? 'pro' : this.save.settings.camera);
    this.view.capture(match);
    this.view.director.setMode('intro');
    this.menuScene = null;
    this.bindMatch(match);
    this.hud.setMatch(match);
    this.hud.setVisible(true);
    this.ui.hide();
    this.mode = 'match';
    this.paused = false;
    this.replay = null;
    this.acc = 0;
    this.introT = 0;
    this.input.reset();
    this.input.enabled = true;
    if (this.input2) { this.input2.reset(); this.input2.enabled = true; }
    this.audio.music(null);
    this.audio.crowdStart();
    this.audio.crowdSet(0.4);
    this.updateScoreboard();
    if (cfg.playerCareerMode && match.subEntry) {
      const se = match.subEntry;
      const objLbl = se.objective?.label || 'Marca o asiste';
      this.later(1.2, () => {
        if (this.match === match) {
          this.hud.banner(`SUPLENTE · MIN ${se.entryMinute}'`, `Entras con ${se.scoreFor}-${se.scoreAgainst} · 🎯 ${objLbl}`, 4.6);
        }
      });
    } else if (cfg.playerCareerMode) {
      this.later(1.2, () => {
        if (this.match === match) {
          this.hud.banner('CARRERA DE JUGADOR', 'Solo controlas a tu futbolista · Pide pase con Pase/Hueco', 3.4);
        }
      });
    } else if (cfg.isFutsal) {
      this.later(1.0, () => {
        if (this.match === match) {
          this.hud.banner('FÚTBOL SALA SUDAMÉRICA', '5v5 · Baby Fútbol · Puro Regate · Rebote en vallas', 3.6);
        }
      });
    }
    this.cut();
    const [h, a] = match.teams;
    const arcadeDef = getArcadeMode(match.arcadeMode);
    const sub = cfg.startMode === 'shootout'
      ? 'TANDA DE PENALTIS · ENTER o ESPACIO para empezar'
      : cfg.startMode === 'targets'
        ? 'TIRO AL BLANCO · 10 RONDAS · ENTER o ESPACIO para empezar'
        : cfg.startMode === 'freekick_challenge'
          ? 'MAESTRO DE FALTAS · 8 TIROS LIBRES · ENTER o ESPACIO para empezar'
          : cfg.startMode === 'gk_challenge'
            ? 'PORTERO HEROICO · 8 ATAJADAS · ENTER o ESPACIO para empezar'
            : cfg.startMode === 'training'
              ? 'ENTRENAMIENTO · ENTER o ESPACIO para empezar'
              : cfg.dailyChallenge
                ? `DESAFÍO DEL DÍA: ${cfg.dailyChallenge.title.toUpperCase()} · ENTER para empezar`
                : (cfg.playerCareerMode && match.subEntry)
                  ? `INGRESO MIN ${match.subEntry.entryMinute}' (${match.subEntry.scoreFor}-${match.subEntry.scoreAgainst}) · ${match.subEntry.objective?.label || 'Marca o asiste'} · ENTER para entrar`
                  : this.local2p
                    ? 'J1 (LOCAL) vs J2 (VISITANTE) · ENTER para empezar'
                    : match.arcadeMode !== 'classic'
                      ? `${arcadeDef.name} · ENTER o ESPACIO para empezar`
                      : 'ENTER o ESPACIO para empezar';
    this.hud.banner(`${h.name}  ·  ${a.name}`, sub, 5.5, 'intro');
  }

  // -------------------------------------------------------------- Partido Online (WS)
  startOnlineMatch(cfg) {
    this.clearTimers();
    this.lastMatchSummary = null;
    this.disposeInput2();
    this.input.setSplitMode(false);
    this.local2p = false;
    this.networkMode = this.network.role || 'host';
    this.onlineMvp = null;
    this.trailGoldT = 0;
    this.onlineSpray = null;
    this.halftimeBehind = false;
    this.onlineMeta = { ch0: null, ch1: null, pt0: -1, pt1: -1 };
    this.renderer.releaseAll();

    const isFutsal = !!cfg.isFutsal || cfg.mode === 'futsal';
    const home = TEAMS.find((t) => t.id === cfg.homeId) || TEAMS[0];
    const away = TEAMS.find((t) => t.id === cfg.awayId) || TEAMS[1];
    const homeTactics = cfg.homeTactics || (isFutsal ? { formation: '1-2-1', mentality: 1, pressing: 0.72, tempo: 0.85, width: 0.55 } : tacticsFromStyle(home.style));
    const awayTactics = cfg.awayTactics || (isFutsal ? { formation: '1-2-1', mentality: 1, pressing: 0.70, tempo: 0.82, width: 0.55 } : tacticsFromStyle(away.style));

    this.lastCfg = {
      home,
      away,
      homeTactics,
      awayTactics,
      homeKit: cfg.homeKit,
      awayKit: cfg.awayKit,
      difficulty: cfg.difficulty,
      halfMinutes: cfg.halfMinutes,
      stadiumWeather: isFutsal ? 'noche' : cfg.stadiumWeather,
      turfCondition: isFutsal ? 'normal' : (cfg.turfCondition || 'auto'),
      tiebreaker: cfg.tiebreaker || (isFutsal ? 'penalties' : 'none'),
      isFutsal,
      arcadeMode: isFutsal ? 'futsal' : 'classic',
      userSide: this.networkMode === 'guest' ? 1 : 0,
      networkRole: this.networkMode,
    };

    const match = new Match({
      home,
      away,
      homeTactics,
      awayTactics,
      homeKit: cfg.homeKit || 'home',
      awayKit: cfg.awayKit === 'auto' ? undefined : cfg.awayKit,
      difficulty: cfg.difficulty || 'normal',
      halfMinutes: cfg.halfMinutes || 3,
      stadiumWeather: isFutsal ? 'noche' : (cfg.stadiumWeather || 'noche'),
      turfCondition: isFutsal ? 'normal' : (cfg.turfCondition || 'auto'),
      tiebreaker: cfg.tiebreaker || (isFutsal ? 'penalties' : 'none'),
      isFutsal,
      arcadeMode: isFutsal ? 'futsal' : 'classic',
      userSide: 0,
      remoteSide: cfg.hasGuest ? 1 : null,
      seed: cfg.seed,
      external: true,
    });

    this.match = match;
    this.user = null;
    this.user2 = null;
    this.view = new MatchView(this.renderer, viewSetup(match, isFutsal ? 'noche' : (cfg.stadiumWeather || 'noche'), this.quality));
    this.view.director.setStyle(this.save.settings.camera);
    this.view.capture(match);
    this.view.director.setMode('intro');
    this.menuScene = null;
    this.hud.setMatch(match);
    this.hud.setVisible(true);
    this.ui.hide();
    this.mode = 'match';
    this.paused = false;
    this.replay = null;
    this.acc = 0;
    this.introT = 0;
    this.onlineSnapAt = performance.now();
    this.onlineLastSeq = 0;
    this.onlineSnaps = [];
    this.onlineClockOffset = null;
    this.onlineInterpDelay = 22;
    this.onlineJitter = 0;
    this.input.reset();
    this.input.enabled = true;
    this.audio.music(null);
    this.audio.crowdStart();
    this.audio.crowdSet(0.4);
    this.updateScoreboard();
    this.cut();
    const roleLabel = this.networkMode === 'host' ? 'LOCAL (ANFITRIÓN)' : 'VISITANTE (INVITADO)';
    const modeLabel = isFutsal ? 'FÚTBOL SALA ONLINE · 5v5' : 'MULTIJUGADOR ONLINE · 11v11';
    this.hud.banner(`${home.name}  ·  ${away.name}`, `${modeLabel} · Juegas como ${roleLabel}`, 5.5, 'intro');
  }

  applyOnlineSnapshot(s) {
    const m = this.match, view = this.view;
    if (!m || !view || this.mode !== 'match') return;
    if (s.seq && s.seq <= this.onlineLastSeq) return;
    if (s.seq) this.onlineLastSeq = s.seq;

    const prevState = m.state;
    m.clock = s.clock;
    m.time = s.time;
    m.half = s.half;
    if (s.addedMin) m.addedMin = s.addedMin;
    m.state = s.state;
    m.stateT = s.stateT || 0;
    m.momentum = s.momentum ?? m.momentum;
    m.advantage = s.adv ? { team: m.teams[0] } : null;
    m.teams[0].score = s.score[0];
    m.teams[1].score = s.score[1];
    if (s.stats) {
      Object.assign(m.teams[0].stats, s.stats[0]);
      Object.assign(m.teams[1].stats, s.stats[1]);
    }
    if (Array.isArray(s.scorers)) {
      m.scorers = s.scorers.map((item) => ({
        team: m.teams[item.side],
        scorer: { data: { short: item.short } },
        minute: item.minute,
        own: item.own,
      }));
    }
    if (s.shootout) {
      m.shootout = {
        ...s.shootout,
        taker: s.shootout.takerShort ? { data: { short: s.shootout.takerShort } } : null,
      };
    } else if (s.state !== STATE.SHOOTOUT) {
      m.shootout = null;
    }
    m.controlled = s.c0 >= 0 ? m.roster[s.c0] : null;
    m.remoteControlled = s.c1 >= 0 ? m.roster[s.c1] : null;
    m.ball.owner = s.bo >= 0 ? m.roster[s.bo] : null;
    m.ball.held = !!s.bh;
    m.celebHero = s.hero >= 0 ? m.roster[s.hero] : null;
    if (Array.isArray(s.pf) && s.pf.length >= 2) {
      m.teams[0].stats.periodFouls = s.pf[0];
      m.teams[1].stats.periodFouls = s.pf[1];
    }
    m.setPiece = s.sp ? {
      type: s.sp.type,
      team: m.teams[s.sp.side],
      taker: s.sp.taker >= 0 ? m.roster[s.sp.taker] : null,
      intro: !!s.sp.intro,
      direct: !!s.sp.direct,
      doublePenalty: !!s.sp.doublePenalty,
      bx: s.sp.bx,
      bz: s.sp.bz,
    } : null;
    if (s.state === STATE.PLAYING && (view.director.mode === 'freekick' || view.director.mode === 'corner')) {
      view.director.setMode('tv', {}, false);
    }

    this.onlineMeta = {
      ch0: s.ch0,
      ch1: s.ch1,
      pt0: s.pt0 ?? -1,
      pt1: s.pt1 ?? -1,
    };

    if (Array.isArray(s.frame)) {
      const now = performance.now();
      const stMs = Number.isFinite(s.stMs) ? s.stMs : Math.round((s.clock || 0) * 1000);
      const rawOffset = now - stMs;
      if (this.onlineClockOffset === null || Math.abs(rawOffset - this.onlineClockOffset) > 160) {
        this.onlineClockOffset = rawOffset;
        this.onlineJitter = 0;
      } else {
        const err = Math.abs(rawOffset - this.onlineClockOffset);
        this.onlineJitter = this.onlineJitter * 0.85 + err * 0.15;
        // Sigue suavemente la deriva de reloj o picos mínimos de llegada sin saltar
        this.onlineClockOffset += (rawOffset - this.onlineClockOffset) * (rawOffset < this.onlineClockOffset ? 0.25 : 0.06);
      }
      this.onlineInterpDelay = Math.max(18, Math.min(68, 18 + this.onlineJitter * 1.4));
      this.onlineSnaps.push({ seq: s.seq || 0, stMs, frame: s.frame });
      if (this.onlineSnaps.length > 14) this.onlineSnaps.splice(0, this.onlineSnaps.length - 14);
      if (this.onlineSnaps.length === 1) view.pushFrame(s.frame);

      m.ball.x = s.frame[0]; m.ball.y = s.frame[1]; m.ball.z = s.frame[2];
      const rep = m.replay;
      const repSteps = Math.max(1, Math.min(3, s.stepped || 1));
      for (let dup = 0; dup < repSteps; dup++) {
        rep.buf.set(s.frame, rep.head * FRAME_SIZE);
        rep.head = (rep.head + 1) % rep.cap;
        if (rep.count < rep.cap) rep.count++;
      }
      this.onlineSnapAt = now;
    }

    if (prevState === STATE.INTRO && s.state !== STATE.INTRO) {
      this.hud.el.banner.hidden = true;
      this.cut();
      view.director.setMode(s.state === STATE.SHOOTOUT ? 'penalty' : 'tv', s.state === STATE.SHOOTOUT ? { side: 1 } : {}, true);
    }

    if (this.replay && s.state !== STATE.GOAL && s.state !== STATE.BALL_OUT) {
      this.endReplay();
    }

    if (this.ui.visible && this.ui.screen === 'half' && s.state !== STATE.HALF_TIME) {
      this.ui.hide();
      this.hud.setVisible(true);
      this.audio.music(null);
    }

    if (Array.isArray(s.events)) {
      for (const ev of s.events) this.handleOnlineEvent(ev.type, ev.data);
    }
  }

  handleOnlineEvent(type, d) {
    const m = this.match, a = this.audio, hud = this.hud;
    if (!m) return;
    switch (type) {
      case 'kick':
        a.kick(d.speed / 28, d.type === 'pass' || d.type === 'throw', { type: d.type, kind: d.kind, spin: d.spin });
        if (d.perfect) { a.perfectShot(); this.unlockAch('perfect_shot'); }
        break;
      case 'feint':
        a.feint(d.kind, d.aerial);
        if (d.futsal && d.player && this.view && this.view.spawnSparkFlare) {
          this.view.spawnSparkFlare(d.player.x, 0.25, d.player.z, 1.5, [1.0, 0.84, 0.22]);
        }
        if ((d.fromUser || (d.futsal && d.label && d.label.includes('CAÑO'))) && d.label) {
          hud.toast(`⚡ ${d.label.toUpperCase()}`, d.label.includes('CAÑO') ? 'adv' : 'tac', 1.45);
        }
        break;
      case 'bounce':
        a.bounce(d.v);
        this.view.triggerBounce(d.x ?? m.ball.x, d.z ?? m.ball.z, d.v);
        break;
      case 'netImpact':
        this.view.triggerNetImpact(d.x, d.y, d.z, d.vx, d.vy, d.vz);
        if (this.view.spawnNetRippleGlow) this.view.spawnNetRippleGlow(d.x ?? m.ball.x, Math.max(0.85, d.y ?? m.ball.y), d.z ?? m.ball.z, 4.4);
        break;
      case 'net':
        a.net();
        this.view.triggerNetRipple(m.ball.x, d.speed || 18, m.ball.z);
        if (this.view.spawnNetRippleGlow) this.view.spawnNetRippleGlow(m.ball.x, Math.max(0.95, m.ball.y), m.ball.z, 5.1);
        break;
      case 'post':
        a.post(d.speed);
        this.view.triggerPostHit(m.ball.x, m.ball.y, m.ball.z, d.speed || 14);
        if (this.view.spawnPostClangSpark && d.speed > 5) {
          this.view.spawnPostClangSpark(m.ball.x, Math.max(0.6, m.ball.y), m.ball.z, d.speed > 12 ? 4.2 : 3.0);
        }
        if (d.speed > 6) {
          a.ooh(0.9);
          this.view.excite(0.5, 0.5, 0.6);
          this.view.director.shake(0.32, 0.25);
          if (d.speed > 10) hud.toast(d.bar ? '¡AL LARGUERO!' : '¡AL PALO!', 'warn', 1.7);
        }
        break;
      case 'whistle':
        a.whistle(d.kind);
        if (this.view.spawnWhistleWave) this.view.spawnWhistleWave(m.ball.x, m.ball.z, d.kind === 'long' ? 11.5 : 8.5);
        break;
      case 'tackleStart': a.tackle(d.slide); break;
      case 'shoulder': a.shoulderBump(); break;
      case 'trap': a.trap(); break;
      case 'block':
        a.block();
        if (d.speed > 17) {
          a.ooh(0.45);
          this.view.excite(0.25, 0.25, 0.35);
        }
        break;
      case 'touch': if (d.speed > 8) a.kick(Math.min(0.5, d.speed / 40), true); break;
      case 'shot':
        m.shotsLog.push(d);
        hud.shotTelemetry(d);
        if (d.perfect) this.trailGoldT = 1.4;
        if (d.xg > 0.25) {
          a.cheer(0.2, 1.4);
          a.clapPattern();
          this.view.excite(d.side === 0 ? 0.45 : 0.1, d.side === 0 ? 0.1 : 0.45, 0.8);
        }
        break;
      case 'save':
        if (this.view && this.view.spawnGkSaveBurst && m && m.ball) {
          this.view.spawnGkSaveBurst(m.ball.x, Math.max(0.75, m.ball.y), m.ball.z, d.claim ? 2.1 : 2.9, 0.44);
        }
        if (!d.claim) { a.ooh(0.7); this.view.excite(0.35, 0.35, 0.5); this.view.director.shake(0.18, 0.14); }
        break;
      case 'gkPunch':
        a.block();
        a.ooh(0.35);
        if (this.view && this.view.spawnGkSaveBurst && m && m.ball) {
          this.view.spawnGkSaveBurst(m.ball.x, Math.max(1.5, m.ball.y), m.ball.z, 3.0, 0.46, [0.95, 1.0, 0.72]);
        }
        hud.toast('¡DESPEJE DE PUÑOS!', 'tac', 1.8);
        break;
      case 'goalLineSave':
        a.ooh(0.85);
        if (this.view && this.view.spawnGkSaveBurst && m && m.ball) {
          this.view.spawnGkSaveBurst(m.ball.x, Math.max(0.85, m.ball.y), m.ball.z, 3.2, 0.5, [1.0, 0.94, 0.45]);
        }
        if (this.view.triggerGoalLineGlow) this.view.triggerGoalLineGlow(m.ball.x >= 0 ? 1 : -1, 2.2);
        this.view.excite(0.45, 0.45, 0.65);
        this.view.director.shake(0.24, 0.2);
        hud.toast('¡SALVADA EN LA LÍNEA!', 'adv', 2.2);
        break;
      case 'addedTime':
        hud.toast(`TIEMPO AÑADIDO: +${d.minutes} MIN`, 'tac', 3.0);
        break;
      case 'goal': {
        const home = d.side === 0;
        const mySide = this.networkMode === 'guest' ? 1 : 0;
        const mine = d.side === mySide;
        if (mine && !d.own) this.unlockAch('first_goal');
        if (m.shotsLog.length) m.shotsLog[m.shotsLog.length - 1].goal = true;
        this.view.triggerNetRipple(m.ball.x, 22, m.ball.z);
        if (this.view.spawnNetRippleGlow) this.view.spawnNetRippleGlow(m.ball.x, Math.max(1.2, m.ball.y), m.ball.z, 6.2);
        if (this.view.triggerGoalLineGlow) this.view.triggerGoalLineGlow(m.ball.x >= 0 ? 1 : -1, 3.2);
        if (this.view.spawnGoalFlare) {
          this.view.spawnGoalFlare(m.ball.x, 3.2, m.ball.z, 9.2);
          this.view.spawnGoalFlare(m.ball.x * 0.92, 4.4, m.ball.z + 2.8, 7.2, [0.55, 1.0, 0.85]);
        }
        if (mine) {
          a.cheer(1, 6);
          a.drumPattern(1);
          a.chantPattern(1);
          a.crowdSet(0.9);
        } else {
          a.crowdSilence(3.0);
          a.boo(0.42);
        }
        this.view.excite(home ? 1 : 0.02, home ? 0.02 : 1, 7);
        this.view.director.shake(0.45, 0.35);
        const team = m.teams[d.side];
        hud.goal({ scorerShort: d.scorerShort, teamName: d.teamName, kitShirt: team.kit.shirt, minute: d.minute, own: d.own });
        this.updateScoreboard('¡GOL DE ' + d.teamName.toUpperCase() + '!');
        this.view.director.setMode('goal', {}, false);
        this.later(4.2, () => {
          if (this.match === m && m.state === STATE.GOAL && !this.replay) {
            this.startReplay('goal');
          }
        });
        break;
      }
      case 'out': {
        const names = { CORNER: '¡CÓRNER!', THROW_IN: 'SAQUE DE BANDA', GOAL_KICK: 'SAQUE DE PUERTA' };
        hud.banner(names[d.kind], d.teamName, 1.8);
        break;
      }
      case 'advantage':
        hud.toast('LEY DE LA VENTAJA', 'adv', 2.4);
        break;
      case 'interception': {
        const mySide = this.networkMode === 'guest' ? 1 : 0;
        if (d.player && d.player.team && d.player.team.side === mySide) {
          a.cheer(0.28, 1.15);
          this.view.excite(mySide === 0 ? 0.35 : 0.08, mySide === 0 ? 0.08 : 0.35, 0.45);
        }
        break;
      }
      case 'cramp':
        hud.toast(d.minorInjury ? `LESIÓN LEVE: ${d.playerShort} (COJEANDO)` : `CALAMBRE: ${d.playerShort}`, 'warn', 2.8);
        break;
      case 'coachAdapt':
        hud.toast(`DT RIVAL (${d.teamName}): ${d.label}`, 'tac', 2.4);
        break;
      case 'varReview': {
        a.varSting();
        a.crowdSilence(1.9);
        hud.banner('REVISIÓN VAR', 'Analizando jugada en cabina...', 1.45, 'tac');
        this.later(1.35, () => {
          if (this.match !== m) return;
          hud.banner(`VAR · ${d.verdict}`, d.note || '', 2.6, d.overturned ? 'alert' : 'yellow');
          if (d.overturned) a.boo(0.65); else a.cheer(0.45, 2.0);
        });
        break;
      }
      case 'sub': {
        a.subChime();
        const t = m.teams[d.side];
        if (t && d.outId && d.inId) t.substitute(d.outId, d.inId);
        this.view.applySub(d.slotIndex, d.side, d.benchLookIdx);
        hud.banner('CAMBIO', `▲ ${d.inShort}  ▼ ${d.outShort}`, 2.6);
        if (this.ui.visible && this.ui.screen === 'subs') this.ui.subs(this.ui._subsBack);
        break;
      }
      case 'tacticsChange': {
        const mName = (MENTALITIES.find((x) => x.id === d.mentality) || MENTALITIES[2]).name;
        hud.toast(`MENTALIDAD: ${mName}`, 'tac', 2.0);
        break;
      }
      case 'tacticalCall': {
        if (d.kind === 'callRun' || d.kind === 'plan') a.tacticPing();
        const msg = d.kind === 'offsideTrap' ? 'TRAMPA DEL FUERA DE JUEGO'
          : d.kind === 'teamPress' ? 'PRESIÓN ALTA'
            : d.kind === 'oneTwo' ? 'PARED 1-2'
              : d.kind === 'callRun' ? `DESMARQUE: ${d.label || ''}`
                : d.kind === 'plan' ? `PLAN: ${d.label || ''}`
                  : d.kind === 'cancel' ? 'SUPER CANCEL'
                    : 'AJUSTE TÁCTICO';
        hud.toast(msg, d.kind === 'oneTwo' || d.kind === 'cancel' ? 'adv' : 'tac', d.kind === 'oneTwo' || d.kind === 'cancel' ? 1.5 : 2.1);
        break;
      }
      case 'nutmeg':
        a.nutmeg();
        a.ooh(0.5);
        this.view.excite(0.4, 0.4, 0.4);
        if (this.view && this.view.spawnSparkFlare) this.view.spawnSparkFlare(m.ball.x, 0.65, m.ball.z, 2.2, [0.42, 1.0, 0.86]);
        hud.toast('¡CAÑO!', 'adv', 1.8);
        break;
      case 'shootoutReady':
        this.cut();
        this.view.director.setMode('penalty', { side: 1 }, true);
        a.heartbeat();
        hud.toast(`PENALTI · ${d.takerShort} · A/D dir · W/S alt`, 'tac', 2.4);
        break;
      case 'shootoutKick':
        if (d.scored && this.view && this.view.spawnGoalFlare) this.view.spawnGoalFlare(m.ball.x, 2.8, m.ball.z, 8.6);
        hud.banner(d.scored ? '¡GOL DE PENALTI!' : '¡FALLADO / PARADO!', '', 1.6, d.scored ? '' : 'alert');
        break;
      case 'foul': {
        const pf = m.isFutsal ? (d.periodFouls || m.teams[d.offenderSide]?.stats?.periodFouls || 0) : 0;
        const title = d.doublePenalty ? '¡DOBLE PENALTI! (10m)' : d.penalty ? '¡PENALTI!' : d.nearBox ? '¡FALTA PELIGROSA!' : d.tactical ? 'FALTA TÁCTICA' : 'FALTA';
        const sub = m.isFutsal
          ? `${d.offenderShort} (${m.teams[d.offenderSide].short}) · Acum. ${Math.min(pf, 5)}/5${pf >= 6 ? ' (DP)' : ''}`
          : `${d.offenderShort} (${m.teams[d.offenderSide].short})`;
        hud.banner(title, sub, d.doublePenalty ? 3.2 : 2.4, d.doublePenalty || d.penalty || d.nearBox ? 'alert' : '');
        const mySide = this.networkMode === 'guest' ? 1 : 0;
        if (d.offenderSide !== mySide) a.boo(d.doublePenalty || d.penalty ? 1 : 0.5); else a.ooh(0.3);
        break;
      }
      case 'card':
        a.cardSting(d.card !== 'yellow');
        if (this.view && this.view.spawnCardFlash) {
          this.view.spawnCardFlash(m.ball.x, 2.5, m.ball.z, 3.8, d.card === 'yellow' ? [1.0, 0.88, 0.24] : [1.0, 0.28, 0.28]);
        }
        hud.card(d.playerShort, d.card);
        hud.banner(d.card === 'yellow' ? 'TARJETA AMARILLA' : 'TARJETA ROJA', d.playerName, 2.4, d.card === 'yellow' ? 'yellow' : 'alert');
        break;
      case 'offside':
        if (this.view.spawnOffsideBeam) this.view.spawnOffsideBeam(d.x ?? m.ball.x, m.ball.z);
        hud.banner('FUERA DE JUEGO', d.playerShort, 1.8, 'offside');
        break;
      case 'setPiece': {
        this.cut();
        this.view.hasPrev = false;
        const spTeam = m.teams[d.side];
        const bx = d.bx ?? m.ball.x, bz = d.bz ?? m.ball.z;
        if (d.type === 'FREE_KICK' && d.direct) {
          this.view.director.setMode('freekick', { bx, bz, dir: spTeam.dir }, true);
          this.onlineSpray = this.makeSprayFromPos(spTeam.dir, bx, bz, false);
        } else if (d.type === 'CORNER') {
          this.view.director.setMode('corner', { bx, bz }, true);
          this.onlineSpray = null;
        } else if (d.type === 'PENALTY') {
          this.view.director.setMode('penalty', { side: spTeam.dir }, true);
          this.onlineSpray = this.makeSprayFromPos(spTeam.dir, bx, bz, true);
        } else {
          this.view.director.setMode('tv', {}, true);
          this.onlineSpray = null;
        }
        if (d.type === 'PENALTY') { a.heartbeat(); hud.banner('PENALTI', 'A/D dirección · W/S altura', 2.4, 'alert'); }
        this.updateScoreboard();
        break;
      }
      case 'setPieceStrike':
        if (this.view && this.view.spawnSetPieceRing) {
          const col = d.type === 'PENALTY' ? [1.0, 0.92, 0.52] : d.type === 'CORNER' ? [0.68, 0.95, 1.0] : [1.0, 0.76, 0.34];
          this.view.spawnSetPieceRing(d.x ?? m.ball.x, 0.05, d.z ?? m.ball.z, d.type === 'PENALTY' ? 3.8 : 3.4, col);
        }
        break;
      case 'restart':
        if (this.onlineSpray) this.onlineSpray.fade = true;
        if (this.view.director.mode === 'freekick' || this.view.director.mode === 'corner' || this.view.director.mode === 'penalty') {
          this.view.director.setMode('tv', {}, false);
        } else {
          this.view.director.params = {};
        }
        break;
      case 'halfTime': {
        const mySide = this.networkMode === 'guest' ? 1 : 0;
        if (d.half === 1 && m.teams[mySide].score < m.teams[1 - mySide].score) this.halftimeBehind = true;
        hud.banner(d.extraTime ? 'PRÓRROGA' : 'DESCANSO', '', 2.5, 'whistle');
        this.later(2.0, () => { if (this.match === m) { this.audio.music('select'); this.hud.setVisible(false); this.ui.halfTime(); } });
        break;
      }
      case 'fullTime': {
        this.onlineMvp = d.mvp || null;
        if (d.shootout) m.shootoutWinner = d.winnerSide !== null ? m.teams[d.winnerSide] : null;
        hud.banner('FINAL DEL PARTIDO', '', 3, 'trophy');
        a.cheer(0.7, 5);
        this.view.excite(0.8, 0.5, 6);
        const mySide = this.networkMode === 'guest' ? 1 : 0;
        const u = m.teams[mySide], o = u.opponent;
        const shootoutWin = !!(d.shootout && d.winnerSide === mySide);
        const shootoutLoss = !!(d.shootout && d.winnerSide !== null && d.winnerSide !== mySide);
        this.save.recordMatch({ team: u.name, rival: o.name, gf: u.score, ga: o.score, difficulty: 'online', shootoutWin, shootoutLoss, online: true });
        this.lastMatchSummary = applyMatchProgression(this.save, {
          mode: 'match',
          gf: u.score,
          ga: o.score,
          shootoutWin,
          shootoutLoss,
          opponentId: o.data.id,
          arcadeMode: 'classic',
        });
        if (this.lastMatchSummary?.leveledUp) a.levelUpFanfare();
        this.checkMatchAchievements(u, o, shootoutWin, true);
        this.later(2.8, () => {
          if (this.match !== m) return;
          const track = d.winnerSide === null ? 'draw' : d.winnerSide === mySide ? 'win' : 'lose';
          this.audio.music(track);
          this.hud.setVisible(false);
          this.ui.fullTime();
        });
        break;
      }
      default: break;
    }
  }

  checkMatchAchievements(u, o, shootoutWin, isOnline) {
    if (u.score > 0) this.unlockAch('first_goal');
    if (u.score > o.score || shootoutWin) {
      this.unlockAch('first_win');
      if (o.score === 0) this.unlockAch('clean_sheet');
      if (u.score - o.score >= 3) this.unlockAch('goleada');
      if (this.halftimeBehind) this.unlockAch('comeback');
      if (shootoutWin) this.unlockAch('shootout_win');
      if (isOnline) this.unlockAch('online_win');
      if (this.save.data.progress.streak >= 3) this.unlockAch('streak_3');
    }
  }

  substitute(side, outId, benchId) {
    if (!this.match) return null;
    if (this.networkMode) {
      this.network.sendSub(outId, benchId);
      return { ok: true, online: true };
    }
    return this.match.substitute(side, outId, benchId);
  }

  sendEmote(idx) {
    const text = ONLINE_EMOTES[idx];
    if (!text) return;
    if (this.networkMode) this.network.sendEmote(idx);
    this.hud.emotePop('TÚ', text);
  }

  triggerUltimate() {
    const m = this.match;
    if (!m || this.paused || this.networkMode) return false;
    const side = m.userTeam ? m.userTeam.side : 0;
    return m.activateUltimate(side);
  }

  coachAction(kind = 'cheer') {
    const m = this.match;
    if (!m || this.paused || this.networkMode) return false;
    const side = m.userTeam ? m.userTeam.side : 0;
    return m.coachBoost(side, kind);
  }

  setTrainingDrill(drill) {
    if (!this.match || !this.match.training) return;
    const target = drill === 'reset' ? (this.match.training.drill || 'open') : drill;
    this.match.resetTrainingDrill(target);
    const lbl = target === 'freekick' ? 'TIRO LIBRE' : target === 'penalty' ? 'PENALTI' : 'ATAQUE ABIERTO';
    this.hud.toast(`ENTRENAMIENTO: ${lbl}`, 'tac', 2.0);
  }

  syncCameraBasis() {
    const m = this.match, dir = this.view && this.view.director;
    if (!m || !dir) return;
    const isPro = dir.mode === 'pro' || (dir.mode === 'tv' && dir.style?.id === 'pro');
    m.playerCareerCamera = !!(m.playerCareerMode && isPro);
    if (isPro && dir.cam) {
      const dx = dir.cam.target[0] - dir.cam.pos[0];
      const dz = dir.cam.target[2] - dir.cam.pos[2];
      const len = Math.hypot(dx, dz);
      if (len > 1e-4) {
        m.cameraBasis = { fx: dx / len, fz: dz / len };
        return;
      }
    }
    m.cameraBasis = null;
  }

  cycleCameraStyle() {
    if (!this.view) return;
    const ids = Object.keys(CAMERA_STYLES);
    const cur = (this.match && this.match.playerCareerMode && this.view.director.style?.id === 'pro')
      ? 'pro'
      : (this.save.settings.camera || 'tv');
    const next = ids[(ids.indexOf(cur) + 1) % ids.length];
    this.save.setSetting('camera', next);
    this.view.director.setStyle(next);
    if (this.match && this.match.state === STATE.PLAYING) {
      this.view.director.setMode(next === 'pro' ? 'pro' : 'tv', {}, false);
    }
    this.syncCameraBasis();
    this.hud.banner('CÁMARA', CAMERA_STYLES[next].name, 1.5);
  }

  cycleReplayAngle() {
    if (!this.replay || !this.view) return;
    this.replayAngleIdx = (this.replayAngleIdx + 1) % REPLAY_ANGLES.length;
    const angle = REPLAY_ANGLES[this.replayAngleIdx];
    this.view.director.setMode('replay', { angle, goalSide: this.replay.side }, true);
    this.cut();
  }

  cycleReplaySpeed() {
    if (!this.replay) return;
    this.replaySpeedIdx = (this.replaySpeedIdx + 1) % REPLAY_SPEEDS.length;
    this.save.setSetting('replaySpeed', REPLAY_SPEEDS[this.replaySpeedIdx]);
  }

  advanceTournament(winnerSide) {
    const t = this.save.data.tournament;
    if (!t || t.round >= 3) return;
    const r = t.rounds[t.round];
    const [h, a] = this.match.teams;
    const uMatch = r[0];
    const uHome = uMatch.a === h.data.id;
    uMatch.sa = uHome ? h.score : a.score;
    uMatch.sb = uHome ? a.score : h.score;
    if (this.match.shootout) {
      uMatch.pen = uHome ? [...this.match.shootout.score] : [this.match.shootout.score[1], this.match.shootout.score[0]];
    }
    const winTeam = winnerSide !== null ? this.match.teams[winnerSide] : null;
    uMatch.winner = winTeam ? winTeam.data.id : (uMatch.sa >= uMatch.sb ? uMatch.a : uMatch.b);

    // Simular resto de cruces de la ronda
    for (let i = 1; i < r.length; i++) {
      const m = r[i];
      if (m.winner) continue;
      const ta = getTeam(m.a), tb = getTeam(m.b);
      let sa = Math.floor(Math.random() * 3) + (ta.ovr > tb.ovr ? 1 : 0);
      let sb = Math.floor(Math.random() * 3) + (tb.ovr > ta.ovr ? 1 : 0);
      if (sa === sb) {
        const pa = 3 + Math.floor(Math.random() * 3);
        let pb = 3 + Math.floor(Math.random() * 3);
        if (pa === pb) pb += (Math.random() < 0.5 ? 1 : -1);
        m.pen = [Math.max(1, pa), Math.max(1, pb)];
        m.winner = m.pen[0] > m.pen[1] ? m.a : m.b;
      } else {
        m.winner = sa > sb ? m.a : m.b;
      }
      m.sa = sa;
      m.sb = sb;
    }

    if (t.round < 2) {
      const nextR = t.rounds[t.round + 1];
      for (let i = 0; i < nextR.length; i++) {
        nextR[i].a = r[i * 2].winner;
        nextR[i].b = r[i * 2 + 1].winner;
      }
      t.round++;
    } else {
      t.round = 3;
      t.championId = uMatch.winner;
      if (t.championId === t.userTeamId) {
        const champTeam = getTeam(t.userTeamId);
        this.save.addTrophy({ name: 'Copa Sudamericana', team: champTeam.name, date: new Date().toISOString().slice(0, 10) });
        this.unlockAch('copa_champ');
      }
    }
    this.save.save();
  }

  restartMatch() {
    if (this.networkMode === 'host') {
      this.network.restartMatch();
      return;
    }
    if (!this.networkMode && this.lastCfg) this.startMatch(this.lastCfg);
  }

  updateScoreboard(banner) {
    const m = this.match;
    if (!m || !this.view) return;
    this.view.setScoreboard({
      home: m.teams[0].data, away: m.teams[1].data,
      score: [m.teams[0].score, m.teams[1].score],
      clock: m.clockText().slice(0, 2) + "'", banner,
      isFutsal: !!m.isFutsal,
    });
  }

  bindMatch(m) {
    const a = this.audio, hud = this.hud;
    const homeIs = (team) => team === m.teams[0];
    m.on('kick', (d) => {
      a.kick(d.speed / 28, d.type === 'pass' || d.type === 'throw', {
        type: d.type,
        kind: m.ball.shot && m.ball.shot.kind,
        spin: Math.abs(m.ball.spinY || 0),
      });
      if (d.perfect) { a.perfectShot(); this.unlockAch('perfect_shot'); }
    });
    m.on('feint', (d) => {
      a.feint(d.kind, d.aerial);
      if (d.fx === 'comet' && d.player && this.view?.spawnCometVortex) {
        this.view.spawnCometVortex(d.player.x, 1.15, d.player.z, 3.3);
      } else if (d.fx === 'roar' && d.player && this.view?.spawnRoarBlast) {
        this.view.spawnRoarBlast(d.player.x, 1.15, d.player.z, 3.4);
      } else if (d.futsal && d.player && this.view?.spawnSparkFlare) {
        this.view.spawnSparkFlare(d.player.x, 0.25, d.player.z, 1.65, [1.0, 0.84, 0.20]);
      }
      if ((d.fromUser || (d.futsal && d.label && d.label.includes('CAÑO'))) && d.label) {
        hud.toast(`⚡ ${d.label.toUpperCase()}`, d.cat === 'acrobatico' || d.label.includes('CAÑO') ? 'adv' : 'tac', 1.65);
      }
    });
    m.on('bounce', (d) => {
      a.bounce(d.v);
      this.view.triggerBounce(d.x ?? m.ball.x, d.z ?? m.ball.z, d.v);
    });
    m.on('netImpact', (d) => {
      this.view.triggerNetImpact(d.x, d.y, d.z, d.vx, d.vy, d.vz);
      if (this.view.spawnNetRippleGlow) this.view.spawnNetRippleGlow(d.x ?? m.ball.x, Math.max(0.85, d.y ?? m.ball.y), d.z ?? m.ball.z, 4.4);
    });
    m.on('net', (d) => {
      a.net();
      this.view.triggerNetRipple(m.ball.x, d.speed || 18, m.ball.z);
      if (this.view.spawnNetRippleGlow) this.view.spawnNetRippleGlow(m.ball.x, Math.max(0.95, m.ball.y), m.ball.z, 5.1);
    });
    m.on('post', (d) => {
      a.post(d.speed);
      this.view.triggerPostHit(m.ball.x, m.ball.y, m.ball.z, d.speed || 14);
      if (this.view.spawnPostClangSpark && d.speed > 5) {
        this.view.spawnPostClangSpark(m.ball.x, Math.max(0.6, m.ball.y), m.ball.z, d.speed > 12 ? 4.2 : 3.0);
      }
      if (d.speed > 6) {
        a.ooh(0.9);
        this.view.excite(0.5, 0.5, 0.6);
        this.view.director.shake(0.32, 0.25);
        if (d.speed > 10) {
          hud.toast(d.bar ? '¡AL LARGUERO!' : '¡AL PALO!', 'warn', 1.7);
          this.speakCommentary(d.bar ? '¡Estremeció el travesaño!' : '¡Al palo! ¡Qué cerca estuvo!');
        }
      }
    });
    m.on('whistle', (d) => {
      a.whistle(d.kind);
      if (this.view.spawnWhistleWave) this.view.spawnWhistleWave(m.ball.x, m.ball.z, d.kind === 'long' ? 11.5 : 8.5);
    });
    m.on('tackleStart', (d) => a.tackle(d.slide));
    m.on('tackle', (d) => { if (d.shoulder) a.shoulderBump(); });
    m.on('trap', () => a.trap());
    m.on('block', (d) => {
      a.block();
      if (d.speed > 17) {
        a.ooh(0.45);
        this.view.excite(0.25, 0.25, 0.35);
      }
    });
    m.on('touch', (d) => { if (d.speed > 8) a.kick(Math.min(0.5, d.speed / 40), true); });
    m.on('shot', (d) => {
      hud.shotTelemetry(d);
      if (d.perfect) this.trailGoldT = 1.4;
      if (d.xg > 0.25) {
        a.cheer(0.2, 1.4);
        a.clapPattern();
        this.view.excite(homeIs(d.team) ? 0.45 : 0.1, homeIs(d.team) ? 0.1 : 0.45, 0.8);
        this.speakCommentary(`¡Remate peligroso de ${d.shooter ? d.shooter.data.short : d.team.short}!`);
      }
    });
    m.on('save', (d) => {
      if (this.view && this.view.spawnGkSaveBurst && d.gk) {
        this.view.spawnGkSaveBurst(m.ball.x, Math.max(0.75, m.ball.y), m.ball.z, d.claim ? 2.1 : 2.9, 0.44);
      }
      if (!d.claim) {
        a.ooh(0.7);
        this.view.excite(0.35, 0.35, 0.5);
        this.view.director.shake(0.18, 0.14);
        if (d.speed > 16) this.speakCommentary(`¡Atajadón monumental de ${d.gk ? d.gk.data.short : 'arquero'}!`);
      }
    });
    m.on('gkPunch', () => {
      a.block();
      a.ooh(0.35);
      if (this.view && this.view.spawnGkSaveBurst) {
        this.view.spawnGkSaveBurst(m.ball.x, Math.max(1.5, m.ball.y), m.ball.z, 3.0, 0.46, [0.95, 1.0, 0.72]);
      }
      hud.toast('¡DESPEJE DE PUÑOS!', 'tac', 1.8);
    });
    m.on('goalLineSave', () => {
      a.ooh(0.85);
      if (this.view && this.view.spawnGkSaveBurst) {
        this.view.spawnGkSaveBurst(m.ball.x, Math.max(0.85, m.ball.y), m.ball.z, 3.2, 0.5, [1.0, 0.94, 0.45]);
      }
      if (this.view.triggerGoalLineGlow) this.view.triggerGoalLineGlow(m.ball.x >= 0 ? 1 : -1, 2.2);
      this.view.excite(0.45, 0.45, 0.65);
      this.view.director.shake(0.24, 0.2);
      hud.toast('¡SALVADA EN LA LÍNEA!', 'adv', 2.2);
      this.speakCommentary('¡La sacó sobre la línea! ¡Milagro en el área!');
    });
    m.on('addedTime', (d) => {
      hud.toast(`TIEMPO AÑADIDO: +${d.minutes} MIN`, 'tac', 3.0);
    });
    m.on('goal', (d) => {
      const home = homeIs(d.team);
      if (m.userTeam && d.team === m.userTeam && !d.own) this.unlockAch('first_goal');
      this.view.triggerNetRipple(m.ball.x, 22, m.ball.z);
      if (this.view.triggerNetImpact) {
        const gDir = Math.sign(m.ball.x || 1) || 1;
        this.view.triggerNetImpact(
          m.ball.x, Math.max(0.45, m.ball.y), m.ball.z,
          m.ball.vx || gDir * 18, m.ball.vy || 2, m.ball.vz || 0,
        );
      }
      if (this.view.spawnNetRippleGlow) this.view.spawnNetRippleGlow(m.ball.x, Math.max(1.2, m.ball.y), m.ball.z, 6.2);
      if (this.view.triggerGoalLineGlow) this.view.triggerGoalLineGlow(m.ball.x >= 0 ? 1 : -1, 3.2);
      this.view.launchFireworks(m.ball.x, m.ball.z, [d.team.kit.shirt, d.team.kit.accent || '#fbbf24', '#38bdf8']);
      if (this.view.spawnGoalFlare) {
        this.view.spawnGoalFlare(m.ball.x, 3.2, m.ball.z, 9.2);
        this.view.spawnGoalFlare(m.ball.x * 0.92, 4.4, m.ball.z - 2.6, 7.2, [0.55, 1.0, 0.85]);
      }
      this.view.confettiBurst(m.ball.x, m.ball.z, d.team.kit.shirt);
      a.goalHorn();
      a.fireworkPop();
      a.cheer(home ? 1 : 0.45, home ? 6 : 3.5);
      a.drumPattern(home ? 1 : 0.7);
      a.chantPattern(home ? 1 : 0.7);
      if (!home) a.boo(0.3);
      a.crowdSet(home ? 0.9 : 0.3);
      this.view.excite(home ? 1 : 0.02, home ? 0.02 : 1, 7);
      this.view.director.shake(0.45, 0.35);
      if (d.spectacular) {
        this.goalSlowMoT = 1.25;
        a.vuvuzelaBurst();
        hud.toast('🎬 ¡GOL DE MUSEO! CÁMARA LENTA', 'adv', 2.4);
      }
      if (d.goldEventBonus && !d.own) {
        const meta = ensureMetaState(this.save);
        meta.coins += 200;
        this.save.save();
        a.coinClink();
        hud.toast('🪙 ¡GOL DE ORO! +200 CRÉDITOS', 'adv', 2.5);
      }
      if ((!m.userTeam || d.team === m.userTeam) && !d.own) {
        recordGoalHallOfFame(this.save, {
          scorer: d.scorer ? d.scorer.data.short : d.team.short,
          team: d.team.name,
          rival: d.team.opponent.name,
          minute: d.minute,
          distM: Math.round(d.distM || 0),
          speedKmh: Math.round(d.speedKmh || 0),
          kind: d.superNova ? 'SUPERNOVA' : d.topBins ? 'ESCUADRA' : d.kind || 'GOL',
          spectacular: !!d.spectacular,
        });
      }
      hud.goal(d);
      if (m.playerCareerMode && m.subEntry && !m.subEntry.achieved && !d.own && m.userTeam && d.team === m.userTeam) {
        const pro = m.userTeam.players.find((pl) => pl.data && pl.data.isCareerPro);
        const objType = m.subEntry.objective?.type || 'goal_or_assist';
        const hitGoal = !!pro && d.scorer === pro;
        const hitAssist = !!pro && d.assister === pro;
        const done = (objType === 'goal' && hitGoal)
          || (objType === 'assist' && hitAssist)
          || (objType === 'goal_or_assist' && (hitGoal || hitAssist));
        if (done) {
          m.subEntry.achieved = true;
          hud.toast(`🎯 ¡OBJETIVO DE SUPLENTE CUMPLIDO! (${m.subEntry.objective?.label || 'Marca o asiste'})`, 'adv', 4.0);
        }
      }
      this.updateScoreboard('¡GOL DE ' + d.team.name.toUpperCase() + '!');
      this.view.director.setMode('goal', {}, false);
      const who = d.scorer ? d.scorer.data.short : d.team.short;
      const assistTxt = d.assister && !d.own ? ` Asistencia de ${d.assister.data.short}.` : '';
      const diffScore = Math.abs(m.teams[0].score - m.teams[1].score);
      const commentTxt = d.own
        ? `¡Autogol de ${who}! Qué mala fortuna para ${d.team.opponent.name}.`
        : d.doubleValue
          ? `¡GOOOOOLAZO DE ${who} DESDE FUERA DEL ÁREA! ¡Vale doble!${assistTxt}`
          : d.topBins
            ? `¡GOOOOLAZO DE ${who} A LA MISMA ESCUADRA!${assistTxt}`
            : diffScore === 0
              ? `¡EMPATA ${who} para ${d.team.name}! ¡El partido está al rojo vivo!${assistTxt}`
              : (d.minute >= 85 && diffScore === 1)
                ? `¡GOL AGÓNICO DE ${who} al ${d.minute}'! ¡Estalla el estadio!${assistTxt}`
                : `¡GOOOOL de ${who} para ${d.team.name}! (${m.teams[0].score}-${m.teams[1].score})${assistTxt}`;
      this.speakCommentary(commentTxt, 'hot', true);
    });
    m.on('superNova', () => {
      a.superNovaKick();
      this.trailGoldT = 1.9;
      this.view.director.shake(0.28, 0.22);
      hud.toast('☄️ ¡DISPARO SUPERNOVA!', 'warn', 1.8);
    });
    m.on('specialShot', (d) => {
      a.superNovaKick();
      this.trailGoldT = 2.0;
      if (d.style === 'cometDrop' && this.view?.spawnCometVortex) {
        this.view.spawnCometVortex(d.x, d.y + 0.25, d.z, 5.2);
        this.view.director.shake(0.26, 0.2);
        hud.toast(`🌀 ¡${d.label}! · ${d.speedKmh} KM/H`, 'adv', 2.2);
      } else if (d.style === 'roarCannon' && this.view?.spawnRoarBlast) {
        this.view.spawnRoarBlast(d.x, d.y + 0.2, d.z, 5.9);
        this.view.director.shake(0.42, 0.3);
        hud.toast(`🔥 ¡${d.label}! · ${d.speedKmh} KM/H`, 'warn', 2.2);
      }
    });
    m.on('topBins', (d) => {
      if (!m.userTeam || d.team === m.userTeam) this.unlockAch('top_bins');
      hud.toast('🎯 ¡A LA ESCUADRA!', 'adv', 2.0);
      this.speakCommentary('¡Directo al ángulo! ¡Imposible para el arquero!', 'hot');
    });
    m.on('ultimateReady', (d) => {
      if (!m.userTeam || d.side === m.userTeam.side) {
        a.coinClink();
        hud.toast('⚡ MODO LEYENDA LISTO (TECLA 6)', 'adv', 2.6);
      }
    });
    m.on('ultimate', (d) => {
      a.ultimateActivate();
      this.view.launchFireworks(m.ball.x, m.ball.z, ['#fde047', '#38bdf8']);
      if (!m.userTeam || d.side === m.userTeam.side) {
        m.ultimateUsedUser = (m.ultimateUsedUser || 0) + 1;
        this.unlockAch('ultimate_hero');
      }
      hud.banner('⚡ ¡MODO LEYENDA!', d.team.name, 2.2, 'yellow');
      this.speakCommentary(`¡${d.team.name} activa el Modo Leyenda! Energía y velocidad al máximo.`, 'hot', true);
    });
    m.on('rouletteSpin', (d) => {
      a.rouletteWin();
      hud.banner('🎰 RULETA LOCA', d.label, 2.6, 'yellow');
      this.speakCommentary(d.label, 'tac');
    });
    m.on('liveEvent', (d) => {
      a.tacticPing();
      hud.banner('⚡ EVENTO EN VIVO', d.label, 2.8, 'tac');
      this.speakCommentary(d.label, 'tac');
    });
    m.on('coachBoost', (d) => {
      a.tacticPing();
      hud.toast(d.label, 'adv', 2.2);
    });
    m.on('freekickRound', (d) => {
      if (d.round > 1) hud.toast(`🎯 FALTA RONDA ${d.round}/${d.maxRounds}`, 'tac', 1.7);
    });
    m.on('freekickResult', (d) => {
      if (d.hit) {
        a.targetHit(d.topBins);
        this.view.confettiBurst(m.ball.x, m.ball.z, '#fbbf24');
        hud.toast(`${d.topBins ? '🎯 ¡A LA ESCUADRA!' : '⚽ ¡GOLAZO DE FALTA!'} +${d.pts} PTS`, 'adv', 1.8);
      } else if (d.post) {
        a.ooh(0.7);
        hud.toast('🥅 ¡AL PALO! +60 PTS', 'warn', 1.5);
      } else {
        a.ooh(0.5);
        hud.toast('BLOQUEADA / FUERA · RACHA 0', 'warn', 1.5);
      }
    });
    m.on('gkRound', (d) => {
      if (d.round > 1) hud.toast(`🧤 ATAJADA ${d.round}/${d.maxRounds}`, 'tac', 1.5);
    });
    m.on('gkResult', (d) => {
      if (d.saved) {
        a.targetHit(!d.wide);
        hud.toast(`${d.wide ? '🧤 DESVIADA FUERA' : '🧤 ¡ATAJADÓN!'} +${d.pts} PTS`, 'adv', 1.6);
      } else {
        a.ooh(0.8);
        hud.toast('⚽ GOL RIVAL · RACHA 0', 'warn', 1.5);
      }
    });
    m.on('weatherChange', (d) => {
      this.view.setWeather(d.weather);
      const rain = d.weather === 'lluvia';
      hud.banner('CAMBIO CLIMÁTICO', rain ? '¡Se desata la lluvia en la segunda parte!' : 'Cae la noche sobre el estadio', 2.8, 'tac');
      this.speakCommentary(rain ? '¡Se desata la lluvia sobre el estadio para el segundo tiempo!' : '¡Se encienden los reflectores! Cae la noche en el complemento.', 'tac', true);
    });
    m.on('powerupPickup', () => {});
    m.on('combo', () => {});
    m.on('onFire', () => {});
    m.on('epicTime', () => {});
    m.on('celebSwitch', (d) => {
      hud.toast(`CELEBRACIÓN: ${d.name}`, 'tac', 1.6);
    });
    m.on('targetRound', (d) => {
      if (d.round > 1) hud.toast(`DIANA RONDA ${d.round}/${d.maxRounds}`, 'tac', 1.6);
    });
    m.on('targetHit', (d) => {
      a.targetHit(d.bullseye);
      hud.toast(`${d.bullseye ? '🎯 ¡DIANA DORADA!' : '🎯 ¡IMPACTO!'} +${d.pts} PTS`, d.bullseye ? 'adv' : 'tac', 1.6);
      this.speakCommentary(d.bullseye ? `¡Clavada en el blanco dorado! +${d.pts} puntos.` : `¡Impacto certero! +${d.pts} puntos.`);
    });
    m.on('targetMiss', () => {
      a.ooh(0.4);
      hud.toast('FALLO · RACHA REINICIADA', 'warn', 1.4);
    });
    m.on('out', (d) => {
      const names = { CORNER: '¡CÓRNER!', THROW_IN: 'SAQUE DE BANDA', GOAL_KICK: 'SAQUE DE PUERTA' };
      hud.banner(names[d.kind], d.team.name, 1.8);
    });
    m.on('advantage', () => hud.toast('LEY DE LA VENTAJA', 'adv', 2.4));
    m.on('cramp', (d) => {
      a.crowdGasp(0.45);
      hud.toast(`CALAMBRE / MOLESTIA: ${d.player.data.short}`, 'warn', 2.6);
      this.speakCommentary(`¡Se resiente ${d.player.data.short}! Problemas físicos en el campo, podría necesitar cambio.`, 'warn');
    });
    m.on('sub', (d) => {
      a.subChime();
      this.view.applySub(d.slotIndex, d.side, d.benchLookIdx);
      hud.banner('CAMBIO', `▲ ${d.inPlayer.short}  ▼ ${d.outPlayer.short}`, 2.6);
    });
    m.on('tacticsChange', (d) => {
      const mName = (MENTALITIES.find((x) => x.id === d.mentality) || MENTALITIES[2]).name;
      hud.toast(`MENTALIDAD: ${mName}`, 'tac', 2.0);
    });
    m.on('tacticalCall', (d) => {
      if (d.kind === 'callRun' || d.kind === 'plan') a.tacticPing();
      const msg = d.kind === 'offsideTrap' ? 'TRAMPA DEL FUERA DE JUEGO'
        : d.kind === 'teamPress' ? 'PRESIÓN ALTA'
          : d.kind === 'oneTwo' ? 'PARED 1-2'
            : d.kind === 'callRun' ? `DESMARQUE: ${d.label || ''}`
              : d.kind === 'plan' ? `PLAN: ${d.label || ''}`
                : d.kind === 'cancel' ? 'SUPER CANCEL'
                  : 'AJUSTE TÁCTICO';
      hud.toast(msg, d.kind === 'oneTwo' || d.kind === 'cancel' ? 'adv' : 'tac', d.kind === 'oneTwo' || d.kind === 'cancel' ? 1.5 : 2.1);
    });
    m.on('nutmeg', () => {
      a.nutmeg();
      a.ooh(0.5);
      this.view.excite(0.4, 0.4, 0.4);
      if (this.view && this.view.spawnSparkFlare) this.view.spawnSparkFlare(m.ball.x, 0.65, m.ball.z, 2.2, [0.42, 1.0, 0.86]);
      hud.toast('¡CAÑO!', 'adv', 1.8);
      this.speakCommentary('¡Qué caño espectacular! ¡Pura fantasía!');
    });
    m.on('shootoutReady', (d) => {
      this.cut();
      this.view.director.setMode('penalty', { side: 1 }, true);
      a.heartbeat();
      hud.toast(`PENALTI · ${d.taker.data.short} · A/D dir · W/S alt`, 'tac', 2.4);
    });
    m.on('shootoutKick', (d) => {
      if (d.scored && this.view && this.view.spawnGoalFlare) this.view.spawnGoalFlare(m.ball.x, 2.8, m.ball.z, 8.6);
      hud.banner(d.scored ? '¡GOL DE PENALTI!' : '¡FALLADO / PARADO!', '', 1.6, d.scored ? '' : 'alert');
    });
    m.on('foul', (d) => {
      const pf = m.isFutsal ? (d.periodFouls || d.offender.team.stats.periodFouls || 0) : 0;
      const title = d.doublePenalty ? '¡DOBLE PENALTI! (10m)' : d.penalty ? '¡PENALTI!' : d.nearBox ? '¡FALTA PELIGROSA!' : d.tactical ? 'FALTA TÁCTICA' : 'FALTA';
      const sub = m.isFutsal
        ? `${d.offender.data.short} (${d.offender.team.short}) · Falta ${pf}${pf >= 5 ? ' ⚠' : '/5'}`
        : `${d.offender.data.short} (${d.offender.team.short})`;
      hud.banner(title, sub, 2.5, d.penalty || d.nearBox || pf >= 5 ? 'alert' : '');
      if (!homeIs(d.offender.team)) a.boo(d.penalty ? 1 : 0.5); else a.ooh(0.3);
      if (d.doublePenalty) this.speakCommentary(`¡Sexta falta acumulada! Doble penalti desde 10 metros contra ${d.offender.team.short}, sin barrera.`, 'hot', true);
      else if (d.penalty) this.speakCommentary(`¡Penal sancionado contra ${d.offender.team.short}! Momento de máxima tensión.`, 'hot', true);
      else if (m.isFutsal && pf === 5) this.speakCommentary(`Quinta falta acumulada de ${d.offender.team.short}. ¡La próxima será doble penalti desde 10 metros!`, 'warn', true);
      else if (d.nearBox) { a.crowdSwell(0.65, 1.5); this.speakCommentary(`Falta peligrosa al borde del área de ${d.offender.data.short}.`, 'tac'); }
      else if (d.hard) this.speakCommentary(`Dura entrada de ${d.offender.data.short}. El árbitro detiene el juego.`, 'warn');
    });
    m.on('card', (d) => {
      a.cardSting(d.card !== 'yellow');
      if (d.card !== 'yellow') a.crowdGasp(0.85);
      if (this.view && this.view.spawnCardFlash && d.player) {
        this.view.spawnCardFlash(d.player.x, 2.5, d.player.z, 3.8, d.card === 'yellow' ? [1.0, 0.88, 0.24] : [1.0, 0.28, 0.28]);
      }
      hud.card(d.player, d.card);
      const label = d.card === 'yellow' ? 'TARJETA AMARILLA' : d.card === 'second' ? 'DOBLE AMARILLA · ROJA' : 'TARJETA ROJA';
      hud.banner(label, d.player.data.name, 2.4, d.card === 'yellow' ? 'yellow' : 'alert');
      const careerNote = this.lastCfg?.career && d.card !== 'yellow'
        ? (d.card === 'second' ? ' Se perderá 1 fecha por suspensión.' : ' Se perderá 2 fechas por sanción.')
        : '';
      this.speakCommentary(
        d.card === 'yellow'
          ? `Amarilla para ${d.player.data.short}. Tendrá que cuidarse el resto del encuentro.`
          : d.card === 'second'
            ? `¡Segunda amarilla y expulsión para ${d.player.data.short}!${careerNote}`
            : `¡Tarjeta roja directa para ${d.player.data.short}! Su equipo queda con uno menos.${careerNote}`,
        'warn',
        true,
      );
    });
    m.on('offside', (d) => {
      if (this.view.spawnOffsideBeam && d.player) this.view.spawnOffsideBeam(d.lineX ?? d.player.x, d.player.z);
      a.crowdGasp(0.4);
      const mTxt = typeof d.margin === 'number' ? ` (+${d.margin.toFixed(2)}m)` : '';
      const defTxt = d.defender ? ` · línea: ${d.defender}` : '';
      hud.banner('FUERA DE JUEGO', `${d.player.data.short}${mTxt}${defTxt}`, 2.0, 'offside');
      this.speakCommentary(`¡Bandera arriba! Fuera de juego de ${d.player.data.short}${mTxt}.`, 'tac');
    });
    m.on('varCheck', (d) => {
      a.whistle('short');
      if (this.view && this.view.spawnCardFlash) this.view.spawnCardFlash(m.ball.x, 2.4, m.ball.z, 4.2, [0.32, 0.84, 1.0]);
      hud.banner('REVISIÓN VAR', `${d.reason} · ${d.detail || 'Analizando jugada…'}`, d.dur || 2.35, 'var');
      if (hud.el.varPill) {
        hud.el.varPill.textContent = `VAR · REVISANDO ${d.reason}`;
        hud.el.varPill.hidden = false;
      }
    });
    m.on('varDecision', (d) => {
      const ok = d.decision === 'ANULADO';
      if (hud.el.varPill) hud.el.varPill.hidden = true;
      a.whistle(ok ? 'short' : 'long');
      hud.banner(`VAR: ${d.decision}`, d.detail || d.reason, 2.2, ok ? 'adv' : 'warn');
    });
    m.on('timedFinish', (d) => {
      if (d.grade === 'green') {
        a.perfectShot();
        if (this.view && d.player) {
          this.view.spawnBurst(d.player.x, 0.55, d.player.z, 0.5, 3.0, 0.42, [0.22, 1.0, 0.55], false);
          if (this.view.spawnSparkFlare) this.view.spawnSparkFlare(d.player.x, 1.15, d.player.z, 2.5, [0.32, 1.0, 0.58]);
        }
        hud.toast('🟢 ¡TIMING VERDE! MISIL TELEDIRIGIDO', 'perfect', 1.8);
      } else if (d.grade === 'red') {
        hud.toast('🔴 TIMING FALLIDO', 'warn', 1.3);
      } else {
        hud.toast('🟡 TIMING ACEPTABLE', 'tac', 1.2);
      }
    });
    m.on('lockToggle', (d) => {
      if (d.active && d.player) {
        hud.toast(`🔒 MODO CAPITÁN: #${d.player.data.number} ${d.player.data.short} (ESPACIO = Pedir pase)`, 'adv', 2.4);
      } else {
        hud.toast('🔓 CONTROL LIBRE DE EQUIPO', 'tac', 1.6);
      }
    });
    m.on('callPass', (d) => {
      if (d.player) hud.toast(`📣 PIDIENDO EL PASE (${d.player.data.short})`, 'tac', 1.3);
    });
    m.on('setPiece', (d) => {
      this.cut();
      this.view.hasPrev = false;
      const defaultPlayCam = (m.playerCareerMode && this.view.director.style?.id === 'pro') ? 'pro' : 'tv';
      const userIsTaker = !m.playerCareerMode || d.taker === m.controlled;
      if (userIsTaker && d.type === 'FREE_KICK' && d.direct) {
        this.view.director.setMode('freekick', { bx: d.bx, bz: d.bz, dir: d.team.dir }, true);
      } else if (userIsTaker && d.type === 'CORNER') {
        this.view.director.setMode('corner', { bx: d.bx, bz: d.bz }, true);
      } else if (userIsTaker && d.type === 'PENALTY') {
        this.view.director.setMode('penalty', { side: d.team.dir }, true);
        a.heartbeat();
        hud.banner('PENALTI', 'A/D dirección · W/S altura', 2.5, 'alert');
      } else {
        this.view.director.setMode(defaultPlayCam, {}, true);
      }
      this.syncCameraBasis();
      this.updateScoreboard();
    });
    m.on('setPieceStrike', (d) => {
      if (this.view && this.view.spawnSetPieceRing) {
        const col = d.type === 'PENALTY' ? [1.0, 0.92, 0.52] : d.type === 'CORNER' ? [0.68, 0.95, 1.0] : [1.0, 0.76, 0.34];
        this.view.spawnSetPieceRing(d.x ?? m.ball.x, 0.05, d.z ?? m.ball.z, d.type === 'PENALTY' ? 3.8 : 3.4, col);
      }
    });
    m.on('restart', () => {
      if (this.view.director.mode === 'freekick' || this.view.director.mode === 'corner' || this.view.director.mode === 'penalty') {
        const defaultPlayCam = (m.playerCareerMode && this.view.director.style?.id === 'pro') ? 'pro' : 'tv';
        this.view.director.setMode(defaultPlayCam, {}, false);
      } else {
        this.view.director.params = {};
      }
    });
    m.on('halfTime', (d) => {
      if (d.half === 1 && m.userTeam && m.userTeam.score < m.userTeam.opponent.score) this.halftimeBehind = true;
      hud.banner(d.extraTime ? 'PRÓRROGA' : 'DESCANSO', '', 2.5);
      this.speakCommentary(d.extraTime ? '¡Nos vamos a la prórroga!' : '¡Fin de la primera parte, descanso en el estadio!');
      this.later(2.2, () => { if (this.match === m) { this.audio.music('select'); this.hud.setVisible(false); this.ui.halfTime(); } });
    });
    m.on('fullTime', (d) => {
      const isSpecial = m.targetMode || m.freekickMode || m.gkChallengeMode;
      hud.banner(isSpecial ? 'DESAFÍO COMPLETADO' : 'FINAL DEL PARTIDO', '', 3);
      a.cheer(0.7, 5);
      this.view.excite(0.8, 0.5, 6);
      this.speakCommentary(
        m.targetMode
          ? '¡Se terminó la serie de Tiro al Blanco!'
          : m.freekickMode
            ? '¡Se cerró el Desafío de Faltas!'
            : m.gkChallengeMode
              ? '¡Fin de la serie bajo los tres palos!'
              : '¡Pitazo final del árbitro!',
        'hot',
        true,
      );
      const shootoutWin = !!(d.shootout && m.userTeam && d.winner === m.userTeam);
      const shootoutLoss = !!(d.shootout && m.userTeam && d.winner && d.winner !== m.userTeam);
      if (m.targetMode) {
        this.lastMatchSummary = applyMatchProgression(this.save, {
          mode: 'targets',
          targetScore: m.targetGame ? m.targetGame.score : 0,
          targetHits: m.targetGame ? m.targetGame.hits : 0,
          maxShotKmh: m.maxShotKmh || 0,
        });
        if (this.lastMatchSummary?.leveledUp) a.levelUpFanfare();
      } else if (m.freekickMode) {
        const fk = m.freekickGame || {};
        if ((fk.goals || 0) >= 5 || (fk.topBins || 0) >= 2) this.unlockAch('fk_master');
        this.lastMatchSummary = applyMatchProgression(this.save, {
          mode: 'freekick_challenge',
          freekickScore: fk.score || 0,
          topBinsCount: fk.topBins || 0,
          maxShotKmh: m.maxShotKmh || 0,
        });
        if (this.lastMatchSummary?.leveledUp) a.levelUpFanfare();
      } else if (m.gkChallengeMode) {
        const gc = m.gkChallenge || {};
        if ((gc.saves || 0) >= 5) this.unlockAch('gk_hero');
        this.lastMatchSummary = applyMatchProgression(this.save, {
          mode: 'gk_challenge',
          gkScore: gc.score || 0,
        });
        if (this.lastMatchSummary?.leveledUp) a.levelUpFanfare();
      } else if (m.userTeam && !this.local2p && !m.training) {
        const u = m.userTeam, o = u.opponent;
        if (this.lastCfg.startMode === 'shootout') {
          this.save.recordMatch({ team: u.name, rival: o.name, gf: u.score, ga: o.score, difficulty: this.lastCfg.difficulty, shootoutWin, shootoutLoss });
          if (shootoutWin) this.unlockAch('shootout_win');
        } else {
          this.save.recordMatch({ team: u.name, rival: o.name, gf: u.score, ga: o.score, difficulty: this.lastCfg.difficulty, shootoutWin, shootoutLoss });
          this.checkMatchAchievements(u, o, shootoutWin, false);
        }
        this.lastMatchSummary = applyMatchProgression(this.save, {
          mode: 'match',
          gf: u.score,
          ga: o.score,
          shootoutWin,
          shootoutLoss,
          opponentId: o.data.id,
          maxCombo: m.maxCombo || 0,
          outsideGoals: m.outsideGoalsUser || 0,
          perfectShots: m.perfectShotsUser || 0,
          topBinsCount: m.topBinsCount || 0,
          onFireCount: m.onFireCount || 0,
          maxShotKmh: m.maxShotKmh || 0,
          longestGoalM: m.longestGoalM || 0,
          celebrationBonus: !!m.celebrationBonus,
          goldenHour: !!m.isGoldenHour,
          arcadeMode: m.arcadeMode || 'classic',
          dailyChallenge: this.lastCfg?.dailyChallenge || null,
        });
        if (this.lastMatchSummary?.leveledUp) a.levelUpFanfare();
        if (this.lastCfg.tournament) {
          this.advanceTournament(d.winner ? d.winner.side : null);
        }
        if (this.lastCfg.career && this.save.data.career) {
          const c = this.save.data.career;
          const prevTitles = c.careerStats?.titles || 0;
          const cres = recordPlayedMatch(c, m, d.winner ? d.winner.side : null);
          if (u.score > o.score || shootoutWin) this.unlockAch('career_win');
          if (cres?.leagueChampion) {
            this.unlockAch('league_champ');
            this.save.addTrophy({ name: `Liga Sudamericana (Temp. ${c.season})`, team: u.name });
          }
          if (cres?.cupChampion) this.unlockAch('cup_champ');
          if (cres?.promoted) this.unlockAch('promotion_champ');
          if (cres?.doubleChampion) this.unlockAch('double_champ');
          if ((c.careerStats?.titles || 0) > prevTitles && !cres?.leagueChampion) {
            this.save.addTrophy({ name: `Copa Carrera (Temp. ${c.season})`, team: u.name });
          }
          this.save.save();
        }
        if (this.lastCfg.playerCareerMode && this.activePlayerCareer) {
          const pc = loadPlayerCareer();
          if (pc) {
            const ref = this.activePlayerCareer;
            const proLive = (u.players || []).find((pl) => pl.data && pl.data.isCareerPro)
              || (u.dismissed || []).find((pl) => pl.data && pl.data.isCareerPro)
              || null;
            const proSub = !proLive
              ? (u.subbedOut || []).find((d) => d && d.isCareerPro) || null
              : null;
            const proRef = proLive || proSub;
            const proMs = proRef?.matchStats || {};
            const proGoals = proLive
              ? m.scorers.filter((sc) => !sc.own && !sc.simulatedPrior && sc.scorer === proLive).length
              : (proMs.goals || 0);
            const proAssists = proLive
              ? m.scorers.filter((sc) => !sc.own && !sc.simulatedPrior && sc.assister === proLive).length
              : (proMs.assists || 0);
            const proPasses = proRef ? (proMs.passesOk || 0) : Math.round((u.stats?.passesOk || 0) / 8);
            const proPassAttempts = proRef ? Math.max(proPasses, proMs.passes || proPasses) : proPasses;
            const proDribbles = proMs.skills || 0;
            const proShots = proMs.shots || 0;
            const proTackles = proMs.tackles || 0;
            const proSaves = proMs.saves || 0;
            const proTurnovers = proMs.turnovers || 0;
            const proYellows = proRef?.yellow || 0;
            const proReds = proRef?.sentOff ? 1 : 0;
            const proMinutes = Math.round(proRef?.minutesPlayed || (ref.callupCode === 'suplente' ? Math.max(15, 90 - (ref.entryMinute || 65)) : 90));
            const cleanSheet = o.score === 0;
            const mvpInfo = m.manOfTheMatch ? m.manOfTheMatch() : null;
            const proMotm = !!(mvpInfo && (
              (proLive && mvpInfo.name === proLive.data?.name && mvpInfo.team === u.short) ||
              (proSub && mvpInfo.name === proSub.name && mvpInfo.team === u.short)
            ));
            const liveRating = proRef && Number.isFinite(proRef.matchRating) ? proRef.matchRating : undefined;
            const result = u.score > o.score || shootoutWin ? 'win' : u.score < o.score || shootoutLoss ? 'loss' : 'draw';
            const perf = evaluateMatchPerformance(pc, {
              rating: liveRating,
              goals: proGoals,
              assists: proAssists,
              passes: proPasses,
              passAttempts: proPassAttempts,
              dribbles: proDribbles,
              shots: proShots,
              tackles: proTackles,
              saves: proSaves,
              turnovers: proTurnovers,
              yellows: proYellows,
              reds: proReds,
              cleanSheet,
              motm: proMotm,
              minutes: proMinutes,
              result,
              simulated: false,
            });
            const fx = pc.fixtures.find((f) => f.week === ref.fxWeek && !f.played);
            if (fx) {
              fx.matchStatus = ref.callupCode || 'titular';
              fx.entryMinute = ref.callupCode === 'suplente' ? (ref.entryMinute || 65) : 0;
              if (ref.callupCode === 'suplente' && ref.subObjective && (!fx.matchObjective || !fx.matchObjective.resolved)) {
                fx.matchObjective = { ...ref.subObjective };
              }
            }
            const objective = resolveMatchObjective(pc, fx, perf);
            if (fx) {
              fx.played = true;
              fx.scoreFor = u.score;
              fx.scoreAgainst = o.score;
              fx.goals = perf.goals;
              fx.assists = perf.assists;
              fx.rating = perf.rating;
              fx.shots = perf.shots || 0;
              fx.tackles = perf.tackles || 0;
              fx.saves = perf.saves || 0;
              fx.turnovers = perf.turnovers || 0;
              fx.yellow = perf.yellows || 0;
              fx.red = perf.reds || 0;
              fx.motm = !!perf.motm;
              fx.minutes = perf.minutes || 0;
              fx.playerGoals = perf.goals;
              fx.playerAssists = perf.assists;
              fx.playerRating = perf.rating;
            }
            const justRevealed = advanceScoutingReveal(pc.player, perf.rating >= 7.5 ? 12 : 8);
            if (justRevealed) {
              pc.news.unshift({ week: pc.week, text: `🔍 ¡Scouting completo! Potencial real revelado: ${pc.player.potentialTrue}.` });
            }
            if (perf.leveled) a.levelUpFanfare();
            const valSign = perf.valDelta >= 0 ? '+' : '';
            const roleTag = ref.callupCode === 'suplente' ? `Suplente (${ref.entryMinute || 65}') · ` : '';
            const passAcc = proPassAttempts > 0 ? Math.round((proPasses / proPassAttempts) * 100) : 0;
            this.lastPlayerCareerStats = {
              ...perf,
              passAcc,
              role: ref.callupCode || 'titular',
              entryMinute: ref.entryMinute || 0,
              objectiveLabel: objective?.label || '',
              objectiveCompleted: !!objective?.completed,
              scoutRevealed: justRevealed,
              playerName: pc.player?.name || '',
            };
            this.lastPlayerCareerNote = `${roleTag}${perf.motm ? '🏆 MVP · ' : ''}★${perf.rating.toFixed(1)} · ${perf.goals}G ${perf.assists}A · ${proPasses}/${proPassAttempts} pases (${passAcc}%) · +${perf.xpGain} XP · ${objective?.completed ? '🎯 Objetivo cumplido' : 'Objetivo no cumplido'} · Valor ${valSign}$${perf.valDelta.toFixed(1)}M${perf.leveled ? ' · ¡SUBISTE DE NIVEL!' : ''}${perf.autoUp?.length ? ` · +1 ${perf.autoUp[0]}` : ''}${perf.injury ? ` · 🚑 ${perf.injury.name}` : ''}`;
            const realismRep = m.getRealismReport ? m.getRealismReport() : null;
            if (realismRep) {
              pc.lastRealismReport = { week: ref.fxWeek, ...realismRep };
              pc.realismHistory = [...(pc.realismHistory || []), pc.lastRealismReport].slice(-12);
            }
            recordMatchNarrative(pc, fx, perf, result);
            updateEcosystemAfterMatch(pc, fx, perf, result);
            updateLongTermGoals(pc);
            advanceCareerWeek(pc, perf);
            savePlayerCareer(pc);
          }
          this.activePlayerCareer = null;
        } else {
          this.lastPlayerCareerStats = null;
          this.lastPlayerCareerNote = '';
        }
      }
      this.later(isSpecial ? 1.8 : 3, () => {
        if (this.match !== m) return;
        let track = 'draw';
        if (m.targetMode) track = (m.targetGame?.score || 0) >= 1000 ? 'win' : 'draw';
        else if (m.freekickMode) track = (m.freekickGame?.goals || 0) >= 4 ? 'win' : 'draw';
        else if (m.gkChallengeMode) track = (m.gkChallenge?.saves || 0) >= 4 ? 'win' : 'draw';
        else if (m.userTeam && !this.local2p && d.winner) track = d.winner === m.userTeam ? 'win' : 'lose';
        else if (d.winner) track = 'win';
        this.audio.music(track);
        this.hud.setVisible(false);
        this.ui.fullTime();
      });
    });
  }

  secondHalf() {
    this.ui.hide();
    this.hud.setVisible(true);
    this.audio.music(null);
    if (this.networkMode) {
      this.network.secondHalf();
    } else {
      this.match.startSecondHalf();
    }
    this.input.reset();
    if (this.input2) this.input2.reset();
  }

  pause() {
    if (this.mode !== 'match' || this.paused || this.ui.visible) return;
    this.paused = true;
    this.input.enabled = false;
    if (this.input2) this.input2.enabled = false;
    this.audio.crowdSet(0.15);
    this.ui.pause();
  }

  resume() {
    this.paused = false;
    this.resumedAt = performance.now();
    this.input.reset();
    this.input.enabled = true;
    if (this.input2) { this.input2.reset(); this.input2.enabled = true; }
    this.ui.hide();
    this.audio.crowdSet(0.4);
  }

  onAction(a, e) {
    if (this.mode !== 'match' || !this.match) return;
    const m = this.match;
    if (a === 'pause') {
      if (!this.paused && !this.ui.visible && performance.now() - this.resumedAt > 250) {
        this.ui.skipEvent = e;
        this.pause();
      }
      return;
    }
    if (this.paused || this.ui.visible) return;
    if (this.replay) {
      if (a === 'camNext' || a === 'shield' || a === 'lob') { this.cycleReplayAngle(); this.input.endStep(); return; }
      if (a === 'chip' || a === 'slowmo') { this.cycleReplaySpeed(); this.input.endStep(); return; }
      if (a === 'pass' || a === 'confirm' || a === 'shoot') { this.endReplay(); this.input.endStep(); return; }
      return;
    }
    if (a === 'camNext') {
      this.cycleCameraStyle();
      this.input.endStep();
      return;
    }
    if (a === 'replay' && !this.networkMode && m.state !== STATE.INTRO) {
      this.startReplay('chance', true);
      this.input.endStep();
      return;
    }
    if (a === 'emote1' || a === 'emote2' || a === 'emote3' || a === 'emote4') {
      if (m.state !== STATE.INTRO) this.sendEmote(Number(a.slice(5)) - 1);
      return;
    }
    if (a === 'resetDrill' && m.training) {
      this.setTrainingDrill('reset');
      this.input.endStep();
      return;
    }
    if (m.state === STATE.INTRO && (a === 'pass' || a === 'confirm') && this.introT > 0.6) {
      if (this.networkMode) this.network.beginPlay();
      else this.beginPlay();
      this.input.endStep();
      return;
    }
    if (!this.networkMode && m.state === STATE.GOAL && !this.replay && (a === 'pass' || a === 'confirm') && m.stateT > 1.3 && !m.replayRequested) {
      m.replayRequested = true;
      this.startReplay('goal');
      this.input.endStep();
    }
  }

  beginPlay() {
    const m = this.match;
    if (!m || m.state !== STATE.INTRO) return;
    this.hud.el.banner.hidden = true;
    this.cut();
    const camMode = m.targetMode ? 'targets' : (m.startMode === 'shootout' ? 'penalty' : (m.playerCareerMode ? 'pro' : 'tv'));
    this.view.director.setMode(camMode, m.startMode === 'shootout' ? { side: 1 } : {}, true);
    this.syncCameraBasis();
    m.beginPlay();
    if (m.freekickMode) {
      this.view.director.setMode('freekick', { bx: m.ball.x, bz: m.ball.z, dir: 1 }, true);
    }
  }

  // ---------------------------------------------------------- Repeticiones
  startReplay(reason, manual = false) {
    const m = this.match;
    if (!m || !m.replay) return;
    const goal = reason === 'goal';
    const since = goal ? m.stateT : 0;
    const clip = m.replay.clip(goal ? since + 5.6 : 5.5);
    if (clip.n < 90) { if (goal && !this.networkMode && !manual) m.resumeAfterGoal(); return; }
    const len = clip.n / 60;
    const end = goal ? Math.max(1.5, Math.min(len - 0.05, len - since + 1.1)) : len - 0.25;
    const lastBallX = clip.frames[(Math.max(0, Math.floor(end * 60) - 1)) * FRAME_SIZE];
    const side = lastBallX >= 0 ? 1 : -1;
    const seq = selectReplayAngles(reason);
    const segs = goal
      ? [
          { angle: seq[0] || 'tvzoom', from: Math.max(0, end - 5.2), to: end, speed: 0.8 },
          { angle: seq[1] || 'behind', from: Math.max(0, end - 3.4), to: end, speed: 0.45 },
        ]
      : [{ angle: seq[Math.random() < 0.5 ? 0 : 1] || 'lateral', from: Math.max(0, end - 4.2), to: end, speed: 0.65 }];
    this.replayAngleIdx = Math.max(0, REPLAY_ANGLES.indexOf(segs[0].angle));
    this.replay = { clip, segs, idx: 0, t: segs[0].from, side, goal, manual };
    this.view.director.setMode('replay', { angle: segs[0].angle, goalSide: side }, true);
    this.view.focusOverride = null;
    this.view.ballLast = null;
    const secStr = (clip.n / 60).toFixed(1);
    this.hud.replay(true, manual ? `ÚLTIMA JUGADA (${clip.n}f · ${secStr}s)` : 'REPETICIÓN');
    this.cut();
    this.audio.crowdSet(0.25);
  }

  endReplay() {
    const m = this.match, wasGoal = this.replay && this.replay.goal, wasManual = this.replay && this.replay.manual;
    this.replay = null;
    this.hud.replay(false);
    this.cut();
    this.view.hasPrev = false;
    this.view.ballLast = null;
    if (!this.networkMode) this.view.capture(m);
    const camMode = m.targetMode ? 'targets' : (m.state === STATE.SHOOTOUT ? 'penalty' : ((m.playerCareerMode && this.view.director.style?.id === 'pro') ? 'pro' : 'tv'));
    this.view.director.setMode(camMode, m.state === STATE.SHOOTOUT ? { side: 1 } : {}, true);
    this.syncCameraBasis();
    this.view.focusOverride = null;
    this.audio.crowdSet(0.4);
    this.acc = 0;
    this.input.reset();
    if (this.input2) this.input2.reset();
    if (!this.networkMode && wasGoal && !wasManual && m.state === STATE.GOAL) m.resumeAfterGoal();
  }

  // ------------------------------------------------------------- Bucle
  loop(now) {
    requestAnimationFrame((t) => this.loop(t));
    const elapsed = now - this.last;
    const minMs = this.frameMs > 18 ? this.frameMs - 2.2 : 13.0;
    if (elapsed < minMs) return;
    const dt = Math.min(0.1, Math.max(0, elapsed / 1000));
    this.last = now;
    this.time += dt;
    this.fpsAcc += dt;
    this.fpsSamples++;
    if (this.fpsAcc >= 0.5) {
      this.fpsValue = Math.round(this.fpsSamples / this.fpsAcc);
      this.fpsAcc = 0;
      this.fpsSamples = 0;
      if (this.hud && this.hud.el && this.hud.el.fpsPill && !this.hud.el.fpsPill.hidden) {
        const qLabel = this.save.settings.quality === 'auto' ? `AUTO·${this.autoTier.toUpperCase()}` : this.save.settings.quality.toUpperCase();
        this.hud.el.fpsPill.textContent = `${this.fpsValue} FPS · ${qLabel}`;
      }
    }
    if (this.trailGoldT > 0) this.trailGoldT = Math.max(0, this.trailGoldT - dt);
    const uiOpen = !!(this.ui && this.ui.visible);
    this.input.pollGamepad();
    if (!uiOpen) {
      this._uiWasOpen = false;
      if (this.input2) this.input2.pollGamepad();
    } else {
      if (!this._uiWasOpen) {
        this._uiWasOpen = true;
        if (this.input.resetMenuPad) this.input.resetMenuPad();
      }
      if (!this.input.padListener && this.input.pollMenuNav) {
        const nav = this.input.pollMenuNav(now);
        if (nav && this.ui.onGamepad) this.ui.onGamepad(nav);
      }
    }
    this.governor(dt);
    try {
      if (this.mode === 'match') this.frameMatch(dt);
      else this.frameMenu(dt);
    } catch (e) {
      console.error(e);
      if (!this.crashed) { this.crashed = true; this.showError(e); }
    }
  }

  governor(dt) {
    if (this.mode !== 'match' || this.paused || document.hidden) { this.slowT = 0; this.goodT = 0; return; }
    const q = this.save.settings.quality;
    if (q === 'auto') {
      const idx = Math.max(0, AUTO_ORDER.indexOf(this.autoTier));
      if (dt > 0.033) {
        this.slowT = (this.slowT || 0) + dt;
        this.goodT = 0;
        if (this.slowT > 2.8 && idx > 0) {
          this.slowT = -4;
          this.autoTier = AUTO_ORDER[idx - 1];
          this.applySettings();
        }
      } else if (dt < 0.020) {
        this.goodT = (this.goodT || 0) + dt;
        this.slowT = Math.max(0, (this.slowT || 0) - dt * 2);
        if (this.goodT > 8.0 && idx < AUTO_ORDER.length - 1) {
          this.goodT = 0;
          this.autoTier = AUTO_ORDER[idx + 1];
          this.applySettings();
        }
      } else {
        this.slowT = Math.max(0, (this.slowT || 0) - dt);
        this.goodT = Math.max(0, (this.goodT || 0) - dt * 0.5);
      }
      return;
    }
    this.slowT = dt > 0.048 ? (this.slowT || 0) + dt : Math.max(0, (this.slowT || 0) - dt * 2);
    if (this.slowT > 4.5) {
      this.slowT = -7;
      const idx = AUTO_ORDER.indexOf(q);
      if (idx > 0) {
        this.save.setSetting('quality', AUTO_ORDER[idx - 1]);
        this.applySettings();
      }
    }
  }

  showError(e) {
    const d = document.createElement('div');
    d.className = 'fatal';
    d.textContent = 'Se ha producido un error: ' + (e && e.message ? e.message : e);
    this.els.app.appendChild(d);
  }

  frameMenu(dt) {
    if (!this.menuScene) return;
    this.menuScene.update(dt);
    const s = this.menuScene;
    this.view.setFrames(s.a, 0, s.b, 0);
    this.view.draw(1, dt, this.time, { hideMarks: true });
  }

  makeSprayFromPos(dir, bx, bz, isPenalty) {
    if (isPenalty) return { x: bx, z: bz, alpha: 1, fade: false };
    const gx = dir * PITCH.HL;
    const dGoal = Math.hypot(gx - bx, bz);
    if (dGoal > 40) return { x: bx, z: bz, alpha: 1, fade: false };
    const ang = Math.atan2(-bz * 0.85, gx - bx);
    return {
      x: bx, z: bz,
      wallX: bx + Math.cos(ang) * 9.15,
      wallZ: bz + Math.sin(ang) * 9.15,
      wallAngle: ang,
      wallLen: dGoal < 25 ? 2.6 : 2.0,
      alpha: 1, fade: false,
    };
  }

  buildSprayOverlay(m) {
    if (this.networkMode) return this.onlineSpray;
    return m.sprayInfo || null;
  }

  buildSetPieceArc(m, p, chargePower, chargeType) {
    const sp = m.setPiece;
    if (!sp || (m.state !== STATE.FREE_KICK && m.state !== STATE.CORNER)) return null;
    const bx = m.ball.x, bz = m.ball.z;
    const ang = p.facing;
    const fx = Math.cos(ang), fz = Math.sin(ang);
    const nx = -fz, nz = fx;
    const pad = !!(this.input.padUsing && this.input.isPadDown);
    const isFinesse = this.input.down('finesse') || (pad ? this.input.isPadDown('feint') : this.input.down('shield'));
    const isPower = this.input.down('powerShot') || (pad && this.input.isPadDown('switch') && this.input.isPadDown('feint'));
    const isOutside = this.input.down('outsideShot') || (pad && this.input.isPadDown('shield'));
    const pow = chargePower ?? 0.5;
    let dist = 16, curve = 0, maxH = 2.2, dip = 0.25;
    if (m.state === STATE.CORNER) {
      dist = pow < 0.35 ? 11.5 : pow < 0.72 ? 16.5 : 22.0;
      const sideSign = sp.team.dir * Math.sign(bz || 1);
      curve = isFinesse ? -2.4 * sideSign : 0.9 * sideSign;
      maxH = 2.8 + pow * 1.1;
      dip = 0.2;
    } else {
      const gx = sp.team.dir * PITCH.HL;
      const dGoal = Math.hypot(gx - bx, bz);
      if (!sp.direct && dGoal >= 31) return null;
      dist = Math.min(31, Math.max(12, dGoal + 1.2));
      const underWall = chargeType === 'shoot' && pow < 0.25 && !isFinesse && !isPower && !isOutside;
      if (underWall) {
        curve = 0; maxH = 0.22; dip = 0.05;
      } else {
        const s = Math.sign(bz || 1);
        curve = isOutside ? -1.9 * s : isPower ? 0.25 * s : isFinesse ? 2.1 * s : 1.0 * s;
        maxH = 1.65 + pow * 1.55;
        dip = isPower ? 0.55 : 0.32;
      }
    }
    const pts = [];
    const n = 12;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const along = dist * u;
      const lat = curve * u * u;
      const h = Math.max(0.025, 0.14 + Math.sin(u * Math.PI) * maxH - u * u * dip);
      pts.push({
        x: bx + fx * along + nx * lat,
        y: h,
        z: bz + fz * along + nz * lat,
        s: 0.34 + (1 - u) * 0.2,
        a: (1 - u * 0.42) * 0.85,
      });
    }
    const underWall = m.state === STATE.FREE_KICK && chargeType === 'shoot' && pow < 0.25 && !isFinesse && !isPower && !isOutside;
    pts.color = underWall
      ? [0.95, 0.97, 1.0]
      : isOutside
        ? [0.98, 0.78, 0.2]
        : isPower
          ? [0.98, 0.3, 0.38]
          : isFinesse
            ? [0.22, 0.74, 0.97]
            : [1, 0.86, 0.2];
    return pts;
  }

  frameMatch(dt) {
    const m = this.match, view = this.view;
    if (!m) return;

    if (this.networkMode) {
      this.frameOnlineMatch(dt);
      return;
    }

    if (this.goalSlowMoT > 0) this.goalSlowMoT = Math.max(0, this.goalSlowMoT - dt);
    const simDt = !this.paused && !this.replay && this.goalSlowMoT > 0 && m.state === STATE.GOAL ? dt * 0.38 : dt;

    let alpha = 1;
    if (this.replay) {
      this.frameReplay(dt);
    } else {
      if (!this.paused) {
        if (m.state === STATE.INTRO) {
          this.introT += dt;
          if (this.introT > 6) this.beginPlay();
        }
        this.acc += simDt;
        let n = 0;
        while (this.acc >= SIM_DT && n < 4) {
          m.step(SIM_DT);
          view.capture(m);
          this.acc -= SIM_DT;
          n++;
          if (m.replayRequest) break;
        }
        if (n === 4) this.acc = 0;
        alpha = this.acc / SIM_DT;
        if (m.replayRequest) {
          const rq = m.replayRequest;
          m.replayRequest = null;
          this.startReplay(rq.reason);
          if (this.replay) { this.frameReplay(0); this.afterFrame(dt); return; }
        }
        const hl = m.currentHalfLen ? m.currentHalfLen() : m.halfLen;
        const closeScore = Math.abs(m.teams[0].score - m.teams[1].score) <= 1;
        const lateMatch = m.half >= 2 && m.time > hl * 0.72;
        const ballSpd = Math.hypot(m.ball.vx || 0, m.ball.vz || 0);
        const speedBoost = Math.min(0.22, ballSpd / 110);
        const liveTension = Math.min(1.2,
          (m.epicTime ? 0.95 : 0) +
          (m.addedAnnounced ? 0.55 : lateMatch && closeScore ? 0.42 : 0) +
          Math.abs(m.momentum || 0) * 0.42 +
          speedBoost
        );
        const homeBias = m.possession ? (m.possession.side === 0 ? 0.85 : 0.35) : 0.55;
        this.audio.crowdTick(dt, m.state === STATE.PLAYING, homeBias, liveTension);
        this.crowdT -= dt;
        if (this.crowdT <= 0 && m.state === STATE.PLAYING) {
          this.crowdT = 0.5;
          const bx = Number.isFinite(m.ball.x) ? m.ball.x : 0;
          const halfField = m.isFutsal ? 24 : 52.5;
          const danger = Math.max(0, (Math.abs(bx) - halfField * 0.42) / (halfField * 0.58));
          const intensity = Math.min(1.25, 0.3 + danger * 0.52 + (closeScore ? 0.12 : 0) + speedBoost * 0.8);
          this.audio.crowdSet(intensity, liveTension * 0.88);
        }
      }

      const ballDef = getBallDef(m.ballStyle || 'clasico');
      const overlay = {
        controlled: -1,
        controlled2: -1,
        trailGold: false,
        ballTrailColor: null,
        powerups: [],
        targets: m.targetGame ? m.targetGame.targets : null,
        onFirePlayers: [],
        ultimatePlayers: [],
        bigHead: false,
        ballScale: 1,
        topBinsActive: !!(m.freekickMode || m.state === STATE.FREE_KICK),
        goalCeleb: m.state === STATE.GOAL,
        isKickoff: m.state === STATE.KICKOFF,
        isIntro: m.state === STATE.INTRO,
        spray: this.buildSprayOverlay(m),
      };
      const buildOverlay = (p, user, inp, isP2) => {
        if (!p || m.state === STATE.GOAL || m.state === STATE.INTRO) return;
        if (isP2) overlay.controlled2 = m.roster.indexOf(p);
        else overlay.controlled = m.roster.indexOf(p);
        const sp = m.setPiece;
        const taking = sp && sp.taker === p;
        const rawMove = inp.move;
        const inPenShootout = m.state === STATE.SHOOTOUT && m.shootout && m.shootout.phase === 'ready' && m.shootout.taker === p;
        const inMatchPen = taking && sp.type === 'PENALTY' && !sp.penRunup;
        const mv = inPenShootout || inMatchPen || !user ? rawMove : user.cameraMovement(p, rawMove);
        const aimX = (mv.x || mv.z) ? mv.x : (user && user.charge ? (user.charge.aimX || 0) : 0);
        const aimZ = (mv.x || mv.z) ? mv.z : (user && user.charge ? (user.charge.aimZ || 0) : 0);
        const hasAim = !!(aimX || aimZ);
        if (!isP2 && (inPenShootout || inMatchPen) && user) {
          const dir = p.team.dir || 1;
          const pow = user.charge ? user.power : 0;
          const over = pow > 0.90;
          const sweet = pow >= 0.55 && pow <= 0.86;
          const col = over ? [1.0, 0.36, 0.28] : sweet ? [0.28, 1.0, 0.56] : [0.35, 1.0, 0.92];
          overlay.penTarget = {
            x: dir * (PITCH.HL - 0.14),
            y: user.penAimY ?? 0.88,
            z: user.penAimZ ?? 0,
            scale: over ? 1.28 : sweet ? 0.88 : 1.02,
            color: col,
          };
          if (inPenShootout && !overlay.spray) {
            overlay.spray = { x: m.ball.x, z: m.ball.z, alpha: 0.92 };
          }
        } else if (taking || (user && user.charge)) {
          const ang = taking || !hasAim ? p.facing : Math.atan2(aimZ, aimX);
          const aim = { x: m.ball.x, z: m.ball.z, angle: ang, power: user ? user.power : 0 };
          if (isP2) overlay.aim2 = aim; else overlay.aim = aim;
          if (!isP2 && taking && !overlay.arc) {
            overlay.arc = this.buildSetPieceArc(m, p, user ? user.power : null, user && user.charge ? user.charge.type : null);
            if (overlay.arc && overlay.arc.length && (m.state === STATE.CORNER || (m.state === STATE.FREE_KICK && !sp.direct))) {
              const last = overlay.arc[overlay.arc.length - 1];
              overlay.dropZone = {
                x: clamp(last.x, -PITCH.HL + 1.5, PITCH.HL - 1.5),
                z: clamp(last.z, -PITCH.HW + 1.5, PITCH.HW - 1.5),
                scale: m.state === STATE.CORNER ? 4.3 : 3.6,
                color: overlay.arc.color || [1.0, 0.86, 0.3],
              };
            }
          }
        }
        if (m.ball.owner === p && m.state === STATE.PLAYING && !m.ball.held) {
          const t = findPassTarget(m, p, aimX, aimZ, user ? user.power : 0.3);
          if (t) {
            if (isP2) overlay.target2 = m.roster.indexOf(t);
            else overlay.target = m.roster.indexOf(t);
          }
          if (!(user && user.charge) && hasAim) {
            const ang = Math.atan2(aimZ, aimX);
            const aim = { x: m.ball.x, z: m.ball.z, angle: ang, power: 0.08 };
            if (isP2) overlay.aim2 = aim; else overlay.aim = aim;
          }
        }
      };

      buildOverlay(m.controlled, this.user, this.input, false);
      if (this.local2p && m.remoteControlled) {
        buildOverlay(m.remoteControlled, this.user2, this.input2, true);
      }

      if (view.director.mode === 'tv' || view.director.mode === 'pro') {
        const dp = view.director.params;
        dp.epicTime = !!m.epicTime;
        dp.tension = m.epicTime ? 0.9 : (m.addedAnnounced ? 0.72 : Math.max(0, (Math.abs(m.ball.x) - 28) / 24) * 0.5);
        dp.fovDelta = m.epicTime ? -1.4 : 0;
        const cp = m.controlled;
        if (cp && (view.director.mode === 'pro' || view.director.style?.id === 'pro')) {
          dp.px = cp.x;
          dp.pz = cp.z;
          dp.facing = cp.facing;
          dp.goalDir = cp.team ? cp.team.dir : 1;
          dp.sprint = cp.intent?.sprint && cp.speed > 4.2 ? clamp((cp.speed - 4.2) / 4.2, 0, 1) : 0;
        }
      }
      if (m.state === STATE.GOAL && m.celebHero) {
        const h = m.celebHero;
        view.focusOverride = { x: h.x, y: 1, z: h.z };
      } else view.focusOverride = null;
      view.draw(this.paused ? 1 : alpha, this.paused ? 0 : simDt, this.time, overlay);
      this.syncCameraBasis();
    }
    this.afterFrame(dt);
  }

  frameOnlineMatch(dt) {
    const m = this.match, view = this.view;
    this.network.flushInput(performance.now(), this.input);
    if (m.state === STATE.INTRO) this.introT += dt;

    if (this.replay) {
      this.frameReplay(dt);
    } else {
      if (this.onlineSpray && this.onlineSpray.fade) {
        this.onlineSpray.alpha = Math.max(0, (this.onlineSpray.alpha ?? 1) - dt / 8.5);
        if (this.onlineSpray.alpha <= 0) this.onlineSpray = null;
      }
      this.audio.crowdTick(dt, m.state === STATE.PLAYING);
      this.crowdT -= dt;
      if (this.crowdT <= 0 && m.state === STATE.PLAYING) {
        this.crowdT = 0.6;
        const bx = Number.isFinite(m.ball.x) ? m.ball.x : 0;
        const danger = Math.max(0, (Math.abs(bx) - 25) / 27);
        this.audio.crowdSet(0.35 + danger * 0.35);
      }

      let alpha = 1;
      const snaps = this.onlineSnaps;
      if (snaps.length >= 2 && this.onlineClockOffset !== null) {
        const renderStMs = (performance.now() - this.onlineClockOffset) - this.onlineInterpDelay;
        let idx = 0;
        while (idx < snaps.length - 2 && snaps[idx + 1].stMs <= renderStMs) idx++;
        const a = snaps[idx], b = snaps[idx + 1];
        if (idx > 0) snaps.splice(0, idx);
        view.setOnlineFrames(a.frame, b.frame);
        const span = Math.max(1, b.stMs - a.stMs);
        alpha = Math.max(0, Math.min(1.22, (renderStMs - a.stMs) / span));
      } else if (snaps.length === 1) {
        view.setOnlineFrames(snaps[0].frame, snaps[0].frame);
        alpha = 1;
      } else {
        alpha = Math.min(1, (performance.now() - this.onlineSnapAt) / 16.67);
      }
      const isGuest = this.networkMode === 'guest';
      const meta = this.onlineMeta || {};
      const myPlayer = isGuest ? m.remoteControlled : m.controlled;
      const otherPlayer = isGuest ? m.controlled : m.remoteControlled;
      const myCharge = isGuest ? meta.ch1 : meta.ch0;
      const myTarget = isGuest ? meta.pt1 : meta.pt0;

      const overlay = {
        controlled: -1,
        controlled2: -1,
        trailGold: this.trailGoldT > 0,
        goalCeleb: m.state === STATE.GOAL,
        isKickoff: m.state === STATE.KICKOFF,
        isIntro: m.state === STATE.INTRO,
        spray: this.buildSprayOverlay(m),
      };
      if (m.state !== STATE.GOAL && m.state !== STATE.INTRO) {
        if (myPlayer) {
          overlay.controlled = m.roster.indexOf(myPlayer);
          const taking = m.setPiece && m.setPiece.taker === myPlayer;
          if (taking || myCharge) {
            const mv = this.input.move;
            const ang = taking || !(mv.x || mv.z) ? myPlayer.facing : Math.atan2(mv.z, mv.x);
            overlay.aim = { x: m.ball.x, z: m.ball.z, angle: ang, power: myCharge ? myCharge.power : 0 };
            if (taking) overlay.arc = this.buildSetPieceArc(m, myPlayer, myCharge ? myCharge.power : null, myCharge ? myCharge.type : null);
          }
          if (myTarget >= 0) overlay.target = myTarget;
        }
        if (otherPlayer) {
          overlay.controlled2 = m.roster.indexOf(otherPlayer);
        }
      }

      if (m.state === STATE.GOAL && m.celebHero) {
        view.focusOverride = { x: m.celebHero.x, y: 1, z: m.celebHero.z };
      } else view.focusOverride = null;

      view.draw(alpha, dt, this.time, overlay);
    }
    this.afterFrame(dt);
  }

  afterFrame(dt) {
    const m = this.match;
    const isGuest = this.networkMode === 'guest';
    const meta = this.onlineMeta || {};
    const angle = REPLAY_ANGLES[this.replayAngleIdx] || 'tvzoom';
    const speed = REPLAY_SPEEDS[this.replaySpeedIdx] || 0.75;
    this.hud.update(dt, m, this.user, !!this.replay, {
      local2p: this.local2p,
      user2: this.user2,
      onlineRole: this.networkMode,
      pingMs: this.network.pingMs,
      onlineCharge: this.networkMode ? (isGuest ? meta.ch1 : meta.ch0) : null,
      touchOn: this.isTouchControlsOn(),
      slowMoSpectacular: this.goalSlowMoT > 0,
      replayMeta: this.replay ? `${REPLAY_ANGLE_NAMES[angle] || angle} · ${speed}x` : '',
    });
    if (Math.floor(this.time) !== this.sbSec) { this.sbSec = Math.floor(this.time); this.updateScoreboard(); }
  }

  frameReplay(dt) {
    const r = this.replay, view = this.view;
    const seg = r.segs[r.idx];
    const speedMul = REPLAY_SPEEDS[this.replaySpeedIdx] || seg.speed;
    r.t += dt * speedMul;
    if (r.t >= seg.to) {
      r.idx++;
      if (r.idx >= r.segs.length) { this.endReplay(); this.view.draw(1, dt, this.time, { hideMarks: true }); return; }
      const nx = r.segs[r.idx];
      r.t = nx.from;
      this.replayAngleIdx = Math.max(0, REPLAY_ANGLES.indexOf(nx.angle));
      view.director.setMode('replay', { angle: nx.angle, goalSide: r.side }, true);
      view.ballLast = null;
      this.cut();
    }
    const f = r.t * 60;
    const i0 = Math.min(r.clip.n - 2, Math.max(0, Math.floor(f)));
    view.setFrames(r.clip.frames, i0 * FRAME_SIZE, r.clip.frames, (i0 + 1) * FRAME_SIZE);
    view.draw(Math.min(1, f - i0), dt, this.time, { hideMarks: true, trailGold: this.trailGoldT > 0 });
  }
}
