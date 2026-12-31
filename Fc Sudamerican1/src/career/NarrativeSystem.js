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

/** Eventos adicionales por etapa de carrera (debut, crisis de forma, rivalidad, años finales). */
const CAREER_PHASE_EVENTS = [
  {
    id: 'phase_debut_nerves',
    timing: 'pre',
    priority: 92,
    repeatable: false,
    scene: 'tunnel',
    speaker: 'Asistente Técnico',
    title: 'Noche de Debut',
    body: 'La camiseta de {club} pesa en el túnel. Hoy todo el continente observa tus primeros minutos oficiales.',
    conditions: { esDebut: true },
    choices: [
      { label: 'Salir a disfrutar y pedir la pelota', toneLabel: 'Audaz', reply: 'Entraste con personalidad y te ganaste la ovación inicial.', effects: { fanSupport: 7, coachTrust: 5, morale: 6 } },
      { label: 'Jugar simple y asegurar pases', toneLabel: 'Inteligente', reply: 'El DT valora tu madurez táctica en tu estreno.', effects: { coachTrust: 8, teamChem: 5 } },
    ],
  },
  {
    id: 'phase_debut_media',
    timing: 'post',
    priority: 86,
    repeatable: false,
    scene: 'press',
    speaker: 'Cronista de Campo',
    title: 'Primer Micrófono Oficial',
    body: '{player}, ya diste tu primer paso con {club} (nota {rating}). ¿Qué le prometes a la hinchada?',
    conditions: { faseDebut: true },
    choices: [
      { label: 'Prometer entrega y sacrificio diario', toneLabel: 'Humilde', reply: 'La tribuna aplaude tus palabras y el vestuario te arropa.', effects: { fanSupport: 8, teamChem: 6, morale: 4 } },
      { label: 'Avisar que viniste a ser figura', toneLabel: 'Ambicioso', reply: 'Tus declaraciones encienden la prensa y suben tu fama.', effects: { fame: 9, rivalIntensity: 8, coachTrust: 2 } },
    ],
  },
  {
    id: 'phase_crisis_whisper',
    timing: 'pre',
    priority: 88,
    repeatable: true,
    cooldownSeasons: 1,
    scene: 'locker',
    speaker: 'Capitán del Plantel',
    title: 'Crisis de Forma',
    body: 'La racha pesa, {player}. Algunos dudan afuera sobre tu nivel actual en {club}. ¿Cómo respondes en el vestuario?',
    conditions: { enCrisisForma: true },
    choices: [
      { label: 'Quedarse entrenando extra con el grupo', toneLabel: 'Liderazgo', reply: 'El grupo responde y recuperas confianza antes del partido.', effects: { teamChem: 9, coachTrust: 6, morale: 8 } },
      { label: 'Enfocarme en silencio y hablar en la cancha', toneLabel: 'Frío', reply: 'Aíslas el ruido externo y preparas un partido serio.', effects: { coachTrust: 5, morale: 5, fame: 2 } },
      { label: 'Responderle duro a la prensa', toneLabel: 'Polémico', reply: 'Sube la presión mediática, pero el público respeta tu carácter.', effects: { fame: 7, fanSupport: 4, coachTrust: -4, morale: 2 } },
    ],
  },
  {
    id: 'phase_crisis_turnaround',
    timing: 'post',
    priority: 80,
    repeatable: true,
    cooldownSeasons: 1,
    scene: 'press',
    speaker: 'Periodista Deportivo',
    title: '¿Fin de la Sequía?',
    body: 'Después de semanas difíciles, {player} firmó un ★{rating} ante {rivalClub}. ¿Cambió el viento?',
    conditions: { enCrisisForma: true, calificacionMin: 7.4 },
    choices: [
      { label: 'Agradecer al cuerpo técnico y compañeros', toneLabel: 'Equipo', reply: 'Ciertas críticas se apagan y tu vestuario se fortalece.', effects: { teamChem: 8, coachTrust: 8, morale: 10 } },
      { label: 'Dedicarlo a quienes dudaron', toneLabel: 'Desafiante', reply: 'Te vuelves tendencia en redes y ganas respeto.', effects: { fame: 10, fanSupport: 6, morale: 6 } },
    ],
  },
  {
    id: 'phase_rivalry_war',
    timing: 'pre',
    priority: 90,
    repeatable: true,
    cooldownSeasons: 1,
    scene: 'press',
    speaker: 'Zona Mixta',
    title: 'Duelo Caliente con {rivalName}',
    body: '{rivalName} calentó la previa diciendo que {rivalClub} te va a anular todo el partido. ¿Qué contestas?',
    conditions: { rivalidad: true },
    bonusObjective: { id: 'rival_duel_win', label: 'Supera ★7.6 ante {rivalName}', rewardSp: 2 },
    choices: [
      { label: 'Aceptar el reto mano a mano', toneLabel: 'Guerrero', reply: '¡Duelo encendido! Tienes un objetivo extra de ★7.6.', effects: { fame: 8, fanSupport: 7, rivalIntensity: 14, morale: 5 } },
      { label: 'Respetarlo y responder jugando', toneLabel: 'Profesional', reply: 'Mantienes la cabeza fría sin bajar la ambición.', effects: { coachTrust: 7, teamChem: 5, rivalIntensity: 6 } },
    ],
  },
  {
    id: 'phase_twilight_wisdom',
    timing: 'pre',
    priority: 85,
    repeatable: false,
    scene: 'locker',
    speaker: 'Presidente del Club',
    title: 'Años Finales y Legado',
    body: 'Tus piernas ya no son las de los 18, pero tu mente vale oro en {club}. ¿Cuál será tu rol en esta etapa final?',
    conditions: { anosFinales: true },
    choices: [
      { label: 'Guiar a los juveniles como referente', toneLabel: 'Mentor', reply: 'El plantel te venera y crece la química colectiva.', effects: { teamChem: 12, coachTrust: 9, fanSupport: 8, skillPoints: 1 } },
      { label: 'Ir por un último baile y romper récords', toneLabel: 'Ambición', reply: 'Todo el estadio sueña con verte levantar un título más.', effects: { fame: 10, fanSupport: 10, morale: 8 } },
    ],
  },
  {
    id: 'phase_twilight_ovation',
    timing: 'post',
    priority: 84,
    repeatable: true,
    cooldownSeasons: 1,
    scene: 'tunnel',
    speaker: 'Hinchada en el Estadio',
    title: 'Ovación de Leyenda',
    body: 'El estadio coreó tu nombre tras otro gran partido en tus años finales. El legado de {player} ya es eterno.',
    conditions: { anosFinales: true, calificacionMin: 7.3 },
    choices: [
      { label: 'Saludar a las cuatro tribunas', toneLabel: 'Emotivo', reply: 'Una imagen inolvidable para la historia del club.', effects: { fanSupport: 12, fame: 8, morale: 10 } },
      { label: 'Llamar al técnico y pedir más minutos', toneLabel: 'Competitivo', reply: 'Tu fuego sigue intacto y contagia al equipo.', effects: { coachTrust: 6, morale: 8, skillPoints: 1 } },
    ],
  },
  {
    id: 'h2h_rematch_buzz',
    timing: 'pre',
    priority: 91,
    repeatable: true,
    cooldownSeasons: 1,
    scene: 'press',
    speaker: 'Redes y Prensa',
    title: 'Reencuentro Personal: {h2hRivalName}',
    body: 'Las redes arden antes del duelo contra {rivalClub}. Tu historial frente a {h2hRivalName} marca {h2hRecord} en {h2hMeetings} choques. ¿Cómo afrontas este nuevo capítulo?',
    conditions: { revanchaH2H: true },
    bonusObjective: { id: 'rival_duel_win', label: 'Supera ★7.6 ante {h2hRivalName}', rewardSp: 2 },
    choices: [
      { label: 'Avivar el duelo en redes sociales', toneLabel: 'Picante', reply: 'Tu publicación se vuelve viral y la rivalidad sube de temperatura.', effects: { fame: 9, fanSupport: 7, rivalIntensity: 12, morale: 4 } },
      { label: 'Hablar de respeto y dejarlo en el césped', toneLabel: 'Sereno', reply: 'Tu temple impresiona al vestuario y al cuerpo técnico.', effects: { coachTrust: 7, teamChem: 6, rivalIntensity: 5 } },
    ],
  },
  {
    id: 'h2h_social_burn',
    timing: 'post',
    priority: 87,
    repeatable: true,
    cooldownSeasons: 1,
    scene: 'press',
    speaker: 'Tendencia Viral',
    title: 'Dominio en el Cara a Cara',
    body: 'Tras firmar ★{rating} frente a {h2hRivalName} ({rivalClub}), los hinchas celebran tu historial ({h2hRecord}). ¿Envías un mensaje?',
    conditions: { revanchaH2H: true, calificacionMin: 7.5 },
    choices: [
      { label: 'Publicar foto celebrando con el escudo', toneLabel: 'Viral', reply: 'Miles de interacciones impulsan tu reputación continental.', effects: { fame: 10, fanSupport: 9, morale: 6 } },
      { label: 'Reconocer el nivel de {h2hRivalName}', toneLabel: 'Caballero', reply: 'Ganaste respeto incluso en la tribuna visitante.', effects: { coachTrust: 6, teamChem: 5, fame: 5 } },
    ],
  },
  {
    id: 'h2h_classic_grudge',
    timing: 'pre',
    priority: 95,
    repeatable: true,
    cooldownSeasons: 1,
    scene: 'tunnel',
    speaker: 'Túnel de Clásico',
    title: 'Clásico con Historia: {h2hRivalName}',
    body: 'Otro clásico frente a {rivalClub}. Ya te cruzaste {h2hMeetings} veces con {h2hRivalName} ({h2hRecord}) y ambos saben que el continente mira.',
    conditions: { revanchaH2H: true, esClasico: true },
    choices: [
      { label: 'Encender al plantel antes de salir', toneLabel: 'Capitán', reply: 'El vestuario sale mordiendo en cada pelota dividida.', effects: { teamChem: 10, fanSupport: 8, morale: 8, rivalIntensity: 10 } },
      { label: 'Mantener concentración táctica total', toneLabel: 'Frío', reply: 'El DT destaca tu lectura de partido en la previa.', effects: { coachTrust: 9, morale: 5 } },
    ],
  },
  // --- Cadenas narrativas ramificadas (setFlags -> requireFlag) ---
  {
    id: 'arc_ambition_promise',
    timing: 'post',
    priority: 93,
    repeatable: false,
    scene: 'press',
    speaker: 'Conferencia Estelar',
    title: 'La Promesa de ser Figura',
    body: 'Los periodistas recuerdan que prometiste ser la figura de {club}. Con nota ★{rating}, ¿doblas la apuesta o bajas el perfil?',
    conditions: { calificacionMin: 7.0, forbidFlag: 'promesa_figura' },
    choices: [
      { label: 'Prometer que ganarás el próximo duelo clave', toneLabel: 'Desafiante', reply: 'Tu promesa queda grabada: ahora todos miran tu próximo partido.', effects: { fame: 8, fanSupport: 5, setFlags: { promesa_figura: true } } },
      { label: 'Hablar del trabajo colectivo del grupo', toneLabel: 'Humilde', reply: 'El vestuario respira tranquilidad y sube la química.', effects: { teamChem: 8, coachTrust: 5, lockerRoom: 6, setFlags: { perfil_equipo: true } } },
    ],
  },
  {
    id: 'arc_ambition_payoff',
    timing: 'post',
    priority: 96,
    repeatable: false,
    scene: 'tunnel',
    speaker: 'Prensa Continental',
    title: 'Promesa Cumplida en la Cancha',
    body: 'Cumpliste tu palabra: después de prometer liderar a {club}, firmaste un partidazo (★{rating}). El continente te corona.',
    conditions: { requireFlag: 'promesa_figura', calificacionMin: 7.8 },
    choices: [
      { label: 'Celebrar con la hinchada y pedir más', toneLabel: 'Ídolo', reply: 'Tu liderazgo explota en popularidad y el vestuario te sigue.', effects: { fame: 12, fanSupport: 12, lockerRoom: 8, skillPoints: 1, setFlags: { promesa_cumplida: true } } },
      { label: 'Dedicar el triunfo al plantel', toneLabel: 'Líder', reply: 'Te ganas definitivamente el respeto del grupo.', effects: { teamChem: 12, coachTrust: 8, lockerRoom: 12, setFlags: { mediador_vestuario: true, promesa_cumplida: true } } },
    ],
  },
  {
    id: 'arc_ambition_backlash',
    timing: 'post',
    priority: 95,
    repeatable: false,
    scene: 'press',
    speaker: 'Crítico Deportivo',
    title: 'Cobran la Promesa',
    body: 'Prometiste ser la figura de {club}, pero hoy apenas llegaste a ★{rating}. Las críticas golpean tu fama.',
    conditions: { requireFlag: 'promesa_figura', calificacionMax: 6.1, forbidFlag: 'promesa_cumplida' },
    choices: [
      { label: 'Asumir el error frente al grupo', toneLabel: 'Maduro', reply: 'Te cuesta reputación afuera, pero salvas la confianza del vestuario.', effects: { fame: -6, lockerRoom: 8, coachTrust: 6, setFlags: { promesa_cumplida: true } } },
      { label: 'Culpar al planteo táctico', toneLabel: 'Polémico', reply: 'Divides el vestuario y el técnico te pone bajo la lupa.', effects: { fame: -3, coachTrust: -12, lockerRoom: -14, setFlags: { tension_dt: true, promesa_cumplida: true } } },
    ],
  },
  {
    id: 'arc_locker_tension',
    timing: 'pre',
    priority: 94,
    repeatable: true,
    cooldownSeasons: 1,
    scene: 'locker',
    speaker: 'Vestuario Dividido',
    title: 'Tensión en el Vestuario',
    body: 'Los malos resultados enfriaron el ambiente en {club}. Dos referentes discuten antes del partido y te miran esperando postura.',
    conditions: { lockerMax: 52 },
    choices: [
      { label: 'Mediar cara a cara y unir al plantel', toneLabel: 'Capitán', reply: 'Logras calmar los ánimos y emerges como líder natural.', effects: { lockerRoom: 14, teamChem: 10, coachTrust: 6, setFlags: { mediador_vestuario: true } } },
      { label: 'Respaldar la autoridad del cuerpo técnico', toneLabel: 'Disciplina', reply: 'El DT valora tu lealtad, aunque algunos compañeros se molestan.', effects: { coachTrust: 10, lockerRoom: -4, setFlags: { aliado_dt: true } } },
      { label: 'Mantenerte al margen', toneLabel: 'Frío', reply: 'Evitas el roce, pero la grieta sigue abierta.', effects: { lockerRoom: -8, teamChem: -6 } },
    ],
  },
  {
    id: 'arc_captain_nod',
    timing: 'pre',
    priority: 98,
    repeatable: false,
    scene: 'locker',
    speaker: 'Director Técnico',
    title: 'La Cinta de Capitán',
    body: 'Tras liderar al vestuario en momentos duros, el cuerpo técnico y los referentes deciden ofrecerte la capitanía de {club}.',
    conditions: { requireFlag: 'mediador_vestuario', lockerMin: 72, forbidFlag: 'es_capitan_oficial' },
    choices: [
      { label: 'Aceptar la cinta con orgullo', toneLabel: 'Capitán', reply: '¡Eres capitán oficial de {club}! Sube tu peso en vestuario y cancha.', effects: { teamChem: 10, coachTrust: 10, fanSupport: 8, fame: 8, lockerRoom: 12, skillPoints: 1, setFlags: { es_capitan_oficial: true }, grantCaptain: true } },
    ],
  },
];

export function getNarrativeEventsCatalog() {
  const base = scriptData?.events || [];
  return [...base, ...CAREER_PHASE_EVENTS];
}

/** Determina la etapa narrativa actual de la carrera. */
export function getCareerPhase(career) {
  const n = ensureNarrativeState(career);
  const p = career?.player || {};
  const apps = p.careerStats?.apps || 0;
  const age = p.age || 18;
  const avgForm = p.form ?? 70;
  if (apps <= 2) return 'debut';
  if ((n.lossStreak || 0) >= 2 || avgForm < 54 || (n.lastRating > 0 && n.lastRating < 6.0 && apps >= 3)) return 'crisis';
  if (age >= 32) return 'twilight';
  if ((n.rival?.intensity || 0) >= 62) return 'rivalry';
  return 'prime';
}

export function isClassicMatch(clubId, oppId, career = null) {
  const a = getTeam(clubId);
  const b = getTeam(oppId);
  if (!a || !b) return false;
  if (a.short && b.short) {
    const matchPair = CLASSIC_PAIRS.some(
      ([x, y]) => (a.short === x && b.short === y) || (a.short === y && b.short === x),
    );
    if (matchPair) return true;
  }
  const nar = career?.narrative;
  if (nar) {
    if (Array.isArray(nar.dynamicClassics) && nar.dynamicClassics.some(
      ([x, y]) => (x === clubId && y === oppId) || (x === oppId && y === clubId),
    )) return true;
    const h2h = nar.rivalries?.[oppId];
    if (h2h && (h2h.intensity || 0) >= 68) return true;
  }
  return a.country && b.country && a.country === b.country && Math.abs((a.ovr || 75) - (b.ovr || 75)) <= 6;
}

function pickRivalForClub(clubId, career) {
  const club = getTeam(clubId) || TEAMS[0];
  const classicMatches = TEAMS.filter((t) => t.id !== clubId && (
    CLASSIC_PAIRS.some(([x, y]) => (club.short === x && t.short === y) || (club.short === y && t.short === x))
  ));
  const sameCountry = TEAMS
    .filter((t) => t.id !== clubId && t.country === club.country)
    .sort((a, b) => Math.abs((a.ovr || 75) - (club.ovr || 75)) - Math.abs((b.ovr || 75) - (club.ovr || 75)));
  const closestOverall = TEAMS
    .filter((t) => t.id !== clubId)
    .sort((a, b) => Math.abs((a.ovr || 75) - (club.ovr || 75)) - Math.abs((b.ovr || 75) - (club.ovr || 75)));
  const rivalClub = classicMatches[0] || sameCountry[0] || closestOverall[0] || TEAMS[1];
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
      recentCinematics: [],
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
  if (!Array.isArray(n.recentCinematics)) n.recentCinematics = [];
  if (!Array.isArray(n.bonusObjectives)) n.bonusObjectives = [];
  if (!Array.isArray(n.awards)) n.awards = [];
  if (!Array.isArray(n.trophies)) n.trophies = [];
  if (!Array.isArray(n.journal)) n.journal = [];
  if (!n.rival || n.rival.clubId === career.clubId) {
    n.rival = pickRivalForClub(career.clubId, career);
  }
  if (!n.rivalries || typeof n.rivalries !== 'object') {
    n.rivalries = {};
  }
  // Migrar rival clásico principal al registro H2H si aún no existe
  if (n.rival?.clubId && !n.rivalries[n.rival.clubId]) {
    const w = n.rival.duelsWon || 0;
    const l = n.rival.duelsLost || 0;
    n.rivalries[n.rival.clubId] = {
      id: n.rival.id || `riv_${n.rival.clubId}`,
      name: n.rival.name,
      short: n.rival.short,
      pos: n.rival.pos,
      clubId: n.rival.clubId,
      clubName: n.rival.clubName,
      clubShort: n.rival.clubShort,
      isClassic: isClassicMatch(career.clubId, n.rival.clubId),
      intensity: n.rival.intensity || 42,
      meetings: w + l,
      wins: w,
      draws: 0,
      losses: l,
      goals: 0,
      assists: 0,
      ratingSum: 0,
      avgRating: 0,
      lastWeek: 0,
      lastSeason: 0,
      lastResult: '',
      lastRating: 0,
    };
  }
  if (!Array.isArray(n.dynamicClassics)) n.dynamicClassics = [];
  if (!n.storyFlags || typeof n.storyFlags !== 'object') n.storyFlags = {};
  if (typeof n.lockerRoom !== 'number' || !Number.isFinite(n.lockerRoom)) n.lockerRoom = 68;
  n.lockerRoom = clamp(n.lockerRoom, 0, 100);
  if (typeof n.isCaptain !== 'boolean') n.isCaptain = false;
  if (n.lockerConflict === undefined) n.lockerConflict = null;
  return n;
}

/** Registra dinámicamente un par de clubes como nuevo clásico en la narrativa. */
export function promoteDynamicClassic(career, clubId, oppId) {
  const n = ensureNarrativeState(career);
  if (!n || !clubId || !oppId || clubId === oppId) return false;
  const exists = n.dynamicClassics.some(
    ([x, y]) => (x === clubId && y === oppId) || (x === oppId && y === clubId),
  );
  if (exists) return false;
  n.dynamicClassics.push([clubId, oppId]);
  const a = getTeam(clubId);
  const b = getTeam(oppId);
  career.news.unshift({
    week: career.week,
    text: `🔥 ¡Nuevo clásico declarado! ${a?.short || clubId} vs ${b?.short || oppId} ya es duelo de máxima rivalidad.`,
  });
  return true;
}

/** Decaimiento gradual de fama si el jugador está inactivo, lesionado o rinde bajo. */
export function decayFameAndReputation(career, perf = null) {
  const n = ensureNarrativeState(career);
  if (!n) return 0;
  const p = career.player || {};
  const floor = clamp(Math.round(((p.ovr || 70) - 60) * 0.6 + (n.trophies?.length || 0) * 6), 10, 45);
  const curFame = n.meters.fame ?? 34;
  let delta = 0;
  if (!perf || !perf.rating) {
    // Semana sin jugar (lesión / pausa)
    if (curFame > floor) delta = (p.injuryWeeks || 0) > 0 ? -1.5 : -1.0;
  } else if (perf.rating < 6.2) {
    delta = -3.0;
  } else if (perf.rating < 6.8 && (perf.goals || 0) === 0 && (perf.assists || 0) === 0) {
    delta = -1.2;
  } else if (perf.rating >= 7.8 || (perf.goals || 0) >= 2) {
    delta = 2.0;
  }
  if (delta !== 0) {
    const next = delta < 0 ? Math.max(floor, curFame + delta) : Math.min(100, curFame + delta);
    n.meters.fame = Math.round(clamp(next, 0, 100) * 10) / 10;
  }
  return n.meters.fame;
}

/** Genera un conflicto real de vestuario entre dos compañeros cuando el entorno cae. */
export function maybeSpawnLockerConflict(career) {
  const n = ensureNarrativeState(career);
  if (!n || n.lockerConflict) return null;
  if (n.lockerRoom > 54 && (n.lossStreak || 0) < 2) return null;
  const club = getTeam(career.clubId);
  const mates = (club?.squad || []).filter((pl) => pl && pl.id !== 'career_pro_user' && !pl.isCareerPro);
  if (mates.length < 2) return null;
  const a = mates[0];
  const b = mates[mates.length - 1];
  n.lockerConflict = {
    id: `conf_${career.season || 1}_${career.week || 1}`,
    title: 'Choque entre referentes en el vestuario',
    teammateA: a.short || a.name || 'Veterano',
    teammateB: b.short || b.name || 'Compañero',
    desc: `${a.short || 'El referente'} y ${b.short || 'otro compañero'} discuten tras los últimos resultados y el plantel espera tu postura.`,
    createdWeek: career.week || 1,
  };
  return n.lockerConflict;
}

/** Permite al jugador intervenir activamente en el vestuario y ganar liderazgo/capitanía. */
export function resolveLockerConflict(career, action = 'mediate') {
  const n = ensureNarrativeState(career);
  const conf = n?.lockerConflict;
  if (!conf) return { ok: false, msg: 'No hay conflictos activos en el vestuario.' };
  let msg = '';
  if (action === 'mediate') {
    n.lockerRoom = clamp(n.lockerRoom + 14, 0, 100);
    n.meters.teamChem = clamp(n.meters.teamChem + 10, 0, 100);
    n.meters.coachTrust = clamp(n.meters.coachTrust + 5, 0, 100);
    n.storyFlags.mediador_vestuario = true;
    msg = `Mediaste entre ${conf.teammateA} y ${conf.teammateB}. El vestuario recupera unión (+14 Liderazgo).`;
  } else if (action === 'back_veteran') {
    n.lockerRoom = clamp(n.lockerRoom + 5, 0, 100);
    n.meters.coachTrust = clamp(n.meters.coachTrust + 8, 0, 100);
    n.meters.teamChem = clamp(n.meters.teamChem - 3, 0, 100);
    n.storyFlags.aliado_dt = true;
    msg = `Respaldaste a ${conf.teammateA} y al cuerpo técnico (+8 Confianza DT).`;
  } else {
    n.lockerRoom = clamp(n.lockerRoom + 18, 0, 100);
    n.meters.teamChem = clamp(n.meters.teamChem + 12, 0, 100);
    career.player.morale = clamp((career.player.morale || 70) + 6, 0, 100);
    n.storyFlags.mediador_vestuario = true;
    msg = 'Convocaste reunión de plantel: todos salen comprometidos (+18 Vestuario).';
  }
  if (!n.isCaptain && n.storyFlags.mediador_vestuario && n.lockerRoom >= 75 && n.meters.coachTrust >= 70) {
    n.isCaptain = true;
    n.storyFlags.es_capitan_oficial = true;
    career.news.unshift({ week: career.week, text: `© ¡Tu liderazgo te convirtió en capitán oficial de ${getTeam(career.clubId)?.name || 'tu club'}!` });
    msg += ' ¡Además te nombraron capitán!';
  }
  n.lockerConflict = null;
  career.news.unshift({ week: career.week, text: msg });
  return { ok: true, msg, lockerRoom: n.lockerRoom, isCaptain: n.isCaptain };
}

/** Devuelve la lista de rivalidades personales H2H ordenadas por intensidad y enfrentamientos. */
export function ensureRivalries(career) {
  const n = ensureNarrativeState(career);
  return n ? n.rivalries : {};
}

export function getRivalriesList(career) {
  const map = ensureRivalries(career);
  return Object.values(map)
    .filter((r) => r && r.clubId && r.clubId !== career.clubId)
    .sort((a, b) => ((b.intensity || 0) - (a.intensity || 0)) || ((b.meetings || 0) - (a.meetings || 0)));
}

function getOrCreateRivalryEntry(career, oppId) {
  const n = ensureNarrativeState(career);
  if (!n || !oppId || oppId === career.clubId) return null;
  if (n.rivalries[oppId]) return n.rivalries[oppId];
  const opp = getTeam(oppId);
  if (!opp) return null;
  const targetPos = career.player?.pos || 'CAM';
  const star = (opp.squad || []).find((pl) => pl.pos === targetPos)
    || (opp.squad || []).filter((pl) => pl.pos !== 'GK').sort((a, b) => (b.ovr || 0) - (a.ovr || 0))[0]
    || { id: `riv_${opp.id}`, name: 'Rival Directo', short: 'Rival', pos: targetPos };
  const classic = isClassicMatch(career.clubId, oppId);
  const entry = {
    id: star.id || `riv_${opp.id}`,
    name: star.name || star.short || 'Rival Directo',
    short: star.short || star.name || 'Rival',
    pos: star.pos || targetPos,
    clubId: opp.id,
    clubName: opp.name,
    clubShort: opp.short,
    isClassic: classic,
    intensity: classic ? 52 : 28,
    meetings: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goals: 0,
    assists: 0,
    ratingSum: 0,
    avgRating: 0,
    lastWeek: 0,
    lastSeason: 0,
    lastResult: '',
    lastRating: 0,
  };
  n.rivalries[oppId] = entry;
  return entry;
}

/** Registra un partido en el historial head-to-head personal contra el rival correspondiente. */
export function recordRivalryMatch(career, fx, perf, result) {
  const n = ensureNarrativeState(career);
  if (!n || !fx?.opponentId || fx.opponentId === career.clubId) return null;
  const entry = getOrCreateRivalryEntry(career, fx.opponentId);
  if (!entry) return null;
  const rating = Number(perf?.rating || 0);
  entry.meetings = (entry.meetings || 0) + 1;
  if (result === 'win') entry.wins = (entry.wins || 0) + 1;
  else if (result === 'loss') entry.losses = (entry.losses || 0) + 1;
  else entry.draws = (entry.draws || 0) + 1;
  entry.goals = (entry.goals || 0) + (perf?.goals || 0);
  entry.assists = (entry.assists || 0) + (perf?.assists || 0);
  entry.ratingSum = (entry.ratingSum || 0) + rating;
  entry.avgRating = Math.round((entry.ratingSum / Math.max(1, entry.meetings)) * 100) / 100;
  entry.lastWeek = career.week || 1;
  entry.lastSeason = career.season || 1;
  entry.lastResult = result || 'draw';
  entry.lastRating = rating;
  const heat = (entry.isClassic ? 10 : 6) + (rating >= 7.8 || (perf?.goals || 0) > 0 ? 6 : 2);
  entry.intensity = clamp((entry.intensity || 25) + heat, 0, 100);
  if (entry.clubId === n.rival?.clubId) {
    n.rival.intensity = Math.max(n.rival.intensity || 0, entry.intensity);
  }
  // Promover dinámicamente a clásico cuando la rivalidad supera el umbral de calor
  if (!entry.isClassic && (entry.intensity >= 68 || (entry.meetings >= 3 && entry.intensity >= 54))) {
    entry.isClassic = true;
    promoteDynamicClassic(career, career.clubId, entry.clubId);
  }
  return entry;
}

/** Marca una cinemática como vista (incluso si se omite) para no volver a repetirla. */
export function markCinematicSeen(career, event) {
  if (!career || !event?.id) return;
  const n = ensureNarrativeState(career);
  if (!n.seenIds.includes(event.id) && !event.repeatable) {
    n.seenIds.push(event.id);
  }
  n.seenBySeason[event.id] = career.season || 1;
  n.recentCinematics = [event.id, ...n.recentCinematics.filter((id) => id !== event.id)].slice(0, 16);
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

  const phase = getCareerPhase(career);
  const h2hEntry = oppId ? n.rivalries?.[oppId] : null;
  const revanchaH2H = !!extra.revanchaH2H || !!(h2hEntry && h2hEntry.meetings >= 1 && (h2hEntry.intensity >= 38 || h2hEntry.isClassic));
  return {
    timing,
    phase,
    esDebut: extra.esDebut ?? (career.player.careerStats.apps === 0 && playedCount === 0),
    faseDebut: phase === 'debut',
    enCrisisForma: extra.enCrisisForma ?? (phase === 'crisis'),
    anosFinales: extra.anosFinales ?? (phase === 'twilight'),
    esClasico: extra.esClasico ?? isClassicMatch(career.clubId, oppId, career),
    esFinal: extra.esFinal ?? (!!fx && fx.week >= totalFixtures && timing === 'pre'),
    esFichaje: !!extra.esFichaje,
    rivalidad: extra.rivalidad ?? (oppId === n.rival.clubId || n.rival.intensity >= 70),
    revanchaH2H,
    h2hMeetings: h2hEntry?.meetings || 0,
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
    esCapitan: !!extra.esCapitan || !!n.isCaptain,
    falloPenal: !!extra.falloPenal,
    revanchaClasico: !!extra.revanchaClasico || (isClassicMatch(career.clubId, oppId, career) && !!n.lastClassicLost),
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
    lockerRoom: n.lockerRoom ?? 68,
    storyFlags: n.storyFlags || {},
    opponentId: oppId,
  };
}

function matchesConditions(cond, ctx) {
  if (!cond) return true;
  const boolKeys = [
    'esDebut', 'faseDebut', 'enCrisisForma', 'anosFinales',
    'esClasico', 'esFinal', 'esFichaje', 'rivalidad', 'revanchaH2H',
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
  if (cond.lockerMin !== undefined && (ctx.lockerRoom ?? 68) < cond.lockerMin) return false;
  if (cond.lockerMax !== undefined && (ctx.lockerRoom ?? 68) > cond.lockerMax) return false;
  if (cond.requireFlag && !ctx.storyFlags?.[cond.requireFlag]) return false;
  if (cond.forbidFlag && ctx.storyFlags?.[cond.forbidFlag]) return false;
  return true;
}

/** Rellena marcadores {player}, {club}, {rivalClub}, {rivalName}, {rating} en los guiones JSON. */
export function fillNarrativeTemplate(text, career, extra = {}) {
  const n = ensureNarrativeState(career);
  const club = getTeam(career.clubId);
  const oppId = extra.opponentId || n.rival.clubId;
  const opp = getTeam(oppId) || getTeam(n.rival.clubId);
  const h2h = n.rivalries?.[oppId] || n.rivalries?.[n.rival.clubId] || null;
  const h2hRecord = h2h ? `${h2h.wins}G-${h2h.draws}E-${h2h.losses}P` : `${n.rival.duelsWon}G-0E-${n.rival.duelsLost}P`;
  return String(text || '')
    .replaceAll('{player}', career.player.name || career.player.short)
    .replaceAll('{club}', club?.name || 'tu club')
    .replaceAll('{rivalClub}', opp?.name || n.rival.clubName || 'el rival')
    .replaceAll('{rivalName}', n.rival.name || 'tu rival')
    .replaceAll('{h2hRivalName}', h2h?.name || n.rival.name || 'tu rival')
    .replaceAll('{h2hMeetings}', String(h2h?.meetings || 0))
    .replaceAll('{h2hRecord}', h2hRecord)
    .replaceAll('{rating}', (extra.calificacion ?? n.lastRating ?? 7.0).toFixed(1));
}

/** Evalúa y selecciona la cinemática/entrevista evitando repeticiones en la misma temporada o seguidas. */
export function evaluateNarrativeTrigger(career, timing, extra = {}) {
  const n = ensureNarrativeState(career);
  const ctx = buildEventContext(career, timing, extra);
  const events = getNarrativeEventsCatalog();
  const curSeason = career.season || 1;
  const recentSet = new Set((n.recentCinematics || []).slice(0, 12));

  const matching = events
    .filter((ev) => ev.timing === timing)
    .filter((ev) => matchesConditions(ev.conditions, ctx))
    .filter((ev) => !n.seenIds.includes(ev.id))
    .filter((ev) => {
      const lastSeen = n.seenBySeason?.[ev.id];
      if (lastSeen === undefined) return true;
      // No repetir jamás dentro de la misma temporada ni antes de cumplir su cooldown
      const cd = Math.max(1, Number(ev.cooldownSeasons ?? 1));
      if ((curSeason - lastSeen) < cd) return false;
      return true;
    })
    .filter((ev) => !recentSet.has(ev.id))
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));

  if (!matching.length) return null;

  // Variar entre eventos con prioridad similar para no mostrar siempre la misma escena
  const topPriority = matching[0].priority || 0;
  const topPool = matching.filter((ev) => (ev.priority || 0) >= topPriority - 12);
  const chosen = topPool[Math.floor(Math.random() * topPool.length)];
  if (timing === 'pre' && chosen.id === 'locker_ambient_talk' && !extra.forceAmbient) {
    return Math.random() < 0.32 ? chosen : null;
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
  if (fx.lockerRoom) {
    n.lockerRoom = clamp((n.lockerRoom ?? 68) + fx.lockerRoom, 0, 100);
    deltas.lockerRoom = fx.lockerRoom;
  }
  if (fx.setFlags && typeof fx.setFlags === 'object') {
    for (const [fk, fv] of Object.entries(fx.setFlags)) {
      n.storyFlags[fk] = fv;
    }
  }
  if (fx.grantCaptain) {
    n.isCaptain = true;
    deltas.isCaptain = true;
    career.news.unshift({ week: career.week, text: `© ¡Has sido nombrado capitán oficial de ${getTeam(career.clubId)?.name || 'tu club'}!` });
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

  markCinematicSeen(career, event);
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

  if (fx && isClassicMatch(career.clubId, fx.opponentId, career)) {
    n.lastClassicLost = result === 'loss';
  }

  // Impacto real en vestuario, liderazgo y decaimiento/subida de fama
  if (result === 'win') {
    n.lockerRoom = clamp((n.lockerRoom ?? 68) + (n.isCaptain ? 5 : 3), 0, 100);
  } else if (result === 'loss') {
    const drop = (n.lossStreak >= 2 ? 7 : 4) + ((perf?.rating || 7) < 6.1 ? 3 : 0);
    n.lockerRoom = clamp((n.lockerRoom ?? 68) - drop, 0, 100);
    if (n.isCaptain && n.lockerRoom < 32 && n.lossStreak >= 3) {
      n.isCaptain = false;
      career.news.unshift({ week: career.week, text: '⚠ Perdiste la capitanía tras una dura racha y caída del vestuario.' });
    }
  }
  maybeSpawnLockerConflict(career);
  decayFameAndReputation(career, perf);

  // Registrar historial personal head-to-head contra el rival del partido
  if (fx?.opponentId) {
    recordRivalryMatch(career, fx, perf, result);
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

function buildCoachFixtures(clubId, count = 12) {
  const club = getTeam(clubId) || TEAMS[0];
  const pool = TEAMS.filter((t) => t.id !== clubId && (t.region || 'sa') === (club.region || 'sa'));
  const others = pool.length >= 6 ? pool : TEAMS.filter((t) => t.id !== clubId);
  const fixtures = [];
  for (let i = 0; i < count; i++) {
    const opp = others[i % others.length];
    fixtures.push({
      week: i + 1,
      home: i % 2 === 0,
      opponentId: opp.id,
      opponentName: opp.name,
      opponentShort: opp.short,
      opponentOvr: opp.ovr || 74,
      played: false,
      scoreFor: null,
      scoreAgainst: null,
    });
  }
  return fixtures;
}

/** Activa el modo epílogo "Leyenda Retirada" como Director Técnico o Director Deportivo del mismo club. */
export function enterCoachEpilogue(career, role = 'coach') {
  const n = ensureNarrativeState(career);
  if (!n.retired) retirePlayerCareer(career);
  const cleanRole = role === 'director' ? 'director' : 'coach';
  const club = getTeam(career.clubId) || TEAMS[0];
  const budgetM = Math.max(8, Math.round((club.ovr - 62) * 1.4 + (n.legacy?.legacyScore || 0) / 140));
  career.coachMode = {
    active: true,
    role: cleanRole,
    clubId: club.id,
    clubName: club.name,
    clubOvr: club.ovr || 75,
    season: 1,
    week: 1,
    budgetM,
    tactics: {
      formation: '4-3-3',
      mentality: 'equilibrada',
      pressing: 'media',
    },
    squadMorale: 76,
    boardTrust: 74,
    wins: 0,
    draws: 0,
    losses: 0,
    gf: 0,
    ga: 0,
    trophies: 0,
    managerLegacy: Math.round((n.legacy?.legacyScore || 0) * 0.25),
    fixtures: buildCoachFixtures(club.id, 12),
    history: [],
    log: [
      `¡Nueva etapa! ${career.player.name} asume como ${cleanRole === 'director' ? 'Director Deportivo' : 'Director Técnico'} de ${club.name}.`,
    ],
  };
  return career.coachMode;
}

/** Ajusta la táctica o inversión del club en el epílogo de Leyenda Retirada. */
export function applyCoachTactics(career, patch = {}) {
  const cm = career?.coachMode;
  if (!cm?.active) return { ok: false, msg: 'El modo Leyenda Retirada no está activo.' };
  if (patch.formation && ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2'].includes(patch.formation)) {
    cm.tactics.formation = patch.formation;
  }
  if (patch.mentality && ['defensiva', 'equilibrada', 'ofensiva'].includes(patch.mentality)) {
    cm.tactics.mentality = patch.mentality;
  }
  if (patch.pressing && ['baja', 'media', 'alta'].includes(patch.pressing)) {
    cm.tactics.pressing = patch.pressing;
  }
  if (patch.signReinforcement && cm.budgetM >= 6) {
    cm.budgetM = Math.round((cm.budgetM - 6) * 10) / 10;
    cm.clubOvr = clamp(cm.clubOvr + 1, 60, 94);
    cm.squadMorale = clamp(cm.squadMorale + 5, 20, 100);
    cm.log.unshift(`Refuerzo estelar fichado (-$6M). Fuerza del club: ${cm.clubOvr} OVR.`);
    return { ok: true, msg: `Refuerzo incorporado. Club sube a ${cm.clubOvr} OVR.` };
  }
  if (patch.signReinforcement) return { ok: false, msg: 'Presupuesto insuficiente (se necesitan $6M).' };
  return { ok: true, msg: `Plan actualizado: ${cm.tactics.formation} · ${cm.tactics.mentality} · presión ${cm.tactics.pressing}.` };
}

/** Registra el resultado de un partido del epílogo (jugado con Match.js o simulado). */
export function recordCoachMatchResult(career, fx, scoreFor, scoreAgainst) {
  const cm = career?.coachMode;
  if (!cm?.active || !fx) return null;
  fx.played = true;
  fx.scoreFor = Math.max(0, Math.round(scoreFor));
  fx.scoreAgainst = Math.max(0, Math.round(scoreAgainst));
  cm.gf += fx.scoreFor;
  cm.ga += fx.scoreAgainst;
  cm.week = fx.week + 1;
  const win = fx.scoreFor > fx.scoreAgainst;
  const draw = fx.scoreFor === fx.scoreAgainst;
  if (win) {
    cm.wins += 1;
    cm.squadMorale = clamp(cm.squadMorale + 5, 20, 100);
    cm.boardTrust = clamp(cm.boardTrust + 4, 15, 100);
    cm.managerLegacy += 25;
  } else if (draw) {
    cm.draws += 1;
    cm.managerLegacy += 8;
  } else {
    cm.losses += 1;
    cm.squadMorale = clamp(cm.squadMorale - 4, 20, 100);
    cm.boardTrust = clamp(cm.boardTrust - 4, 15, 100);
  }
  cm.log.unshift(`F${fx.week}: ${fx.home ? 'vs' : '@'} ${fx.opponentShort} — ${fx.scoreFor}-${fx.scoreAgainst} (${win ? 'Victoria' : draw ? 'Empate' : 'Derrota'}).`);
  if (cm.log.length > 20) cm.log.length = 20;
  return { win, draw, fx };
}

/** Simula la siguiente fecha del epílogo como entrenador / director deportivo. */
export function simulateCoachFixture(career) {
  const cm = career?.coachMode;
  if (!cm?.active) return null;
  const fx = cm.fixtures.find((f) => !f.played);
  if (!fx) return { seasonComplete: true };
  const tacBonus = cm.tactics.mentality === 'ofensiva' ? 0.35 : cm.tactics.mentality === 'defensiva' ? -0.25 : 0;
  const defBonus = cm.tactics.mentality === 'defensiva' ? -0.30 : cm.tactics.mentality === 'ofensiva' ? 0.25 : 0;
  const diff = (cm.clubOvr - fx.opponentOvr) * 0.08 + (cm.squadMorale - 70) * 0.015 + (fx.home ? 0.28 : -0.18);
  const lambdaFor = clamp(1.35 + diff + tacBonus, 0.35, 3.8);
  const lambdaAg = clamp(1.25 - diff * 0.7 + defBonus, 0.25, 3.6);
  const scoreFor = Math.max(0, Math.round(lambdaFor + (Math.random() - 0.42) * 2.1));
  const scoreAgainst = Math.max(0, Math.round(lambdaAg + (Math.random() - 0.45) * 2.0));
  return recordCoachMatchResult(career, fx, scoreFor, scoreAgainst);
}

/** Cierra la temporada del epílogo y abre la siguiente con premios y nuevo presupuesto. */
export function advanceCoachSeason(career) {
  const cm = career?.coachMode;
  if (!cm?.active) return null;
  const points = cm.wins * 3 + cm.draws;
  const champ = points >= Math.ceil(cm.fixtures.length * 2.0);
  if (champ) {
    cm.trophies += 1;
    cm.managerLegacy += 140;
    cm.budgetM = Math.round((cm.budgetM + 12) * 10) / 10;
    cm.log.unshift(`¡CAMPEÓN Temp. ${cm.season} como ${cm.role === 'director' ? 'Director Deportivo' : 'DT'}! (+$12M presupuesto).`);
  } else {
    cm.budgetM = Math.round((cm.budgetM + 6) * 10) / 10;
    cm.log.unshift(`Cierre Temp. ${cm.season}: ${cm.wins}G ${cm.draws}E ${cm.losses}P (${points} pts). +$6M presupuesto.`);
  }
  cm.history.push({ season: cm.season, wins: cm.wins, draws: cm.draws, losses: cm.losses, points, champ });
  cm.season += 1;
  cm.week = 1;
  cm.wins = 0;
  cm.draws = 0;
  cm.losses = 0;
  cm.gf = 0;
  cm.ga = 0;
  cm.fixtures = buildCoachFixtures(cm.clubId, 12);
  return { champ, points, newSeason: cm.season };
}

