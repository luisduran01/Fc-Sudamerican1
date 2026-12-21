// Motor lógico del sistema narrativo del Modo Carrera de Jugador:
// carga eventos desde JSON, evalúa condiciones (esClasico, racha, calificación, hitos),
// gestiona rivalidades dinámicas, actualiza medidores reales y persiste en CareerSave.

import { TEAMS, getTeam } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import scriptData from './narrativeEvents.json' with { type: 'json' };

/** Clásicos sudamericanos reconocidos por código corto (funciona para cualquier liga). */
const CLASSIC_PAIRS = [
  ['RIV', 'BOC'], ['RAC', 'IND'], ['EDL', 'SLO'],
  ['FLA', 'FLU'], ['PAL', 'COR'], ['GRE', 'INT'], ['CAM', 'CRU'], ['SAO', 'COR'],
  ['PEN', 'NAC'], ['COL', 'UCH'], ['MIL', 'NAC'], ['ALI', 'UNI'],
  ['OLI', 'CER'], ['LDU', 'BSC'], ['BOL', 'STR'], ['CAR', 'TAC'],
];

export const NARRATIVE_METERS = [
  { key: 'coachTrust', label: 'Confianza DT', color: '#38bdf8' },
  { key: 'teamChem', label: 'Química Plantel', color: '#22c55e' },
  { key: 'fanSupport', label: 'Apoyo Hinchada', color: '#f59e0b' },
  { key: 'fame', label: 'Fama / Reputación', color: '#c084fc' },
];

export function getNarrativeEventsCatalog() {
  return scriptData?.events || [];
}

export function isClassicMatch(clubId, oppId) {
  const a = getTeam(clubId);
  const b = getTeam(oppId);
  if (!a || !b) return false;
  if (a.short && b.short) {
    const matchPair = CLASSIC_PAIRS.some(
      ([x, y]) => (a.short === x && b.short === y) || (a.short === y && b.short === x),
    );
    if (matchPair) return true;
  }
  return a.country && b.country && a.country === b.country && Math.abs((a.ovr || 75) - (b.ovr || 75)) <= 6;
}

function pickRivalForClub(clubId, career) {
  const club = getTeam(clubId) || TEAMS[0];
  const candidates = TEAMS.filter((t) => t.id !== clubId && (
    CLASSIC_PAIRS.some(([x, y]) => (club.short === x && t.short === y) || (club.short === y && t.short === x))
    || t.country === club.country
  ));
  const rivalClub = candidates[0] || TEAMS.find((t) => t.id !== clubId) || TEAMS[1];
  const star = (rivalClub.squad || []).find((pl) => pl.pos === (career?.player?.pos || 'CAM'))
    || (rivalClub.squad || []).filter((pl) => pl.pos !== 'GK').sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0]
    || { id: `riv_${rivalClub.id}`, name: 'Nicolás Vega', short: 'N. Vega', number: 10, pos: 'CAM', ovr: 82 };
  return {
    id: star.id || `riv_${rivalClub.id}_${star.number}`,
    name: star.name || star.short || 'Rival Estelar',
    short: star.short || star.name || 'Rival',
    number: star.number || 10,
    pos: star.pos || 'CAM',
    clubId: rivalClub.id,
    clubName: rivalClub.name,
    clubShort: rivalClub.short,
    skin: star.skin,
    hair: star.hair,
    hairStyle: star.hairStyle,
    intensity: 42,
    duelsWon: 0,
    duelsLost: 0,
    bonusObjective: null,
  };
}

/** Inicializa o migra de forma segura el estado narrativo dentro del guardado de carrera. */
export function ensureNarrativeState(career) {
  if (!career) return null;
  if (!career.narrative) {
    career.narrative = {
      meters: {
        coachTrust: 64,
        teamChem: 66,
        fanSupport: 58,
        fame: 34,
      },
      winStreak: 0,
      lossStreak: 0,
      lastRating: 0,
      pendingMilestones: [],
      rival: pickRivalForClub(career.clubId, career),
      seenIds: [],
      seenBySeason: {},
      lastClassicLost: false,
      hadInjuryOut: false,
      firstCallupDone: false,
      lastMatchGoals: 0,
      lastScoreFor: 0,
      lastScoreAgainst: 0,
      bonusObjectives: [],
      awards: [],
      trophies: [],
      journal: [],
      retired: false,
      legacy: null,
    };
  }
  const n = career.narrative;
  if (!n.meters) n.meters = { coachTrust: 64, teamChem: 66, fanSupport: 58, fame: 34 };
  if (!Array.isArray(n.pendingMilestones)) n.pendingMilestones = [];
  if (!Array.isArray(n.seenIds)) n.seenIds = [];
  if (!n.seenBySeason || typeof n.seenBySeason !== 'object') n.seenBySeason = {};
  if (!Array.isArray(n.bonusObjectives)) n.bonusObjectives = [];
  if (!Array.isArray(n.awards)) n.awards = [];
  if (!Array.isArray(n.trophies)) n.trophies = [];
  if (!Array.isArray(n.journal)) n.journal = [];
  if (!n.rival || n.rival.clubId === career.clubId) {
    n.rival = pickRivalForClub(career.clubId, career);
  }
  return n;
}

/** Encola de forma segura una cinemática de hito/evento para mostrarse en el hub. */
export function queueNarrativeMilestone(career, flags = {}) {
  const n = ensureNarrativeState(career);
  if (!n) return;
  n.pendingMilestones.push(flags);
}

/** Construye el objeto de contexto real para evaluar condiciones de disparo JSON. */
export function buildEventContext(career, timing, extra = {}) {
  const n = ensureNarrativeState(career);
  const fx = extra.fixture || (career.fixtures || []).find((f) => !f.played) || null;
  const oppId = extra.opponentId || fx?.opponentId || n.rival.clubId;
  const totalFixtures = (career.fixtures || []).length || 16;
  const playedCount = (career.fixtures || []).filter((f) => f.played).length;

  return {
    timing,
    esDebut: extra.esDebut ?? (career.player.careerStats.apps === 0 && playedCount === 0),
    esClasico: extra.esClasico ?? isClassicMatch(career.clubId, oppId),
    esFinal: extra.esFinal ?? (!!fx && fx.week >= totalFixtures && timing === 'pre'),
    esFichaje: !!extra.esFichaje,
    rivalidad: extra.rivalidad ?? (oppId === n.rival.clubId || n.rival.intensity >= 70),
    lesionGrave: !!extra.lesionGrave,
    premio: !!extra.premio,
    ascenso: !!extra.ascenso,
    descenso: !!extra.descenso,
    golUltimoMinuto: !!extra.golUltimoMinuto || (
      timing === 'post' && (n.lastMatchGoals || 0) >= 1 && (n.lastScoreFor || 0) === (n.lastScoreAgainst || 0) + 1
    ),
    derrotaHumillante: !!extra.derrotaHumillante || (
      timing === 'post' && (n.lastScoreAgainst || 0) - (n.lastScoreFor || 0) >= 3
    ),
    partidoSinGoles: !!extra.partidoSinGoles || (
      timing === 'post' && (n.lastScoreFor || 0) === 0 && (n.lastScoreAgainst || 0) === 0 && career.player.careerStats.apps > 0
    ),
    enBanquillo: !!extra.enBanquillo || (career.ecosystem?.squadStatus === 'banquillo'),
    esCapitan: !!extra.esCapitan,
    falloPenal: !!extra.falloPenal,
    revanchaClasico: !!extra.revanchaClasico || (isClassicMatch(career.clubId, oppId) && !!n.lastClassicLost),
    choqueEntrenamiento: !!extra.choqueEntrenamiento,
    golesPartido: extra.golesPartido ?? n.lastMatchGoals ?? 0,
    ofertaEuropa: !!extra.ofertaEuropa,
    rechazoPrestamo: !!extra.rechazoPrestamo,
    negociacionSalario: !!extra.negociacionSalario,
    firmaPatrocinador: !!extra.firmaPatrocinador,
    eventoBenefico: !!extra.eventoBenefico,
    rumorTraspaso: !!extra.rumorTraspaso,
    compraEstiloVida: !!extra.compraEstiloVida,
    primeraConvocatoria: !!extra.primeraConvocatoria,
    regresoLesion: !!extra.regresoLesion,
    edadRetiro: career.player.age || 18,
    calificacion: extra.calificacion ?? n.lastRating ?? 0,
    rachaVictorias: n.winStreak || 0,
    rachaDerrotas: n.lossStreak || 0,
    opponentId: oppId,
  };
}

function matchesConditions(cond, ctx) {
  if (!cond) return true;
  const boolKeys = [
    'esDebut', 'esClasico', 'esFinal', 'esFichaje', 'rivalidad',
    'lesionGrave', 'premio', 'ascenso', 'descenso',
    'golUltimoMinuto', 'derrotaHumillante', 'partidoSinGoles',
    'enBanquillo', 'esCapitan', 'falloPenal', 'revanchaClasico',
    'choqueEntrenamiento', 'ofertaEuropa', 'rechazoPrestamo',
    'negociacionSalario', 'firmaPatrocinador', 'eventoBenefico',
    'rumorTraspaso', 'compraEstiloVida', 'primeraConvocatoria', 'regresoLesion',
  ];
  for (const k of boolKeys) {
    if (cond[k] && !ctx[k]) return false;
  }
  if (cond.calificacionMin !== undefined && ctx.calificacion < cond.calificacionMin) return false;
  if (cond.calificacionMax !== undefined && ctx.calificacion > cond.calificacionMax) return false;
  if (cond.golesPartidoMin !== undefined && ctx.golesPartido < cond.golesPartidoMin) return false;
  if (cond.rachaVictoriasMin !== undefined && ctx.rachaVictorias < cond.rachaVictoriasMin) return false;
  if (cond.rachaDerrotasMin !== undefined && ctx.rachaDerrotas < cond.rachaDerrotasMin) return false;
  if (cond.edadRetiroMin !== undefined && ctx.edadRetiro < cond.edadRetiroMin) return false;
  return true;
}

/** Rellena marcadores {player}, {club}, {rivalClub}, {rivalName}, {rating} en los guiones JSON. */
export function fillNarrativeTemplate(text, career, extra = {}) {
  const n = ensureNarrativeState(career);
  const club = getTeam(career.clubId);
  const opp = getTeam(extra.opponentId || '') || getTeam(n.rival.clubId);
  return String(text || '')
    .replaceAll('{player}', career.player.name || career.player.short)
    .replaceAll('{club}', club?.name || 'tu club')
    .replaceAll('{rivalClub}', opp?.name || n.rival.clubName || 'el rival')
    .replaceAll('{rivalName}', n.rival.name || 'tu rival')
    .replaceAll('{rating}', (extra.calificacion ?? n.lastRating ?? 7.0).toFixed(1));
}

/** Evalúa y selecciona la cinemática/entrevista de mayor prioridad elegible para el momento actual. */
export function evaluateNarrativeTrigger(career, timing, extra = {}) {
  const n = ensureNarrativeState(career);
  const ctx = buildEventContext(career, timing, extra);
  const events = getNarrativeEventsCatalog();
  const curSeason = career.season || 1;
  const eligible = events
    .filter((ev) => ev.timing === timing)
    .filter((ev) => ev.repeatable || !n.seenIds.includes(ev.id))
    .filter((ev) => {
      // Regla de cooldown / no repetición dentro de la misma temporada (persistida en el guardado)
      const lastSeen = n.seenBySeason?.[ev.id];
      const cd = Number(ev.cooldownSeasons ?? 0);
      if (lastSeen !== undefined && cd > 0 && (curSeason - lastSeen) < cd) return false;
      return true;
    })
    .filter((ev) => matchesConditions(ev.conditions, ctx))
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));

  if (!eligible.length) return null;
  const chosen = eligible[0];
  // Evitar repetir la misma charla genérica dos veces seguidas si hay opciones
  if (timing === 'pre' && chosen.id === 'locker_ambient_talk' && !extra.forceAmbient) {
    return Math.random() < 0.42 ? chosen : null;
  }
  return chosen;
}

/** Devuelve y consume el siguiente hito pendiente (fichaje, lesión grave, premio, ascenso, descenso). */
export function popPendingMilestone(career) {
  const n = ensureNarrativeState(career);
  if (!n.pendingMilestones.length) return null;
  const next = n.pendingMilestones.shift();
  const ev = evaluateNarrativeTrigger(career, 'milestone', next);
  return ev ? { event: ev, extra: next } : null;
}

/** Aplica la opción elegida por el jugador en una cinemática/entrevista y actualiza medidores reales. */
export function applyNarrativeChoice(career, event, choiceIndex) {
  const n = ensureNarrativeState(career);
  const choice = event?.choices?.[choiceIndex];
  if (!choice) return { deltas: {}, reply: '', bonusUnlocked: null };
  const fx = choice.effects || {};
  const deltas = {};

  for (const mDef of NARRATIVE_METERS) {
    const d = Number(fx[mDef.key] || 0);
    if (d !== 0) {
      n.meters[mDef.key] = clamp((n.meters[mDef.key] ?? 50) + d, 0, 100);
      deltas[mDef.key] = d;
    }
  }
  if (fx.morale) {
    career.player.morale = clamp(career.player.morale + fx.morale, 0, 100);
    deltas.morale = fx.morale;
  }
  if (fx.skillPoints) {
    career.player.skillPoints += fx.skillPoints;
    deltas.skillPoints = fx.skillPoints;
  }
  if (fx.rivalIntensity) {
    n.rival.intensity = clamp(n.rival.intensity + fx.rivalIntensity, 0, 100);
    deltas.rivalIntensity = fx.rivalIntensity;
  }
  if (fx.balanceK) {
    if (!career.offPitch) {
      career.offPitch = { balanceK: 60, ownedLifestyle: [], activeSponsors: [], agentTier: 'standard', goalBonusK: 2.5, totalEarnedK: 60 };
    }
    career.offPitch.balanceK = Math.max(0, Math.round((career.offPitch.balanceK + fx.balanceK) * 10) / 10);
    if (fx.balanceK > 0) career.offPitch.totalEarnedK = Math.round(((career.offPitch.totalEarnedK || 0) + fx.balanceK) * 10) / 10;
    deltas.balanceK = fx.balanceK;
  }

  let bonusUnlocked = null;
  if (event.bonusObjective) {
    const exists = n.bonusObjectives.some((b) => b.id === event.bonusObjective.id && !b.done);
    if (!exists) {
      bonusUnlocked = {
        id: event.bonusObjective.id,
        label: fillNarrativeTemplate(event.bonusObjective.label, career),
        rewardSp: event.bonusObjective.rewardSp || 2,
        done: false,
      };
      n.bonusObjectives.unshift(bonusUnlocked);
    }
  }

  if (!n.seenIds.includes(event.id) && !event.repeatable) {
    n.seenIds.push(event.id);
  }
  n.seenBySeason[event.id] = career.season || 1;
  const replyText = fillNarrativeTemplate(choice.reply, career);
  n.journal.unshift({
    week: career.week,
    season: career.season,
    title: event.title,
    tone: choice.toneLabel,
    choice: fillNarrativeTemplate(choice.label, career),
  });
  if (n.journal.length > 24) n.journal.length = 24;
  career.news.unshift({
    week: career.week,
    text: `${event.title}: "${fillNarrativeTemplate(choice.label, career)}"`,
  });
  return { deltas, reply: replyText, bonusUnlocked };
}

/** Actualiza rachas, duelos de rivalidad, objetivos extra y detecta lesiones graves tras un partido. */
export function recordMatchNarrative(career, fx, perf, result) {
  const n = ensureNarrativeState(career);
  if (result === 'win') {
    n.winStreak = (n.winStreak || 0) + 1;
    n.lossStreak = 0;
  } else if (result === 'loss') {
    n.lossStreak = (n.lossStreak || 0) + 1;
    n.winStreak = 0;
  } else {
    n.winStreak = 0;
    n.lossStreak = 0;
  }
  n.lastRating = perf?.rating || 0;
  n.lastMatchGoals = perf?.goals || 0;
  n.lastScoreFor = fx?.scoreFor ?? 0;
  n.lastScoreAgainst = fx?.scoreAgainst ?? 0;

  if (fx && isClassicMatch(career.clubId, fx.opponentId)) {
    n.lastClassicLost = result === 'loss';
  }

  // Duelo contra el club del rival personal
  if (fx && fx.opponentId === n.rival.clubId) {
    if (result === 'win' || (perf?.rating || 0) >= 7.6) {
      n.rival.duelsWon += 1;
      n.meters.fame = clamp(n.meters.fame + 4, 0, 100);
    } else {
      n.rival.duelsLost += 1;
    }
  }

  // Resolver objetivos extra de rivalidad/narrativa
  for (const bo of n.bonusObjectives) {
    if (bo.done) continue;
    const hitClassic = bo.id === 'rival_classic_goal' && ((perf?.goals || 0) > 0 || (perf?.assists || 0) > 0);
    const hitDuel = bo.id === 'rival_duel_win' && (perf?.rating || 0) >= 7.6;
    if (hitClassic || hitDuel) {
      bo.done = true;
      career.player.skillPoints += bo.rewardSp || 2;
      n.meters.fanSupport = clamp(n.meters.fanSupport + 8, 0, 100);
      career.news.unshift({
        week: career.week,
        text: `¡Objetivo de rivalidad cumplido! ${bo.label} (+${bo.rewardSp || 2} pts mejora).`,
      });
    }
  }

  // Encolar cinemática de lesión grave si corresponde
  if (perf?.injury && perf.injury.weeks >= 2) {
    n.hadInjuryOut = true;
    n.pendingMilestones.push({ lesionGrave: true, opponentId: fx?.opponentId });
  }
  // Disparar aleatoriamente vida fuera de cancha / rumores sin saturar
  if (result === 'win' && (career.week % 5 === 0) && Math.random() < 0.35) {
    n.pendingMilestones.push({ eventoBenefico: true });
  } else if (Math.random() < 0.14 && n.meters.fame >= 45) {
    n.pendingMilestones.push({ rumorTraspaso: true });
  }
}

/** Evalúa hitos de cierre de temporada: premio individual, trofeo, ascenso o descenso. */
export function evaluateSeasonEndMilestones(career) {
  const n = ensureNarrativeState(career);
  const st = career.player.seasonStats || {};
  const club = getTeam(career.clubId);
  const playedFx = (career.fixtures || []).filter((f) => f.played);
  const wins = playedFx.filter((f) => (f.scoreFor ?? 0) > (f.scoreAgainst ?? 0)).length;

  if ((st.avgRating || 0) >= 7.4 || (st.goals || 0) >= 10) {
    n.awards.push(`Figura de la Temp. ${career.season} (${club?.short || ''})`);
    n.pendingMilestones.push({ premio: true });
  }
  if (wins >= Math.ceil((career.fixtures?.length || 16) * 0.62)) {
    n.trophies.push(`Campeón / Ascenso Temp. ${career.season} (${club?.short || ''})`);
    n.pendingMilestones.push({ ascenso: true });
  } else if (wins <= Math.floor((career.fixtures?.length || 16) * 0.25) && playedFx.length >= 8) {
    n.pendingMilestones.push({ descenso: true });
  }
}

/** Retira oficialmente al jugador y genera su pantalla de Legado. */
export function retirePlayerCareer(career) {
  const n = ensureNarrativeState(career);
  const p = career.player;
  const legacyScore = Math.round(
    (p.careerStats.apps * 3)
    + (p.careerStats.goals * 14)
    + (p.careerStats.assists * 9)
    + (n.trophies.length * 160)
    + (n.awards.length * 120)
    + (n.meters.fame * 4)
    + (n.meters.fanSupport * 2),
  );
  const tier = legacyScore >= 1200
    ? 'LEYENDA ETERNA'
    : legacyScore >= 750
      ? 'ÍDOLO DEL CONTINENTE'
      : legacyScore >= 400
        ? 'REFERENTE HISTÓRICO'
        : 'PROFESIONAL RECORDADO';

  n.retired = true;
  n.legacy = {
    tier,
    legacyScore,
    seasons: career.season,
    finalClub: getTeam(career.clubId)?.name || 'Club',
    apps: p.careerStats.apps,
    goals: p.careerStats.goals,
    assists: p.careerStats.assists,
    bestRating: p.careerStats.bestRating,
    peakOvr: p.ovr,
    trophies: [...n.trophies],
    awards: [...n.awards],
    rivalRecord: `${n.rival.duelsWon}G - ${n.rival.duelsLost}P vs ${n.rival.name}`,
    fame: n.meters.fame,
  };
  return n.legacy;
}
