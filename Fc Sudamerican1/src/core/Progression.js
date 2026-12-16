// Motor de progresión, enganche y modos especiales de FC Sudamerican1.
// Pure ES module: sin dependencias del DOM para poder ejecutarse también en Node/tests.

import { TEAMS } from '../data/TeamsData.js';
import { clamp, hashString, RNG } from './MathUtils.js';

export const RANKS = [
  { minLevel: 1, name: 'AMATEUR', color: '#94a3b8' },
  { minLevel: 3, name: 'PROMESA', color: '#38bdf8' },
  { minLevel: 6, name: 'TITULAR', color: '#34d399' },
  { minLevel: 10, name: 'FIGURA', color: '#fbbf24' },
  { minLevel: 15, name: 'ÍDOLO', color: '#fb7185' },
  { minLevel: 20, name: 'LEYENDA SUDAMERICANA', color: '#f59e0b' },
];

export function xpForLevel(level) {
  return 180 + Math.max(0, level - 1) * 95;
}

export function levelFromXp(totalXp = 0) {
  let xp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level++;
  }
  const needed = xpForLevel(level);
  let rank = RANKS[0];
  for (const r of RANKS) {
    if (level >= r.minLevel) rank = r;
  }
  return { level, xpInLevel: xp, xpNeeded: needed, curXp: xp, needXp: needed, pct: needed > 0 ? xp / needed : 0, rank };
}

export const ARCADE_MODES = [
  {
    id: 'classic',
    name: 'Clásico',
    badge: 'OFICIAL',
    desc: 'Reglas oficiales sudamericanas con simulación completa.',
  },
  {
    id: 'chaos',
    name: 'Arcade Caos',
    badge: 'POWER-UPS',
    desc: 'Orbes potenciadores 3D en cancha: Turbo, Tiro Cañón, Imán y Muro.',
  },
  {
    id: 'longshot2',
    name: 'Bombazos ×2',
    badge: 'DOBLE VALOR',
    desc: 'Los goles marcados desde fuera del área (≥ 16.5 m) valen doble.',
  },
  {
    id: 'goldengoal',
    name: 'Gol de Oro',
    badge: 'MUERTE SÚBITA',
    desc: 'El primer equipo que marque un gol gana el partido al instante.',
  },
  {
    id: 'nofoul',
    name: 'Sin Árbitro',
    badge: 'BARRA LIBRE',
    desc: 'Sin faltas ni tarjetas: juego físico extremo y entradas sin freno.',
  },
  {
    id: 'lowgrav',
    name: 'Gravedad Lunar',
    badge: '0.46× GRAVEDAD',
    desc: 'Saltos estratosféricos y disparos parabólicos flotantes estilo espacial.',
  },
  {
    id: 'giantball',
    name: 'Balón Gigante',
    badge: 'BALÓN ×2.2',
    desc: 'Un esférico colosal de rebote impredecible y choques espectaculares.',
  },
  {
    id: 'roulette',
    name: 'Ruleta Fiesta',
    badge: 'MUTADOR VIVO',
    desc: 'Cada 20 s o tras un gol gira la ruleta: Cabezones, Luna, Gigante o Turbo.',
  },
  {
    id: 'rush5v5',
    name: 'Ráfaga 5v5',
    badge: 'RITMO FÚTBOL SALA',
    desc: 'Equipos reducidos de 5 contra 5, energía ilimitada y ritmo frenético.',
  },
];

export const MUTATORS = [
  { id: 'bigHead', name: 'Cabezones', icon: '🗿', desc: 'Cabezas gigantes estilo arcade en todos los jugadores.' },
  { id: 'lowGrav', name: 'Gravedad Lunar', icon: '🌙', desc: 'Reduce la gravedad del balón para vuelos espectaculares.' },
  { id: 'giantBall', name: 'Balón Gigante', icon: '⚽', desc: 'Aumenta el tamaño y rebote del balón ×2.2.' },
  { id: 'windChaos', name: 'Viento Extremo', icon: '🌬️', desc: 'Ráfagas constantes que desvían pases y centros con rosca.' },
  { id: 'goldenHour', name: 'Hora del Oro', icon: '🪙', desc: 'Duplica los Créditos y XP ganados al finalizar el partido.' },
];

export function getArcadeMode(id) {
  return ARCADE_MODES.find((m) => m.id === id) || ARCADE_MODES[0];
}

export const BALLS = [
  {
    id: 'clasico',
    name: 'Clásico Sudamericano',
    price: 0,
    desc: 'Equilibrio profesional oficial sobre todo tipo de césped.',
    tag: 'OFICIAL',
    glow: null,
    trail: null,
    physics: { spinMul: 1.0, dragMul: 1.0, bounceMul: 1.0, powerMul: 1.0 },
  },
  {
    id: 'oro',
    name: 'Balón Dorado',
    price: 350,
    desc: 'Edición de gala con estela áurea y golpeo ligeramente más tenso.',
    tag: 'EDICIÓN ORO',
    glow: '#fbbf24',
    trail: '#fbbf24',
    physics: { spinMul: 1.04, dragMul: 0.98, bounceMul: 1.03, powerMul: 1.04 },
  },
  {
    id: 'neon',
    name: 'Neón Nocturno',
    price: 550,
    desc: 'Esfera luminosa con estela eléctrica cian-violeta en tiros potentes.',
    tag: 'NEÓN',
    glow: '#38bdf8',
    trail: '#38bdf8',
    physics: { spinMul: 1.08, dragMul: 0.96, bounceMul: 1.04, powerMul: 1.03 },
  },
  {
    id: 'playa',
    name: 'Samba Playa',
    price: 450,
    desc: 'Más ligero y vivaz: genera curvas imposibles y botes rápidos.',
    tag: 'EFECTO +25%',
    glow: '#fb7185',
    trail: '#fb7185',
    physics: { spinMul: 1.25, dragMul: 0.92, bounceMul: 1.12, powerMul: 0.99 },
  },
  {
    id: 'retro',
    name: 'Cuero Retro 1970',
    price: 400,
    desc: 'Cuero clásico pesado: bote más seco y disparos rasos demoledores.',
    tag: 'CLÁSICO 70s',
    glow: '#d97706',
    trail: '#d97706',
    physics: { spinMul: 0.78, dragMul: 1.06, bounceMul: 0.88, powerMul: 1.05 },
  },
];

export function getBallDef(id) {
  return BALLS.find((b) => b.id === id) || BALLS[0];
}

export const SHOP_THEMES = [
  {
    id: 'standard',
    name: 'Equipación del Club',
    price: 0,
    desc: 'Colores originales del club elegido.',
    override: null,
  },
  {
    id: 'retro_dorado',
    name: 'Leyenda Dorada',
    price: 500,
    desc: 'Camiseta negra y oro conmemorativa para tu equipo en amistosos y Arcade.',
    override: { shirt: '#111827', accent: '#fbbf24', pattern: 'sash', shorts: '#111827', socks: '#fbbf24', num: '#fbbf24' },
  },
  {
    id: 'neon_cyber',
    name: 'Pulso Celeste',
    price: 600,
    desc: 'Indumentaria azul medianoche con detalles eléctricos cian.',
    override: { shirt: '#091833', accent: '#38bdf8', pattern: 'halves', shorts: '#071226', socks: '#38bdf8', num: '#f8fafc' },
  },
  {
    id: 'campeon_blanco',
    name: 'Gala de Campeón',
    price: 650,
    desc: 'Uniforme blanco imperial con ribetes carmesí y dorados.',
    override: { shirt: '#f8fafc', accent: '#e11d48', pattern: 'band', shorts: '#f8fafc', socks: '#e11d48', num: '#111827' },
  },
];

export function getShopTheme(id) {
  return SHOP_THEMES.find((t) => t.id === id) || SHOP_THEMES[0];
}

export const SKILL_NODES = [
  {
    id: 'tiro',
    name: 'Potencia y Puntería',
    icon: '🎯',
    desc: 'Aumenta Tiro y Fuerza en partidos offline, Arcade y Desafíos (+2.5 pts/niv).',
    costs: [120, 220, 360, 540, 780],
    attrs: { tiro: 2.5, fuerza: 2.5 },
  },
  {
    id: 'ritmo',
    name: 'Velocidad Explosiva',
    icon: '⚡',
    desc: 'Potencia el Ritmo y la Aceleración de toda tu plantilla (+2.2 pts/niv).',
    costs: [120, 220, 360, 540, 780],
    attrs: { ritmo: 2.2, aceleracion: 2.2 },
  },
  {
    id: 'control',
    name: 'Control Tiki-Taka',
    icon: '🪄',
    desc: 'Mejora Control, Pase y Regate para encadenar combos Jogo Bonito (+2.5 pts/niv).',
    costs: [120, 220, 360, 540, 780],
    attrs: { control: 2.5, pase: 2.5, regate: 2.0 },
  },
  {
    id: 'porteria',
    name: 'Muralla Defensiva',
    icon: '🧤',
    desc: 'Refuerza Defensa y reflejos del Portero bajo palos (+2.5 pts/niv).',
    costs: [110, 200, 330, 500, 720],
    attrs: { defensa: 2.5, porteria: 2.5 },
  },
  {
    id: 'resistencia',
    name: 'Pulmón Infinito',
    icon: '❤️‍🔥',
    desc: 'Incrementa Resistencia y Físico para dominar el Tiempo Épico (+3 pts/niv).',
    costs: [110, 200, 330, 500, 720],
    attrs: { resistencia: 3.0, fisico: 2.0 },
  },
];

export const STREAK_REWARDS = [
  { day: 1, coins: 100, xp: 30, label: '100 Créditos + 30 XP' },
  { day: 2, coins: 150, xp: 45, label: '150 Créditos + 45 XP' },
  { day: 3, coins: 220, xp: 75, label: '220 Créditos + 75 XP' },
  { day: 4, coins: 280, xp: 90, label: '280 Créditos + 90 XP' },
  { day: 5, coins: 360, xp: 120, pack: 'bronce', label: '360 Créditos + Sobre Bronce' },
  { day: 6, coins: 450, xp: 150, label: '450 Créditos + 150 XP' },
  { day: 7, coins: 750, xp: 240, pack: 'oro', label: 'Cofre Dorado (750 Cr + Sobre Oro)' },
];

export const PACKS = [
  { id: 'bronce', name: 'Sobre Bronce', price: 150, count: 3, minRarity: 'rara', desc: '3 cartas de Estrellas Sudamericanas (mín. 1 Rara).' },
  { id: 'oro', name: 'Sobre Oro', price: 350, count: 4, minRarity: 'epica', desc: '4 cartas con al menos 1 carta Épica o superior garantizada.' },
  { id: 'idolo', name: 'Sobre Ídolo', price: 700, count: 5, minRarity: 'idolo', desc: '5 cartas estelares con alta probabilidad de Ídolo legendario.' },
];

export const RARITY_LABEL = {
  comun: 'COMÚN',
  rara: 'RARA',
  epica: 'ÉPICA',
  idolo: 'ÍDOLO',
};

const MOTTOS = [
  'Magia pura en los últimos 30 metros.',
  'Pulmón inagotable y liderazgo total.',
  'Especialista en bombazos al ángulo.',
  'Visión milimétrica para el pase filtrado.',
  'Muralla infranqueable en el mano a mano.',
  'Maestro del regate callejero y el caño.',
];

// Catálogo determinista de 40 cartas coleccionables extraídas de las figuras de cada club.
export const CARDS_CATALOG = (() => {
  const cards = [];
  const starNums = new Set([10, 9, 7, 1]);
  let idx = 0;
  for (const team of TEAMS) {
    const picks = team.squad.filter((p) => starNums.has(p.number)).slice(0, 2);
    for (const p of picks) {
      let rarity = 'comun';
      if (p.ovr >= 88) rarity = 'idolo';
      else if (p.ovr >= 84) rarity = 'epica';
      else if (p.ovr >= 80) rarity = 'rara';
      cards.push({
        id: `card-${p.id}`,
        name: p.name,
        short: p.short,
        pos: p.pos,
        number: p.number,
        ovr: p.ovr,
        rarity,
        teamId: team.id,
        teamName: team.name,
        teamShort: team.short,
        club: team.short,
        country: team.country,
        colors: { shirt: team.home.shirt, accent: team.home.accent, num: team.home.num },
        motto: MOTTOS[idx % MOTTOS.length],
      });
      idx++;
      if (cards.length >= 40) break;
    }
    if (cards.length >= 40) break;
  }
  return cards;
})();

export function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function yesterdayKey(d = new Date()) {
  const prev = new Date(d.getTime() - 86400000);
  return todayKey(prev);
}

export function weekKey(d = new Date()) {
  const dt = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((dt - yearStart) / 86400000) + 1) / 7);
  return `${dt.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

const DAILY_MISSION_POOL = [
  { id: 'd_goals_3', stat: 'goals', target: 3, title: 'Olfato Goleador', desc: 'Marca 3 goles en cualquier modo.', xp: 110, coins: 120 },
  { id: 'd_win_1', stat: 'wins', target: 1, title: 'Victoria del Día', desc: 'Gana 1 partido completo o desafío.', xp: 120, coins: 140 },
  { id: 'd_combo4', stat: 'combo4', target: 1, title: 'Jogo Bonito ×4', desc: 'Encadena 4 pases seguidos sin perder el balón.', xp: 100, coins: 110 },
  { id: 'd_outside', stat: 'outsideGoals', target: 1, title: 'Francotirador', desc: 'Marca 1 gol desde fuera del área.', xp: 130, coins: 150 },
  { id: 'd_onfire', stat: 'onFire', target: 1, title: 'Jugador En Racha', desc: 'Activa el estado En Racha con un jugador.', xp: 105, coins: 125 },
  { id: 'd_targets', stat: 'targetsRun', target: 1, title: 'Puntería de Élite', desc: 'Completa una ronda de Tiro al Blanco.', xp: 100, coins: 120 },
  { id: 'd_arcade', stat: 'arcadeWin', target: 1, title: 'Rey del Arcade', desc: 'Gana un partido en cualquier modo Arcade.', xp: 135, coins: 160 },
  { id: 'd_perfect', stat: 'perfectShots', target: 2, title: 'Zona Dorada', desc: 'Ejecuta 2 tiros perfectos.', xp: 115, coins: 130 },
];

const WEEKLY_MISSION_POOL = [
  { id: 'w_wins_5', stat: 'wins', target: 5, title: 'Campaña Imparable', desc: 'Gana 5 partidos esta semana.', xp: 340, coins: 420 },
  { id: 'w_goals_12', stat: 'goals', target: 12, title: 'Artillero Continental', desc: 'Anota 12 goles durante la semana.', xp: 300, coins: 380 },
  { id: 'w_clean_2', stat: 'cleanSheets', target: 2, title: 'Cerrojo Total', desc: 'Mantén la portería a cero en 2 victorias.', xp: 320, coins: 400 },
  { id: 'w_targets_1200', stat: 'targets1200', target: 1, title: 'Francotirador Dorado', desc: 'Supera 1.200 puntos en Tiro al Blanco.', xp: 290, coins: 360 },
];

function buildMissionsForPeriod(seedStr, pool, count) {
  const rng = new RNG(hashString(seedStr));
  const copy = pool.slice();
  const picked = [];
  while (picked.length < count && copy.length) {
    const idx = rng.int(0, copy.length - 1);
    const tpl = copy.splice(idx, 1)[0];
    picked.push({ ...tpl, progress: 0, claimed: false });
  }
  return picked;
}

export function ensureMetaState(save) {
  const d = save.data;
  if (!d.meta || typeof d.meta !== 'object') d.meta = {};
  const m = d.meta;
  m.xp = Number.isFinite(m.xp) ? m.xp : 0;
  m.coins = Number.isFinite(m.coins) ? m.coins : 250; // bono inicial amigable para probar la tienda
  m.streakDays = Number.isFinite(m.streakDays) ? m.streakDays : 0;
  m.lastStreakClaimDate = m.lastStreakClaimDate || null;
  m.unlockedBalls = Array.isArray(m.unlockedBalls) && m.unlockedBalls.length ? m.unlockedBalls : ['clasico'];
  if (!m.unlockedBalls.includes('clasico')) m.unlockedBalls.unshift('clasico');
  m.equippedBall = m.equippedBall || 'clasico';
  m.unlockedThemes = Array.isArray(m.unlockedThemes) && m.unlockedThemes.length ? m.unlockedThemes : ['standard'];
  if (!m.unlockedThemes.includes('standard')) m.unlockedThemes.unshift('standard');
  m.equippedTheme = m.equippedTheme || 'standard';
  m.skills = m.skills && typeof m.skills === 'object' ? m.skills : {};
  for (const node of SKILL_NODES) {
    m.skills[node.id] = clamp(Number(m.skills[node.id] || 0), 0, 5);
  }
  m.cards = m.cards && typeof m.cards === 'object' ? m.cards : {};
  m.records = Object.assign({
    maxShotKmh: 0,
    longestGoalM: 0,
    biggestWinDiff: 0,
    bestCombo: 0,
    bestTargetsScore: 0,
    bestFreekickScore: 0,
    bestGkScore: 0,
    mostGoalsMatch: 0,
  }, m.records || {});
  m.hallOfFame = Array.isArray(m.hallOfFame) ? m.hallOfFame : [];
  m.rivalries = m.rivalries && typeof m.rivalries === 'object' ? m.rivalries : {};
  m.dailyChallengeDoneDate = m.dailyChallengeDoneDate || null;
  m.voiceCommentary = !!m.voiceCommentary;

  const tk = todayKey();
  const wk = weekKey();
  if (!m.dailyMissions || m.dailyMissions.date !== tk) {
    m.dailyMissions = { date: tk, items: buildMissionsForPeriod(`daily-${tk}`, DAILY_MISSION_POOL, 3) };
  }
  if (!m.weeklyMissions || m.weeklyMissions.week !== wk) {
    m.weeklyMissions = { week: wk, items: buildMissionsForPeriod(`weekly-${wk}`, WEEKLY_MISSION_POOL, 2) };
  }
  return m;
}

export function getDailyChallenge(saveOrDate = todayKey()) {
  const saveObj = saveOrDate && typeof saveOrDate === 'object' ? saveOrDate : null;
  const dateStr = typeof saveOrDate === 'string' ? saveOrDate : todayKey();
  const meta = saveObj ? ensureMetaState(saveObj) : null;
  const rng = new RNG(hashString(`daily-challenge-${dateStr}`));
  const homeIdx = rng.int(0, TEAMS.length - 1);
  let awayIdx = rng.int(0, TEAMS.length - 1);
  if (awayIdx === homeIdx) awayIdx = (homeIdx + 3) % TEAMS.length;
  const home = TEAMS[homeIdx];
  const away = TEAMS[awayIdx];
  const scenarios = [
    {
      id: 'remontada_lluvia',
      title: 'Remontada Bajo Lluvia',
      desc: `Empiezas 0-2 en el minuto 55' contra ${away.name}. ¡Dale la vuelta bajo la tormenta!`,
      difficulty: 'dificil',
      startMinute: 55,
      startScore: [0, 2],
      weather: 'lluvia',
      turf: 'mojado',
      arcadeMode: 'classic',
      staminaStart: 0.78,
      rewardXp: 240,
      rewardCoins: 320,
    },
    {
      id: 'bombazos_noche',
      title: 'Noche de Bombazos ×2',
      desc: `Empate 1-1 desde el min 60'. Los goles desde fuera del área valen doble ante ${away.name}.`,
      difficulty: 'normal',
      startMinute: 60,
      startScore: [1, 1],
      weather: 'noche',
      turf: 'normal',
      arcadeMode: 'longshot2',
      staminaStart: 0.82,
      rewardXp: 230,
      rewardCoins: 300,
    },
    {
      id: 'gol_oro_clasico',
      title: 'Muerte Súbita Continental',
      desc: `0-0 en el minuto 72'. Modo Gol de Oro: quien marque primero frente a ${away.name} gana.`,
      difficulty: 'normal',
      startMinute: 72,
      startScore: [0, 0],
      weather: 'despejado',
      turf: 'normal',
      arcadeMode: 'goldengoal',
      staminaStart: 0.74,
      rewardXp: 220,
      rewardCoins: 300,
    },
    {
      id: 'caos_estelar',
      title: 'Tormenta Arcade Caos',
      desc: `Pierdes 1-2 en el min 58'. Aprovecha los orbes potenciadores 3D para remontar a ${away.name}.`,
      difficulty: 'dificil',
      startMinute: 58,
      startScore: [1, 2],
      weather: 'dinamico',
      turf: 'auto',
      arcadeMode: 'chaos',
      staminaStart: 0.85,
      rewardXp: 260,
      rewardCoins: 350,
    },
  ];
  const sc = scenarios[rng.int(0, scenarios.length - 1)];
  return {
    ...sc,
    date: dateStr,
    homeId: home.id,
    awayId: away.id,
    home,
    away,
    rival: away,
    doneToday: meta ? meta.dailyChallengeDoneDate === dateStr : false,
  };
}

export function canClaimDailyStreak(saveOrMeta) {
  const m = (saveOrMeta && saveOrMeta.data) ? ensureMetaState(saveOrMeta) : saveOrMeta;
  if (!m) return null;
  const tk = todayKey();
  if (m.lastStreakClaimDate === tk) return null;
  const yk = yesterdayKey();
  const nextDay = m.lastStreakClaimDate === yk ? ((m.streakDays % 7) + 1) : 1;
  const reward = STREAK_REWARDS[clamp(nextDay - 1, 0, 6)];
  return { nextDay, reward };
}

export function claimDailyStreak(save) {
  const m = ensureMetaState(save);
  const tk = todayKey();
  if (m.lastStreakClaimDate === tk) return null;
  const yk = yesterdayKey();
  if (m.lastStreakClaimDate === yk) {
    m.streakDays = (m.streakDays % 7) + 1;
  } else {
    m.streakDays = 1;
  }
  m.lastStreakClaimDate = tk;
  const reward = STREAK_REWARDS[clamp(m.streakDays - 1, 0, 6)];
  m.coins += reward.coins;
  const prevLvl = levelFromXp(m.xp).level;
  m.xp += reward.xp;
  const newLvl = levelFromXp(m.xp).level;
  let pulledCards = [];
  if (reward.pack) {
    pulledCards = grantPackCards(m, reward.pack);
  }
  save.save();
  return { day: m.streakDays, reward, pulledCards, leveledUp: newLvl > prevLvl, level: newLvl };
}

export function getSkillBonuses(save) {
  const m = ensureMetaState(save);
  const bonuses = {};
  for (const node of SKILL_NODES) {
    const lvl = m.skills[node.id] || 0;
    if (lvl <= 0) continue;
    for (const [attr, delta] of Object.entries(node.attrs)) {
      bonuses[attr] = (bonuses[attr] || 0) + delta * lvl;
    }
  }
  return bonuses;
}

export function buyBall(save, ballId) {
  const m = ensureMetaState(save);
  const def = getBallDef(ballId);
  if (m.unlockedBalls.includes(def.id)) {
    m.equippedBall = def.id;
    save.save();
    return { ok: true, equipped: true };
  }
  if (m.coins < def.price) return { ok: false, reason: 'Créditos insuficientes' };
  m.coins -= def.price;
  m.unlockedBalls.push(def.id);
  m.equippedBall = def.id;
  save.save();
  return { ok: true, purchased: true };
}

export function buyTheme(save, themeId) {
  const m = ensureMetaState(save);
  const def = getShopTheme(themeId);
  if (m.unlockedThemes.includes(def.id)) {
    m.equippedTheme = def.id;
    save.save();
    return { ok: true, equipped: true };
  }
  if (m.coins < def.price) return { ok: false, reason: 'Créditos insuficientes' };
  m.coins -= def.price;
  m.unlockedThemes.push(def.id);
  m.equippedTheme = def.id;
  save.save();
  return { ok: true, purchased: true };
}

export function upgradeSkill(save, nodeId) {
  const m = ensureMetaState(save);
  const node = SKILL_NODES.find((n) => n.id === nodeId);
  if (!node) return { ok: false };
  const lvl = m.skills[nodeId] || 0;
  if (lvl >= 5) return { ok: false, reason: 'Nivel máximo alcanzado' };
  const cost = node.costs[lvl];
  if (m.coins < cost) return { ok: false, reason: 'Créditos insuficientes' };
  m.coins -= cost;
  m.skills[nodeId] = lvl + 1;
  save.save();
  return { ok: true, level: lvl + 1, cost };
}

function pickCardByRarity(pools, minRarity, rng) {
  const order = ['comun', 'rara', 'epica', 'idolo'];
  const minIdx = order.indexOf(minRarity);
  const roll = rng.next();
  let rarity = 'comun';
  if (minRarity === 'idolo') {
    rarity = roll < 0.28 ? 'idolo' : roll < 0.65 ? 'epica' : 'rara';
  } else if (minRarity === 'epica') {
    rarity = roll < 0.08 ? 'idolo' : roll < 0.45 ? 'epica' : 'rara';
  } else {
    rarity = roll < 0.03 ? 'idolo' : roll < 0.16 ? 'epica' : roll < 0.45 ? 'rara' : 'comun';
  }
  if (order.indexOf(rarity) < minIdx) rarity = minRarity;
  for (let i = order.indexOf(rarity); i >= 0; i--) {
    const arr = pools[order[i]];
    if (arr && arr.length) return arr[rng.int(0, arr.length - 1)];
  }
  return CARDS_CATALOG[0];
}

function grantPackCards(meta, packId) {
  const pack = PACKS.find((p) => p.id === packId) || PACKS[0];
  const rng = new RNG((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
  const pools = { comun: [], rara: [], epica: [], idolo: [] };
  for (const c of CARDS_CATALOG) pools[c.rarity].push(c);
  const out = [];
  for (let i = 0; i < pack.count; i++) {
    const guarantee = i === 0 ? pack.minRarity : 'comun';
    const card = pickCardByRarity(pools, guarantee, rng);
    const isNew = !meta.cards[card.id];
    meta.cards[card.id] = (meta.cards[card.id] || 0) + 1;
    let duplicateCoins = 0;
    if (!isNew) {
      duplicateCoins = card.rarity === 'idolo' ? 140 : card.rarity === 'epica' ? 75 : card.rarity === 'rara' ? 35 : 15;
      meta.coins += duplicateCoins;
    }
    out.push({ card, isNew, duplicateCoins });
  }
  return out;
}

export function openPack(save, packId) {
  const m = ensureMetaState(save);
  const pack = PACKS.find((p) => p.id === packId);
  if (!pack) return { ok: false };
  if (m.coins < pack.price) return { ok: false, reason: 'Créditos insuficientes' };
  m.coins -= pack.price;
  const pulled = grantPackCards(m, packId);
  save.save();
  return { ok: true, pack, pulled };
}

export function claimMission(save, scope, missionId) {
  const m = ensureMetaState(save);
  const box = scope === 'weekly' ? m.weeklyMissions : m.dailyMissions;
  const item = box?.items?.find((x) => x.id === missionId);
  if (!item || item.claimed || item.progress < item.target) return null;
  item.claimed = true;
  const prevLvl = levelFromXp(m.xp).level;
  m.xp += item.xp;
  m.coins += item.coins;
  const newLvl = levelFromXp(m.xp).level;
  save.save();
  return { item, xp: item.xp, coins: item.coins, leveledUp: newLvl > prevLvl, level: newLvl };
}

export function getNemesisInfo(save) {
  const m = ensureMetaState(save);
  let bestId = null;
  let bestScore = -1;
  for (const [id, r] of Object.entries(m.rivalries)) {
    const total = (r.w || 0) + (r.d || 0) + (r.l || 0);
    if (total < 1) continue;
    const score = (r.l || 0) * 3.2 + (r.d || 0) * 1.1 + total * 0.4;
    if (score > bestScore && ((r.l || 0) >= 1 || total >= 2)) {
      bestScore = score;
      bestId = id;
    }
  }
  if (!bestId) return null;
  const team = TEAMS.find((t) => t.id === bestId);
  const rec = m.rivalries[bestId];
  return team ? { team, record: rec, intensity: bestScore } : null;
}

/** Guarda un gol destacado en el Salón de la Fama del usuario (máximo 15 mejores). */
export function recordGoalHallOfFame(save, entry) {
  if (!save || !entry) return null;
  const m = ensureMetaState(save);
  const speed = Math.round(Number(entry.speedKmh) || 0);
  const dist = Math.round((Number(entry.distM) || 0) * 10) / 10;
  const score = speed + dist * 2.2 + (entry.topBins ? 45 : 0) + (entry.superNova ? 40 : 0);
  const item = {
    scorer: String(entry.scorer || 'Jugador').slice(0, 22),
    team: String(entry.team || 'Club').slice(0, 20),
    rival: entry.rival ? String(entry.rival).slice(0, 20) : '',
    minute: Math.max(1, Math.round(Number(entry.minute) || 1)),
    kind: String(entry.kind || 'Golazo').slice(0, 28),
    speedKmh: speed,
    distM: dist,
    topBins: !!entry.topBins,
    superNova: !!entry.superNova,
    score: Math.round(score),
    date: todayKey(),
  };
  m.hallOfFame.push(item);
  m.hallOfFame.sort((a, b) => (b.score || 0) - (a.score || 0));
  if (m.hallOfFame.length > 15) m.hallOfFame.length = 15;
  save.save();
  return item;
}

/** Calcula rating S/A/B/C, XP, Créditos, Misiones, Récords y Rivalidad tras un partido o minijuego. */
export function applyMatchProgression(save, report) {
  const m = ensureMetaState(save);
  const prevInfo = levelFromXp(m.xp);

  const gf = report.gf || 0;
  const ga = report.ga || 0;
  const won = gf > ga || !!report.shootoutWin;
  const drawn = !won && gf === ga && !report.shootoutLoss;
  const diff = gf - ga;
  const isTargets = report.mode === 'targets';
  const isFreekick = report.mode === 'freekick_challenge';
  const isGk = report.mode === 'gk_challenge';
  const isChallenge = isTargets || isFreekick || isGk;
  const challengeScore = isFreekick
    ? (report.freekickScore ?? report.targetScore ?? 0)
    : isGk
      ? (report.gkScore ?? report.targetScore ?? 0)
      : (report.targetScore ?? 0);

  // Calificación de rendimiento (1.0 - 10.0) -> S / A / B / C
  let rating = 6.0;
  if (isChallenge) {
    rating = clamp(5.0 + challengeScore / (isGk ? 260 : isFreekick ? 340 : 420), 4.5, 10.0);
  } else {
    rating += won ? 1.6 : drawn ? 0.5 : -0.6;
    rating += clamp(diff * 0.45, -1.5, 1.8);
    rating += clamp((report.maxCombo || 0) * 0.14, 0, 0.9);
    rating += clamp((report.perfectShots || 0) * 0.25, 0, 0.7);
    rating += (report.onFireCount || 0) > 0 ? 0.4 : 0;
    if (ga === 0 && won) rating += 0.5;
    rating = clamp(rating, 3.5, 10.0);
  }
  const grade = rating >= 8.8 ? 'S' : rating >= 7.5 ? 'A' : rating >= 6.2 ? 'B' : 'C';

  // XP & Créditos
  let xp = isChallenge ? Math.round(50 + challengeScore * 0.09) : (won ? 120 : drawn ? 70 : 45);
  let coins = isChallenge ? Math.round(55 + challengeScore * 0.11) : (won ? 140 : drawn ? 80 : 50);

  xp += gf * 18 + (report.outsideGoals || 0) * 20 + (report.perfectShots || 0) * 12 + (report.topBinsCount || 0) * 35 + (report.celebrationBonus ? 25 : 0);
  coins += gf * 16 + (report.outsideGoals || 0) * 24 + (report.onFireCount || 0) * 20 + (report.topBinsCount || 0) * 60 + (report.maxCombo >= 4 ? report.maxCombo * 6 : 0);
  if (ga === 0 && won && !isChallenge) { xp += 30; coins += 40; }
  if (report.goldenHour) { xp *= 2; coins *= 2; }

  // Bonus Némésis
  let nemesisBonus = false;
  if (!isChallenge && report.opponentId) {
    const nem = getNemesisInfo(save);
    if (nem && nem.team.id === report.opponentId && won) {
      nemesisBonus = true;
      xp = Math.round(xp * 1.5);
      coins = Math.round(coins * 1.5);
    }
    const r = m.rivalries[report.opponentId] || { w: 0, d: 0, l: 0 };
    if (won) r.w++;
    else if (drawn) r.d++;
    else r.l++;
    m.rivalries[report.opponentId] = r;
  }

  // Bonus Desafío del Día
  let dailyChallengeCompleted = false;
  if (report.dailyChallenge && won) {
    const tk = todayKey();
    if (m.dailyChallengeDoneDate !== tk) {
      m.dailyChallengeDoneDate = tk;
      dailyChallengeCompleted = true;
      xp = xp * 2 + (report.dailyChallenge.rewardXp || 200);
      coins += (report.dailyChallenge.rewardCoins || 300);
    }
  }

  m.xp += xp;
  m.coins += coins;
  const newInfo = levelFromXp(m.xp);

  // Récords personales
  const newRecords = [];
  const checkRec = (key, val, label, unit) => {
    if (val > (m.records[key] || 0)) {
      m.records[key] = Math.round(val * 10) / 10;
      newRecords.push({ key, val: m.records[key], label, unit });
    }
  };
  if ((report.maxShotKmh || 0) > 0) checkRec('maxShotKmh', report.maxShotKmh, 'Tiro más potente', 'km/h');
  if ((report.longestGoalM || 0) > 0) checkRec('longestGoalM', report.longestGoalM, 'Gol más lejano', 'm');
  if (!isChallenge && diff > 0) checkRec('biggestWinDiff', diff, 'Mayor goleada', 'goles');
  if ((report.maxCombo || 0) >= 3) checkRec('bestCombo', report.maxCombo, 'Combo Jogo Bonito', 'pases');
  if (!isChallenge && gf > 0) checkRec('mostGoalsMatch', gf, 'Goles en 1 partido', 'goles');
  if (isTargets && challengeScore > 0) checkRec('bestTargetsScore', challengeScore, 'Tiro al Blanco', 'pts');
  if (isFreekick && challengeScore > 0) checkRec('bestFreekickScore', challengeScore, 'Maestro de Faltas', 'pts');
  if (isGk && challengeScore > 0) checkRec('bestGkScore', challengeScore, 'Portero Heroico', 'pts');

  // Avance de Misiones Diarias y Semanales
  const deltas = {
    goals: gf,
    wins: won && !isChallenge ? 1 : 0,
    outsideGoals: report.outsideGoals || 0,
    combo4: (report.maxCombo || 0) >= 4 ? 1 : 0,
    onFire: (report.onFireCount || 0) > 0 ? 1 : 0,
    targetsRun: isChallenge ? 1 : 0,
    targets1200: isChallenge && challengeScore >= 1200 ? 1 : 0,
    arcadeWin: won && report.arcadeMode && report.arcadeMode !== 'classic' ? 1 : 0,
    perfectShots: report.perfectShots || 0,
    cleanSheets: won && !isChallenge && ga === 0 ? 1 : 0,
  };
  const newlyCompletedMissions = [];
  for (const box of [m.dailyMissions.items, m.weeklyMissions.items]) {
    for (const item of box) {
      const add = deltas[item.stat] || 0;
      if (add > 0 && item.progress < item.target) {
        const before = item.progress;
        item.progress = Math.min(item.target, item.progress + add);
        if (before < item.target && item.progress >= item.target) {
          newlyCompletedMissions.push(item);
        }
      }
    }
  }

  save.save();
  return {
    rating: Number(rating.toFixed(1)),
    grade,
    xpEarned: xp,
    coinsEarned: coins,
    leveledUp: newInfo.level > prevInfo.level,
    prevLevel: prevInfo.level,
    levelInfo: newInfo,
    newRecords,
    nemesisBonus,
    dailyChallengeCompleted,
    newlyCompletedMissions,
  };
}
