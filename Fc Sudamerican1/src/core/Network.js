// Transporte P2P para partidas: PeerJS solo mueve entradas y snapshots.
// La simulación y las reglas siguen ejecutándose exclusivamente en el host.

const PEER_URL = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js';

function loadPeer() {
  if (window.Peer) return Promise.resolve(window.Peer);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = PEER_URL;
    script.onload = () => window.Peer ? resolve(window.Peer) : reject(new Error('PeerJS no está disponible'));
    script.onerror = () => reject(new Error('No se pudo cargar PeerJS'));
    document.head.appendChild(script);
  });
}

export class NetworkInput {
  constructor() {
    this.keys = new Set();
    this.pressedQ = new Set();
    this.releasedQ = new Set();
    this.enabled = true;
    this._move = { x: 0, z: 0 };
  }
  apply(message) {
    this.keys = new Set(message.keys || []);
    this.pressedQ = new Set(message.pressed || []);
    this.releasedQ = new Set(message.released || []);
  }
  down(a) { return this.enabled && this.keys.has(a); }
  pressed(a) { return this.enabled && this.pressedQ.has(a); }
  released(a) { return this.enabled && this.releasedQ.has(a); }
  get move() {
    const x = (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0);
    const z = (this.down('down') ? 1 : 0) - (this.down('up') ? 1 : 0);
    const k = x && z ? Math.SQRT1_2 : 1;
    this._move.x = x * k; this._move.z = z * k;
    return this._move;
  }
  endStep() {
    this.pressedQ.clear();
    this.releasedQ.clear();
  }
}

export class Network {
  constructor(game) {
    this.game = game;
    this.peer = null;
    this.conn = null;
    this.role = null;
    this.remoteInput = new NetworkInput();
    this.lastSend = 0;
    this.status = 'Desconectado';
    this.onStatus = null;
  }

  report(status) {
    this.status = status;
    if (this.onStatus) this.onStatus(status);
  }

  async host(name = 'Partida amistosa') {
    const Peer = await loadPeer();
    this.close();
    this.role = 'host';
    this.roomName = String(name).trim().slice(0, 24) || 'Partida amistosa';
    let opened = false;
    for (let attempt = 0; attempt < 5 && !opened; attempt++) {
      const id = String(100000 + Math.floor(Math.random() * 900000));
      this.peer = new Peer(id);
      try {
        await new Promise((resolve, reject) => {
          this.peer.once('open', () => {
            this.roomId = id;
            this.report(`Sala "${this.roomName}" · código ${id}`);
            opened = true;
            resolve();
          });
          this.peer.once('error', reject);
          this.peer.on('connection', (c) => this.accept(c));
        });
      } catch (error) {
        this.peer.destroy();
        this.peer = null;
        if (error.type !== 'unavailable-id') throw error;
      }
    }
    if (!opened) throw new Error('No se pudo reservar un código corto para la sala');
    return this.roomId;
  }

  async join(id) {
    const Peer = await loadPeer();
    this.close();
    this.role = 'guest';
    const roomId = String(id).trim();
    if (!/^\d{6}$/.test(roomId)) throw new Error('El código debe tener 6 números');
    this.peer = new Peer();
    await new Promise((resolve, reject) => {
      this.peer.on('open', () => {
        const c = this.peer.connect(roomId, { reliable: true });
        c.on('open', () => { this.accept(c); resolve(); });
        c.on('error', reject);
      });
      this.peer.on('error', reject);
    });
  }

  accept(conn) {
    this.conn = conn;
    conn.on('data', (message) => this.receive(message));
    conn.on('close', () => this.report('El otro jugador se desconectó'));
    this.report(this.role === 'host' ? 'Jugador conectado' : 'Conectado al host');
    if (this.role === 'host' && this.game.lastCfg) this.send({
      type: 'match', cfg: this.game.lastCfg, roomName: this.roomName, roomId: this.roomId,
    });
  }

  send(message) {
    if (this.conn && this.conn.open) this.conn.send(message);
  }

  receive(message) {
    if (message.type === 'input' && this.role === 'host') {
      this.remoteInput.apply(message);
      return;
    }

    if (message.type === 'match' && this.role === 'guest') {
      this.game.startMatch({ ...message.cfg, networkRole: 'guest', roomName: message.roomName });
      return;
    }
    if (message.type === 'snapshot' && this.role === 'guest') this.applySnapshot(message);
  }

  update(dt, now, match) {
    if (!this.conn || !this.conn.open) return;
    if (this.role === 'guest') {
      if (now - this.lastSend < 50) return;
      this.lastSend = now;
      const input = this.game.input;
      this.send({
        type: 'input',
        keys: Array.from(input.keys),
        pressed: Array.from(input.pressedQ),
        released: Array.from(input.releasedQ),
      });
    } else if (this.role === 'host' && match && now - this.lastSend >= 50) {
      this.lastSend = now;
      this.send({ type: 'snapshot', ...snapshot(match) });
    }
  }

  applySnapshot(s) {
    const m = this.game.match;
    if (!m || !s.players) return;
    m.clock = s.clock;
    m.time = s.time;
    m.half = s.half;
    m.state = s.state;
    m.teams[0].score = s.score[0];
    m.teams[1].score = s.score[1];
    m.ball.x = s.ball.x; m.ball.y = s.ball.y; m.ball.z = s.ball.z;
    m.ball.vx = s.ball.vx; m.ball.vy = s.ball.vy; m.ball.vz = s.ball.vz;
    for (let i = 0; i < s.players.length; i++) {
      const p = m.roster[i], q = s.players[i];
      if (!p || !q) continue;
      p.x = q.x; p.y = q.y; p.z = q.z; p.vx = q.vx; p.vz = q.vz;
      p.facing = q.facing; p.state = q.state; p.runPhase = q.runPhase;
    }
  }

  close() {
    if (this.peer) this.peer.destroy();
    this.peer = null; this.conn = null; this.role = null; this.roomId = ''; this.roomName = '';
    this.remoteInput = new NetworkInput();
    this.report('Desconectado');
  }
}

function snapshot(m) {
  return {
    clock: m.clock, time: m.time, half: m.half, state: m.state,
    score: [m.teams[0].score, m.teams[1].score],
    ball: { x: m.ball.x, y: m.ball.y, z: m.ball.z, vx: m.ball.vx, vy: m.ball.vy, vz: m.ball.vz },
    players: m.roster.map((p) => ({
      x: p.x, y: p.y, z: p.z, vx: p.vx, vz: p.vz,
      facing: p.facing, state: p.state, runPhase: p.runPhase,
    })),
  };
}
