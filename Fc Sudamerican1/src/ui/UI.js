// Menús del juego: menú principal, selección de equipos, formación y tácticas,
// ajustes del partido, multijugador (online WebSocket + 2 jugadores local), pausa, descanso y final.

import { TEAMS, POS_LABEL, ATTR_KEYS, ATTR_LABELS } from '../data/TeamsData.js';
import { TURF_CONDITIONS } from '../core/Config.js';
import { FORMATIONS, FORMATION_NAMES, pickLineup } from '../data/Formations.js';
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
import { crestURL } from '../render/Crests.js';
import { clamp } from '../core/MathUtils.js';
import { renderCareerHub } from './CareerUI.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DURATIONS = [2, 3, 5, 8, 10];
const QUALITIES = [['baja', 'BAJA'], ['media', 'MEDIA'], ['alta', 'ALTA']];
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
  ['noche', 'NOCHE'], ['lluvia', 'LLUVIA'], ['nieve', 'NIEVE'],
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
      if (nav) this.focus(this.navs().indexOf(nav));
      this.run(el.dataset.act, el.dataset.player || el.dataset.arg, el, e);
    });
    root.addEventListener('mousemove', (e) => {
      const nav = e.target.closest('[data-nav]');
      if (nav) {
        const i = this.navs().indexOf(nav);
        if (i >= 0 && i !== this.focusIdx) this.focus(i, true);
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

  focus(i, silent) {
    const list = this.navs();
    if (!list.length) return;
    this.focusIdx = clamp(i, 0, list.length - 1);
    list.forEach((n, k) => n.classList.toggle('focus', k === this.focusIdx));
    const el = list[this.focusIdx];
    if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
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
    if (up || down) {
      e.preventDefault();
      if (!list.length) return;
      const r = cur ? cur.getBoundingClientRect() : null;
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
      if (best >= 0) this.focus(best);
    } else if (left || right) {
      if (!cur) return;
      const adj = cur.dataset.adj;
      if (adj) { e.preventDefault(); this.run(adj, right ? 1 : -1, cur); this.game.audio.ui('move'); return; }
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
      if (best >= 0) { e.preventDefault(); this.focus(best); }
    } else if (k === 'Enter' || k === 'Space') {
      e.preventDefault();
      if (cur && cur.dataset.act) { this.run(cur.dataset.act, cur.dataset.arg, cur); }
      else this.run('enter');
    } else if (k === 'Escape' || k === 'Backspace') {
      if (this.back) { e.preventDefault(); this.game.audio.ui('back'); this.back(); }
    }
  }

  /** Muestra una pantalla. keepFocus conserva el elemento seleccionado al redibujar. */
  render(name, html, actions, back, keepFocus) {
    const same = this.screen === name;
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
      <button class="press" data-act="any">PULSA CUALQUIER TECLA PARA EMPEZAR</button>
      <p class="splash-note">Se juega con teclado. Recomendado: pantalla completa y sonido activado.</p>
    `, { any: () => this.game.enterMenu() });
  }

  // ----------------------------------------------------------- Menú principal
  main(notice) {
    const last = this.game.save.data.last;
    const home = TEAMS.find((t) => t.id === last.home) || TEAMS[0];
    const away = TEAMS.find((t) => t.id === last.away) || TEAMS[1];
    const progress = this.game.save.data.progress;
    const careerSave = this.game.save.data.career;
    const careerDesc = careerSave
      ? `Temp. ${careerSave.season} · Fecha ${Math.min(careerSave.dateIdx + 1, careerSave.dates?.length || 14)} · ${careerSave.clubs?.[careerSave.clubId]?.name || ''}.`
      : 'Dirige un club: liga, copa, fichajes, cantera y finanzas.';
    const unlockedCount = Object.keys(progress.achievements || {}).length;
    const items = [
      ['play', 'JUGAR PARTIDO', 'Elige equipos, formación y dificultad y salta al césped.'],
      ['careerMode', 'MODO CARRERA', careerDesc],
      ['quick', 'PARTIDO RÁPIDO', `${home.short} vs ${away.short} al instante con los últimos ajustes.`],
      ['cup', 'COPA SUDAMERICANA', 'Torneo eliminatorio de 8 clubes hasta levantar el trofeo.'],
      ['penalties', 'TANDA DE PENALTIS', 'Duelo directo desde los 11 metros contra la IA o 1v1 local.'],
      ['training', 'ENTRENAMIENTO', 'Prácticas de ataque abierto, faltas directas y penaltis.'],
      ['multiplayer', 'MULTIJUGADOR', 'Online en tiempo real (WebSocket) o 2 jugadores local 1v1.'],
      ['career', 'LOGROS E HISTORIAL', `${unlockedCount}/${ACHIEVEMENTS.length} logros · ${(progress.trophies || []).length} trofeos · historial.`],
      ['settings', 'AJUSTES', 'Sonido, gráficos, cámara, táctil y controles.'],
    ];
    this.render('main', `
      ${notice ? `<div class="mp-notice">${esc(notice)}</div>` : ''}
      <div class="home-shell">
        <aside class="home-rail">
          <div class="home-mark"><span>FC</span><b>S1</b></div>
          <div class="home-rail-copy">FÚTBOL<br>SUDAMERICANO</div>
          <div class="home-live"><i></i><span>LIVE<br><b>HUB</b></span></div>
        </aside>
        <section class="home-stage">
          <header class="home-top"><div><span class="eyebrow">CENTRO DE PARTIDO / ${String(progress.played).padStart(2, '0')} PARTIDOS</span><h1>Tu próxima<br><em>historia.</em></h1></div><span class="home-season">RACHA<br><b>${progress.streak || 0}V</b></span></header>
          <div class="home-matchup">
            <div class="home-team"><span class="eyebrow">LOCAL</span><b>${esc(home.short || home.name)}</b><span>${esc(home.city || home.tagline || 'SUDAMÉRICA')}</span></div>
            <strong>VS</strong>
            <div class="home-team away"><span class="eyebrow">VISITANTE</span><b>${esc(away.short || away.name)}</b><span>${esc(away.city || away.tagline || 'SUDAMÉRICA')}</span></div>
          </div>
          <button class="home-cta" data-nav data-default data-act="play"><span>01 / ACCIÓN</span><b>JUGAR PARTIDO</b><i>→</i></button>
        </section>
        <aside class="home-side">
          <div class="home-side-head"><span class="eyebrow">NAVEGACIÓN</span><span>◈</span></div>
          <nav class="home-nav">
            ${items.map(([act, label, desc], i) => `<button class="home-nav-item" data-nav data-act="${act}" ${i === 0 ? 'data-default' : ''}><span>0${i + 1}</span><b>${label}</b><i>→</i><small>${desc}</small></button>`).join('')}
          </nav>
          <div class="home-record"><span class="eyebrow">REGISTRO</span><b>${progress.won} - ${progress.drawn} - ${progress.lost}</b><small>VICTORIAS · EMPATES · DERROTAS</small></div>
        </aside>
      </div>
      ${this.hint([['↑ ↓', 'Moverse'], ['ENTER', 'Aceptar']])}
    `, {
      play: () => { this._mainIdx = 0; this.game.audio.ui('ok'); this.teams({ local2p: false, startMode: 'match' }); },
      careerMode: () => { this._mainIdx = 1; this.game.audio.ui('ok'); this.careerHub(); },
      quick: () => {
        this.game.audio.ui('ok');
        const s = this.game.save.settings;
        this.game.startMatch({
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
          userSide: last.side === 1 ? 1 : 0,
          night: s.night,
        });
      },
      cup: () => { this._mainIdx = 3; this.game.audio.ui('ok'); this.cup(); },
      penalties: () => { this._mainIdx = 4; this.game.audio.ui('ok'); this.teams({ local2p: false, startMode: 'shootout' }); },
      training: () => { this._mainIdx = 5; this.game.audio.ui('ok'); this.teams({ local2p: false, startMode: 'training' }); },
      multiplayer: () => { this._mainIdx = 6; this.game.audio.ui('ok'); this.multiplayer(); },
      career: () => { this._mainIdx = 7; this.game.audio.ui('ok'); this.career(); },
      settings: () => { this._mainIdx = this.focusIdx; this.game.audio.ui('ok'); this.settings(() => this.main()); },
    });
    if (this._mainIdx) this.focus(this._mainIdx, true);
    this.game.audio.music('menu');
  }

  // ------------------------------------------------------- Copa Sudamericana
  cup() {
    const g = this.game, s = g.save.settings;
    let t = g.save.data.tournament;
    if (!t) {
      const idx = this.state.cupTeamIdx ?? Math.max(0, TEAMS.findIndex((x) => x.id === g.save.data.last.home));
      const club = TEAMS[idx];
      this.render('cup', `
        <header class="head"><span class="head-step">TORNEO</span><h1>COPA SUDAMERICANA</h1></header>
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
      <header class="head"><span class="head-step">COPA</span><h1>CUADRO DE ELIMINATORIAS</h1></header>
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
    const mpState = this.state.mp || (this.state.mp = { playerName: 'Jugador', roomName: 'Copa Sudamericana', code: '' });

    const renderRoomsListHtml = (rooms) => (rooms && rooms.length
      ? rooms.map((r) => {
        const h = TEAMS.find((t) => t.id === r.homeId) || TEAMS[0];
        const a = TEAMS.find((t) => t.id === r.awayId) || TEAMS[1];
        return `<div class="mp-room-row">
          <div><b>${esc(r.name)}</b><span>${esc(r.hostName)} · ${esc(h.short)} vs ${esc(a.short)} · Código <em>${esc(r.id)}</em></span></div>
          <button class="btn go" data-nav data-act="join-id" data-arg="${esc(r.id)}">UNIRSE</button>
        </div>`;
      }).join('')
      : '<p class="mute sm">No hay salas abiertas en este momento. Crea una y comparte el código de 6 dígitos.</p>');

    const rooms = net.rooms || [];
    const statusText = net.connected
      ? `SERVIDOR EN LÍNEA${net.pingMs ? ` · ${net.pingMs} ms` : ''}`
      : (net.status || 'Conectando…').toUpperCase();

    this.render('multiplayer', `
      <header class="head">
        <span class="head-step">1v1</span>
        <h1>MULTIJUGADOR</h1>
        <span class="mp-net-status${net.connected ? ' ok' : ''}">${esc(statusText)}</span>
      </header>
      <div class="mp-error" data-mp-error${errorMsg ? '' : ' hidden'}>${esc(errorMsg)}</div>
      <div class="mp-grid">
        <section class="mp-card mp-local">
          <div class="modal-tag">MISMO TECLADO</div>
          <h2>2 JUGADORES LOCAL</h2>
          <p>Enfréntate cara a cara con un amigo en el mismo teclado. El Jugador 1 controla al Local y el Jugador 2 al Visitante.</p>
          <div class="mp-keys-box">
            <div><b>J1 (LOCAL)</b><span><kbd>WASD</kbd> Mover · <kbd>ESPACIO</kbd> Pase · <kbd>E</kbd> Tiro · <kbd>R</kbd> Centro · <kbd>Q</kbd> Cambiar</span></div>
            <div><b>J2 (VISITANTE)</b><span><kbd>FLECHAS</kbd> Mover · <kbd>K</kbd> Pase · <kbd>L</kbd> Tiro · <kbd>I</kbd> Centro · <kbd>U</kbd> Cambiar</span></div>
          </div>
          <button class="btn go big" data-nav data-default data-act="local2p">JUGAR 1 vs 1 LOCAL ▶</button>
        </section>

        <section class="mp-card mp-online">
          <div class="modal-tag">TIEMPO REAL · WEBSOCKET</div>
          <h2>MULTIJUGADOR ONLINE</h2>
          <p>Partidas autoritativas en el servidor: cero desincronización, salas en directo y soporte completo de eventos y repeticiones.</p>
          <div class="mp-fields">
            <label class="sm">TU NOMBRE
              <input data-mp-player data-input="mpPlayer" type="text" maxlength="18" value="${esc(mpState.playerName)}" autocomplete="off">
            </label>
            <label class="sm">NOMBRE DE LA SALA
              <input data-mp-room data-input="mpRoom" type="text" maxlength="24" value="${esc(mpState.roomName)}" autocomplete="off">
            </label>
          </div>
          <div class="mp-actions-row">
            <button class="btn go" data-nav data-act="host">CREAR SALA ONLINE</button>
            <button class="btn" data-nav data-act="refresh">ACTUALIZAR SALAS</button>
          </div>
          <div class="mp-join-bar">
            <input data-mp-code data-input="mpCode" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="Código de 6 dígitos (ej. 428731)" value="${esc(mpState.code)}" autocomplete="off" spellcheck="false">
            <button class="btn go" data-nav data-act="join-code">UNIRSE POR CÓDIGO</button>
          </div>
          <div class="mp-rooms-wrap">
            <div class="mp-rooms-head"><span>SALAS ABIERTAS (${rooms.length})</span></div>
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
      local2p: () => { g.audio.ui('ok'); this.teams({ local2p: true }); },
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
          await net.createRoom(rn, pn);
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
      if (head) head.textContent = `SALAS ABIERTAS (${list.length})`;
      if (box) box.innerHTML = renderRoomsListHtml(list);
    };

    const updateStatusDOM = () => {
      if (this.screen !== 'multiplayer') return;
      const stEl = this.root.querySelector('.mp-net-status');
      if (!stEl) return;
      stEl.classList.toggle('ok', !!net.connected);
      stEl.textContent = net.connected
        ? `SERVIDOR EN LÍNEA${net.pingMs ? ` · ${net.pingMs} ms` : ''}`
        : (net.status || 'DESCONECTADO').toUpperCase();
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
    const home = TEAMS.find((t) => t.id === cfg.homeId) || TEAMS[0];
    const away = TEAMS.find((t) => t.id === cfg.awayId) || TEAMS[1];
    const cycTeam = (key, d) => {
      const other = key === 'homeId' ? cfg.awayId : cfg.homeId;
      let idx = TEAMS.findIndex((t) => t.id === cfg[key]);
      do { idx = (idx + Number(d) + TEAMS.length) % TEAMS.length; } while (TEAMS[idx].id === other);
      const next = { ...cfg, [key]: TEAMS[idx].id };
      if (key === 'homeId') next.homeTactics = tacticsFromStyle(TEAMS[idx].style);
      else next.awayTactics = tacticsFromStyle(TEAMS[idx].style);
      net.updateConfig(next);
    };
    const cycArr = (arr, cur, d) => arr[(arr.indexOf(cur) + Number(d) + arr.length) % arr.length];

    this.render('lobby', `
      <header class="head">
        <span class="head-step">${isHost ? 'ANFITRIÓN' : 'INVITADO'}</span>
        <h1>SALA: ${esc(room.name)}</h1>
        <div class="lobby-code-box">
          <span>CÓDIGO</span>
          <b class="lobby-code-val">${esc(room.id)}</b>
          <button class="btn" data-act="copy">${copied ? 'COPIADO ✓' : 'COPIAR'}</button>
        </div>
      </header>
      <div class="lobby-players">
        <div class="lobby-slot mine">
          <span class="eyebrow">LOCAL · ANFITRIÓN</span>
          <b>${esc(room.hostName)}</b>
          <small>${isHost ? 'Tú controlas a este equipo' : 'Rival'}</small>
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
          <div class="style"><span>${esc(cfg.homeTactics?.formation || home.style.formation)}</span><span>${esc(home.city || 'SUDAMÉRICA')}</span></div>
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
          <div class="style"><span>${esc(cfg.awayTactics?.formation || away.style.formation)}</span><span>${esc(away.city || 'SUDAMÉRICA')}</span></div>
        </section>
      </div>

      <div class="lobby-bar">
        <div class="row"><span class="row-l">DURACIÓN</span><span class="row-v">
          ${isHost ? '<button class="arrow sm" data-act="dur" data-arg="-1">◀</button>' : ''}
          <b>${cfg.halfMinutes} MIN</b>
          ${isHost ? '<button class="arrow sm" data-act="dur" data-arg="1">▶</button>' : ''}
        </span></div>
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
        <div class="row"><span class="row-l">DESEMPATE</span><span class="row-v">
          ${isHost ? '<button class="arrow sm" data-act="tie" data-arg="-1">◀</button>' : ''}
          <b>${(TIEBREAKERS.find((t) => t[0] === (cfg.tiebreaker || 'none')) || TIEBREAKERS[0])[1]}</b>
          ${isHost ? '<button class="arrow sm" data-act="tie" data-arg="1">▶</button>' : ''}
        </span></div>
        ${!isHost ? `<div class="row"><span class="row-l">TU FORMACIÓN</span><span class="row-v">
          <button class="arrow sm" data-act="g-form" data-arg="-1">◀</button>
          <b>${esc(cfg.awayTactics?.formation || '4-3-3')}</b>
          <button class="arrow sm" data-act="g-form" data-arg="1">▶</button>
        </span></div>` : `<div class="row"><span class="row-l">TU FORMACIÓN</span><span class="row-v">
          <button class="arrow sm" data-act="h-form" data-arg="-1">◀</button>
          <b>${esc(cfg.homeTactics?.formation || '4-3-3')}</b>
          <button class="arrow sm" data-act="h-form" data-arg="1">▶</button>
        </span></div>`}
      </div>

      <div class="foot">
        <button class="btn" data-nav data-act="leave">SALIR DE LA SALA</button>
        ${isHost ? '<button class="btn" data-nav data-act="swap">INTERCAMBIAR LADOS</button>' : ''}
        ${isHost
          ? `<button class="btn go big" data-nav data-default data-act="start">${room.guestName ? '¡INICIAR PARTIDO! ▶' : 'EMPEZAR (O ESPERAR RIVAL) ▶'}</button>`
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
      home: (d) => cycTeam('homeId', d),
      away: (d) => cycTeam('awayId', d),
      dur: (d) => net.updateConfig({ halfMinutes: cycArr(DURATIONS, cfg.halfMinutes, d) }),
      weather: (d) => net.updateConfig({ stadiumWeather: cycArr(WEATHER.map((w) => w[0]), cfg.stadiumWeather, d) }),
      turf: (d) => net.updateConfig({ turfCondition: cycArr(Object.keys(TURF_CONDITIONS), cfg.turfCondition || 'auto', d) }),
      tie: (d) => net.updateConfig({ tiebreaker: cycArr(TIEBREAKERS.map((t) => t[0]), cfg.tiebreaker || 'none', d) }),
      swap: () => net.swapSides(),
      'h-form': (d) => {
        const f = cycArr(FORMATION_NAMES, cfg.homeTactics?.formation || '4-3-3', d);
        net.updateConfig({ homeTactics: { ...(cfg.homeTactics || tacticsFromStyle(home.style)), formation: f } });
      },
      'g-form': (d) => {
        const f = cycArr(FORMATION_NAMES, cfg.awayTactics?.formation || '4-3-3', d);
        net.setGuestTactics({ ...(cfg.awayTactics || tacticsFromStyle(away.style)), formation: f });
      },
      ready: () => net.setReady(!room.guestReady),
      start: () => { g.audio.ui('ok'); net.startMatch(); },
      leave: () => { net.close(); this.multiplayer(); },
    }, () => { net.close(); this.multiplayer(); });

    this._unsubNet = net.onMessage((msg) => {
      if (['room:peer_joined', 'room:peer_left', 'room:updated'].includes(msg.type) && this.screen === 'lobby') {
        this.multiplayerLobby();
      } else if (msg.type === 'room:closed') {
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
    const st = this.state.teams || (this.state.teams = {
      home: Math.max(0, TEAMS.findIndex((t) => t.id === last.home)),
      away: Math.max(0, TEAMS.findIndex((t) => t.id === last.away)),
      side: last.side === 1 ? 1 : last.side === null ? null : 0,
      homeKit: 'home', awayKit: 'auto',
    });
    if (startMode !== 'match' && st.side === null) st.side = 0;
    if (st.home === st.away) st.away = (st.away + 1) % TEAMS.length;
    const panel = (which, idx) => {
      const t = TEAMS[idx];
      const mine = is2p ? true : st.side === (which === 'home' ? 0 : 1);
      const badge = is2p
        ? (which === 'home' ? '<b>J1</b>' : '<b class="p2-tag">J2</b>')
        : (mine ? '<b>TÚ</b>' : st.side === null ? '' : '<i>IA</i>');
      const kitSel = which === 'home' ? st.homeKit : st.awayKit;
      const kits = which === 'home' ? [['home', '1ª'], ['away', '2ª']] : [['auto', 'AUTO'], ['home', '1ª'], ['away', '2ª']];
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
    const modeTitle = startMode === 'shootout' ? 'TANDA DE PENALTIS' : startMode === 'training' ? 'ENTRENAMIENTO' : (is2p ? 'MODO 2 JUGADORES LOCAL (1v1)' : 'MATCH CENTER / PREPARTIDO');
    const redraw = () => this.teams();
    const cyc = (key, d) => {
      const other = key === 'home' ? 'away' : 'home';
      do { st[key] = (st[key] + Number(d) + TEAMS.length) % TEAMS.length; } while (st[key] === st[other]);
      redraw();
    };
    const goNext = () => {
      this.game.audio.ui('ok');
      this.state.tactics = null;
      if (startMode !== 'match') this.launch();
      else this.tactics();
    };
    this.render('teams', `
      <header class="head teams-head"><div class="teams-kicker">${modeTitle}</div><span class="head-step">${startMode === 'match' ? '01 — 03' : 'MODO DIRECTO'}</span><h1>ELIGE EQUIPOS</h1><div class="teams-status"><i></i> CONFIGURACIÓN LISTA</div></header>
      <div class="match-context"><span>${startMode === 'shootout' ? 'DUELO DESDE LOS 11 METROS' : startMode === 'training' ? 'PRÁCTICA EN EL CAMPO' : is2p ? '1 VS 1 MISMO TECLADO' : 'PARTIDO AMISTOSO'}</span><b>ESTADIO SUDAMERICANO · FÚTBOL EN VIVO</b><em>2026 / FECHA 01</em></div>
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

  pitchHTML(team, formation, customSlots = {}) {
    const baseFormation = formation === 'PERSONALIZADA' ? (this.state.tactics?.baseFormation || '4-3-3') : formation;
    const lineup = pickLineup(team.squad, baseFormation);
    const k = team.home;
    return `<div class="pitch">
      <div class="pitch-caption">
        <span>ONCE INICIAL</span>
        <b>${esc(team.name)}</b>
        <em>${esc(formation)}${formation === 'PERSONALIZADA' ? ` · BASE ${esc(baseFormation)}` : ''} · ${lineup.length} JUGADORES</em>
        <small class="pitch-edit-note">CLIC: ELIGE · CLIC EN EL CAMPO: COLOCA</small>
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
        return `<div class="tok${gk ? ' gk' : ''}${selected ? ' selected' : ''}" data-act="select-player" data-player="${esc(e.player.id)}" style="left:${x}%;top:${y}%;--c:${gk ? '#f2e94e' : k.shirt};--n:${gk ? '#1a1a1a' : k.num}">
          <b>${e.player.number}</b><span>${esc(e.player.short)}</span><em>${POS_LABEL[e.slot.role]} · ${e.player.ovr}</em></div>`;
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
      if (this._tacRet) this._tacRet();
      else this.pause();
    };
    const sel = this.state.teams;
    let team, tac;
    if (inMatch) {
      const side = g.networkMode === 'guest' ? 1 : 0;
      const tObj = g.networkMode ? g.match.teams[side] : g.match.userTeam;
      team = tObj.data;
      tac = tObj.tactics;
    } else if (cTeam) {
      team = cTeam;
      tac = this.state.tactics || (this.state.tactics = this.tacticsFor(team));
    } else {
      const side = this.state.local2p ? 0 : (sel.side === null ? 0 : sel.side);
      team = TEAMS[side === 0 ? sel.home : sel.away];
      tac = this.state.tactics || (this.state.tactics = this.tacticsFor(team));
    }
    const redraw = () => this.tactics(inMatch);
    const done = () => {
      g.save.saveTactics(team.id, tac);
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
    const setFormation = (f) => {
      if (f === 'PERSONALIZADA') {
        tac.baseFormation = tac.formation === 'PERSONALIZADA' ? (tac.baseFormation || '4-3-3') : tac.formation;
        tac.formation = f;
      } else {
        tac.formation = f;
        tac.baseFormation = null;
        tac.customSlots = {};
        if (inMatch && !g.networkMode && g.match.userTeam) g.match.userTeam.setFormation(f);
      }
      redraw();
    };
    const ment = MENTALITIES.find((m) => m.id === tac.mentality) || MENTALITIES[2];
    tac.customSlots = tac.customSlots || {};
    const outfield = pickLineup(team.squad, tac.formation === 'PERSONALIZADA' ? (tac.baseFormation || '4-3-3') : tac.formation)
      .map((e) => e.player)
      .filter((p) => p.pos !== 'GK');
    const roleHolder = (key) => outfield.find((p) => p.id === tac[key]) || outfield[outfield.length - 1] || team.squad[0];
    const cycRole = (key, d) => {
      if (!outfield.length) return;
      const curIdx = Math.max(0, outfield.findIndex((p) => p.id === roleHolder(key).id));
      tac[key] = outfield[(curIdx + Number(d) + outfield.length) % outfield.length].id;
      redraw();
    };
    this.render('tactics', `
      <header class="head"><span class="head-step">${inMatch ? 'PAUSA' : '2 / 3'}</span><h1>FORMACIÓN Y TÁCTICA</h1>
        <div class="head-team"><img src="${crestURL(team, 96)}" alt=""><b>${esc(team.name)}</b></div></header>
      <div class="tac">
        <div class="tac-forms">
          <h3>FORMACIÓN</h3>
          ${[...FORMATION_NAMES, 'PERSONALIZADA'].map((f) => `<button class="opt${f === tac.formation ? ' on' : ''}${f === 'PERSONALIZADA' ? ' custom' : ''}" data-nav data-act="form" data-arg="${f}" ${f === tac.formation ? 'data-default' : ''}>${f}</button>`).join('')}
        </div>
        ${this.pitchHTML(team, tac.formation, tac.customSlots)}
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
      </div>
      ${this.hint([['↑ ↓', 'Moverse'], ['← →', 'Ajustar'], ['ENTER', 'Elegir'], ['ESC', 'Volver']])}
    `, {
      form: (f) => setFormation(f),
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
      'select-player': (id) => { this.state.tacSelected = id; redraw(); },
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
    }, () => { this.state.tacSelected = null; if (inMatch || cTeam) leave(); else this.teams(); }, true);
  }

  // -------------------------------------------------------- Ajustes de partido
  matchSetup() {
    const g = this.game, s = g.save.settings;
    const redraw = () => this.matchSetup();
    const set = (k, v) => { g.save.setSetting(k, v); redraw(); };
    const cyc = (list, cur, d) => list[(list.indexOf(cur) + Number(d) + list.length) % list.length];
    const camIds = Object.keys(CAMERA_STYLES);
    const turfKeys = Object.keys(TURF_CONDITIONS);
    const curTurf = s.turfCondition || 'auto';
    this.render('setup', `
      <header class="head setup-head"><div class="setup-kicker">MATCH CENTER / ÚLTIMA DECISIÓN</div><span class="head-step">03 — 03</span><h1>CONFIGURA EL PARTIDO</h1><div class="setup-status"><i></i> TODO LISTO PARA SALIR</div></header>
      <div class="setup-context"><span>PARÁMETROS DE ENCUENTRO</span><b>ELIGE EL NIVEL DE RETO Y EL AMBIENTE DEL ESTADIO</b><em>FC SUDAMERICAN1 / 2026</em></div>
      <div class="setup">
        <div class="diffs">
          ${DIFFICULTY_ORDER.map((id, i) => {
            const d = DIFFICULTIES[id];
            return `<button class="diff${id === s.difficulty ? ' on' : ''}" data-nav data-act="diff" data-arg="${id}" ${id === s.difficulty ? 'data-default' : ''}>
              <span class="diff-n">${'●'.repeat(i + 1)}${'○'.repeat(Math.max(0, DIFFICULTY_ORDER.length - i - 1))}</span><b>${d.name}</b><span>${d.desc}</span></button>`;
          }).join('')}
        </div>
        <div class="opts">
          <div class="row" data-nav data-adj="dur"><span class="row-l">DURACIÓN</span><span class="row-v"><button class="arrow sm" data-act="dur" data-arg="-1">◀</button><b>${s.halfMinutes} MIN POR PARTE</b><button class="arrow sm" data-act="dur" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="weather"><span class="row-l">ESTADIO / CLIMA</span><span class="row-v"><button class="arrow sm" data-act="weather" data-arg="-1">◀</button><b>${(WEATHER.find((w) => w[0] === (s.stadiumWeather || (s.night ? 'noche' : 'soleado'))) || WEATHER[2])[1]}</b><button class="arrow sm" data-act="weather" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="turf"><span class="row-l">ESTADO DEL CÉSPED</span><span class="row-v"><button class="arrow sm" data-act="turf" data-arg="-1">◀</button><b>${(TURF_CONDITIONS[curTurf] || TURF_CONDITIONS.auto).name}</b><button class="arrow sm" data-act="turf" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="tie"><span class="row-l">DESEMPATE</span><span class="row-v"><button class="arrow sm" data-act="tie" data-arg="-1">◀</button><b>${(TIEBREAKERS.find((t) => t[0] === (s.tiebreaker || 'none')) || TIEBREAKERS[0])[1]}</b><button class="arrow sm" data-act="tie" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="cam"><span class="row-l">CÁMARA</span><span class="row-v"><button class="arrow sm" data-act="cam" data-arg="-1">◀</button><b>${CAMERA_STYLES[s.camera] ? CAMERA_STYLES[s.camera].name : 'RETRANSMISIÓN'}</b><button class="arrow sm" data-act="cam" data-arg="1">▶</button></span></div>
          <button class="btn go big" data-nav data-act="play">¡AL CAMPO! ▶</button>
        </div>
      </div>
      ${this.hint([['↑ ↓', 'Moverse'], ['← →', 'Cambiar'], ['ENTER', 'Elegir'], ['ESC', 'Volver']])}
    `, {
      diff: (id) => set('difficulty', id),
      dur: (d) => set('halfMinutes', cyc(DURATIONS, s.halfMinutes, d)),
      night: () => set('night', !s.night),
      weather: (d) => set('stadiumWeather', cyc(WEATHER.map((w) => w[0]), s.stadiumWeather || (s.night ? 'noche' : 'soleado'), d)),
      turf: (d) => set('turfCondition', cyc(turfKeys, curTurf, d)),
      tie: (d) => set('tiebreaker', cyc(TIEBREAKERS.map((t) => t[0]), s.tiebreaker || 'none', d)),
      cam: (d) => set('camera', cyc(camIds, s.camera, d)),
      play: () => { g.audio.ui('ok'); this.launch(); },
    }, () => this.tactics(), true);
  }

  launch() {
    const g = this.game, sel = this.state.teams, s = g.save.settings;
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
      startMode,
      userSide: is2p ? 0 : sel.side, night: s.night,
      local2p: is2p,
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
    const fps = Number(s.fps) === 30 ? 30 : 60;
    const camIds = Object.keys(CAMERA_STYLES);
    const touchIds = TOUCH_OPTS.map((x) => x[0]);
    const repIds = REPLAY_SPEEDS.map((x) => x[0]);
    const acts = {
      back,
      controls: () => this.controls(() => this.settings()),
      fs: () => g.toggleFullscreen(),
      q: (d) => { g.save.setSetting('quality', QUALITIES[(qi + Number(d) + 3) % 3][0]); g.applySettings(); redraw(); },
      fps: (d) => { g.save.setSetting('fps', fps === 60 && Number(d) > 0 ? 30 : fps === 30 && Number(d) < 0 ? 60 : fps === 30 ? 60 : 30); g.applySettings(); redraw(); },
      cam: (d) => { g.save.setSetting('camera', camIds[(camIds.indexOf(s.camera) + Number(d) + camIds.length) % camIds.length]); g.applySettings(); redraw(); },
      touch: (d) => { const cur = s.touchControls || 'auto'; g.save.setSetting('touchControls', touchIds[(touchIds.indexOf(cur) + Number(d) + touchIds.length) % touchIds.length]); redraw(); },
      repSpd: (d) => { const cur = Number(s.replaySpeed) || 0.75; const i = Math.max(0, repIds.indexOf(cur)); g.save.setSetting('replaySpeed', repIds[(i + Number(d) + repIds.length) % repIds.length]); g.applySettings(); redraw(); },
    };
    for (const k of ['master', 'music', 'sfx', 'crowd']) {
      acts[`v:${k}`] = (d) => { g.save.setSetting(k, clamp(Math.round((s[k] + Number(d) * 0.1) * 10) / 10, 0, 1)); g.applySettings(); g.audio.ui('move'); redraw(); };
    }
    acts['t:radar'] = () => { g.save.setSetting('radar', !s.radar); g.applySettings(); redraw(); };
    const touchLbl = (TOUCH_OPTS.find((x) => x[0] === (s.touchControls || 'auto')) || TOUCH_OPTS[0])[1];
    const repLbl = (REPLAY_SPEEDS.find((x) => x[0] === (Number(s.replaySpeed) || 0.75)) || REPLAY_SPEEDS[1])[1];
    this.render('settings', `
      <header class="head"><h1>AJUSTES</h1></header>
      <div class="cols">
        <div class="col">
          <h3>SONIDO</h3>
          ${vol('master', 'VOLUMEN GENERAL')}${vol('music', 'MÚSICA')}${vol('sfx', 'EFECTOS')}${vol('crowd', 'PÚBLICO')}
          <p class="mute sm">Ambiente del estadio, efectos de golpeo y música original sin relatores.</p>
        </div>
        <div class="col">
          <h3>IMAGEN Y CONTROLES</h3>
          <div class="row" data-nav data-adj="q"><span class="row-l">CALIDAD GRÁFICA</span><span class="row-v"><button class="arrow sm" data-act="q" data-arg="-1">◀</button><b>${QUALITIES[qi][1]}</b><button class="arrow sm" data-act="q" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="fps"><span class="row-l">FRECUENCIA DE IMAGEN</span><span class="row-v"><button class="arrow sm" data-act="fps" data-arg="-1">◀</button><b>${fps} FPS</b><button class="arrow sm" data-act="fps" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="cam"><span class="row-l">CÁMARA</span><span class="row-v"><button class="arrow sm" data-act="cam" data-arg="-1">◀</button><b>${CAMERA_STYLES[s.camera] ? CAMERA_STYLES[s.camera].name : 'RETRANSMISIÓN'}</b><button class="arrow sm" data-act="cam" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="repSpd"><span class="row-l">VELOCIDAD REPETICIÓN</span><span class="row-v"><button class="arrow sm" data-act="repSpd" data-arg="-1">◀</button><b>${repLbl}</b><button class="arrow sm" data-act="repSpd" data-arg="1">▶</button></span></div>
          <div class="row" data-nav data-adj="touch"><span class="row-l">BOTONES TÁCTILES</span><span class="row-v"><button class="arrow sm" data-act="touch" data-arg="-1">◀</button><b>${touchLbl}</b><button class="arrow sm" data-act="touch" data-arg="1">▶</button></span></div>
          ${toggle('radar', 'RADAR')}
          <p class="mute sm">Compatible también con mando USB/Bluetooth (Gamepad API).</p>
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
      const lbl = capturing ? 'PULSA BOTÓN…' : gamepadButtonLabel(curBtn, padStyle);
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
      <p class="pad-status ${padConnected ? 'on' : ''}">${padConnected ? `MANDO DETECTADO: ${esc(padConnected)}` : 'Sin mando conectado ahora mismo · Usa ◀ ▶ para editar cualquier botón o conecta un mando y pulsa el botón a asignar.'}</p>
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
            <tr><td><kbd>${padStyle === 'ps' ? 'L1' : 'LB'} + TIRO</kbd></td><td>Vaselina (por encima del portero)</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'R1' : 'RB'} + TIRO</kbd></td><td>Tiro colocado con rosca</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L2' : 'LT'} + TIRO</kbd></td><td>Trivela / Disparo exterior</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L1+R1' : 'LB+RB'} + TIRO</kbd></td><td>Disparo potente / Folha seca</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L1' : 'LB'} + PASE</kbd></td><td>Pared 1-2 con desmarque</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'R1' : 'RB'} + PASE</kbd></td><td>Pase raso tenso</td></tr>
            <tr><td><kbd>${padStyle === 'ps' ? 'L1' : 'LB'} + HUECO</kbd></td><td>Pase al hueco bombeado</td></tr>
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
        ? `Pulsa ahora un botón en tu mando para asignarlo · ESC para cancelar.`
        : `Esquema activo: ${esc(preset.desc)}. Modifica cualquier botón pulsándolo (con mando conectado) o usando las flechas ◀ ▶.`}</p>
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
          <tr><td><kbd>R</kbd></td><td>Saque largo / centro (mantener = más lejos)</td></tr>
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
        inp.captureNextGamepadButton((btnIdx) => {
          inp.rebindGamepad(action, btnIdx);
          g.save.setSetting('gamepadControls', { ...inp.gamepadBindings });
          this.rebindingPad = null;
          g.audio.ui('ok');
          this.controls(onBack);
        });
        this.controls(onBack);
      },
      padStep: (arg) => {
        const [action, dirStr] = String(arg || '').split(':');
        const dir = Number(dirStr) || 1;
        if (!action) return;
        const maxBtn = dpadMove ? 11 : 15;
        const cur = padMap[action];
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
    const subsLeft = myTeam ? Math.max(0, (myTeam.maxSubs || 5) - (myTeam.subsUsed || 0)) : 0;
    this.render('pause', `
      <div class="pause">
        <div class="pause-score">${this.scoreLine(m)}</div>
        <h1>PAUSA</h1>
        ${isOnline ? '<p class="mute sm">En modo online el partido continúa en directo mientras ajustas opciones.</p>' : ''}
        <nav class="menu compact">
          <button class="mi" data-nav data-act="resume" data-default><span class="mi-t">REANUDAR</span></button>
          ${user ? '<button class="mi" data-nav data-act="tactics"><span class="mi-t">FORMACIÓN Y TÁCTICA</span></button>' : ''}
          ${(myTeam && !m.training) ? `<button class="mi" data-nav data-act="subs"><span class="mi-t">SUSTITUCIONES (${subsLeft} RESTANTES)</span></button>` : ''}
          <button class="mi" data-nav data-act="replay"><span class="mi-t">VER ÚLTIMA REPETICIÓN</span></button>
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
    const left = Math.max(0, (team.maxSubs || 5) - (team.subsUsed || 0));
    const selOut = this.state.subOut || null;
    this.render('subs', `
      <header class="head"><span class="head-step">CAMBIOS</span><h1>SUSTITUCIONES (${left} RESTANTES)</h1>
        <div class="head-team"><img src="${crestURL(team.data, 96)}" alt=""><b>${esc(team.name)}</b></div></header>
      <p class="mute sm">${selOut ? 'Elige ahora el jugador del banquillo que entrará al campo.' : 'Selecciona primero un jugador del campo para sustituirlo.'}</p>
      <div class="subs-grid">
        <div class="subs-col">
          <h3>EN EL CAMPO</h3>
          ${team.players.map((p) => {
            const stam = Math.round(p.stamina * 100);
            const badges = `${p.yellow ? ' 🟨' : ''}${p.crampT > 0 ? ' · CALAMBRE' : ''}`;
            return `<button class="sub-row${selOut === p.data.id ? ' on' : ''}" data-nav data-act="pickOut" data-arg="${esc(p.data.id)}">
              <b>#${p.data.number} ${esc(p.data.short)}</b>
              <span>${POS_LABEL[p.role] || p.role} · ${p.data.ovr}${badges}</span>
              <em class="${stam < 35 ? 'low' : ''}">${stam}%</em>
            </button>`;
          }).join('')}
        </div>
        <div class="subs-col">
          <h3>BANQUILLO (${team.bench.length})</h3>
          ${team.bench.length ? team.bench.map((b) => `<button class="sub-row" data-nav data-act="pickIn" data-arg="${esc(b.id)}" ${!selOut || left <= 0 ? 'disabled' : ''}>
            <b>#${b.number} ${esc(b.short)}</b>
            <span>${POS_LABEL[b.pos] || b.pos} · ${b.ovr} MED</span>
            <em>100%</em>
          </button>`).join('') : '<p class="mute sm">No quedan jugadores en el banquillo.</p>'}
        </div>
      </div>
      <div class="foot"><button class="btn go" data-nav data-default data-act="back">VOLVER</button></div>
    `, {
      pickOut: (id) => { this.state.subOut = id; this.subs(onBack); },
      pickIn: (id) => {
        if (!selOut || left <= 0) return;
        g.substitute(mySide, selOut, id);
        this.state.subOut = null;
        this.subs(onBack);
      },
      back: () => { this.state.subOut = null; onBack(); },
    }, () => { this.state.subOut = null; onBack(); });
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

  scorers(m) {
    const side = (t) => m.scorers.filter((s) => s.team === t).map((s) => `<span>${esc(s.scorer.data.short)} ${s.minute}'${s.own ? ' (p.p.)' : ''}</span>`).join('');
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
    const so = m.shootout;
    const soWin = m.shootoutWinner;
    let verdict = 'FINAL DEL PARTIDO';
    if (soWin) {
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

    const mvp = isOnline ? g.onlineMvp : (m.manOfTheMatch ? m.manOfTheMatch() : null);
    const mvpHtml = mvp
      ? `<div class="mvp-card"><span>FIGURA DEL PARTIDO</span><b>#${mvp.number} ${esc(mvp.name)}</b><em>${esc(mvp.team)} · ${mvp.ovr} MED${mvp.goals ? ` · ${mvp.goals} ${mvp.goals === 1 ? 'GOL' : 'GOLES'}` : ''}</em></div>`
      : '';
    const soHtml = so ? `<div class="mp-notice">Tanda de penaltis: ${esc(h.short)} ${so.score[0]} - ${so.score[1]} ${esc(a.short)}</div>` : '';
    const isCup = !!(g.lastCfg && g.lastCfg.tournament);
    const isCareer = !!(g.lastCfg && g.lastCfg.career);

    this.render('full', `
      <div class="report">
        <div class="report-tag">${isCareer ? 'MODO CARRERA' : isCup ? 'COPA SUDAMERICANA' : 'FINAL DEL PARTIDO'}</div>
        <h1 class="verdict">${esc(verdict)}</h1>
        <div class="pause-score big">${this.scoreLine(m)}</div>
        ${soHtml}
        ${this.scorers(m)}
        ${mvpHtml}
        ${this.statsTable(m)}
        <div class="report-btns">
          ${isCareer ? '<button class="btn go big" data-nav data-default data-act="careerHub">VOLVER AL MODO CARRERA ▶</button>' : ''}
          ${isCup ? '<button class="btn go big" data-nav data-default data-act="cup">VER CUADRO DE COPA ▶</button>' : ''}
          ${(!isCup && !isCareer && (!isOnline || isHost)) ? '<button class="btn" data-nav data-act="again">REVANCHA</button>' : ''}
          ${isHost ? '<button class="btn" data-nav data-act="lobby">VOLVER A LA SALA</button>' : ''}
          <button class="btn ${(isCup || isCareer) ? '' : 'go'}" data-nav ${(isCup || isCareer) ? '' : 'data-default'} data-act="menu">VOLVER AL MENÚ</button>
        </div>
      </div>
    `, {
      careerHub: () => { g.cleanupMatchOnly(); g.mode = 'menu'; g.buildMenuScene(); this.careerHub(); },
      cup: () => { g.cleanupMatchOnly(); g.mode = 'menu'; g.buildMenuScene(); this.cup(); },
      again: () => g.restartMatch(),
      lobby: () => g.network.returnToLobby(),
      menu: () => g.quitToMenu(),
    });
  }

  attrsHTML(p) {
    return ATTR_KEYS.map((k) => `<span>${ATTR_LABELS[k]} <b>${p.attrs[k]}</b></span>`).join('');
  }
}
