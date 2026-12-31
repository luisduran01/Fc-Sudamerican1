// Entrada de teclado, mando (Gamepad API) y controles táctiles en pantalla.
// Traduce teclas físicas, botones del mando (presets FIFA Clásico / Alternativo
// modificables) y gestos táctiles a acciones del juego.

export const DEFAULT_KEYMAP = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Space: 'pass',
  AltLeft: 'through', AltRight: 'through', KeyV: 'through',
  KeyE: 'shoot',
  KeyG: 'powerShot',
  KeyB: 'outsideShot',
  KeyK: 'cometShot',
  KeyO: 'roarShot',
  KeyR: 'lob',
  KeyF: 'chip',
  KeyC: 'shield',
  KeyX: 'feint',
  KeyZ: 'skill',
  KeyQ: 'switch',
  KeyH: 'callRun',
  KeyJ: 'jump',
  ControlLeft: 'oneTwo', ControlRight: 'oneTwo',
  KeyT: 'gkRush',
  Tab: 'camNext',
  Digit1: 'mentDown',
  Digit2: 'mentUp',
  Digit3: 'offsideTrap',
  Digit4: 'teamPress',
  Digit5: 'tacticPreset',
  Digit6: 'ultimate',
  KeyU: 'ultimate',
  Digit7: 'emote1',
  Digit8: 'emote2',
  Digit9: 'emote3',
  Digit0: 'emote4',
  KeyM: 'coachCheer',
  KeyL: 'lockPlayer',
  KeyN: 'resetDrill',
  KeyY: 'slowmo',
  KeyI: 'replay',
  F9: 'replay',
  Escape: 'pause', KeyP: 'pause',
  Enter: 'confirm',
  MouseLeft: 'pass',
  MouseRight: 'shoot',
};

export const P1_KEYMAP = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  ShiftLeft: 'sprint',
  Space: 'pass',
  AltLeft: 'through', KeyV: 'through',
  KeyE: 'shoot',
  KeyG: 'powerShot',
  KeyB: 'outsideShot',
  KeyR: 'lob',
  KeyF: 'chip',
  KeyC: 'shield',
  KeyX: 'feint',
  KeyZ: 'skill',
  KeyQ: 'switch',
  KeyH: 'callRun',
  KeyJ: 'jump',
  ControlLeft: 'oneTwo',
  KeyT: 'gkRush',
  Tab: 'camNext',
  Digit1: 'mentDown',
  Digit2: 'mentUp',
  Digit3: 'offsideTrap',
  Digit4: 'teamPress',
  Digit5: 'tacticPreset',
  Digit6: 'ultimate',
  Digit7: 'emote1',
  Digit8: 'emote2',
  Digit9: 'emote3',
  Digit0: 'emote4',
  Escape: 'pause',
  Enter: 'confirm',
};

export const P2_KEYMAP = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  ShiftRight: 'sprint',
  KeyK: 'pass',
  KeyL: 'shoot',
  KeyI: 'lob',
  KeyO: 'through',
  KeyU: 'switch',
  KeyP: 'shield',
  KeyM: 'feint',
  KeyY: 'gkRush',
  Comma: 'skill',
  Period: 'chip',
  Slash: 'powerShot',
  Semicolon: 'outsideShot',
  KeyN: 'jump',
  BracketLeft: 'oneTwo',
  BracketRight: 'callRun',
  Backslash: 'tacticPreset',
};

export const GAMEPAD_PRESETS = {
  alternativo: {
    id: 'alternativo',
    name: 'CONFIGURACIÓN 1',
    desc: 'Disparo en □/X · Centro en ○/B · Sprint R2/RT',
    buttons: {
      pass: 0,         // A / ✕
      lob: 1,          // B / ○
      shoot: 2,        // X / □
      through: 3,      // Y / △
      switch: 4,       // LB / L1
      feint: 5,        // RB / R1
      shield: 6,       // LT / L2
      sprint: 7,       // RT / R2
      camNext: 8,      // Back / Share
      pause: 9,        // Start / Options
      jump: 10,        // L3
      skill: 11,       // R3
      offsideTrap: 12, // D-Pad ↑
      teamPress: 13,   // D-Pad ↓
      mentDown: 14,    // D-Pad ←
      mentUp: 15,      // D-Pad →
    },
  },
  clasico: {
    id: 'clasico',
    name: 'CONFIGURACIÓN 2',
    desc: 'Disparo en ○/B · Centro en □/X · Sprint R2/RT',
    buttons: {
      pass: 0,         // A / ✕
      shoot: 1,        // B / ○
      lob: 2,          // X / □
      through: 3,      // Y / △
      switch: 4,       // LB / L1
      feint: 5,        // RB / R1
      shield: 6,       // LT / L2
      sprint: 7,       // RT / R2
      camNext: 8,      // Back / Share
      pause: 9,        // Start / Options
      jump: 10,        // L3
      skill: 11,       // R3
      offsideTrap: 12, // D-Pad ↑
      teamPress: 13,   // D-Pad ↓
      mentDown: 14,    // D-Pad ←
      mentUp: 15,      // D-Pad →
    },
  },
};

export const GAMEPAD_BUTTON_LABELS = {
  xbox: {
    0: 'A', 1: 'B', 2: 'X', 3: 'Y',
    4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT',
    8: 'VIEW', 9: 'MENU', 10: 'L3', 11: 'R3',
    12: 'CRUCETA ↑', 13: 'CRUCETA ↓', 14: 'CRUCETA ←', 15: 'CRUCETA →',
  },
  ps: {
    0: '✕', 1: '○', 2: '□', 3: '△',
    4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2',
    8: 'SHARE', 9: 'OPTIONS', 10: 'L3', 11: 'R3',
    12: 'CRUCETA ↑', 13: 'CRUCETA ↓', 14: 'CRUCETA ←', 15: 'CRUCETA →',
  },
};

const PAD_MODIFIER_ORDER = {
  4: 0, 5: 1, 6: 2, 7: 3,
  10: 4, 11: 5,
  12: 6, 13: 7, 14: 8, 15: 9,
  0: 10, 1: 11, 2: 12, 3: 13,
  8: 14, 9: 15,
};

export function normalizeGamepadBinding(val) {
  if (val === undefined || val === null || val === -1) return null;
  if (Array.isArray(val)) {
    const uniq = new Set();
    for (const v of val) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 32) {
        uniq.add(Math.floor(v));
      }
    }
    const arr = Array.from(uniq).sort((a, b) => a - b).slice(0, 4);
    return arr.length ? arr : null;
  }
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val < 32) {
    return [Math.floor(val)];
  }
  return null;
}

export function gamepadBindingKey(val) {
  const norm = normalizeGamepadBinding(val);
  return norm ? norm.join(',') : '';
}

function serializeGamepadBinding(arr) {
  return arr.length === 1 ? arr[0] : arr.slice();
}

export function gamepadButtonLabel(btnOrCombo, style = 'xbox') {
  const norm = normalizeGamepadBinding(btnOrCombo);
  if (!norm) return '—';
  const tbl = GAMEPAD_BUTTON_LABELS[style] || GAMEPAD_BUTTON_LABELS.xbox;
  const ordered = norm.slice().sort((a, b) => {
    const oa = PAD_MODIFIER_ORDER[a] ?? (100 + a);
    const ob = PAD_MODIFIER_ORDER[b] ?? (100 + b);
    return oa - ob;
  });
  return ordered.map((idx) => tbl[idx] || `BTN ${idx}`).join(' + ');
}

export const GAMEPAD_ACTIONS = [
  { action: 'pass', label: 'Pase raso / Pared (+L1) · Entrada de pie', group: 'principal' },
  { action: 'shoot', label: 'Disparo bajo / Colocado (+R1) · Deslizante', group: 'principal' },
  { action: 'lob', label: 'Centro (tenso / rosca / bombeado) · Pase aéreo', group: 'principal' },
  { action: 'through', label: 'Pase filtrado raso (△)', group: 'principal' },
  { action: 'sprint', label: 'Sprint / Turbo Sprint con más consumo (×2 R2/RT)', group: 'principal' },
  { action: 'shield', label: 'Proteger balón / Trivela (+Tiro) / Jockey (Contención)', group: 'principal' },
  { action: 'switch', label: 'Cambiar jugador / Vaselina (+Tiro) y Pared 1-2', group: 'principal' },
  { action: 'feint', label: 'Recorte / Tiro colocado (+Tiro) · Presión 2.º jugador', group: 'principal' },
  { action: 'jump', label: 'Salto manual / Disputa aérea', group: 'avanzado' },
  { action: 'skill', label: 'Regates especiales (también con Stick Derecho)', group: 'avanzado' },
  { action: 'gkRush', label: 'Salida manual del portero (botón dedicado)', group: 'avanzado' },
  { action: 'chip', label: 'Vaselina / Picarla (o L1+Tiro · Panenka en penalti)', group: 'avanzado' },
  { action: 'finesseShot', label: 'Tiro colocado con rosca (o R1+Tiro)', group: 'avanzado' },
  { action: 'liftedShot', label: 'Tiro levantado / bombeado controlado (o C+F)', group: 'avanzado' },
  { action: 'powerShot', label: 'Disparo potente / Folha seca (o L1+R1+Tiro)', group: 'avanzado' },
  { action: 'outsideShot', label: 'Trivela / Disparo exterior (o L2+Tiro)', group: 'avanzado' },
  { action: 'callRun', label: 'Pedir desmarque de compañero', group: 'avanzado' },
  { action: 'oneTwo', label: 'Pared 1-2 directa', group: 'avanzado' },
  { action: 'camNext', label: 'Cambiar cámara en directo', group: 'tactica' },
  { action: 'pause', label: 'Pausa del partido', group: 'tactica' },
  { action: 'offsideTrap', label: 'Trampa del fuera de juego', group: 'tactica' },
  { action: 'teamPress', label: 'Presión alta del equipo', group: 'tactica' },
  { action: 'mentDown', label: 'Mentalidad más defensiva', group: 'tactica' },
  { action: 'mentUp', label: 'Mentalidad más ofensiva', group: 'tactica' },
];

export const CONTROLS_HELP = {
  ataque: [
    ['W A S D', 'Moverse'],
    ['SHIFT / SHIFT × 2', 'Sprint / Turbo Sprint (más rápido, cansa más)'],
    ['SHIFT + dir. al recibir', 'Control orientado hacia el espacio'],
    ['ESPACIO o CLIC IZQ.', 'Pase raso (× 2 = potente · giro = rabona/tacón)'],
    ['CTRL + ESPACIO / ALT', 'Pase en pared (1-2 con desmarque)'],
    ['ALT o V / C + ALT', 'Pase filtrado raso / Pared filtrada'],
    ['H', 'Lanzar desmarque de un compañero'],
    ['R / R × 2 / C + R / Q + R', 'Centro / Tenso / Con rosca / Bombeado o pase aéreo'],
    ['E o CLIC DER.', 'Disparo (carga = altura · zona dorada = perfecto)'],
    ['E → ESPACIO o X', 'Amago de tiro (cancelar disparo)'],
    ['E × 2', 'Tiro raso potente'],
    ['G (mantener)', 'Disparo potente / Folha seca'],
    ['B (mantener)', 'Trivela / Disparo exterior'],
    ['K (mantener)', 'Tiro Cometa descendente'],
    ['O (mantener)', 'Disparo ultrasónico recto'],
    ['C + E', 'Tiro colocado con rosca'],
    ['F / C + F', 'Vaselina (picarla) / Tiro levantado controlado'],
    ['C / C + dir.', 'Proteger balón / Regate técnico ágil'],
    ['X / SHIFT+C', 'Recorte / Cabezazo manual (aire) / Super Cancel'],
    ['Z / Q+SHIFT+Z', 'Regates técnicos y Acrobáticos (Giro Elevado, Meteoro, Huracán)'],
  ],
  defensa: [
    ['Q', 'Cambiar de jugador (prioriza último hombre)'],
    ['ESPACIO / C + ESPACIO', 'Entrada / Carga de hombro física'],
    ['E / X (en el aire)', 'Entrada deslizante / Cabezazo manual (sin pulsar = pecho)'],
    ['J', 'Salto manual / Disputa aérea'],
    ['R', 'Despeje / Salto de cabeza'],
    ['C', 'Contención (jockey defensivo)'],
    ['ALT o V', 'Presión de un compañero'],
    ['X o SHIFT+C', 'Super Cancel (anular acción en cola)'],
    ['T', 'Salida manual del portero'],
    ['6 o U', 'Activar Modo Leyenda (al 100%)'],
    ['M', 'Aliento del DT (+energía al equipo)'],
    ['7-0', 'Reacciones / Emotes en vivo'],
    ['TAB', 'Cambiar cámara en directo'],
    ['1-4 / 5', 'Mentalidad · Trampa FJ · Presión / Plan táctico'],
    ['ESC', 'Pausa'],
  ],
  p2: [
    ['FLECHAS', 'Moverse'],
    ['SHIFT DER.', 'Sprint'],
    ['K', 'Pase / Entrada / Cabeza'],
    ['L', 'Disparo / Deslizante / Cabezazo'],
    ['I', 'Pase largo raso / Centro raso / Despeje'],
    ['N', 'Salto manual / Disputa aérea'],
    ['O', 'Pase al hueco / Presión compañero'],
    ['U', 'Cambiar de jugador'],
    ['Y', 'Salida manual del portero'],
    ['P', 'Proteger / Contención / Colocado (P+L)'],
    ['M / , / .', 'Regate / Habilidad / Disparo bajo colocado'],
    ['/', 'Disparo potente'],
  ],
};

export class Input {
  constructor(bindings = {}, opts = {}) {
    this.customBindings = bindings || {};
    this.baseKeymap = opts.keymap ? { ...opts.keymap } : { ...DEFAULT_KEYMAP };
    this.allowMouse = opts.mouse !== false;
    this.padIndex = opts.padIndex ?? 0;
    this.gamepadPreset = opts.gamepadPreset && GAMEPAD_PRESETS[opts.gamepadPreset] ? opts.gamepadPreset : 'alternativo';
    this.gamepadBindings = opts.gamepadBindings ? { ...opts.gamepadBindings } : {};
    this.gamepadDpadMove = !!opts.gamepadDpadMove;
    this.splitMode = false;
    this.keymap = {};
    this.padMap = {};
    this.padBindings = [];
    this.applyBindings();
    this.applyGamepadBindings();
    this.keys = new Set();
    this.padKeys = new Set();
    this.touchKeys = new Set();
    this.pressedQ = new Set();
    this.releasedQ = new Set();
    this.enabled = true;
    this.padUsing = false;
    this.padListener = null;
    this.padPreviewListener = null;
    this._captureCombo = new Set();
    this._captureStarted = false;
    this._captureIgnore = new Set();
    this._move = { x: 0, z: 0 };
    this._padMove = { x: 0, z: 0 };
    this._touchMove = { x: 0, z: 0 };
    this._rsDir = { x: 0, z: 0 };
    this._rsActive = false;
    this._rsSkill = false;
    this._prevRawPad = new Uint8Array(32);
    this._menuPadPrev = new Uint8Array(20);
    this._menuPadFresh = false;
    this._menuNavDir = null;
    this._menuNavNextAt = 0;
    this._lastPadPoll = -1;
    this._focusedAt = typeof performance !== 'undefined' ? performance.now() : 0;
    this.listeners = [];
    this._down = (e) => this.onKey(e, true);
    this._up = (e) => this.onKey(e, false);
    this._mouseDown = (e) => { if (this.allowMouse && !this.splitMode) this.onMouse(e, true); };
    this._mouseUp = (e) => { if (this.allowMouse && !this.splitMode) this.onMouse(e, false); };
    this._contextMenu = (e) => { if (this.allowMouse) e.preventDefault(); };
    this._focus = () => { this._focusedAt = typeof performance !== 'undefined' ? performance.now() : 0; };
    this._blur = () => this.reset();
    this._vis = () => { if (typeof document !== 'undefined' && document.hidden) this.reset(); };
    window.addEventListener('keydown', this._down);
    window.addEventListener('keyup', this._up);
    if (this.allowMouse) {
      window.addEventListener('mousedown', this._mouseDown);
      window.addEventListener('mouseup', this._mouseUp);
      window.addEventListener('contextmenu', this._contextMenu);
    }
    window.addEventListener('focus', this._focus);
    window.addEventListener('blur', this._blur);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this._vis);
  }

  applyBindings() {
    this.keymap = this.splitMode ? { ...P1_KEYMAP } : { ...this.baseKeymap };
    if (!this.splitMode) {
      for (const [action, code] of Object.entries(this.customBindings)) {
        if (typeof code === 'string' && code) {
          for (const key of Object.keys(this.keymap)) if (this.keymap[key] === action) delete this.keymap[key];
          this.keymap[code] = action;
        }
      }
    }
  }

  applyGamepadBindings() {
    const preset = GAMEPAD_PRESETS[this.gamepadPreset] || GAMEPAD_PRESETS.alternativo;
    const actionToCombo = {};
    for (const [act, raw] of Object.entries(preset.buttons)) {
      const norm = normalizeGamepadBinding(raw);
      if (norm) actionToCombo[act] = norm;
    }
    if (this.gamepadDpadMove) {
      for (const [act, combo] of Object.entries(actionToCombo)) {
        if (combo.some((b) => b >= 12 && b <= 15)) delete actionToCombo[act];
      }
    }
    for (const [action, raw] of Object.entries(this.gamepadBindings)) {
      const norm = normalizeGamepadBinding(raw);
      if (!norm) {
        delete actionToCombo[action];
      } else {
        const key = norm.join(',');
        // Solo sustituye otra acción si coincide exactamente la misma combinación
        for (const [otherAct, otherCombo] of Object.entries(actionToCombo)) {
          if (otherAct !== action && otherCombo.join(',') === key) delete actionToCombo[otherAct];
        }
        actionToCombo[action] = norm;
      }
    }
    this.padBindings = Object.entries(actionToCombo)
      .map(([action, buttons]) => ({ action, buttons, key: buttons.join(',') }))
      .sort((a, b) => (b.buttons.length - a.buttons.length) || a.action.localeCompare(b.action));
    this.padMap = {};
    for (const entry of this.padBindings) {
      if (entry.buttons.length === 1) this.padMap[entry.buttons[0]] = entry.action;
    }
  }

  setGamepadConfig({ preset, bindings, dpadMove } = {}) {
    if (preset && GAMEPAD_PRESETS[preset]) this.gamepadPreset = preset;
    if (bindings && typeof bindings === 'object') this.gamepadBindings = { ...bindings };
    if (dpadMove !== undefined) this.gamepadDpadMove = !!dpadMove;
    this.applyGamepadBindings();
    this.padKeys.clear();
  }

  gamepadBindingsMap() {
    const out = {};
    for (const entry of this.padBindings) {
      out[entry.action] = serializeGamepadBinding(entry.buttons);
    }
    return out;
  }

  hasCustomGamepadBindings() {
    return Object.keys(this.gamepadBindings).length > 0;
  }

  rebindGamepad(action, btnOrCombo) {
    const norm = normalizeGamepadBinding(btnOrCombo);
    if (!action || !norm) return;
    const newKey = norm.join(',');
    const prevEntry = this.padBindings.find((e) => e.key === newKey && e.action !== action);
    const oldEntry = this.padBindings.find((e) => e.action === action);
    if (prevEntry && oldEntry) {
      this.gamepadBindings[prevEntry.action] = serializeGamepadBinding(oldEntry.buttons);
    } else if (prevEntry) {
      this.gamepadBindings[prevEntry.action] = -1;
    }
    this.gamepadBindings[action] = serializeGamepadBinding(norm);
    this.applyGamepadBindings();
    this.padKeys.clear();
  }

  clearGamepadBinding(action) {
    if (!action) return;
    this.gamepadBindings[action] = -1;
    this.applyGamepadBindings();
    this.padKeys.clear();
  }

  restoreGamepadDefaults(preset) {
    if (preset && GAMEPAD_PRESETS[preset]) this.gamepadPreset = preset;
    this.gamepadBindings = {};
    this.applyGamepadBindings();
    this.padKeys.clear();
  }

  captureNextGamepadButton(cb, onPreview = null) {
    this.padListener = cb || null;
    this.padPreviewListener = cb && typeof onPreview === 'function' ? onPreview : null;
    this._captureCombo.clear();
    this._captureStarted = false;
    this._captureIgnore.clear();
    if (typeof navigator !== 'undefined' && navigator.getGamepads) {
      const gp = this.getActiveGamepad();
      if (gp && gp.buttons) {
        for (let i = 0; i < gp.buttons.length && i < this._prevRawPad.length; i++) {
          const b = gp.buttons[i];
          const down = !!(b && (b.pressed || b.value > 0.45));
          this._prevRawPad[i] = down ? 1 : 0;
          if (down) this._captureIgnore.add(i);
        }
      }
    }
  }

  getActiveGamepad() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    if (!pads) return null;
    const direct = pads[this.padIndex];
    if (direct && direct.connected) return direct;
    if (this.padIndex === 0 && !this.splitMode) {
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i].connected) return pads[i];
      }
    }
    return null;
  }

  connectedGamepadName() {
    const gp = this.getActiveGamepad();
    return gp ? gp.id : '';
  }

  setSplitMode(on) {
    this.splitMode = !!on;
    this.applyBindings();
    this.reset();
  }

  /** Escucha pulsaciones de acción (para menús, pausa, saltar repeticiones). */
  onAction(fn) {
    this.listeners.push(fn);
    return () => {
      const i = this.listeners.indexOf(fn);
      if (i >= 0) this.listeners.splice(i, 1);
    };
  }

  onKey(e, down) {
    const t = e.target;
    const tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t?.isContentEditable) return;
    const a = this.keymap[e.code];
    if (!a) return;
    e.preventDefault();
    this.padUsing = false;
    if (down) {
      if (!this.keys.has(a)) {
        this.keys.add(a);
        if (!e.repeat) {
          this.pressedQ.add(a);
          for (const fn of this.listeners.slice()) fn(a, e);
        }
      }
    } else {
      this.keys.delete(a);
      this.releasedQ.add(a);
    }
  }

  onMouse(e, down) {
    if (e.button !== 0 && e.button !== 2) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, label, button, #ui:not([hidden])')) return;
    if (down) {
      const now = typeof performance !== 'undefined' ? performance.now() : 0;
      if ((typeof document !== 'undefined' && !document.hasFocus()) || now - this._focusedAt < 220) return;
      if (t && t.id !== 'gl') return;
    }
    const code = e.button === 0 ? 'MouseLeft' : 'MouseRight';
    this.onKey({
      code,
      target: e.target,
      repeat: false,
      preventDefault: () => e.preventDefault(),
    }, down);
  }

  setTouchMove(x, z) {
    const m = Math.hypot(x, z);
    if (m > 1) {
      this._touchMove.x = x / m;
      this._touchMove.z = z / m;
    } else {
      this._touchMove.x = x;
      this._touchMove.z = z;
    }
  }

  setTouchAction(action, down) {
    if (!action) return;
    this.padUsing = false;
    if (down) {
      if (!this.touchKeys.has(action)) {
        this.touchKeys.add(action);
        this.pressedQ.add(action);
        for (const fn of this.listeners.slice()) fn(action, null);
      }
    } else if (this.touchKeys.has(action)) {
      this.touchKeys.delete(action);
      this.releasedQ.add(action);
    }
  }

  pollGamepad() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - this._lastPadPoll < 6) return;
    this._lastPadPoll = now;
    const gp = this.getActiveGamepad();
    if (!gp) {
      if (this.padKeys.size) this.padKeys.clear();
      this._padMove.x = 0;
      this._padMove.z = 0;
      this._rsActive = false;
      return;
    }

    // Modo captura para asignar uno o varios botones (combo) del mando desde el menú Controles
    if (this.padListener && gp.buttons) {
      let anyActiveDown = false;
      let comboChanged = false;
      for (let i = 0; i < gp.buttons.length && i < this._prevRawPad.length; i++) {
        const b = gp.buttons[i];
        const down = !!(b && (b.pressed || b.value > 0.45));
        const was = this._prevRawPad[i] === 1;
        this._prevRawPad[i] = down ? 1 : 0;
        if (!down) {
          this._captureIgnore.delete(i);
          continue;
        }
        if (this._captureIgnore.has(i)) continue;
        anyActiveDown = true;
        if (!was && !this._captureCombo.has(i) && this._captureCombo.size < 4) {
          this._captureCombo.add(i);
          this._captureStarted = true;
          comboChanged = true;
        }
      }
      if (comboChanged && this.padPreviewListener) {
        this.padPreviewListener(Array.from(this._captureCombo));
      }
      if (this._captureStarted && !anyActiveDown) {
        const result = Array.from(this._captureCombo).sort((a, b) => a - b);
        const cb = this.padListener;
        this.padListener = null;
        this.padPreviewListener = null;
        this._captureCombo.clear();
        this._captureStarted = false;
        this._captureIgnore.clear();
        this.padUsing = true;
        cb(serializeGamepadBinding(result));
      }
      return;
    }

    if (gp.buttons) {
      for (let i = 0; i < gp.buttons.length && i < this._prevRawPad.length; i++) {
        const b = gp.buttons[i];
        this._prevRawPad[i] = b && (b.pressed || b.value > 0.45) ? 1 : 0;
      }
    }

    // Stick izquierdo con zona muerta radial progresiva + soporte opcional de cruceta
    const rawX = gp.axes[0] || 0;
    const rawZ = gp.axes[1] || 0;
    const rawMag = Math.hypot(rawX, rawZ);
    let mx = 0, mz = 0;
    if (rawMag > 0.20) {
      const scaled = Math.min(1, (rawMag - 0.20) / 0.80);
      mx = (rawX / rawMag) * scaled;
      mz = (rawZ / rawMag) * scaled;
      this.padUsing = true;
    } else if (this.gamepadDpadMove || !this.padBindings.some((e) => e.buttons.some((b) => b >= 12 && b <= 15))) {
      const hatX = gp.axes?.[6] || 0;
      const hatZ = gp.axes?.[7] || 0;
      const dx = (gp.buttons[15]?.pressed || hatX > 0.5 ? 1 : 0) - (gp.buttons[14]?.pressed || hatX < -0.5 ? 1 : 0);
      const dz = (gp.buttons[13]?.pressed || hatZ > 0.5 ? 1 : 0) - (gp.buttons[12]?.pressed || hatZ < -0.5 ? 1 : 0);
      if (dx || dz) {
        const dm = Math.hypot(dx, dz) || 1;
        mx = dx / dm;
        mz = dz / dm;
        this.padUsing = true;
      }
    }
    this._padMove.x = mx;
    this._padMove.z = mz;

    // Stick derecho: flick para activar regates FIFA (skill)
    const rx = gp.axes[2] || 0;
    const rz = gp.axes[3] || 0;
    const rMag = Math.hypot(rx, rz);
    let rsSkillEdge = false;
    if (rMag > 0.68) {
      if (!this._rsActive) {
        this._rsActive = true;
        this._rsDir.x = rx / rMag;
        this._rsDir.z = rz / rMag;
        rsSkillEdge = true;
        this.padUsing = true;
      }
    } else if (rMag < 0.42) {
      this._rsActive = false;
    }

    const rawDown = gp.buttons
      ? Array.from(gp.buttons, (btn) => !!(btn && (btn.pressed || btn.value > 0.45)))
      : [];
    const consumed = new Set();
    const nextDown = new Set();
    // Prioriza combinaciones más largas y consume sus botones para evitar disparos dobles
    for (const entry of this.padBindings) {
      const btns = entry.buttons;
      let match = true;
      for (let i = 0; i < btns.length; i++) {
        const b = btns[i];
        if (!rawDown[b] || consumed.has(b)) { match = false; break; }
      }
      if (match) {
        nextDown.add(entry.action);
        this.padUsing = true;
        for (let i = 0; i < btns.length; i++) consumed.add(btns[i]);
      }
    }
    if (rsSkillEdge) {
      this._rsSkill = true;
      this.pressedQ.add('skill');
      for (const fn of this.listeners.slice()) fn('skill', null);
    }
    for (const a of nextDown) {
      if (!this.padKeys.has(a)) {
        this.padKeys.add(a);
        this.pressedQ.add(a);
        for (const fn of this.listeners.slice()) fn(a, null);
      }
    }
    for (const a of Array.from(this.padKeys)) {
      if (!nextDown.has(a)) {
        this.padKeys.delete(a);
        this.releasedQ.add(a);
      }
    }
  }

  /** Resincroniza el mando al abrir un menú para evitar pulsaciones fantasma. */
  resetMenuPad() {
    this._menuPadFresh = true;
    this._menuNavDir = null;
    this._menuNavNextAt = 0;
  }

  /**
   * Navegación global de menús con mando: cruceta / stick izquierdo con repetición
   * y botones A(confirm), B(back), X(alt), Y/△(special), LB/RB(prevTab/nextTab), Start(start).
   */
  pollMenuNav(now) {
    if (typeof navigator === 'undefined' || !navigator.getGamepads || this.padListener) return null;
    const gp = this.getActiveGamepad();
    if (!gp || !gp.buttons) {
      this._menuNavDir = null;
      return null;
    }
    const ts = typeof now === 'number' && Number.isFinite(now)
      ? now
      : (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const pressed = (i) => {
      const b = gp.buttons[i];
      return !!(b && (b.pressed || b.value > 0.45));
    };
    if (this._menuPadFresh) {
      for (let i = 0; i < gp.buttons.length && i < this._menuPadPrev.length; i++) {
        this._menuPadPrev[i] = pressed(i) ? 1 : 0;
      }
      this._menuPadFresh = false;
      this._menuNavDir = null;
      return null;
    }
    const edges = [];
    for (let i = 0; i < gp.buttons.length && i < this._menuPadPrev.length; i++) {
      const d = pressed(i) ? 1 : 0;
      if (d && !this._menuPadPrev[i]) edges.push(i);
      this._menuPadPrev[i] = d;
    }
    if (edges.length) this.padUsing = true;
    if (edges.includes(0)) return 'confirm';
    if (edges.includes(1)) return 'back';
    if (edges.includes(3)) return 'special';
    if (edges.includes(2)) return 'alt';
    if (edges.includes(4)) return 'prevTab';
    if (edges.includes(5)) return 'nextTab';
    if (edges.includes(9)) return 'start';

    const ax = gp.axes?.[0] || 0;
    const az = gp.axes?.[1] || 0;
    const hatX = gp.axes?.[6] || 0;
    const hatZ = gp.axes?.[7] || 0;
    let dir = null;
    if (pressed(12) || az < -0.48 || hatZ < -0.5) dir = 'up';
    else if (pressed(13) || az > 0.48 || hatZ > 0.5) dir = 'down';
    else if (pressed(14) || ax < -0.48 || hatX < -0.5) dir = 'left';
    else if (pressed(15) || ax > 0.48 || hatX > 0.5) dir = 'right';

    if (!dir) {
      this._menuNavDir = null;
      return null;
    }
    this.padUsing = true;
    if (dir !== this._menuNavDir) {
      this._menuNavDir = dir;
      this._menuNavNextAt = ts + 320;
      return dir;
    }
    if (ts >= this._menuNavNextAt) {
      this._menuNavNextAt = ts + 120;
      return dir;
    }
    return null;
  }

  reset() {
    this.keys.clear();
    this.padKeys.clear();
    this.touchKeys.clear();
    this.pressedQ.clear();
    this.releasedQ.clear();
    this._touchMove.x = 0;
    this._touchMove.z = 0;
    this._rsActive = false;
    this._rsSkill = false;
  }

  activeSet() {
    if (!this.padKeys.size && !this.touchKeys.size) return this.keys;
    const s = new Set(this.keys);
    for (const a of this.padKeys) s.add(a);
    for (const a of this.touchKeys) s.add(a);
    return s;
  }

  down(a) {
    return this.enabled && (this.keys.has(a) || this.padKeys.has(a) || this.touchKeys.has(a));
  }
  isPadDown(a) { return this.enabled && this.padKeys.has(a); }
  pressed(a) { return this.enabled && this.pressedQ.has(a); }
  released(a) { return this.enabled && this.releasedQ.has(a); }

  bindings() {
    const out = {};
    for (const [code, action] of Object.entries(this.keymap)) out[action] = code;
    return out;
  }

  rebind(action, code) {
    if (!action || !code) return;
    this.customBindings[action] = code;
    this.applyBindings();
    this.reset();
  }

  restoreDefaults() {
    this.customBindings = {};
    this.applyBindings();
    this.reset();
  }

  /** Dirección de movimiento en el plano del campo (X a la derecha, Z hacia la cámara). */
  get move() {
    const m = this._move;
    if (!this.enabled) { m.x = 0; m.z = 0; return m; }
    let x = (this.keys.has('right') ? 1 : 0) - (this.keys.has('left') ? 1 : 0);
    let z = (this.keys.has('down') ? 1 : 0) - (this.keys.has('up') ? 1 : 0);
    if (x && z) { x *= Math.SQRT1_2; z *= Math.SQRT1_2; }
    if (!x && !z && (this._padMove.x || this._padMove.z)) {
      x = this._padMove.x;
      z = this._padMove.z;
    }
    if (!x && !z && (this._touchMove.x || this._touchMove.z)) {
      x = this._touchMove.x;
      z = this._touchMove.z;
    }
    m.x = x; m.z = z;
    return m;
  }

  /** Se llama al final de cada paso de simulación que ha leído la entrada. */
  endStep() {
    this.pressedQ.clear();
    this.releasedQ.clear();
    this._rsSkill = false;
  }

  dispose() {
    window.removeEventListener('keydown', this._down);
    window.removeEventListener('keyup', this._up);
    if (this.allowMouse) {
      window.removeEventListener('mousedown', this._mouseDown);
      window.removeEventListener('mouseup', this._mouseUp);
      window.removeEventListener('contextmenu', this._contextMenu);
    }
    window.removeEventListener('focus', this._focus);
    window.removeEventListener('blur', this._blur);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this._vis);
  }
}
