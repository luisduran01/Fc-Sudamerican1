// Guardado local: ajustes, última selección de equipos, torneo, logros y progreso.
// Si el navegador no permite almacenamiento, todo sigue funcionando en memoria.

const KEY = 'fc-sudamerican-v1';

export const ACHIEVEMENTS = [
  { id: 'first_goal', name: 'PRIMER GRITO', desc: 'Marca tu primer gol en un partido.' },
  { id: 'first_win', name: 'PRIMERA VICTORIA', desc: 'Gana un partido completo.' },
  { id: 'clean_sheet', name: 'ARCO EN CERO', desc: 'Gana un partido sin recibir goles.' },
  { id: 'goleada', name: 'GOLEADA HISTÓRICA', desc: 'Gana por 3 o más goles de diferencia.' },
  { id: 'comeback', name: 'REMONTADA ÉPICA', desc: 'Gana un partido tras ir perdiendo en la 2.ª parte.' },
  { id: 'perfect_shot', name: 'TIRO PERFECTO', desc: 'Ejecuta un remate en la zona dorada.' },
  { id: 'shootout_win', name: 'NERVIOS DE ACERO', desc: 'Gana una tanda de penaltis.' },
  { id: 'copa_champ', name: 'CAMPEÓN DE AMÉRICA', desc: 'Conquista la Copa Sudamericana.' },
  { id: 'streak_3', name: 'RACHA GANADORA', desc: 'Encadena 3 victorias seguidas.' },
  { id: 'online_win', name: 'REINADO EN LÍNEA', desc: 'Consigue una victoria en multijugador online.' },
  { id: 'career_win', name: 'PRIMER PASO COMO DT', desc: 'Gana tu primer partido oficial en Modo Carrera.' },
  { id: 'league_champ', name: 'CAMPEÓN DE LIGA', desc: 'Termina 1.º en la Liga Sudamericana del Modo Carrera.' },
  { id: 'double_champ', name: 'DOBLETE HISTÓRICO', desc: 'Gana Liga y Copa en la misma temporada de Carrera.' },
  { id: 'big_signing', name: 'FICHAJE ESTELAR', desc: 'Ficha a un jugador de media 83 o superior en Carrera.' },
  { id: 'youth_debut', name: 'JOYA DE LA CANTERA', desc: 'Asciende a un juvenil al primer equipo en Modo Carrera.' },
  { id: 'cup_champ', name: 'REY DE COPAS', desc: 'Gana la Copa Sudamericana dentro del Modo Carrera.' },
  { id: 'promotion_champ', name: 'PASAPORTE A PRIMERA', desc: 'Consigue el ascenso a Primera División en Modo Carrera.' },
  { id: 'transfer_master', name: 'DIRECTOR DEPORTIVO', desc: 'Completa 5 fichajes o cesiones en tu Modo Carrera.' },
  { id: 'top_bins', name: 'EN TODA LA ESCUADRA', desc: 'Clava un gol imparable justo en la escuadra.' },
  { id: 'ultimate_hero', name: 'MODO LEYENDA', desc: 'Activa el poder Modo Leyenda durante un partido.' },
  { id: 'gk_hero', name: 'ARQUERO HEROICO', desc: 'Completa el desafío Portero Heroico con 3 o más atajadas.' },
  { id: 'fk_master', name: 'ESPECIALISTA EN FALTAS', desc: 'Supera 450 puntos en el desafío Maestro de Faltas.' },
  { id: 'custom_club', name: 'PRESIDENTE DE CLUB', desc: 'Funda y guarda tu propio club personalizado.' },
];

function defaults() {
  return {
    settings: {
      master: 0.35, music: 0.3, sfx: 0.55, crowd: 0.35,
      audioCalibratedV2: true,
      radar: true,
      quality: 'auto', fps: 60, camera: 'tv', showFps: false,
      halfMinutes: 5, stadiumWeather: 'soleado', night: false, difficulty: 'normal',
      turfCondition: 'auto',
      passAssist: 'assisted',
      tiebreaker: 'none',
      touchControls: 'auto',
      replaySpeed: 0.75,
      controls: {},
      gamepadPreset: 'alternativo',
      gamepadStyle: 'xbox',
      gamepadDpadMove: false,
      gamepadControls: {},
    },
    last: { home: 'argentina-riv', away: 'brasil-fla', side: 0, homeKit: 'home', awayKit: null },
    tactics: {},
    progress: {
      played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0,
      cleanSheets: 0, penaltiesWon: 0, onlineWon: 0, streak: 0, bestStreak: 0,
      trophies: [],
      achievements: {},
      history: [],
    },
    tournament: null,
    career: null,
    meta: null,
    customClub: null,
  };
}

export class SaveSystem {
  constructor() {
    this.ok = true;
    this.data = this.load();
  }

  load() {
    const d = defaults();
    try {
      const storage = typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
      const raw = storage ? storage.getItem(KEY) : null;
      if (raw) {
        const s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          if (s.settings && typeof s.settings === 'object' && !Array.isArray(s.settings)) Object.assign(d.settings, s.settings);
          if (!s.settings || !s.settings.audioCalibratedV2) {
            d.settings.master = Math.min(Number(d.settings.master ?? 0.35), 0.35);
            d.settings.music = Math.min(Number(d.settings.music ?? 0.3), 0.3);
            d.settings.sfx = Math.min(Number(d.settings.sfx ?? 0.55), 0.55);
            d.settings.crowd = Math.min(Number(d.settings.crowd ?? 0.35), 0.35);
            d.settings.audioCalibratedV2 = true;
          }
          if (s.last && typeof s.last === 'object' && !Array.isArray(s.last)) Object.assign(d.last, s.last);
          if (s.progress && typeof s.progress === 'object' && !Array.isArray(s.progress)) Object.assign(d.progress, s.progress);
          const hm = Number(d.settings.halfMinutes);
          d.settings.halfMinutes = Number.isFinite(hm) ? Math.max(1, Math.min(15, Math.round(hm))) : 5;
          d.progress.trophies = Array.isArray(d.progress.trophies) ? d.progress.trophies : [];
          d.progress.achievements = d.progress.achievements && typeof d.progress.achievements === 'object' ? d.progress.achievements : {};
          d.progress.history = Array.isArray(d.progress.history) ? d.progress.history : [];
          d.tactics = s.tactics && typeof s.tactics === 'object' ? s.tactics : {};
          d.tournament = s.tournament || null;
          d.career = s.career || null;
          d.meta = s.meta && typeof s.meta === 'object' ? s.meta : null;
          d.customClub = s.customClub && typeof s.customClub === 'object' ? s.customClub : null;
        }
      }
    } catch (e) {
      this.ok = false;
    }
    return d;
  }

  save() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(KEY, JSON.stringify(this.data));
      }
    } catch (e) {
      this.ok = false;
    }
  }

  get settings() { return this.data.settings; }

  setSetting(key, value) {
    this.data.settings[key] = value;
    this.save();
  }

  saveTactics(teamId, tactics) {
    this.data.tactics[teamId] = { ...tactics };
    this.save();
  }

  unlockAchievement(id) {
    const a = this.data.progress.achievements;
    if (a[id]) return null;
    const def = ACHIEVEMENTS.find((x) => x.id === id);
    if (!def) return null;
    a[id] = new Date().toISOString().slice(0, 10);
    this.save();
    return def;
  }

  addTrophy(entry) {
    this.data.progress.trophies.unshift({ ...entry, date: new Date().toISOString().slice(0, 10) });
    this.data.progress.trophies.length = Math.min(this.data.progress.trophies.length, 24);
    this.save();
  }

  /** Registra el resultado de un partido jugado por el usuario. */
  recordMatch(r) {
    const p = this.data.progress;
    p.played++;
    p.gf += r.gf; p.ga += r.ga;
    const won = r.gf > r.ga || !!r.shootoutWin;
    const lost = r.gf < r.ga || !!r.shootoutLoss;
    if (won) {
      p.won++;
      p.streak = (p.streak || 0) + 1;
      p.bestStreak = Math.max(p.bestStreak || 0, p.streak);
      if (r.ga === 0) p.cleanSheets = (p.cleanSheets || 0) + 1;
      if (r.shootoutWin) p.penaltiesWon = (p.penaltiesWon || 0) + 1;
      if (r.online) p.onlineWon = (p.onlineWon || 0) + 1;
    } else if (lost) {
      p.lost++;
      p.streak = 0;
    } else {
      p.drawn++;
      p.streak = 0;
    }
    p.history.unshift({ ...r, date: new Date().toISOString().slice(0, 10) });
    p.history.length = Math.min(p.history.length, 24);
    this.save();
  }

  exportJSON() {
    return JSON.stringify({
      version: 1,
      exportedAt: new Date().toISOString(),
      data: this.data,
    }, null, 2);
  }

  importJSON(rawText) {
    try {
      const parsed = JSON.parse(String(rawText || ''));
      const src = parsed && typeof parsed === 'object' && parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed;
      if (!src || typeof src !== 'object') return { ok: false, msg: 'Archivo JSON inválido.' };
      const d = defaults();
      Object.assign(d.settings, src.settings || {});
      Object.assign(d.last, src.last || {});
      Object.assign(d.progress, src.progress || {});
      d.progress.trophies = Array.isArray(d.progress.trophies) ? d.progress.trophies : [];
      d.progress.achievements = d.progress.achievements && typeof d.progress.achievements === 'object' ? d.progress.achievements : {};
      d.progress.history = Array.isArray(d.progress.history) ? d.progress.history : [];
      d.tactics = src.tactics && typeof src.tactics === 'object' ? src.tactics : {};
      d.tournament = src.tournament || null;
      d.career = src.career || null;
      d.meta = src.meta && typeof src.meta === 'object' ? src.meta : null;
      d.customClub = src.customClub && typeof src.customClub === 'object' ? src.customClub : null;
      this.data = d;
      this.save();
      return { ok: true, msg: 'Partida cargada correctamente desde JSON.' };
    } catch {
      return { ok: false, msg: 'No se pudo leer el archivo JSON.' };
    }
  }

  resetAll() {
    this.data = defaults();
    this.save();
  }
}
