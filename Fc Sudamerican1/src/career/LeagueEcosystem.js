// Módulo LeagueEcosystem: jerarquía de titularidad, química con compañeros,
// tabla de goleadores/asistencias/participaciones/arqueros de la liga,
// redes sociales/prensa simulada y premios de fin de temporada basados en
// ESTADÍSTICAS REALES (goles, asistencias, G+A, arcos en 0 y atajadas).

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
        clubId: t.id,
        clubShort: t.short,
        pos: att.pos || 'ST',
        number: att.number || 9,
        apps: 0,
        goals: 0,
        assists: 0,
        ratingSum: 0,
        avgRating: 7.0,
        ovr: att.ovr || 78,
      });
    }
    if (stars.length >= 10) break;
  }
  return stars;
}

function seedLeagueKeepers(clubId) {
  const pool = getTeamRegion(clubId) === 'eu' ? EU_TEAMS : SA_TEAMS;
  const keepers = [];
  for (const t of pool) {
    if (t.id === clubId) continue;
    const gk = (t.squad || []).find((p) => p.pos === 'GK');
    if (gk) {
      keepers.push({
        id: gk.id || `gk_${t.id}`,
        name: gk.short || gk.name || 'Arquero',
        clubId: t.id,
        clubShort: t.short,
        pos: 'GK',
        number: gk.number || 1,
        apps: 0,
        cleanSheets: 0,
        saves: 0,
        ratingSum: 0,
        avgRating: 6.9,
        ovr: gk.ovr || 77,
      });
    }
    if (keepers.length >= 8) break;
  }
  return keepers;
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
      leagueKeepers: seedLeagueKeepers(career.clubId),
      socialFeed: [
        { week: 1, author: '@PrensaSudamericana', text: `Nueva joya en ${getTeam(career.clubId)?.short || 'la liga'}: atentos a ${career.player?.short || 'la promesa'}.`, likes: 420 },
      ],
      records: {
        titles: 0,
        mvpAwards: 0,
        goldenBoots: 0,
        goldenBalls: 0,
        bestKeepers: 0,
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
  if (!Array.isArray(e.leagueKeepers) || !e.leagueKeepers.length) e.leagueKeepers = seedLeagueKeepers(career.clubId);
  if (!Array.isArray(e.socialFeed)) e.socialFeed = [];
  if (!e.records) {
    e.records = {
      titles: 0, mvpAwards: 0, goldenBoots: 0, goldenBalls: 0, bestKeepers: 0,
      bestSeasonGoals: 0, bestSeasonAssists: 0, bestSeasonRating: 0, hatTricks: 0,
    };
  }
  e.records.bestKeepers = e.records.bestKeepers || 0;
  return e;
}

export function syncEcosystemOnTransfer(career, prevClubId, newClubId) {
  const e = ensureEcosystemState(career);
  if (!e) return;
  e.teammates = seedTeammateBonds(newClubId, career.player?.name);
  e.lastClubId = newClubId;
  if (getTeamRegion(prevClubId) !== getTeamRegion(newClubId)) {
    e.leagueStars = seedLeagueRivals(newClubId);
    e.leagueKeepers = seedLeagueKeepers(newClubId);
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

  // Avanzar estrellas de campo de la liga con varianza realista
  for (const s of e.leagueStars) {
    s.apps = (s.apps || 0) + 1;
    const gProb = clamp(0.28 + ((s.ovr || 76) - 74) * 0.018, 0.16, 0.56);
    const aProb = clamp(0.22 + ((s.ovr || 76) - 74) * 0.011, 0.12, 0.42);
    const gAdd = Math.random() < gProb ? (Math.random() < 0.16 ? 2 : 1) : 0;
    const aAdd = Math.random() < aProb ? 1 : 0;
    s.goals = (s.goals || 0) + gAdd;
    s.assists = (s.assists || 0) + aAdd;
    const mRating = clamp(6.3 + gAdd * 0.72 + aAdd * 0.45 + Math.random() * 1.1, 5.8, 9.2);
    s.ratingSum = (s.ratingSum || 0) + mRating;
    s.avgRating = Math.round((s.ratingSum / s.apps) * 100) / 100;
  }

  // Avanzar arqueros rivales de la liga (arcos en 0 + atajadas)
  for (const k of e.leagueKeepers) {
    k.apps = (k.apps || 0) + 1;
    const csProb = clamp(0.22 + ((k.ovr || 76) - 74) * 0.016, 0.14, 0.46);
    const gotCS = Math.random() < csProb ? 1 : 0;
    const matchSaves = clamp(Math.round(2 + Math.random() * 4 + (gotCS ? 1.2 : 0) + ((k.ovr || 76) - 76) * 0.06), 1, 9);
    k.cleanSheets = (k.cleanSheets || 0) + gotCS;
    k.saves = (k.saves || 0) + matchSaves;
    const kRating = clamp(6.2 + gotCS * 0.85 + matchSaves * 0.18 + Math.random() * 0.65, 5.8, 9.1);
    k.ratingSum = (k.ratingSum || 0) + kRating;
    k.avgRating = Math.round((k.ratingSum / k.apps) * 100) / 100;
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
  } else if ((perf?.saves || 0) >= 6 && p.pos === 'GK') {
    posts.push({ week: career.week, author: '@MurallaFC', text: `¡FIGURA ${p.short}! ${perf.saves} atajadas claves ante ${fx?.opponentShort || 'el rival'}.`, likes: 2100 + Math.floor(Math.random() * 1500) });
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
  const st = p.seasonStats || {};
  const selfRow = {
    id: 'self',
    name: p.short,
    fullName: p.name,
    clubId: career.clubId,
    clubShort: club?.short || 'CLUB',
    pos: p.pos,
    number: p.number,
    apps: st.apps || 0,
    goals: st.goals || 0,
    assists: st.assists || 0,
    contributions: (st.goals || 0) + (st.assists || 0),
    avgRating: st.avgRating || 0,
    isSelf: true,
  };
  const all = [...e.leagueStars.map((s) => ({
    ...s,
    fullName: s.name,
    contributions: (s.goals || 0) + (s.assists || 0),
  })), selfRow];

  const keeperRows = [...e.leagueKeepers.map((k) => ({ ...k, fullName: k.name }))];
  if (p.pos === 'GK') {
    keeperRows.push({
      id: 'self',
      name: p.short,
      fullName: p.name,
      clubId: career.clubId,
      clubShort: club?.short || 'CLUB',
      pos: 'GK',
      number: p.number,
      apps: st.apps || 0,
      cleanSheets: st.cleanSheets || 0,
      saves: st.saves || 0,
      avgRating: st.avgRating || 0,
      isSelf: true,
    });
  } else {
    // Asegurar que el arquero del club del usuario también figure si hay partidos jugados
    const clubGk = (club?.squad || []).find((x) => x.pos === 'GK');
    if (clubGk) {
      const apps = (career.fixtures || []).filter((f) => f.played).length;
      const cs = (career.fixtures || []).filter((f) => f.played && (f.scoreAgainst ?? 0) === 0).length;
      const saves = Math.max(cs * 2, Math.round(apps * 3.1 + cs * 1.1));
      keeperRows.push({
        id: clubGk.id || 'club_gk',
        name: clubGk.short || clubGk.name || 'Arquero',
        fullName: clubGk.name || clubGk.short || 'Arquero',
        clubId: career.clubId,
        clubShort: club?.short || 'CLUB',
        pos: 'GK',
        number: clubGk.number || 1,
        apps,
        cleanSheets: cs,
        saves,
        avgRating: 7.0,
        isSelf: false,
      });
    }
  }

  const gkScore = (k) => (k.cleanSheets || 0) * 10 + (k.saves || 0) * 1.25;
  return {
    scorers: [...all].sort((a, b) => (b.goals - a.goals) || (b.assists - a.assists) || ((a.apps || 99) - (b.apps || 99))).slice(0, 8),
    assists: [...all].sort((a, b) => (b.assists - a.assists) || (b.goals - a.goals) || ((a.apps || 99) - (b.apps || 99))).slice(0, 8),
    contributions: [...all].sort((a, b) => (b.contributions - a.contributions) || (b.goals - a.goals) || (b.assists - a.assists)).slice(0, 8),
    keepers: [...keeperRows].sort((a, b) => (gkScore(b) - gkScore(a)) || ((b.cleanSheets || 0) - (a.cleanSheets || 0)) || ((b.saves || 0) - (a.saves || 0))).slice(0, 8),
  };
}

/**
 * Calcula los ganadores reales de Balón de Oro, Bota de Oro y Mejor Arquero
 * basados exclusivamente en estadísticas de la temporada (G, A, G+A, arcos en 0, atajadas).
 */
export function computePlayerCareerSeasonAwards(career) {
  const e = ensureEcosystemState(career);
  const club = getTeam(career.clubId);
  const p = career.player;
  const st = p.seasonStats || {};
  const boards = getLeagueLeaderboards(career);

  // Construir ranking de Balón de Oro 100% por números reales (sin bono de media/OVR)
  const outfieldPool = [
    ...e.leagueStars.map((s) => {
      const g = s.goals || 0;
      const a = s.assists || 0;
      const ga = g + a;
      const apps = Math.max(1, s.apps || 1);
      const rat = s.avgRating || 6.9;
      const score = Math.round((g * 3.0 + a * 2.2 + ga * 1.5 + rat * 4.5 + Math.min(18, apps * 0.45)) * 10) / 10;
      return {
        id: s.id,
        name: s.name,
        clubId: s.clubId,
        clubShort: s.clubShort,
        pos: s.pos || 'ST',
        number: s.number || 9,
        apps,
        goals: g,
        assists: a,
        contributions: ga,
        cleanSheets: 0,
        saves: 0,
        avgRating: rat,
        score,
        isSelf: false,
      };
    }),
    (() => {
      const g = st.goals || 0;
      const a = st.assists || 0;
      const ga = g + a;
      const apps = Math.max(1, st.apps || 1);
      const rat = st.avgRating || 6.8;
      const cs = st.cleanSheets || 0;
      const sv = st.saves || 0;
      const gkExtra = p.pos === 'GK' ? (cs * 3.2 + sv * 0.48) : 0;
      const score = Math.round((g * 3.0 + a * 2.2 + ga * 1.5 + rat * 4.5 + Math.min(18, apps * 0.45) + gkExtra) * 10) / 10;
      return {
        id: 'self',
        name: p.name,
        clubId: career.clubId,
        clubShort: club?.short || 'CLUB',
        pos: p.pos,
        number: p.number,
        apps,
        goals: g,
        assists: a,
        contributions: ga,
        cleanSheets: cs,
        saves: sv,
        avgRating: rat,
        score,
        isSelf: true,
      };
    })(),
  ].sort((a, b) => (b.score - a.score) || (b.contributions - a.contributions) || (b.goals - a.goals));

  const bootPool = boards.scorers.map((r) => ({
    ...r,
    name: r.isSelf ? p.name : r.name,
    contributions: (r.goals || 0) + (r.assists || 0),
    gpg: r.apps ? (r.goals / r.apps).toFixed(2) : '0.00',
  }));

  const keeperPool = boards.keepers.map((k) => ({
    ...k,
    name: k.isSelf ? p.name : k.name,
    keeperScore: Math.round(((k.cleanSheets || 0) * 10 + (k.saves || 0) * 1.25) * 10) / 10,
    spg: k.apps ? (k.saves / k.apps).toFixed(1) : '0.0',
  }));

  const toAward = (id, winner, top3, subtitle) => ({
    id,
    season: career.season,
    subtitle,
    winner,
    top3: top3.slice(0, 3),
    isUserWinner: !!winner?.isSelf,
  });

  return {
    season: career.season,
    ballonDor: toAward(
      'ballon_dor',
      outfieldPool[0],
      outfieldPool,
      'Mejor temporada por goles, asistencias, participaciones (G+A) y media de partido.',
    ),
    goldenBoot: toAward(
      'golden_boot',
      bootPool[0],
      bootPool,
      'Máximo artillero oficial de la temporada (desempate por asistencias y promedio gol/PJ).',
    ),
    bestKeeper: toAward(
      'best_keeper',
      keeperPool[0],
      keeperPool,
      'Arquero con más arcos en 0 y mayor cantidad de atajadas decisivas.',
    ),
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

  const awards = computePlayerCareerSeasonAwards(career);
  career.lastSeasonAwards = awards;

  if (awards.goldenBoot?.isUserWinner && (st.goals || 0) > 0) {
    r.goldenBoots += 1;
    nar.awards.push(`Bota de Oro T${career.season} (${st.goals}G · ${st.assists || 0}A · ${club?.short || ''})`);
    career.news.unshift({ week: career.week, text: `¡BOTA DE ORO! Máximo goleador con ${st.goals} goles y ${st.assists || 0} asistencias.` });
  }
  if ((st.avgRating || 0) >= 7.5 && (st.apps || 0) >= 4) {
    r.mvpAwards += 1;
    nar.awards.push(`MVP de la Temporada T${career.season} (★${st.avgRating})`);
    career.news.unshift({ week: career.week, text: `¡PREMIO MVP de la Temporada ${career.season}!` });
  }
  if (awards.ballonDor?.isUserWinner && ((st.goals || 0) + (st.assists || 0) + (st.cleanSheets || 0)) > 0) {
    r.goldenBalls += 1;
    nar.awards.push(`Balón de Oro T${career.season} (${st.goals || 0}G+${st.assists || 0}A · ${club?.short || ''})`);
    career.news.unshift({ week: career.week, text: `¡BALÓN DE ORO! Ganaste con ${st.goals || 0}G, ${st.assists || 0}A (${(st.goals || 0) + (st.assists || 0)} participaciones).` });
  }
  if (awards.bestKeeper?.isUserWinner && p.pos === 'GK' && ((st.cleanSheets || 0) + (st.saves || 0)) > 0) {
    r.bestKeepers = (r.bestKeepers || 0) + 1;
    nar.awards.push(`Guante de Oro T${career.season} (${st.cleanSheets || 0} vallas · ${st.saves || 0} atajadas)`);
    career.news.unshift({ week: career.week, text: `¡MEJOR ARQUERO! ${st.cleanSheets || 0} arcos en 0 y ${st.saves || 0} atajadas.` });
  }

  const wins = (career.fixtures || []).filter((f) => f.played && (f.scoreFor ?? 0) > (f.scoreAgainst ?? 0)).length;
  if (wins >= Math.ceil((career.fixtures?.length || 16) * 0.62)) {
    r.titles += 1;
    p.careerStats.trophies = (p.careerStats.trophies || 0) + 1;
  }
  e.leagueStars = seedLeagueRivals(career.clubId);
  e.leagueKeepers = seedLeagueKeepers(career.clubId);
  return awards;
}
