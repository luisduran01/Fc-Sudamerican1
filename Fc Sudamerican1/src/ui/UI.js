// Menús del juego: menú principal, selección de equipos, formación y tácticas,
// ajustes del partido, multijugador (online WebSocket + 2 jugadores local), pausa, descanso y final.

import {
  TEAMS, SA_FUTSAL_TEAMS, getFutsalTeam, LEAGUES, getLeague, teamsByLeague, POS_LABEL, ATTR_KEYS, ATTR_LABELS,
  CUSTOM_CLUB_DEFAULT, sanitizeCustomClub, buildCustomClubTeam, syncCustomClub,
} from '../data/TeamsData.js';
import { TURF_CONDITIONS } from '../core/Config.js';
import { FORMATIONS, FORMATION_NAMES, FUTSAL_FORMATIONS, FUTSAL_FORMATION_NAMES, pickLineup, findBestSubstitute } from '../data/Formations.js';
import { MENTALITIES, SLIDERS, DIFFICULTIES, DIFFICULTY_ORDER, tacticsFromStyle, presetForMentality } from '../match/Tactics.js';
import {
  CONTROLS_HELP,
  GAMEPAD_PRESETS,
  GAMEPAD_ACTIONS,
  gamepadButtonLabel,
} from '../core/Input.js';
import { FUTSAL_CATEGORIES, FUTSAL_SKILLS } from '../match/FutsalSkills.js';
import { CAMERA_STYLES } from '../render/Camera.js';
import { ACHIEVEMENTS } from '../core/SaveSystem.js';
import { crestURL, clearCrestCache } from '../render/Crests.js';
import { clamp } from '../core/MathUtils.js';
import { renderCareerHub } from './CareerUI.js';
import { renderPlayerCareerHub } from './PlayerCareerUI.js';
import { loadPlayerCareer } from '../career/CareerSave.js';
import { evaluateNarrativeTrigger } from '../career/NarrativeSystem.js';
import { playCinematic } from './CinematicEngine.js';
import {
  ARCADE_MODES, MUTATORS, getArcadeMode, BALLS, getBallDef, SHOP_THEMES,
  SKILL_NODES, STREAK_REWARDS, PACKS, RARITY_LABEL, CARDS_CATALOG,
  levelFromXp, ensureMetaState, getDailyChallenge, canClaimDailyStreak,
  claimDailyStreak, buyBall, buyTheme, upgradeSkill, openPack, claimMission,
  getNemesisInfo,
} from '../core/Progression.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DURATIONS = [2, 3, 5, 8, 10];
const QUALITIES = [
  ['auto', 'AUTO (RECOMENDADO)'],
  ['ultrabaja', 'ULTRA BAJA (PC ANTIGUO)'],
  ['baja', 'BAJA'],
  ['media', 'MEDIA'],
  ['alta', 'ALTA'],
];
const TIEBREAKERS = [
  ['none', 'SIN DESEMPATE'],
  ['extra', 'PRÓRROGA'],
  ['penalties', 'PENALTIS'],
  ['extra_penalties', 'PRÓRROGA + PENALTIS'],
];
const TOUCH_OPTS = [['auto', 'AUTOMÁTICO'], ['on', 'ACTIVADO'], ['off', 'DESACTIVADO']];
const REPLAY_SPEEDS = [[0.35, '0.35x LENTA'], [0.75, '0.75x NORMAL'], [1.0, '1.0x DIRECTO']];
const WEATHER = [
  ['dia', 'DÍA'], ['despejado', 'DESPEJADO'], ['soleado', 'SOLEADO'], ['tarde', 'TARDE'],
  ['noche', 'NOCHE'], ['lluvia', 'LLUVIA'], ['nieve', 'NIEVE'], ['dinamico', 'DINÁMICO (CLIMA VIVO)'],
];

function bar(label, value) {
  return `<div class="stat"><span class="stat-l">${label}</span><span class="stat-b"><i style="width:${value}%"></i></span><span class="stat-v">${value}</span></div>`;
}

function kitSwatch(k) {
  const pat = {
    stripes: `repeating-linear-gradient(90deg, ${k.shirt} 0 14%, ${k.accent} 14% 28%)`,
    pinstripes: `repeating-linear-gradient(90deg, ${k.shirt} 0 12%, ${k.accent} 12% 15%)`,
    hoops: `repeating-linear-gradient(180deg, ${k.shirt} 0 16%, ${k.accent} 16% 32%)`,
    halves: `linear-gradient(90deg, ${k.shirt} 50%, ${k.accent} 50%)`,
    sash: `linear-gradient(125deg, ${k.shirt} 40%, ${k.accent} 40% 60%, ${k.shirt} 60%)`,
    band: `linear-gradient(180deg, ${k.shirt} 35%, ${k.accent} 35% 55%, ${k.shirt} 55%)`,
  }[k.pattern] || k.shirt;
  const sleeve = k.pattern === 'sleeves' ? k.accent : k.shirt;
  return `<span class="kit"><i class="kit-sl" style="background:${sleeve}"></i><i class="kit-body" style="background:${pat}"></i><i class="kit-sl" style="background:${sleeve}"></i><i class="kit-sh" style="background:${k.shorts}"></i></span>`;
}

export class UI {
  constructor(root, game) {
    this.root = root;
    this.game = game;
    this.screen = null;
    this.actions = {};
    this.back = null;
    this.focusIdx = 0;
    this.state = {};
    this.rebinding = null;
    this.rebindingPad = null;
    this._unsubNet = null;
    root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (!el || !this.root.contains(el)) return;
      const nav = el.closest('[data-nav]');
      if (nav) this.focus(this.navs().indexOf(nav), false, true);
      this.run(el.dataset.act, el.dataset.player || el.dataset.arg, el, e);
    });
    root.addEventListener('mousemove', (e) => {
      const nav = e.target.closest('[data-nav]');
      if (nav) {
        const i = this.navs().indexOf(nav);
        if (i >= 0 && i !== this.focusIdx) this.focus(i, true, true);
      }
    });
    root.addEventListener('input', (e) => {
      const el = e.target.closest('[data-input]');
      if (el) this.run(el.dataset.input, el.value, el);
    });
    root.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-slider]');
      if (!el || !this.root.contains(el)) return;
      this.dragSlider = el.dataset.slider;
      if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
      this.run('slider', el.dataset.slider, el, e);
    });
    root.addEventListener('pointermove', (e) => {
      if (this.dragSlider) {
        const el = this.root.querySelector(`[data-slider="${this.dragSlider}"]`);
        if (el) this.run('slider', this.dragSlider, el, e);
      }
    });
    window.addEventListener('pointerup', () => { this.dragSlider = null; });
    window.addEventListener('keydown', (e) => this.onKey(e));
    this.mountQuickVolume();
  }

  mountQuickVolume() {
    if (typeof document === 'undefined' || document.getElementById('qvol-wrap')) return;
    const wrap = document.createElement('div');
    wrap.id = 'qvol-wrap';
    wrap.className = 'qvol-wrap';
    const curMaster = () => Math.round(clamp(Number(this.game.save.settings.master ?? 0.35), 0, 1) * 100);
    const iconFor = (pct) => (pct <= 0 ? '🔇' : pct < 40 ? '🔈' : pct < 75 ? '🔉' : '🔊');
    const pct0 = curMaster();
    wrap.innerHTML = `
      <button type="button" class="qvol-btn" id="qvol-toggle" aria-label="Control de volumen" title="Volumen">
        <span id="qvol-ico">${iconFor(pct0)}</span>
      </button>
      <div class="qvol-panel" id="qvol-panel" hidden>
        <div class="qvol-row">
          <span class="qvol-lbl">VOL</span>
          <input type="range" min="0" max="100" step="5" value="${pct0}" id="qvol-slider" aria-label="Volumen general">
          <b id="qvol-val">${pct0}%</b>
        </div>
        <div class="qvol-actions">
          <button type="button" class="qvol-mini" data-qv="down">−10%</button>
          <button type="button" class="qvol-mini" data-qv="mute">Silenciar</button>
          <button type="button" class="qvol-mini" data-qv="up">+10%</button>
        </div>
      </div>
    `;
    document.body.appendChild(wrap);
    const panel = wrap.querySelector('#qvol-panel');
    const slider = wrap.querySelector('#qvol-slider');
    const valEl = wrap.querySelector('#qvol-val');
    const icoEl = wrap.querySelector('#qvol-ico');
    const toggle = wrap.querySelector('#qvol-toggle');
    let lastNonZero = pct0 > 0 ? pct0 : 35;

    const applyPct = (pct) => {
      const p = clamp(Math.round(Number(pct) || 0), 0, 100);
      if (p > 0) lastNonZero = p;
      this.game.save.setSetting('master', Math.round(p) / 100);
      this.game.applySettings();
      slider.value = String(p);
      valEl.textContent = `${p}%`;
      icoEl.textContent = iconFor(p);
    };
    this._syncQuickVol = () => {
      const p = curMaster();
      slider.value = String(p);
      valEl.textContent = `${p}%`;
      icoEl.textContent = iconFor(p);
    };

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      this._syncQuickVol();
      panel.hidden = !panel.hidden;
    });
    slider.addEventListener('input', (e) => {
      e.stopPropagation();
      applyPct(slider.value);
    });
    wrap.addEventListener('pointerdown', (e) => e.stopPropagation());
    wrap.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('[data-qv]');
      if (!b) return;
      e.stopPropagation();
      const act = b.dataset.qv;
      const now = curMaster();
      if (act === 'down') applyPct(now - 10);
      else if (act === 'up') applyPct(now + 10);
      else if (act === 'mute') applyPct(now > 0 ? 0 : lastNonZero);
    });
    document.addEventListener('click', (e) => {
      if (!panel.hidden && !wrap.contains(e.target)) panel.hidden = true;
    });
  }

  get visible() {
    return !!this.screen;
  }

  clearNetSub() {
    if (this._unsubNet) {
      this._unsubNet();
      this._unsubNet = null;
    }
  }

  navs() {
    return Array.from(this.root.querySelectorAll('[data-nav]')).filter((n) => !n.closest('[hidden]'));
  }

  focus(i, silent, noScroll) {
    const list = this.navs();
    if (!list.length) return;
    this.focusIdx = clamp(i, 0, list.length - 1);
    list.forEach((n, k) => n.classList.toggle('focus', k === this.focusIdx));
    const el = list[this.focusIdx];
    if (!noScroll && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    if (!silent) this.game.audio.ui('move');
  }

  run(name, arg, el, event) {
    const fn = this.actions[name];
    if (fn) fn(arg, el, event);
  }

  onKey(e) {
    if (!this.screen || e === this.skipEvent) return;
    if (this.rebindingPad) {
      if (e.code === 'Escape') {
        e.preventDefault();
        this.game.input.captureNextGamepadButton(null);
        this.rebindingPad = null;
        this.controls(this._controlsBack);
        return;
      }
    }
    if (this.rebinding) {
      e.preventDefault();
      if (e.code === 'Escape') {
        this.rebinding = null;
        this.controls(this._controlsBack);
        return;
      }
      this.game.input.rebind(this.rebinding, e.code);
      this.game.save.setSetting('controls', this.game.input.bindings());
      this.rebinding = null;
      this.controls(this._controlsBack);
      return;
    }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' && e.target.type !== 'range') {
      if (e.code === 'Enter' && e.target.hasAttribute('data-mp-code')) {
        e.preventDefault();
        this.run('join-code');
      }
      return;
    }
    const list = this.navs();
    const cur = list[this.focusIdx];
    const k = e.code;
    const up = k === 'ArrowUp' || k === 'KeyW', down = k === 'ArrowDown' || k === 'KeyS';
    const left = k === 'ArrowLeft' || k === 'KeyA', right = k === 'ArrowRight' || k === 'KeyD';
    if (this.actions.any && !e.repeat && k !== 'F11' && k !== 'F12' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); this.run('any'); return; }
    if (up || down || left || right) {
      const dir = up ? 'up' : down ? 'down' : left ? 'left' : 'right';
      if (this.navigate(dir)) e.preventDefault();
    } else if (k === 'Enter' || k === 'Space') {
      e.preventDefault();
      if (cur && cur.dataset.act) { this.run(cur.dataset.act, cur.dataset.player || cur.dataset.arg, cur); }
      else this.run('enter');
    } else if (k === 'KeyY' && !e.repeat && this.actions['quick-sub']) {
      e.preventDefault();
      this.run('quick-sub', undefined, cur);
    } else if (k === 'Escape' || k === 'Backspace') {
      if (this.back) { e.preventDefault(); this.game.audio.ui('back'); this.back(); }
    }
  }

  navigate(dir) {
    const list = this.navs();
    const cur = list[this.focusIdx];
    if (!list.length) return false;
    const up = dir === 'up', down = dir === 'down', left = dir === 'left', right = dir === 'right';
    if (up || down) {
      const r = cur ? cur.getBoundingClientRect() : null;
      if (!r) { this.focus(0); return true; }
      let best = -1, bs = 1e9;
      list.forEach((n, i) => {
        if (n === cur) return;
        const q = n.getBoundingClientRect();
        const dy = (q.top + q.height / 2) - (r.top + r.height / 2);
        if ((down && dy <= 4) || (up && dy >= -4)) return;
        const dx = Math.abs((q.left + q.width / 2) - (r.left + r.width / 2));
        const s = Math.abs(dy) + dx * 0.6;
        if (s < bs) { bs = s; best = i; }
      });
      if (best >= 0) { this.focus(best); return true; }
      return false;
    }
    if (!cur) { this.focus(0); return true; }
    const adj = cur.dataset.adj;
    if (adj) { this.run(adj, right ? 1 : -1, cur); this.game.audio.ui('move'); return true; }
    const r = cur.getBoundingClientRect();
    let best = -1, bs = 1e9;
    list.forEach((n, i) => {
      if (n === cur) return;
      const q = n.getBoundingClientRect();
      const dx = (q.left + q.width / 2) - (r.left + r.width / 2);
      if ((right && dx <= 4) || (left && dx >= -4)) return;
      const dy = Math.abs((q.top + q.height / 2) - (r.top + r.height / 2));
      const s = Math.abs(dx) + dy * 2.5;
      if (s < bs) { bs = s; best = i; }
    });
    if (best >= 0) { this.focus(best); return true; }
    return false;
  }

  onGamepad(nav) {
    if (!this.screen || this.rebinding || this.rebindingPad) return;
    if (this.actions.any) {
      if (nav === 'confirm' || nav === 'start' || nav === 'special' || nav === 'alt') {
        this.run('any');
      }
      return;
    }
    const list = this.navs();
    const cur = list[this.focusIdx];
    if (nav === 'up' || nav === 'down' || nav === 'left' || nav === 'right') {
      this.navigate(nav);
    } else if (nav === 'confirm') {
      if (cur && cur.dataset.act && !cur.disabled) {
        this.run(cur.dataset.act, cur.dataset.player || cur.dataset.arg, cur);
      } else {
        this.run('enter');
      }
    } else if (nav === 'start') {
      if (this.screen === 'pause' && this.actions.resume) this.run('resume');
      else if (this.actions.done) this.run('done');
      else if (this.actions.start) this.run('start');
      else if (cur && cur.dataset.act && !cur.disabled) {
        this.run(cur.dataset.act, cur.dataset.player || cur.dataset.arg, cur);
      } else this.run('enter');
    } else if (nav === 'back') {
      if (this.back) {
        this.game.audio.ui('back');
        this.back();
      }
    } else if (nav === 'special') {
      if (this.actions['quick-sub']) this.run('quick-sub', undefined, cur);
      else if (this.actions.special) this.run('special', undefined, cur);
    } else if (nav === 'alt') {
      if (this.actions['reset-xi']) this.run('reset-xi');
      else if (this.actions.alt) this.run('alt', undefined, cur);
    } else if (nav === 'prevTab' || nav === 'nextTab') {
      const dir = nav === 'nextTab' ? 1 : -1;
      if (cur && cur.dataset.adj) {
        this.run(cur.dataset.adj, dir, cur);
        this.game.audio.ui('move');
        return;
      }
      if (nav === 'prevTab' && this.actions.prevTab) {
        this.run('prevTab', -1, cur);
        this.game.audio.ui('move');
        return;
      }
      if (nav === 'nextTab' && this.actions.nextTab) {
        this.run('nextTab', 1, cur);
        this.game.audio.ui('move');
        return;
      }
      const tabActive = this.root.querySelector('.tab.on, .league-tab.on, .ltab.on, .mode-tab.on, [data-act="tab"].on, [data-act="league"].on');
      if (tabActive && tabActive.parentElement) {
        const siblings = Array.from(tabActive.parentElement.querySelectorAll('[data-act]'));
        const idx = siblings.indexOf(tabActive);
        if (idx >= 0 && siblings.length > 1) {
          const next = siblings[(idx + dir + siblings.length) % siblings.length];
          this.run(next.dataset.act, next.dataset.player || next.dataset.arg, next);
          this.game.audio.ui('move');
          return;
        }
      }
      this.navigate(dir > 0 ? 'right' : 'left');
    }
  }

  /** Genera una clave estable para restaurar el scroll de cualquier contenedor al redibujar la misma pantalla. */
  _scrollKeyMap() {
    const map = new Map();
    const counters = new Map();
    const all = [this.root, ...Array.from(this.root.querySelectorAll('*'))];
    for (const el of all) {
      let key;
      if (el === this.root) key = '__root__';
      else if (el.dataset && el.dataset.scrollId) key = `#data:${el.dataset.scrollId}`;
      else if (el.id) key = `#id:${el.id}`;
      else {
        const cls = (typeof el.className === 'string' && el.className.trim())
          ? el.className.trim().split(/\s+/).filter((c) => c !== 'focus' && c !== 'on' && c !== 'sel' && c !== 'selected').sort().join('.')
          : '';
        const base = `${el.tagName}:${cls}`;
        const n = counters.get(base) || 0;
        counters.set(base, n + 1);
        key = `${base}#${n}`;
      }
      map.set(key, el);
    }
    return map;
  }

  /** Muestra una pantalla. keepFocus conserva el elemento seleccionado al redibujar. */
  render(name, html, actions, back, keepFocus) {
    const same = this.screen === name;
    let savedScrolls = null;
    let savedWin = null;
    if (same) {
      savedWin = { x: window.scrollX || 0, y: window.scrollY || 0 };
      savedScrolls = [];
      for (const [key, el] of this._scrollKeyMap().entries()) {
        if (el.scrollTop > 0 || el.scrollLeft > 0) {
          savedScrolls.push({ key, top: el.scrollTop, left: el.scrollLeft });
        }
      }
    }
    this.clearNetSub();
    this.screen = name;
    this.actions = actions || {};
    this.back = back || null;
    this.root.innerHTML = `<div class="screen s-${name}">${html}</div>`;
    this.root.hidden = false;
    const list = this.navs();
    let i = same && keepFocus ? this.focusIdx : list.findIndex((n) => n.hasAttribute('data-default'));
    if (i < 0) i = 0;
    this.focusIdx = Math.min(i, Math.max(0, list.length - 1));
    list.forEach((n, k) => n.classList.toggle('focus', k === this.focusIdx));
    if (same && ((savedScrolls && savedScrolls.length) || (savedWin && (savedWin.x > 0 || savedWin.y > 0)))) {
      const applyScrolls = () => {
        if (this.screen !== name) return;
        const nextMap = this._scrollKeyMap();
        for (const s of (savedScrolls || [])) {
          const el = nextMap.get(s.key);
          if (el) {
            if (s.top > 0) el.scrollTop = s.top;
            if (s.left > 0) el.scrollLeft = s.left;
          }
        }
        if (savedWin && (savedWin.x > 0 || savedWin.y > 0)) {
          window.scrollTo({ top: savedWin.y, left: savedWin.x, behavior: 'auto' });
        }
      };
      applyScrolls();
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(applyScrolls);
    }
  }

  hide() {
    this.clearNetSub();
    this.screen = null;
    this.actions = {};
    this.back = null;
    this.root.innerHTML = '';
    this.root.hidden = true;
  }

  hint(items) {
    return `<div class="hint">${items.map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join('')}</div>`;
  }

  // ------------------------------------------------------------------ Portada
  splash() {
    this.render('splash', `
      <div class="logo">
        <div class="logo-top">FÚTBOL SUDAMERICANO</div>
        <h1>FC<br><em>SUDAMERICAN1</em></h1>
        <div class="logo-line"></div>
      </div>
      <button class="press" data-act="any">PULSA CUALQUIER TECLA O BOTÓN PARA EMPEZAR</button>
      <p class="splash-note">Compatible con teclado y mando completo. Recomendado: pantalla completa y sonido activado.</p>
    `, { any: () => this.game.enterMenu() });
  }

  // ----------------------------------------------------------- Menú principal
  main(notice) {
    const g = this.game;
    if (g.save.data.customClub) syncCustomClub(g.save.data.customClub);
    const last = g.save.data.last;
    const home = TEAMS.find((t) => t.id === last.home) || TEAMS[0];
    const away = TEAMS.find((t) => t.id === last.away) || TEAMS[1];
    const progress = g.save.data.progress;
    const meta = ensureMetaState(g.save);
    const lvlInfo = levelFromXp(meta.xp);
    const xpPct = Math.round((lvlInfo.curXp / Math.max(1, lvlInfo.needXp)) * 100);
    const claimable = canClaimDailyStreak(g.save);
    const dc = getDailyChallenge(g.save);
    const readyMissions = [...(meta.dailyMissions?.items || []), ...(meta.weeklyMissions?.items || [])]
      .filter((x) => !x.claimed && x.progress >= x.target).length;
    const careerSave = g.save.data.career;
    const careerNote = careerSave
      ? `Temp. ${careerSave.season} · Fecha ${Math.min(careerSave.dateIdx + 1, careerSave.dates?.length || 14)}`
      : 'Dirige un club';
    const pcSave = loadPlayerCareer();
    const pcNote = pcSave
      ? `${pcSave.player.short} · ${pcSave.player.ovr} OVR · Temp. ${pcSave.season}`
      : 'Crea tu futbolista';
    const unlockedCount = Object.keys(progress.achievements || {}).length;
    const items = [
      ['play', 'Jugar partido', 'Amistoso, modos arcade y mutadores'],
      ['futsal', 'Fútbol Sala CONMEBOL', 'Solo selecciones de Sudamérica · 5v5 · Baby fútbol'],
      ['daily', 'Desafío del día', dc.doneToday ? 'Completado hoy ✓' : `${dc.title} · ×2 XP`],
      ['targets', 'Tiro al Blanco', 'Minijuego de 10 rondas'],
      ['freekickChallenge', 'Maestro de Faltas', '8 tiros libres · Bonus escuadra'],
      ['gkChallenge', 'Portero Heroico', '8 disparos · Controla al arquero'],
      ['customClub', 'Crear Mi Club', g.save.data.customClub ? `Editar: ${g.save.data.customClub.name}` : 'Escudo, equipación y plantel'],
      ['clubHub', 'Club, Tienda y Sobres', `${meta.coins} Cr · ${Object.keys(meta.cards).length}/${CARDS_CATALOG.length} cartas${readyMissions ? ` · ${readyMissions} para reclamar` : ''}`],
      ['careerMode', 'Modo carrera', careerNote],
      ['playerCareer', 'Carrera de Jugador', pcNote],
      ['quick', 'Partido rápido', `${home.short} vs ${away.short}`],
      ['cup', 'Copa Sudamericana', 'Torneo de 8 clubes'],
      ['penalties', 'Tanda de penaltis', 'Duelo directo'],
      ['training', 'Entrenamiento', 'Ataque, faltas y penaltis'],
      ['multiplayer', 'Multijugador', 'Online y 1v1 local'],
      ['career', 'Logros e historial', `${unlockedCount}/${ACHIEVEMENTS.length} logros · ${(progress.trophies || []).length} trofeos`],
      ['settings', 'Ajustes', 'Sonido, relator y controles'],
    ];
    this.render('main', `
      <div class="sm-wrap">
        <header class="sm-head">
          <h1>FC <em>SUDAMERICAN1</em></h1>
          <p class="sm-meta">${progress.played} PJ · ${progress.won}G ${progress.drawn}E ${progress.lost}P · Racha ${progress.streak || 0}V</p>
        </header>
        <div class="sm-profile">
          <div class="sm-prof-top">
            <span class="sm-rank" style="--rc:${lvlInfo.rank.color}">NV ${lvlInfo.level} · ${esc(lvlInfo.rank.name)}</span>
            <span class="sm-coins">🪙 ${meta.coins} CR</span>
            <span class="sm-streak">🔥 ${meta.streakDays}D</span>
          </div>
          <div class="sm-xp"><i style="width:${xpPct}%"></i><span>${lvlInfo.curXp} / ${lvlInfo.needXp} XP</span></div>
          ${claimable ? `<button class="btn go sm-claim" data-nav data-act="claimStreak">🎁 RECLAMAR RECOMPENSA DÍA ${claimable.nextDay} (+${claimable.reward.coins} Cr)</button>` : ''}
        </div>
        ${notice ? `<div class="mp-notice">${esc(notice)}</div>` : ''}
        <nav class="sm-list" aria-label="Menú principal">
          ${items.map(([act, label, note], i) => `
            <button class="sm-item${i === 0 ? ' sm-item-primary' : ''}" data-nav data-act="${act}" ${i === 0 ? 'data-default' : ''}>
              <span class="sm-label">${label}</span>
              <span class="sm-right">
                <span class="sm-note">${esc(note)}</span>
                <span class="sm-arrow" aria-hidden="true">→</span>
              </span>
            </button>
          `).join('')}
        </nav>
      </div>
      ${this.hint([['↑ ↓', 'Moverse'], ['ENTER', 'Elegir']])}
    `, {
      claimStreak: () => {
        const res = claimDailyStreak(g.save);
        if (res) {
          g.audio.coinClink();
          if (res.leveledUp) g.audio.levelUpFanfare();
          const cardTxt = res.pulledCards?.length ? ` + ${res.pulledCards.length} carta(s)` : '';
          this.main(`¡Racha Día ${res.day} reclamada! +${res.reward.coins} Cr · +${res.reward.xp} XP${cardTxt}`);
        }
      },
      play: () => { this._mainIdx = 0; g.audio.ui('ok'); this.teams({ local2p: false, startMode: 'match' }); },
      futsal: () => { this._mainIdx = 1; g.audio.ui('ok'); this.futsalSetup(); },
      daily: () => { this._mainIdx = 2; g.audio.ui('ok'); this.launchDailyChallenge(dc); },
      targets: () => { this._mainIdx = 2; g.audio.ui('ok'); this.teams({ local2p: false, startMode: 'targets' }); },
      freekickChallenge: () => { this._mainIdx = 3; g.audio.ui('ok'); this.teams({ local2p: false, startMode: 'freekick_challenge' }); },
      gkChallenge: () => { this._mainIdx = 4; g.audio.ui('ok'); this.teams({ local2p: false, startMode: 'gk_challenge' }); },
      customClub: () => { this._mainIdx = 5; g.audio.ui('ok'); this.clubCreator(); },
      clubHub: () => { this._mainIdx = 6; g.audio.ui('ok'); this.clubHub('missions'); },
      careerMode: () => { this._mainIdx = 7; g.audio.ui('ok'); this.careerHub(); },
      playerCareer: () => { this._mainIdx = 8; g.audio.ui('ok'); this.playerCareerHub('resumen'); },
      quick: () => {
        this._mainIdx = 9;
        g.audio.ui('ok');
        const s = g.save.settings;
        g.startMatch({
          home, away,
          homeTactics: this.tacticsFor(home),
          awayTactics: this.tacticsFor(away),
          homeKit: last.homeKit || 'home',
          awayKit: last.awayKit === 'auto' ? undefined : last.awayKit,
          difficulty: s.difficulty,
          halfMinutes: s.halfMinutes,
          stadiumWeather: s.stadiumWeather || (s.night ? 'noche' : 'soleado'),
          turfCondition: s.turfCondition || 'auto',
          tiebreaker: s.tiebreaker || 'none',
          ballStyle: meta.equippedBall || 'clasico',
          userSide: last.side === 1 ? 1 : 0,
          night: s.night,
        });
      },
      cup: () => { this._mainIdx = 9; g.audio.ui('ok'); this.cup(); },
      penalties: () => { this._mainIdx = 10; g.audio.ui('ok'); this.teams({ local2p: false, startMode: 'shootout' }); },
      training: () => { this._mainIdx = 11; g.audio.ui('ok'); this.teams({ local2p: false, startMode: 'training' }); },
      multiplayer: () => { this._mainIdx = 12; g.audio.ui('ok'); this.multiplayer(); },
      career: () => { this._mainIdx = 13; g.audio.ui('ok'); this.career(); },
      settings: () => { this._mainIdx = 14; g.audio.ui('ok'); this.settings(() => this.main()); },
    });
    if (this._mainIdx) this.focus(this._mainIdx, true);
    g.audio.music('menu');
  }

  // ------------------------------------------------ Fútbol Sala CONMEBOL (5v5)
  futsalSetup(opts) {
    const g = this.game;
    const fs = this.state.futsal || (this.state.futsal = {
      homeId: 'sel-arg',
      awayId: 'sel-bra',
      homeKit: 'home',
      awayKit: 'auto',
      halfMinutes: 3,
      difficulty: g.save.settings.difficulty || 'normal',
      tiebreaker: 'penalties',
      showSkills: false,
      local2p: false,
    });
    if (opts && opts.local2p !== undefined) fs.local2p = !!opts.local2p;
    const home = getFutsalTeam(fs.homeId);
    const away = getFutsalTeam(fs.awayId);
    const avgReg = (t) => Math.round(t.squad.reduce((s, p) => s + (p.attr?.regate || 80), 0) / Math.max(1, t.squad.length));
    const avgOvr = (t) => Math.round(t.squad.reduce((s, p) => s + (p.ovr || 80), 0) / Math.max(1, t.squad.length));
    const teamCard = (side, selectedId) => SA_FUTSAL_TEAMS.map((t) => {
      const sel = t.id === selectedId;
      const other = side === 'home' ? fs.awayId : fs.homeId;
      const isOther = t.id === other;
      const badge = sel
        ? '<span class="fs-badge fs-badge-sel">✓</span>'
        : isOther
          ? `<span class="fs-badge fs-badge-other">${side === 'home' ? 'VISITA' : 'LOCAL'}</span>`
          : '';
      return `
        <button class="fs-team${sel ? ' sel' : ''}${isOther ? ' other' : ''}" data-nav data-act="pick-${side}" data-arg="${t.id}" data-id="${t.id}" aria-pressed="${sel ? 'true' : 'false'}">
          <img class="fs-crest" src="${crestURL(t)}" alt="">
          <span class="fs-tinfo">
            <b>${esc(t.flag || '')} ${esc(t.name)}</b>
            <em>OVR ${avgOvr(t)} · REG ${avgReg(t)}</em>
          </span>
          ${badge}
        </button>`;
    }).join('');

    const skillsDrawer = fs.showSkills ? `
      <div class="fs-skills-box">
        <div class="fs-skills-head">
          <b>40 Regates de Fútbol Sala (Q / Shift+R o Stick Derecho)</b>
          <button class="btn sm" data-nav data-act="toggleSkills">Cerrar</button>
        </div>
        <div class="fs-skills-grid">
          ${Object.entries(FUTSAL_CATEGORIES).map(([cat, label]) => {
            const list = FUTSAL_SKILLS.filter((s) => s.cat === cat).slice(0, 5);
            return `<div class="fs-skill-col"><h4>${esc(label)}</h4>${list.map((s) => `<span>${esc(s.name)}</span>`).join('')}</div>`;
          }).join('')}
        </div>
      </div>` : '';

    this.render('futsal', `
      <div class="panel fs-panel">
        <header class="fs-hero">
          <img src="./src/assets/images/futsal_mode_banner_1798244301253.jpg" alt="Cancha de Fútbol Sala Sudamericana">
          <div class="fs-hero-ov">
            <span class="fs-eyebrow">${fs.local2p ? '2 JUGADORES LOCAL · MISMO TECLADO · 5v5' : 'SOLO SELECCIONES DE SUDAMÉRICA · 5v5 · BABY FÚTBOL'}</span>
            <h2>FÚTBOL SALA <em>${fs.local2p ? '1 vs 1 LOCAL' : 'CONMEBOL'}</em></h2>
            <p>${fs.local2p ? 'J1 (WASD + Espacio/E) vs J2 (Flechas + K/L) · Parquet indoor · Rebote en vallas · 6ª falta = Doble penalti' : 'Elige un equipo para Local y otro para Visitante · Si tocas el equipo del rival, se intercambian automáticamente'}</p>
          </div>
        </header>

        <div class="fs-vs">
          <div class="fs-side fs-side-home">
            <div class="fs-side-head">
              <img class="fs-big-crest" src="${crestURL(home)}" alt="">
              <div class="fs-side-meta">
                <small>LOCAL · OVR ${avgOvr(home)} · REG ${avgReg(home)}</small>
                <strong>${esc(home.flag || '')} ${esc(home.name)}</strong>
                <span>${esc(home.stadium)}</span>
              </div>
              <button class="btn sm fs-kit-btn" data-nav data-act="homeKit">${fs.homeKit === 'home' ? 'Titular' : 'Suplente'}</button>
            </div>
            <div class="fs-teams-grid">${teamCard('home', fs.homeId)}</div>
          </div>

          <div class="fs-swap-col">
            <span class="fs-vs-pill">VS</span>
            <button class="fs-swap-btn" data-nav data-act="swapSides" title="Intercambiar local y visitante" aria-label="Intercambiar local y visitante">⇄</button>
            <button class="fs-swap-btn" data-nav data-act="randomTeams" title="Elegir cruce al azar" aria-label="Elegir cruce al azar">🎲</button>
          </div>

          <div class="fs-side fs-side-away">
            <div class="fs-side-head">
              <img class="fs-big-crest" src="${crestURL(away)}" alt="">
              <div class="fs-side-meta">
                <small>VISITANTE · OVR ${avgOvr(away)} · REG ${avgReg(away)}</small>
                <strong>${esc(away.flag || '')} ${esc(away.name)}</strong>
                <span>${esc(away.stadium)}</span>
              </div>
              <button class="btn sm fs-kit-btn" data-nav data-act="awayKit">${fs.awayKit === 'auto' ? 'Auto' : fs.awayKit === 'home' ? 'Titular' : 'Suplente'}</button>
            </div>
            <div class="fs-teams-grid">${teamCard('away', fs.awayId)}</div>
          </div>
        </div>

        <div class="fs-opts">
          <div class="fs-opt-group">
            <span>Duración</span>
            ${[2, 3, 5].map((m) => `<button class="btn sm${fs.halfMinutes === m ? ' on' : ''}" data-nav data-act="mins" data-arg="${m}" data-val="${m}">${m} min</button>`).join('')}
          </div>
          <div class="fs-opt-group">
            <span>Dificultad</span>
            ${DIFFICULTY_ORDER.map((id) => `<button class="btn sm${fs.difficulty === id ? ' on' : ''}" data-nav data-act="diff" data-arg="${id}" data-val="${id}">${esc(DIFFICULTIES[id].name)}</button>`).join('')}
          </div>
          <div class="fs-opt-group">
            <span>Formación</span>
            ${FUTSAL_FORMATION_NAMES.map((f) => `<button class="btn sm${(fs.homeTactics?.formation || '1-2-1') === f ? ' on' : ''}" data-nav data-act="fsForm" data-arg="${f}">${f}</button>`).join('')}
          </div>
          <div class="fs-opt-group">
            <span>Desempate</span>
            <button class="btn sm${(fs.tiebreaker || 'penalties') === 'penalties' ? ' on' : ''}" data-nav data-act="fsTie" data-arg="penalties">Penaltis</button>
            <button class="btn sm${fs.tiebreaker === 'extra_penalties' ? ' on' : ''}" data-nav data-act="fsTie" data-arg="extra_penalties">Prórroga + Pen.</button>
          </div>
          <button class="btn sm" data-nav data-act="toggleSkills">${fs.showSkills ? 'Ocultar regates' : 'Ver regates (40)'}</button>
        </div>

        <div class="fs-rules-strip">
          <span><b>5v5</b> Parquet indoor</span>
          <span><b>Vallas</b> Rebote vivo</span>
          <span><b>Sin offside</b> Juego directo</span>
          <span><b>6ª falta</b> Doble penalti 10m</span>
        </div>

        ${skillsDrawer}

        <div class="row-actions">
          <button class="btn" data-nav data-act="back">Volver</button>
          <button class="btn" data-nav data-act="toggleFs2p">${fs.local2p ? 'CAMBIAR A 1J vs IA' : '2 JUGADORES LOCAL'}</button>
          <button class="btn" data-nav data-act="tactics">FORMACIÓN Y CAMBIOS</button>
          <button class="btn go" data-nav data-act="start" data-default>${fs.local2p ? 'JUGAR SALA 1 vs 1 LOCAL' : 'JUGAR FÚTBOL SALA'}</button>
        </div>
      </div>
      ${this.hint([['Stick/Cruceta', 'Elegir'], ['A / Enter', 'Confirmar'], ['LB/RB', 'Formación'], ['X', 'Táctica y cambios'], ['Y', 'Regates'], ['Start', 'Jugar'], ['B / Esc', 'Volver']])}
    `, {
      'pick-home': (arg, el) => {
        const id = arg || el?.dataset?.id;
        if (!id) return;
        if (id === fs.awayId) fs.awayId = fs.homeId;
        fs.homeId = id;
        fs.homeTactics = null;
        g.audio.ui('ok');
        this.futsalSetup();
      },
      'pick-away': (arg, el) => {
        const id = arg || el?.dataset?.id;
        if (!id) return;
        if (id === fs.homeId) fs.homeId = fs.awayId;
        fs.awayId = id;
        fs.awayTactics = null;
        g.audio.ui('ok');
        this.futsalSetup();
      },
      swapSides: () => {
        const tmpId = fs.homeId;
        fs.homeId = fs.awayId;
        fs.awayId = tmpId;
        const tmpTac = fs.homeTactics;
        fs.homeTactics = fs.awayTactics;
        fs.awayTactics = tmpTac;
        g.audio.ui('ok');
        this.futsalSetup();
      },
      randomTeams: () => {
        if (SA_FUTSAL_TEAMS.length < 2) return;
        let a = Math.floor(Math.random() * SA_FUTSAL_TEAMS.length);
        let b = Math.floor(Math.random() * (SA_FUTSAL_TEAMS.length - 1));
        if (b >= a) b += 1;
        fs.homeId = SA_FUTSAL_TEAMS[a].id;
        fs.awayId = SA_FUTSAL_TEAMS[b].id;
        fs.homeTactics = null;
        fs.awayTactics = null;
        g.audio.ui('ok');
        this.futsalSetup();
      },
      homeKit: () => { fs.homeKit = fs.homeKit === 'home' ? 'away' : 'home'; g.audio.ui('ok'); this.futsalSetup(); },
      awayKit: () => {
        fs.awayKit = fs.awayKit === 'auto' ? 'home' : fs.awayKit === 'home' ? 'away' : 'auto';
        g.audio.ui('ok');
        this.futsalSetup();
      },
      mins: (arg, el) => { fs.halfMinutes = Number(arg || el?.dataset?.val) || 3; g.audio.ui('ok'); this.futsalSetup(); },
      diff: (arg, el) => { const d = arg || el?.dataset?.val; if (d) fs.difficulty = d; g.audio.ui('ok'); this.futsalSetup(); },
      fsForm: (arg) => {
        if (!arg || !FUTSAL_FORMATIONS[arg]) return;
        fs.homeTactics = { ...(fs.homeTactics || { mentality: 1, pressing: 0.72, tempo: 0.85, width: 0.55, line: 0.55, depth: 0.5 }), formation: arg, baseFormation: null, customSlots: {} };
        g.audio.ui('ok');
        this.futsalSetup();
      },
      prevTab: () => {
        const curForm = fs.homeTactics?.formation || '1-2-1';
        const idx = Math.max(0, FUTSAL_FORMATION_NAMES.indexOf(curForm));
        const next = FUTSAL_FORMATION_NAMES[(idx - 1 + FUTSAL_FORMATION_NAMES.length) % FUTSAL_FORMATION_NAMES.length];
        fs.homeTactics = { ...(fs.homeTactics || { mentality: 1, pressing: 0.72, tempo: 0.85, width: 0.55, line: 0.55, depth: 0.5 }), formation: next, baseFormation: null, customSlots: {} };
        this.futsalSetup();
      },
      nextTab: () => {
        const curForm = fs.homeTactics?.formation || '1-2-1';
        const idx = Math.max(0, FUTSAL_FORMATION_NAMES.indexOf(curForm));
        const next = FUTSAL_FORMATION_NAMES[(idx + 1) % FUTSAL_FORMATION_NAMES.length];
        fs.homeTactics = { ...(fs.homeTactics || { mentality: 1, pressing: 0.72, tempo: 0.85, width: 0.55, line: 0.55, depth: 0.5 }), formation: next, baseFormation: null, customSlots: {} };
        this.futsalSetup();
      },
      tactics: () => {
        g.audio.ui('ok');
        this.state.tactics = fs.homeTactics
          ? { ...fs.homeTactics }
          : { formation: '1-2-1', mentality: 1, pressing: 0.72, tempo: 0.85, width: 0.55, line: 0.55, depth: 0.5 };
        this.tactics(false, () => this.futsalSetup(), home, (tac) => {
          fs.homeTactics = tac;
          this.futsalSetup();
        });
      },
      alt: () => {
        if (this.actions.tactics) this.actions.tactics();
      },
      special: () => {
        fs.showSkills = !fs.showSkills;
        g.audio.ui('ok');
        this.futsalSetup();
      },
      toggleSkills: () => { fs.showSkills = !fs.showSkills; g.audio.ui('ok'); this.futsalSetup(); },
      toggleFs2p: () => { fs.local2p = !fs.local2p; g.audio.ui('ok'); this.futsalSetup(); },
      fsTie: (arg) => { if (arg) fs.tiebreaker = arg; g.audio.ui('ok'); this.futsalSetup(); },
      start: () => {
        g.audio.ui('ok');
        g.startMatch({
          home,
          away,
          homeTactics: fs.homeTactics || { formation: '1-2-1', mentality: 1, pressing: 0.72, tempo: 0.85, width: 0.55 },
          awayTactics: fs.awayTactics || { formation: '1-2-1', mentality: 1, pressing: 0.70, tempo: 0.82, width: 0.55 },
          homeKit: fs.homeKit,
          awayKit: fs.awayKit === 'auto' ? undefined : fs.awayKit,
          difficulty: fs.difficulty,
          halfMinutes: fs.halfMinutes,
          stadiumWeather: 'noche',
          turfCondition: 'normal',
          tiebreaker: fs.tiebreaker || 'penalties',
          ballStyle: 'clasico',
          userSide: 0,
          local2p: !!fs.local2p,
          night: true,
          isFutsal: true,
          arcadeMode: 'futsal',
        });
      },
      back: () => {
        g.audio.ui('back');
        if (fs.showSkills) { fs.showSkills = false; this.futsalSetup(); }
        else if (fs.local2p) { fs.local2p = false; this.multiplayer(); }
        else this.main();
      },
    }, () => {
      if (fs.showSkills) { fs.showSkills = false; this.futsalSetup(); }
      else if (fs.local2p) { fs.local2p = false; this.multiplayer(); }
      else this.main();
    }, true);
  }

  // ----------------------------------------------------------- Creador de Club
  clubCreator() {
    const g = this.game;
    const draft = this.state.clubDraft || (this.state.clubDraft = sanitizeCustomClub(g.save.data.customClub || CUSTOM_CLUB_DEFAULT));
    const previewBase = buildCustomClubTeam(draft);
    const previewTeam = {
      ...previewBase,
      id: `preview-${draft.shirt}-${draft.accent}-${draft.pattern}-${draft.shape}-${draft.emblem}-${draft.short}`,
    };
    const palette = ['#0ea5e9', '#ef4444', '#10b981', '#fbbf24', '#8b5cf6', '#f97316', '#f8fafc', '#0f172a', '#ec4899', '#14b8a6'];
    const patterns = [['sash', 'Banda diag.'], ['stripes', 'Rayas'], ['hoops', 'Aros'], ['halves', 'Mitades'], ['band', 'Franja'], ['solid', 'Lisa']];
    const shapes = [['shield', 'Escudo'], ['round', 'Circular'], ['diamond', 'Rombo'], ['hex', 'Hexágono'], ['pennant', 'Banderín']];
    const emblems = [['crown', 'Corona'], ['star', 'Estrella'], ['stars', '3 Estrellas'], ['bolt', 'Rayo'], ['wings', 'Alas'], ['ball', 'Balón'], ['wave', 'Olas'], ['tower', 'Torre']];
    const cyc = (arr, cur, d) => {
      const ids = arr.map((x) => x[0]);
      return ids[(ids.indexOf(cur) + Number(d) + ids.length) % ids.length];
    };
    const redraw = () => this.clubCreator();
    this.render('club-creator', `
      <header class="head"><span class="head-step">EDITOR</span><h1>CREAR MI CLUB</h1></header>
      <div class="club-editor">
        <div class="club-preview" style="--tc:${draft.shirt};--ta:${draft.accent}">
          <img class="crest" src="${crestURL(previewTeam, 200)}" alt="">
          <h2>${esc(previewTeam.name)}</h2>
          <p class="mute">${esc(previewTeam.tagline)}</p>
          <div class="cp-kits">${kitSwatch(previewTeam.home)}<span class="cp-tag">${esc(previewTeam.short)} · MED ${previewTeam.ovr}</span>${kitSwatch(previewTeam.away)}</div>
          <div class="stats">${bar('ATAQUE', draft.att)}${bar('MEDIO', draft.mid)}${bar('DEFENSA', draft.def)}</div>
        </div>
        <div class="opts">
          <label class="cr-field"><span>NOMBRE DEL CLUB</span><input type="text" maxlength="26" value="${esc(draft.name)}" data-input="name"></label>
          <div class="club-row-2">
            <label class="cr-field"><span>SIGLAS (3 LETRAS)</span><input type="text" maxlength="3" value="${esc(draft.short)}" data-input="short"></label>
            <label class="cr-field"><span>LEMA</span><input type="text" maxlength="36" value="${esc(draft.tagline)}" data-input="tagline"></label>
          </div>
          <div class="row"><span class="row-l">COLOR PRINCIPAL</span><span class="color-swatches">${palette.map((c) => `<button class="sw${draft.shirt.toLowerCase() === c ? ' on' : ''}" style="background:${c}" data-act="colShirt" data-arg="${c}" aria-label="${c}"></button>`).join('')}</span></div>
          <div class="row"><span class="row-l">COLOR SECUNDARIO</span><span class="color-swatches">${palette.map((c) => `<button class="sw${draft.accent.toLowerCase() === c ? ' on' : ''}" style="background:${c}" data-act="colAccent" data-arg="${c}" aria-label="${c}"></button>`).join('')}</span></div>
          <div class="row" data-nav data-adj="pat"><span class="row-l">DISEÑO CAMISETA</span><span class="row-v"><button class="arrow sm" data-act="pat" data-arg="-1">◀</button><b>${(patterns.find((p) => p[0] === draft.pattern) || patterns[0])[1]}</b><button class="arrow sm" data-act="pat" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="shape"><span class="row-l">FORMA DEL ESCUDO</span><span class="row-v"><button class="arrow sm" data-act="shape" data-arg="-1">◀</button><b>${(shapes.find((p) => p[0] === draft.shape) || shapes[0])[1]}</b><button class="arrow sm" data-act="shape" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="emblem"><span class="row-l">EMBLEMA</span><span class="row-v"><button class="arrow sm" data-act="emblem" data-arg="-1">◀</button><b>${(emblems.find((p) => p[0] === draft.emblem) || emblems[0])[1]}</b><button class="arrow sm" data-act="emblem" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="att"><span class="row-l">ATAQUE (${draft.att})</span><span class="row-v"><button class="arrow sm" data-act="att" data-arg="-1">◀</button><b>${draft.att}</b><button class="arrow sm" data-act="att" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="mid"><span class="row-l">MEDIOCAMPO (${draft.mid})</span><span class="row-v"><button class="arrow sm" data-act="mid" data-arg="-1">◀</button><b>${draft.mid}</b><button class="arrow sm" data-act="mid" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="def"><span class="row-l">DEFENSA (${draft.def})</span><span class="row-v"><button class="arrow sm" data-act="def" data-arg="-1">◀</button><b>${draft.def}</b><button class="arrow sm" data-act="def" data-arg="1">▶</button></span></div>
          <div class="club-actions">
            <button class="btn" data-nav data-act="rand">ALEATORIO 🎲</button>
            <button class="btn go big" data-nav data-default data-act="save">GUARDAR CLUB ✓</button>
          </div>
        </div>
      </div>
      <div class="foot"><button class="btn" data-nav data-act="back">CANCELAR</button></div>
    `, {
      name: (v) => { draft.name = v; const h2 = this.root.querySelector('.club-preview h2'); if (h2) h2.textContent = v || CUSTOM_CLUB_DEFAULT.name; },
      short: (v) => { draft.short = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3); },
      tagline: (v) => { draft.tagline = v; },
      colShirt: (c) => { draft.shirt = c; redraw(); },
      colAccent: (c) => { draft.accent = c; redraw(); },
      pat: (d) => { draft.pattern = cyc(patterns, draft.pattern, d); redraw(); },
      shape: (d) => { draft.shape = cyc(shapes, draft.shape, d); redraw(); },
      emblem: (d) => { draft.emblem = cyc(emblems, draft.emblem, d); redraw(); },
      att: (d) => { draft.att = clamp(draft.att + Number(d), 72, 92); redraw(); },
      mid: (d) => { draft.mid = clamp(draft.mid + Number(d), 72, 92); redraw(); },
      def: (d) => { draft.def = clamp(draft.def + Number(d), 72, 92); redraw(); },
      rand: () => {
        draft.shirt = palette[Math.floor(Math.random() * palette.length)];
        draft.accent = palette[Math.floor(Math.random() * palette.length)];
        if (draft.accent === draft.shirt) draft.accent = '#fbbf24';
        draft.pattern = patterns[Math.floor(Math.random() * patterns.length)][0];
        draft.shape = shapes[Math.floor(Math.random() * shapes.length)][0];
        draft.emblem = emblems[Math.floor(Math.random() * emblems.length)][0];
        redraw();
      },
      save: () => {
        const clean = sanitizeCustomClub(draft);
        this.state.clubDraft = clean;
        g.save.data.customClub = clean;
        clearCrestCache('custom-club');
        syncCustomClub(clean);
        g.save.data.last.home = 'custom-club';
        g.unlockAch('custom_club');
        g.save.save();
        this.state.teams = null;
        g.audio.levelUpFanfare();
        this.main(`¡${clean.name} (${clean.short}) fundado y listo para saltar al campo!`);
      },
      back: () => { this.state.clubDraft = null; this.main(); },
    }, () => { this.state.clubDraft = null; this.main(); }, true);
  }

  launchDailyChallenge(dc) {
    const g = this.game, last = g.save.data.last;
    const meta = ensureMetaState(g.save);
    const away = dc.rival || TEAMS[1];
    let home = TEAMS.find((t) => t.id === last.home && t.id !== away.id);
    if (!home) home = TEAMS.find((t) => t.id !== away.id) || TEAMS[0];
    this.render('loading', `<div class="loading"><div class="load-vs">
        <img src="${crestURL(home, 200)}" alt=""><b>VS</b><img src="${crestURL(away, 200)}" alt=""></div>
        <h2>${esc(dc.title)}</h2><p>${esc(dc.desc)}</p></div>`, {});
    setTimeout(() => g.startMatch({
      home, away,
      homeTactics: this.tacticsFor(home),
      awayTactics: this.tacticsFor(away),
      homeKit: 'home',
      difficulty: dc.difficulty,
      halfMinutes: 3,
      stadiumWeather: dc.weather,
      arcadeMode: dc.arcadeMode || 'classic',
      ballStyle: meta.equippedBall || 'clasico',
      challenge: dc,
      dailyChallenge: dc,
      userSide: 0,
    }), 60);
  }

  // ------------------------------------------------------- Copa Sudamericana
  cup() {
    const g = this.game, s = g.save.settings;
    let t = g.save.data.tournament;
    if (!t) {
      const idx = this.state.cupTeamIdx ?? Math.max(0, TEAMS.findIndex((x) => x.id === g.save.data.last.home));
      const club = TEAMS[idx];
      this.render('cup', `
        <div class="copa-hero-row">
          <img class="copa-trophy-art" src="./src/assets/images/copa_trophy_hero_1797715629104.jpg" alt="Copa Sudamericana" referrerpolicy="no-referrer">
          <header class="head"><span class="head-step">TORNEO · 10 LIGAS</span><h1>COPA SUDAMERICANA</h1></header>
        </div>
        <div class="cup-setup">
          <div class="team t-home mine" style="--tc:${club.home.shirt};--ta:${club.home.accent}">
            <div class="team-tag">TU CLUB<b>ELIMINATORIA DE 8 EQUIPOS</b></div>
            <div class="team-pick" data-nav data-adj="club" data-default>
              <button class="arrow" data-act="club" data-arg="-1">◀</button>
              <div class="team-id">
                <img class="crest" src="${crestURL(club, 200)}" alt="">
                <h2>${esc(club.name)}</h2>
                <p>${esc(club.tagline)}</p>
              </div>
              <button class="arrow" data-act="club" data-arg="1">▶</button>
            </div>
            <div class="team-ovr"><b>${club.ovr}</b><span>MEDIA</span></div>
          </div>
          <div class="opts">
            <div class="row" data-nav data-adj="diff"><span class="row-l">DIFICULTAD</span><span class="row-v"><button class="arrow sm" data-act="diff" data-arg="-1">◀</button><b>${DIFFICULTIES[s.difficulty]?.name || 'NORMAL'}</b><button class="arrow sm" data-act="diff" data-arg="1">▶</button></span></div>
            <div class="row" data-nav data-adj="dur"><span class="row-l">DURACIÓN</span><span class="row-v"><button class="arrow sm" data-act="dur" data-arg="-1">◀</button><b>${s.halfMinutes} MIN</b><button class="arrow sm" data-act="dur" data-arg="1">▶</button></span></div>
            <p class="mute sm">Cuartos, Semifinales y Final a partido único con prórroga y penaltis si hay empate.</p>
            <button class="btn go big" data-nav data-act="begin">INICIAR COPA ▶</button>
          </div>
        </div>
        <div class="foot"><button class="btn" data-nav data-act="back">VOLVER</button></div>
      `, {
        club: (d) => { this.state.cupTeamIdx = (idx + Number(d) + TEAMS.length) % TEAMS.length; this.cup(); },
        diff: (d) => { const i = DIFFICULTY_ORDER.indexOf(s.difficulty); g.save.setSetting('difficulty', DIFFICULTY_ORDER[(i + Number(d) + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length]); this.cup(); },
        dur: (d) => { const i = DURATIONS.indexOf(s.halfMinutes); g.save.setSetting('halfMinutes', DURATIONS[(i + Number(d) + DURATIONS.length) % DURATIONS.length]); this.cup(); },
        begin: () => {
          const others = TEAMS.filter((x) => x.id !== club.id).sort(() => Math.random() - 0.5).slice(0, 7);
          const pool = [club, ...others];
          g.save.data.tournament = {
            userTeamId: club.id,
            round: 0,
            championId: null,
            rounds: [
              [
                { a: pool[0].id, b: pool[1].id, sa: null, sb: null, pen: null, winner: null },
                { a: pool[2].id, b: pool[3].id, sa: null, sb: null, pen: null, winner: null },
                { a: pool[4].id, b: pool[5].id, sa: null, sb: null, pen: null, winner: null },
                { a: pool[6].id, b: pool[7].id, sa: null, sb: null, pen: null, winner: null },
              ],
              [
                { a: null, b: null, sa: null, sb: null, pen: null, winner: null },
                { a: null, b: null, sa: null, sb: null, pen: null, winner: null },
              ],
              [
                { a: null, b: null, sa: null, sb: null, pen: null, winner: null },
              ],
            ],
          };
          g.save.save();
          this.cup();
        },
        back: () => this.main(),
      }, () => this.main(), true);
      return;
    }

    const findT = (id) => TEAMS.find((x) => x.id === id);
    const roundNames = ['CUARTOS DE FINAL', 'SEMIFINALES', 'FINAL'];
    const curRound = t.round < 3 ? t.rounds[t.round] : null;
    const userAlive = !!(curRound && curRound[0] && (curRound[0].a === t.userTeamId || curRound[0].b === t.userTeamId));
    const userWonCup = t.championId === t.userTeamId;
    const matchBox = (m) => {
      const ta = findT(m.a), tb = findT(m.b);
      const row = (team, sc, isWin) => `<div class="br-team${team?.id === t.userTeamId ? ' user' : ''}${isWin ? ' win' : ''}">
        ${team ? `<img src="${crestURL(team, 48)}" alt=""><span>${esc(team.short)}</span>` : '<span class="mute">Por definir</span>'}
        <b>${sc !== null ? sc : '-'}</b></div>`;
      return `<div class="br-match">${row(ta, m.sa, m.winner && m.winner === m.a)}${row(tb, m.sb, m.winner && m.winner === m.b)}${m.pen ? `<em class="br-pen">Pen: ${m.pen[0]}-${m.pen[1]}</em>` : ''}</div>`;
    };
    const statusText = t.round >= 3
      ? (userWonCup ? `¡CAMPEÓN DE LA COPA SUDAMERICANA (${findT(t.championId)?.name})!` : `CAMPEÓN: ${findT(t.championId)?.name}`)
      : userAlive
        ? `Tu siguiente partido: ${roundNames[t.round]}`
        : 'Has quedado eliminado del torneo.';

    this.render('cup', `
      <div class="copa-hero-row">
        <img class="copa-trophy-art" src="./src/assets/images/copa_trophy_hero_1797715629104.jpg" alt="Copa Sudamericana" referrerpolicy="no-referrer">
        <header class="head"><span class="head-step">COPA</span><h1>CUADRO DE ELIMINATORIAS</h1></header>
      </div>
      <div class="mp-notice">${esc(statusText)}</div>
      <div class="bracket-grid">
        ${t.rounds.map((r, ri) => `<div class="br-col"><h3>${roundNames[ri]}</h3>${r.map(matchBox).join('')}</div>`).join('')}
      </div>
      <div class="foot">
        <button class="btn" data-nav data-act="back">MENÚ</button>
        <button class="btn" data-nav data-act="reset">REINICIAR COPA</button>
        ${userAlive ? `<button class="btn go big" data-nav data-default data-act="playNext">JUGAR ${roundNames[t.round]} ▶</button>` : ''}
      </div>
    `, {
      playNext: () => {
        const m = curRound[0];
        const home = findT(m.a), away = findT(m.b);
        const userSide = home.id === t.userTeamId ? 0 : 1;
        g.audio.ui('ok');
        g.startMatch({
          home, away,
          homeTactics: this.tacticsFor(home),
          awayTactics: this.tacticsFor(away),
          difficulty: s.difficulty,
          halfMinutes: s.halfMinutes,
          stadiumWeather: t.round === 2 ? 'noche' : (s.stadiumWeather || 'noche'),
          tiebreaker: 'extra_penalties',
          tournament: true,
          userSide,
        });
      },
      reset: () => { g.save.data.tournament = null; g.save.save(); this.cup(); },
      back: () => this.main(),
    }, () => this.main());
  }

  // -------------------------------------------------------------- Modo Carrera
  careerHub() {
    renderCareerHub(this);
  }

  // ------------------------------------------------------- Logros e Historial
  career() {
    const p = this.game.save.data.progress;
    const achs = p.achievements || {};
    const trophies = p.trophies || [];
    const history = p.history || [];
    this.render('career', `
      <header class="head"><span class="head-step">PERFIL</span><h1>LOGROS E HISTORIAL</h1></header>
      <div class="career-stats">
        <div><b>${p.played}</b><span>PARTIDOS</span></div>
        <div><b>${p.won}</b><span>VICTORIAS</span></div>
        <div><b>${p.gf}</b><span>GOLES</span></div>
        <div><b>${p.cleanSheets || 0}</b><span>VALLA INVICTA</span></div>
        <div><b>${p.bestStreak || 0}</b><span>MEJOR RACHA</span></div>
        <div><b>${p.penaltiesWon || 0}</b><span>TANDAS GANADAS</span></div>
        <div><b>${p.onlineWon || 0}</b><span>ONLINE GANADOS</span></div>
      </div>
      <div class="career-cols">
        <section class="career-box">
          <h3>LOGROS (${Object.keys(achs).length}/${ACHIEVEMENTS.length})</h3>
          <div class="ach-grid">
            ${ACHIEVEMENTS.map((a) => {
              const ok = !!achs[a.id];
              return `<div class="ach${ok ? ' on' : ''}"><b>${ok ? '★' : '☆'} ${esc(a.name)}</b><span>${esc(a.desc)}</span></div>`;
            }).join('')}
          </div>
        </section>
        <section class="career-box">
          <h3>VITRINA DE TROFEOS (${trophies.length})</h3>
          <div class="trophy-list">
            ${trophies.length ? trophies.map((tr) => `<div class="trophy"><b>🏆 ${esc(tr.name)}</b><span>${esc(tr.team)} · ${esc(tr.date)}</span></div>`).join('') : '<p class="mute sm">Gana la Copa Sudamericana para conseguir tu primer trofeo.</p>'}
          </div>
          <h3>ÚLTIMOS PARTIDOS</h3>
          <div class="hist-list">
            ${history.length ? history.slice(0, 8).map((h) => `<div class="hist-row"><b>${esc(h.team)} ${h.gf}-${h.ga} ${esc(h.rival)}</b><span>${esc(h.difficulty || '')}${h.shootoutWin ? ' · PEN ✓' : h.shootoutLoss ? ' · PEN ✕' : ''}</span></div>`).join('') : '<p class="mute sm">Todavía no has completado ningún partido.</p>'}
          </div>
        </section>
      </div>
      <div class="foot"><button class="btn go" data-nav data-default data-act="back">VOLVER</button></div>
    `, { back: () => this.main() }, () => this.main());
  }

  // ------------------------------------------------------------- Multijugador
  multiplayer(errorMsg = '') {
    const g = this.game;
    const net = g.network;
    const mpState = this.state.mp || (this.state.mp = { playerName: 'Jugador', roomName: 'Copa Sudamericana', code: '', mode: 'normal', filter: 'all' });
    if (!mpState.mode) mpState.mode = 'normal';
    if (!mpState.filter) mpState.filter = 'all';

    const filterRooms = (rooms) => {
      const list = Array.isArray(rooms) ? rooms : [];
      if (mpState.filter === 'all') return list;
      return list.filter((r) => (r.mode || 'normal') === mpState.filter);
    };

    const pingClass = (ms) => (ms == null ? '' : ms < 55 ? 'good' : ms < 120 ? 'mid' : 'bad');

    const renderRoomsListHtml = (rooms) => {
      const filtered = filterRooms(rooms);
      return filtered.length
        ? filtered.map((r) => {
          const h = TEAMS.find((t) => t.id === r.homeId) || TEAMS[0];
          const a = TEAMS.find((t) => t.id === r.awayId) || TEAMS[1];
          const isFs = r.mode === 'futsal';
          return `<div class="mp-room-row">
            <div>
              <b>${esc(r.name)} <span class="mp-mode-tag${isFs ? ' fs' : ''}">${isFs ? 'FÚTBOL SALA 5v5' : '11 vs 11'}</span></b>
              <span>${esc(r.hostName)} · ${esc(h.short)} vs ${esc(a.short)} · Código <em>${esc(r.id)}</em></span>
            </div>
            <button class="btn go" data-nav data-act="join-id" data-arg="${esc(r.id)}">UNIRSE</button>
          </div>`;
        }).join('')
        : `<p class="mute sm">No hay salas abiertas${mpState.filter === 'all' ? '' : mpState.filter === 'futsal' ? ' de Fútbol Sala' : ' de 11 vs 11'}. Crea una y comparte el código de 6 dígitos.</p>`;
    };

    const rooms = net.rooms || [];
    const statusText = net.connected
      ? `SERVIDOR EN LÍNEA${net.pingMs ? ` · ${net.pingMs} ms` : ''}`
      : (net.status || 'Conectando…').toUpperCase();

    this.render('multiplayer', `
      <header class="head">
        <span class="head-step">1v1 · 11v11 · 5v5</span>
        <h1>MULTIJUGADOR</h1>
        <span class="mp-net-status${net.connected ? ' ok' : ''}"><i class="mp-ping-dot ${pingClass(net.pingMs)}"></i>${esc(statusText)}</span>
      </header>
      <div class="mp-error" data-mp-error${errorMsg ? '' : ' hidden'}>${esc(errorMsg)}</div>
      <div class="mp-grid">
        <section class="mp-card mp-local">
          <div class="modal-tag">MISMO TECLADO · SIN LATENCIA</div>
          <h2>2 JUGADORES LOCAL</h2>
          <p>Enfréntate cara a cara en el mismo teclado. Elige entre partido clásico <b>11 vs 11</b> o <b>Fútbol Sala 5v5</b> en parquet indoor.</p>
          <div class="mp-keys-box">
            <div><b>J1 (LOCAL)</b><span><kbd>WASD</kbd> Mover · <kbd>ESPACIO</kbd> Pase · <kbd>E</kbd> Tiro · <kbd>R</kbd> Centro · <kbd>Q</kbd> Cambiar</span></div>
            <div><b>J2 (VISITANTE)</b><span><kbd>FLECHAS</kbd> Mover · <kbd>K</kbd> Pase · <kbd>L</kbd> Tiro · <kbd>I</kbd> Centro · <kbd>U</kbd> Cambiar</span></div>
          </div>
          <div class="mp-local-btns">
            <button class="btn go big" data-nav data-default data-act="local2p">⚽ 11 vs 11 LOCAL ▶</button>
            <button class="btn mp-fs-btn big" data-nav data-act="local2pFutsal">🏟️ FÚTBOL SALA 5v5 LOCAL ▶</button>
          </div>
        </section>

        <section class="mp-card mp-online">
          <div class="modal-tag">TIEMPO REAL · WEBSOCKET</div>
          <h2>MULTIJUGADOR ONLINE</h2>
          <p>Servidor autoritativo con cero desincronización, chat rápido, selección de camiseta y soporte completo para <b>11 vs 11</b> y <b>Fútbol Sala 5v5</b>.</p>
          <div class="mp-fields">
            <label class="sm">TU NOMBRE
              <input data-mp-player data-input="mpPlayer" type="text" maxlength="18" value="${esc(mpState.playerName)}" autocomplete="off">
            </label>
            <label class="sm">NOMBRE DE LA SALA
              <input data-mp-room data-input="mpRoom" type="text" maxlength="24" value="${esc(mpState.roomName)}" autocomplete="off">
            </label>
          </div>
          <div class="mp-mode-pick">
            <button type="button" class="mp-mode-btn${mpState.mode === 'normal' ? ' on' : ''}" data-act="mpMode" data-arg="normal">⚽ PARTIDO NORMAL (11v11)</button>
            <button type="button" class="mp-mode-btn fs${mpState.mode === 'futsal' ? ' on' : ''}" data-act="mpMode" data-arg="futsal">🏟️ FÚTBOL SALA (5v5)</button>
          </div>
          <div class="mp-actions-row">
            <button class="btn go" data-nav data-act="host">CREAR SALA ${mpState.mode === 'futsal' ? 'DE SALA' : '11v11'}</button>
            <button class="btn" data-nav data-act="quickJoin">⚡ UNIRSE RÁPIDO</button>
            <button class="btn" data-nav data-act="refresh">ACTUALIZAR</button>
          </div>
          <div class="mp-join-bar">
            <input data-mp-code data-input="mpCode" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="Código de 6 dígitos (ej. 428731)" value="${esc(mpState.code)}" autocomplete="off" spellcheck="false">
            <button class="btn go" data-nav data-act="join-code">UNIRSE</button>
          </div>
          <div class="mp-rooms-wrap">
            <div class="mp-rooms-head">
              <span>SALAS ABIERTAS (${filterRooms(rooms).length})</span>
              <div class="mp-filter-chips">
                <button type="button" class="mp-fchip${mpState.filter === 'all' ? ' on' : ''}" data-act="mpFilter" data-arg="all">TODAS</button>
                <button type="button" class="mp-fchip${mpState.filter === 'normal' ? ' on' : ''}" data-act="mpFilter" data-arg="normal">11v11</button>
                <button type="button" class="mp-fchip${mpState.filter === 'futsal' ? ' on' : ''}" data-act="mpFilter" data-arg="futsal">SALA 5v5</button>
              </div>
            </div>
            <div class="mp-rooms-list">${renderRoomsListHtml(rooms)}</div>
          </div>
        </section>
      </div>
      <div class="foot">
        <button class="btn" data-nav data-act="back">VOLVER AL MENÚ</button>
      </div>
      ${this.hint([['ENTER', 'Elegir / Unirse'], ['ESC', 'Volver']])}
    `, {
      back: () => this.main(),
      local2p: () => { g.audio.ui('ok'); this.teams({ local2p: true, startMode: 'match' }); },
      local2pFutsal: () => { g.audio.ui('ok'); this.futsalSetup({ local2p: true }); },
      mpMode: (m) => { mpState.mode = m === 'futsal' ? 'futsal' : 'normal'; g.audio.ui('ok'); this.multiplayer(); },
      mpFilter: (f) => { mpState.filter = ['all', 'normal', 'futsal'].includes(f) ? f : 'all'; updateRoomsDOM(); this.multiplayer(); },
      mpPlayer: (val) => {
        mpState.playerName = String(val || '').slice(0, 18);
      },
      mpRoom: (val) => {
        mpState.roomName = String(val || '').slice(0, 24);
      },
      mpCode: (val, el) => {
        const clean = String(val || '').replace(/\D/g, '').slice(0, 6);
        mpState.code = clean;
        if (el && el.value !== clean) el.value = clean;
        const errEl = this.root.querySelector('[data-mp-error]');
        if (errEl) { errEl.textContent = ''; errEl.hidden = true; }
      },
      refresh: async () => {
        try { await net.listRooms(); } catch (e) { setMpError(e.message); }
      },
      host: async () => {
        const pn = (this.root.querySelector('[data-mp-player]')?.value || mpState.playerName || 'Anfitrión').trim() || 'Anfitrión';
        const rn = (this.root.querySelector('[data-mp-room]')?.value || mpState.roomName || 'Partida amistosa').trim() || 'Partida amistosa';
        mpState.playerName = pn; mpState.roomName = rn;
        setMpError('');
        try {
          await net.createRoom(rn, pn, mpState.mode);
        } catch (e) { setMpError(e.message); }
      },
      quickJoin: async () => {
        const pn = (this.root.querySelector('[data-mp-player]')?.value || mpState.playerName || 'Invitado').trim() || 'Invitado';
        mpState.playerName = pn;
        const matchList = (net.rooms || []).filter((r) => (mpState.filter === 'all' ? true : (r.mode || 'normal') === mpState.filter));
        const preferred = matchList.find((r) => (r.mode || 'normal') === mpState.mode) || matchList[0];
        if (!preferred) {
          setMpError('No hay salas disponibles. ¡Crea una tú y comparte el código!');
          return;
        }
        setMpError('');
        try {
          await net.joinRoom(preferred.id, pn);
        } catch (e) { setMpError(e.message); }
      },
      'join-code': async () => {
        const pn = (this.root.querySelector('[data-mp-player]')?.value || mpState.playerName || 'Invitado').trim() || 'Invitado';
        const rawCode = this.root.querySelector('[data-mp-code]')?.value ?? mpState.code ?? '';
        const code = String(rawCode).replace(/\D/g, '').slice(0, 6);
        mpState.playerName = pn; mpState.code = code;
        const codeInput = this.root.querySelector('[data-mp-code]');
        if (codeInput && codeInput.value !== code) codeInput.value = code;
        if (!/^\d{6}$/.test(code)) {
          setMpError('Introduce un código válido de 6 dígitos.');
          if (codeInput) codeInput.focus();
          return;
        }
        setMpError('');
        try {
          await net.joinRoom(code, pn);
        } catch (e) { setMpError(e.message); }
      },
      'join-id': async (id) => {
        const pn = (this.root.querySelector('[data-mp-player]')?.value || mpState.playerName || 'Invitado').trim() || 'Invitado';
        mpState.playerName = pn;
        setMpError('');
        try {
          await net.joinRoom(id, pn);
        } catch (e) { setMpError(e.message); }
      },
    }, () => this.main(), true);

    const setMpError = (msg) => {
      if (this.screen !== 'multiplayer') return;
      const errEl = this.root.querySelector('[data-mp-error]');
      if (!errEl) return;
      errEl.textContent = msg || '';
      errEl.hidden = !msg;
    };

    const updateRoomsDOM = () => {
      if (this.screen !== 'multiplayer') return;
      const list = net.rooms || [];
      const head = this.root.querySelector('.mp-rooms-head span');
      const box = this.root.querySelector('.mp-rooms-list');
      if (head) head.textContent = `SALAS ABIERTAS (${filterRooms(list).length})`;
      if (box) box.innerHTML = renderRoomsListHtml(list);
    };

    const updateStatusDOM = () => {
      if (this.screen !== 'multiplayer') return;
      const stEl = this.root.querySelector('.mp-net-status');
      if (!stEl) return;
      stEl.classList.toggle('ok', !!net.connected);
      const txt = net.connected
        ? `SERVIDOR EN LÍNEA${net.pingMs ? ` · ${net.pingMs} ms` : ''}`
        : (net.status || 'DESCONECTADO').toUpperCase();
      stEl.innerHTML = `<i class="mp-ping-dot ${pingClass(net.pingMs)}"></i>${esc(txt)}`;
    };

    this._unsubNet = net.onMessage((msg) => {
      if (this.screen !== 'multiplayer') return;
      if (msg.type === 'rooms:list') updateRoomsDOM();
      else if (msg.type === 'network:status') updateStatusDOM();
      else if (msg.type === 'room:created' || msg.type === 'room:joined') this.multiplayerLobby();
      else if (msg.type === 'room:error') setMpError(msg.message);
    });

    net.listRooms().then(() => updateStatusDOM()).catch((e) => setMpError(e.message));
  }

  multiplayerLobby(copied = false) {
    const g = this.game, net = g.network, room = net.room;
    if (!room) { this.multiplayer(); return; }
    const isHost = net.role === 'host';
    const cfg = room.config;
    const isFutsal = cfg.mode === 'futsal';
    const chatMsgs = Array.isArray(this.state.lobbyChat) ? this.state.lobbyChat : (this.state.lobbyChat = []);
    const formList = isFutsal ? FUTSAL_FORMATION_NAMES : FORMATION_NAMES;
    const durList = isFutsal ? [2, 3, 5] : DURATIONS;
    const tieList = isFutsal
      ? [['penalties', 'Penaltis'], ['extra_penalties', 'Prórroga + Pen.']]
      : TIEBREAKERS;
    const LOBBY_CHATS = ['¡Hola!', '¡Listo!', '¡Buena suerte!', '¿Fútbol Sala?', '¿11 vs 11?', '¡Vamos a jugar!'];
    const home = TEAMS.find((t) => t.id === cfg.homeId) || TEAMS[0];
    const away = TEAMS.find((t) => t.id === cfg.awayId) || TEAMS[1];
    const cycTeam = (key, d) => {
      const other = key === 'homeId' ? cfg.awayId : cfg.homeId;
      let idx = TEAMS.findIndex((t) => t.id === cfg[key]);
      do { idx = (idx + Number(d) + TEAMS.length) % TEAMS.length; } while (TEAMS[idx].id === other);
      const next = { ...cfg, [key]: TEAMS[idx].id };
      const tac = isFutsal
        ? { formation: '1-2-1', mentality: 1, pressing: 0.72, tempo: 0.85, width: 0.55 }
        : tacticsFromStyle(TEAMS[idx].style);
      if (key === 'homeId') next.homeTactics = tac;
      else next.awayTactics = tac;
      net.updateConfig(next);
    };
    const cycArr = (arr, cur, d) => arr[(Math.max(0, arr.indexOf(cur)) + Number(d) + arr.length) % arr.length];

    this.render('lobby', `
      <header class="head">
        <span class="head-step">${isHost ? 'ANFITRIÓN' : 'INVITADO'} · ${isFutsal ? 'FÚTBOL SALA 5v5' : 'PARTIDO 11 vs 11'}</span>
        <h1>SALA: ${esc(room.name)}</h1>
        <div class="lobby-code-box">
          <span>CÓDIGO</span>
          <b class="lobby-code-val">${esc(room.id)}</b>
          <button class="btn" data-act="copy">${copied ? 'COPIADO ✓' : 'COPIAR'}</button>
        </div>
      </header>

      <div class="lobby-mode-bar">
        ${isHost ? `
          <button type="button" class="mp-mode-btn${!isFutsal ? ' on' : ''}" data-act="setMode" data-arg="normal">⚽ PARTIDO NORMAL (11 vs 11)</button>
          <button type="button" class="mp-mode-btn fs${isFutsal ? ' on' : ''}" data-act="setMode" data-arg="futsal">🏟️ FÚTBOL SALA (5 vs 5)</button>
        ` : `
          <span class="mp-mode-tag${isFutsal ? ' fs' : ''}" style="font-size:0.9em;padding:6px 14px">${isFutsal ? '🏟️ MODO: FÚTBOL SALA 5v5 (PARQUET INDOOR)' : '⚽ MODO: PARTIDO NORMAL 11 vs 11'}</span>
        `}
      </div>

      <div class="lobby-players">
        <div class="lobby-slot mine">
          <span class="eyebrow">LOCAL · ANFITRIÓN</span>
          <b>${esc(room.hostName)}</b>
          <small>${isHost ? `Tú · ${net.pingMs ? `${net.pingMs} ms` : 'Conectado'}` : 'Rival'}</small>
        </div>
        <div class="lobby-vs">VS</div>
        <div class="lobby-slot ${room.guestName ? 'connected' : 'waiting'}">
          <span class="eyebrow">VISITANTE · INVITADO</span>
          <b>${room.guestName ? esc(room.guestName) : 'Esperando rival…'}</b>
          <small>${room.guestName ? (room.guestReady ? 'LISTO PARA JUGAR ✓' : 'En la sala (eligiendo ajustes)') : 'Comparte el código ' + esc(room.id) + ' o juega contra IA'}</small>
        </div>
      </div>

      <div class="vs-wrap">
        <section class="team t-home${isHost ? ' mine' : ''}" style="--tc:${home.home.shirt};--ta:${home.home.accent}">
          <div class="team-tag">LOCAL${isHost ? '<b>TÚ</b>' : '<i>RIVAL</i>'}</div>
          <div class="team-pick">
            ${isHost ? '<button class="arrow" data-act="home" data-arg="-1">◀</button>' : ''}
            <div class="team-id">
              <img class="crest" src="${crestURL(home, 200)}" alt="">
              <h2>${esc(home.name)}</h2>
              <p>${esc(home.tagline)}</p>
            </div>
            ${isHost ? '<button class="arrow" data-act="home" data-arg="1">▶</button>' : ''}
          </div>
          <div class="team-ovr"><b>${home.ovr}</b><span>MEDIA</span></div>
          <div class="style"><span>${esc(cfg.homeTactics?.formation || (isFutsal ? '1-2-1' : home.style.formation))}</span><span>${cfg.homeKit === 'away' ? 'SUPLENTE' : 'TITULAR'}</span></div>
        </section>
        <div class="vs">VS</div>
        <section class="team t-away${!isHost ? ' mine' : ''}" style="--tc:${away.home.shirt};--ta:${away.home.accent}">
          <div class="team-tag">VISITANTE${!isHost ? '<b>TÚ</b>' : room.guestName ? '<i>RIVAL</i>' : '<i>IA</i>'}</div>
          <div class="team-pick">
            ${isHost ? '<button class="arrow" data-act="away" data-arg="-1">◀</button>' : ''}
            <div class="team-id">
              <img class="crest" src="${crestURL(away, 200)}" alt="">
              <h2>${esc(away.name)}</h2>
              <p>${esc(away.tagline)}</p>
            </div>
            ${isHost ? '<button class="arrow" data-act="away" data-arg="1">▶</button>' : ''}
          </div>
          <div class="team-ovr"><b>${away.ovr}</b><span>MEDIA</span></div>
          <div class="style"><span>${esc(cfg.awayTactics?.formation || (isFutsal ? '1-2-1' : away.style.formation))}</span><span>${cfg.awayKit === 'home' ? 'TITULAR' : cfg.awayKit === 'away' ? 'SUPLENTE' : 'AUTO'}</span></div>
        </section>
      </div>

      <div class="lobby-bar">
        <div class="row"><span class="row-l">DURACIÓN</span><span class="row-v">
          ${isHost ? '<button class="arrow sm" data-act="dur" data-arg="-1">◀</button>' : ''}
          <b>${cfg.halfMinutes} MIN</b>
          ${isHost ? '<button class="arrow sm" data-act="dur" data-arg="1">▶</button>' : ''}
        </span></div>
        ${isFutsal ? `
          <div class="row"><span class="row-l">ARENA</span><span class="row-v"><b>PARQUET 48×28m · 6ª=DP</b></span></div>
        ` : `
          <div class="row"><span class="row-l">CLIMA</span><span class="row-v">
            ${isHost ? '<button class="arrow sm" data-act="weather" data-arg="-1">◀</button>' : ''}
            <b>${(WEATHER.find((w) => w[0] === cfg.stadiumWeather) || WEATHER[4])[1]}</b>
            ${isHost ? '<button class="arrow sm" data-act="weather" data-arg="1">▶</button>' : ''}
          </span></div>
          <div class="row"><span class="row-l">CÉSPED</span><span class="row-v">
            ${isHost ? '<button class="arrow sm" data-act="turf" data-arg="-1">◀</button>' : ''}
            <b>${(TURF_CONDITIONS[cfg.turfCondition || 'auto'] || TURF_CONDITIONS.auto).name}</b>
            ${isHost ? '<button class="arrow sm" data-act="turf" data-arg="1">▶</button>' : ''}
          </span></div>
        `}
        <div class="row"><span class="row-l">DESEMPATE</span><span class="row-v">
          ${isHost ? '<button class="arrow sm" data-act="tie" data-arg="-1">◀</button>' : ''}
          <b>${(tieList.find((t) => t[0] === (cfg.tiebreaker || tieList[0][0])) || tieList[0])[1]}</b>
          ${isHost ? '<button class="arrow sm" data-act="tie" data-arg="1">▶</button>' : ''}
        </span></div>
        <div class="row"><span class="row-l">CAMISETA</span><span class="row-v">
          <button class="arrow sm" data-act="kit" data-arg="1">↻</button>
          <b>${isHost ? (cfg.homeKit === 'away' ? 'SUPLENTE' : 'TITULAR') : (cfg.awayKit === 'home' ? 'TITULAR' : cfg.awayKit === 'away' ? 'SUPLENTE' : 'AUTO')}</b>
        </span></div>
        ${!isHost ? `<div class="row"><span class="row-l">TU FORMACIÓN</span><span class="row-v">
          <button class="arrow sm" data-act="g-form" data-arg="-1">◀</button>
          <b>${esc(cfg.awayTactics?.formation || formList[0])}</b>
          <button class="arrow sm" data-act="g-form" data-arg="1">▶</button>
        </span></div>` : `<div class="row"><span class="row-l">TU FORMACIÓN</span><span class="row-v">
          <button class="arrow sm" data-act="h-form" data-arg="-1">◀</button>
          <b>${esc(cfg.homeTactics?.formation || formList[0])}</b>
          <button class="arrow sm" data-act="h-form" data-arg="1">▶</button>
        </span></div>`}
      </div>

      <div class="lobby-chat-bar">
        <div class="lobby-chat-btns">
          ${LOBBY_CHATS.map((txt, i) => `<button type="button" class="mp-fchip" data-act="chat" data-arg="${i}">${esc(txt)}</button>`).join('')}
        </div>
        <div class="lobby-chat-feed" data-lobby-chat>
          ${chatMsgs.slice(-3).map((m) => `<span class="lobby-bubble ${m.role === net.role ? 'me' : ''}"><b>${esc(m.sender)}:</b> ${esc(m.text)}</span>`).join('')}
        </div>
      </div>

      <div class="foot">
        <button class="btn" data-nav data-act="leave">SALIR DE LA SALA</button>
        ${isHost ? '<button class="btn" data-nav data-act="swap">INTERCAMBIAR LADOS</button>' : ''}
        ${isHost
          ? `<button class="btn go big" data-nav data-default data-act="start">${room.guestName ? (isFutsal ? '¡INICIAR SALA 5v5! ▶' : '¡INICIAR PARTIDO! ▶') : 'EMPEZAR (O ESPERAR RIVAL) ▶'}</button>`
          : `<button class="btn ${room.guestReady ? 'go' : ''} big" data-nav data-default data-act="ready">${room.guestReady ? 'LISTO ✓ (CANCELAR)' : 'MARCAR LISTO'}</button>`}
      </div>
      ${this.hint([['ESC', 'Salir de la sala']])}
    `, {
      copy: async () => {
        let ok = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(room.id);
            ok = true;
          }
        } catch { /* fallback below */ }
        if (!ok) {
          try {
            const ta = document.createElement('textarea');
            ta.value = room.id;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
          } catch { /* noop */ }
        }
        this.multiplayerLobby(true);
      },
      setMode: (m) => {
        g.audio.ui('ok');
        net.updateConfig({ mode: m === 'futsal' ? 'futsal' : 'normal' });
      },
      home: (d) => cycTeam('homeId', d),
      away: (d) => cycTeam('awayId', d),
      dur: (d) => net.updateConfig({ halfMinutes: cycArr(durList, cfg.halfMinutes, d) }),
      weather: (d) => net.updateConfig({ stadiumWeather: cycArr(WEATHER.map((w) => w[0]), cfg.stadiumWeather, d) }),
      turf: (d) => net.updateConfig({ turfCondition: cycArr(Object.keys(TURF_CONDITIONS), cfg.turfCondition || 'auto', d) }),
      tie: (d) => net.updateConfig({ tiebreaker: cycArr(tieList.map((t) => t[0]), cfg.tiebreaker || tieList[0][0], d) }),
      kit: () => {
        g.audio.ui('ok');
        if (isHost) net.updateConfig({ homeKit: cfg.homeKit === 'away' ? 'home' : 'away' });
        else {
          const nextKit = cfg.awayKit === 'auto' ? 'home' : cfg.awayKit === 'home' ? 'away' : 'auto';
          net.setGuestKit(nextKit);
        }
      },
      swap: () => net.swapSides(),
      chat: (idx) => { g.audio.ui('ok'); net.sendLobbyChat(Number(idx)); },
      'h-form': (d) => {
        const f = cycArr(formList, cfg.homeTactics?.formation || formList[0], d);
        net.updateConfig({ homeTactics: { ...(cfg.homeTactics || tacticsFromStyle(home.style)), formation: f } });
      },
      'g-form': (d) => {
        const f = cycArr(formList, cfg.awayTactics?.formation || formList[0], d);
        net.setGuestTactics({ ...(cfg.awayTactics || tacticsFromStyle(away.style)), formation: f });
      },
      ready: () => net.setReady(!room.guestReady),
      start: () => { g.audio.ui('ok'); net.startMatch(); },
      leave: () => { this.state.lobbyChat = []; net.close(); this.multiplayer(); },
    }, () => { this.state.lobbyChat = []; net.close(); this.multiplayer(); });

    this._unsubNet = net.onMessage((msg) => {
      if (['room:peer_joined', 'room:peer_left', 'room:updated'].includes(msg.type) && this.screen === 'lobby') {
        this.multiplayerLobby();
      } else if (msg.type === 'room:chat' && this.screen === 'lobby') {
        chatMsgs.push({ role: msg.role, sender: msg.sender, text: msg.text });
        if (chatMsgs.length > 6) chatMsgs.splice(0, chatMsgs.length - 6);
        const feed = this.root.querySelector('[data-lobby-chat]');
        if (feed) {
          feed.innerHTML = chatMsgs.slice(-3).map((m) => `<span class="lobby-bubble ${m.role === net.role ? 'me' : ''}"><b>${esc(m.sender)}:</b> ${esc(m.text)}</span>`).join('');
        }
      } else if (msg.type === 'room:closed') {
        this.state.lobbyChat = [];
        this.multiplayer(msg.reason || 'La sala se ha cerrado.');
      }
    });
  }

  // ------------------------------------------------------ Selección de equipos
  teams(opts) {
    const g = this.game, last = g.save.data.last;
    if (opts && opts.local2p !== undefined) this.state.local2p = !!opts.local2p;
    if (opts && opts.startMode !== undefined) this.state.startMode = opts.startMode;
    const is2p = !!this.state.local2p;
    const startMode = this.state.startMode || 'match';
    const nemesis = (!is2p && startMode === 'match') ? getNemesisInfo(g.save) : null;
    const st = this.state.teams || (this.state.teams = {
      home: Math.max(0, TEAMS.findIndex((t) => t.id === last.home)),
      away: Math.max(0, TEAMS.findIndex((t) => t.id === last.away)),
      side: last.side === 1 ? 1 : last.side === null ? null : 0,
      homeKit: 'home', awayKit: 'auto',
    });
    if (startMode !== 'match' && st.side === null) st.side = 0;
    if (!this.state.leagueFilter) this.state.leagueFilter = 'all';
    const activeLg = this.state.leagueFilter;
    const pool = activeLg === 'all' ? TEAMS : teamsByLeague(activeLg);
    if (st.home === st.away) st.away = (st.away + 1) % TEAMS.length;
    const chemEst = (t, isHome) => {
      const base = 62 + Math.min(24, 11 * 2.1);
      const alt = isHome && (Number(t.altitudeM) || 0) >= 2000 ? 5 : 0;
      return Math.min(99, Math.round(base + 6 + alt));
    };
    const panel = (which, idx) => {
      const t = TEAMS[idx];
      const lg = getLeague(t.leagueId || t.country);
      const mine = is2p ? true : st.side === (which === 'home' ? 0 : 1);
      const isNem = !!(nemesis && nemesis.team.id === t.id && !mine && st.side !== null);
      const badge = is2p
        ? (which === 'home' ? '<b>J1</b>' : '<b class="p2-tag">J2</b>')
        : (mine ? '<b>TÚ</b>' : st.side === null ? '' : isNem ? '<b class="badge-nemesis">🔥 NÉMÉSIS +50%</b>' : '<i>IA</i>');
      const kitSel = which === 'home' ? st.homeKit : st.awayKit;
      const kits = which === 'home' ? [['home', '1ª'], ['away', '2ª']] : [['auto', 'AUTO'], ['home', '1ª'], ['away', '2ª']];
      const altM = Number(t.altitudeM) || 0;
      const chem = chemEst(t, which === 'home');
      return `
      <section class="team t-${which}${mine ? ' mine' : ''}" style="--tc:${t.home.shirt};--ta:${t.home.accent}">
        <div class="team-tag">${which === 'home' ? 'LOCAL' : 'VISITANTE'}${badge}</div>
        <div class="team-pick" data-nav data-adj="${which}" ${which === 'home' ? 'data-default' : ''}>
          <button class="arrow" data-act="${which}" data-arg="-1" aria-label="Equipo anterior">◀</button>
          <div class="team-id">
            <img class="crest" src="${crestURL(t, 200)}" alt="">
            <h2>${esc(t.name)}</h2>
            <p>${esc(t.tagline)}</p>
          </div>
          <button class="arrow" data-act="${which}" data-arg="1" aria-label="Equipo siguiente">▶</button>
        </div>
        <div class="team-meta-pills">
          <span class="tm-pill">${lg.flag} ${esc(t.country)}</span>
          ${t.stadium ? `<span class="tm-pill">🏟 ${esc(t.stadium)}</span>` : ''}
          ${altM >= 2000 ? `<span class="tm-pill alt">⛰ ${altM.toLocaleString('es-ES')}m</span>` : ''}
          <span class="tm-pill chem">🤝 QUÍMICA ${chem}</span>
        </div>
        <div class="team-ovr"><b>${t.ovr}</b><span>MEDIA</span></div>
        <div class="stats">${bar('ATAQUE', t.att)}${bar('MEDIO', t.mid)}${bar('DEFENSA', t.def)}</div>
        <div class="row" data-nav data-adj="${which}Kit">
          <span class="row-l">EQUIPACIÓN</span>
          <span class="row-v">${kits
            .map(([id, lb]) => `<button class="chip${kitSel === id ? ' on' : ''}" data-act="${which}KitSet" data-arg="${id}">${lb}${id !== 'auto' ? kitSwatch(t[id]) : ''}</button>`).join('')}</span>
        </div>
        <div class="style">
          <span>${t.style.formation}</span>
          <span>${MENTALITIES.find((m) => m.id === t.style.mentality).name}</span>
        </div>
      </section>`;
    };
    const sideName = st.side === 0 ? 'LOCAL' : st.side === 1 ? 'VISITANTE' : 'ESPECTADOR (IA vs IA)';
    const modeTitle = startMode === 'shootout'
      ? 'TANDA DE PENALTIS'
      : startMode === 'targets'
        ? 'TIRO AL BLANCO'
        : startMode === 'freekick_challenge'
          ? 'MAESTRO DE FALTAS'
          : startMode === 'gk_challenge'
            ? 'PORTERO HEROICO'
            : startMode === 'training'
              ? 'ENTRENAMIENTO'
              : (is2p ? 'MODO 2 JUGADORES LOCAL (1v1)' : 'MATCH CENTER / PREPARTIDO');
    const modeSub = startMode === 'shootout'
      ? 'DUELO DESDE LOS 11 METROS'
      : startMode === 'targets'
        ? '10 RONDAS DE PRECISIÓN CONTRA DIANAS 3D'
        : startMode === 'freekick_challenge'
          ? '8 TIROS LIBRES CON BARRERA Y BONUS ESCUADRA'
          : startMode === 'gk_challenge'
            ? '8 DISPAROS AL ARCO · ¡ATÁJALOS COMO GUARDAMETA!'
            : startMode === 'training'
              ? 'PRÁCTICA EN EL CAMPO'
              : is2p ? '1 VS 1 MISMO TECLADO' : 'PARTIDO AMISTOSO';
    const redraw = () => this.teams();
    const cyc = (key, d) => {
      const other = key === 'home' ? 'away' : 'home';
      const src = pool.length >= 2 ? pool : TEAMS;
      let pos = src.indexOf(TEAMS[st[key]]);
      if (pos < 0) pos = 0;
      const dir = Number(d) || 1;
      for (let i = 0; i < src.length; i++) {
        pos = (pos + dir + src.length) % src.length;
        const candIdx = TEAMS.indexOf(src[pos]);
        if (candIdx >= 0 && candIdx !== st[other]) {
          st[key] = candIdx;
          break;
        }
      }
      redraw();
    };
    const goNext = () => {
      this.game.audio.ui('ok');
      this.state.tactics = null;
      if (startMode !== 'match') this.launch();
      else this.tactics();
    };
    const activeLeagueObj = activeLg === 'all' ? null : getLeague(activeLg);
    const homeTeam = TEAMS[st.home];
    const homeAlt = Number(homeTeam?.altitudeM) || 0;
    const contextRight = activeLeagueObj
      ? `${activeLeagueObj.flag} ${activeLeagueObj.name.toUpperCase()} · ${pool.length} CLUBES`
      : `10 LIGAS CONMEBOL · ${TEAMS.length} CLUBES`;
    this.render('teams', `
      <header class="head teams-head"><div class="teams-kicker">${modeTitle}</div><span class="head-step">${startMode === 'match' ? '01 — 03' : 'MODO DIRECTO'}</span><h1>ELIGE EQUIPOS</h1><div class="teams-status">◆ PREVIA DE CLUBES</div></header>
      <div class="match-context"><span>${modeSub}</span><b>${esc(homeTeam?.stadium || 'ESTADIO SUDAMERICANO')}${homeAlt >= 2000 ? ` · ⛰ ${homeAlt.toLocaleString('es-ES')}m` : ''}</b><em>${esc(contextRight)}</em></div>
      <div class="league-bar">
        <button class="lg-chip${activeLg === 'all' ? ' on' : ''}" data-act="league" data-arg="all">🌎 TODAS (${TEAMS.length})</button>
        ${LEAGUES.map((l) => `<button class="lg-chip${activeLg === l.id ? ' on' : ''}" data-act="league" data-arg="${l.id}">${l.flag} ${esc(l.country)}</button>`).join('')}
      </div>
      <div class="vs-wrap">
        ${panel('home', st.home)}
        <div class="vs">VS</div>
        ${panel('away', st.away)}
      </div>
      <div class="foot">
        ${startMode === 'shootout'
          ? `<div class="row row-wide" data-nav data-adj="toggle2p"><span class="row-l">JUGADORES</span><span class="row-v"><button class="arrow sm" data-act="toggle2p">◀</button><b>${is2p ? '2 JUGADORES LOCAL (1v1)' : '1 JUGADOR vs IA'}</b><button class="arrow sm" data-act="toggle2p">▶</button></span></div>`
          : is2p
            ? '<div class="row row-wide"><span class="row-l">MODO</span><span class="row-v"><b>J1 (LOCAL) vs J2 (VISITANTE)</b></span></div>'
            : `<div class="row row-wide" data-nav data-adj="side"><span class="row-l">JUEGAS CON</span><span class="row-v"><button class="arrow sm" data-act="side" data-arg="-1">◀</button><b>${sideName}</b><button class="arrow sm" data-act="side" data-arg="1">▶</button></span></div>`}
        <button class="btn go" data-nav data-act="next">${startMode === 'match' ? 'CONTINUAR ▶' : '¡AL CAMPO! ▶'}</button>
      </div>
      ${this.hint([['← →', 'Cambiar'], ['↑ ↓', 'Moverse'], ['ENTER', 'Continuar'], ['ESC', 'Volver']])}
    `, {
      league: (id) => {
        this.state.leagueFilter = id;
        if (id !== 'all') {
          const list = teamsByLeague(id);
          if (list.length) {
            if (!list.includes(TEAMS[st.home])) st.home = TEAMS.indexOf(list[0]);
            if (list.length > 1 && (!list.includes(TEAMS[st.away]) || st.away === st.home)) {
              const alt = list.find((x) => TEAMS.indexOf(x) !== st.home);
              if (alt) st.away = TEAMS.indexOf(alt);
            }
          }
        }
        g.audio.ui('move');
        redraw();
      },
      home: (d) => cyc('home', d), away: (d) => cyc('away', d),
      homeKit: () => { st.homeKit = st.homeKit === 'home' ? 'away' : 'home'; redraw(); },
      awayKit: (d) => { const o = ['auto', 'home', 'away']; st.awayKit = o[(o.indexOf(st.awayKit) + Number(d) + 3) % 3]; redraw(); },
      homeKitSet: (id) => { st.homeKit = id; redraw(); },
      awayKitSet: (id) => { st.awayKit = id; redraw(); },
      side: (d) => { const o = startMode === 'match' ? [0, 1, null] : [0, 1]; st.side = o[(o.indexOf(st.side) + Number(d) + o.length) % o.length]; redraw(); },
      toggle2p: () => { this.state.local2p = !this.state.local2p; redraw(); },
      next: goNext,
      enter: goNext,
    }, () => { if (is2p && startMode === 'match') this.multiplayer(); else this.main(); }, true);
    this.game.audio.music('select');
  }

  /** Táctica de trabajo para el equipo indicado (guardada o la propia del club). */
  tacticsFor(team) {
    const saved = this.game.save.data.tactics[team.id];
    return saved && FORMATIONS[saved.formation] ? { ...tacticsFromStyle(team.style), ...saved } : tacticsFromStyle(team.style);
  }

  pitchHTML(team, formation, customSlots = {}, lineupOverride = null) {
    const baseFormation = formation === 'PERSONALIZADA' ? (this.state.tactics?.baseFormation || '4-3-3') : formation;
    const lineup = lineupOverride || pickLineup(team.squad, baseFormation);
    const k = team.home;
    const note = this.state.tacBenchSel
      ? 'AHORA ELIGE UN TITULAR EN EL CAMPO PARA CAMBIARLO'
      : this.state.tacSelected
        ? 'ELIGE UN SUPLENTE ABAJO O CLIC EN EL CAMPO PARA MOVER'
        : 'CLIC: ELIGE · CLIC EN SUPLENTE: CAMBIAR · CAMPO: MOVER';
    const isFutsal = !!(FUTSAL_FORMATIONS[baseFormation] || (lineupOverride && lineupOverride.length <= 5));
    return `<div class="pitch">
      <div class="pitch-caption">
        <span>${isFutsal ? 'QUINTETO INICIAL' : 'ONCE INICIAL'}</span>
        <b>${esc(team.name)}</b>
        <em>${esc(formation)}${formation === 'PERSONALIZADA' ? ` · BASE ${esc(baseFormation)}` : ''} · ${lineup.length} JUGADORES</em>
        <small class="pitch-edit-note">${note}</small>
      </div>
      <div class="pitch-in" data-act="place-player">
      <i class="pl-mid"></i><i class="pl-circle"></i><i class="pl-box a"></i><i class="pl-box b"></i>
      ${lineup.map((e) => {
        const gk = e.slot.role === 'GK';
        const custom = customSlots[e.player.id];
        const d = custom ? custom.d : e.slot.d;
        const w = custom ? custom.w : e.slot.w;
        const y = gk ? 93 : 82 - d * 68;
        const x = 50 + w * 40;
        const selected = this.state.tacSelected === e.player.id;
        const swapReady = !!this.state.tacBenchSel;
        return `<div class="tok${gk ? ' gk' : ''}${selected ? ' selected' : ''}${swapReady ? ' swap-ready' : ''}" data-nav data-act="select-player" data-player="${esc(e.player.id)}" style="left:${x}%;top:${y}%;--c:${gk ? '#f2e94e' : k.shirt};--n:${gk ? '#1a1a1a' : k.num}">
          <b>${e.player.number}</b><span>${esc(e.player.short)}</span><em>${POS_LABEL[e.slot.role] || e.player.pos} · ${e.player.ovr}</em></div>`;
      }).join('')}
    </div></div>`;
  }

  // ------------------------------------------------------ Formación y táctica
  tactics(inMatch, ret, customTeam = null, onCustomSave = null) {
    const g = this.game;
    if (ret) this._tacRet = ret;
    if (customTeam !== undefined && ret) {
      this._tacCustomTeam = customTeam;
      this._tacCustomSave = onCustomSave;
    }
    const cTeam = this._tacCustomTeam || null;
    const cSave = this._tacCustomSave || null;
    const leave = () => {
      this._tacCustomTeam = null;
      this._tacCustomSave = null;
      this.state.tacSelected = null;
      this.state.tacBenchSel = null;
      this.state.tacBenchRec = null;
      this.state.tacMsg = null;
      if (this._tacRet) this._tacRet();
      else this.pause();
    };
    const sel = this.state.teams;
    let team, tac, tObj = null, side = 0;
    if (inMatch) {
      side = g.networkMode === 'guest' ? 1 : (g.match.userTeam ? g.match.userTeam.side : 0);
      tObj = g.networkMode ? g.match.teams[side] : g.match.userTeam;
      team = tObj.data;
      tac = tObj.tactics;
    } else if (cTeam) {
      team = cTeam;
      tac = this.state.tactics || (this.state.tactics = this.tacticsFor(team));
    } else {
      side = this.state.local2p ? 0 : (sel.side === null ? 0 : sel.side);
      team = TEAMS[side === 0 ? sel.home : sel.away];
      tac = this.state.tactics || (this.state.tactics = this.tacticsFor(team));
    }
    const redraw = () => this.tactics(inMatch);
    const done = () => {
      g.save.saveTactics(team.id, tac);
      this.state.tacSelected = null;
      this.state.tacBenchSel = null;
      this.state.tacBenchRec = null;
      this.state.tacMsg = null;
      if (inMatch) {
        if (g.networkMode) g.network.sendTactics(tac);
        leave();
      } else if (cSave) {
        g.audio.ui('ok');
        const cb = cSave;
        this._tacCustomTeam = null;
        this._tacCustomSave = null;
        cb(tac);
      } else { g.audio.ui('ok'); this.matchSetup(); }
    };
    tac.customSlots = tac.customSlots || {};
    const isFutsalTac = (inMatch && !!tObj?.isFutsal) || (!inMatch && !!(cTeam?.futsal || cTeam?.squad?.[0]?.futsal));
    const formList = isFutsalTac ? FUTSAL_FORMATION_NAMES : FORMATION_NAMES;
    const defaultForm = isFutsalTac ? '1-2-1' : '4-3-3';
    if (isFutsalTac && tac.formation !== 'PERSONALIZADA' && !FUTSAL_FORMATIONS[tac.formation]) {
      tac.formation = defaultForm;
    }
    const baseFormation = tac.formation === 'PERSONALIZADA' ? (tac.baseFormation || defaultForm) : tac.formation;
    const activeLineup = inMatch && tObj
      ? tObj.players.filter((p) => !p.sentOff).map((p) => ({ slot: p.slot, player: p.data }))
      : pickLineup(team.squad, baseFormation, tac.lineupIds);
    const benchList = inMatch && tObj
      ? tObj.bench
      : team.squad.filter((p) => !activeLineup.some((e) => e.player.id === p.id));
    const isFlying = !!(inMatch && tObj && tObj.isFutsal);
    const subsLeft = inMatch && tObj ? (isFlying ? Infinity : Math.max(0, tObj.maxSubs - tObj.subsUsed)) : null;

    const doSwap = (starterId, benchId) => {
      if (!starterId || !benchId) return;
      if (inMatch && tObj) {
        if (!isFlying && subsLeft <= 0) {
          this.state.tacMsg = 'No quedan sustituciones disponibles en este partido.';
          g.audio.ui('move');
          redraw();
          return;
        }
        const outP = tObj.players.find((p) => p.data.id === starterId && !p.sentOff);
        const inP = tObj.bench.find((b) => b.id === benchId);
        if (!outP || !inP) return;
        const ok = g.substitute(side, starterId, benchId);
        if (!ok) {
          this.state.tacMsg = 'Para sustituir al portero debes elegir otro portero.';
          g.audio.ui('move');
        } else {
          this.state.tacMsg = `Cambio realizado: sale ${outP.data.short} · entra ${inP.short}`;
          g.audio.ui('ok');
        }
        this.state.tacSelected = null;
        this.state.tacBenchSel = null;
        this.state.tacBenchRec = null;
        redraw();
        return;
      }
      const curIds = activeLineup.map((e) => e.player.id);
      const si = curIds.indexOf(starterId);
      const inPlayer = benchList.find((b) => b.id === benchId);
      const outPlayer = activeLineup[si]?.player;
      if (si < 0 || !inPlayer || !outPlayer) return;
      curIds[si] = benchId;
      tac.lineupIds = curIds;
      if (tac.customSlots[starterId]) {
        tac.customSlots[benchId] = { ...tac.customSlots[starterId] };
        delete tac.customSlots[starterId];
      }
      for (const rk of ['captainId', 'penTakerId', 'fkTakerId']) {
        if (tac[rk] === starterId) tac[rk] = benchId;
      }
      this.state.tacSelected = null;
      this.state.tacBenchSel = null;
      this.state.tacBenchRec = null;
      this.state.tacMsg = `Cambio guardado: sale ${outPlayer.short} · entra ${inPlayer.short}`;
      g.audio.ui('ok');
      redraw();
    };

    const setFormation = (f) => {
      if (f === 'PERSONALIZADA') {
        tac.baseFormation = tac.formation === 'PERSONALIZADA' ? (tac.baseFormation || defaultForm) : tac.formation;
        tac.formation = f;
      } else {
        tac.formation = f;
        tac.baseFormation = null;
        tac.customSlots = {};
        if (inMatch && !g.networkMode && g.match.userTeam) g.match.userTeam.setFormation(f);
      }
      this.state.tacSelected = null;
      this.state.tacBenchSel = null;
      this.state.tacBenchRec = null;
      redraw();
    };
    const ment = MENTALITIES.find((m) => m.id === tac.mentality) || MENTALITIES[2];
    const outfield = activeLineup.map((e) => e.player).filter((p) => p.pos !== 'GK');
    const roleHolder = (key) => outfield.find((p) => p.id === tac[key]) || outfield[outfield.length - 1] || team.squad[0];
    const cycRole = (key, d) => {
      if (!outfield.length) return;
      const curIdx = Math.max(0, outfield.findIndex((p) => p.id === roleHolder(key).id));
      tac[key] = outfield[(curIdx + Number(d) + outfield.length) % outfield.length].id;
      redraw();
    };
    const starterSelObj = this.state.tacSelected ? activeLineup.find((e) => e.player.id === this.state.tacSelected)?.player : null;
    const benchSelObj = this.state.tacBenchSel ? benchList.find((b) => b.id === this.state.tacBenchSel) : null;
    const recBenchId = starterSelObj ? (this.state.tacBenchRec || findBestSubstitute(starterSelObj, benchList)?.id || null) : null;
    const benchHint = this.state.tacMsg
      ? this.state.tacMsg
      : starterSelObj
        ? `Seleccionado ${starterSelObj.short} (#${starterSelObj.number}): pulsa △ / Y para recomendar su reemplazo.`
        : benchSelObj
          ? `Seleccionado ${benchSelObj.short} (#${benchSelObj.number}): elige un titular en el campo.`
          : 'Elige un titular y pulsa △ / Y para recomendar el mejor suplente de su posición.';
    const k = team.home;
    const hasCustomLineup = !inMatch && Array.isArray(tac.lineupIds) && tac.lineupIds.length > 0;
    const benchDisabled = inMatch && subsLeft <= 0;

    this.render('tactics', `
      <header class="head"><span class="head-step">${inMatch ? 'PAUSA' : '2 / 3'}</span><h1>FORMACIÓN Y TÁCTICA</h1>
        <div class="head-team"><img src="${crestURL(team, 96)}" alt=""><b>${esc(team.name)}</b></div></header>
      <div class="tac">
        <div class="tac-forms">
          <h3>FORMACIÓN</h3>
          ${[...formList, 'PERSONALIZADA'].map((f) => `<button class="opt${f === tac.formation ? ' on' : ''}${f === 'PERSONALIZADA' ? ' custom' : ''}" data-nav data-act="form" data-arg="${f}" ${f === tac.formation ? 'data-default' : ''}>${f}</button>`).join('')}
        </div>
        ${this.pitchHTML(team, tac.formation, tac.customSlots, activeLineup)}
        <div class="tac-side">
          <h3>MENTALIDAD</h3>
          <div class="row" data-nav data-adj="ment">
            <span class="row-v full"><button class="arrow sm" data-act="ment" data-arg="-1">◀</button><b>${ment.name}</b><button class="arrow sm" data-act="ment" data-arg="1">▶</button></span>
          </div>
          <p class="mute sm">${ment.desc}</p>
          <h3>AJUSTES</h3>
          ${SLIDERS.map((s) => `
            <div class="slider" data-nav data-adj="sl:${s.key}" data-slider="${s.key}">
              <span class="slider-l">${s.name}</span><span class="slider-n">${Math.round(tac[s.key] * 100)}</span>
              <span class="slider-t"><i style="width:${Math.round(tac[s.key] * 100)}%"></i></span>
              <span class="slider-e"><em>${s.lo}</em><em>${s.hi}</em></span>
            </div>`).join('')}
          <h3>ESPECIALISTAS</h3>
          <div class="row" data-nav data-adj="cap"><span class="row-l">CAPITÁN</span><span class="row-v"><button class="arrow sm" data-act="cap" data-arg="-1">◀</button><b>${esc(roleHolder('captainId').short)}</b><button class="arrow sm" data-act="cap" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="pen"><span class="row-l">PENALTIS</span><span class="row-v"><button class="arrow sm" data-act="pen" data-arg="-1">◀</button><b>${esc(roleHolder('penTakerId').short)}</b><button class="arrow sm" data-act="pen" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="fk"><span class="row-l">FALTAS</span><span class="row-v"><button class="arrow sm" data-act="fk" data-arg="-1">◀</button><b>${esc(roleHolder('fkTakerId').short)}</b><button class="arrow sm" data-act="fk" data-arg="1">▶</button></span></div>
          <button class="btn go" data-nav data-act="done">${inMatch ? 'APLICAR Y VOLVER' : 'CONTINUAR ▶'}</button>
        </div>
        <div class="tac-bench${starterSelObj ? ' ready' : ''}">
          <div class="bench-head">
            <div>
              <h3>SUPLENTES (${benchList.length})</h3>
              <span class="bench-note${this.state.tacMsg ? ' ok' : ''}">${esc(benchHint)}</span>
            </div>
            <div class="bench-meta">
              ${starterSelObj && !benchDisabled && recBenchId ? `<button type="button" class="tac-quick-sub" data-nav data-act="quick-sub">△ CAMBIO RÁPIDO</button>` : ''}
              ${inMatch ? `<span class="bench-subs${!isFlying && subsLeft <= 0 ? ' empty' : ''}">CAMBIOS: ${isFlying ? 'LIBRES (∞)' : `${subsLeft} / ${tObj.maxSubs}`}</span>` : ''}
              ${hasCustomLineup ? `<button type="button" class="tac-reset" data-nav data-act="reset-xi">RESTABLECER XI</button>` : ''}
            </div>
          </div>
          <div class="bench-grid">
            ${benchList.length ? benchList.map((b) => {
              const isGk = b.pos === 'GK';
              const isSel = this.state.tacBenchSel === b.id;
              const isRec = !!(starterSelObj && recBenchId === b.id);
              return `<button type="button" class="bench-card${isGk ? ' gk' : ''}${isSel ? ' selected' : ''}${isRec ? ' recommended' : ''}${starterSelObj && !benchDisabled ? ' swap-ready' : ''}" data-nav data-act="select-bench" data-player="${esc(b.id)}" ${benchDisabled ? 'disabled' : ''}>
                <span class="bc-num" style="--c:${isGk ? '#f2e94e' : k.shirt};--n:${isGk ? '#1a1a1a' : k.num}">${b.number}</span>
                <span class="bc-info"><b>${esc(b.short)}</b><small>${esc(POS_LABEL[b.pos] || b.pos)} · GRAL ${b.ovr}</small>${isRec ? '<span class="bc-rec">△ RECOMENDADO</span>' : ''}</span>
                <em class="bc-tag">${isSel ? 'ELEGIDO' : isRec ? '△ ⇄' : starterSelObj ? '⇄' : b.ovr}</em>
              </button>`;
            }).join('') : `<p class="mute sm">No hay más jugadores disponibles en el banquillo.</p>`}
          </div>
        </div>
      </div>
      ${this.hint([['↑↓←→ / Stick', 'Moverse'], ['A / ENTER', 'Elegir / Cambiar'], ['LB/RB', 'Formación'], ['△ / Y', 'Recomendar cambio'], ['Start', inMatch ? 'Aplicar' : 'Continuar'], ['B / ESC', 'Volver']])}
    `, {
      form: (f) => setFormation(f),
      prevTab: () => {
        const all = [...formList, 'PERSONALIZADA'];
        const idx = Math.max(0, all.indexOf(tac.formation));
        setFormation(all[(idx - 1 + all.length) % all.length]);
      },
      nextTab: () => {
        const all = [...formList, 'PERSONALIZADA'];
        const idx = Math.max(0, all.indexOf(tac.formation));
        setFormation(all[(idx + 1) % all.length]);
      },
      cap: (d) => cycRole('captainId', d),
      pen: (d) => cycRole('penTakerId', d),
      fk: (d) => cycRole('fkTakerId', d),
      slider: (key, el, event) => {
        if (!event || !el) return;
        const track = el.querySelector('.slider-t');
        const rect = track.getBoundingClientRect();
        tac[key] = Math.round(clamp((event.clientX - rect.left) / rect.width, 0, 1) * 10) / 10;
        redraw();
      },
      'select-player': (id) => {
        if (this.state.tacBenchSel) {
          doSwap(id, this.state.tacBenchSel);
          return;
        }
        this.state.tacMsg = null;
        this.state.tacBenchRec = null;
        this.state.tacSelected = this.state.tacSelected === id ? null : id;
        redraw();
      },
      'select-bench': (id) => {
        if (benchDisabled) return;
        if (this.state.tacSelected) {
          doSwap(this.state.tacSelected, id);
          return;
        }
        this.state.tacMsg = null;
        this.state.tacBenchRec = null;
        this.state.tacBenchSel = this.state.tacBenchSel === id ? null : id;
        redraw();
      },
      'quick-sub': (_arg, el) => {
        if (benchDisabled) {
          this.state.tacMsg = 'No quedan sustituciones disponibles en este partido.';
          g.audio.ui('move');
          redraw();
          return;
        }
        const focusedEl = el && el.classList && el.classList.contains('tok') ? el : this.navs()[this.focusIdx];
        const focusedStarterId = focusedEl && focusedEl.classList && focusedEl.classList.contains('tok')
          ? focusedEl.dataset.player
          : null;
        const targetId = focusedStarterId || this.state.tacSelected || (activeLineup[0] && activeLineup[0].player.id);
        if (!targetId) return;
        const starterEntry = activeLineup.find((e) => e.player.id === targetId);
        if (!starterEntry) return;
        // Segunda pulsación de △ sobre la recomendación ya resaltada: ejecuta el cambio al instante.
        if (this.state.tacSelected === targetId && this.state.tacBenchRec && this.state.tacBenchSel === this.state.tacBenchRec) {
          doSwap(targetId, this.state.tacBenchSel);
          return;
        }
        const rec = findBestSubstitute(starterEntry.player, benchList);
        if (!rec) {
          this.state.tacMsg = 'No hay suplentes compatibles disponibles en la banca.';
          g.audio.ui('move');
          redraw();
          return;
        }
        this.state.tacSelected = targetId;
        this.state.tacBenchSel = rec.id;
        this.state.tacBenchRec = rec.id;
        const exactMatch = rec.pos === starterEntry.player.pos;
        const posLabel = POS_LABEL[rec.pos] || rec.pos;
        this.state.tacMsg = exactMatch
          ? `△ Recomendado misma posición (${posLabel}): ${rec.short} (${rec.ovr} GRAL) — Pulsa △ o A para cambiar`
          : `△ Recomendado compatible (${posLabel}): ${rec.short} (${rec.ovr} GRAL) — Pulsa △ o A para cambiar`;
        g.audio.ui('move');
        redraw();
        const recCard = this.root.querySelector(`.bench-card[data-player="${rec.id}"]`);
        if (recCard) {
          const ri = this.navs().indexOf(recCard);
          if (ri >= 0) this.focus(ri, true);
        }
      },
      'reset-xi': () => {
        tac.lineupIds = null;
        this.state.tacSelected = null;
        this.state.tacBenchSel = null;
        this.state.tacBenchRec = null;
        this.state.tacMsg = 'Once titular restablecido al equipo recomendado.';
        g.audio.ui('ok');
        redraw();
      },
      'place-player': (_arg, el, event) => {
        const id = this.state.tacSelected;
        if (!id || !event) return;
        const field = el.closest('.pitch-in');
        if (!field) return;
        const rect = field.getBoundingClientRect();
        const x = clamp((event.clientX - rect.left) / rect.width, 0.03, 0.97);
        const y = clamp((event.clientY - rect.top) / rect.height, 0.04, 0.96);
        tac.customSlots[id] = { w: clamp((x * 100 - 50) / 40, -1, 1), d: clamp((82 - y * 100) / 68, -0.5, 1.05) };
        if (inMatch && !g.networkMode && g.match.userTeam && g.match.userTeam.setCustomSlot) g.match.userTeam.setCustomSlot(id, tac.customSlots[id]);
        this.state.tacSelected = null;
        redraw();
      },
      ment: (d) => {
        tac.mentality = clamp(tac.mentality + Number(d), -2, 2);
        Object.assign(tac, presetForMentality(tac.mentality));
        for (const s of SLIDERS) tac[s.key] = clamp(tac[s.key], 0, 1);
        redraw();
      },
      done,
      ...Object.fromEntries(SLIDERS.map((s) => [`sl:${s.key}`, (d) => { tac[s.key] = clamp(Math.round((tac[s.key] + Number(d) * 0.1) * 10) / 10, 0, 1); redraw(); }])),
    }, () => { this.state.tacSelected = null; this.state.tacBenchSel = null; this.state.tacBenchRec = null; this.state.tacMsg = null; if (inMatch || cTeam) leave(); else this.teams(); }, true);
  }

  // -------------------------------------------------------- Ajustes de partido
  matchSetup() {
    const g = this.game, s = g.save.settings;
    const meta = ensureMetaState(g.save);
    if (!this.state.arcadeMode) this.state.arcadeMode = 'classic';
    if (!this.state.mutators) this.state.mutators = {};
    if (!this.state.ballStyle || !meta.unlockedBalls.includes(this.state.ballStyle)) {
      this.state.ballStyle = meta.equippedBall || 'clasico';
    }
    const redraw = () => this.matchSetup();
    const set = (k, v) => { g.save.setSetting(k, v); redraw(); };
    const cyc = (list, cur, d) => list[(list.indexOf(cur) + Number(d) + list.length) % list.length];
    const camIds = Object.keys(CAMERA_STYLES);
    const turfKeys = Object.keys(TURF_CONDITIONS);
    const curTurf = s.turfCondition || 'auto';
    const arcadeDef = getArcadeMode(this.state.arcadeMode);
    const ballDef = getBallDef(this.state.ballStyle);
    const muts = this.state.mutators;
    this.render('setup', `
      <header class="head setup-head"><div class="setup-kicker">MATCH CENTER / ÚLTIMA DECISIÓN</div><span class="head-step">03 — 03</span><h1>CONFIGURA EL PARTIDO</h1><div class="setup-status">◆ LISTO PARA SALIR</div></header>
      <div class="setup-context"><span>PARÁMETROS DE ENCUENTRO</span><b>ELIGE EL NIVEL DE RETO, MUTADORES Y AMBIENTE</b><em>FC SUDAMERICAN1 / 2026</em></div>
      <div class="setup">
        <div class="diffs">
          ${DIFFICULTY_ORDER.map((id, i) => {
            const d = DIFFICULTIES[id];
            return `<button class="diff${id === s.difficulty ? ' on' : ''}" data-nav data-act="diff" data-arg="${id}" ${id === s.difficulty ? 'data-default' : ''}>
              <span class="diff-n">${'●'.repeat(i + 1)}${'○'.repeat(Math.max(0, DIFFICULTY_ORDER.length - i - 1))}</span><b>${d.name}</b><span>${d.desc}</span></button>`;
          }).join('')}
        </div>
        <div class="opts">
          <div class="row" data-nav data-adj="arcade"><span class="row-l">REGLAS DEL PARTIDO</span><span class="row-v"><button class="arrow sm" data-act="arcade" data-arg="-1">◀</button><b>${esc(arcadeDef.name)}</b><button class="arrow sm" data-act="arcade" data-arg="1">▶</button></span></div>
          <p class="mute sm" style="margin:-4px 0 6px">${esc(arcadeDef.desc)}</p>
          <div class="mut-box">
            <span class="row-l">MUTADORES COMBINABLES</span>
            <div class="mut-grid">
              ${MUTATORS.map((m) => `<button class="mut-chip${muts[m.id] ? ' on' : ''}" data-nav data-act="mut" data-arg="${m.id}" title="${esc(m.desc)}"><span>${m.icon} ${esc(m.name)}</span></button>`).join('')}
            </div>
          </div>
          <div class="row" data-nav data-adj="ball"><span class="row-l">BALÓN</span><span class="row-v"><button class="arrow sm" data-act="ball" data-arg="-1">◀</button><b>${esc(ballDef.name)}</b><button class="arrow sm" data-act="ball" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="dur"><span class="row-l">DURACIÓN</span><span class="row-v"><button class="arrow sm" data-act="dur" data-arg="-1">◀</button><b>${s.halfMinutes} MIN POR PARTE</b><button class="arrow sm" data-act="dur" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="weather"><span class="row-l">ESTADIO / CLIMA</span><span class="row-v"><button class="arrow sm" data-act="weather" data-arg="-1">◀</button><b>${(WEATHER.find((w) => w[0] === (s.stadiumWeather || (s.night ? 'noche' : 'soleado'))) || WEATHER[2])[1]}</b><button class="arrow sm" data-act="weather" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="turf"><span class="row-l">ESTADO DEL CÉSPED</span><span class="row-v"><button class="arrow sm" data-act="turf" data-arg="-1">◀</button><b>${(TURF_CONDITIONS[curTurf] || TURF_CONDITIONS.auto).name}</b><button class="arrow sm" data-act="turf" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="tie"><span class="row-l">DESEMPATE</span><span class="row-v"><button class="arrow sm" data-act="tie" data-arg="-1">◀</button><b>${(TIEBREAKERS.find((t) => t[0] === (s.tiebreaker || 'none')) || TIEBREAKERS[0])[1]}</b><button class="arrow sm" data-act="tie" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="cam"><span class="row-l">CÁMARA</span><span class="row-v"><button class="arrow sm" data-act="cam" data-arg="-1">◀</button><b>${CAMERA_STYLES[s.camera] ? CAMERA_STYLES[s.camera].name : 'RETRANSMISIÓN'}</b><button class="arrow sm" data-act="cam" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="lockPlayer" data-act="lockPlayer"><span class="row-l">MODO CAPITÁN (FIJAR JUGADOR · L)</span><span class="row-v"><b>${this.state.lockPlayer ? 'ACTIVADO' : 'LIBRE'}</b></span></div>
          <button class="btn go big" data-nav data-act="play">¡AL CAMPO! ▶</button>
        </div>
      </div>
      ${this.hint([['↑ ↓', 'Moverse'], ['← →', 'Cambiar'], ['ENTER', 'Elegir'], ['ESC', 'Volver']])}
    `, {
      diff: (id) => set('difficulty', id),
      arcade: (d) => { this.state.arcadeMode = cyc(ARCADE_MODES.map((m) => m.id), this.state.arcadeMode, d); redraw(); },
      mut: (id) => { muts[id] = !muts[id]; g.audio.ui(muts[id] ? 'ok' : 'move'); redraw(); },
      ball: (d) => { this.state.ballStyle = cyc(meta.unlockedBalls, this.state.ballStyle, d); redraw(); },
      dur: (d) => set('halfMinutes', cyc(DURATIONS, s.halfMinutes, d)),
      night: () => set('night', !s.night),
      weather: (d) => set('stadiumWeather', cyc(WEATHER.map((w) => w[0]), s.stadiumWeather || (s.night ? 'noche' : 'soleado'), d)),
      turf: (d) => set('turfCondition', cyc(turfKeys, curTurf, d)),
      tie: (d) => set('tiebreaker', cyc(TIEBREAKERS.map((t) => t[0]), s.tiebreaker || 'none', d)),
      cam: (d) => set('camera', cyc(camIds, s.camera, d)),
      lockPlayer: () => { this.state.lockPlayer = !this.state.lockPlayer; g.audio.ui(this.state.lockPlayer ? 'ok' : 'move'); redraw(); },
      play: () => { g.audio.ui('ok'); this.launch(); },
    }, () => this.tactics(), true);
  }

  launch() {
    const g = this.game, sel = this.state.teams, s = g.save.settings;
    const meta = ensureMetaState(g.save);
    const is2p = !!this.state.local2p;
    const startMode = this.state.startMode || 'match';
    const home = TEAMS[sel.home], away = TEAMS[sel.away];
    const userTeam = is2p ? home : (sel.side === 1 ? away : home);
    const userTac = this.state.tactics || this.tacticsFor(userTeam);
    if (!is2p && startMode === 'match') {
      g.save.data.last = { home: home.id, away: away.id, side: sel.side, homeKit: sel.homeKit, awayKit: sel.awayKit };
      g.save.save();
    }
    const tacOf = (t) => ((is2p || sel.side !== null) && t === userTeam ? userTac : this.tacticsFor(t));
    this.render('loading', `<div class="loading"><div class="load-vs">
        <img src="${crestURL(home, 200)}" alt=""><b>VS</b><img src="${crestURL(away, 200)}" alt=""></div>
        <h2>${esc(home.name)} — ${esc(away.name)}</h2><p>Preparando el estadio…</p></div>`, {});
    setTimeout(() => g.startMatch({
      home, away, homeTactics: tacOf(home), awayTactics: tacOf(away),
      homeKit: sel.homeKit, awayKit: sel.awayKit === 'auto' ? undefined : sel.awayKit,
      difficulty: s.difficulty, halfMinutes: s.halfMinutes, stadiumWeather: s.stadiumWeather || (s.night ? 'noche' : 'soleado'),
      turfCondition: s.turfCondition || 'auto',
      tiebreaker: s.tiebreaker || 'none',
      arcadeMode: startMode === 'match' ? (this.state.arcadeMode || 'classic') : 'classic',
      mutators: startMode === 'match' ? { ...(this.state.mutators || {}) } : {},
      ballStyle: this.state.ballStyle || meta.equippedBall || 'clasico',
      startMode,
      userSide: is2p ? 0 : sel.side, night: s.night,
      local2p: is2p,
      lockPlayer: !!this.state.lockPlayer,
    }), 60);
  }

  // ---------------------------------------------------------------- Ajustes
  settings(onBack) {
    const g = this.game, s = g.save.settings;
    this._settingsBack = onBack || this._settingsBack;
    const back = () => this._settingsBack();
    const redraw = () => this.settings();
    const vol = (key, label) => `
      <div class="slider" data-nav data-adj="v:${key}">
        <span class="slider-l">${label}</span>
        <span class="slider-t"><i style="width:${Math.round(s[key] * 100)}%"></i></span>
        <span class="slider-n">${Math.round(s[key] * 100)}</span>
      </div>`;
    const toggle = (key, label, on = 'SÍ', off = 'NO') => `
      <div class="row" data-nav data-adj="t:${key}" data-act="t:${key}"><span class="row-l">${label}</span><span class="row-v"><b>${s[key] ? on : off}</b></span></div>`;
    const qi = Math.max(0, QUALITIES.findIndex((q) => q[0] === s.quality));
    const FPS_OPTS = [30, 45, 60];
    const fps = FPS_OPTS.includes(Number(s.fps)) ? Number(s.fps) : 60;
    const fpi = FPS_OPTS.indexOf(fps);
    const camIds = Object.keys(CAMERA_STYLES);
    const touchIds = TOUCH_OPTS.map((x) => x[0]);
    const repIds = REPLAY_SPEEDS.map((x) => x[0]);
    const curDiffIdx = Math.max(0, DIFFICULTY_ORDER.indexOf(s.difficulty || 'normal'));
    const curDiffId = DIFFICULTY_ORDER[curDiffIdx] || 'normal';
    const curDiffObj = DIFFICULTIES[curDiffId] || DIFFICULTIES.normal;
    const acts = {
      back,
      controls: () => this.controls(() => this.settings()),
      fs: () => g.toggleFullscreen(),
      diff: (d) => {
        const next = DIFFICULTY_ORDER[(curDiffIdx + Number(d) + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
        g.save.setSetting('difficulty', next);
        g.audio.ui('move');
        redraw();
      },
      saveNow: () => {
        g.save.save();
        g.audio.ui('ok');
        this.state.saveMsg = g.save.ok ? 'Partida guardada en localStorage.' : 'No se pudo guardar en este navegador.';
        redraw();
      },
      exportJson: () => {
        try {
          const blob = new Blob([g.save.exportJSON()], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `fc-sudamerican1-save-${new Date().toISOString().slice(0, 10)}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          g.audio.ui('ok');
          this.state.saveMsg = 'Archivo JSON exportado correctamente.';
        } catch {
          this.state.saveMsg = 'Error al exportar archivo JSON.';
        }
        redraw();
      },
      importJson: () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.json,application/json';
        inp.onchange = async () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          try {
            const text = await f.text();
            const res = g.save.importJSON(text);
            g.applySettings();
            g.audio.ui(res.ok ? 'ok' : 'back');
            this.state.saveMsg = res.msg;
          } catch {
            this.state.saveMsg = 'No se pudo leer el archivo seleccionado.';
          }
          redraw();
        };
        inp.click();
      },
      q: (d) => { g.save.setSetting('quality', QUALITIES[(qi + Number(d) + QUALITIES.length) % QUALITIES.length][0]); g.applySettings(); redraw(); },
      fps: (d) => { g.save.setSetting('fps', FPS_OPTS[(fpi + Number(d) + FPS_OPTS.length) % FPS_OPTS.length]); g.applySettings(); redraw(); },
      cam: (d) => { g.save.setSetting('camera', camIds[(camIds.indexOf(s.camera) + Number(d) + camIds.length) % camIds.length]); g.applySettings(); redraw(); },
      touch: (d) => { const cur = s.touchControls || 'auto'; g.save.setSetting('touchControls', touchIds[(touchIds.indexOf(cur) + Number(d) + touchIds.length) % touchIds.length]); redraw(); },
      repSpd: (d) => { const cur = Number(s.replaySpeed) || 0.75; const i = Math.max(0, repIds.indexOf(cur)); g.save.setSetting('replaySpeed', repIds[(i + Number(d) + repIds.length) % repIds.length]); g.applySettings(); redraw(); },
    };
    for (const k of ['master', 'music', 'sfx', 'crowd']) {
      acts[`v:${k}`] = (d) => { g.save.setSetting(k, clamp(Math.round((s[k] + Number(d) * 0.1) * 10) / 10, 0, 1)); g.applySettings(); this._syncQuickVol?.(); g.audio.ui('move'); redraw(); };
    }
    acts['t:radar'] = () => { g.save.setSetting('radar', !s.radar); g.applySettings(); redraw(); };
    acts['t:voiceCommentary'] = () => { g.save.setSetting('voiceCommentary', !s.voiceCommentary); redraw(); };
    acts['t:showFps'] = () => { g.save.setSetting('showFps', !s.showFps); g.applySettings(); redraw(); };
    const PASS_ASSIST_OPTS = [['assisted', 'ASISTIDO'], ['semi', 'SEMI-ASISTIDO'], ['manual', 'MANUAL']];
    const passAssistIds = PASS_ASSIST_OPTS.map((x) => x[0]);
    const curPassAssist = passAssistIds.includes(s.passAssist) ? s.passAssist : 'assisted';
    const passAssistLbl = (PASS_ASSIST_OPTS.find((x) => x[0] === curPassAssist) || PASS_ASSIST_OPTS[0])[1];
    acts.passAssist = (d) => {
      const i = passAssistIds.indexOf(curPassAssist);
      g.save.setSetting('passAssist', passAssistIds[(i + Number(d) + passAssistIds.length) % passAssistIds.length]);
      g.applySettings();
      g.audio.ui('move');
      redraw();
    };
    const qLbl = s.quality === 'auto' ? `AUTO (${(g.autoTier || 'media').toUpperCase()})` : QUALITIES[qi][1];
    const touchLbl = (TOUCH_OPTS.find((x) => x[0] === (s.touchControls || 'auto')) || TOUCH_OPTS[0])[1];
    const repLbl = (REPLAY_SPEEDS.find((x) => x[0] === (Number(s.replaySpeed) || 0.75)) || REPLAY_SPEEDS[1])[1];
    const saveMsg = this.state.saveMsg ? `<p class="sm" style="color:#4ade80;margin:6px 0">${esc(this.state.saveMsg)}</p>` : '';
    this.render('settings', `
      <header class="head"><h1>AJUSTES</h1></header>
      <div class="cols">
        <div class="col">
          <h3>SONIDO, RELATO Y GUARDADO</h3>
          ${vol('master', 'VOLUMEN GENERAL')}${vol('music', 'MÚSICA')}${vol('sfx', 'EFECTOS')}${vol('crowd', 'PÚBLICO')}
          ${toggle('voiceCommentary', 'RELATOR POR VOZ')}
          <div class="row" data-nav data-adj="diff"><span class="row-l">DIFICULTAD IA</span><span class="row-v"><button class="arrow sm" data-act="diff" data-arg="-1">◀</button><b>${esc(curDiffObj.name)}</b><button class="arrow sm" data-act="diff" data-arg="1">▶</button></span></div>
          <p class="mute sm">${esc(curDiffObj.desc)} (Reacción ${(curDiffObj.reaction * 1000).toFixed(0)}ms · Error pase ${curDiffObj.passError.toFixed(1)})</p>
          <div class="cr-actions-row" style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn sm" data-nav data-act="saveNow">GUARDAR</button>
            <button class="btn sm" data-nav data-act="exportJson">EXPORTAR JSON</button>
            <button class="btn sm" data-nav data-act="importJson">IMPORTAR JSON</button>
          </div>
          ${saveMsg}
        </div>
        <div class="col">
          <h3>IMAGEN Y CONTROLES</h3>
          <div class="row" data-nav data-adj="q"><span class="row-l">CALIDAD GRÁFICA</span><span class="row-v"><button class="arrow sm" data-act="q" data-arg="-1">◀</button><b>${qLbl}</b><button class="arrow sm" data-act="q" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="fps"><span class="row-l">FRECUENCIA DE IMAGEN</span><span class="row-v"><button class="arrow sm" data-act="fps" data-arg="-1">◀</button><b>${fps} FPS</b><button class="arrow sm" data-act="fps" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="cam"><span class="row-l">CÁMARA</span><span class="row-v"><button class="arrow sm" data-act="cam" data-arg="-1">◀</button><b>${CAMERA_STYLES[s.camera] ? CAMERA_STYLES[s.camera].name : 'RETRANSMISIÓN'}</b><button class="arrow sm" data-act="cam" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="repSpd"><span class="row-l">VELOCIDAD REPETICIÓN</span><span class="row-v"><button class="arrow sm" data-act="repSpd" data-arg="-1">◀</button><b>${repLbl}</b><button class="arrow sm" data-act="repSpd" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="touch"><span class="row-l">BOTONES TÁCTILES</span><span class="row-v"><button class="arrow sm" data-act="touch" data-arg="-1">◀</button><b>${touchLbl}</b><button class="arrow sm" data-act="touch" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="passAssist"><span class="row-l">ASISTENCIA DE PASE</span><span class="row-v"><button class="arrow sm" data-act="passAssist" data-arg="-1">◀</button><b>${passAssistLbl}</b><button class="arrow sm" data-act="passAssist" data-arg="1">▶</button></span></div>
          ${toggle('radar', 'RADAR')}
          ${toggle('showFps', 'MOSTRAR FPS')}
          <p class="mute sm">Compatible también con mando USB/Bluetooth (Gamepad API). Tecla I / F9 para repetir la última jugada.</p>
          <button class="btn" data-nav data-act="fs">PANTALLA COMPLETA</button>
          <button class="btn" data-nav data-act="controls">VER CONTROLES</button>
          <button class="btn go" data-nav data-act="back" data-default>VOLVER</button>
        </div>
      </div>
      ${this.hint([['↑ ↓', 'Moverse'], ['← →', 'Ajustar'], ['ESC', 'Volver']])}
    `, acts, back, true);
  }

  controls(onBack) {
    this._controlsBack = onBack;
    const g = this.game;
    const inp = g.input;
    const s = g.save.settings;
    const tab = this.state.controlsTab || 'gamepad';
    const presetId = (s.gamepadPreset && GAMEPAD_PRESETS[s.gamepadPreset]) ? s.gamepadPreset : 'alternativo';
    const preset = GAMEPAD_PRESETS[presetId];
    const padStyle = s.gamepadStyle === 'ps' ? 'ps' : 'xbox';
    const dpadMove = !!s.gamepadDpadMove;
    const padMap = inp.gamepadBindingsMap();
    const padConnected = inp.connectedGamepadName();

    const closeControls = () => {
      this.rebinding = null;
      this.rebindingPad = null;
      inp.captureNextGamepadButton(null);
      if (onBack) onBack();
    };

    const bindingLabel = (action) => {
      const code = inp.bindings()[action] || '—';
      return code.replace('Key', '').replace('Arrow', '').replace('Left', ' L').replace('Right', ' R');
    };

    const renderPadRow = (item) => {
      const curBtn = padMap[item.action];
      const capturing = this.rebindingPad === item.action;
      const lbl = capturing ? 'PULSA BOTÓN O COMBO…' : gamepadButtonLabel(curBtn, padStyle);
      return `<tr>
        <td class="pad-bind-cell">
          <button class="arrow sm" data-act="padStep" data-arg="${item.action}:-1" title="Botón anterior">◀</button>
          <button class="key-edit pad-key${capturing ? ' capturing' : ''}" data-nav data-act="rebindPad" data-arg="${item.action}"><kbd>${esc(lbl)}</kbd></button>
          <button class="arrow sm" data-act="padStep" data-arg="${item.action}:1" title="Siguiente botón">▶</button>
          <button class="pad-clear" data-act="padClear" data-arg="${item.action}" title="Quitar asignación">✕</button>
        </td>
        <td>${esc(item.label)}</td>
      </tr>`;
    };

    const mainPadRows = GAMEPAD_ACTIONS.filter((a) => a.group === 'principal');
    const advPadRows = GAMEPAD_ACTIONS.filter((a) => a.group === 'avanzado');
    const tacPadRows = GAMEPAD_ACTIONS.filter((a) => a.group === 'tactica');

    const padView = `
      <div class="pad-bar">
        <div class="row" data-nav data-adj="padPreset">
          <span class="row-l">CONFIGURACIÓN</span>
          <span class="row-v">
            <button class="arrow sm" data-act="padPreset" data-arg="-1">◀</button>
            <b>${esc(preset.name)}${inp.hasCustomGamepadBindings() ? ' · EDITADO' : ''}</b>
            <button class="arrow sm" data-act="padPreset" data-arg="1">▶</button>
          </span>
        </div>
        <div class="row" data-nav data-adj="padStyle">
          <span class="row-l">BOTONES</span>
          <span class="row-v">
            <button class="arrow sm" data-act="padStyle" data-arg="-1">◀</button>
            <b>${padStyle === 'ps' ? 'CONFIGURACIÓN 2 (✕ ○ □ △)' : 'CONFIGURACIÓN 1 (A B X Y)'}</b>
            <button class="arrow sm" data-act="padStyle" data-arg="1">▶</button>
          </span>
        </div>
        <div class="row" data-nav data-adj="padDpad">
          <span class="row-l">CRUCETA (D-PAD)</span>
          <span class="row-v">
            <button class="arrow sm" data-act="padDpad">◀</button>
            <b>${dpadMove ? 'MOVER JUGADOR' : 'TÁCTICAS EN DIRECTO'}</b>
            <button class="arrow sm" data-act="padDpad">▶</button>
          </span>
        </div>
      </div>
      <p class="pad-status ${padConnected ? 'on' : ''}">${padConnected ? `MANDO DETECTADO: ${esc(padConnected)}` : 'Sin mando conectado ahora mismo · Usa ◀ ▶ para editar un botón único o conecta un mando para asignar botones o combinaciones (ej. L1+R1+□).'}</p>
      <div class="cols">
        <div class="col pad-col">
          <h3>PRINCIPALES (${esc(preset.name)})</h3>
          <table class="keys pad-keys">${mainPadRows.map(renderPadRow).join('')}</table>
        </div>
        <div class="col pad-col">
          <h3>AVANZADO Y TÁCTICAS</h3>
          <table class="keys pad-keys">${advPadRows.map(renderPadRow).join('')}${tacPadRows.map(renderPadRow).join('')}</table>
        </div>
        <div class="col">
          <h3>COMBOS DEL MANDO (AUTOMÁTICOS)</h3>
          <table class="keys">
            <tr><td><kbd>STICK IZQ.</kbd></td><td>Moverse 360°</td></tr>
            <tr><td><kbd>STICK DER.</kbd></td><td>Regates (Croqueta, Ruleta, Elástico, Sombrero)</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L1' : 'LB'} + TIRO</kbd></td><td>Disparo colocado bajo</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'R1' : 'RB'} + TIRO</kbd></td><td>Tiro colocado con rosca</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L2' : 'LT'} + TIRO</kbd></td><td>Trivela / Disparo exterior</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L1+R1' : 'LB+RB'} + TIRO</kbd></td><td>Disparo potente / Folha seca</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L1' : 'LB'} + PASE</kbd></td><td>Pared 1-2 con desmarque</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'R1' : 'RB'} + PASE</kbd></td><td>Pase raso tenso</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L1' : 'LB'} + HUECO</kbd></td><td>Pase filtrado raso</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'R1' : 'RB'} (SIN BALÓN)</kbd></td><td>Presión del 2.º jugador</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L2+R2' : 'LT+RT'}</kbd></td><td>Super Cancel</td></tr>
          </table>
          <div class="pad-actions">
            <button class="btn" data-nav data-act="padDefaults">RESTAURAR ${esc(preset.name)}</button>
            <button class="btn go" data-nav data-act="back" data-default>VOLVER</button>
          </div>
        </div>
      </div>
      <p class="mute sm">${this.rebindingPad
        ? `Mantén pulsados uno o varios botones juntos (ej. L1+R1+□, hasta 4) y suelta para asignar · ESC para cancelar.`
        : `Esquema activo: ${esc(preset.desc)}. Asigna un botón o una combinación (ej. L1+R1+□) pulsándolos juntos con el mando, o usa las flechas ◀ ▶ para un botón único.`}</p>
    `;

    const col = (title, rows, editable = true) => `<div class="col"><h3>${title}</h3><table class="keys">${rows.map(([key, label]) => {
      const action = editable ? ({ 'W A S D': 'up', SHIFT: 'sprint', ESPACIO: 'pass', 'ALT o V': 'through', R: 'lob', E: 'shoot', J: 'jump', C: 'shield', X: 'feint', Z: 'skill', F: 'chip', Q: 'switch', T: 'gkRush', TAB: 'camNext', ESC: 'pause' })[key] : null;
      return `<tr><td>${action ? `<button class="key-edit" data-nav data-act="rebind" data-arg="${action}"><kbd>${bindingLabel(action)}</kbd></button>` : `<kbd>${key}</kbd>`}</td><td>${label}</td></tr>`;
    }).join('')}</table></div>`;

    const kbView = `
      <div class="cols">${col('CON BALÓN', CONTROLS_HELP.ataque)}${col('SIN BALÓN', CONTROLS_HELP.defensa)}${col('2 JUGADORES (J2)', CONTROLS_HELP.p2, false)}
        <div class="col"><h3>SAQUES</h3><table class="keys">
          <tr><td><kbd>W A S D</kbd></td><td>Apuntar</td></tr>
          <tr><td><kbd>ESPACIO</kbd></td><td>Saque en corto</td></tr>
          <tr><td><kbd>R</kbd></td><td>Saque largo / centro raso (mantener = más lejos)</td></tr>
          <tr><td><kbd>E</kbd></td><td>Tiro directo en faltas y penaltis</td></tr>
          <tr><td><kbd>W / S</kbd></td><td>Penalti: elegir lado. Portero: lado estirada</td></tr>
        </table>
        <button class="btn" data-nav data-act="defaults">RESTAURAR TECLADO</button>
        <button class="btn go" data-nav data-act="back" data-default>VOLVER</button></div>
      </div>
      <p class="mute sm">${this.rebinding ? `Pulsa una tecla para asignarla a «${this.rebinding}» · ESC para cancelar.` : 'Pulsa cualquier tecla mostrada para reasignarla en modo individual. La configuración se guarda automáticamente.'}</p>
    `;

    const skillsView = `
      <p class="pad-status on">40 REGATES DE FÚTBOL SALA DISPONIBLES · Usa Stick Derecho o tecla Z (+ modificadores L1/Q, L2/C, R1/X) según tu posición frente al rival.</p>
      <div class="futsal-grid">
        ${FUTSAL_CATEGORIES.map((cat) => {
          const list = FUTSAL_SKILLS.filter((sk) => sk.cat === cat.id);
          return `<div class="col futsal-card">
            <h3>${esc(cat.name)}</h3>
            <div class="futsal-how">${esc(cat.how)}</div>
            <table class="keys futsal-list">
              ${list.map((sk) => `<tr>
                <td><kbd>${'★'.repeat(sk.stars)}</kbd></td>
                <td><b>${esc(sk.name)}</b><span class="futsal-desc">${esc(sk.desc)}</span></td>
              </tr>`).join('')}
            </table>
          </div>`;
        }).join('')}
      </div>
      <div class="pad-actions">
        <button class="btn go" data-nav data-act="back" data-default>VOLVER</button>
      </div>
    `;

    const acts = {
      back: closeControls,
      tabPad: () => {
        this.rebinding = null;
        this.rebindingPad = null;
        inp.captureNextGamepadButton(null);
        this.state.controlsTab = 'gamepad';
        this.controls(onBack);
      },
      tabKb: () => {
        this.rebinding = null;
        this.rebindingPad = null;
        inp.captureNextGamepadButton(null);
        this.state.controlsTab = 'keyboard';
        this.controls(onBack);
      },
      tabSkills: () => {
        this.rebinding = null;
        this.rebindingPad = null;
        inp.captureNextGamepadButton(null);
        this.state.controlsTab = 'skills';
        this.controls(onBack);
      },
      padPreset: () => {
        const next = presetId === 'alternativo' ? 'clasico' : 'alternativo';
        inp.restoreGamepadDefaults(next);
        g.save.setSetting('gamepadPreset', next);
        g.save.setSetting('gamepadControls', {});
        this.rebindingPad = null;
        inp.captureNextGamepadButton(null);
        this.controls(onBack);
      },
      padStyle: () => {
        const next = padStyle === 'xbox' ? 'ps' : 'xbox';
        g.save.setSetting('gamepadStyle', next);
        this.controls(onBack);
      },
      padDpad: () => {
        const next = !dpadMove;
        g.save.setSetting('gamepadDpadMove', next);
        inp.setGamepadConfig({ dpadMove: next });
        this.controls(onBack);
      },
      rebindPad: (action) => {
        if (!action) return;
        if (this.rebindingPad === action) {
          this.rebindingPad = null;
          inp.captureNextGamepadButton(null);
          this.controls(onBack);
          return;
        }
        this.rebinding = null;
        this.rebindingPad = action;
        inp.captureNextGamepadButton((binding) => {
          inp.rebindGamepad(action, binding);
          g.save.setSetting('gamepadControls', { ...inp.gamepadBindings });
          this.rebindingPad = null;
          g.audio.ui('ok');
          this.controls(onBack);
        }, (combo) => {
          const el = document.querySelector('.pad-key.capturing kbd');
          if (el) el.textContent = `${gamepadButtonLabel(combo, padStyle)}…`;
        });
        this.controls(onBack);
      },
      padStep: (arg) => {
        const [action, dirStr] = String(arg || '').split(':');
        const dir = Number(dirStr) || 1;
        if (!action) return;
        const maxBtn = dpadMove ? 11 : 15;
        const curRaw = padMap[action];
        const cur = Array.isArray(curRaw) ? curRaw[curRaw.length - 1] : curRaw;
        let next;
        if (cur === undefined || cur < 0) next = dir > 0 ? 0 : maxBtn;
        else next = (cur + dir + (maxBtn + 1)) % (maxBtn + 1);
        inp.rebindGamepad(action, next);
        g.save.setSetting('gamepadControls', { ...inp.gamepadBindings });
        this.rebindingPad = null;
        inp.captureNextGamepadButton(null);
        g.audio.ui('move');
        this.controls(onBack);
      },
      padClear: (action) => {
        if (!action) return;
        inp.clearGamepadBinding(action);
        g.save.setSetting('gamepadControls', { ...inp.gamepadBindings });
        this.rebindingPad = null;
        inp.captureNextGamepadButton(null);
        this.controls(onBack);
      },
      padDefaults: () => {
        inp.restoreGamepadDefaults(presetId);
        g.save.setSetting('gamepadControls', {});
        this.rebindingPad = null;
        inp.captureNextGamepadButton(null);
        this.controls(onBack);
      },
      rebind: (action) => {
        this.rebindingPad = null;
        inp.captureNextGamepadButton(null);
        this.rebinding = action;
        this.controls(onBack);
      },
      defaults: () => {
        inp.restoreDefaults();
        g.save.setSetting('controls', {});
        this.rebinding = null;
        this.controls(onBack);
      },
    };

    this.render('controls', `
      <header class="head">
        <h1>CONTROLES</h1>
        <div class="ctrl-tabs">
          <button class="btn${tab === 'gamepad' ? ' go' : ''}" data-nav data-act="tabPad">MANDO</button>
          <button class="btn${tab === 'keyboard' ? ' go' : ''}" data-nav data-act="tabKb">TECLADO</button>
          <button class="btn${tab === 'skills' ? ' go' : ''}" data-nav data-act="tabSkills">40 REGATES FUTSAL</button>
        </div>
      </header>
      ${tab === 'gamepad' ? padView : tab === 'skills' ? skillsView : kbView}
    `, acts, closeControls, true);
  }

  // ------------------------------------------------------------------ Pausa
  pause() {
    const g = this.game, m = g.match;
    const isOnline = !!g.networkMode;
    const isHost = g.networkMode === 'host';
    const user = !!(m.userTeam || isOnline);
    const mySide = g.networkMode === 'guest' ? 1 : 0;
    const myTeam = g.networkMode ? m.teams[mySide] : m.userTeam;
    const isFlying = !!(myTeam && m.isFutsal);
    const subsLeft = myTeam ? (isFlying ? Infinity : Math.max(0, (myTeam.maxSubs || 5) - (myTeam.subsUsed || 0))) : 0;
    const poss = m.possessionPct ? m.possessionPct() : [50, 50];
    const [ht, at] = m.teams;
    const showLiveMini = !m.training && !m.targetMode && !m.freekickMode && !m.gkChallengeMode;
    const liveMiniHtml = showLiveMini ? `
      <div class="pause-mini-stats">
        <span><b>${poss[0]}%-${poss[1]}%</b> POS.</span>
        <span><b>${ht.stats.shots}-${at.stats.shots}</b> TIROS</span>
        <span><b>${ht.stats.onTarget}-${at.stats.onTarget}</b> PUERTA</span>
        <span><b>${ht.stats.passesOk}-${at.stats.passesOk}</b> PASES</span>
        <span><b>${m.isFutsal ? `${ht.stats.periodFouls || 0}-${at.stats.periodFouls || 0}` : `${ht.stats.fouls}-${at.stats.fouls}`}</b> ${m.isFutsal ? 'ACUM. (5=DP)' : 'FALTAS'}</span>
      </div>` : '';
    this.render('pause', `
      <div class="pause">
        <div class="pause-score">${this.scoreLine(m)}</div>
        ${liveMiniHtml}
        <h1>PAUSA</h1>
        ${isOnline ? '<p class="mute sm">En modo online el partido continúa en directo mientras ajustas opciones.</p>' : ''}
        <nav class="menu compact">
          <button class="mi" data-nav data-act="resume" data-default><span class="mi-t">REANUDAR</span></button>
          ${user ? '<button class="mi" data-nav data-act="tactics"><span class="mi-t">FORMACIÓN Y TÁCTICA</span></button>' : ''}
          ${(myTeam && !m.training) ? `<button class="mi" data-nav data-act="subs"><span class="mi-t">SUSTITUCIONES (${isFlying ? 'LIBRES · ∞' : `${subsLeft} RESTANTES`})</span></button>` : ''}
          ${(myTeam && m.isFutsal && !m.training) ? `<button class="mi" data-nav data-act="powerPlay"><span class="mi-t">PORTERO-JUGADOR: ${myTeam.powerPlay ? 'ACTIVO (5v4)' : 'OFF'}</span></button>` : ''}
          ${user ? `<button class="mi" data-nav data-act="passAssist"><span class="mi-t">ASISTENCIA DE PASE: ${m.passAssist === 'manual' ? 'MANUAL' : m.passAssist === 'semi' ? 'SEMI-ASISTIDO' : 'ASISTIDO'}</span></button>` : ''}
          <button class="mi" data-nav data-act="replay"><span class="mi-t">VER ÚLTIMA JUGADA (I / F9)</span></button>
          ${m.training ? '<button class="mi" data-nav data-act="trFk"><span class="mi-t">PRÁCTICA: TIRO LIBRE</span></button><button class="mi" data-nav data-act="trPen"><span class="mi-t">PRÁCTICA: PENALTI</span></button><button class="mi" data-nav data-act="trOpen"><span class="mi-t">PRÁCTICA: ATAQUE ABIERTO</span></button>' : ''}
          <button class="mi" data-nav data-act="controls"><span class="mi-t">CONTROLES</span></button>
          <button class="mi" data-nav data-act="settings"><span class="mi-t">AJUSTES</span></button>
          ${((!isOnline || isHost) && !g.lastCfg?.career) ? '<button class="mi" data-nav data-act="restart"><span class="mi-t">REINICIAR PARTIDO</span></button>' : ''}
          <button class="mi" data-nav data-act="quit"><span class="mi-t">SALIR AL MENÚ</span></button>
        </nav>
      </div>
    `, {
      resume: () => g.resume(),
      tactics: () => this.tactics(true, () => this.pause()),
      subs: () => this.subs(() => this.pause()),
      powerPlay: () => {
        if (myTeam && typeof m.togglePowerPlay === 'function') {
          m.togglePowerPlay(myTeam.side);
          g.audio.ui('ok');
          this.pause();
        }
      },
      passAssist: () => {
        if (typeof m.setPassAssist === 'function') {
          const next = m.setPassAssist();
          g.save.setSetting('passAssist', next);
          g.audio.ui('move');
          this.pause();
        }
      },
      replay: () => { g.resume(); g.startReplay('chance', true); },
      trFk: () => { g.resume(); g.setTrainingDrill('freekick'); },
      trPen: () => { g.resume(); g.setTrainingDrill('penalty'); },
      trOpen: () => { g.resume(); g.setTrainingDrill('open'); },
      controls: () => this.controls(() => this.pause()),
      settings: () => this.settings(() => this.pause()),
      restart: () => g.restartMatch(),
      quit: () => g.quitToMenu(),
    }, () => g.resume());
  }

  // ----------------------------------------------------------- Sustituciones
  subs(onBack) {
    this._subsBack = onBack;
    const g = this.game, m = g.match;
    const mySide = g.networkMode === 'guest' ? 1 : (m.userTeam ? m.userTeam.side : 0);
    const team = m.teams[mySide];
    const isFlying = !!m.isFutsal;
    const maxSubs = isFlying ? Infinity : (team.maxSubs || 5);
    const used = team.subsUsed || 0;
    const left = isFlying ? Infinity : Math.max(0, maxSubs - used);
    const selOut = this.state.subOut || null;
    const subMsg = this.state.subMsg || '';
    const canSubNow = m.state !== STATE.FULL_TIME && m.state !== STATE.SHOOTOUT;
    const subbedHtml = (!isFlying && team.subbedOut && team.subbedOut.length)
      ? `<p class="mute sm">Cambios realizados (${used}/${maxSubs}): ${team.subbedOut.map((x) => esc(x.short || x.name)).join(', ')}</p>`
      : (isFlying && used > 0)
        ? `<p class="mute sm">Cambios volantes realizados: ${used} · Los jugadores descansan en el banquillo y pueden volver a entrar.</p>`
        : '';
    this.render('subs', `
      <header class="head"><span class="head-step">${isFlying ? `CAMBIOS VOLANTES · ${used}` : `CAMBIOS · ${used}/${maxSubs}`}</span><h1>${isFlying ? 'SUSTITUCIONES ILIMITADAS (∞)' : `SUSTITUCIONES (${left} RESTANTES)`}</h1>
        <div class="head-team"><img src="${crestURL(team.data, 96)}" alt=""><b>${esc(team.name)}</b></div></header>
      <p class="mute sm">${subMsg ? esc(subMsg) : (!isFlying && left <= 0 ? `Ya agotaste los ${maxSubs} cambios reglamentarios.` : (selOut ? 'Elige ahora el jugador del banquillo que entrará a la cancha.' : 'Selecciona primero un jugador del campo para sustituirlo.'))}</p>
      ${subbedHtml}
      <div class="subs-grid">
        <div class="subs-col">
          <h3>EN EL CAMPO</h3>
          ${team.players.map((p) => {
            const stam = Math.round(p.stamina * 100);
            const badges = `${p.yellow ? ' 🟨' : ''}${p._minorInjuryT > 0 ? ' · 🚑 LESIÓN' : (p.crampT > 0 ? ' · CALAMBRE' : (p._subRequested ? ' · FATIGA' : ''))}`;
            return `<button class="sub-row${selOut === p.data.id ? ' on' : ''}" data-nav data-act="pickOut" data-arg="${esc(p.data.id)}">
              <b>#${p.data.number} ${esc(p.data.short)}</b>
              <span>${POS_LABEL[p.role] || p.role} · ${p.data.ovr}${badges}</span>
              <em class="${stam < 35 ? 'low' : ''}">${stam}%</em>
            </button>`;
          }).join('')}
        </div>
        <div class="subs-col">
          <h3>BANQUILLO (${team.bench.length})</h3>
          ${team.bench.length ? team.bench.map((b) => {
            const bStam = Number.isFinite(b._restStamina) ? Math.round(b._restStamina * 100) : 100;
            return `<button class="sub-row" data-nav data-act="pickIn" data-arg="${esc(b.id)}" ${!selOut || (!isFlying && left <= 0) || !canSubNow ? 'disabled' : ''}>
            <b>#${b.number} ${esc(b.short)}</b>
            <span>${POS_LABEL[b.pos] || b.pos} · ${b.ovr} MED · ${bStam >= 92 ? 'FRESCO' : 'DESCANSANDO'}</span>
            <em class="${bStam < 45 ? 'low' : ''}">${bStam}%</em>
          </button>`;
          }).join('') : '<p class="mute sm">No quedan jugadores en el banquillo.</p>'}
        </div>
      </div>
      <div class="foot"><button class="btn go" data-nav data-default data-act="back">VOLVER</button></div>
    `, {
      pickOut: (id) => { this.state.subOut = id; this.state.subMsg = ''; this.subs(onBack); },
      pickIn: (id) => {
        if (!selOut || (!isFlying && left <= 0) || !canSubNow) return;
        const outP = team.players.find((p) => p.data.id === selOut && !p.sentOff);
        const inB = team.bench.find((b) => b.id === id);
        const ok = g.substitute(mySide, selOut, id);
        if (!ok) {
          this.state.subMsg = outP?.isGK && inB?.role !== 'GK'
            ? 'Para sustituir al portero debes elegir otro portero del banquillo.'
            : `No se pudo realizar el cambio (máximo ${maxSubs} cambios).`;
          g.audio.ui('move');
        } else {
          this.state.subMsg = isFlying
            ? `Cambio volante: entra ${inB?.short || 'suplente'} por ${outP?.data.short || 'titular'} (vuelve al banquillo).`
            : `Cambio: entra ${inB?.short || 'suplente'} (100% fresco) por ${outP?.data.short || 'titular'}.`;
          g.audio.ui('ok');
        }
        this.state.subOut = null;
        this.subs(onBack);
      },
      back: () => { this.state.subOut = null; this.state.subMsg = ''; onBack(); },
    }, () => { this.state.subOut = null; this.state.subMsg = ''; onBack(); });
  }

  scoreLine(m) {
    const [h, a] = m.teams;
    return `<span class="sl-team"><img src="${crestURL(h.data, 96)}" alt="">${esc(h.name)}</span>
      <b class="sl-score">${h.score} - ${a.score}</b>
      <span class="sl-team r">${esc(a.name)}<img src="${crestURL(a.data, 96)}" alt=""></span>`;
  }

  shotMapSVG(m) {
    const shots = m.shotsLog || [];
    if (!shots.length) return '';
    const [h, a] = m.teams;
    const xg = [0, 0];
    const dots = shots.map((s) => {
      xg[s.side] += Number(s.xg || 0);
      const cx = Math.max(8, Math.min(392, ((s.x + 52.5) / 105) * 400));
      const cy = Math.max(8, Math.min(232, ((s.z + 34) / 68) * 240));
      const col = s.side === 0 ? h.kit.shirt : a.kit.shirt;
      const r = Math.max(4, Math.min(11, 4 + (s.xg || 0.1) * 10));
      return s.goal
        ? `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" stroke="#ffd23f" stroke-width="2.2"/>`
        : `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" fill-opacity="0.45" stroke="#fff" stroke-width="1"/>`;
    }).join('');
    return `<div class="shotmap-box">
      <div class="shotmap-head"><span>MAPA DE TIROS Y xG</span><em>${esc(h.short)} ${xg[0].toFixed(2)} xG · ${xg[1].toFixed(2)} xG ${esc(a.short)}</em></div>
      <svg viewBox="0 0 400 240" width="100%" height="145">
        <rect x="2" y="2" width="396" height="236" rx="6" fill="#0d2a1c" stroke="rgba(255,255,255,0.35)" stroke-width="1.5"/>
        <line x1="200" y1="2" x2="200" y2="238" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
        <circle cx="200" cy="120" r="32" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
        <rect x="2" y="50" width="60" height="140" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
        <rect x="338" y="50" width="60" height="140" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
        ${dots}
      </svg>
    </div>`;
  }

  statsTable(m) {
    const [h, a] = m.teams;
    const poss = m.possessionPct();
    const pct = (t) => (t.stats.passes ? Math.round((Math.min(t.stats.passesOk, t.stats.passes) / t.stats.passes) * 100) : 0);
    const xg = [0, 0];
    for (const s of (m.shotsLog || [])) xg[s.side] += Number(s.xg || 0);
    const rows = [
      ['POSESIÓN', poss[0] + '%', poss[1] + '%', poss[0], poss[1]],
      ['GOLES ESPERADOS (xG)', xg[0].toFixed(2), xg[1].toFixed(2), xg[0], xg[1]],
      ['TIROS', h.stats.shots, a.stats.shots],
      ['TIROS A PUERTA', h.stats.onTarget, a.stats.onTarget],
      ['PASES', h.stats.passes, a.stats.passes],
      ['PRECISIÓN DE PASE', pct(h) + '%', pct(a) + '%', pct(h), pct(a)],
      ['ENTRADAS GANADAS', h.stats.tackles, a.stats.tackles],
      ['FALTAS', h.stats.fouls, a.stats.fouls],
      ['CÓRNERS', h.stats.corners, a.stats.corners],
      ['FUERAS DE JUEGO', h.stats.offsides, a.stats.offsides],
      ['TARJETAS', `${h.stats.yellow} / ${h.stats.red}`, `${a.stats.yellow} / ${a.stats.red}`, h.stats.yellow + h.stats.red * 2, a.stats.yellow + a.stats.red * 2],
    ];
    return `<div class="stt" style="--hc:${h.kit.shirt};--ac:${a.kit.shirt}">${rows.map(([label, hv, av, hn, an]) => {
      const x = Number(hn ?? hv) || 0, y = Number(an ?? av) || 0;
      const tot = x + y || 1;
      return `<div class="stt-r"><b>${hv}</b><div class="stt-m"><span>${label}</span><div class="stt-b"><i style="width:${(x / tot) * 100}%"></i><u style="width:${(y / tot) * 100}%"></u></div></div><b>${av}</b></div>`;
    }).join('')}</div>${this.shotMapSVG(m)}`;
  }

  playerStatsTable(m) {
    const rateTier = (r) => (r >= 8.0 ? 'r-gold' : r >= 7.0 ? 'r-good' : r >= 6.0 ? 'r-mid' : r >= 5.0 ? 'r-warn' : 'r-bad');
    const buildRows = (team) => {
      const list = [
        ...(team.players || []).map((p) => ({
          num: p.data?.number ?? '-',
          name: p.data?.short || p.data?.name || '',
          role: p.role || p.data?.pos || '-',
          min: Math.round(p.minutesPlayed || 0),
          rating: Number.isFinite(p.matchRating) ? p.matchRating : 6.0,
          goals: p.matchStats?.goals || 0,
          assists: p.matchStats?.assists || 0,
          passesOk: p.matchStats?.passesOk || 0,
          passes: Math.max(p.matchStats?.passes || 0, p.matchStats?.passesOk || 0),
          shots: p.matchStats?.shots || 0,
          yellow: p.yellow || 0,
          red: !!p.sentOff,
          subbed: false,
        })),
        ...(team.dismissed || []).map((p) => ({
          num: p.data?.number ?? '-',
          name: p.data?.short || p.data?.name || '',
          role: p.role || p.data?.pos || '-',
          min: Math.round(p.minutesPlayed || 0),
          rating: Number.isFinite(p.matchRating) ? p.matchRating : 5.0,
          goals: p.matchStats?.goals || 0,
          assists: p.matchStats?.assists || 0,
          passesOk: p.matchStats?.passesOk || 0,
          passes: Math.max(p.matchStats?.passes || 0, p.matchStats?.passesOk || 0),
          shots: p.matchStats?.shots || 0,
          yellow: p.yellow || 0,
          red: true,
          subbed: false,
        })),
        ...(team.subbedOut || []).map((d) => ({
          num: d.number ?? '-',
          name: d.short || d.name || '',
          role: d.role || d.pos || '-',
          min: Math.round(d.minutesPlayed || 0),
          rating: Number.isFinite(d.matchRating) ? d.matchRating : 6.0,
          goals: d.matchStats?.goals || 0,
          assists: d.matchStats?.assists || 0,
          passesOk: d.matchStats?.passesOk || 0,
          passes: Math.max(d.matchStats?.passes || 0, d.matchStats?.passesOk || 0),
          shots: d.matchStats?.shots || 0,
          yellow: d.yellow || 0,
          red: !!d.sentOff,
          subbed: true,
        })),
      ];
      list.sort((a, b) => (b.rating - a.rating) || (b.goals - a.goals) || (b.assists - a.assists) || (b.passesOk - a.passesOk) || (b.min - a.min));
      return `
        <div class="cr-subblock pstat-wrap">
          <div class="hm-head"><span>${esc(team.name)}</span><b>Nota · G / A / Pases</b></div>
          <div class="pstat-scroll">
            <table class="cr-table pstat-tbl">
              <thead><tr><th>#</th><th>JUGADOR</th><th>POS</th><th>MIN</th><th>NOTA</th><th>G</th><th>A</th><th>PASES</th><th>TIROS</th><th>TARJ</th></tr></thead>
              <tbody>
                ${list.map((r) => `<tr>
                  <td>${r.num}</td>
                  <td class="pstat-name">${esc(r.name)}${r.subbed ? ' ▾' : ''}</td>
                  <td>${esc(POS_LABEL[r.role] || r.role)}</td>
                  <td>${r.min}'</td>
                  <td><span class="pstat-rate ${rateTier(r.rating)}">${r.rating.toFixed(1)}</span></td>
                  <td><b>${r.goals}</b></td>
                  <td>${r.assists}</td>
                  <td>${r.passesOk}/${r.passes}</td>
                  <td>${r.shots}</td>
                  <td>${r.red ? '🟥' : r.yellow > 0 ? '🟨'.repeat(Math.min(2, r.yellow)) : '—'}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    };
    return `<div class="realism-box pstat-box">
      <div class="hm-head"><span>📊 ESTADÍSTICAS POR JUGADOR</span><b>Calificación · Goles · Asistencias · Pases</b></div>
      <div class="pstat-grid">
        ${buildRows(m.teams[0])}
        ${buildRows(m.teams[1])}
      </div>
    </div>`;
  }

  scorers(m) {
    const side = (t) => m.scorers.filter((s) => s.team === t).map((s) => `<span>${esc(s.scorer.data.short)} ${s.minute}'${s.own ? ' (p.p.)' : s.assister ? ` (${esc(s.assister.data.short)})` : ''}</span>`).join('');
    return `<div class="scorers"><div>${side(m.teams[0])}</div><i class="dot"></i><div>${side(m.teams[1])}</div></div>`;
  }

  halfTime() {
    const g = this.game, m = g.match;
    const isET = m.half >= 2 && m.nextPhase && m.nextPhase.startsWith('extra');
    const title = isET ? 'PRÓRROGA' : 'DESCANSO';
    const nextLbl = m.nextPhase === 'extra1' ? '1.ª PRÓRROGA ▶' : m.nextPhase === 'extra2' ? '2.ª PRÓRROGA ▶' : 'SEGUNDA PARTE ▶';
    this.render('half', `
      <div class="report">
        <div class="report-tag">${title}</div>
        <div class="pause-score big">${this.scoreLine(m)}</div>
        ${this.scorers(m)}
        ${this.statsTable(m)}
        ${this.playerStatsTable(m)}
        <div class="report-btns">
          ${(m.userTeam || g.networkMode) ? '<button class="btn" data-nav data-act="tactics">FORMACIÓN Y TÁCTICA</button><button class="btn" data-nav data-act="subs">SUSTITUCIONES</button>' : ''}
          <button class="btn go" data-nav data-act="go" data-default>${nextLbl}</button>
        </div>
      </div>
    `, {
      go: () => g.secondHalf(),
      tactics: () => this.tactics(true, () => this.halfTime()),
      subs: () => this.subs(() => this.halfTime()),
    });
  }

  fullTime() {
    const g = this.game, m = g.match;
    const [h, a] = m.teams;
    const isOnline = !!g.networkMode;
    const isHost = g.networkMode === 'host';
    const isTargets = !!m.targetMode;
    const tg = m.targetGame;
    const isFreekick = !!(m.freekickMode && m.freekickGame);
    const fk = m.freekickGame;
    const isGk = !!(m.gkChallengeMode && m.gkChallenge);
    const gc = m.gkChallenge;
    const isSpecial = isTargets || isFreekick || isGk;
    const so = m.shootout;
    const soWin = m.shootoutWinner;
    let verdict = 'FINAL DEL PARTIDO';
    if (isTargets && tg) {
      verdict = tg.score >= 1800 ? '¡FRANCOTIRADOR DE ÉLITE!' : tg.score >= 1100 ? '¡GRAN PUNTERÍA!' : 'DESAFÍO COMPLETADO';
    } else if (isFreekick && fk) {
      verdict = fk.score >= 1500 ? '¡MAESTRO DE LA ESCUADRA!' : fk.goals >= 4 ? '¡GRAN COBRADOR!' : 'DESAFÍO COMPLETADO';
    } else if (isGk && gc) {
      verdict = gc.saves >= 6 ? '¡MURALLA IMPENETRABLE!' : gc.saves >= 3 ? '¡BUENAS ATAJADAS!' : 'DESAFÍO COMPLETADO';
    } else if (soWin) {
      if (g.local2p) verdict = soWin === h ? `GANA J1 POR PENALTIS (${so.score[0]}-${so.score[1]})` : `GANA J2 POR PENALTIS (${so.score[1]}-${so.score[0]})`;
      else if (isOnline) {
        const u = m.teams[g.networkMode === 'guest' ? 1 : 0];
        verdict = soWin === u ? '¡VICTORIA EN PENALTIS!' : 'DERROTA EN PENALTIS';
      } else if (m.userTeam) {
        verdict = soWin === m.userTeam ? '¡VICTORIA EN PENALTIS!' : 'DERROTA EN PENALTIS';
      } else verdict = `GANA ${soWin.name.toUpperCase()} POR PENALTIS`;
    } else if (g.local2p) {
      verdict = h.score > a.score ? `GANA J1 (${h.short})` : a.score > h.score ? `GANA J2 (${a.short})` : 'EMPATE';
    } else if (isOnline) {
      const u = m.teams[g.networkMode === 'guest' ? 1 : 0];
      const o = u.opponent;
      verdict = u.score > o.score ? '¡VICTORIA!' : u.score < o.score ? 'DERROTA' : 'EMPATE';
    } else if (m.userTeam) {
      const u = m.userTeam, o = u.opponent;
      verdict = u.score > o.score ? '¡VICTORIA!' : u.score < o.score ? 'DERROTA' : 'EMPATE';
    } else if (h.score !== a.score) verdict = `GANA ${(h.score > a.score ? h : a).name.toUpperCase()}`;

    const sum = g.lastMatchSummary;
    const summaryHtml = sum ? `
      <div class="summary-card">
        <div class="grade-badge g-${sum.grade}"><b>${sum.grade}</b><span>NOTA ${sum.rating}</span></div>
        <div class="summary-main">
          <div class="summary-top">
            <span>+${sum.xpEarned} XP</span>
            <span>+🪙 ${sum.coinsEarned} CRÉDITOS</span>
            <span>NV ${sum.levelInfo.level} · ${esc(sum.levelInfo.rank.name)}</span>
          </div>
          <div class="summary-chips">
            ${sum.leveledUp ? `<em class="chip-lv">▲ ¡SUBISTE AL NIVEL ${sum.levelInfo.level}!</em>` : ''}
            ${sum.nemesisBonus ? '<em class="chip-nem">🔥 BONUS NÉMÉSIS ×1.5</em>' : ''}
            ${sum.dailyChallengeCompleted ? '<em class="chip-dc">⚡ ¡DESAFÍO DEL DÍA COMPLETADO!</em>' : ''}
            ${sum.newRecords.map((r) => `<em class="chip-rec">🏅 RÉCORD ${esc(r.label)}: ${r.val} ${esc(r.unit)}</em>`).join('')}
            ${sum.newlyCompletedMissions.map((mi) => `<em class="chip-mis">✓ MISIÓN: ${esc(mi.title)}</em>`).join('')}
          </div>
        </div>
      </div>` : '';

    const mvp = (!isSpecial && (isOnline ? g.onlineMvp : (m.manOfTheMatch ? m.manOfTheMatch() : null))) || null;
    const mvpMeta = mvp ? [
      `${esc(mvp.team)} · ${mvp.ovr} MED`,
      mvp.rating ? `★${Number(mvp.rating).toFixed(1)}` : '',
      mvp.goals ? `${mvp.goals} ${mvp.goals === 1 ? 'GOL' : 'GOLES'}` : '',
      mvp.assists ? `${mvp.assists} ASIST.` : '',
      mvp.saves ? `${mvp.saves} ATAJ.` : '',
    ].filter(Boolean).join(' · ') : '';
    const mvpHtml = mvp
      ? `<div class="mvp-card"><span>FIGURA DEL PARTIDO</span><b>#${mvp.number} ${esc(mvp.name)}</b><em>${mvpMeta}</em></div>`
      : '';
    const awards = (!isSpecial && !isOnline && m.computeMatchAwards) ? m.computeMatchAwards() : [];
    const awardsHtml = awards.length ? `
      <div class="awards-box">
        <span class="awards-title">PREMIOS DEL PARTIDO</span>
        <div class="awards-grid">
          ${awards.map((aw) => `<div class="award-card"><span>${aw.icon} ${esc(aw.title)}</span><b>${esc(aw.player)}</b><em>${esc(aw.team)} · ${esc(aw.stat)}</em></div>`).join('')}
        </div>
      </div>` : '';
    const soHtml = so ? `<div class="mp-notice">Tanda de penaltis: ${esc(h.short)} ${so.score[0]} - ${so.score[1]} ${esc(a.short)}</div>` : '';
    const targetStatsHtml = isTargets && tg ? `
      <div class="target-summary">
        <div><b>${tg.score}</b><span>PUNTOS TOTALES</span></div>
        <div><b>${tg.hits} / ${tg.maxRounds}</b><span>DIANAS ACERTADAS</span></div>
        <div><b>${Math.round(m.maxShotKmh || 0)} km/h</b><span>TIRO MÁS POTENTE</span></div>
      </div>` : isFreekick && fk ? `
      <div class="target-summary">
        <div><b>${fk.score}</b><span>PUNTOS TOTALES</span></div>
        <div><b>${fk.goals} / ${fk.maxRounds}</b><span>GOLES DE FALTA</span></div>
        <div><b>${fk.topBins}</b><span>ESCUADRAS EXACTAS</span></div>
      </div>` : isGk && gc ? `
      <div class="target-summary">
        <div><b>${gc.score}</b><span>PUNTOS TOTALES</span></div>
        <div><b>${gc.saves} / ${gc.maxRounds}</b><span>ATAJADAS</span></div>
        <div><b>${gc.conceded}</b><span>GOLES RECIBIDOS</span></div>
      </div>` : '';
    const isCup = !!(g.lastCfg && g.lastCfg.tournament);
    const isCareer = !!(g.lastCfg && g.lastCfg.career);
    const isPlayerCareer = !!(g.lastCfg && g.lastCfg.playerCareerMode);
    const pcNote = isPlayerCareer ? (g.lastPlayerCareerNote || '') : '';
    const modeTag = isTargets ? 'TIRO AL BLANCO' : isFreekick ? 'MAESTRO DE FALTAS' : isGk ? 'PORTERO HEROICO' : isPlayerCareer ? 'CARRERA DE JUGADOR' : isCareer ? 'MODO CARRERA' : isCup ? 'COPA SUDAMERICANA' : 'FINAL DEL PARTIDO';

    const hm = (!isSpecial && m.getHeatmapReport) ? m.getHeatmapReport() : null;
    const hmHtml = hm ? `
      <div class="hm-box">
        <div class="hm-head"><span>🗺️ MAPA DE CALOR Y ACCIONES CLAVE</span><b>${esc(hm.playerName)}</b></div>
        <svg class="hm-svg" viewBox="0 0 360 220" aria-label="Mapa de calor del jugador">
          <rect x="0" y="0" width="360" height="220" rx="8" fill="#0d3b26"/>
          <rect x="6" y="6" width="348" height="208" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
          <line x1="180" y1="6" x2="180" y2="214" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
          <circle cx="180" cy="110" r="28" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
          <rect x="6" y="54" width="52" height="112" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
          <rect x="302" y="54" width="52" height="112" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
          ${hm.grid.map((v, i) => {
            if (!v) return '';
            const c = i % hm.cols;
            const r = Math.floor(i / hm.cols);
            const alpha = Math.min(0.85, 0.14 + (v / hm.maxVal) * 0.72).toFixed(2);
            const fill = (v / hm.maxVal) > 0.65 ? '#ef4444' : (v / hm.maxVal) > 0.35 ? '#f59e0b' : '#22c55e';
            return `<rect x="${(6 + c * (348 / hm.cols)).toFixed(1)}" y="${(6 + r * (208 / hm.rows)).toFixed(1)}" width="${(348 / hm.cols).toFixed(1)}" height="${(208 / hm.rows).toFixed(1)}" fill="${fill}" opacity="${alpha}" rx="4"/>`;
          }).join('')}
          ${hm.keyActions.map((ak) => {
            const cx = (6 + ak.x * 348).toFixed(1);
            const cy = (6 + ak.z * 208).toFixed(1);
            const col = ak.kind === 'goal' ? '#fde047' : ak.kind === 'shot' ? '#fb7185' : ak.kind === 'block' ? '#c084fc' : '#38bdf8';
            const rad = ak.kind === 'goal' ? 6 : 4;
            return `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${col}" stroke="#020617" stroke-width="1.2"/>`;
          }).join('')}
        </svg>
        <div class="hm-legend">
          <span><i style="background:#fde047"></i> Gol</span>
          <span><i style="background:#fb7185"></i> Tiro</span>
          <span><i style="background:#38bdf8"></i> Pase / Control</span>
          <span><i style="background:#c084fc"></i> Bloqueo</span>
          <span>Acciones: <b>${hm.keyActions.length}</b></span>
        </div>
      </div>` : '';

    const rl = (!isSpecial && m.getRealismReport) ? m.getRealismReport() : null;
    const rlHtml = rl ? `
      <div class="realism-box">
        <div class="hm-head"><span>🧠 LECTURA TÁCTICA Y PRESIÓN</span><b>Compostura ${rl.avgComposurePct}% (mín ${rl.minComposurePct}%)</b></div>
        <div class="rl-grid">
          <div><b>${rl.humanErrors}</b><span>Errores humanos</span></div>
          <div><b>${rl.tacticalFouls}</b><span>Faltas tácticas</span></div>
          <div><b>${rl.aiSubs}</b><span>Cambios DT IA</span></div>
          <div><b>${rl.minorInjuries}</b><span>Lesiones leves</span></div>
          <div><b>${rl.turfWear.centerPct}% / ${Math.max(rl.turfWear.homeBoxPct, rl.turfWear.awayBoxPct)}%</b><span>Desgaste (Centro / Área)</span></div>
          <div><b>${rl.varChecks.length}</b><span>Revisiones VAR</span></div>
        </div>
        ${rl.coachAdaptations.length ? `<div class="rl-notes">${rl.coachAdaptations.map((c) => `<span>📋 ${esc(c.min)}' ${esc(c.team)}: ${esc(c.label)}</span>`).join('')}</div>` : ''}
        ${rl.varChecks.length ? `<div class="rl-notes">${rl.varChecks.map((v) => `<span>📺 VAR ${esc(v.min)}' · ${esc(v.verdict)}</span>`).join('')}</div>` : ''}
      </div>` : '';

    const f16 = (!isSpecial && m.getFIFA16Report) ? m.getFIFA16Report() : null;
    const ng = (!isSpecial && m.getNextGenReport) ? m.getNextGenReport() : null;
    const f16Html = (ng || f16) ? `
      <div class="realism-box f16-box">
        <div class="hm-head"><span>⚽ RENDIMIENTO TÉCNICO</span><b>Intercepciones ${(f16 ? f16.interceptions : 0) + (ng ? ng.matchUpBlocks : 0)}</b></div>
        <div class="rl-grid">
          <div><b>${ng ? ng.matchUpBlocks : (f16 ? f16.interceptions : 0)}</b><span>Anticipaciones</span></div>
          <div><b>${ng ? (ng.stunningPasses + ng.stunningShots) : (f16 ? f16.drivenPasses : 0)}</b><span>Golpeos tensos</span></div>
          <div><b>${ng ? ng.lowDrivenShots : (f16 ? f16.clinicalFinishes : 0)}</b><span>Remates rasos</span></div>
          <div><b>${ng ? ng.quickSteps : (f16 ? f16.noTouchFeints : 0)}</b><span>Arranques rápidos</span></div>
          <div><b>${ng ? ng.shoulderDuelsWon : (f16 ? f16.slideCancels : 0)}</b><span>Duelos físicos</span></div>
          <div><b>${ng ? ng.fciqRuns : 0}</b><span>Desmarques tácticos</span></div>
        </div>
      </div>` : '';

    const pcStats = isPlayerCareer ? g.lastPlayerCareerStats : null;
    const pcCardHtml = pcStats ? `
      <div class="pc-match-card">
        <div class="pc-mc-rate ${pcStats.rating >= 8 ? 'r-gold' : pcStats.rating >= 7 ? 'r-good' : pcStats.rating >= 6 ? 'r-mid' : pcStats.rating >= 5 ? 'r-warn' : 'r-bad'}">
          <b>${Number(pcStats.rating).toFixed(1)}</b>
          <span>NOTA${pcStats.motm ? ' · MVP' : ''}</span>
        </div>
        <div class="pc-mc-body">
          <div class="pc-mc-head"><strong>${esc(pcStats.playerName || 'TU JUGADOR PRO')}</strong><span>${pcStats.role === 'suplente' ? `Suplente (${pcStats.entryMinute}')` : 'Titular'} · ${pcStats.minutes}' min</span></div>
          <div class="pc-mc-grid">
            <span><b>${pcStats.goals}</b> G</span>
            <span><b>${pcStats.assists}</b> A</span>
            <span><b>${pcStats.passes}/${pcStats.passAttempts}</b> Pases (${pcStats.passAcc}%)</span>
            <span><b>${pcStats.shots}</b> Tiros</span>
            <span><b>${pcStats.dribbles}</b> Regates</span>
            <span><b>${pcStats.tackles}</b> Robos</span>
            <span><b>${pcStats.turnovers}</b> Pérd.</span>
            <span><b>+${pcStats.xpGain}</b> XP</span>
          </div>
          ${pcStats.objectiveLabel ? `<div class="pc-mc-obj ${pcStats.objectiveCompleted ? 'ok' : ''}">${pcStats.objectiveCompleted ? '✓' : '○'} ${esc(pcStats.objectiveLabel)}</div>` : ''}
        </div>
      </div>` : '';

    this.render('full', `
      <div class="report">
        <div class="report-tag">${modeTag}</div>
        <h1 class="verdict">${esc(verdict)}</h1>
        ${!isSpecial ? `<div class="pause-score big">${this.scoreLine(m)}</div>` : ''}
        ${pcCardHtml || (pcNote ? `<div class="mp-notice">${esc(pcNote)}</div>` : '')}
        ${summaryHtml}
        ${soHtml}
        ${targetStatsHtml}
        ${!isSpecial ? this.scorers(m) : ''}
        ${mvpHtml}
        ${awardsHtml}
        ${!isSpecial ? this.statsTable(m) : ''}
        ${!isSpecial ? this.playerStatsTable(m) : ''}
        ${hmHtml}
        ${rlHtml}
        ${f16Html}
        <div class="report-btns">
          ${isPlayerCareer ? '<button class="btn go big" data-nav data-default data-act="playerCareerHub">VOLVER A MI CARRERA ▶</button>' : ''}
          ${isCareer ? '<button class="btn go big" data-nav data-default data-act="careerHub">VOLVER AL MODO CARRERA ▶</button>' : ''}
          ${isCup ? '<button class="btn go big" data-nav data-default data-act="cup">VER CUADRO DE COPA ▶</button>' : ''}
          ${sum ? '<button class="btn" data-nav data-act="club">CLUB Y SOBRES</button>' : ''}
          ${(!isCup && !isCareer && !isPlayerCareer && (!isOnline || isHost)) ? '<button class="btn" data-nav data-act="again">REVANCHA</button>' : ''}
          ${isHost ? '<button class="btn" data-nav data-act="lobby">VOLVER A LA SALA</button>' : ''}
          <button class="btn ${(isCup || isCareer || isPlayerCareer) ? '' : 'go'}" data-nav ${(isCup || isCareer || isPlayerCareer) ? '' : 'data-default'} data-act="menu">VOLVER AL MENÚ</button>
        </div>
      </div>
    `, {
      playerCareerHub: () => {
        const note = g.lastPlayerCareerNote || '';
        const postCtx = {
          calificacion: g.lastPlayerCareerRating || undefined,
          golesPartido: g.lastPlayerCareerGoals || undefined,
          opponentId: g.lastPlayerCareerOppId || undefined,
        };
        g.lastPlayerCareerNote = '';
        g.lastPlayerCareerRating = null;
        g.lastPlayerCareerGoals = null;
        g.lastPlayerCareerOppId = null;
        g.cleanupMatchOnly();
        g.mode = 'menu';
        g.buildMenuScene();
        const pc = loadPlayerCareer();
        const postEv = pc ? evaluateNarrativeTrigger(pc, 'post', postCtx) : null;
        if (pc && postEv) {
          playCinematic(this, pc, postEv, postCtx, () => this.playerCareerHub('resumen', note));
        } else {
          this.playerCareerHub('resumen', note);
        }
      },
      careerHub: () => { g.cleanupMatchOnly(); g.mode = 'menu'; g.buildMenuScene(); this.careerHub(); },
      cup: () => { g.cleanupMatchOnly(); g.mode = 'menu'; g.buildMenuScene(); this.cup(); },
      club: () => { g.cleanupMatchOnly(); g.mode = 'menu'; g.buildMenuScene(); this.clubHub('missions'); },
      again: () => g.restartMatch(),
      lobby: () => g.network.returnToLobby(),
      menu: () => g.quitToMenu(),
    });
  }

  playerCareerHub(tab = 'resumen', notice = '') {
    renderPlayerCareerHub(this, tab, notice);
  }

  // --------------------------------------------------- Centro de Club, Tienda y Álbum
  clubHub(tab = 'missions', feedback = '', packResult = null) {
    const g = this.game;
    const meta = ensureMetaState(g.save);
    const lvlInfo = levelFromXp(meta.xp);
    const xpPct = Math.round((lvlInfo.curXp / Math.max(1, lvlInfo.needXp)) * 100);
    const nemesis = getNemesisInfo(g.save);
    const claimable = canClaimDailyStreak(g.save);
    const dc = getDailyChallenge(g.save);
    const collectedCount = Object.keys(meta.cards || {}).length;

    const tabs = [
      ['missions', 'MISIONES'],
      ['streak', 'RACHA Y RÉCORDS'],
      ['hall', `SALÓN DE GOLES (${(meta.hallOfFame || []).length})`],
      ['shop', 'TIENDA'],
      ['skills', 'ÁRBOL DE CLUB'],
      ['packs', `SOBRES Y ÁLBUM (${collectedCount}/${CARDS_CATALOG.length})`],
    ];

    const renderMissionList = (items, scope) => items.map((mi) => {
      const done = mi.progress >= mi.target;
      const pct = Math.min(100, Math.round((mi.progress / Math.max(1, mi.target)) * 100));
      return `<div class="mission-card${mi.claimed ? ' claimed' : done ? ' ready' : ''}">
        <div class="mc-top"><b>${esc(mi.title)}</b><span>+${mi.coins} Cr · +${mi.xp} XP</span></div>
        <div class="mc-bar"><i style="width:${pct}%"></i><em>${mi.progress} / ${mi.target}</em></div>
        ${mi.claimed
          ? '<span class="mc-done">RECLAMADA ✓</span>'
          : done
            ? `<button class="btn go sm" data-nav data-act="claimMission" data-arg="${scope}:${esc(mi.id)}">RECLAMAR</button>`
            : '<span class="mc-pend">EN PROGRESO</span>'}
      </div>`;
    }).join('');

    let bodyHtml = '';
    if (tab === 'missions') {
      bodyHtml = `
        <div class="dc-banner">
          <div>
            <span class="eyebrow">DESAFÍO DEL DÍA · RECOMPENSA ×2</span>
            <h3>${esc(dc.title)}</h3>
            <p>${esc(dc.desc)} · Recompensa: +${dc.rewardCoins} Cr · +${dc.rewardXp} XP</p>
          </div>
          ${dc.doneToday
            ? '<span class="mc-done">COMPLETADO HOY ✓</span>'
            : '<button class="btn go" data-nav data-act="playDaily">JUGAR DESAFÍO ▶</button>'}
        </div>
        <div class="club-cols">
          <section class="career-box"><h3>MISIONES DIARIAS (3)</h3>${renderMissionList(meta.dailyMissions.items, 'daily')}</section>
          <section class="career-box"><h3>MISIONES SEMANALES (2)</h3>${renderMissionList(meta.weeklyMissions.items, 'weekly')}</section>
        </div>`;
    } else if (tab === 'streak') {
      const nextIdx = claimable ? claimable.nextDay : meta.streakDays;
      const rec = meta.records || {};
      bodyHtml = `
        <section class="career-box">
          <div class="club-row-head">
            <h3>RACHA DE CONEXIÓN (7 DÍAS)</h3>
            ${claimable
              ? `<button class="btn go" data-nav data-act="claimStreak">🎁 RECLAMAR DÍA ${claimable.nextDay}</button>`
              : `<span class="mc-done">DÍA ${meta.streakDays}/7 RECLAMADO HOY ✓</span>`}
          </div>
          <div class="streak-grid">
            ${STREAK_REWARDS.map((r, idx) => {
              const d = idx + 1;
              const got = !claimable && d <= meta.streakDays || (claimable && d < nextIdx);
              const cur = claimable && d === nextIdx;
              return `<div class="streak-day${got ? ' got' : ''}${cur ? ' cur' : ''}">
                <span>DÍA ${d}</span><b>🪙 ${r.coins}</b><em>+${r.xp} XP${r.pack ? ' + SOBRE' : ''}</em>
              </div>`;
            }).join('')}
          </div>
        </section>
        <div class="club-cols" style="margin-top:14px">
          <section class="career-box">
            <h3>RÉCORDS PERSONALES</h3>
            <div class="rec-grid">
              <div><b>${rec.maxShotKmh || 0} km/h</b><span>TIRO MÁS POTENTE</span></div>
              <div><b>${rec.longestGoalM || 0} m</b><span>GOL MÁS LEJANO</span></div>
              <div><b>${rec.bestCombo || 0}</b><span>COMBO JOGO BONITO</span></div>
              <div><b>${rec.biggestWinDiff || 0}</b><span>MAYOR GOLEADA</span></div>
              <div><b>${rec.mostGoalsMatch || 0}</b><span>GOLES EN UN PARTIDO</span></div>
              <div><b>${rec.bestTargetsScore || 0} pts</b><span>TIRO AL BLANCO</span></div>
              <div><b>${rec.bestFreekickScore || 0} pts</b><span>MAESTRO DE FALTAS</span></div>
              <div><b>${rec.bestGkScore || 0} pts</b><span>PORTERO HEROICO</span></div>
            </div>
          </section>
          <section class="career-box">
            <h3>RIVAL NÉMÉSIS (+50% XP/CR)</h3>
            ${nemesis ? `
              <div class="nem-box">
                <img src="${crestURL(nemesis.team, 128)}" alt="">
                <div>
                  <b>${esc(nemesis.team.name)}</b>
                  <p>Historial vs rival: ${nemesis.record.w}G · ${nemesis.record.d}E · ${nemesis.record.l}P</p>
                  <span class="badge-nemesis">VÉNCELO PARA GANAR ×1.5 RECOMPENSA</span>
                </div>
              </div>
            ` : '<p class="mute sm">Juega partidos contra los clubes para forjar tu primera gran rivalidad sudamericana.</p>'}
          </section>
        </div>`;
    } else if (tab === 'hall') {
      const hof = meta.hallOfFame || [];
      bodyHtml = `
        <section class="career-box">
          <h3>SALÓN DE LA FAMA · MEJORES GOLAZOS (${hof.length} / 20)</h3>
          <div class="hof-list">
            ${hof.length ? hof.map((entry, idx) => `
              <div class="hof-row">
                <span class="hof-rank">#${idx + 1}</span>
                <div class="hof-main">
                  <b>${esc(entry.scorer)} (${esc(entry.team)})${entry.rival ? ` vs ${esc(entry.rival)}` : ''} · ${entry.minute}'</b>
                  <span>${entry.speedKmh} km/h · ${entry.distM} m${entry.kind ? ` · ${esc(entry.kind)}` : ''}</span>
                </div>
                <em class="hof-badge">${entry.superNova ? '⚡ SUPERNOVA' : entry.topBins ? '🎯 ESCUADRA' : '★ GOLAZO'}</em>
              </div>
            `).join('') : '<p class="mute sm">Marca golazos desde lejos, a la escuadra o con tiro Supernova para inmortalizarlos aquí.</p>'}
          </div>
        </section>`;
    } else if (tab === 'shop') {
      bodyHtml = `
        <section class="career-box">
          <h3>BALONES DESBLOQUEABLES (FÍSICA Y ESTELA ÚNICA)</h3>
          <div class="shop-grid">
            ${BALLS.map((b) => {
              const owned = meta.unlockedBalls.includes(b.id);
              const eq = meta.equippedBall === b.id;
              return `<div class="shop-card${eq ? ' eq' : ''}">
                <div class="ball-swatch" style="--bs:${b.color}"></div>
                <b>${esc(b.name)}</b>
                <p>${esc(b.desc)}</p>
                <button class="btn ${eq ? '' : owned ? 'go' : 'go'}" data-nav data-act="buyBall" data-arg="${b.id}" ${eq ? 'disabled' : ''}>
                  ${eq ? 'EQUIPADO ✓' : owned ? 'EQUIPAR' : `COMPRAR · 🪙 ${b.price}`}
                </button>
              </div>`;
            }).join('')}
          </div>
        </section>
        <section class="career-box" style="margin-top:14px">
          <h3>EQUIPACIONES ESPECIALES DEL CLUB</h3>
          <div class="shop-grid">
            ${SHOP_THEMES.map((th) => {
              const owned = meta.unlockedThemes.includes(th.id);
              const eq = meta.equippedTheme === th.id;
              return `<div class="shop-card${eq ? ' eq' : ''}">
                <div class="theme-swatch" style="background:${th.preview || '#1e293b'}"></div>
                <b>${esc(th.name)}</b>
                <p>${esc(th.desc)}</p>
                <button class="btn ${eq ? '' : 'go'}" data-nav data-act="buyTheme" data-arg="${th.id}" ${eq ? 'disabled' : ''}>
                  ${eq ? 'EQUIPADO ✓' : owned ? 'EQUIPAR' : `COMPRAR · 🪙 ${th.price}`}
                </button>
              </div>`;
            }).join('')}
          </div>
        </section>`;
    } else if (tab === 'skills') {
      bodyHtml = `
        <section class="career-box">
          <h3>ÁRBOL DE MEJORAS DEL CLUB (SE APLICA A TU EQUIPO EN SOLITARIO)</h3>
          <div class="skill-grid">
            ${SKILL_NODES.map((node) => {
              const lv = meta.skills[node.id] || 0;
              const maxed = lv >= 5;
              const cost = maxed ? 0 : node.costs[lv];
              return `<div class="skill-card${maxed ? ' maxed' : ''}">
                <div class="sk-head"><b>${esc(node.name)}</b><span>NV ${lv} / 5</span></div>
                <p>${esc(node.desc)}</p>
                <div class="sk-pips">${[1, 2, 3, 4, 5].map((n) => `<i class="${n <= lv ? 'on' : ''}"></i>`).join('')}</div>
                <button class="btn ${maxed ? '' : 'go'}" data-nav data-act="upSkill" data-arg="${node.id}" ${maxed ? 'disabled' : ''}>
                  ${maxed ? 'NIVEL MÁXIMO ✓' : `MEJORAR · 🪙 ${cost}`}
                </button>
              </div>`;
            }).join('')}
          </div>
        </section>`;
    } else {
      const rarityOrder = { idolo: 0, epica: 1, rara: 2, comun: 3 };
      const sortedCards = [...CARDS_CATALOG].sort((a, b) => rarityOrder[a.rarity] - rarityOrder[b.rarity] || b.ovr - a.ovr);
      bodyHtml = `
        <div class="pack-row">
          ${PACKS.map((pk) => `
            <div class="pack-card p-${pk.id}">
              <b>${esc(pk.name)}</b>
              <p>${esc(pk.desc)}</p>
              <button class="btn go" data-nav data-act="openPack" data-arg="${pk.id}">ABRIR · 🪙 ${pk.price}</button>
            </div>
          `).join('')}
        </div>
        ${packResult ? `
          <div class="pack-reveal">
            <h3>¡SOBRE ABIERTO: ${esc(packResult.pack.name)}!</h3>
            <div class="album-grid">
              ${packResult.pulled.map((p) => `
                <div class="card-tile r-${p.card.rarity} owned">
                  <span class="ct-rar">${esc(RARITY_LABEL[p.card.rarity] || p.card.rarity)}</span>
                  <b>${p.card.ovr}</b>
                  <em>${esc(p.card.name)}</em>
                  <small>${esc(p.card.club)} · ${p.isNew ? '¡NUEVA!' : `REP (+${p.duplicateCoins} Cr)`}</small>
                </div>
              `).join('')}
            </div>
          </div>` : ''}
        <section class="career-box" style="margin-top:12px">
          <h3>ÁLBUM DE COLECCIÓN (${collectedCount} / ${CARDS_CATALOG.length})</h3>
          <div class="album-grid">
            ${sortedCards.map((c) => {
              const count = meta.cards[c.id] || 0;
              return `<div class="card-tile r-${c.rarity}${count ? ' owned' : ' locked'}">
                <span class="ct-rar">${esc(RARITY_LABEL[c.rarity] || c.rarity)}</span>
                <b>${count ? c.ovr : '??'}</b>
                <em>${count ? esc(c.name) : 'BLOQUEADA'}</em>
                <small>${count ? `${esc(c.club)} · ×${count}` : esc(c.pos)}</small>
              </div>`;
            }).join('')}
          </div>
        </section>`;
    }

    this.render('club', `
      <header class="head club-head">
        <div><span class="head-step">PROGRESIÓN</span><h1>CENTRO DEL CLUB</h1></div>
        <div class="sm-profile inline">
          <div class="sm-prof-top">
            <span class="sm-rank" style="--rc:${lvlInfo.rank.color}">NV ${lvlInfo.level} · ${esc(lvlInfo.rank.name)}</span>
            <span class="sm-coins">🪙 ${meta.coins} CR</span>
          </div>
          <div class="sm-xp"><i style="width:${xpPct}%"></i><span>${lvlInfo.curXp} / ${lvlInfo.needXp} XP</span></div>
        </div>
      </header>
      <div class="club-hero-banner">
        <img src="./src/assets/images/club_hub_banner_1797715627827.jpg" alt="Centro del Club" referrerpolicy="no-referrer">
        <div>
          <span class="eyebrow">TEMPORADA CONMEBOL 2026</span>
          <h2>MISIONES, TIENDA Y ÁLBUM</h2>
          <p>10 ligas · ${TEAMS.length} clubes reales · Desbloquea balones, sobres y mejoras</p>
        </div>
      </div>
      <div class="club-tabs">
        ${tabs.map(([id, label]) => `<button class="btn${tab === id ? ' go' : ''}" data-nav data-act="tab" data-arg="${id}">${label}</button>`).join('')}
      </div>
      ${feedback ? `<div class="mp-notice">${esc(feedback)}</div>` : ''}
      <div class="club-body">${bodyHtml}</div>
      <div class="foot"><button class="btn go" data-nav data-default data-act="back">VOLVER AL MENÚ</button></div>
      ${this.hint([['ESC', 'Volver']])}
    `, {
      tab: (id) => { g.audio.ui('move'); this.clubHub(id); },
      back: () => this.main(),
      playDaily: () => this.launchDailyChallenge(dc),
      claimStreak: () => {
        const res = claimDailyStreak(g.save);
        if (res) {
          g.audio.coinClink();
          if (res.leveledUp) g.audio.levelUpFanfare();
          this.clubHub('streak', `¡Racha Día ${res.day}! +${res.reward.coins} Cr · +${res.reward.xp} XP`);
        }
      },
      claimMission: (arg) => {
        const [scope, id] = String(arg || '').split(':');
        const res = claimMission(g.save, scope, id);
        if (res) {
          g.audio.coinClink();
          if (res.leveledUp) g.audio.levelUpFanfare();
          this.clubHub('missions', `¡Misión completada! +${res.coins} Cr · +${res.xp} XP`);
        }
      },
      buyBall: (id) => {
        const res = buyBall(g.save, id);
        if (res.ok) {
          g.audio.coinClink();
          this.clubHub('shop', res.purchased ? '¡Balón comprado y equipado!' : '¡Balón equipado!');
        } else {
          g.audio.ui('back');
          this.clubHub('shop', res.reason || 'No se pudo completar');
        }
      },
      buyTheme: (id) => {
        const res = buyTheme(g.save, id);
        if (res.ok) {
          g.audio.coinClink();
          this.clubHub('shop', res.purchased ? '¡Equipación desbloqueada y equipada!' : '¡Equipación equipada!');
        } else {
          g.audio.ui('back');
          this.clubHub('shop', res.reason || 'No se pudo completar');
        }
      },
      upSkill: (id) => {
        const res = upgradeSkill(g.save, id);
        if (res.ok) {
          g.audio.levelUpFanfare();
          this.clubHub('skills', `¡Mejora subida a Nivel ${res.level}!`);
        } else {
          g.audio.ui('back');
          this.clubHub('skills', res.reason || 'No disponible');
        }
      },
      openPack: (id) => {
        const res = openPack(g.save, id);
        if (res.ok) {
          const order = ['comun', 'rara', 'epica', 'idolo'];
          const best = res.pulled.reduce((a, b) => (order.indexOf(b.card.rarity) > order.indexOf(a) ? b.card.rarity : a), 'comun');
          g.audio.packOpen(best === 'idolo' ? 'leyenda' : best === 'epica' ? 'oro' : 'comun');
          this.clubHub('packs', `¡Sobre ${res.pack.name} abierto!`, res);
        } else {
          g.audio.ui('back');
          this.clubHub('packs', res.reason || 'Créditos insuficientes');
        }
      },
    }, () => this.main(), true);
  }

  attrsHTML(p) {
    return ATTR_KEYS.map((k) => `<span>${ATTR_LABELS[k]} <b>${p.attrs[k]}</b></span>`).join('');
  }
}
