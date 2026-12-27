// Cliente WebSocket para multijugador en tiempo real (estado autoritativo en el servidor).
// Gestiona salas, lista de lobbies, ping, envío de entradas y recepción de snapshots.

export class Network {
  constructor(game) {
    this.game = game;
    this.ws = null;
    this.role = null;       // 'host' | 'guest' | null
    this.room = null;
    this.rooms = [];
    this.connected = false;
    this.pingMs = null;
    this.jitterMs = 0;
    this._lastPingSample = null;
    this.status = 'Desconectado';
    this.lastSend = 0;
    this.pingTimer = null;
    this.inputSeq = 0;
    this.pendingPressed = new Set();
    this.pendingReleased = new Set();
    this.lastKeysKey = '';
    this.lastMvKey = '0,0';
    this._pendingRs = null;
    this.listeners = new Set();
    this._pendingConnect = null;
  }

  onMessage(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(msg) {
    for (const fn of Array.from(this.listeners)) fn(msg);
  }

  wsUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  async connect() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
    if (this.ws && this.ws.readyState >= WebSocket.CLOSING) {
      this.ws = null;
      this.connected = false;
    }
    if (this._pendingConnect) return this._pendingConnect;

    this.status = 'Conectando al servidor…';
    this.emit({ type: 'network:status', status: this.status, connected: false });

    this._pendingConnect = new Promise((resolve, reject) => {
      let ws;
      try {
        ws = new WebSocket(this.wsUrl());
      } catch {
        this.status = 'Error de conexión';
        this._pendingConnect = null;
        this.emit({ type: 'network:status', status: this.status, connected: false });
        reject(new Error('No se pudo abrir la conexión WebSocket.'));
        return;
      }
      this.ws = ws;
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          this._pendingConnect = null;
          this.status = 'Tiempo de espera agotado';
          this.emit({ type: 'network:status', status: this.status, connected: false });
          try { ws.close(); } catch { /* noop */ }
          reject(new Error('El servidor no respondió a tiempo. Inténtalo de nuevo.'));
        }
      }, 6500);

      ws.onopen = () => {
        clearTimeout(timer);
        this.connected = true;
        this.status = 'Conectado al servidor';
        this.startPing();
        settled = true;
        this._pendingConnect = null;
        this.emit({ type: 'network:status', status: this.status, connected: true });
        resolve();
      };

      ws.onmessage = (ev) => {
        let msg;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }
        this.handle(msg);
      };

      ws.onerror = () => {
        clearTimeout(timer);
        this.status = 'Error de conexión';
        this.emit({ type: 'network:status', status: this.status, connected: false });
        if (!settled) {
          settled = true;
          this._pendingConnect = null;
          reject(new Error('No se pudo conectar con el servidor WebSocket.'));
        }
      };

      ws.onclose = () => {
        clearTimeout(timer);
        this.connected = false;
        this.stopPing();
        if (this.ws === ws) this.ws = null;
        this._pendingConnect = null;
        if (this.role) {
          this.room = null;
          this.role = null;
          this.status = 'Desconectado del servidor';
          this.emit({ type: 'network:disconnected' });
        } else {
          this.status = 'Desconectado';
          this.emit({ type: 'network:status', status: this.status, connected: false });
        }
      };
    });

    return this._pendingConnect;
  }

  startPing() {
    this.stopPing();
    const beat = () => this.send({ type: 'ping', t: performance.now() });
    beat();
    this.pingTimer = setInterval(beat, 1200);
  }

  stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  send(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  handle(msg) {
    if (msg.type === 'pong') {
      const rtt = Math.max(1, performance.now() - msg.t);
      if (this._lastPingSample === null) {
        this._lastPingSample = rtt;
        this.pingMs = Math.round(rtt);
      } else {
        const diff = Math.abs(rtt - this._lastPingSample);
        this.jitterMs = this.jitterMs * 0.75 + diff * 0.25;
        // Ignora picos puntuales de GC local frente a la media reciente
        const clamped = rtt > this._lastPingSample * 2.5 + 25 ? this._lastPingSample + 15 : rtt;
        this._lastPingSample = this._lastPingSample * 0.68 + clamped * 0.32;
        this.pingMs = Math.max(1, Math.round(this._lastPingSample));
      }
      return;
    }
    if (msg.type === 'rooms:list') {
      this.rooms = msg.rooms || [];
    } else if (msg.type === 'room:created' || msg.type === 'room:joined') {
      this.role = msg.role;
      this.room = msg.room;
      this.status = `Sala ${msg.room.id}`;
    } else if (msg.type === 'room:peer_joined' || msg.type === 'room:peer_left' || msg.type === 'room:updated' || msg.type === 'room:returned_lobby') {
      this.room = msg.room;
    } else if (msg.type === 'room:closed') {
      this.room = null;
      this.role = null;
    } else if (msg.type === 'match:started') {
      this.inputSeq = 0;
      this.pendingPressed.clear();
      this.pendingReleased.clear();
      this.lastKeysKey = '';
      this.lastMvKey = '0,0';
      this._pendingRs = null;
      this.game.startOnlineMatch(msg.cfg);
    } else if (msg.type === 'match:snapshot') {
      this.game.applyOnlineSnapshot(msg);
      return;
    }
    this.emit(msg);
  }

  async listRooms() {
    await this.connect();
    this.send({ type: 'rooms:list' });
  }

  async createRoom(roomName, playerName, mode = 'normal') {
    await this.connect();
    this.send({ type: 'room:create', roomName, playerName, mode });
  }

  async joinRoom(roomId, playerName) {
    const cleanId = String(roomId || '').replace(/\D/g, '').slice(0, 6);
    await this.connect();
    this.send({ type: 'room:join', roomId: cleanId, playerName });
  }

  updateConfig(config) {
    this.send({ type: 'room:config', config });
  }

  setGuestTactics(tactics) {
    this.send({ type: 'room:guest_tactics', tactics });
  }

  setGuestKit(awayKit) {
    this.send({ type: 'room:guest_kit', awayKit });
  }

  sendLobbyChat(presetId) {
    this.send({ type: 'room:chat', presetId });
  }

  setReady(ready) {
    this.send({ type: 'room:ready', ready: !!ready });
  }

  startMatch() {
    this.send({ type: 'match:start' });
  }

  beginPlay() {
    this.send({ type: 'match:beginPlay' });
  }

  secondHalf() {
    this.send({ type: 'match:secondHalf' });
  }

  swapSides() {
    this.send({ type: 'room:swap_sides' });
  }

  restartMatch() {
    this.send({ type: 'match:restart' });
  }

  sendTactics(tactics) {
    this.send({ type: 'match:tactics', tactics });
  }

  sendSub(outId, benchId) {
    this.send({ type: 'match:sub', outId, benchId });
  }

  sendEmote(emoteId) {
    this.send({ type: 'match:emote', emoteId });
  }

  returnToLobby() {
    this.send({ type: 'match:lobby' });
  }

  captureInput(input) {
    if (!input || !this.role) return;
    for (const a of input.pressedQ) this.pendingPressed.add(a);
    for (const a of input.releasedQ) this.pendingReleased.add(a);
    if (input._rsSkill && input._rsDir) {
      this._pendingRs = [Math.round(input._rsDir.x * 100) / 100, Math.round(input._rsDir.z * 100) / 100];
    }
    input.endStep();
  }

  flushInput(now, input) {
    if (!this.role || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.captureInput(input);
    const keys = input.enabled ? Array.from(input.activeSet ? input.activeSet() : input.keys) : [];
    const mv = input.enabled ? input.move : { x: 0, z: 0 };
    const mx = Math.round((mv.x || 0) * 100) / 100;
    const mz = Math.round((mv.z || 0) * 100) / 100;
    const mvKey = `${mx},${mz}`;
    const keysKey = keys.join(',');
    const hasEdges = this.pendingPressed.size > 0 || this.pendingReleased.size > 0 || !!this._pendingRs;
    const changed = keysKey !== this.lastKeysKey || mvKey !== this.lastMvKey;
    if (!hasEdges && !changed && now - this.lastSend < 120) return;
    if (!hasEdges && this.ws.bufferedAmount > 32768) return;

    this.lastSend = now;
    this.lastKeysKey = keysKey;
    this.lastMvKey = mvKey;
    const payload = {
      type: 'match:input',
      seq: ++this.inputSeq,
      keys,
      pressed: Array.from(this.pendingPressed),
      released: Array.from(this.pendingReleased),
      mv: [mx, mz],
      pad: !!input.padUsing,
    };
    if (this._pendingRs) payload.rs = this._pendingRs;
    this.send(payload);
    this.pendingPressed.clear();
    this.pendingReleased.clear();
    this._pendingRs = null;
  }

  close() {
    if (this.ws && this.role) {
      this.send({ type: 'room:leave' });
    }
    this.role = null;
    this.room = null;
    this.inputSeq = 0;
    this._lastPingSample = null;
    this.pingMs = null;
    this.jitterMs = 0;
    this.pendingPressed.clear();
    this.pendingReleased.clear();
    this.lastKeysKey = '';
    this.lastMvKey = '0,0';
    this._pendingRs = null;
  }
}
