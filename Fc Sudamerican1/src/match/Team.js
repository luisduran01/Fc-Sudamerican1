// Equipo en el campo: once titular, táctica, equipación y estadísticas.

import { pickLineup, FORMATIONS, FUTSAL_FORMATIONS } from '../data/Formations.js';
import { Player } from './Player.js';

export function emptyStats() {
  return {
    shots: 0, onTarget: 0, passes: 0, passesOk: 0, fouls: 0, periodFouls: 0, corners: 0, offsides: 0,
    yellow: 0, red: 0, saves: 0, tackles: 0, possT: 0,
  };
}

export class Team {
  /**
   * @param data datos del club (TeamsData)
   * @param side 0 = local, 1 = visitante
   * @param tactics { formation, mentality, width, depth, pressing, tempo, line }
   * @param kit equipación de campo, gkKit equipación del portero
   * @param profile perfil de IA (dificultad)
   */
  constructor(data, side, tactics, kit, gkKit, profile, isFutsal = false) {
    this.data = data;
    this.side = side;
    this.dir = side === 0 ? 1 : -1; // sentido de ataque en el eje X
    this.isFutsal = !!isFutsal;
    const st = (data && data.style) || {};
    const defaultForm = this.isFutsal ? '1-2-1' : (st.formation || '4-3-3');
    this.tactics = {
      formation: defaultForm,
      mentality: st.mentality ?? 0,
      width: st.width ?? 0.5,
      depth: st.depth ?? 0.5,
      pressing: st.pressing ?? 0.5,
      tempo: st.tempo ?? 0.5,
      line: st.line ?? 0.5,
      ...(tactics || {}),
    };
    if (this.isFutsal && !FUTSAL_FORMATIONS[this.tactics.formation] && this.tactics.formation !== 'PERSONALIZADA') {
      this.tactics.formation = '1-2-1';
    }
    this.kit = kit;
    this.gkKit = gkKit;
    this.profile = profile;
    this.isUser = false;
    this.opponent = null;
    this.score = 0;
    this.stats = emptyStats();
    this.dismissed = [];
    this.subsUsed = 0;
    this.maxSubs = this.isFutsal ? Infinity : 5;
    this.subWindowsUsed = 0;
    this.maxSubWindows = this.isFutsal ? Infinity : 3;
    this._lastSubWindowKey = null;
    this.powerPlay = false;
    this.subbedOut = [];
    const fallbackForm = this.isFutsal ? '1-2-1' : '4-3-3';
    const baseFormation = this.tactics.formation === 'PERSONALIZADA' ? (this.tactics.baseFormation || fallbackForm) : this.tactics.formation;
    const lineup = pickLineup(data.squad, baseFormation, this.tactics.lineupIds).map((entry) => {
      const custom = this.tactics.customSlots && this.tactics.customSlots[entry.player.id];
      return custom ? { ...entry, slot: { ...entry.slot, d: custom.d, w: custom.w } } : entry;
    });
    this.players = lineup.map((e, i) => new Player(this, e, i));
    this.gk = this.players[0];
    this.bench = data.squad.filter((p) => !lineup.some((e) => e.player.id === p.id));
    this.initialBench = this.bench.slice();
    if (!this.tactics.captainId && this.players.length > 1) {
      const cap = this.players.reduce((a, b) => (b.data.ovr > a.data.ovr ? b : a), this.players[1]);
      this.tactics.captainId = cap.data.id;
    }
  }

  get name() { return this.data.name; }
  get short() { return this.data.short; }

  hasCaptainOnPitch() {
    const cid = this.tactics.captainId;
    return !!cid && this.players.some((p) => !p.sentOff && p.data.id === cid);
  }

  /** Cambia la formación en pleno partido recolocando a los mismos jugadores. */
  setFormation(name) {
    const valid = this.isFutsal ? FUTSAL_FORMATIONS[name] : FORMATIONS[name];
    if (!valid && !FORMATIONS[name] && !FUTSAL_FORMATIONS[name]) return;
    this.tactics.formation = name;
    const current = this.players.map((p) => p.data);
    const lineup = pickLineup(current, name);
    let i = 0;
    for (const e of lineup) {
      const p = this.players.find((q) => q.data.id === e.player.id);
      if (!p) continue;
      p.slot = e.slot;
      p.role = e.slot.role;
      p.isGK = p.role === 'GK';
      i++;
    }
    this.gk = this.players.find((p) => p.isGK) || this.gk;
    return i;
  }

  setCustomSlot(playerId, position) {
    const player = this.players.find((p) => p.data.id === playerId);
    if (!player || !position) return false;
    player.slot = { ...player.slot, d: position.d, w: position.w };
    this.tactics.customSlots = { ...(this.tactics.customSlots || {}), [playerId]: { ...position } };
    return true;
  }

  substitute(outPlayerId, benchPlayerId) {
    if (!this.isFutsal && this.subsUsed >= this.maxSubs) return null;
    const out = this.players.find((p) => p.data.id === outPlayerId && !p.sentOff);
    const bi = this.bench.findIndex((b) => b.id === benchPlayerId);
    if (!out || bi < 0) return null;
    const inEntry = this.bench[bi];
    const inIsGK = inEntry.role === 'GK' || inEntry.pos === 'GK' || inEntry.pos === 'POR';
    const hasBenchGK = this.bench.some((b) => b.role === 'GK' || b.pos === 'GK' || b.pos === 'POR');
    if (!this.isFutsal && out.isGK && !inIsGK && hasBenchGK) return null;
    if (!this.isFutsal && !out.isGK && inIsGK) return null;
    const [inData] = this.bench.splice(bi, 1);
    const outData = out.data;
    const outFatigue = out.fatigue || 0;
    const outStamina = out.stamina ?? 1;
    const benchLookIdx = this.initialBench.findIndex((b) => b.id === benchPlayerId);
    const subRecord = {
      ...outData,
      role: out.role,
      fatigue: outFatigue,
      stamina: outStamina,
      minutesPlayed: out.minutesPlayed || 0,
      yellow: out.yellow || 0,
      sentOff: !!out.sentOff,
      matchRating: Number.isFinite(out.matchRating) ? out.matchRating : 6.0,
      matchStats: { ...(out.matchStats || {}) },
    };
    this.subbedOut.push(subRecord);
    if (this.isFutsal) {
      // Cambios volantes ilimitados: el jugador que sale vuelve al banquillo y se recupera para reingresar
      this.bench.push({ ...outData, _restStamina: outStamina, _restFatigue: outFatigue });
    }
    this.subsUsed++;
    const prevBenchStam = Number.isFinite(inData._restStamina) ? inData._restStamina : 1;
    const prevBenchFat = Number.isFinite(inData._restFatigue) ? inData._restFatigue : 0;
    out.replaceWith(inData, benchLookIdx);
    if (this.isFutsal) {
      out.stamina = Math.max(0.25, Math.min(1, prevBenchStam));
      out.fatigue = Math.max(0, Math.min(0.85, prevBenchFat));
    }
    return { player: out, outData, inData, outFatigue, freshStamina: out.stamina, subsUsed: this.subsUsed, benchLookIdx, flying: this.isFutsal };
  }

  remove(player) {
    const i = this.players.indexOf(player);
    if (i >= 0) {
      this.players.splice(i, 1);
      this.dismissed.push(player);
    }
  }

  /** Mejor lanzador según una función de puntuación. */
  best(scoreFn, exclude) {
    let best = null, bs = -1e9;
    for (const p of this.players) {
      if (p.isGK || p === exclude) continue;
      const s = scoreFn(p);
      if (s > bs) { bs = s; best = p; }
    }
    return best;
  }
}
