// Módulo LeagueEcosystem: jerarquía de titularidad, química con compañeros,
// tabla de goleadores/asistencias de la liga, redes sociales/prensa simulada
// y récords personales históricos (títulos, MVP, Bota de Oro, Balón de Oro).

import { TEAMS, SA_TEAMS, EU_TEAMS, getTeam, getTeamRegion } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import { ensureNarrativeState, queueNarrativeMilestone } from './NarrativeSystem.js';

const STATUS_LABELS = {
  banquillo: 'Banquillo / Promesa',
  rotacion: 'Jugador de Rotación',
  titular: 'Titular Indiscutible',
  capitan: 'Capitán del Equipo',
};

/** Rivalidades históricas por club (afectan presión, moral, fama y vínculo con la hinchada). */
export const CLUB_RIVALRIES = [
  { pairs: ['RIV', 'BOC'], name: 'Superclásico', intensity: 98, pressure: 18, moraleWin: 14, moraleLoss: -12 },
  { pairs: ['RAC', 'IND'], name: 'Clásico de Avellaneda', intensity: 94, pressure: 15, moraleWin: 12, moraleLoss: -10 },
  { pairs: ['EDL', 'SLO'], name: 'Clásico Porteño', intensity: 82, pressure: 11, moraleWin: 9, moraleLoss: -7 },
  { pairs: ['FLA', 'FLU'], name: 'Fla-Flu', intensity: 95, pressure: 16, moraleWin: 13, moraleLoss: -11 },
  { pairs: ['PAL', 'COR'], name: 'Derby Paulista', intensity: 95, pressure: 16, moraleWin: 13, moraleLoss: -11 },
  { pairs: ['GRE', 'INT'], name: 'Gre-Nal', intensity: 96, pressure: 17, moraleWin: 13, moraleLoss: -11 },
  { pairs: ['CAM', 'CRU'], name: 'Clássico Mineiro', intensity: 90, pressure: 14, moraleWin: 11, moraleLoss: -9 },
  { pairs: ['SAO', 'COR'], name: 'Majestoso', intensity: 91, pressure: 14, moraleWin: 11, moraleLoss: -9 },
  { pairs: ['PEN', 'NAC'], name: 'Clásico Uruguayo', intensity: 96, pressure: 17, moraleWin: 13, moraleLoss: -11 },
  { pairs: ['COL', 'UCH'], name: 'Superclásico Chileno', intensity: 93, pressure: 15, moraleWin: 12, moraleLoss: -10 },
  { pairs: ['MIL', 'NAC'], name: 'Clásico Colombiano', intensity: 89, pressure: 13, moraleWin: 10, moraleLoss: -8 },
  { pairs: ['ALI', 'UNI'], name: 'Superclásico Peruano', intensity: 92, pressure: 14, moraleWin: 11, moraleLoss: -9 },
  { pairs: ['OLI', 'CER'], name: 'Superclásico Paraguayo', intensity: 93, pressure: 15, moraleWin: 12, moraleLoss: -10 },
  { pairs: ['LDU', 'BSC'], name: 'Clásico Ecuatoriano', intensity: 88, pressure: 13, moraleWin: 10, moraleLoss: -8 },
  { pairs: ['BOL', 'STR'], name: 'Clásico Paceño', intensity: 90, pressure: 13, moraleWin: 11, moraleLoss: -9 },
  { pairs: ['CAR', 'TAC'], name: 'Clásico Venezolano', intensity: 87, pressure: 12, moraleWin: 10, moraleLoss: -8 },
  { pairs: ['RMA', 'BAR'], name: 'El Clásico', intensity: 99, pressure: 20, moraleWin: 15, moraleLoss: -13 },
  { pairs: ['MCI', 'LIV'], name: 'Clásico Moderno Premier', intensity: 90, pressure: 14, moraleWin: 11, moraleLoss: -9 },
  { pairs: ['INT', 'ACM'], name: 'Derby della Madonnina', intensity: 95, pressure: 16, moraleWin: 13, moraleLoss: -11 },
  { pairs: ['PSG', 'MAR'], name: 'Le Classique', intensity: 91, pressure: 14, moraleWin: 11, moraleLoss: -9 },
  { pairs: ['BAY', 'BVB'], name: 'Der Klassiker', intensity: 92, pressure: 15, moraleWin: 12, moraleLoss: -10 },
];

export function getRivalryInfo(clubId, oppId) {
  const a = getTeam(clubId);
  const b = getTeam(oppId);
  if (!a || !b || a.id === b.id) return null;
  const hit = CLUB_RIVALRIES.find((r) => (
    (a.short === r.pairs[0] && b.short === r.pairs[1])
    || (a.short === r.pairs[1] && b.short === r.pairs[0])
  ));
  if (hit) {
    return { isRival: true, tier: 'clasico', ...hit };
  }
  if (a.country && b.country && a.country === b.country) {
    return {
      isRival: true,
      tier: 'derby_pais',
      name: `Duelo Regional (${a.country})`,
      intensity: 64,
      pressure: 8,
      moraleWin: 7,
      moraleLoss: -5,
    };
  }
  return null;
}

export function getSquadStatusLabel(status) {
  return STATUS_LABELS[status] || STATUS_LABELS.rotacion;
}

function seedLeagueRivals(clubId) {
  const pool = getTeamRegion(clubId) === 'eu' ? EU_TEAMS : SA_TEAMS;
  const stars = [];
  for (const t of pool) {
    if (t.id === clubId) continue;
    const att = (t.squad || []).filter((p) => ['ST', 'LW', 'RW', 'CAM'].includes(p.pos))
      .sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0] || (t.squad || [])[0];
    if (att) {
      stars.push({
        id: att.id || `lg_${t.id}`,
        name: att.short || att.name || 'Figura',
        clubShort: t.short,
        goals: Math.floor(Math.random() * 2),
        assists: Math.floor(Math.random() * 2),
        ovr: att.ovr || 78,
      });
    }
    if (stars.length >= 10) break;
  }
  return stars;
}

function seedTeammateBonds(clubId, playerName) {
  const club = getTeam(clubId) || TEAMS[0];
  const mates = (club.squad || []).filter((p) => p.name !== playerName);
  const roles = ['mentor', 'aliado', 'aprendiz', 'competidor'];
  return mates.slice(0, 4).map((p, idx) => ({
    name: p.short || p.name,
    pos: p.pos || 'CM',
    ovr: p.ovr || 74,
    role: idx === 0 ? 'mentor' : roles[idx % roles.length],
    bond: idx === 0 ? 64 : 52 + Math.floor(Math.random() * 14),
    sessions: 0,
  }));
}

export function ensureEcosystemState(career) {
  if (!career) return null;
  if (!career.ecosystem) {
    career.ecosystem = {
      squadStatus: 'rotacion',
      teammates: seedTeammateBonds(career.clubId, career.player?.name),
      activeMentorIdx: 0,
      leagueStars: seedLeagueRivals(career.clubId),
      followers: 12000,
      socialSentiment: 18, // -100..100
      socialFeed: [
        {
          week: 1,
          author: '@PrensaSudamericana',
          text: `Nueva joya en ${getTeam(career.clubId)?.short || 'la liga'}: atentos a ${career.player?.short || 'la promesa'}.`,
          likes: 420,
          sentiment: 'pos',
        },
      ],
      records: {
        titles: 0,
        mvpAwards: 0,
        goldenBoots: 0,
        goldenBalls: 0,
        bestSeasonGoals: 0,
        bestSeasonAssists: 0,
        bestSeasonRating: 0,
        hatTricks: 0,
      },
      lastClubId: career.clubId,
    };
  }
  const e = career.ecosystem;
  if (e.lastClubId !== career.clubId) {
    e.teammates = seedTeammateBonds(career.clubId, career.player?.name);
    e.activeMentorIdx = 0;
    e.lastClubId = career.clubId;
  }
  if (!Array.isArray(e.teammates)) e.teammates = seedTeammateBonds(career.clubId, career.player?.name);
  for (let i = 0; i < e.teammates.length; i++) {
    const tm = e.teammates[i];
    if (!tm.role) tm.role = i === 0 ? 'mentor' : i === 1 ? 'aliado' : i === 2 ? 'aprendiz' : 'competidor';
    if (typeof tm.sessions !== 'number') tm.sessions = 0;
    if (typeof tm.ovr !== 'number') tm.ovr = 74;
  }
  if (typeof e.activeMentorIdx !== 'number') e.activeMentorIdx = 0;
  if (typeof e.followers !== 'number') e.followers = 12000;
  if (typeof e.socialSentiment !== 'number') e.socialSentiment = 18;
  if (!Array.isArray(e.leagueStars) || !e.leagueStars.length) e.leagueStars = seedLeagueRivals(career.clubId);
  if (!Array.isArray(e.socialFeed)) e.socialFeed = [];
  if (!e.records) {
    e.records = { titles: 0, mvpAwards: 0, goldenBoots: 0, goldenBalls: 0, bestSeasonGoals: 0, bestSeasonAssists: 0, bestSeasonRating: 0, hatTricks: 0 };
  }
  return e;
}

/** Calcula el bonus colectivo en cancha derivado de los vínculos con compañeros y el mentor activo. */
export function getTeamChemistryBonus(career) {
  const e = ensureEcosystemState(career);
  const mates = e?.teammates || [];
  if (!mates.length) return { avgBond: 55, chemBonus: 0, passBonus: 0, moraleBonus: 0, xpBonus: 1 };
  const avgBond = Math.round(mates.reduce((acc, tm) => acc + (tm.bond || 50), 0) / mates.length);
  const mentor = mates[e.activeMentorIdx] || mates.find((m) => m.role === 'mentor');
  const mentorBoost = mentor && mentor.bond >= 70 ? 1.5 : 0;
  const chemBonus = clamp(Math.round(((avgBond - 55) / 8 + mentorBoost) * 10) / 10, -2, 6);
  return {
    avgBond,
    chemBonus, // aplicado como delta de OVR colectivo / rendimiento simulado
    passBonus: clamp((avgBond - 55) * 0.0025, -0.04, 0.09),
    moraleBonus: avgBond >= 75 ? 3 : avgBond < 42 ? -3 : 0,
    xpBonus: mentor && mentor.role === 'mentor' && mentor.bond >= 65 ? 1.12 : 1.0,
    mentorName: mentor?.name || null,
  };
}

/** Entrena química/táctica con un compañero específico (sube vínculo, XP con mentor o baja tensión con competidor). */
export function trainWithTeammate(career, idx) {
  const e = ensureEcosystemState(career);
  const tm = e?.teammates?.[idx];
  if (!tm) return { ok: false, msg: 'Compañero no encontrado.' };
  const p = career.player;
  if ((p.fitness ?? 100) < 18) return { ok: false, msg: 'Estás demasiado fatigado para una sesión extra.' };
  p.fitness = clamp((p.fitness ?? 100) - 5, 10, 100);
  const gain = tm.role === 'mentor' ? 8 : tm.role === 'aprendiz' ? 9 : 7;
  tm.bond = clamp((tm.bond || 50) + gain, 10, 100);
  tm.sessions = (tm.sessions || 0) + 1;
  const nar = ensureNarrativeState(career);
  nar.meters.teamChem = clamp((nar.meters.teamChem ?? 60) + 3, 0, 100);

  let note = `Vínculo con ${tm.name} +${gain} (${tm.bond}%).`;
  if (tm.role === 'mentor') {
    p.xp = (p.xp || 0) + 38;
    note += ' +38 XP táctico de mentoría.';
  } else if (tm.role === 'aprendiz') {
    nar.meters.coachTrust = clamp((nar.meters.coachTrust ?? 60) + 2, 0, 100);
    note += ' Liderazgo +2 Confianza DT.';
  } else if (tm.role === 'competidor' && tm.bond >= 72) {
    tm.role = 'aliado';
    note += ' ¡Dejaron atrás la rivalidad y ahora son aliados!';
  }
  p.morale = clamp((p.morale ?? 70) + 2, 0, 100);
  career.news.unshift({ week: career.week, text: `Sesión con ${tm.name} (${tm.role}): ${note}` });
  return { ok: true, msg: note };
}

/** Asigna a un compañero como mentor o aprendiz principal del jugador. */
export function assignMentor(career, idx) {
  const e = ensureEcosystemState(career);
  const tm = e?.teammates?.[idx];
  if (!tm) return { ok: false, msg: 'Compañero no encontrado.' };
  e.activeMentorIdx = idx;
  tm.role = tm.ovr >= (career.player?.ovr || 70) ? 'mentor' : 'aprendiz';
  tm.bond = clamp((tm.bond || 50) + 4, 10, 100);
  career.news.unshift({
    week: career.week,
    text: tm.role === 'mentor'
      ? `${tm.name} ahora es tu mentor dentro del vestuario (+XP y química).`
      : `Tomaste a ${tm.name} como aprendiz dentro del plantel (+liderazgo).`,
  });
  return { ok: true, msg: `${tm.name} asignado como ${tm.role}.` };
}

/** Genera reacciones simuladas de público y prensa con impacto en moral, seguidores y patrocinios. */
export function generateSocialReactions(career, fx, perf, result) {
  const e = ensureEcosystemState(career);
  const club = getTeam(career.clubId);
  const p = career.player;
  const rivalry = fx ? getRivalryInfo(career.clubId, fx.opponentId) : null;
  const rating = perf?.rating || 6.5;
  const goals = perf?.goals || 0;
  const posts = [];
  let sentDelta = 0;
  let followerGain = 150 + Math.floor(Math.random() * 250);

  if (goals >= 3) {
    posts.push({
      week: career.week,
      author: '@EspnSur_Viral',
      text: `¡¡¡HAT-TRICK DE ${p.short}!!! Noche histórica (${fx?.scoreFor}-${fx?.scoreAgainst}) ante ${fx?.opponentShort || 'el rival'}.`,
      likes: 8500 + Math.floor(Math.random() * 5200),
      sentiment: 'pos',
    });
    sentDelta += 18;
    followerGain += 5800 + Math.floor(Math.random() * 3400);
  } else if (goals >= 2) {
    posts.push({
      week: career.week,
      author: '@DataFutbol',
      text: `¡DOBLETE de ${p.short}! Calificación ★${rating} ante ${fx?.opponentShort || 'el rival'}.`,
      likes: 3400 + Math.floor(Math.random() * 2100),
      sentiment: 'pos',
    });
    sentDelta += 12;
    followerGain += 2600 + Math.floor(Math.random() * 1400);
  } else if (rivalry?.tier === 'clasico' && result === 'win') {
    posts.push({
      week: career.week,
      author: '@LaHinchada',
      text: `¡GANAMOS EL ${rivalry.name.toUpperCase()}! ${p.short} jugó con el alma. #Historia`,
      likes: 5200 + Math.floor(Math.random() * 3200),
      sentiment: 'pos',
    });
    sentDelta += 14;
    followerGain += 3500;
  } else if (rating >= 8.0) {
    posts.push({
      week: career.week,
      author: '@LaHinchada',
      text: `Partidazo total de ${p.short} con ${club?.short || ''}. ¡Qué clase!`,
      likes: 2100 + Math.floor(Math.random() * 1500),
      sentiment: 'pos',
    });
    sentDelta += 9;
    followerGain += 1700;
  } else if (result === 'loss' && (rating < 6.4 || rivalry?.tier === 'clasico')) {
    posts.push({
      week: career.week,
      author: '@TribunaCritica',
      text: rivalry?.tier === 'clasico'
        ? `Dolorosa caída en el ${rivalry.name}. La hinchada le pide más carácter a ${p.short}.`
        : `Flaca noche de ${p.short} en la derrota de ${club?.short || ''}. Toca levantar cabeza.`,
      likes: 720 + Math.floor(Math.random() * 880),
      sentiment: 'neg',
    });
    sentDelta -= rivalry?.tier === 'clasico' ? 12 : 7;
    followerGain += 300; // incluso la polémica genera tráfico
  } else if (result === 'win') {
    posts.push({
      week: career.week,
      author: '@PrensaSudamericana',
      text: `${club?.short || ''} suma tres puntos clave con buen aporte de ${p.short}.`,
      likes: 980 + Math.floor(Math.random() * 750),
      sentiment: 'pos',
    });
    sentDelta += 4;
    followerGain += 720;
  }

  // Reacción viral de prensa si el sentimiento está disparado o por el piso
  e.socialSentiment = clamp(Math.round((e.socialSentiment || 0) + sentDelta), -100, 100);
  e.followers = Math.max(1000, Math.round((e.followers || 12000) + followerGain));
  if (sentDelta >= 10) {
    p.morale = clamp((p.morale ?? 70) + 4, 0, 100);
    const nar = ensureNarrativeState(career);
    nar.meters.fame = clamp((nar.meters.fame ?? 30) + 3, 0, 100);
    nar.meters.fanSupport = clamp((nar.meters.fanSupport ?? 50) + 4, 0, 100);
  } else if (sentDelta <= -7) {
    p.morale = clamp((p.morale ?? 70) - 4, 0, 100);
    const nar = ensureNarrativeState(career);
    nar.meters.fanSupport = clamp((nar.meters.fanSupport ?? 50) - 3, 0, 100);
  }

  for (const post of posts) e.socialFeed.unshift(post);
  if (e.socialFeed.length > 22) e.socialFeed.length = 22;
  return { sentDelta, followerGain, posts };
}

export function computeSquadStatus(career) {
  const nar = ensureNarrativeState(career);
  const p = career.player;
  const trust = nar.meters?.coachTrust ?? 60;
  const chem = nar.meters?.teamChem ?? 60;
  const rating = p.seasonStats?.avgRating || 6.8;
  const score = p.ovr * 0.45 + trust * 0.3 + chem * 0.12 + rating * 3.2;

  if (score >= 88 && p.seasonStats.apps >= 5 && trust >= 74) return 'capitan';
  if (score >= 76) return 'titular';
  if (score >= 64) return 'rotacion';
  return 'banquillo';
}

export function updateEcosystemAfterMatch(career, fx, perf, result) {
  const e = ensureEcosystemState(career);
  const rivalry = fx ? getRivalryInfo(career.clubId, fx.opponentId) : null;

  // Avanzar estrellas de la liga en la tabla
  for (const s of e.leagueStars) {
    if (Math.random() < (0.28 + (s.ovr - 75) * 0.015)) s.goals += 1;
    if (Math.random() < 0.24) s.assists += 1;
  }

  // Actualizar química con compañeros (afectada por rivalidad y asistencias)
  const baseBondDelta = result === 'win' ? (rivalry?.tier === 'clasico' ? 7 : 4) : result === 'draw' ? 1 : (rivalry?.tier === 'clasico' ? -4 : -2);
  for (const tm of e.teammates) {
    const roleMod = tm.role === 'competidor' && (perf?.rating || 7) >= 7.8 ? -1 : tm.role === 'aliado' ? 1 : 0;
    tm.bond = clamp((tm.bond || 50) + baseBondDelta + roleMod + ((perf?.assists || 0) > 0 ? 2 : 0), 15, 100);
  }

  // Presión y moral de rivalidad específica del club
  if (rivalry) {
    const nar = ensureNarrativeState(career);
    if (result === 'win') {
      career.player.morale = clamp((career.player.morale ?? 70) + rivalry.moraleWin, 0, 100);
      nar.meters.fanSupport = clamp((nar.meters.fanSupport ?? 50) + 6, 0, 100);
      career.news.unshift({ week: career.week, text: `¡Triunfo en el ${rivalry.name}! La moral del vestuario se dispara (+${rivalry.moraleWin}).` });
    } else if (result === 'loss') {
      career.player.morale = clamp((career.player.morale ?? 70) + rivalry.moraleLoss, 0, 100);
      nar.meters.fanSupport = clamp((nar.meters.fanSupport ?? 50) - 5, 0, 100);
      career.news.unshift({ week: career.week, text: `Derrota en el ${rivalry.name}. Crece la presión sobre el plantel (${rivalry.moraleLoss} moral).` });
    }
  }

  // Actualizar estatus en plantilla
  const nextStatus = computeSquadStatus(career);
  if (nextStatus !== e.squadStatus) {
    e.squadStatus = nextStatus;
    career.news.unshift({ week: career.week, text: `Nuevo estatus en el club: ${getSquadStatusLabel(nextStatus)}.` });
    if (nextStatus === 'capitan') queueNarrativeMilestone(career, { esCapitan: true });
  }

  // Récord de hat-tricks
  if ((perf?.goals || 0) >= 3) e.records.hatTricks += 1;

  // Reacciones simuladas en redes sociales / prensa
  generateSocialReactions(career, fx, perf, result);
}

export function getLeagueLeaderboards(career) {
  const e = ensureEcosystemState(career);
  const club = getTeam(career.clubId);
  const p = career.player;
  const selfRow = {
    id: 'self',
    name: p.short,
    clubShort: club?.short || 'CLUB',
    goals: p.seasonStats?.goals || 0,
    assists: p.seasonStats?.assists || 0,
    isSelf: true,
  };
  const all = [...e.leagueStars, selfRow];
  return {
    scorers: [...all].sort((a, b) => b.goals - a.goals).slice(0, 6),
    assists: [...all].sort((a, b) => b.assists - a.assists).slice(0, 6),
  };
}

export function updateEcosystemSeasonEnd(career) {
  const e = ensureEcosystemState(career);
  const p = career.player;
  const st = p.seasonStats || {};
  const r = e.records;
  r.bestSeasonGoals = Math.max(r.bestSeasonGoals, st.goals || 0);
  r.bestSeasonAssists = Math.max(r.bestSeasonAssists, st.assists || 0);
  r.bestSeasonRating = Math.max(r.bestSeasonRating, st.avgRating || 0);

  const boards = getLeagueLeaderboards(career);
  if (boards.scorers[0]?.isSelf && (st.goals || 0) >= 6) {
    r.goldenBoots += 1;
    career.news.unshift({ week: career.week, text: `¡BOTA DE ORO! Terminaste como máximo goleador (${st.goals} goles).` });
  }
  if ((st.avgRating || 0) >= 7.6) {
    r.mvpAwards += 1;
    career.news.unshift({ week: career.week, text: `¡PREMIO MVP de la Temporada ${career.season}!` });
  }
  if (p.ovr >= 85 && (st.avgRating || 0) >= 7.9 && (st.goals || 0) >= 9) {
    r.goldenBalls += 1;
    career.news.unshift({ week: career.week, text: `¡BALÓN DE ORO! Alcanzaste la cima del fútbol mundial.` });
  }
  const wins = (career.fixtures || []).filter((f) => f.played && (f.scoreFor ?? 0) > (f.scoreAgainst ?? 0)).length;
  if (wins >= Math.ceil((career.fixtures?.length || 16) * 0.62)) {
    r.titles += 1;
  }
  e.leagueStars = seedLeagueRivals(career.clubId);
}
