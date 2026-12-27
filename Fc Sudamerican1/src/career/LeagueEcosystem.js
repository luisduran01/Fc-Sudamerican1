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
  return (club.squad || [])
    .filter((p) => p.name !== playerName)
    .slice(0, 3)
    .map((p) => ({
      name: p.short || p.name,
      pos: p.pos || 'CM',
      bond: 55 + Math.floor(Math.random() * 14),
    }));
}

export function ensureEcosystemState(career) {
  if (!career) return null;
  if (!career.ecosystem) {
    career.ecosystem = {
      squadStatus: 'rotacion',
      teammates: seedTeammateBonds(career.clubId, career.player?.name),
      leagueStars: seedLeagueRivals(career.clubId),
      socialFeed: [
        { week: 1, author: '@PrensaSudamericana', text: `Nueva joya en ${getTeam(career.clubId)?.short || 'la liga'}: atentos a ${career.player?.short || 'la promesa'}.`, likes: 420 },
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
    e.lastClubId = career.clubId;
  }
  if (!Array.isArray(e.leagueStars) || !e.leagueStars.length) e.leagueStars = seedLeagueRivals(career.clubId);
  if (!Array.isArray(e.socialFeed)) e.socialFeed = [];
  if (!e.records) {
    e.records = { titles: 0, mvpAwards: 0, goldenBoots: 0, goldenBalls: 0, bestSeasonGoals: 0, bestSeasonAssists: 0, bestSeasonRating: 0, hatTricks: 0 };
  }
  return e;
}

export function syncEcosystemOnTransfer(career, prevClubId, newClubId) {
  const e = ensureEcosystemState(career);
  if (!e) return;
  e.teammates = seedTeammateBonds(newClubId, career.player?.name);
  e.lastClubId = newClubId;
  if (getTeamRegion(prevClubId) !== getTeamRegion(newClubId)) {
    e.leagueStars = seedLeagueRivals(newClubId);
  }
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
  const club = getTeam(career.clubId);
  const p = career.player;

  // Avanzar estrellas de la liga en la tabla
  for (const s of e.leagueStars) {
    if (Math.random() < (0.28 + (s.ovr - 75) * 0.015)) s.goals += 1;
    if (Math.random() < 0.24) s.assists += 1;
  }

  // Actualizar química con compañeros
  const bondDelta = result === 'win' ? 4 : result === 'draw' ? 1 : -2;
  for (const tm of e.teammates) {
    tm.bond = clamp(tm.bond + bondDelta + ((perf?.assists || 0) > 0 ? 2 : 0), 15, 100);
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

  // Publicaciones simuladas en redes / prensa
  const posts = [];
  if ((perf?.goals || 0) >= 2) {
    posts.push({ week: career.week, author: '@DataFutbol', text: `¡DOBLETE de ${p.short}! Calificación ★${perf.rating} ante ${fx?.opponentShort || 'el rival'}.`, likes: 2400 + Math.floor(Math.random() * 1800) });
  } else if ((perf?.rating || 0) >= 8.0) {
    posts.push({ week: career.week, author: '@LaHinchada', text: `Partidazo total de ${p.short} con ${club?.short || ''}. ¡Qué clase!`, likes: 1600 + Math.floor(Math.random() * 1200) });
  } else if (result === 'loss' && (perf?.rating || 7) < 6.4) {
    posts.push({ week: career.week, author: '@TribunaCritica', text: `Flaca noche de ${p.short} en la derrota de ${club?.short || ''}. Toca levantar cabeza.`, likes: 520 + Math.floor(Math.random() * 600) });
  } else if (result === 'win') {
    posts.push({ week: career.week, author: '@PrensaSudamericana', text: `${club?.short || ''} suma tres puntos clave con buen aporte de ${p.short}.`, likes: 890 + Math.floor(Math.random() * 700) });
  }
  for (const post of posts) e.socialFeed.unshift(post);
  if (e.socialFeed.length > 18) e.socialFeed.length = 18;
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
  const nar = ensureNarrativeState(career);
  const club = getTeam(career.clubId);
  const p = career.player;
  const st = p.seasonStats || {};
  const r = e.records;
  r.bestSeasonGoals = Math.max(r.bestSeasonGoals, st.goals || 0);
  r.bestSeasonAssists = Math.max(r.bestSeasonAssists, st.assists || 0);
  r.bestSeasonRating = Math.max(r.bestSeasonRating, st.avgRating || 0);

  const boards = getLeagueLeaderboards(career);
  if (boards.scorers[0]?.isSelf && (st.goals || 0) >= 6) {
    r.goldenBoots += 1;
    nar.awards.push(`Bota de Oro T${career.season} (${st.goals}G · ${club?.short || ''})`);
    career.news.unshift({ week: career.week, text: `¡BOTA DE ORO! Terminaste como máximo goleador (${st.goals} goles).` });
  }
  if ((st.avgRating || 0) >= 7.6) {
    r.mvpAwards += 1;
    nar.awards.push(`MVP de la Temporada T${career.season} (★${st.avgRating})`);
    career.news.unshift({ week: career.week, text: `¡PREMIO MVP de la Temporada ${career.season}!` });
  }
  if (p.ovr >= 85 && (st.avgRating || 0) >= 7.9 && (st.goals || 0) >= 9) {
    r.goldenBalls += 1;
    nar.awards.push(`Balón de Oro T${career.season} (${club?.short || ''})`);
    career.news.unshift({ week: career.week, text: `¡BALÓN DE ORO! Alcanzaste la cima del fútbol mundial.` });
  }
  const wins = (career.fixtures || []).filter((f) => f.played && (f.scoreFor ?? 0) > (f.scoreAgainst ?? 0)).length;
  if (wins >= Math.ceil((career.fixtures?.length || 16) * 0.62)) {
    r.titles += 1;
    p.careerStats.trophies = (p.careerStats.trophies || 0) + 1;
  }
  e.leagueStars = seedLeagueRivals(career.clubId);
}
