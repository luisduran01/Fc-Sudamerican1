// Interfaz durante el partido: marcador, reloj, jugador seleccionado, barra de
// potencia (con zona dorada), impulsos, radar, repetición, penaltis y táctil.

import { PITCH, FUTSAL_PITCH } from '../core/Config.js';
import { crestURL } from '../render/Crests.js';
import { POS_LABEL } from '../data/TeamsData.js';
import { SCOREBOARD_CREST_SVG, EVENT_ICON_SVGS, HUD_BROADCAST_SVGS } from '../render/FreeAssets.js';

const { HL, HW } = PITCH;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const SET_PIECE_HELP = {
  KICKOFF: 'ESPACIO: sacar de centro',
  THROW_IN: 'ESPACIO: saque corto · R: saque largo · WASD: apuntar',
  GOAL_KICK: 'ESPACIO: en corto · R: en largo · WASD: apuntar',
  CORNER: 'R: centro raso (1.er palo → penalti → 2.º palo) · Q+R: cerrado · R×2: tenso · ESPACIO: corto',
  FREE_KICK: 'E: tiro bajo · Q+E: efecto · G: potente · B: exterior · R: centro raso · ESPACIO: corto · WASD: apuntar',
  PENALTY: 'A / D (←/→): lado · W / S (↑/↓): altura baja · E: disparar · C+E: colocado · F: disparo bajo',
  SHOOTOUT: 'A / D (←/→): lado · W / S (↑/↓): altura baja · E: disparar / estirarse (portero) · F: disparo bajo',
};

const QUICK_HELP = 'WASD mover · SHIFT×2 autopase · ESPACIO pase raso · R pase largo raso · E tiro bajo · J saltar · G potente · B trivela · X/Z regates · 5 táctica · TAB cámara';
const QUICK_HELP_2P = 'J1: WASD + ESPACIO pase · E tiro · R centro · J saltar · Q cambiar | J2: FLECHAS + K pase · L tiro · I centro · N saltar · U cambiar';

export const ONLINE_EMOTES = ['¡Buen gol!', '¡Casi!', '¡Parada!', '¡Buen partido!'];

export class HUD {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="sb">
        <div class="sb-brand">${SCOREBOARD_CREST_SVG}<span>EN VIVO</span></div>
        <div class="sb-team h"><i class="sb-accent"></i><img class="sb-crest" alt=""><span class="sb-name"></span></div>
        <div class="sb-score"><b class="sb-h">0</b><i>-</i><b class="sb-a">0</b></div>
        <div class="sb-team a"><span class="sb-name"></span><img class="sb-crest" alt=""><i class="sb-accent"></i></div>
        <div class="sb-clock"><span class="sb-time">00:00</span><em class="sb-added" hidden></em><em class="sb-half">1ª</em></div>
      </div>
      <div class="fs-fouls" hidden><span class="fs-f-h">0/5</span><i>FALTAS</i><span class="fs-f-a">0/5</span></div>
      <div class="epic-badge" hidden></div>
      <div class="event-pill" hidden></div>
      <div class="slowmo-pill" hidden></div>
      <div class="mom-bar" hidden><span class="mom-h"></span><i class="mom-fill"></i><span class="mom-a"></span></div>
      <div class="net-pill" hidden><i></i><span>ONLINE</span></div>
      <div class="tac-pill" hidden></div>
      <div class="shot-pill" hidden></div>
      <div class="combo-pill" hidden></div>
      <div class="pu-pill" hidden></div>
      <div class="target-pill" hidden></div>
      <div class="var-pill" hidden></div>
      <div class="alt-pill" hidden></div>
      <div class="lock-pill" hidden></div>
      <div class="fps-pill" hidden>60 FPS</div>
      <button type="button" class="ult-pill" data-ult hidden><i class="ult-bar"></i><span class="ult-txt">⚡ LEYENDA 0%</span></button>
      <div class="dt-bar" hidden>
        <button type="button" class="dt-cheer" data-coach="cheer">📣 M: ALENTAR</button>
        <button type="button" class="dt-press" data-coach="press">⚡ PRESIÓN</button>
      </div>
      <div class="ng-bar" hidden>
        <button type="button" class="ng-mode" data-ng-mode hidden></button>
        <button type="button" class="ng-sa" data-ng-sa hidden></button>
        <button type="button" class="f16-trainer" data-f16-trainer hidden></button>
      </div>
      <div class="ticker" hidden><b>🎙️ EN VIVO</b><span></span></div>
      <div class="so-track" hidden>
        <div class="so-head"><b>${HUD_BROADCAST_SVGS.shootout}TANDA DE PENALTIS</b><span class="so-who"></span></div>
        <div class="so-rows">
          <div class="so-row h"><span class="so-n"></span><div class="so-dots"></div><b class="so-sc">0</b></div>
          <div class="so-row a"><span class="so-n"></span><div class="so-dots"></div><b class="so-sc">0</b></div>
        </div>
      </div>
      <div class="train-pill" hidden>
        <span class="tr-stat">TIROS 0 · GOLES 0</span>
        <div class="tr-btns">
          <button type="button" data-train="open">ATAQUE</button>
          <button type="button" data-train="freekick">FALTA</button>
          <button type="button" data-train="penalty">PENALTI</button>
          <button type="button" data-train="reset">N: REPETIR</button>
        </div>
      </div>
      <div class="banner" hidden><div class="banner-in"><i class="banner-ico"></i><b></b><span></span></div></div>
      <div class="goal" hidden>
        <div class="goal-word">¡GOL!</div>
        <div class="goal-who"></div>
        <div class="celeb-pick">
          <button type="button" data-celeb="0">1 DESLIZ.</button>
          <button type="button" data-celeb="1">2 SIUUU</button>
          <button type="button" data-celeb="2">3 AVIÓN</button>
          <button type="button" data-celeb="3">4 VOLTERETA</button>
          <button type="button" data-celeb="4">5 SAMBA</button>
          <button type="button" data-celeb="5">6 GRADA</button>
        </div>
      </div>
      <div class="replay" hidden>
        <b>${HUD_BROADCAST_SVGS.replay}REPETICIÓN</b>
        <em class="rep-meta"></em>
        <div class="rep-btns">
          <button type="button" data-rep="angle">C: ÁNGULO</button>
          <button type="button" data-rep="speed">F: VELOCIDAD</button>
          <button type="button" data-rep="skip">ESPACIO: SALTAR</button>
        </div>
      </div>
      <div class="me" hidden>
        <div class="me-num"></div>
        <div class="me-info"><b class="me-name"></b><span class="me-pos"></span>
          <div class="me-bars"><div class="me-st"><i></i></div></div></div>
        <div class="me-rate tier-mid"><span class="me-rate-l">NOTA</span><b class="me-rate-v">6.0</b><span class="me-rate-d" hidden></span></div>
      </div>
      <div class="me me-p2" hidden>
        <div class="me-num"></div>
        <div class="me-info"><b class="me-name"></b><span class="me-pos"></span>
          <div class="me-bars"><div class="me-st"><i></i></div></div></div>
        <div class="me-rate tier-mid"><span class="me-rate-l">NOTA</span><b class="me-rate-v">6.0</b><span class="me-rate-d" hidden></span></div>
      </div>
      <div class="power" hidden><span class="power-l"></span><div class="power-b"><u class="power-sweet"></u><i></i></div></div>
      <div class="power power-p2" hidden><span class="power-l"></span><div class="power-b"><u class="power-sweet"></u><i></i></div></div>
      <div class="emotes" hidden>${ONLINE_EMOTES.map((t, i) => `<button type="button" data-emote="${i}">${t}</button>`).join('')}</div>
      <div class="emote-pops"></div>
      <div class="help" hidden></div>
      <canvas class="radar" width="260" height="170" hidden></canvas>
      <div class="cards"></div>
      <div class="touch-pad" hidden>
        <button type="button" class="tb-pau-top" data-act="pause" aria-label="Pausa">❚❚</button>
        <div class="touch-stick-zone">
          <div class="touch-stick"><div class="touch-knob"></div></div>
        </div>
        <div class="touch-btns">
          <button type="button" class="tb-skill" data-act="skill">REGATE</button>
          <button type="button" class="tb-thru" data-act="through">HUECO</button>
          <button type="button" class="tb-lob" data-act="lob">CENTRO</button>
          <button type="button" class="tb-sw" data-act="switch">CAMBIAR</button>
          <button type="button" class="tb-spr" data-act="sprint">SPRINT</button>
          <button type="button" class="tb-pass" data-act="pass">PASAR</button>
          <button type="button" class="tb-shoot" data-act="shoot">TIRAR</button>
        </div>
      </div>
    `;
    const q = (s) => root.querySelector(s);
    this.el = {
      crestH: q('.sb-team.h .sb-crest'), crestA: q('.sb-team.a .sb-crest'),
      nameH: q('.sb-team.h .sb-name'), nameA: q('.sb-team.a .sb-name'),
      scoreH: q('.sb-h'), scoreA: q('.sb-a'), time: q('.sb-time'), added: q('.sb-added'), half: q('.sb-half'),
      sbBrandTxt: q('.sb-brand span'),
      fsFouls: q('.fs-fouls'), fsFH: q('.fs-f-h'), fsFA: q('.fs-f-a'),
      momBar: q('.mom-bar'), momFill: q('.mom-fill'),
      netPill: q('.net-pill'), netText: q('.net-pill span'),
      tacPill: q('.tac-pill'), shotPill: q('.shot-pill'),
      epicBadge: q('.epic-badge'), eventPill: q('.event-pill'), slowmoPill: q('.slowmo-pill'),
      comboPill: q('.combo-pill'), puPill: q('.pu-pill'), targetPill: q('.target-pill'),
      varPill: q('.var-pill'), altPill: q('.alt-pill'), lockPill: q('.lock-pill'), fpsPill: q('.fps-pill'),
      ultPill: q('.ult-pill'), ultBar: q('.ult-bar'), ultTxt: q('.ult-txt'),
      dtBar: q('.dt-bar'), dtCheer: q('.dt-cheer'), dtPress: q('.dt-press'),
      ngBar: q('.ng-bar'), ngMode: q('.ng-mode'), ngSa: q('.ng-sa'),
      f16Trainer: q('.f16-trainer'),
      ticker: q('.ticker'), tickerTxt: q('.ticker span'),
      soTrack: q('.so-track'), soWho: q('.so-who'),
      soNameH: q('.so-row.h .so-n'), soDotsH: q('.so-row.h .so-dots'), soScH: q('.so-row.h .so-sc'),
      soNameA: q('.so-row.a .so-n'), soDotsA: q('.so-row.a .so-dots'), soScA: q('.so-row.a .so-sc'),
      trainPill: q('.train-pill'), trainStat: q('.tr-stat'),
      banner: q('.banner'), bannerIco: q('.banner-ico'), bannerT: q('.banner b'), bannerS: q('.banner span'),
      goal: q('.goal'), goalWho: q('.goal-who'), celebPick: q('.celeb-pick'),
      replay: q('.replay'), repMeta: q('.rep-meta'),
      me: q('.me:not(.me-p2)'), meNum: q('.me:not(.me-p2) .me-num'), meName: q('.me:not(.me-p2) .me-name'), mePos: q('.me:not(.me-p2) .me-pos'), meSt: q('.me:not(.me-p2) .me-st i'),
      meRate: q('.me:not(.me-p2) .me-rate'), meRateV: q('.me:not(.me-p2) .me-rate-v'), meRateD: q('.me:not(.me-p2) .me-rate-d'),
      me2: q('.me-p2'), me2Num: q('.me-p2 .me-num'), me2Name: q('.me-p2 .me-name'), me2Pos: q('.me-p2 .me-pos'), me2St: q('.me-p2 .me-st i'),
      me2Rate: q('.me-p2 .me-rate'), me2RateV: q('.me-p2 .me-rate-v'), me2RateD: q('.me-p2 .me-rate-d'),
      power: q('.power:not(.power-p2)'), powerB: q('.power:not(.power-p2) .power-b i'), powerL: q('.power:not(.power-p2) .power-l'), powerSweet: q('.power:not(.power-p2) .power-sweet'),
      power2: q('.power-p2'), power2B: q('.power-p2 .power-b i'), power2L: q('.power-p2 .power-l'), power2Sweet: q('.power-p2 .power-sweet'),
      emotes: q('.emotes'), emotePops: q('.emote-pops'),
      help: q('.help'), radar: q('.radar'), cards: q('.cards'), sb: q('.sb'),
      touchPad: q('.touch-pad'),
      touchStickZone: q('.touch-stick-zone'),
      touchStick: q('.touch-stick'),
      touchKnob: q('.touch-knob'),
      tbPass: q('.tb-pass'), tbShoot: q('.tb-shoot'),
      tbLob: q('.tb-lob'), tbThru: q('.tb-thru'),
      tbSw: q('.tb-sw'), tbSpr: q('.tb-spr'), tbSkill: q('.tb-skill'),
    };
    this.rctx = this.el.radar.getContext('2d');
    this.radarBg = null;
    this.bannerT = 0;
    this.goalT = 0;
    this.toastT = 0;
    this.shotT = 0;
    this.tickerT = 0;
    this.last = {};
    this.showRadar = true;
    this.showTrainer = true;
    this._ratePopT = 0;
    this._rate2PopT = 0;
    this._handlers = {};
    this._bound = false;
  }

  updateRatingBadge(player, box, valEl, deltaEl, key, dt) {
    if (!box || !valEl || !player) return;
    const raw = Number.isFinite(player.matchRating) ? player.matchRating : 6.0;
    const valStr = raw.toFixed(1);
    const tier = raw >= 8.0 ? 'tier-gold' : raw >= 7.0 ? 'tier-good' : raw >= 6.0 ? 'tier-mid' : raw >= 5.0 ? 'tier-warn' : 'tier-bad';
    if (this.last[key + 'v'] !== valStr) {
      this.last[key + 'v'] = valStr;
      valEl.textContent = valStr;
    }
    if (this.last[key + 't'] !== tier) {
      this.last[key + 't'] = tier;
      box.className = `me-rate ${tier}`;
    }
    const seq = player.ratingSeq || 0;
    const prevP = this.last[key + 'p'];
    if (prevP !== player) {
      this.last[key + 'p'] = player;
      this.last[key + 's'] = seq;
      if (deltaEl) deltaEl.hidden = true;
      this[key === 'r1' ? '_ratePopT' : '_rate2PopT'] = 0;
      return;
    }
    const popField = key === 'r1' ? '_ratePopT' : '_rate2PopT';
    if (seq !== this.last[key + 's']) {
      this.last[key + 's'] = seq;
      const d = Number(player.lastRatingDelta || 0);
      if (deltaEl && d !== 0) {
        const sign = d > 0 ? '+' : '';
        const dTxt = `${sign}${d.toFixed(1)}`;
        const reason = player.lastRatingReason ? ` ${player.lastRatingReason}` : '';
        deltaEl.textContent = `${dTxt}${reason}`;
        deltaEl.className = `me-rate-d ${d > 0 ? 'up' : 'down'}`;
        deltaEl.hidden = false;
        this[popField] = 2.6;
        box.classList.remove('bump-up', 'bump-down');
        void box.offsetWidth;
        box.classList.add(d > 0 ? 'bump-up' : 'bump-down');
      }
    } else if (this[popField] > 0) {
      this[popField] = Math.max(0, this[popField] - dt);
      if (this[popField] === 0 && deltaEl) {
        deltaEl.hidden = true;
        box.classList.remove('bump-up', 'bump-down');
      }
    }
  }

  bindControls(handlers) {
    this._handlers = handlers || {};
    if (this._bound) return;
    this._bound = true;

    this.root.addEventListener('click', (e) => {
      const em = e.target.closest('[data-emote]');
      if (em && this._handlers.onEmote) { this._handlers.onEmote(Number(em.dataset.emote)); return; }
      const rp = e.target.closest('[data-rep]');
      if (rp) {
        const k = rp.dataset.rep;
        if (k === 'angle' && this._handlers.onReplayAngle) this._handlers.onReplayAngle();
        else if (k === 'speed' && this._handlers.onReplaySpeed) this._handlers.onReplaySpeed();
        else if (k === 'skip' && this._handlers.onReplaySkip) this._handlers.onReplaySkip();
        return;
      }
      const cel = e.target.closest('[data-celeb]');
      if (cel && this._handlers.onCelebPick) {
        this._handlers.onCelebPick(Number(cel.dataset.celeb));
        return;
      }
      const ult = e.target.closest('[data-ult]');
      if (ult && this._handlers.onUltimate) {
        this._handlers.onUltimate();
        return;
      }
      const coach = e.target.closest('[data-coach]');
      if (coach && this._handlers.onCoach) {
        this._handlers.onCoach(coach.dataset.coach);
        return;
      }
      const ngm = e.target.closest('[data-ng-mode]');
      if (ngm && this._lastMatch && this._lastMatch.setGameplayMode) {
        this._lastMatch.setGameplayMode();
        this.last.ngMode = '';
        this.last.f16Txt = '';
        return;
      }
      const ngsa = e.target.closest('[data-ng-sa]');
      if (ngsa && this._lastMatch && this._lastMatch.toggleSmartAssist) {
        this._lastMatch.toggleSmartAssist();
        this.last.ngSa = '';
        return;
      }
      const f16 = e.target.closest('[data-f16-trainer]');
      if (f16) {
        this.showTrainer = !this.showTrainer;
        this.last.f16Txt = '';
        return;
      }
      const tr = e.target.closest('[data-train]');
      if (tr && this._handlers.onTrainingDrill) {
        this._handlers.onTrainingDrill(tr.dataset.train);
      }
    });

    // Controles táctiles mejorados (stick flotante, zona muerta, háptica y limpieza segura)
    const haptic = (ms = 8) => {
      try { if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(ms); } catch {}
    };
    let stickPtr = null;
    let stickOriginX = 0;
    let stickOriginY = 0;
    const stickZone = this.el.touchStickZone;
    const stick = this.el.touchStick;
    const knob = this.el.touchKnob;
    const btnMap = new Map();

    const updateStick = (e) => {
      const rect = stick.getBoundingClientRect();
      const maxR = Math.max(30, rect.width * 0.44);
      let dx = e.clientX - stickOriginX;
      let dy = e.clientY - stickOriginY;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const norm = Math.min(1, dist / maxR);
      const deadzone = 0.12;
      if (norm <= deadzone) {
        stick.classList.remove('is-sprint');
        if (this._handlers.input) this._handlers.input.setTouchMove(0, 0);
      } else {
        const scaled = (norm - deadzone) / (1 - deadzone);
        const ux = dist > 0 ? dx / dist : 0;
        const uy = dist > 0 ? dy / dist : 0;
        stick.classList.toggle('is-sprint', norm > 0.88);
        if (this._handlers.input) this._handlers.input.setTouchMove(ux * scaled, uy * scaled);
      }
    };
    const resetStick = () => {
      stickPtr = null;
      stick.classList.remove('active', 'is-sprint');
      stick.style.left = '';
      stick.style.top = '';
      stick.style.bottom = '';
      knob.style.transform = 'translate(0px, 0px)';
      if (this._handlers.input) this._handlers.input.setTouchMove(0, 0);
    };
    const resetAllTouch = () => {
      resetStick();
      for (const info of btnMap.values()) {
        if (info.el) info.el.classList.remove('on');
        if (this._handlers.input && info.act) this._handlers.input.setTouchAction(info.act, false);
      }
      btnMap.clear();
    };
    this._resetTouch = resetAllTouch;

    stickZone.addEventListener('pointerdown', (e) => {
      if (stickPtr !== null) return;
      e.preventDefault();
      stickPtr = e.pointerId;
      if (stickZone.setPointerCapture) {
        try { stickZone.setPointerCapture(e.pointerId); } catch {}
      }
      const zRect = stickZone.getBoundingClientRect();
      const sRect = stick.getBoundingClientRect();
      const half = sRect.width / 2 || 48;
      const cx = Math.max(half + 6, Math.min(zRect.width - half - 6, e.clientX - zRect.left));
      const cy = Math.max(half + 6, Math.min(zRect.height - half - 6, e.clientY - zRect.top));
      stick.style.left = `${cx - half}px`;
      stick.style.top = `${cy - half}px`;
      stick.style.bottom = 'auto';
      stick.classList.add('active');
      stickOriginX = zRect.left + cx;
      stickOriginY = zRect.top + cy;
      haptic(6);
      updateStick(e);
    });
    stickZone.addEventListener('pointermove', (e) => { if (e.pointerId === stickPtr) updateStick(e); });
    const endStick = (e) => { if (e.pointerId === stickPtr) resetStick(); };
    stickZone.addEventListener('pointerup', endStick);
    stickZone.addEventListener('pointercancel', endStick);
    stickZone.addEventListener('lostpointercapture', endStick);

    this.el.touchPad.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || !this._handlers.input) return;
      e.preventDefault();
      if (b.setPointerCapture) {
        try { b.setPointerCapture(e.pointerId); } catch {}
      }
      const act = b.dataset.act;
      btnMap.set(e.pointerId, { el: b, act });
      b.classList.add('on');
      haptic(act === 'shoot' ? 14 : act === 'pause' ? 10 : 8);
      this._handlers.input.setTouchAction(act, true);
    });
    const relBtn = (e) => {
      const info = btnMap.get(e.pointerId);
      if (!info) return;
      btnMap.delete(e.pointerId);
      if (info.el) info.el.classList.remove('on');
      if (this._handlers.input) this._handlers.input.setTouchAction(info.act, false);
    };
    this.el.touchPad.addEventListener('pointerup', relBtn);
    this.el.touchPad.addEventListener('pointercancel', relBtn);
    this.el.touchPad.addEventListener('lostpointercapture', relBtn);
    if (typeof window !== 'undefined') window.addEventListener('blur', resetAllTouch);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
      if (document.hidden) resetAllTouch();
    });
  }

  setMatch(m) {
    const [h, a] = m.teams, e = this.el;
    e.crestH.src = crestURL(h.data, 96);
    e.crestA.src = crestURL(a.data, 96);
    e.nameH.textContent = h.short;
    e.nameA.textContent = a.short;
    e.soNameH.textContent = h.short;
    e.soNameA.textContent = a.short;
    this.root.style.setProperty('--hc', h.kit.shirt);
    this.root.style.setProperty('--ac', a.kit.shirt);
    this.colors = [h.kit.shirt, a.kit.shirt];
    this.last = {};
    this.toastT = 0;
    this.shotT = 0;
    this.tickerT = 0;
    e.cards.innerHTML = '';
    e.emotePops.innerHTML = '';
    e.sb.classList.remove('epic');
    e.me.classList.remove('on-fire');
    e.me2.classList.remove('on-fire');
    e.goal.hidden = true; e.banner.hidden = true; e.replay.hidden = true;
    e.me2.hidden = true; e.power2.hidden = true; e.netPill.hidden = true;
    e.tacPill.hidden = true; e.shotPill.hidden = true; e.soTrack.hidden = true;
    e.trainPill.hidden = true; e.emotes.hidden = true; e.touchPad.hidden = true;
    e.epicBadge.hidden = true; e.eventPill.hidden = true; e.slowmoPill.hidden = true;
    e.ultPill.hidden = true; e.dtBar.hidden = true;
    e.comboPill.hidden = true; e.puPill.hidden = true;
    e.targetPill.hidden = true; e.ticker.hidden = true;
    e.varPill.hidden = true; e.altPill.hidden = true; e.lockPill.hidden = true;
    if (e.ngBar) e.ngBar.hidden = true;
    if (m.isHighAltitude && m.altitudeM) {
      e.altPill.textContent = `⛰️ ${m.altitudeM.toLocaleString('es-ES')}m · ALTITUD`;
    }
  }

  banner(title, sub = '', dur = 2.2, kind = '') {
    const e = this.el;
    if (e.bannerIco) {
      const ico = EVENT_ICON_SVGS[kind] || EVENT_ICON_SVGS.info;
      e.bannerIco.innerHTML = ico;
      e.bannerIco.hidden = !ico;
    }
    e.bannerT.textContent = title;
    e.bannerS.textContent = sub;
    e.banner.className = 'banner ' + kind;
    e.banner.hidden = false;
    e.banner.firstElementChild.style.animation = 'none';
    void e.banner.offsetWidth;
    e.banner.firstElementChild.style.animation = '';
    this.bannerT = dur;
  }

  toast(text, kind = 'tac', dur = 2.4) {
    const e = this.el;
    e.tacPill.textContent = text;
    e.tacPill.className = 'tac-pill ' + kind;
    e.tacPill.hidden = false;
    this.toastT = dur;
  }

  shotTelemetry({ speedKmh, xg, kind, perfect }) {
    const e = this.el;
    const kmh = Math.round(speedKmh || 0);
    const xgTxt = Number(xg || 0).toFixed(2);
    const extra = perfect ? ' · ¡TIRO PERFECTO!' : kind ? ` · ${esc(kind)}` : '';
    const ico = perfect ? HUD_BROADCAST_SVGS.goalBurst : HUD_BROADCAST_SVGS.speed;
    e.shotPill.innerHTML = `${ico}<span>${kmh} KM/H · xG ${xgTxt}${extra}</span>`;
    e.shotPill.className = 'shot-pill' + (perfect ? ' perfect' : '');
    e.shotPill.hidden = false;
    this.shotT = 2.7;
  }

  emotePop(who, text) {
    const d = document.createElement('div');
    d.className = 'emote-pop';
    d.innerHTML = `<b>${esc(who)}:</b> <span>${esc(text)}</span>`;
    this.el.emotePops.appendChild(d);
    setTimeout(() => d.remove(), 3200);
  }

  comment(text, kind = '') {
    if (!text) return;
    const e = this.el;
    e.tickerTxt.textContent = text;
    e.ticker.className = 'ticker' + (kind ? ' ' + kind : '');
    e.ticker.hidden = false;
    this.tickerT = 4.6;
  }

  goal(info) {
    const e = this.el;
    const short = info.scorerShort || (info.scorer && info.scorer.data.short) || '';
    const teamName = info.teamName || (info.team && info.team.name) || '';
    const kitShirt = info.kitShirt || (info.team && info.team.kit.shirt) || '#e3263f';
    const x2 = info.doubleValue ? ' · ★ BOMBAZO ×2' : '';
    e.goalWho.innerHTML = `<b>${esc(short)}</b> ${info.minute}'${info.own ? ' (en propia puerta)' : ''} · ${esc(teamName)}${x2}`;
    e.goal.hidden = false;
    e.goal.style.setProperty('--gc', kitShirt);
    this.goalT = 4.2;
  }

  card(player, card) {
    const d = document.createElement('div');
    d.className = 'card-pop ' + (card === 'yellow' ? 'y' : 'r');
    const short = typeof player === 'string' ? player : player.data.short;
    d.innerHTML = `<i></i><span>${esc(short)}</span>`;
    this.el.cards.appendChild(d);
    setTimeout(() => d.remove(), 4000);
  }

  replay(on, label) {
    this.el.replay.hidden = !on;
    if (on) { this.el.goal.hidden = true; this.goalT = 0; this.el.banner.hidden = true; this.bannerT = 0; }
    if (on && label) this.el.replay.firstElementChild.textContent = label;
  }

  setVisible(v) {
    this.root.hidden = !v;
  }

  update(dt, m, user, inReplay, extraState = {}) {
    const e = this.el, L = this.last;
    const [h, a] = m.teams;
    if (L.sh !== h.score) { L.sh = h.score; e.scoreH.textContent = h.score; }
    if (L.sa !== a.score) { L.sa = a.score; e.scoreA.textContent = a.score; }
    const clock = m.clockText();
    if (L.clock !== clock) { L.clock = clock; e.time.textContent = clock; }
    const halfTxt = m.state === 'SHOOTOUT' ? 'PEN' : m.half === 1 ? '1ª' : m.half === 2 ? '2ª' : m.half === 3 ? 'PR1' : 'PR2';
    if (L.half !== halfTxt) { L.half = halfTxt; e.half.textContent = halfTxt; }
    const hl = m.currentHalfLen ? m.currentHalfLen() : m.halfLen;
    const extra = m.state === 'PLAYING' && m.time >= hl;
    if (L.extra !== extra) {
      L.extra = extra;
      e.time.classList.toggle('extra', extra);
      e.added.hidden = !extra;
    }
    if (extra) {
      const am = m.addedMinutes ? m.addedMinutes() : (m.addedMin || 1);
      const aTxt = `+${am}'`;
      if (L.addedTxt !== aTxt) { L.addedTxt = aTxt; e.added.textContent = aTxt; }
    }
    const brandTxt = m.isFutsal ? 'FUTSAL 5v5' : 'EN VIVO';
    if (e.sbBrandTxt && L.brandTxt !== brandTxt) { L.brandTxt = brandTxt; e.sbBrandTxt.textContent = brandTxt; }
    const showFsFouls = !!m.isFutsal && !inReplay && m.state !== 'INTRO' && m.state !== 'SHOOTOUT';
    if (e.fsFouls.hidden === showFsFouls) e.fsFouls.hidden = !showFsFouls;
    if (showFsFouls) {
      const pfH = h.stats.periodFouls || 0;
      const pfA = a.stats.periodFouls || 0;
      const fKey = `${pfH}-${pfA}`;
      if (L.fsF !== fKey) {
        L.fsF = fKey;
        e.fsFH.textContent = pfH >= 5 ? `${pfH}⚠` : `${pfH}/5`;
        e.fsFA.textContent = pfA >= 5 ? `${pfA}⚠` : `${pfA}/5`;
        e.fsFH.className = `fs-f-h${pfH >= 5 ? ' danger' : pfH === 4 ? ' warn' : ''}`;
        e.fsFA.className = `fs-f-a${pfA >= 5 ? ' danger' : pfA === 4 ? ' warn' : ''}`;
      }
    }

    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) e.banner.hidden = true;
    if (this.goalT > 0 && (this.goalT -= dt) <= 0) e.goal.hidden = true;
    if (this.shotT > 0 && (this.shotT -= dt) <= 0) e.shotPill.hidden = true;
    if (this.tickerT > 0 && (this.tickerT -= dt) <= 0) e.ticker.hidden = true;
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0 && !m.advantage) e.tacPill.hidden = true;
    } else if (m.advantage) {
      e.tacPill.textContent = 'LEY DE LA VENTAJA';
      e.tacPill.className = 'tac-pill adv';
      e.tacPill.hidden = false;
    } else if (!e.tacPill.hidden) {
      e.tacPill.hidden = true;
    }

    // Partido normal realista: sin insignia de Tiempo Épico ni combo arcade
    if (!e.epicBadge.hidden) e.epicBadge.hidden = true;
    e.sb.classList.remove('epic');
    if (!e.comboPill.hidden) e.comboPill.hidden = true;

    // Barra de impulso (momentum)
    const showMom = !inReplay && !m.targetMode && (m.state === 'PLAYING' || m.state === 'GOAL');
    if (e.momBar.hidden === showMom) e.momBar.hidden = !showMom;
    if (showMom) {
      const mom = Math.max(-1, Math.min(1, m.momentum || 0));
      const w = Math.round(Math.abs(mom) * 500) / 10;
      const left = mom >= 0 ? 50 - w : 50;
      const bg = mom >= 0 ? this.colors[0] : this.colors[1];
      if (L.momW !== w) { L.momW = w; e.momFill.style.width = `${w}%`; }
      if (L.momL !== left) { L.momL = left; e.momFill.style.left = `${left}%`; }
      if (L.momBg !== bg) { L.momBg = bg; e.momFill.style.background = bg; }
    }

    // Repetición metadata
    if (inReplay && extraState.replayMeta && L.repMeta !== extraState.replayMeta) {
      L.repMeta = extraState.replayMeta;
      e.repMeta.textContent = extraState.replayMeta;
    }

    // Tanda de penaltis
    const showSo = m.state === 'SHOOTOUT' && !!m.shootout;
    if (e.soTrack.hidden === showSo) e.soTrack.hidden = !showSo;
    if (showSo) {
      const so = m.shootout;
      const dots = (arr) => {
        const total = Math.max(5, arr.length);
        let out = '';
        for (let i = 0; i < total; i++) {
          if (i < arr.length) out += arr[i] ? '<i class="ok">●</i>' : '<i class="no">✕</i>';
          else out += '<i>○</i>';
        }
        return out;
      };
      const soKey = `${so.score[0]}-${so.score[1]}-${so.kicks[0].join('')}-${so.kicks[1].join('')}-${so.taker?.data?.short || ''}`;
      if (L.so !== soKey) {
        L.so = soKey;
        e.soDotsH.innerHTML = dots(so.kicks[0]);
        e.soDotsA.innerHTML = dots(so.kicks[1]);
        e.soScH.textContent = so.score[0];
        e.soScA.textContent = so.score[1];
        e.soWho.textContent = so.taker ? `Lanza: ${so.taker.data.short}` : '';
      }
    }

    // Entrenamiento
    const showTrain = !!m.training && !inReplay;
    if (e.trainPill.hidden === showTrain) e.trainPill.hidden = !showTrain;
    if (showTrain) {
      const trKey = `${m.training.shots}-${m.training.goals}-${m.training.drill}`;
      if (L.tr !== trKey) {
        L.tr = trKey;
        e.trainStat.textContent = `TIROS ${m.training.shots} · GOLES ${m.training.goals}`;
        e.trainPill.querySelectorAll('[data-train]').forEach((b) => {
          b.classList.toggle('on', b.dataset.train === m.training.drill);
        });
      }
    }

    const onlineRole = extraState.onlineRole || null;
    if (e.celebPick) e.celebPick.hidden = !!onlineRole || m.state !== 'GOAL';
    if (onlineRole) {
      if (e.netPill.hidden) e.netPill.hidden = false;
      const ms = extraState.pingMs;
      const txt = ms ? `ONLINE · ${ms} ms` : 'ONLINE · CONECTADO';
      if (L.net !== txt) { L.net = txt; e.netText.textContent = txt; }
    } else if (!e.netPill.hidden) {
      e.netPill.hidden = true;
    }

    const showEmotes = !inReplay && m.state !== 'INTRO' && !m.targetMode && !m.freekickMode && !m.gkChallengeMode && !extraState.touchOn;
    if (e.emotes.hidden === showEmotes) e.emotes.hidden = !showEmotes;

    // Slow-Mo Gol de Museo
    const showSlowMo = !!(extraState.slowMoSpectacular && !inReplay);
    if (e.slowmoPill.hidden === showSlowMo) e.slowmoPill.hidden = !showSlowMo;

    // Evento en vivo / Ruleta Loca / Mutadores activos
    let evTxt = '';
    if (!inReplay && m.state === 'PLAYING') {
      if (m.liveEvent) {
        evTxt = `${m.liveEvent.label} · ${Math.max(1, Math.ceil(m.liveEvent.t))}s`;
      } else if (m.arcadeMode === 'roulette' && m.rouletteMod) {
        const rLabels = {
          bigHead: '🗿 CABEZONES',
          lowGrav: '🌙 GRAVEDAD LUNAR',
          giantBall: '⚽ BALÓN GIGANTE',
          windChaos: '🌬️ HURACÁN',
          turboAll: '⚡ TURBO TOTAL',
        };
        evTxt = `🎰 ${rLabels[m.rouletteMod] || m.rouletteMod} · ${Math.max(1, Math.ceil(m.rouletteT || 0))}s`;
      } else {
        const mutTags = [];
        if (m.isBigHead) mutTags.push('🗿 CABEZONES');
        if (m.isLowGrav) mutTags.push('🌙 GRAVEDAD LUNAR');
        if (m.isGiantBall) mutTags.push('⚽ BALÓN GIGANTE');
        if (m.isWindChaos) mutTags.push('🌬️ HURACÁN');
        if (m.isGoldenHour) mutTags.push('🪙 HORA DORADA ×2');
        if (mutTags.length) evTxt = mutTags.join(' · ');
      }
    }
    if (!e.eventPill.hidden) e.eventPill.hidden = true;
    if (!e.ultPill.hidden) e.ultPill.hidden = true;
    const uSide = m.userTeam ? m.userTeam.side : 0;
    const isSpecialChallenge = !!(m.targetMode || m.freekickMode || m.gkChallengeMode);

    const showDt = !inReplay && !onlineRole && !isSpecialChallenge && !m.training && m.state === 'PLAYING';
    if (e.dtBar.hidden === showDt) e.dtBar.hidden = !showDt;
    if (showDt) {
      const cd = Math.ceil(m.coachCd ? (m.coachCd[uSide] || 0) : 0);
      if (L.dtCd !== cd) {
        L.dtCd = cd;
        e.dtCheer.disabled = cd > 0;
        e.dtPress.disabled = cd > 0;
        e.dtCheer.textContent = cd > 0 ? `📣 ${cd}s` : '📣 M: ALENTAR';
        e.dtPress.textContent = cd > 0 ? `⚡ ${cd}s` : '⚡ PRESIÓN';
      }
    }

    const isLocal2P = !!extraState.local2p;
    const mainPlayer = onlineRole === 'guest' ? m.remoteControlled : m.controlled;
    const showMe = !!mainPlayer && !inReplay && m.state !== 'GOAL' && m.state !== 'HALF_TIME' && m.state !== 'FULL_TIME' && m.state !== 'INTRO';
    if (e.me.hidden === showMe) e.me.hidden = !showMe;
    if (showMe) {
      const prefix = isLocal2P ? 'J1 · ' : onlineRole === 'guest' ? 'VISITANTE · ' : onlineRole === 'host' ? 'LOCAL · ' : '';
      const crampTxt = mainPlayer.crampT > 0 ? ' · CALAMBRE' : '';
      e.me.classList.remove('on-fire');
      if (L.p !== mainPlayer || L.prefix !== prefix || L.cramp !== crampTxt) {
        L.p = mainPlayer;
        L.prefix = prefix;
        L.cramp = crampTxt;
        e.meNum.textContent = mainPlayer.data.number;
        e.meName.textContent = mainPlayer.data.name;
        e.mePos.textContent = `${prefix}${POS_LABEL[mainPlayer.role] || mainPlayer.role} · ${mainPlayer.data.ovr}${crampTxt}`;
      }
      const st = Math.round(mainPlayer.stamina * 100);
      if (L.st !== st) { L.st = st; e.meSt.style.width = st + '%'; e.meSt.className = st < 25 ? 'low' : ''; }
      this.updateRatingBadge(mainPlayer, e.meRate, e.meRateV, e.meRateD, 'r1', dt);
    }

    // Sin orbes ni poderes en partido normal
    if (!e.puPill.hidden) e.puPill.hidden = true;

    // Altitud Andina y Modo Capitán (Fijar Jugador)
    const showAlt = !!m.isHighAltitude && !inReplay && m.state !== 'INTRO';
    if (e.altPill.hidden === showAlt) e.altPill.hidden = !showAlt;
    if (showAlt && m.altitudeM) {
      const altTxt = `⛰️ ${m.altitudeM.toLocaleString('es-ES')}m · ALTITUD`;
      if (L.alt !== altTxt) { L.alt = altTxt; e.altPill.textContent = altTxt; }
    }
    const lockedP = m.playerLock && m.playerLock[uSide] && m.lockedPlayer ? m.lockedPlayer[uSide] : null;
    const showLock = !!(lockedP && !inReplay && m.state !== 'INTRO');
    if (e.lockPill.hidden === showLock) e.lockPill.hidden = !showLock;
    if (showLock) {
      const lkTxt = `🔒 #${lockedP.data.number} ${lockedP.data.short} · L: LIBRE`;
      if (L.lk !== lkTxt) { L.lk = lkTxt; e.lockPill.textContent = lkTxt; }
    }

    // Marcador de desafíos arcade (Tiro al Blanco, Maestro de Faltas, Portero Heroico)
    let chalTxt = '';
    if (!inReplay) {
      if (m.targetMode && m.targetGame) {
        const tg = m.targetGame;
        chalTxt = `🎯 DIANA ${tg.round}/${tg.maxRounds} · ${tg.score} PTS${tg.streak >= 2 ? ` · RACHA ×${tg.streak}` : ''}`;
      } else if (m.freekickMode && m.freekickGame) {
        const fk = m.freekickGame;
        chalTxt = `🎯 FALTA ${fk.round}/${fk.maxRounds} · ${fk.score} PTS · ${fk.goals}⚽${fk.streak >= 2 ? ` · ×${fk.streak}` : ''}`;
      } else if (m.gkChallengeMode && m.gkChallenge) {
        const gc = m.gkChallenge;
        chalTxt = `🧤 PORTERO ${gc.round}/${gc.maxRounds} · ${gc.score} PTS · ${gc.saves}✋${gc.streak >= 2 ? ` · ×${gc.streak}` : ''}`;
      }
    }
    if (e.targetPill.hidden === !!chalTxt) e.targetPill.hidden = !chalTxt;
    if (chalTxt && L.tg !== chalTxt) { L.tg = chalTxt; e.targetPill.textContent = chalTxt; }

    // Jugador 2 en modo 2 jugadores local
    const p2 = isLocal2P ? m.remoteControlled : null;
    const showMe2 = !!p2 && !inReplay && m.state !== 'GOAL' && m.state !== 'HALF_TIME' && m.state !== 'FULL_TIME' && m.state !== 'INTRO';
    if (e.me2.hidden === showMe2) e.me2.hidden = !showMe2;
    if (showMe2) {
      const fireTxt2 = p2.onFire > 0 ? ' · 🔥 EN RACHA' : '';
      e.me2.classList.toggle('on-fire', p2.onFire > 0);
      if (L.p2 !== p2 || L.fire2 !== fireTxt2) {
        L.p2 = p2;
        L.fire2 = fireTxt2;
        e.me2Num.textContent = p2.data.number;
        e.me2Name.textContent = p2.data.name;
        e.me2Pos.textContent = `J2 · ${POS_LABEL[p2.role] || p2.role} · ${p2.data.ovr}${fireTxt2}`;
      }
      const st2 = Math.round(p2.stamina * 100);
      if (L.st2 !== st2) { L.st2 = st2; e.me2St.style.width = st2 + '%'; e.me2St.className = st2 < 25 ? 'low' : ''; }
      this.updateRatingBadge(p2, e.me2Rate, e.me2RateV, e.me2RateD, 'r2', dt);
    }

    // Barra de potencia (local o sincronizada por servidor) con zona dorada de Tiro Perfecto
    const ch = extraState.onlineCharge || (user && user.charge ? { type: user.charge.type, power: user.power, kind: user.lastKind, perfect: user.inSweetSpot } : null);
    if (e.power.hidden === !!ch) e.power.hidden = !ch;
    if (ch) {
      e.powerB.style.width = Math.round(ch.power * 100) + '%';
      const isShoot = ch.type === 'shoot' || ch.type === 'powerShot' || ch.type === 'outsideShot';
      e.powerSweet.hidden = !isShoot;
      const label = isShoot ? `DISPARO ${ch.kind || ''}${ch.perfect ? ' ★ PERFECTO' : ''}` : ch.type === 'lob' ? 'PASE RASO / CENTRO RASO' : 'PASE';
      if (L.pl !== label) { L.pl = label; e.powerL.textContent = label; }
      e.powerB.className = ch.perfect && isShoot ? 'perfect' : ch.power > 0.88 && isShoot ? 'hot' : '';
    }

    const u2 = extraState.user2;
    const ch2 = isLocal2P && u2 && u2.charge ? { type: u2.charge.type, power: u2.power, kind: u2.lastKind, perfect: u2.inSweetSpot } : null;
    if (e.power2.hidden === !!ch2) e.power2.hidden = !ch2;
    if (ch2) {
      e.power2B.style.width = Math.round(ch2.power * 100) + '%';
      const isShoot2 = ch2.type === 'shoot' || ch2.type === 'powerShot' || ch2.type === 'outsideShot';
      e.power2Sweet.hidden = !isShoot2;
      const label2 = isShoot2 ? `J2 DISPARO ${ch2.kind || ''}` : ch2.type === 'lob' ? 'J2 PASE RASO' : 'J2 PASE';
      if (L.pl2 !== label2) { L.pl2 = label2; e.power2L.textContent = label2; }
      e.power2B.className = ch2.perfect && isShoot2 ? 'perfect' : ch2.power > 0.88 && isShoot2 ? 'hot' : '';
    }

    // Ayuda contextual
    const sp = m.setPiece;
    const mySide = onlineRole === 'guest' ? 1 : (m.userTeam ? m.userTeam.side : null);
    const mySp = sp && !sp.intro && ((mySide !== null && sp.team.side === mySide) || (isLocal2P && m.remoteTeam && sp.team === m.remoteTeam));
    let help = m.state === 'SHOOTOUT' ? SET_PIECE_HELP.SHOOTOUT : (mySp && !inReplay ? SET_PIECE_HELP[sp.type] : '');
    if (m.targetMode && !inReplay && (m.state === 'INTRO' || m.targetGame?.phase === 'aim')) {
      help = 'WASD mover · E disparar a las dianas (mantén = más altura) · Q+E rosca';
    } else if (m.freekickMode && !inReplay && m.state !== 'INTRO') {
      help = 'WASD apuntar · E tiro (suave = por abajo) · Q+E rosca · G folha seca · B trivela · ¡Apunta a las escuadras!';
    } else if (m.gkChallengeMode && !inReplay && m.state !== 'INTRO') {
      help = 'W / S moverte en la línea · E / ESPACIO estirarte hacia el lado elegido';
    } else if (m.state === 'INTRO' && (m.userTeam || onlineRole)) {
      help = isLocal2P ? QUICK_HELP_2P : (m.isFutsal ? 'WASD mover · ESPACIO pase · E tiro · Q / Z / X 40 regates · 5 táctica · Rebote en vallas · Sin offside' : QUICK_HELP);
    } else if (!help && mainPlayer && mainPlayer.isGK && m.ball.owner === mainPlayer && m.ball.held && !inReplay) {
      help = 'ESPACIO: saque rápido con la mano · R / E: despeje de volea · WASD: apuntar';
    }
    if (L.help !== help) { L.help = help; e.help.textContent = help || ''; e.help.hidden = !help; }

    this._lastMatch = m;
    // La jugabilidad moderna corre integrada de forma transparente sin letreros de otros juegos
    if (e.ngBar && !e.ngBar.hidden) e.ngBar.hidden = true;

    // Controles táctiles + modo compacto en móvil
    const touchMode = !!extraState.touchOn;
    if (L.touchMode !== touchMode) {
      L.touchMode = touchMode;
      this.root.classList.toggle('is-touch', touchMode);
    }
    const showTouch = touchMode && !inReplay && m.state !== 'GOAL' && m.state !== 'HALF_TIME' && m.state !== 'FULL_TIME' && m.state !== 'INTRO';
    if (e.touchPad.hidden === showTouch) {
      e.touchPad.hidden = !showTouch;
      if (!showTouch && this._resetTouch) this._resetTouch();
    }
    if (showTouch) {
      const teamHasBall = !!(m.ball?.owner && m.userTeam && m.ball.owner.team === m.userTeam);
      const isCareerLocked = !!m.playerCareerMode || !!(m.playerLock && m.playerLock[uSide]);
      const userHasBall = !!(m.ball?.owner && m.ball.owner === mainPlayer);
      const tKey = `${teamHasBall ? 1 : 0}-${isCareerLocked ? 1 : 0}-${userHasBall ? 1 : 0}`;
      if (L.tLbl !== tKey) {
        L.tLbl = tKey;
        if (e.tbPass) e.tbPass.textContent = teamHasBall ? (isCareerLocked && !userHasBall ? 'PEDIR' : 'PASAR') : 'ROBAR';
        if (e.tbShoot) e.tbShoot.textContent = teamHasBall ? 'TIRAR' : 'BARRER';
        if (e.tbLob) e.tbLob.textContent = teamHasBall ? 'CENTRO' : 'DESPEJE';
        if (e.tbThru) e.tbThru.textContent = teamHasBall ? (isCareerLocked && !userHasBall ? 'PEDIR' : 'HUECO') : 'PRESIÓN';
        if (e.tbSw) {
          e.tbSw.textContent = isCareerLocked ? 'DESMARQ.' : 'CAMBIAR';
          e.tbSw.dataset.act = isCareerLocked ? 'callRun' : 'switch';
        }
      }
      e.touchPad.classList.toggle('is-def', !teamHasBall);
    }

    // Radar
    const showRadar = this.showRadar && !isSpecialChallenge && !inReplay && m.state !== 'GOAL' && m.state !== 'INTRO' && m.state !== 'SHOOTOUT';
    if (e.radar.hidden === showRadar) e.radar.hidden = !showRadar;
    if (showRadar) this.drawRadar(m, onlineRole, isLocal2P);
  }

  drawRadar(m, onlineRole, isLocal2P) {
    const c = this.rctx, W = 260, H = 170;
    const isF = !!m.isFutsal;
    const F = isF ? FUTSAL_PITCH : PITCH;
    const X = (x) => 10 + ((x + F.HL) / (F.HL * 2)) * (W - 20), Y = (z) => 8 + ((z + F.HW) / (F.HW * 2)) * (H - 16);
    if (!this.radarBg || this._radarIsFutsal !== isF) {
      this._radarIsFutsal = isF;
      const bg = document.createElement('canvas');
      bg.width = W; bg.height = H;
      const gx = bg.getContext('2d');
      gx.fillStyle = isF ? 'rgba(22,30,42,0.72)' : 'rgba(8,14,24,0.55)';
      gx.fillRect(0, 0, W, H);
      if (isF) {
        gx.fillStyle = 'rgba(196,144,78,0.22)';
        gx.fillRect(X(-F.HL), Y(-F.HW), X(F.HL) - X(-F.HL), Y(F.HW) - Y(-F.HW));
      }
      gx.strokeStyle = 'rgba(255,255,255,0.52)';
      gx.lineWidth = isF ? 1.4 : 1;
      gx.strokeRect(X(-F.HL), Y(-F.HW), X(F.HL) - X(-F.HL), Y(F.HW) - Y(-F.HW));
      gx.beginPath(); gx.moveTo(X(0), Y(-F.HW)); gx.lineTo(X(0), Y(F.HW)); gx.stroke();
      const cr = (F.CIRCLE_R / (F.HL * 2)) * (W - 20);
      gx.beginPath(); gx.arc(X(0), Y(0), isF ? cr : 14, 0, Math.PI * 2); gx.stroke();
      if (isF) {
        const br = (F.BOX_R / (F.HL * 2)) * (W - 20);
        for (const k of [-1, 1]) {
          gx.beginPath();
          gx.arc(X(k * F.HL), Y(0), br, k > 0 ? Math.PI * 0.5 : -Math.PI * 0.5, k > 0 ? Math.PI * 1.5 : Math.PI * 0.5);
          gx.stroke();
          // Puntos de penalti (6.2m) y doble penalti (10m)
          gx.fillStyle = 'rgba(255,255,255,0.7)';
          gx.beginPath(); gx.arc(X(k * (F.HL - F.PEN_SPOT)), Y(0), 1.8, 0, Math.PI * 2); gx.fill();
          gx.beginPath(); gx.arc(X(k * (F.HL - F.PEN2_SPOT)), Y(0), 1.8, 0, Math.PI * 2); gx.fill();
        }
      } else {
        for (const k of [-1, 1]) {
          const bw = (16.5 / (HL * 2)) * (W - 20);
          gx.strokeRect(k > 0 ? X(HL) - bw : X(-HL), Y(-20.16), bw, Y(20.16) - Y(-20.16));
        }
      }
      this.radarBg = bg;
    }
    c.clearRect(0, 0, W, H);
    c.drawImage(this.radarBg, 0, 0);
    const p1Focus = onlineRole === 'guest' ? null : m.controlled;
    const p2Focus = (onlineRole === 'guest' || onlineRole === 'host' || isLocal2P) ? m.remoteControlled : null;
    for (let t = 0; t < 2; t++) {
      const team = m.teams[t];
      c.fillStyle = this.colors[t];
      for (const p of team.players) {
        const is1 = p === p1Focus;
        const is2 = p === p2Focus;
        c.beginPath();
        c.arc(X(p.x), Y(p.z), (is1 || is2) ? 5 : 3.6, 0, Math.PI * 2);
        c.fill();
        c.lineWidth = (is1 || is2) ? 2 : 0.8;
        c.strokeStyle = is1 ? '#ffd23f' : is2 ? '#38bdf8' : 'rgba(255,255,255,0.75)';
        c.stroke();
      }
    }
    const b = m.ball;
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(X(b.x), Y(b.z), 2.6, 0, Math.PI * 2); c.fill();
  }
}
