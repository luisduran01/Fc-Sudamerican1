import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';

import { SIM_DT, STATE } from './Fc Sudamerican1/src/core/Config.js';
import { TEAMS } from './Fc Sudamerican1/src/data/TeamsData.js';
import { FORMATIONS } from './Fc Sudamerican1/src/data/Formations.js';
import { tacticsFromStyle } from './Fc Sudamerican1/src/match/Tactics.js';
import { Match } from './Fc Sudamerican1/src/match/Match.js';
import { UserControl } from './Fc Sudamerican1/src/match/UserControl.js';
import { FRAME_SIZE } from './Fc Sudamerican1/src/match/Replay.js';
import { findPassTarget } from './Fc Sudamerican1/src/match/Actions.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(__dirname, 'Fc Sudamerican1');
const port = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.static(appDir, { extensions: ['html'] }));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (_req, res) => {
  res.sendFile(path.join(appDir, 'index.html'));
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

class ServerInput {
  constructor() {
    this.keys = new Set();
    this.pressedQ = new Set();
    this.releasedQ = new Set();
    this.enabled = true;
    this.pad = false;
    this.padUsing = false;
    this.mv = [0, 0];
    this._move = { x: 0, z: 0 };
    this._rsDir = { x: 0, z: 0 };
    this._rsSkill = false;
  }

  apply(msg) {
    if (!msg) return;
    if (Array.isArray(msg.keys)) this.keys = new Set(msg.keys);
    if (Array.isArray(msg.pressed)) for (const a of msg.pressed) this.pressedQ.add(a);
    if (Array.isArray(msg.released)) for (const a of msg.released) this.releasedQ.add(a);
    if (Array.isArray(msg.mv) && msg.mv.length >= 2) {
      const mx = Number(msg.mv[0]) || 0;
      const mz = Number(msg.mv[1]) || 0;
      const mag = Math.hypot(mx, mz);
      this.mv = mag > 1 ? [mx / mag, mz / mag] : [mx, mz];
    }
    if (msg.pad !== undefined) {
      this.pad = !!msg.pad;
      this.padUsing = !!msg.pad;
    }
    if (Array.isArray(msg.rs) && msg.rs.length >= 2) {
      this._rsDir.x = Number(msg.rs[0]) || 0;
      this._rsDir.z = Number(msg.rs[1]) || 0;
      this._rsSkill = true;
    }
  }

  reset() {
    this.keys.clear();
    this.pressedQ.clear();
    this.releasedQ.clear();
    this.mv = [0, 0];
    this._rsSkill = false;
  }

  down(a) { return this.enabled && this.keys.has(a); }
  isPadDown(a) { return this.enabled && this.pad && this.keys.has(a); }
  pressed(a) { return this.enabled && this.pressedQ.has(a); }
  released(a) { return this.enabled && this.releasedQ.has(a); }

  get move() {
    if (!this.enabled) {
      this._move.x = 0;
      this._move.z = 0;
      return this._move;
    }
    let x = (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0);
    let z = (this.down('down') ? 1 : 0) - (this.down('up') ? 1 : 0);
    if (x || z) {
      const k = x && z ? Math.SQRT1_2 : 1;
      this._move.x = x * k;
      this._move.z = z * k;
    } else {
      this._move.x = this.mv[0] || 0;
      this._move.z = this.mv[1] || 0;
    }
    return this._move;
  }

  endStep() {
    this.pressedQ.clear();
    this.releasedQ.clear();
    this._rsSkill = false;
  }
}

const rooms = new Map();

function send(ws, msg) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoomsList() {
  const list = [];
  for (const r of rooms.values()) {
    if (r.status === 'lobby' && !r.guest) {
      list.push({
        id: r.id,
        name: r.name,
        hostName: r.host.name,
        homeId: r.config.homeId,
        awayId: r.config.awayId,
      });
    }
  }
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN && !client._roomId) {
      send(client, { type: 'rooms:list', rooms: list });
    }
  }
}

function genRoomId() {
  for (let i = 0; i < 20; i++) {
    const id = String(100000 + Math.floor(Math.random() * 900000));
    if (!rooms.has(id)) return id;
  }
  return String(Date.now()).slice(-6);
}

function defaultConfig() {
  const h = TEAMS[0], a = TEAMS[1];
  return {
    homeId: h.id,
    awayId: a.id,
    homeKit: 'home',
    awayKit: 'auto',
    difficulty: 'normal',
    halfMinutes: 3,
    stadiumWeather: 'noche',
    turfCondition: 'auto',
    tiebreaker: 'none',
    homeTactics: tacticsFromStyle(h.style),
    awayTactics: tacticsFromStyle(a.style),
  };
}

function roomStatePayload(r) {
  return {
    id: r.id,
    name: r.name,
    status: r.status,
    hostName: r.host.name,
    guestName: r.guest ? r.guest.name : null,
    guestReady: r.guest ? !!r.guest.ready : false,
    config: r.config,
  };
}

function broadcastRoom(r, msg) {
  send(r.host?.ws, msg);
  if (r.guest) send(r.guest.ws, msg);
}

function stopMatchLoop(r) {
  if (r.timer) {
    clearInterval(r.timer);
    r.timer = null;
  }
  r.match = null;
}

function startMatchInRoom(r) {
  stopMatchLoop(r);
  const cfg = r.config;
  const home = TEAMS.find((t) => t.id === cfg.homeId) || TEAMS[0];
  let away = TEAMS.find((t) => t.id === cfg.awayId) || TEAMS[1];
  if (away.id === home.id) away = TEAMS.find((t) => t.id !== home.id) || TEAMS[1];

  const homeTactics = cfg.homeTactics && FORMATIONS[cfg.homeTactics.formation] ? cfg.homeTactics : tacticsFromStyle(home.style);
  const awayTactics = cfg.awayTactics && FORMATIONS[cfg.awayTactics.formation] ? cfg.awayTactics : tacticsFromStyle(away.style);

  r.host.input.reset();
  if (r.guest) r.guest.input.reset();

  const m = new Match({
    home,
    away,
    homeTactics,
    awayTactics,
    homeKit: cfg.homeKit || 'home',
    awayKit: cfg.awayKit === 'auto' ? undefined : cfg.awayKit,
    difficulty: cfg.difficulty || 'normal',
    halfMinutes: cfg.halfMinutes || 3,
    stadiumWeather: cfg.stadiumWeather || 'noche',
    turfCondition: cfg.turfCondition || 'auto',
    tiebreaker: cfg.tiebreaker || 'none',
    userSide: 0,
    remoteSide: r.guest ? 1 : null,
    external: true,
  });

  m.user = new UserControl(m, r.host.input, 0);
  if (r.guest) {
    m.remoteUser = new UserControl(m, r.guest.input, 1);
  }

  r.match = m;
  r.status = 'playing';
  r.frameBuf = new Float32Array(FRAME_SIZE);
  r.eventQueue = [];
  r.tickCount = 0;

  const q = (type, data) => {
    r.eventQueue.push({ type, data });
  };
  m.on('kick', (d) => q('kick', {
    speed: d.speed, type: d.type, perfect: !!d.perfect,
    kind: m.ball.shot && m.ball.shot.kind, spin: Math.round(Math.abs(m.ball.spinY || 0) * 100) / 100,
  }));
  m.on('feint', (d) => q('feint', { kind: d.kind, label: d.label, aerial: !!d.aerial, fromUser: !!d.fromUser }));
  m.on('bounce', (d) => q('bounce', { v: d.v, x: d.x, z: d.z }));
  m.on('netImpact', (d) => q('netImpact', { x: d.x, y: d.y, z: d.z, vx: d.vx, vy: d.vy, vz: d.vz }));
  m.on('net', (d) => q('net', { speed: d.speed }));
  m.on('post', (d) => q('post', { speed: d.speed, bar: !!d.bar }));
  m.on('whistle', (d) => q('whistle', { kind: d.kind }));
  m.on('tackleStart', (d) => q('tackleStart', { slide: !!d.slide }));
  m.on('tackle', (d) => {
    if (d.shoulder) q('shoulder', {});
    else if (d.pull) q('shirtPull', {});
  });
  m.on('quickRestart', (d) => q('quickRestart', { type: d.type, side: d.team.side }));
  m.on('dummy', (d) => { if (!d.pending) q('dummy', { victimShort: d.victim?.data?.short || '', side: d.team.side }); });
  m.on('shotDeflect', (d) => q('shotDeflect', { playerShort: d.player.data.short, speed: d.speed }));
  m.on('wrongFoot', (d) => q('wrongFoot', { gkShort: d.gk?.data?.short || '' }));
  m.on('streak', (d) => q('streak', { playerShort: d.player.data.short, gk: !!d.gk, reason: d.reason }));
  m.on('trap', () => q('trap', {}));
  m.on('block', (d) => q('block', { speed: d.speed }));
  m.on('touch', (d) => q('touch', { speed: d.speed }));
  m.on('shot', (d) => q('shot', {
    xg: d.xg, side: d.team.side, speedKmh: d.speedKmh, perfect: !!d.perfect,
    kind: d.kind, onTarget: !!d.onTarget, x: d.x, z: d.z, minute: m.minute() + 1,
  }));
  m.on('save', (d) => q('save', { claim: !!d.claim, wetSpill: !!d.wetSpill, kBlock: !!d.kBlock }));
  m.on('advantage', () => q('advantage', {}));
  m.on('cramp', (d) => q('cramp', { playerShort: d.player.data.short }));
  m.on('sub', (d) => q('sub', {
    side: d.side, slotIndex: d.slotIndex, benchLookIdx: d.benchLookIdx,
    outId: d.outPlayer.id, inId: d.inPlayer.id, outShort: d.outPlayer.short,
    inShort: d.inPlayer.short, subsUsed: d.subsUsed,
  }));
  m.on('tacticsChange', (d) => q('tacticsChange', { side: d.side, mentality: d.mentality }));
  m.on('tacticalCall', (d) => q('tacticalCall', { side: d.side, kind: d.kind, label: d.label || '' }));
  m.on('nutmeg', (d) => q('nutmeg', {
    victimShort: d.victim?.data?.short || '',
    passerShort: d.passer?.data?.short || '',
  }));
  m.on('shootoutReady', (d) => q('shootoutReady', { round: d.round, turn: d.turn, takerShort: d.taker.data.short }));
  m.on('shootoutKick', (d) => q('shootoutKick', { side: d.side, scored: !!d.scored }));
  m.on('goal', (d) => q('goal', {
    side: d.team.side,
    teamName: d.team.name,
    scorerShort: d.scorer.data.short,
    minute: d.minute,
    own: !!d.own,
    score: d.score,
  }));
  m.on('addedTime', (d) => q('addedTime', { minutes: d.minutes, half: d.half }));
  m.on('gkPunch', (d) => q('gkPunch', { speed: d.speed }));
  m.on('goalLineSave', (d) => q('goalLineSave', { gk: !!d.gk }));
  m.on('out', (d) => q('out', { kind: d.kind, teamName: d.team.name }));
  m.on('foul', (d) => q('foul', {
    penalty: !!d.penalty,
    tactical: !!d.tactical,
    nearBox: !!d.nearBox,
    hard: !!d.hard,
    offenderShort: d.offender.data.short,
    offenderTeamShort: d.offender.team.short,
    offenderSide: d.offender.team.side,
  }));
  m.on('card', (d) => q('card', {
    playerName: d.player.data.name,
    playerShort: d.player.data.short,
    side: d.team.side,
    card: d.card,
    retroactive: !!d.retroactive,
  }));
  m.on('offside', (d) => q('offside', { playerShort: d.player.data.short }));
  m.on('setPiece', (d) => q('setPiece', {
    type: d.type,
    teamName: d.team.name,
    side: d.team.side,
    direct: !!d.direct,
    indirect: !!d.indirect,
    bx: d.bx,
    bz: d.bz,
  }));
  m.on('restart', (d) => q('restart', { type: d.type }));
  m.on('halfTime', (d) => q('halfTime', { half: d.half, extraTime: !!d.extraTime }));
  m.on('fullTime', (d) => q('fullTime', {
    winnerSide: d.winner ? d.winner.side : null,
    mvp: m.manOfTheMatch(),
    shootout: !!d.shootout,
  }));
  m.on('matchStart', () => q('matchStart', {}));

  broadcastRoom(r, {
    type: 'match:started',
    cfg: {
      homeId: home.id,
      awayId: away.id,
      homeKit: cfg.homeKit || 'home',
      awayKit: cfg.awayKit || 'auto',
      difficulty: cfg.difficulty || 'normal',
      halfMinutes: cfg.halfMinutes || 3,
      stadiumWeather: cfg.stadiumWeather || 'noche',
      turfCondition: cfg.turfCondition || 'auto',
      tiebreaker: cfg.tiebreaker || 'none',
      homeTactics,
      awayTactics,
      seed: m.opts.seed,
      hasGuest: !!r.guest,
    },
  });
  broadcastRoomsList();

  let lastHr = process.hrtime.bigint();
  let acc = 0;

  r.timer = setInterval(() => {
    if (!r.match) return;
    const nowHr = process.hrtime.bigint();
    const elapsed = Math.min(0.1, Number(nowHr - lastHr) / 1e9);
    lastHr = nowHr;
    acc += elapsed;

    let stepped = 0;
    while (acc >= SIM_DT && stepped < 4) {
      if (m.state === STATE.INTRO && m.stateT > 4.2) m.beginPlay();
      if (m.state === STATE.GOAL && m.stateT > 8.2) m.resumeAfterGoal();
      m.step(SIM_DT);
      acc -= SIM_DT;
      stepped++;
      r.tickCount++;
    }
    if (stepped === 4) acc = 0;

    if (stepped > 0 && (r.tickCount % 2 === 0 || r.eventQueue.length > 0)) {
      m.writeFrame(r.frameBuf, 0);
      const frame = new Array(FRAME_SIZE);
      for (let i = 0; i < FRAME_SIZE; i++) frame[i] = Math.round(r.frameBuf[i] * 1000) / 1000;

      const idx = (p) => (p ? m.roster.indexOf(p) : -1);
      const p0 = m.controlled;
      const p1 = m.remoteControlled;
      let pt0 = -1, pt1 = -1;
      if (p0 && m.ball.owner === p0 && m.state === STATE.PLAYING && !m.ball.held && r.host) {
        const mv = r.host.input.move;
        const t = findPassTarget(m, p0, mv.x, mv.z, m.user ? m.user.power : 0.3);
        if (t) pt0 = idx(t);
      }
      if (p1 && m.ball.owner === p1 && m.state === STATE.PLAYING && !m.ball.held && r.guest) {
        const mv = r.guest.input.move;
        const t = findPassTarget(m, p1, mv.x, mv.z, m.remoteUser ? m.remoteUser.power : 0.3);
        if (t) pt1 = idx(t);
      }

      const payload = {
        type: 'match:snapshot',
        frame,
        clock: Math.round(m.clock * 1000) / 1000,
        time: Math.round(m.time * 1000) / 1000,
        half: m.half,
        addedMin: m.addedMinutes(),
        state: m.state,
        stateT: Math.round(m.stateT * 100) / 100,
        score: [m.teams[0].score, m.teams[1].score],
        c0: idx(p0),
        c1: idx(p1),
        bo: idx(m.ball.owner),
        bh: !!m.ball.held,
        hero: idx(m.celebHero),
        pt0,
        pt1,
        ch0: m.user && m.user.charge ? { type: m.user.charge.type, power: Math.round(m.user.power * 100) / 100, kind: m.user.lastKind, perfect: !!m.user.inSweetSpot } : null,
        ch1: m.remoteUser && m.remoteUser.charge ? { type: m.remoteUser.charge.type, power: Math.round(m.remoteUser.power * 100) / 100, kind: m.remoteUser.lastKind, perfect: !!m.remoteUser.inSweetSpot } : null,
        sp: m.setPiece ? { type: m.setPiece.type, side: m.setPiece.team.side, taker: idx(m.setPiece.taker), intro: !!m.setPiece.intro, direct: !!m.setPiece.direct, bx: m.setPiece.bx, bz: m.setPiece.bz } : null,
        momentum: Math.round(m.momentum * 1000) / 1000,
        adv: !!m.advantage,
        shootout: m.shootout ? {
          round: m.shootout.round,
          turn: m.shootout.turn,
          score: m.shootout.score,
          kicks: m.shootout.kicks,
          takerShort: m.shootout.taker ? m.shootout.taker.data.short : '',
        } : null,
        poss: [Math.round(m.teams[0].stats.possT * 10) / 10, Math.round(m.teams[1].stats.possT * 10) / 10],
        stats: [m.teams[0].stats, m.teams[1].stats],
        scorers: m.scorers.map((s) => ({ side: s.team.side, short: s.scorer.data.short, minute: s.minute, own: !!s.own })),
        events: r.eventQueue.splice(0),
      };
      broadcastRoom(r, payload);
    }
  }, 16);
}

function leaveRoom(ws) {
  const roomId = ws._roomId;
  if (!roomId) return;
  const r = rooms.get(roomId);
  ws._roomId = null;
  ws._role = null;
  if (!r) return;

  if (r.host && r.host.ws === ws) {
    stopMatchLoop(r);
    if (r.guest && r.guest.ws) {
      r.guest.ws._roomId = null;
      r.guest.ws._role = null;
      send(r.guest.ws, { type: 'room:closed', reason: 'El anfitrión cerró la sala.' });
    }
    rooms.delete(roomId);
  } else if (r.guest && r.guest.ws === ws) {
    r.guest = null;
    if (r.match) {
      r.match.remoteUser = null;
      r.match.remoteTeam = null;
      r.match.remoteControlled = null;
    }
    send(r.host.ws, { type: 'room:peer_left', room: roomStatePayload(r) });
  }
  broadcastRoomsList();
}

wss.on('connection', (ws) => {
  ws._roomId = null;
  ws._role = null;

  send(ws, { type: 'hello', serverTime: Date.now() });

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'ping') {
      send(ws, { type: 'pong', t: msg.t });
      return;
    }

    if (msg.type === 'rooms:list') {
      const list = [];
      for (const r of rooms.values()) {
        if (r.status === 'lobby' && !r.guest) {
          list.push({
            id: r.id,
            name: r.name,
            hostName: r.host.name,
            homeId: r.config.homeId,
            awayId: r.config.awayId,
          });
        }
      }
      send(ws, { type: 'rooms:list', rooms: list });
      return;
    }

    if (msg.type === 'room:create') {
      leaveRoom(ws);
      const id = genRoomId();
      const name = String(msg.roomName || 'Partida amistosa').trim().slice(0, 24) || 'Partida amistosa';
      const hostName = String(msg.playerName || 'Anfitrión').trim().slice(0, 18) || 'Anfitrión';
      const room = {
        id,
        name,
        status: 'lobby',
        host: { ws, name: hostName, input: new ServerInput() },
        guest: null,
        config: defaultConfig(),
        match: null,
        timer: null,
        eventQueue: [],
      };
      rooms.set(id, room);
      ws._roomId = id;
      ws._role = 'host';
      send(ws, { type: 'room:created', role: 'host', room: roomStatePayload(room) });
      broadcastRoomsList();
      return;
    }

    if (msg.type === 'room:join') {
      const id = String(msg.roomId || '').replace(/\D/g, '').slice(0, 6);
      if (!/^\d{6}$/.test(id)) {
        send(ws, { type: 'room:error', message: 'Introduce un código válido de 6 dígitos.' });
        return;
      }
      const room = rooms.get(id);
      if (!room) {
        send(ws, { type: 'room:error', message: 'Sala no encontrada. Comprueba el código de 6 dígitos.' });
        return;
      }
      if (room.host && room.host.ws === ws) {
        send(ws, { type: 'room:error', message: 'Ya eres el anfitrión de esta sala.' });
        return;
      }
      if (room.guest) {
        send(ws, { type: 'room:error', message: 'La sala ya está llena (2/2 jugadores).' });
        return;
      }
      if (room.status !== 'lobby') {
        send(ws, { type: 'room:error', message: 'El partido ya está en curso en esa sala.' });
        return;
      }
      leaveRoom(ws);
      const guestName = String(msg.playerName || 'Invitado').trim().slice(0, 18) || 'Invitado';
      room.guest = { ws, name: guestName, input: new ServerInput(), ready: false };
      ws._roomId = id;
      ws._role = 'guest';
      const payload = roomStatePayload(room);
      send(ws, { type: 'room:joined', role: 'guest', room: payload });
      send(room.host.ws, { type: 'room:peer_joined', room: payload });
      broadcastRoomsList();
      return;
    }

    if (msg.type === 'room:leave') {
      leaveRoom(ws);
      return;
    }

    const room = ws._roomId ? rooms.get(ws._roomId) : null;
    if (!room) return;

    if (msg.type === 'room:config' && ws._role === 'host' && room.status === 'lobby') {
      const c = msg.config || {};
      if (c.homeId && TEAMS.some((t) => t.id === c.homeId)) room.config.homeId = c.homeId;
      if (c.awayId && TEAMS.some((t) => t.id === c.awayId)) room.config.awayId = c.awayId;
      if (c.homeKit) room.config.homeKit = c.homeKit;
      if (c.awayKit) room.config.awayKit = c.awayKit;
      if (c.difficulty) room.config.difficulty = c.difficulty;
      if (c.halfMinutes) room.config.halfMinutes = Number(c.halfMinutes) || 3;
      if (c.stadiumWeather) room.config.stadiumWeather = c.stadiumWeather;
      if (c.turfCondition) room.config.turfCondition = c.turfCondition;
      if (c.tiebreaker) room.config.tiebreaker = c.tiebreaker;
      if (c.homeTactics) room.config.homeTactics = c.homeTactics;
      if (c.awayTactics) room.config.awayTactics = c.awayTactics;
      broadcastRoom(room, { type: 'room:updated', room: roomStatePayload(room) });
      broadcastRoomsList();
      return;
    }

    if (msg.type === 'room:swap_sides' && ws._role === 'host' && room.status === 'lobby') {
      const c = room.config;
      const oldHomeId = c.homeId, oldAwayId = c.awayId;
      const oldHomeTac = c.homeTactics, oldAwayTac = c.awayTactics;
      c.homeId = oldAwayId;
      c.awayId = oldHomeId;
      c.homeTactics = oldAwayTac;
      c.awayTactics = oldHomeTac;
      broadcastRoom(room, { type: 'room:updated', room: roomStatePayload(room) });
      broadcastRoomsList();
      return;
    }

    if (msg.type === 'room:ready' && ws._role === 'guest' && room.guest) {
      room.guest.ready = !!msg.ready;
      broadcastRoom(room, { type: 'room:updated', room: roomStatePayload(room) });
      return;
    }

    if (msg.type === 'room:guest_tactics' && ws._role === 'guest' && room.status === 'lobby') {
      if (msg.tactics) room.config.awayTactics = msg.tactics;
      broadcastRoom(room, { type: 'room:updated', room: roomStatePayload(room) });
      return;
    }

    if (msg.type === 'match:start' && ws._role === 'host') {
      startMatchInRoom(room);
      return;
    }

    if (msg.type === 'match:input') {
      if (ws._role === 'host' && room.host) room.host.input.apply(msg);
      else if (ws._role === 'guest' && room.guest) room.guest.input.apply(msg);
      return;
    }

    if (msg.type === 'match:beginPlay' && room.match) {
      if (room.match.state === STATE.INTRO) room.match.beginPlay();
      return;
    }

    if (msg.type === 'match:secondHalf' && room.match) {
      if (room.match.state === STATE.HALF_TIME) room.match.startSecondHalf();
      return;
    }

    if (msg.type === 'match:restart' && ws._role === 'host') {
      startMatchInRoom(room);
      return;
    }

    if (msg.type === 'match:tactics' && room.match) {
      const side = ws._role === 'guest' ? 1 : 0;
      const team = room.match.teams[side];
      if (team && msg.tactics) {
        Object.assign(team.tactics, msg.tactics);
        if (msg.tactics.formation && msg.tactics.formation !== 'PERSONALIZADA') {
          team.setFormation(msg.tactics.formation);
        }
      }
      return;
    }

    if (msg.type === 'match:sub' && room.match) {
      const side = ws._role === 'guest' ? 1 : 0;
      room.match.substitute(side, msg.outId, msg.benchId);
      return;
    }

    if (msg.type === 'match:emote' && room.match) {
      const target = ws._role === 'guest' ? room.host?.ws : room.guest?.ws;
      const fromName = ws._role === 'guest' ? room.guest?.name : room.host?.name;
      if (target) send(target, { type: 'match:emote', emoteId: Number(msg.emoteId) || 0, fromName });
      return;
    }

    if (msg.type === 'match:lobby' && ws._role === 'host') {
      stopMatchLoop(room);
      room.status = 'lobby';
      if (room.guest) room.guest.ready = false;
      broadcastRoom(room, { type: 'room:returned_lobby', room: roomStatePayload(room) });
      broadcastRoomsList();
    }
  });

  ws.on('close', () => {
    leaveRoom(ws);
  });
});

server.listen(port, '0.0.0.0', () => {
  console.log(`FC Sudamerican1 server listening on http://0.0.0.0:${port}`);
});
