// Cliente WebSocket para el Modo Carrera Cooperativo (2 jugadores creados: mismo club o rivales).
// Reutiliza el endpoint /ws del servidor existente (server.js).

export function buildCoopPlayerSummary(career) {
  const p = career?.player || {};
  const cs = p.careerStats || {};
  return {
    name: p.name || 'Jugador',
    short: p.short || 'Jugador',
    pos: p.pos || 'CAM',
    ovr: p.ovr || 70,
    clubId: career?.clubId || '',
    goals: cs.goals || 0,
    assists: cs.assists || 0,
    apps: cs.apps || 0,
    rating: p.seasonStats?.avgRating || 0,
  };
}

export class CoopCareerClient {
  constructor() {
    this.ws = null;
    this.room = null;
    this.role = null;
    this.status = 'idle'; // idle | connecting | connected | error
    this.lastNotice = '';
    this.lastError = '';
    this.onUpdate = null;
    this.onLaunchMatch = null;
  }

  _wsUrl() {
    if (typeof window === 'undefined') return 'ws://localhost:3000/ws';
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve(true);
    }
    this.status = 'connecting';
    this.lastError = '';
    return new Promise((resolve) => {
      try {
        const ws = new WebSocket(this._wsUrl());
        this.ws = ws;
        const timer = setTimeout(() => {
          if (ws.readyState !== WebSocket.OPEN) {
            this.status = 'error';
            this.lastError = 'No se pudo conectar al servidor cooperativo.';
            resolve(false);
          }
        }, 4500);
        ws.onopen = () => {
          clearTimeout(timer);
          this.status = 'connected';
          resolve(true);
        };
        ws.onmessage = (ev) => {
          let msg;
          try { msg = JSON.parse(String(ev.data)); } catch { return; }
          if (!msg || typeof msg.type !== 'string') return;
          if (msg.type === 'coop:created' || msg.type === 'coop:joined') {
            this.room = msg.room;
            this.role = msg.role;
            this.lastError = '';
            this.lastNotice = msg.type === 'coop:created' ? `Sala ${msg.room.id} creada.` : `Unido a la sala ${msg.room.id}.`;
            this.onUpdate?.(this.getState());
          } else if (msg.type === 'coop:updated') {
            this.room = msg.room;
            if (msg.notice) this.lastNotice = msg.notice;
            this.onUpdate?.(this.getState());
          } else if (msg.type === 'coop:closed') {
            this.room = null;
            this.role = null;
            this.lastNotice = msg.reason || 'Sala cerrada.';
            this.onUpdate?.(this.getState());
          } else if (msg.type === 'coop:error') {
            this.lastError = msg.message || 'Error en sala cooperativa.';
            this.onUpdate?.(this.getState());
          } else if (msg.type === 'coop:match_launch') {
            this.onLaunchMatch?.(msg);
          }
        };
        ws.onclose = () => {
          clearTimeout(timer);
          if (this.status === 'connected') this.status = 'idle';
          this.ws = null;
          this.onUpdate?.(this.getState());
        };
        ws.onerror = () => {
          clearTimeout(timer);
          this.status = 'error';
          this.lastError = 'Error de conexión WebSocket.';
          resolve(false);
        };
      } catch {
        this.status = 'error';
        this.lastError = 'WebSocket no disponible en este entorno.';
        resolve(false);
      }
    });
  }

  _send(payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(payload));
    return true;
  }

  async createRoom(career, mode = 'same_club') {
    const ok = await this.connect();
    if (!ok) {
      this.onUpdate?.(this.getState());
      return false;
    }
    return this._send({
      type: 'coop:create',
      mode: mode === 'rival' ? 'rival' : 'same_club',
      season: career?.season || 1,
      week: career?.week || 1,
      player: buildCoopPlayerSummary(career),
    });
  }

  async joinRoom(roomId, career) {
    const clean = String(roomId || '').replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      this.lastError = 'Introduce el código de 6 dígitos.';
      this.onUpdate?.(this.getState());
      return false;
    }
    const ok = await this.connect();
    if (!ok) {
      this.onUpdate?.(this.getState());
      return false;
    }
    return this._send({
      type: 'coop:join',
      roomId: clean,
      player: buildCoopPlayerSummary(career),
    });
  }

  sync(career) {
    if (!this.room) return false;
    return this._send({
      type: 'coop:sync',
      season: career?.season || 1,
      week: career?.week || 1,
      player: buildCoopPlayerSummary(career),
    });
  }

  logMatch(career, fx, perf) {
    if (!this.room || !fx) return false;
    return this._send({
      type: 'coop:log_match',
      season: career?.season || 1,
      week: fx.week || career?.week || 1,
      opponent: fx.opponentShort || fx.opponentName || 'Rival',
      scoreFor: fx.scoreFor ?? 0,
      scoreAgainst: fx.scoreAgainst ?? 0,
      goals: perf?.goals || 0,
      assists: perf?.assists || 0,
      rating: perf?.rating || 6.5,
    });
  }

  startMatch(awayId = null) {
    if (!this.room || this.role !== 'host') return false;
    return this._send({ type: 'coop:start_match', awayId });
  }

  leave() {
    this._send({ type: 'coop:leave' });
    this.room = null;
    this.role = null;
    this.lastNotice = '';
    this.onUpdate?.(this.getState());
  }

  getState() {
    return {
      status: this.status,
      room: this.room,
      role: this.role,
      notice: this.lastNotice,
      error: this.lastError,
    };
  }
}

export const coopCareerClient = new CoopCareerClient();
