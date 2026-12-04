// Entrada de teclado, mando (Gamepad API) y controles táctiles en pantalla.
// Traduce teclas físicas, botones del mando y gestos táctiles a acciones del juego.

export const DEFAULT_KEYMAP = {
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
  Space: 'pass',
  AltLeft: 'through', AltRight: 'through', KeyV: 'through',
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
  ControlLeft: 'oneTwo', ControlRight: 'oneTwo',
  KeyT: 'gkRush',
  Tab: 'camNext',
  Digit1: 'mentDown',
  Digit2: 'mentUp',
  Digit3: 'offsideTrap',
  Digit4: 'teamPress',
  Digit5: 'tacticPreset',
  KeyN: 'resetDrill',
  KeyY: 'slowmo',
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
  Escape: 'pause',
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

export const CONTROLS_HELP = {
  ataque: [
    ['W A S D', 'Moverse'],
    ['SHIFT / SHIFT × 2', 'Sprint / Autopase y auto-caño'],
    ['SHIFT + dir. al recibir', 'Control orientado hacia el espacio'],
    ['ESPACIO o CLIC IZQ.', 'Pase (× 2 = picado · giro = rabona/tacón)'],
    ['CTRL + ESPACIO / ALT', 'Pase en pared (1-2 con desmarque)'],
    ['ALT o V / C + ALT', 'Pase al hueco / Hueco bombeado'],
    ['H', 'Lanzar desmarque de un compañero'],
    ['R / R × 2 / C + R', 'Centro / Centro raso tenso (buscapies)'],
    ['E o CLIC DER.', 'Disparo (zona dorada = tiro perfecto)'],
    ['E → ESPACIO o X', 'Amago de tiro (cancelar disparo)'],
    ['E × 2', 'Tiro raso potente'],
    ['G (mantener)', 'Disparo potente / Folha seca'],
    ['B (mantener)', 'Trivela / Disparo de exterior'],
    ['C + E', 'Disparo colocado con efecto'],
    ['F', 'Vaselina'],
    ['C / C + dir.', 'Proteger balón / Regate técnico ágil'],
    ['X / SHIFT+C', 'Recorte / Super Cancel (sin balón)'],
    ['Z + dirección', 'Regates: Croqueta · Ruleta · Elástico · Espuela · Sombrero'],
  ],
  defensa: [
    ['Q', 'Cambiar de jugador (prioriza último hombre)'],
    ['ESPACIO / C + ESPACIO', 'Entrada / Carga de hombro física'],
    ['E', 'Entrada deslizante / Cabezazo'],
    ['J', 'Salto manual / Disputa aérea'],
    ['R', 'Despeje / Salto de cabeza'],
    ['C', 'Contención (jockey defensivo)'],
    ['ALT o V', 'Presión de un compañero'],
    ['X o SHIFT+C', 'Super Cancel (anular acción en cola)'],
    ['T', 'Salida manual del portero'],
    ['TAB', 'Cambiar cámara en directo'],
    ['1-4 / 5', 'Mentalidad · Trampa FJ · Presión / Plan táctico'],
    ['ESC', 'Pausa'],
  ],
  p2: [
    ['FLECHAS', 'Moverse'],
    ['SHIFT DER.', 'Sprint'],
    ['K', 'Pase / Entrada / Cabeza'],
    ['L', 'Disparo / Deslizante / Cabezazo'],
    ['I', 'Pase elevado / Centro / Despeje aéreo'],
    ['N', 'Salto manual / Disputa aérea'],
    ['O', 'Pase al hueco / Presión compañero'],
    ['U', 'Cambiar de jugador'],
    ['Y', 'Salida manual del portero'],
    ['P', 'Proteger / Contención / Colocado (P+L)'],
    ['M / , / .', 'Regate / Habilidad / Vaselina'],
    ['/', 'Disparo potente'],
  ],
};

const GP_BUTTONS = {
  0: 'pass',
  1: 'shoot',
  2: 'lob',
  3: 'through',
  4: 'switch',
  5: 'sprint',
  6: 'shield',
  7: 'gkRush',
  9: 'pause',
};

export class Input {
  constructor(bindings = {}, opts = {}) {
    this.customBindings = bindings || {};
    this.baseKeymap = opts.keymap ? { ...opts.keymap } : { ...DEFAULT_KEYMAP };
    this.allowMouse = opts.mouse !== false;
    this.padIndex = opts.padIndex ?? 0;
    this.splitMode = false;
    this.keymap = {};
    this.applyBindings();
    this.keys = new Set();
    this.padKeys = new Set();
    this.touchKeys = new Set();
    this.pressedQ = new Set();
    this.releasedQ = new Set();
    this.enabled = true;
    this._move = { x: 0, z: 0 };
    this._padMove = { x: 0, z: 0 };
    this._touchMove = { x: 0, z: 0 };
    this._lastPadPoll = -1;
    this.listeners = [];
    this._down = (e) => this.onKey(e, true);
    this._up = (e) => this.onKey(e, false);
    this._mouseDown = (e) => { if (this.allowMouse && !this.splitMode) this.onMouse(e, true); };
    this._mouseUp = (e) => { if (this.allowMouse && !this.splitMode) this.onMouse(e, false); };
    this._contextMenu = (e) => { if (this.allowMouse) e.preventDefault(); };
    this._blur = () => this.reset();
    window.addEventListener('keydown', this._down);
    window.addEventListener('keyup', this._up);
    if (this.allowMouse) {
      window.addEventListener('mousedown', this._mouseDown);
      window.addEventListener('mouseup', this._mouseUp);
      window.addEventListener('contextmenu', this._contextMenu);
    }
    window.addEventListener('blur', this._blur);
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
    const pads = navigator.getGamepads();
    const gp = pads ? pads[this.padIndex] : null;
    if (!gp || !gp.connected) {
      if (this.padKeys.size) this.padKeys.clear();
      this._padMove.x = 0;
      this._padMove.z = 0;
      return;
    }
    const ax = gp.axes[0] || 0;
    const az = gp.axes[1] || 0;
    const dx = (gp.buttons[15]?.pressed ? 1 : 0) - (gp.buttons[14]?.pressed ? 1 : 0);
    const dz = (gp.buttons[13]?.pressed ? 1 : 0) - (gp.buttons[12]?.pressed ? 1 : 0);
    let mx = Math.abs(ax) > 0.2 ? ax : dx;
    let mz = Math.abs(az) > 0.2 ? az : dz;
    const mag = Math.hypot(mx, mz);
    if (mag > 1) { mx /= mag; mz /= mag; }
    this._padMove.x = mx;
    this._padMove.z = mz;

    const nextDown = new Set();
    for (const [idxStr, action] of Object.entries(GP_BUTTONS)) {
      const btn = gp.buttons[Number(idxStr)];
      if (btn && (btn.pressed || btn.value > 0.45)) nextDown.add(action);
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

  reset() {
    this.keys.clear();
    this.padKeys.clear();
    this.touchKeys.clear();
    this.pressedQ.clear();
    this.releasedQ.clear();
    this._touchMove.x = 0;
    this._touchMove.z = 0;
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
  }

  dispose() {
    window.removeEventListener('keydown', this._down);
    window.removeEventListener('keyup', this._up);
    if (this.allowMouse) {
      window.removeEventListener('mousedown', this._mouseDown);
      window.removeEventListener('mouseup', this._mouseUp);
      window.removeEventListener('contextmenu', this._contextMenu);
    }
    window.removeEventListener('blur', this._blur);
  }
}
