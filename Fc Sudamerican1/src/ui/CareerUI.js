// Interfaz completa de Modo Carrera: creación/selección de club y división,
// oficina del DT con decisiones interactivas, scouting del rival y simulador
// en vivo desde el banquillo, plantilla y cesiones, entrenamientos, mercado con
// préstamos y preselección, academia juvenil, Primera y Segunda División, copa,
// XI Ideal, cuerpo técnico e infraestructura.

import { TEAMS, getTeam, getLeague, getLeagueTier, getPairedLeague, getTeamRegion, POS_LABEL, ATTR_KEYS, ATTR_LABELS } from '../data/TeamsData.js';
import { DIFFICULTIES, DIFFICULTY_ORDER, MENTALITIES } from '../match/Tactics.js';
import { crestURL } from '../render/Crests.js';
import {
  TRAINING_FOCUSES, DEV_PLANS, FACILITY_DEFS, STAFF_DEFS, SPONSORS, SCOUT_MISSIONS,
  TACTICAL_VISIONS, LIVE_INSTRUCTIONS, getRolesForPos, setTacticalVision, setPlayerRole,
  computeTacticalFit, calcSquadChemistry, getAvailableJobs, runYouthTournament,
  setLiveInstruction, makeLiveSub,
  normalizeCareer, createCareer, getCurrentDateInfo, sortedStandings, getRoundFixtures,
  getMatchPreview, getScorersLeaderboard, getSeasonBestXI, computeClubCareerSeasonAwards, careerTeamData, selectSponsor,
  runTraining, setPlayerPlan, setClubCaptain, cycleLineupPref, togglePlayerListed,
  sellListedPlayerNow, sendPlayerOnLoan, setPlayerNumber, renewContract, upgradeFacility,
  hireStaff, runYouthScout, trainYouthPlayer, promoteYouthPlayer, releaseYouthPlayer,
  toggleShortlist, runTransferScout, getMarketPlayers, loanPlayerIn, attemptTransfer,
  counterIncomingOffer, respondIncomingOffer, resolveDecision, toggleMatchBonus,
  simulateUserMatch, createLiveSimSession, stepLiveSimMinute, commitLiveSimResult,
  advanceNonUserDate, startNextSeason, isTransferWindowOpen,
} from '../core/Career.js';
import { playSeasonAwardsCeremony } from './SeasonAwardsCinematic.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const DURATIONS = [2, 3, 5, 8, 10];
const COUNTRIES = ['TODOS', ...Array.from(new Set(TEAMS.map((t) => t.country)))];
const START_DIVS = [
  ['auto', 'AUTOMÁTICA (SEGÚN CLUB)'],
  ['primera', 'PRIMERA DIVISIÓN'],
  ['segunda', 'SEGUNDA DIVISIÓN (ASCENSO)'],
];

const DIV_FILTERS = [
  ['all', 'TODAS (1.ª Y 2.ª)'],
  ['1', 'PRIMERA DIVISIÓN'],
  ['2', 'SEGUNDA DIVISIÓN'],
];

function stopLiveSimTimer(cs) {
  if (cs.liveSimTimer) {
    clearInterval(cs.liveSimTimer);
    cs.liveSimTimer = null;
  }
}

export function renderCareerSetup(ui) {
  stopLiveSimTimer(ui.state);
  const g = ui.game;
  const s = g.save.settings;
  const st = ui.state.careerSetup || (ui.state.careerSetup = {
    country: 'TODOS',
    tierFilter: 'all',
    clubIdx: Math.max(0, TEAMS.findIndex((t) => t.id === g.save.data.last.home)),
    managerName: 'DT Sudamericano',
    startDiv: 'auto',
  });
  if (!st.tierFilter) st.tierFilter = 'all';

  const poolBase = st.country === 'TODOS' ? TEAMS : TEAMS.filter((t) => t.country === st.country);
  const poolFiltered = st.tierFilter === 'all' ? poolBase : poolBase.filter((t) => String(getLeagueTier(t)) === st.tierFilter);
  const pool = poolFiltered.length ? poolFiltered : poolBase;
  const idx = ((st.clubIdx % pool.length) + pool.length) % pool.length;
  const club = pool[idx] || TEAMS[0];
  const clubTier = getLeagueTier(club);
  const clubLeague = getLeague(club.leagueId);
  const pairedLg = getPairedLeague(club.leagueId);
  const clubRegion = getTeamRegion(club);
  const budgetEst = Math.round(Math.max(8, Math.min(36, (club.ovr - 64) * 1.15)) * 10) / 10;
  const stars = club.squad.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 3);
  const divLabel = (START_DIVS.find((x) => x[0] === st.startDiv) || START_DIVS[0])[1];
  const tierFilterLabel = (DIV_FILTERS.find((x) => x[0] === st.tierFilter) || DIV_FILTERS[0])[1];

  ui.render('career-setup', `
    <header class="head">
      <span class="head-step">NUEVA CARRERA</span>
      <h1>DIRECCIÓN TÉCNICA</h1>
    </header>
    <div class="cr-setup-grid">
      <section class="team t-home mine" style="--tc:${club.home.shirt};--ta:${club.home.accent}">
        <div class="team-tag">${esc(club.country).toUpperCase()} · ${clubTier === 2 ? '2.ª DIV' : '1.ª DIV'} · ${esc(club.short)}<b>ELIGE TU CLUB</b></div>
        <div class="row" data-nav data-adj="country">
          <span class="row-l">PAÍS</span>
          <span class="row-v"><button class="arrow sm" data-act="country" data-arg="-1">◀</button><b>${esc(st.country)}</b><button class="arrow sm" data-act="country" data-arg="1">▶</button></span>
        </div>
        <div class="row" data-nav data-adj="tierFilter">
          <span class="row-l">DIVISIÓN</span>
          <span class="row-v"><button class="arrow sm" data-act="tierFilter" data-arg="-1">◀</button><b>${esc(tierFilterLabel)}</b><button class="arrow sm" data-act="tierFilter" data-arg="1">▶</button></span>
        </div>
        <div class="team-pick" data-nav data-adj="club" data-default>
          <button class="arrow" data-act="club" data-arg="-1">◀</button>
          <div class="team-id">
            <img class="crest" src="${crestURL(club, 200)}" alt="">
            <h2>${esc(club.name)}</h2>
            <p>${esc(clubLeague?.name || club.league || '')} · ${club.style.formation}</p>
          </div>
          <button class="arrow" data-act="club" data-arg="1">▶</button>
        </div>
        <div class="team-ovr"><b>${club.ovr}</b><span>MEDIA</span></div>
        <div class="cr-club-meta">
          <span>Ataque <b>${club.att}</b></span>
          <span>Medio <b>${club.mid}</b></span>
          <span>Defensa <b>${club.def}</b></span>
          <span>Presupuesto aprox. <b>$${budgetEst.toFixed(1)}M</b></span>
        </div>
        <div class="cr-stars-line">
          <span>${clubTier === 2 ? 'ASCENSO A:' : 'SEGUNDA DIV.:'}</span> ${esc(pairedLg?.name || '—')} · ${clubRegion === 'eu' ? 'EUROPA' : 'SUDAMÉRICA'}
        </div>
        <div class="cr-stars-line">
          <span>FIGURAS:</span> ${stars.map((p) => `${esc(p.short)} (${POS_LABEL[p.pos] || p.pos} ${p.ovr})`).join(' · ')}
        </div>
      </section>

      <section class="opts cr-setup-opts">
        <h3>PERFIL Y REGLAS DE CARRERA</h3>
        <label class="cr-field">NOMBRE DEL DIRECTOR TÉCNICO
          <input data-cr-manager type="text" maxlength="24" value="${esc(st.managerName)}" autocomplete="off">
        </label>
        <div class="row" data-nav data-adj="startDiv">
          <span class="row-l">CATEGORÍA INICIAL</span>
          <span class="row-v"><button class="arrow sm" data-act="startDiv" data-arg="-1">◀</button><b>${divLabel}</b><button class="arrow sm" data-act="startDiv" data-arg="1">▶</button></span>
        </div>
        <div class="row" data-nav data-adj="diff">
          <span class="row-l">DIFICULTAD</span>
          <span class="row-v"><button class="arrow sm" data-act="diff" data-arg="-1">◀</button><b>${DIFFICULTIES[s.difficulty]?.name || 'NORMAL'}</b><button class="arrow sm" data-act="diff" data-arg="1">▶</button></span>
        </div>
        <div class="row" data-nav data-adj="dur">
          <span class="row-l">DURACIÓN</span>
          <span class="row-v"><button class="arrow sm" data-act="dur" data-arg="-1">◀</button><b>${s.halfMinutes} MIN / PARTE</b><button class="arrow sm" data-act="dur" data-arg="1">▶</button></span>
        </div>
        <div class="cr-setup-info">
          <strong>Ligas reales + Copas por región:</strong>
          <span>Solo juegas liga contra clubes de tu propia división · Top 3 de Primera clasifican a Copas (${clubRegion === 'eu' ? 'Champions League / Europa League vs clubes de Europa' : 'Copa Libertadores / Sudamericana vs clubes de Sudamérica'}) · Últimos 2 descienden a Segunda · 15 ligas de Segunda División con ascenso real.</span>
        </div>
        <button class="btn go big" data-nav data-act="start">FIRMAR CONTRATO ▶</button>
      </section>
    </div>
    <div class="foot">
      <button class="btn" data-nav data-act="back">VOLVER AL MENÚ</button>
    </div>
  `, {
    country: (d) => {
      const ci = COUNTRIES.indexOf(st.country);
      st.country = COUNTRIES[(ci + Number(d) + COUNTRIES.length) % COUNTRIES.length];
      st.clubIdx = 0;
      renderCareerSetup(ui);
    },
    tierFilter: (d) => {
      const ti = Math.max(0, DIV_FILTERS.findIndex((x) => x[0] === st.tierFilter));
      st.tierFilter = DIV_FILTERS[(ti + Number(d) + DIV_FILTERS.length) % DIV_FILTERS.length][0];
      st.clubIdx = 0;
      renderCareerSetup(ui);
    },
    club: (d) => {
      st.clubIdx = (idx + Number(d) + pool.length) % pool.length;
      renderCareerSetup(ui);
    },
    startDiv: (d) => {
      const i = Math.max(0, START_DIVS.findIndex((x) => x[0] === st.startDiv));
      st.startDiv = START_DIVS[(i + Number(d) + START_DIVS.length) % START_DIVS.length][0];
      renderCareerSetup(ui);
    },
    diff: (d) => {
      const i = DIFFICULTY_ORDER.indexOf(s.difficulty);
      g.save.setSetting('difficulty', DIFFICULTY_ORDER[(i + Number(d) + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length]);
      renderCareerSetup(ui);
    },
    dur: (d) => {
      const i = DURATIONS.indexOf(s.halfMinutes);
      g.save.setSetting('halfMinutes', DURATIONS[(i + Number(d) + DURATIONS.length) % DURATIONS.length]);
      renderCareerSetup(ui);
    },
    start: () => {
      const mgr = ui.root.querySelector('[data-cr-manager]')?.value || st.managerName;
      st.managerName = mgr;
      g.save.data.career = createCareer({
        clubId: club.id,
        managerName: mgr,
        difficulty: s.difficulty,
        halfMinutes: s.halfMinutes,
        startDiv: st.startDiv,
      });
      g.save.save();
      g.audio.ui('ok');
      ui.state.careerTab = 'office';
      ui.state.careerNotice = `Bienvenido a ${club.name}, míster ${mgr}.`;
      renderCareerHub(ui);
    },
    back: () => ui.main(),
  }, () => ui.main(), true);
}

export function renderCareerHub(ui) {
  const g = ui.game;
  const career = normalizeCareer(g.save.data.career);
  if (!career) {
    renderCareerSetup(ui);
    return;
  }

  const cs = ui.state;
  const tab = cs.careerTab || 'office';
  const subTab = cs.careerCompTab || 'table';
  const myClub = career.clubs[career.clubId];
  const baseTeam = getTeam(career.clubId);
  const info = getCurrentDateInfo(career);
  const standings = sortedStandings(career, career.userDivision);
  const myRank = Math.max(1, standings.findIndex((r) => r.id === career.clubId) + 1);
  const myRow = standings[myRank - 1] || { pts: 0, form: [] };
  const wageBill = myClub.squad.reduce((s, p) => s + p.wage, 0);
  const tacFit = computeTacticalFit(career);
  const chemistry = calcSquadChemistry(career);
  const prestige = (career.managerPrestige || 2.0).toFixed(1);
  const notice = cs.careerNotice || '';
  const confirmReset = !!cs.careerConfirmReset;

  const setNotice = (msg) => { cs.careerNotice = msg; };
  const saveAndRedraw = (msg) => {
    if (msg !== undefined) setNotice(msg);
    g.save.save();
    renderCareerHub(ui);
  };

  const checkCareerMilestones = (p) => {
    if (p && p.ovr >= 83) g.unlockAch('big_signing');
    if ((career.careerStats?.transfersDone || 0) >= 5) g.unlockAch('transfer_master');
    if (career.seasonDone && career.userDivision === 1 && career.lastChampLeague === career.clubId) g.unlockAch('league_champ');
    if (career.seasonDone && career.lastChampCup === career.clubId) g.unlockAch('cup_champ');
    if (career.seasonDone && career.seasonSummary?.promoted) g.unlockAch('promotion_champ');
    if (career.seasonDone && career.userDivision === 1 && career.lastChampLeague === career.clubId && career.lastChampCup === career.clubId) g.unlockAch('double_champ');
  };

  const unreadDecisions = career.inbox.filter((m) => m.kind === 'decision' && m.meta && !m.meta.resolved).length;
  const tabs = [
    ['office', `OFICINA${unreadDecisions ? ` (${unreadDecisions})` : ''}`],
    ['squad', 'PLANTILLA'],
    ['training', 'ENTRENAR'],
    ['market', `FICHAJES${career.pendingOffers.length ? ` (${career.pendingOffers.length})` : ''}`],
    ['academy', `CANTERA (${career.youth.length})`],
    ['comps', 'LIGA Y COPA'],
    ['finances', 'CLUB Y FINANZAS'],
  ];

  let bodyHtml = '';
  const acts = {
    tab: (t) => {
      stopLiveSimTimer(cs);
      cs.liveSim = null;
      cs.careerTab = t;
      cs.careerNotice = '';
      cs.careerConfirmReset = false;
      renderCareerHub(ui);
    },
    backMenu: () => {
      stopLiveSimTimer(cs);
      cs.liveSim = null;
      cs.careerNotice = '';
      cs.careerConfirmReset = false;
      ui.main();
    },
    askReset: () => { cs.careerConfirmReset = !cs.careerConfirmReset; renderCareerHub(ui); },
    confirmNew: () => {
      stopLiveSimTimer(cs);
      cs.liveSim = null;
      cs.careerConfirmReset = false;
      cs.careerNotice = '';
      g.save.data.career = null;
      g.save.save();
      renderCareerSetup(ui);
    },
  };

  // =========================================================================
  // TAB 1: OFICINA (CON BANQUILLO EN VIVO, DECISIONS Y SCOUTING RIVAL)
  // =========================================================================
  if (tab === 'office') {
    let mainCard = '';

    // Si hay una sesión de Banquillo en Vivo activa
    if (cs.liveSim) {
      const ls = cs.liveSim;
      const mentObj = MENTALITIES.find((m) => m.id === ls.mentality) || MENTALITIES[2];
      const pct = Math.round((ls.minute / ls.maxMin) * 100);
      const bx = Math.round(Math.max(10, Math.min(90, ls.ballZone || 50)) * 2.2);
      const by = Math.round(Math.max(14, Math.min(86, ls.ballLane || 50)) * 1.1);
      const momPct = Math.round(Math.max(-1, Math.min(1, ls.momentum || 0)) * 50 + 50);
      const startersOn = (ls.onPitchIds || []).map((id) => myClub.squad.find((p) => p.id === id)).filter(Boolean);
      const benchAvail = (ls.benchIds || []).map((id) => myClub.squad.find((p) => p.id === id)).filter(Boolean);
      const defaultOut = startersOn.filter((p) => p.pos !== 'GK').slice().sort((a, b) => a.ovr - b.ovr)[0] || startersOn[0];
      const pickOutId = cs.liveSubOutId && startersOn.some((p) => p.id === cs.liveSubOutId) ? cs.liveSubOutId : defaultOut?.id;

      mainCard = `
        <div class="cr-card cr-livesim">
          <div class="cr-card-top">
            <div class="cr-kicker">SIMULADOR VISUAL 2D FC IQ · ${esc(ls.fixture.label)}</div>
            <span class="cr-status-text">${ls.done ? 'FINALIZADO' : `${ls.minute}' / ${ls.maxMin}'`}</span>
          </div>
          <div class="cr-live-score">
            <b>${esc(ls.homeName)}</b>
            <strong>${ls.sa} - ${ls.sb}${ls.pen ? ` (${ls.pen[0]}-${ls.pen[1]} pen)` : ''}</strong>
            <b>${esc(ls.awayName)}</b>
          </div>
          <div class="cr-live-prog"><i style="width:${pct}%"></i></div>
          <div class="cr-pitch-2d">
            <svg class="cr-pitch-svg" viewBox="0 0 220 110" aria-label="Cancha táctica 2D">
              <rect x="2" y="2" width="216" height="106" rx="4" fill="#0d3528" stroke="rgba(222,239,236,0.35)" stroke-width="1.5"/>
              <line x1="110" y1="2" x2="110" y2="108" stroke="rgba(222,239,236,0.28)" stroke-width="1"/>
              <circle cx="110" cy="55" r="14" fill="none" stroke="rgba(222,239,236,0.28)" stroke-width="1"/>
              <rect x="2" y="24" width="26" height="62" fill="none" stroke="rgba(222,239,236,0.28)" stroke-width="1"/>
              <rect x="192" y="24" width="26" height="62" fill="none" stroke="rgba(222,239,236,0.28)" stroke-width="1"/>
              <rect x="2" y="38" width="10" height="34" fill="none" stroke="rgba(222,239,236,0.28)" stroke-width="1"/>
              <rect x="208" y="38" width="10" height="34" fill="none" stroke="rgba(222,239,236,0.28)" stroke-width="1"/>
              <circle cx="${bx}" cy="${by}" r="11" fill="rgba(83,223,192,0.18)"/>
              <circle cx="${bx}" cy="${by}" r="4.2" fill="#f7fffe" stroke="#0b1a24" stroke-width="1.2"/>
            </svg>
            <div class="cr-momentum-wrap">
              <span>MOMENTUM (${esc(ls.homeShort)} ${momPct}% · ${esc(ls.awayShort)} ${100 - momPct}%)</span>
              <div class="cr-momentum-bar"><i style="width:${momPct}%"></i></div>
            </div>
          </div>
          <div class="cr-kpi-row">
            <div><span>POSESIÓN</span><b>${ls.possH}% - ${100 - ls.possH}%</b></div>
            <div><span>REMATES</span><b>${ls.shotsH} - ${ls.shotsA}</b></div>
            <div><span>xG EST.</span><b>${ls.xgH.toFixed(2)} - ${ls.xgA.toFixed(2)}</b></div>
            <div><span>MENTALIDAD</span><b>${esc(mentObj.name)}</b></div>
          </div>
          ${!ls.done ? `
            <div class="cr-live-controls">
              <div class="cr-seg">
                ${MENTALITIES.map((m) => `<button class="chip${ls.mentality === m.id ? ' on' : ''}" data-act="liveMent" data-arg="${m.id}">${esc(m.name)}</button>`).join('')}
              </div>
              <div class="cr-seg">
                ${LIVE_INSTRUCTIONS.map((ins) => `<button class="chip${ls.instruction === ins.id ? ' on' : ''}" title="${esc(ins.desc)}" data-act="liveInstr" data-arg="${ins.id}">${esc(ins.name)}</button>`).join('')}
              </div>
              ${benchAvail.length && ls.liveSubsLeft > 0 ? `
                <div class="cr-live-subs">
                  <div class="cr-kicker">BANQUILLO (${ls.liveSubsLeft} CAMBIOS) · SALE:</div>
                  <div class="cr-seg">
                    ${startersOn.filter((p) => p.pos !== 'GK').slice(0, 6).map((p) => `<button class="chip${pickOutId === p.id ? ' on' : ''}" data-act="livePickOut" data-arg="${esc(p.id)}">${esc(p.short)} (${p.ovr})</button>`).join('')}
                  </div>
                  <div class="cr-kicker">ENTRA POR ${esc(startersOn.find((p) => p.id === pickOutId)?.short || '')}:</div>
                  <div class="cr-seg">
                    ${benchAvail.slice(0, 5).map((b) => `<button class="chip" data-act="liveMakeSub" data-arg="${esc(b.id)}">+ ${esc(b.short)} (${POS_LABEL[b.pos] || b.pos} ${b.ovr})</button>`).join('')}
                  </div>
                </div>
              ` : ''}
              <div class="cr-actions-row">
                <button class="btn" data-nav data-act="liveSpeed" data-arg="1">VELOCIDAD 1x</button>
                <button class="btn" data-nav data-act="liveSpeed" data-arg="4">VELOCIDAD 4x</button>
                <button class="btn go" data-nav data-act="liveFinish">SALTAR AL FINAL ▶</button>
              </div>
            </div>
          ` : `
            <div class="cr-actions-row">
              <button class="btn go big" data-nav data-default data-act="liveCommit">GUARDAR RESULTADO Y CONTINUAR ▶</button>
            </div>
          `}
          <div class="cr-live-feed">
            ${ls.events.slice(0, 12).map((ev) => `<div class="cr-ev ${esc(ev.kind)}"><b>${ev.min}'</b><span>${esc(ev.text)}</span></div>`).join('')}
          </div>
        </div>
      `;

      const ensureLiveTimer = (speed) => {
        stopLiveSimTimer(cs);
        if (ls.done) return;
        cs.liveSimSpeed = speed;
        cs.liveSimTimer = setInterval(() => {
          if (!cs.liveSim || cs.liveSim.done || ui.screen !== 'career-hub') {
            stopLiveSimTimer(cs);
            return;
          }
          stepLiveSimMinute(career, cs.liveSim, cs.liveSimSpeed === 4 ? 4 : 1);
          if (cs.liveSim.done) stopLiveSimTimer(cs);
          renderCareerHub(ui);
        }, 180);
      };
      if (!ls.done && !cs.liveSimTimer) ensureLiveTimer(cs.liveSimSpeed || 1);

      acts.liveMent = (m) => { ls.mentality = Number(m); renderCareerHub(ui); };
      acts.liveInstr = (id) => { setLiveInstruction(ls, id); renderCareerHub(ui); };
      acts.livePickOut = (id) => { cs.liveSubOutId = id; renderCareerHub(ui); };
      acts.liveMakeSub = (inId) => {
        const res = makeLiveSub(career, ls, pickOutId, inId);
        if (res.ok) g.audio.ui('ok');
        renderCareerHub(ui);
      };
      acts.liveSpeed = (spd) => { ensureLiveTimer(Number(spd) || 1); renderCareerHub(ui); };
      acts.liveFinish = () => {
        stopLiveSimTimer(cs);
        stepLiveSimMinute(career, ls, 140);
        renderCareerHub(ui);
      };
      acts.liveCommit = () => {
        stopLiveSimTimer(cs);
        const f = ls.fixture;
        const rep = commitLiveSimResult(career, ls);
        cs.liveSim = null;
        if (rep) {
          const uWon = (f.isHome && rep.sa > rep.sb) || (!f.isHome && rep.sb > rep.sa) || (rep.pen && ((f.isHome && rep.pen[0] > rep.pen[1]) || (!f.isHome && rep.pen[1] > rep.pen[0])));
          if (uWon) g.unlockAch('career_win');
          checkCareerMilestones();
          g.audio.ui('ok');
          saveAndRedraw(`Resultado final: ${rep.homeName} ${rep.sa}-${rep.sb} ${rep.awayName}${rep.pen ? ` (Pen ${rep.pen[0]}-${rep.pen[1]})` : ''}`);
        } else {
          renderCareerHub(ui);
        }
      };
    } else if (career.seasonDone && career.seasonSummary) {
      const sum = career.seasonSummary;
      const cupTitle = sum.cupName || (career.region === 'eu' ? 'Champions League' : 'Copa Libertadores');
      const headline = sum.wonLeague
        ? '¡CAMPEONES DE PRIMERA DIVISIÓN!'
        : sum.wonSecond
          ? '¡CAMPEONES Y ASCENSO A PRIMERA!'
          : sum.promoted
            ? '¡ASCENSO LOGRADO A PRIMERA DIVISIÓN!'
            : sum.wonCup
              ? `¡CAMPEONES DE ${cupTitle.toUpperCase()}!`
              : sum.relegated
                ? `DESCENSO A SEGUNDA DIVISIÓN (${sum.userRank}.º)`
                : `${sum.userRank}.º PUESTO EN ${sum.userDiv === 2 ? 'SEGUNDA' : 'PRIMERA'}`;
      const cupQual = sum.cupQualification;
      const qualTxt = cupQual?.qualified
        ? `✓ Clasificado a ${cupQual.cupName} (${cupQual.rank}.º)`
        : 'Sin copa internacional (requiere Top 3 en Primera)';

      mainCard = `
        <div class="cr-card cr-season-end">
          <div class="cr-kicker">CIERRE DE TEMPORADA ${sum.season} · ${sum.userDiv === 2 ? esc(career.secondLeagueName || 'SEGUNDA DIVISIÓN') : esc(career.leagueName || 'PRIMERA DIVISIÓN')}</div>
          <h2>${headline}</h2>
          <div class="cr-kpi-row">
            <div><span>POSICIÓN</span><b>${sum.userRank}.º (${sum.pts} PTS)</b></div>
            <div><span>CAMPEÓN 1.ª</span><b>${esc(sum.champLeagueName)}</b></div>
            <div><span>CAMPEÓN COPA</span><b>${esc(sum.champCupName)}</b></div>
            <div><span>PREMIO</span><b>+$${sum.prize.toFixed(1)}M</b></div>
          </div>
          <p class="mute sm">🏆 <b>Copa próxima temporada:</b> ${esc(qualTxt)}</p>
          ${(sum.promotedNames?.length || sum.relegatedNames?.length) ? `
            <p class="mute sm">
              ${sum.promotedNames?.length ? `⬆ <b>Ascienden:</b> ${esc(sum.promotedNames.join(', '))}` : ''}
              ${sum.promotedNames?.length && sum.relegatedNames?.length ? ' · ' : ''}
              ${sum.relegatedNames?.length ? `⬇ <b>Descienden:</b> ${esc(sum.relegatedNames.join(', '))}` : ''}
            </p>
          ` : ''}
          <p class="mute sm">Objetivo (${esc(career.expectation.label)}): <b>${sum.metGoal ? 'CUMPLIDO ✓' : 'NO CUMPLIDO'}</b></p>
          <p class="mute sm">⚽ <b>Balón de Oro:</b> ${esc(sum.ballonDor || '—')} · 👟 <b>Bota de Oro:</b> ${esc(sum.goldenBoot || '—')} · 🧤 <b>Mejor Arquero:</b> ${esc(sum.bestKeeper || '—')}</p>
          <div class="cr-actions-row">
            <button class="btn" data-nav data-act="openAwardsGala">🏆 VER GALA DE PREMIOS</button>
            <button class="btn go big" data-nav data-default data-act="nextSeason">COMENZAR TEMPORADA ${career.season + 1} EN ${esc(myClub.short)} ▶</button>
          </div>
          ${sum.jobOffers?.length ? `
            <div class="cr-subblock">
              <h4>OFERTAS DE OTROS CLUBES</h4>
              <div class="cr-offers-grid">
                ${sum.jobOffers.map((jo) => `
                  <div class="cr-mini-card">
                    <b>${esc(jo.name)}</b>
                    <span>${esc(jo.country)} · ${jo.ovr} MED</span>
                    <button class="btn" data-nav data-act="takeJob" data-arg="${esc(jo.clubId)}">DIRIGIR ESTE CLUB</button>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
      acts.openAwardsGala = () => {
        const bundle = sum.awards || computeClubCareerSeasonAwards(career);
        sum.awardsShown = true;
        g.save.save();
        g.audio.ui('ok');
        playSeasonAwardsCeremony(ui, bundle, {
          onDone: () => renderCareerHub(ui),
        });
      };
      if (!sum.awardsShown && sum.awards) {
        sum.awardsShown = true;
        g.save.save();
        setTimeout(() => {
          if (career.seasonDone && career.seasonSummary === sum) {
            playSeasonAwardsCeremony(ui, sum.awards, {
              onDone: () => renderCareerHub(ui),
            });
          }
        }, 60);
      }
      acts.nextSeason = () => {
        startNextSeason(career, null);
        saveAndRedraw(`¡Temporada ${career.season} iniciada con ${career.clubs[career.clubId].name}!`);
      };
      acts.takeJob = (cid) => {
        startNextSeason(career, cid);
        saveAndRedraw(`Firmaste con ${career.clubs[cid].name} para la Temporada ${career.season}.`);
      };
    } else if (info.userFixture) {
      const f = info.userFixture;
      const home = getTeam(f.homeId), away = getTeam(f.awayId);
      const hc = career.clubs[f.homeId], ac = career.clubs[f.awayId];
      const unavailable = myClub.squad.filter((p) => p.injured > 0 || p.suspended > 0);
      const preview = getMatchPreview(career, f);
      mainCard = `
        <div class="cr-card cr-next-match">
          <div class="cr-kicker">${esc(f.label)} · ${info.windowOpen ? 'MERCADO ABIERTO' : 'MERCADO CERRADO'}</div>
          <div class="cr-fixture-vs">
            <div class="cr-f-team">
              <img src="${crestURL(home, 140)}" alt="">
              <div><b>${esc(hc.name)}</b><span>${hc.ovr} MED · ${f.isHome ? 'LOCAL (TÚ)' : 'LOCAL'}</span></div>
            </div>
            <strong>VS</strong>
            <div class="cr-f-team away">
              <div><b>${esc(ac.name)}</b><span>${ac.ovr} MED · ${!f.isHome ? 'VISITANTE (TÚ)' : 'VISITANTE'}</span></div>
              <img src="${crestURL(away, 140)}" alt="">
            </div>
          </div>
          ${preview ? `
            <div class="cr-scout-rival">
              <span><b>INFORME RIVAL:</b> ${esc(preview.verdict)} · Esquema ${esc(preview.formation)} · Figura: ${esc(preview.star?.short || '—')} (${preview.star?.ovr || 0}) · Racha rival: ${preview.form.length ? preview.form.join(' ') : 'Sin partidos'}</span>
              ${preview.h2h.length ? `<em>Último cruce: ${preview.h2h[0].gf}-${preview.h2h[0].ga}</em>` : ''}
            </div>
          ` : ''}
          ${unavailable.length ? `<p class="cr-warn-line">Bajas: ${unavailable.map((p) => `${esc(p.short)} (${p.injured > 0 ? `Lesión ${p.injured}p` : 'Sancionado'})`).join(', ')}</p>` : '<p class="mute sm">Plantel disponible para el encuentro.</p>'}
          <div class="cr-actions-row">
            <button class="btn go big" data-nav data-default data-act="playMatch">JUGAR 3D ▶</button>
            <button class="btn" data-nav data-act="liveSim">BANQUILLO EN VIVO</button>
            <button class="btn" data-nav data-act="simMatch">SIMULAR RÁPIDO</button>
            <button class="btn" data-nav data-act="editTactics">TÁCTICA (${esc(career.tactics.formation)})</button>
            <button class="btn${career.matchBonusActive ? ' go' : ''}" data-nav data-act="matchBonus">${career.matchBonusActive ? 'PRIMA ACTIVA ✓ ($0.35M)' : 'DAR PRIMA ($0.35M · +1 FORMA)'}</button>
          </div>
        </div>
      `;
      acts.playMatch = () => {
        g.audio.ui('ok');
        const hData = careerTeamData(career, f.homeId);
        const aData = careerTeamData(career, f.awayId);
        const s = g.save.settings;
        const userSide = f.isHome ? 0 : 1;
        ui.render('loading', `<div class="loading"><div class="load-vs">
          <img src="${crestURL(home, 200)}" alt=""><b>VS</b><img src="${crestURL(away, 200)}" alt=""></div>
          <h2>${esc(hData.name)} — ${esc(aData.name)}</h2><p>${esc(f.label)} · Preparando el estadio…</p></div>`, {});
        setTimeout(() => {
          g.startMatch({
            home: hData,
            away: aData,
            homeTactics: f.isHome ? { ...career.tactics } : hData.style,
            awayTactics: !f.isHome ? { ...career.tactics } : aData.style,
            difficulty: career.difficulty || s.difficulty,
            halfMinutes: career.halfMinutes || s.halfMinutes,
            stadiumWeather: f.type === 'COPA' || f.type === 'SUPERCOPA' ? 'noche' : (s.stadiumWeather || 'soleado'),
            tiebreaker: f.tiebreaker || 'none',
            userSide,
            career: true,
          });
        }, 60);
      };
      acts.liveSim = () => {
        cs.liveSim = createLiveSimSession(career);
        cs.liveSimSpeed = 1;
        renderCareerHub(ui);
      };
      acts.matchBonus = () => {
        const res = toggleMatchBonus(career);
        saveAndRedraw(res.msg);
      };
      acts.simMatch = () => {
        const res = simulateUserMatch(career);
        if (res.ok && res.report) {
          const r = res.report;
          const uWon = (f.isHome && r.sa > r.sb) || (!f.isHome && r.sb > r.sa) || (r.pen && ((f.isHome && r.pen[0] > r.pen[1]) || (!f.isHome && r.pen[1] > r.pen[0])));
          if (uWon) g.unlockAch('career_win');
          checkCareerMilestones();
          saveAndRedraw(`Resultado simulado: ${r.homeName} ${r.sa}-${r.sb} ${r.awayName}${r.pen ? ` (Pen ${r.pen[0]}-${r.pen[1]})` : ''}`);
        }
      };
      acts.editTactics = () => {
        const teamObj = careerTeamData(career, career.clubId);
        ui.state.tactics = { ...career.tactics };
        ui.tactics(false, () => {
          renderCareerHub(ui);
        }, teamObj, (savedTac) => {
          career.tactics = { ...savedTac };
          g.save.save();
          renderCareerHub(ui);
        });
      };
    } else if (info.eliminatedCupWaiting) {
      mainCard = `
        <div class="cr-card">
          <div class="cr-kicker">${esc(info.label)}</div>
          <h2>SEMANA LIBRE DE COPA</h2>
          <p class="mute">Tu club no disputa esta ronda de Copa. Aprovecha para entrenar al equipo o avanzar la jornada.</p>
          <div class="cr-actions-row">
            <button class="btn go big" data-nav data-default data-act="skipCupDate">SIMULAR RONDA Y AVANZAR ▶</button>
          </div>
        </div>
      `;
      acts.skipCupDate = () => {
        advanceNonUserDate(career);
        saveAndRedraw('Se disputó la ronda de Copa y tu plantel recuperó energía.');
      };
    }

    const lastMatchHtml = career.lastMatchReport
      ? `<div class="cr-last-res"><span>ÚLTIMO PARTIDO · ${esc(career.lastMatchReport.label)}</span><b>${esc(career.lastMatchReport.homeName)} ${career.lastMatchReport.sa} - ${career.lastMatchReport.sb} ${esc(career.lastMatchReport.awayName)}</b>${career.lastMatchReport.mvp ? `<small>Figura: ${esc(career.lastMatchReport.mvp)}</small>` : ''}</div>`
      : '';

    bodyHtml = `
      <div class="cr-office-grid">
        <div class="cr-col-main">
          ${mainCard}
          <div class="cr-card cr-board-box">
            <div class="cr-kicker">SITUACIÓN DE LA TEMPORADA · FC IQ (${esc(tacFit.vision.name.toUpperCase())})</div>
            <div class="cr-kpi-row">
              <div><span>POSICIÓN</span><b>${myRank}.º · ${myRow.pts} PTS</b></div>
              <div><span>OBJETIVO</span><b>${esc(career.expectation.label)}</b></div>
              <div><span>QUÍMICA FC IQ</span><b>${chemistry}% (${tacFit.label})</b></div>
              <div><span>RACHA</span><b>${myRow.form.length ? myRow.form.join(' ') : '—'}</b></div>
            </div>
            ${lastMatchHtml}
          </div>
        </div>
        <div class="cr-col-side">
          <div class="cr-card cr-inbox">
            <div class="cr-kicker">OFICINA Y DECISIONES DEL DT (${career.inbox.length})</div>
            <div class="cr-scroll">
              ${career.inbox.slice(0, 14).map((m) => `
                <div class="cr-msg ${esc(m.kind)}">
                  <div class="cr-msg-head"><b>${esc(m.title)}</b><span>T${m.season} · F${m.dateIdx}</span></div>
                  <p>${esc(m.body)}</p>
                  ${m.kind === 'decision' && m.meta ? (!m.meta.resolved ? `
                    <div class="cr-dec-btns">
                      ${m.meta.choices.map((ch, ci) => `<button class="btn" data-act="decide" data-arg="${esc(m.id)}:${ci}">${esc(ch.label)}</button>`).join('')}
                    </div>
                  ` : `<div class="cr-dec-done">✓ ${esc(m.meta.effectText || m.meta.chosen)}</div>`) : ''}
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    acts.decide = (arg) => {
      const [mid, ci] = String(arg || '').split(':');
      const res = resolveDecision(career, mid, Number(ci));
      if (res.ok) g.audio.ui('ok');
      saveAndRedraw(res.msg);
    };
  }

  // =========================================================================
  // TAB 2: PLANTILLA Y CESIONES
  // =========================================================================
  if (tab === 'squad') {
    const sqFilter = cs.squadFilter || 'ALL';
    const sqSort = cs.squadSort || 'ovr';
    const rawSquad = myClub.squad.slice();
    const filtered = rawSquad.filter((p) => {
      if (sqFilter === 'GK') return p.pos === 'GK';
      if (sqFilter === 'DEF') return ['CB', 'LB', 'RB', 'LWB', 'RWB'].includes(p.pos);
      if (sqFilter === 'MID') return ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(p.pos);
      if (sqFilter === 'ATT') return ['LW', 'RW', 'ST'].includes(p.pos);
      return true;
    });
    filtered.sort((a, b) => {
      if (sqSort === 'fit') return b.fitness - a.fitness;
      if (sqSort === 'goals') return b.stats.goals - a.stats.goals || b.ovr - a.ovr;
      if (sqSort === 'age') return a.age - b.age;
      return b.ovr - a.ovr;
    });

    const selId = cs.careerPlayerId && filtered.some((p) => p.id === cs.careerPlayerId) ? cs.careerPlayerId : filtered[0]?.id;
    const selP = filtered.find((p) => p.id === selId) || filtered[0];
    const capId = career.tactics.captainId;
    const windowOpen = isTransferWindowOpen(career);
    const selRoles = selP ? getRolesForPos(selP.pos) : [];
    const selRoleObj = selRoles.find((r) => r.id === selP?.roleFocus) || selRoles[0];
    const selRoleFits = selP && tacFit.vision.preferred.includes(selP.roleFocus || selRoleObj?.id);

    bodyHtml = `
      <div class="cr-iq-bar cr-card">
        <div class="cr-card-top">
          <div>
            <div class="cr-kicker">VISIÓN TÁCTICA FC IQ · ACOPLAMIENTO ${tacFit.pct}% (${tacFit.label})</div>
            <p class="mute sm">${esc(tacFit.vision.desc)} (${tacFit.matching}/${tacFit.total} roles afines en núcleo)</p>
          </div>
          <div class="cr-seg">
            ${TACTICAL_VISIONS.map((v) => `<button class="chip${career.tacticalVision === v.id ? ' on' : ''}" data-act="setVision" data-arg="${esc(v.id)}">${esc(v.name)}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="cr-split-layout">
        <div class="cr-card cr-table-card">
          <div class="cr-card-top">
            <div class="cr-kicker">PLANTILLA (${myClub.squad.length}/26) · CEDIDOS FUERA: ${career.loansOut.length}</div>
            <button class="btn" data-nav data-act="goTactics">PIZARRA TÁCTICA</button>
          </div>
          <div class="cr-filters">
            <div class="cr-seg">
              ${[['ALL', 'TODOS'], ['GK', 'POR'], ['DEF', 'DEF'], ['MID', 'MED'], ['ATT', 'DEL']].map(([id, lb]) => `<button class="chip${sqFilter === id ? ' on' : ''}" data-act="sqFilter" data-arg="${id}">${lb}</button>`).join('')}
            </div>
            <div class="cr-seg">
              ${[['ovr', 'ORDEN: MEDIA'], ['fit', 'ENERGÍA'], ['goals', 'GOLES'], ['age', 'EDAD']].map(([id, lb]) => `<button class="chip${sqSort === id ? ' on' : ''}" data-act="sqSort" data-arg="${id}">${lb}</button>`).join('')}
            </div>
          </div>
          <div class="cr-scroll-tall">
            <table class="cr-table">
              <thead><tr><th>#</th><th>JUGADOR</th><th>POS</th><th>EDAD</th><th>MED/POT</th><th>FORMA</th><th>ENERGÍA</th><th>CONTR.</th><th>ESTADO</th></tr></thead>
              <tbody>
                ${filtered.map((p) => {
                  const fit = Math.round(p.fitness * 100);
                  const isCap = capId === p.id;
                  const formIcon = p.form >= 2 ? '▲▲' : p.form === 1 ? '▲' : p.form <= -1 ? '▼' : '—';
                  const stLbl = p.injured > 0 ? `LES (${p.injured})` : p.suspended > 0 ? `SANC (${p.suspended})` : p.onLoanFrom ? 'CEDIDO' : p.listed ? 'VENTA' : p.yellowAcc >= 2 ? '2/3🟨' : p.yellowAcc === 1 ? '1/3🟨' : p.lineupPref === 'starter' ? 'TIT' : p.lineupPref === 'bench' ? 'BANC' : 'OK';
                  return `<tr class="cr-row-pick${p.id === selP?.id ? ' on' : ''}" data-nav data-act="pickPlayer" data-arg="${esc(p.id)}">
                    <td>${p.number}</td>
                    <td><b>${esc(p.name)}</b>${isCap ? ' ©' : ''}</td>
                    <td>${POS_LABEL[p.pos] || p.pos}</td>
                    <td>${p.age}</td>
                    <td><b>${p.ovr}</b> / ${p.pot}</td>
                    <td class="${p.form > 0 ? 'txt-ok' : p.form < 0 ? 'txt-bad' : ''}">${formIcon}</td>
                    <td class="${fit < 70 ? 'txt-bad' : 'txt-ok'}">${fit}%</td>
                    <td>${p.onLoanFrom ? 'Prést.' : `${p.contract}a`}</td>
                    <td>${stLbl}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          ${career.loansOut.length ? `
            <div class="cr-subblock">
              <h4>JUGADORES CEDIDOS EN OTROS CLUBES</h4>
              <div class="cr-stars-line">${career.loansOut.map((lo) => `${esc(lo.player.name)} (${lo.player.ovr}) → ${esc(lo.toClubShort)}`).join(' · ')}</div>
            </div>
          ` : ''}
        </div>

        ${selP ? `
          <div class="cr-card cr-detail-card">
            <div class="cr-kicker">#${selP.number} · ${POS_LABEL[selP.pos] || selP.pos} · ${selP.age} AÑOS · MORAL ${selP.morale}%</div>
            <h2>${esc(selP.name)}${capId === selP.id ? ' ©' : ''}</h2>
            <div class="cr-kpi-row">
              <div><span>MEDIA</span><b>${selP.ovr}</b></div>
              <div><span>POTENCIAL</span><b>${selP.pot}</b></div>
              <div><span>VALOR / CLÁUS.</span><b>$${selP.value.toFixed(1)}M / $${(selP.clause || selP.value * 1.2).toFixed(1)}M</b></div>
              <div><span>TEMP.</span><b>${selP.stats.goals}G · ${selP.stats.assists}A · ${selP.stats.passesOk || 0}P</b></div>
            </div>
            <div class="cr-attrs-grid">
              ${ATTR_KEYS.map((k) => `<div><span>${ATTR_LABELS[k]}</span><b>${selP.attrs[k]}</b></div>`).join('')}
            </div>
            <div class="cr-player-actions">
              <div class="row" data-nav data-adj="role">
                <span class="row-l">ROL FC IQ ${selRoleFits ? '✓' : ''}</span>
                <span class="row-v"><button class="arrow sm" data-act="role" data-arg="-1">◀</button><b>${esc(selRoleObj?.name || 'Estándar')}</b><button class="arrow sm" data-act="role" data-arg="1">▶</button></span>
              </div>
              <div class="row" data-nav data-adj="pref">
                <span class="row-l">ROL EN ONCE</span>
                <span class="row-v"><button class="arrow sm" data-act="pref">◀</button><b>${selP.lineupPref === 'starter' ? 'TITULAR FIJO' : selP.lineupPref === 'bench' ? 'DESCANSO / BANC.' : 'AUTOMÁTICO'}</b><button class="arrow sm" data-act="pref">▶</button></span>
              </div>
              <div class="row" data-nav data-adj="plan">
                <span class="row-l">DESARROLLO</span>
                <span class="row-v"><button class="arrow sm" data-act="plan" data-arg="-1">◀</button><b>${(DEV_PLANS.find((d) => d.id === selP.devPlan) || DEV_PLANS[0]).name}</b><button class="arrow sm" data-act="plan" data-arg="1">▶</button></span>
              </div>
              <div class="row" data-nav data-adj="dorsal">
                <span class="row-l">DORSAL</span>
                <span class="row-v"><button class="arrow sm" data-act="dorsal" data-arg="-1">◀</button><b>#${selP.number}</b><button class="arrow sm" data-act="dorsal" data-arg="1">▶</button></span>
              </div>
              <div class="cr-actions-row">
                <button class="btn go" data-nav data-act="renew" ${selP.onLoanFrom ? 'disabled' : ''}>RENOVAR +2 AÑOS</button>
                <button class="btn" data-nav data-act="makeCap">${capId === selP.id ? 'CAPITÁN ✓' : 'NOMBRAR CAPITÁN'}</button>
                <button class="btn" data-nav data-act="list" ${selP.onLoanFrom ? 'disabled' : ''}>${selP.listed ? 'QUITAR DE VENTA' : 'PONER TRANSFERIBLE'}</button>
                ${selP.listed && windowOpen ? `<button class="btn go" data-nav data-act="sellNow">VENTA RÁPIDA (~$${(selP.value * 0.88).toFixed(1)}M)</button>` : ''}
                ${selP.age <= 24 && !selP.onLoanFrom && windowOpen ? `<button class="btn" data-nav data-act="loanOut">CEDER 1 TEMP.</button>` : ''}
              </div>
            </div>
          </div>
        ` : ''}
      </div>
    `;

    acts.sqFilter = (f) => { cs.squadFilter = f; renderCareerHub(ui); };
    acts.sqSort = (s) => { cs.squadSort = s; renderCareerHub(ui); };
    acts.pickPlayer = (id) => { cs.careerPlayerId = id; renderCareerHub(ui); };
    acts.goTactics = () => {
      const teamObj = careerTeamData(career, career.clubId);
      ui.state.tactics = { ...career.tactics };
      ui.tactics(false, () => renderCareerHub(ui), teamObj, (savedTac) => {
        career.tactics = { ...savedTac };
        g.save.save();
        renderCareerHub(ui);
      });
    };
    acts.pref = () => {
      const next = cycleLineupPref(career, selP.id);
      saveAndRedraw(`Rol de ${selP.short}: ${next === 'starter' ? 'Titular fijo' : next === 'bench' ? 'En banquillo' : 'Automático'}.`);
    };
    acts.makeCap = () => {
      const res = setClubCaptain(career, selP.id);
      saveAndRedraw(res.msg);
    };
    acts.setVision = (vid) => {
      const res = setTacticalVision(career, vid);
      if (res.ok) g.audio.ui('ok');
      saveAndRedraw(res.msg);
    };
    acts.role = (d) => {
      if (!selP || !selRoles.length) return;
      const i = Math.max(0, selRoles.findIndex((r) => r.id === selP.roleFocus));
      const next = selRoles[(i + (Number(d) || 1) + selRoles.length) % selRoles.length];
      setPlayerRole(career, selP.id, next.id);
      saveAndRedraw(`Rol FC IQ de ${selP.short}: ${next.name}.`);
    };
    acts.plan = (d) => {
      const i = Math.max(0, DEV_PLANS.findIndex((x) => x.id === selP.devPlan));
      const next = DEV_PLANS[(i + (Number(d) || 1) + DEV_PLANS.length) % DEV_PLANS.length];
      setPlayerPlan(career, selP.id, next.id);
      saveAndRedraw(`Plan de desarrollo de ${selP.short}: ${next.name}.`);
    };
    acts.dorsal = (d) => {
      const used = new Set(myClub.squad.filter((x) => x.id !== selP.id).map((x) => x.number));
      let n = selP.number;
      const step = Number(d) < 0 ? -1 : 1;
      for (let t = 0; t < 99; t++) {
        n = ((n - 1 + step + 99) % 99) + 1;
        if (!used.has(n)) break;
      }
      setPlayerNumber(career, selP.id, n);
      saveAndRedraw(`Dorsal #${n} asignado a ${selP.short}.`);
    };
    acts.renew = () => {
      const res = renewContract(career, selP.id, 2);
      saveAndRedraw(res.msg);
    };
    acts.list = () => {
      const on = togglePlayerListed(career, selP.id);
      saveAndRedraw(on ? `${selP.short} fue declarado transferible.` : `${selP.short} ya no está en la lista de traspasos.`);
    };
    acts.sellNow = () => {
      const res = sellListedPlayerNow(career, selP.id);
      if (res.ok) g.audio.ui('ok');
      saveAndRedraw(res.msg);
    };
    acts.loanOut = () => {
      const res = sendPlayerOnLoan(career, selP.id);
      if (res.ok) g.audio.ui('ok');
      saveAndRedraw(res.msg);
    };
  }

  // =========================================================================
  // TAB 3: ENTRENAMIENTO
  // =========================================================================
  if (tab === 'training') {
    const rep = career.lastTrainingReport;
    const avgFit = Math.round((myClub.squad.reduce((s, p) => s + p.fitness, 0) / Math.max(1, myClub.squad.length)) * 100);
    const tired = myClub.squad.filter((p) => p.fitness < 0.72).length;
    const injured = myClub.squad.filter((p) => p.injured > 0).length;

    bodyHtml = `
      <div class="cr-card">
        <div class="cr-card-top">
          <div>
            <div class="cr-kicker">CENTRO DE ENTRENAMIENTO NV.${career.facilities.training}/3 · ENTRENADOR NV.${career.staff.coach}/3 · PREP. FÍSICO NV.${career.staff.fitness}/3</div>
            <h2>${career.trainedThisWeek ? 'SESIÓN SEMANAL COMPLETADA' : 'ELIGE LA SESIÓN DE ESTA FECHA'}</h2>
          </div>
          <span class="cr-status-text">ENERGÍA MEDIA ${avgFit}% · CANSADOS ${tired} · LESIONADOS ${injured}</span>
        </div>
        <div class="cr-train-grid">
          ${TRAINING_FOCUSES.map((f) => `
            <div class="cr-mini-card">
              <b>${esc(f.name)}</b>
              <p class="mute sm">${esc(f.desc)}</p>
              <button class="btn go" data-nav data-act="train" data-arg="${esc(f.id)}" ${career.trainedThisWeek || career.seasonDone ? 'disabled' : ''}>ENTRENAR</button>
            </div>
          `).join('')}
        </div>
        ${rep ? `
          <div class="cr-subblock">
            <h4>ÚLTIMO INFORME (${esc(rep.focusName)})</h4>
            <p class="sm">${rep.count > 0 ? `${rep.count} jugadores progresaron en sus atributos:` : 'Plantel recuperado y listo para competir.'}
            ${rep.highlights.map((h) => `${esc(h.short)} (+1 ${ATTR_LABELS[h.attr] || h.attr}${h.ovrUp ? ` · SUBIÓ A ${h.ovr} MED` : ''})`).join(' · ')}</p>
          </div>
        ` : ''}
      </div>
    `;
    acts.train = (focusId) => {
      const res = runTraining(career, focusId);
      if (res.ok) g.audio.ui('ok');
      saveAndRedraw(res.ok ? `Sesión completada: ${res.report.count} mejoras registradas.` : res.msg);
    };
  }

  // =========================================================================
  // TAB 4: MERCADO DE FICHAJES Y CESIONES
  // =========================================================================
  if (tab === 'market') {
    const mPos = cs.marketPos || 'ALL';
    const mMode = cs.marketMode || 'all';
    const mSearch = cs.marketSearch || '';
    const windowOpen = isTransferWindowOpen(career);
    const items = getMarketPlayers(career, { pos: mPos, mode: mMode, search: mSearch });
    const selT = items.find((x) => x.player.id === cs.marketPlayerId) || items[0] || null;
    const swapCandidates = myClub.squad.filter((p) => !p.onLoanFrom && (p.pos !== 'GK' || myClub.squad.filter((k) => k.pos === 'GK').length > 1));
    const swapId = cs.marketSwapId || swapCandidates[swapCandidates.length - 1]?.id || '';
    const scoutDisc = 1 - ((career.staff.chiefScout || 1) - 1) * 0.2;
    const dirDisc = 1 - ((career.staff.director || 1) - 1) * 0.06;

    bodyHtml = `
      <div class="cr-market-top cr-card">
        <div class="cr-market-bar">
          <div>
            <div class="cr-kicker">${windowOpen ? 'VENTANA ABIERTA' : 'VENTANA CERRADA (SOLO OJEO)'} · PRESUPUESTO $${career.budget.toFixed(1)}M · DESC. DIRECTOR ${Math.round((1 - dirDisc) * 100)}%</div>
          </div>
          <div class="cr-actions-row">
            ${SCOUT_MISSIONS.map((sc) => {
              const cost = (sc.cost * scoutDisc).toFixed(2);
              return `<button class="btn" data-nav data-act="scout" data-arg="${esc(sc.id)}">${esc(sc.name)} ($${cost}M)</button>`;
            }).join('')}
          </div>
        </div>
        ${career.pendingOffers.length ? `
          <div class="cr-subblock">
            <h4>OFERTAS RECIBIDAS POR TUS JUGADORES</h4>
            <div class="cr-offers-grid">
              ${career.pendingOffers.map((of) => `
                <div class="cr-mini-card">
                  <b>${esc(of.playerName)} (${of.ovr} MED)</b>
                  <span>Oferta de ${esc(of.buyerName)}: <b>$${of.amount.toFixed(1)}M</b></span>
                  <div class="cr-actions-row">
                    <button class="btn go" data-nav data-act="accOffer" data-arg="${esc(of.id)}">VENDER</button>
                    ${!of.countered ? `<button class="btn" data-nav data-act="cntOffer" data-arg="${esc(of.id)}">PEDIR +14%</button>` : ''}
                    <button class="btn" data-nav data-act="rejOffer" data-arg="${esc(of.id)}">RECHAZAR</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      <div class="cr-split-layout">
        <div class="cr-card cr-table-card">
          <div class="cr-filters">
            <div class="cr-seg">
              ${['ALL', 'GK', 'DEF', 'MID', 'ATT'].map((pos) => `<button class="chip${mPos === pos ? ' on' : ''}" data-act="mPos" data-arg="${pos}">${pos === 'ALL' ? 'TODOS' : pos === 'GK' ? 'POR' : pos === 'DEF' ? 'DEF' : pos === 'MID' ? 'MED' : 'DEL'}</button>`).join('')}
            </div>
            <div class="cr-seg">
              ${[['all', 'TODOS'], ['affordable', 'ASEQUIBLES'], ['loanable', 'CEDIBLES'], ['free', 'LIBRES'], ['scouted', `OJEADOS (${career.scoutedIds.length})`], ['shortlist', `PRESELECCIÓN (${career.shortlist.length})`], ['expiring', 'FIN CONTRATO']].map(([id, lb]) => `<button class="chip${mMode === id ? ' on' : ''}" data-act="mMode" data-arg="${id}">${lb}</button>`).join('')}
            </div>
            <input class="cr-search" data-input="mSearch" type="text" placeholder="Buscar nombre o club…" value="${esc(mSearch)}">
          </div>
          <div class="cr-scroll-tall">
            <table class="cr-table">
              <thead><tr><th>JUGADOR</th><th>CLUB</th><th>POS</th><th>EDAD</th><th>MED/POT</th><th>CONTR.</th><th>VALOR</th></tr></thead>
              <tbody>
                ${items.length ? items.map(({ player: p, clubName }) => {
                  const starred = career.shortlist.includes(p.id);
                  return `<tr class="cr-row-pick${selT && selT.player.id === p.id ? ' on' : ''}" data-nav data-act="pickMkt" data-arg="${esc(p.id)}">
                    <td><b>${starred ? '★ ' : ''}${esc(p.name)}</b></td>
                    <td>${esc(clubName)}</td>
                    <td>${POS_LABEL[p.pos] || p.pos}</td>
                    <td>${p.age}</td>
                    <td><b>${p.ovr}</b> / ${p.pot}</td>
                    <td>${p.clubId ? `${p.contract}a` : 'Libre'}</td>
                    <td>${p.clubId ? `$${p.value.toFixed(1)}M` : 'Prima'}</td>
                  </tr>`;
                }).join('') : '<tr><td colspan="7" class="mute">No se encontraron futbolistas con ese filtro.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>

        ${selT ? (() => {
          const tp = selT.player;
          const isFree = !tp.clubId;
          const starred = career.shortlist.includes(tp.id);
          const counter = cs.marketCounter && cs.marketCounter.id === tp.id ? cs.marketCounter.price : null;
          const swapP = swapCandidates.find((x) => x.id === swapId);
          const contractMult = tp.contract <= 1 ? 0.85 : 1.0;
          const fairEst = (tp.value * (tp.ovr >= 83 ? 1.15 : 1.05) * dirDisc * contractMult).toFixed(1);
          const clauseEst = ((tp.clause || tp.value * 1.22) * dirDisc).toFixed(1);
          const loanEst = Math.max(0.2, Math.min(2.2, tp.value * 0.16)).toFixed(1);
          const tpFit = tacFit.vision.preferred.includes(tp.roleFocus);
          return `
          <div class="cr-card cr-detail-card">
            <div class="cr-card-top">
              <div class="cr-kicker">${esc(selT.clubName)} · ${POS_LABEL[tp.pos] || tp.pos} · ${tp.age} AÑOS · ${tpFit ? 'AFÍN FC IQ ✓' : 'ROL ALTERNATIVO'}</div>
              <button class="chip${starred ? ' on' : ''}" data-act="star" data-arg="${esc(tp.id)}">${starred ? '★ EN PRESELECCIÓN' : '☆ SEGUIR'}</button>
            </div>
            <h2>${esc(tp.name)}</h2>
            <div class="cr-kpi-row">
              <div><span>MEDIA</span><b>${tp.ovr}</b></div>
              <div><span>POTENCIAL</span><b>${tp.pot}</b></div>
              <div><span>VALOR / CLÁUS.</span><b>$${tp.value.toFixed(1)}M / $${(tp.clause || tp.value * 1.2).toFixed(1)}M</b></div>
              <div><span>SALARIO</span><b>$${tp.wage}K/s</b></div>
            </div>
            <div class="cr-attrs-grid">
              ${ATTR_KEYS.map((k) => `<div><span>${ATTR_LABELS[k]}</span><b>${tp.attrs[k]}</b></div>`).join('')}
            </div>
            <div class="cr-player-actions">
              ${isFree ? `
                <button class="btn go" data-nav data-act="buy" data-arg="free" ${!windowOpen ? 'disabled' : ''}>FICHAR LIBRE (PRIMA $${Math.max(0.1, tp.value * 0.18 * dirDisc).toFixed(1)}M)</button>
              ` : `
                <div class="cr-actions-row">
                  <button class="btn go" data-nav data-act="buy" data-arg="fair" ${!windowOpen ? 'disabled' : ''}>OFERTA ESTÁNDAR (~$${fairEst}M)</button>
                  <button class="btn" data-nav data-act="buy" data-arg="bargain" ${!windowOpen ? 'disabled' : ''}>REGATEAR ($${(tp.value * 0.88 * dirDisc * contractMult).toFixed(1)}M)</button>
                  <button class="btn" data-nav data-act="buy" data-arg="release" ${!windowOpen ? 'disabled' : ''}>CLÁUSULA ($${clauseEst}M)</button>
                  <button class="btn" data-nav data-act="loanIn" ${!windowOpen ? 'disabled' : ''}>PEDIR CESIÓN ($${loanEst}M)</button>
                </div>
                ${swapCandidates.length ? `
                  <div class="row" data-nav data-adj="cycSwap">
                    <span class="row-l">INTERCAMBIO</span>
                    <span class="row-v"><button class="arrow sm" data-act="cycSwap" data-arg="-1">◀</button><b>${swapP ? `${esc(swapP.short)} (${swapP.ovr})` : '—'}</b><button class="arrow sm" data-act="cycSwap" data-arg="1">▶</button></span>
                  </div>
                  <button class="btn" data-nav data-act="buy" data-arg="swap" ${!windowOpen ? 'disabled' : ''}>OFRECER JUGADOR + EFECTIVO</button>
                ` : ''}
                ${counter ? `<button class="btn go" data-nav data-act="buy" data-arg="counter">ACEPTAR CONTRAOFERTA ($${counter.toFixed(1)}M)</button>` : ''}
              `}
            </div>
          </div>`;
        })() : '<div class="cr-card"><p class="mute">Selecciona un jugador del listado.</p></div>'}
      </div>
    `;

    acts.scout = (mid) => {
      const res = runTransferScout(career, mid);
      saveAndRedraw(res.msg);
    };
    acts.star = (pid) => {
      const on = toggleShortlist(career, pid);
      saveAndRedraw(on ? 'Jugador añadido a tu lista de seguimiento.' : 'Jugador quitado de seguimiento.');
    };
    acts.accOffer = (oid) => {
      const res = respondIncomingOffer(career, oid, true);
      saveAndRedraw(res.msg);
    };
    acts.cntOffer = (oid) => {
      const res = counterIncomingOffer(career, oid);
      saveAndRedraw(res.msg);
    };
    acts.rejOffer = (oid) => {
      const res = respondIncomingOffer(career, oid, false);
      saveAndRedraw(res.msg);
    };
    acts.mPos = (p) => { cs.marketPos = p; renderCareerHub(ui); };
    acts.mMode = (m) => { cs.marketMode = m; renderCareerHub(ui); };
    acts.mSearch = (val) => {
      cs.marketSearch = val;
      renderCareerHub(ui);
      const inp = ui.root.querySelector('.cr-search');
      if (inp) { inp.focus(); inp.setSelectionRange(val.length, val.length); }
    };
    acts.pickMkt = (id) => { cs.marketPlayerId = id; cs.marketCounter = null; renderCareerHub(ui); };
    acts.cycSwap = (d) => {
      if (!swapCandidates.length) return;
      const cur = Math.max(0, swapCandidates.findIndex((x) => x.id === swapId));
      cs.marketSwapId = swapCandidates[(cur + Number(d) + swapCandidates.length) % swapCandidates.length].id;
      renderCareerHub(ui);
    };
    acts.loanIn = () => {
      if (!selT) return;
      const res = loanPlayerIn(career, selT.player.id);
      if (res.status === 'accepted') {
        checkCareerMilestones(res.player);
        g.audio.ui('ok');
      }
      saveAndRedraw(res.message);
    };
    acts.buy = (mode) => {
      if (!selT) return;
      const res = attemptTransfer(career, selT.player.id, mode, mode === 'swap' ? swapId : null);
      if (res.status === 'accepted') {
        cs.marketCounter = null;
        checkCareerMilestones(res.player);
        g.audio.ui('ok');
      } else if (res.status === 'counter') {
        cs.marketCounter = { id: selT.player.id, price: res.counterPrice };
      }
      saveAndRedraw(res.message);
    };
  }

  // =========================================================================
  // TAB 5: ACADEMIA JUVENIL
  // =========================================================================
  if (tab === 'academy') {
    const scoutDiscount = 1 - ((career.staff.chiefScout || 1) - 1) * 0.2;
    const scoutCost = (0.45 * scoutDiscount).toFixed(2);
    const tournDone = career.youthTournKey === `${career.season}-${career.dateIdx}`;
    bodyHtml = `
      <div class="cr-card">
        <div class="cr-card-top">
          <div>
            <div class="cr-kicker">ACADEMIA DE JUVENILES · NIVEL ${career.facilities.academy}/3 · JEFE DE OJEADORES NV.${career.staff.chiefScout}/3</div>
            <h2>PROMESAS DEL CLUB (${career.youth.length}/6)</h2>
          </div>
          <div class="cr-actions-row">
            <button class="btn" data-nav data-act="youthTourn" ${tournDone || !career.youth.length || career.seasonDone ? 'disabled' : ''}>${tournDone ? 'COPA SUB-18 JUGADA ✓' : 'COPA JUVENIL SUB-18'}</button>
            <button class="btn go" data-nav data-act="scoutYouth">BUSCAR PROMESA SUB-18 ($${scoutCost}M)</button>
          </div>
        </div>
        <div class="cr-youth-grid">
          ${career.youth.length ? career.youth.map((y) => `
            <div class="cr-mini-card">
              <div class="cr-kicker">${POS_LABEL[y.pos] || y.pos} · ${y.age} AÑOS</div>
              <b>${esc(y.name)}</b>
              <div class="cr-kpi-row">
                <div><span>MEDIA</span><b>${y.ovr}</b></div>
                <div><span>POTENCIAL</span><b>${y.pot}</b></div>
                <div><span>VALOR</span><b>$${y.value.toFixed(1)}M</b></div>
              </div>
              <div class="cr-stars-line">Rit ${y.attrs.ritmo} · Tir ${y.attrs.tiro} · Pas ${y.attrs.pase} · Def ${y.attrs.defensa}</div>
              <div class="cr-actions-row">
                <button class="btn" data-nav data-act="trainY" data-arg="${esc(y.id)}">ENTRENAR ($0.15M)</button>
                <button class="btn go" data-nav data-act="promoteY" data-arg="${esc(y.id)}">SUBIR AL 1.º EQUIPO</button>
                <button class="btn" data-nav data-act="dropY" data-arg="${esc(y.id)}">DESCARTAR</button>
              </div>
            </div>
          `).join('') : '<p class="mute">No tienes juveniles en la academia. Envía ojeadores para captar nuevos talentos.</p>'}
        </div>
      </div>
    `;
    acts.youthTourn = () => {
      const res = runYouthTournament(career);
      if (res.ok) g.audio.ui('ok');
      saveAndRedraw(res.msg);
    };
    acts.scoutYouth = () => {
      const res = runYouthScout(career);
      saveAndRedraw(res.msg);
    };
    acts.trainY = (yid) => {
      const res = trainYouthPlayer(career, yid);
      saveAndRedraw(res.msg);
    };
    acts.promoteY = (yid) => {
      const res = promoteYouthPlayer(career, yid);
      if (res.ok) {
        g.unlockAch('youth_debut');
        g.audio.ui('ok');
      }
      saveAndRedraw(res.msg);
    };
    acts.dropY = (yid) => {
      releaseYouthPlayer(career, yid);
      saveAndRedraw('Juvenil liberado de la academia.');
    };
  }

  // =========================================================================
  // TAB 6: COMPETICIONES, JORNADAS Y XI IDEAL
  // =========================================================================
  if (tab === 'comps') {
    const leaders = getScorersLeaderboard(career);
    const viewDiv = cs.careerDivView || career.userDivision || 1;
    const roundView = cs.careerRoundView ?? 0;
    let compHtml = '';

    const region = career.region || getTeamRegion(career.clubId);
    const topCupLabel = region === 'eu' ? 'CHAMPIONS' : 'LIBERTADORES';
    const subCupLabel = region === 'eu' ? 'EUROPA LEAGUE' : 'SUDAMERICANA';
    const lg1Label = career.leagueName || 'PRIMERA DIVISIÓN';
    const lg2Label = career.secondLeagueName || 'SEGUNDA DIVISIÓN';
    const cupTabTitle = (career.cup?.name || career.cupName || (region === 'eu' ? 'CHAMPIONS / UEL' : 'LIBERTADORES / SUD')).toUpperCase();

    if (subTab === 'table') {
      const tbl1 = sortedStandings(career, 1);
      const tbl2 = sortedStandings(career, 2);
      const tblRows = viewDiv === 2 ? tbl2 : tbl1;
      const swapCount = Math.min(2, Math.max(1, Math.floor(Math.min(tbl1.length, tbl2.length) / 3)));
      const n = tblRows.length;
      compHtml = `
        <div class="cr-seg" style="margin-bottom:0.5em">
          <button class="chip${viewDiv === 1 ? ' on' : ''}" data-act="divView" data-arg="1">${esc(lg1Label.toUpperCase())} (1.ª)</button>
          <button class="chip${viewDiv === 2 ? ' on' : ''}" data-act="divView" data-arg="2">${esc(lg2Label.toUpperCase())} (2.ª)</button>
        </div>
        <p class="mute sm" style="margin:0 0 6px">${viewDiv === 1
          ? `1.º–2.º ${topCupLabel} · 3.º ${subCupLabel} · Últimos ${swapCount} descienden a ${esc(lg2Label)}.`
          : `Top ${swapCount} ascienden a ${esc(lg1Label)}. Segunda División no juega copas internacionales.`}</p>
        <table class="cr-table lg-table">
          <thead><tr><th>POS</th><th>CLUB</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>GF</th><th>GC</th><th>DG</th><th>PTS</th><th>FORMA</th><th>ZONA</th></tr></thead>
          <tbody>
            ${tblRows.map((r, i) => {
              const pos = i + 1;
              let zone = '—', zoneCls = '';
              if (viewDiv === 1) {
                if (pos <= 2) { zone = topCupLabel; zoneCls = 'lg-zone-top_cup'; }
                else if (pos === 3) { zone = subCupLabel; zoneCls = 'lg-zone-sub_cup'; }
                else if (n >= 5 && pos > n - swapCount) { zone = 'DESCENSO'; zoneCls = 'lg-zone-relegation'; }
              } else if (pos <= swapCount) {
                zone = pos === 1 ? 'CAMPEÓN / ASC.' : 'ASCENSO';
                zoneCls = 'lg-zone-promotion';
              }
              return `<tr class="${r.id === career.clubId ? 'mine-row ' : ''}${zoneCls}">
                <td><b>${pos}</b></td>
                <td><img class="cr-tbl-crest" src="${crestURL(getTeam(r.id), 48)}" alt=""> <b>${esc(r.club.name)}</b></td>
                <td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td>
                <td>${r.gf}</td><td>${r.ga}</td><td>${r.dg >= 0 ? '+' + r.dg : r.dg}</td>
                <td><b>${r.pts}</b></td>
                <td>${r.form.join(' ') || '—'}</td>
                <td>${zoneCls ? `<span class="lg-pill ${zoneCls}">${zone}</span>` : zone}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      `;
    } else if (subTab === 'rounds') {
      const activeRounds = viewDiv === 2 ? career.secondLeagueRounds : career.leagueRounds;
      const totalR = Math.max(1, (activeRounds || []).length);
      const safeRound = Math.min(roundView, totalR - 1);
      const fxList = getRoundFixtures(career, viewDiv, safeRound);
      compHtml = `
        <div class="cr-filters" style="margin-bottom:0.6em">
          <div class="cr-seg">
            <button class="chip${viewDiv === 1 ? ' on' : ''}" data-act="divView" data-arg="1">PRIMERA</button>
            <button class="chip${viewDiv === 2 ? ' on' : ''}" data-act="divView" data-arg="2">SEGUNDA</button>
          </div>
          <div class="cr-seg">
            ${Array.from({ length: totalR }, (_, ri) => `<button class="chip${safeRound === ri ? ' on' : ''}" data-act="rndView" data-arg="${ri}">F${ri + 1}</button>`).join('')}
          </div>
        </div>
        <div class="cr-rounds-grid">
          ${fxList.map((m) => `
            <div class="cr-mini-card${m.a === career.clubId || m.b === career.clubId ? ' active' : ''}">
              <div class="cr-fixture-mini">
                <span>${esc(m.home.short)}</span>
                <b>${m.played ? `${m.sa} - ${m.sb}` : 'vs'}</b>
                <span>${esc(m.away.short)}</span>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    } else if (subTab === 'cup') {
      const roundNames = ['CUARTOS DE FINAL', 'SEMIFINALES', 'FINAL'];
      if (!career.cup || !career.cup.rounds) {
        compHtml = `
          <div class="cr-mini-card" style="padding:18px;text-align:center">
            <h3 style="margin:0 0 8px">NO CLASIFICADO A COPAS INTERNACIONALES</h3>
            <p class="mute sm" style="margin:0">
              ${career.userDivision === 2
                ? `Los clubes de Segunda División (${esc(lg2Label)}) no disputan copas internacionales. Termina en el Top 2 para ascender a ${esc(lg1Label)}.`
                : `Termina entre los <b>3 primeros</b> de ${esc(lg1Label)} para clasificar a ${topCupLabel} (1.º–2.º) o ${subCupLabel} (3.º) ante rivales de ${region === 'eu' ? 'Europa' : 'Sudamérica'}.`}
            </p>
          </div>
        `;
      } else {
        compHtml = `
          <p class="mute sm" style="margin:0 0 8px">🏆 <b>${esc(career.cup.name || cupTabTitle)}</b> · Rivales internacionales exclusivamente de <b>${region === 'eu' ? 'Europa' : 'Sudamérica'}</b> (1.ª División).</p>
          <div class="bracket-grid">
            ${career.cup.rounds.map((r, ri) => `
              <div class="br-col">
                <h3>${roundNames[ri]}</h3>
                ${r.map((m) => {
                  const ta = m.a ? career.clubs[m.a] : null;
                  const tb = m.b ? career.clubs[m.b] : null;
                  const row = (c, sc, isWin) => `<div class="br-team${c?.id === career.clubId ? ' user' : ''}${isWin ? ' win' : ''}">
                    ${c ? `<img src="${crestURL(getTeam(c.id), 48)}" alt=""><span>${esc(c.short)}</span>` : '<span class="mute">Por definir</span>'}
                    <b>${sc !== null ? sc : '-'}</b></div>`;
                  return `<div class="br-match">${row(ta, m.sa, m.winner && m.winner === m.a)}${row(tb, m.sb, m.winner && m.winner === m.b)}${m.pen ? `<em class="br-pen">Pen: ${m.pen[0]}-${m.pen[1]}</em>` : ''}</div>`;
                }).join('')}
              </div>
            `).join('')}
          </div>
        `;
      }
    } else if (subTab === 'leaders') {
      const xi = getSeasonBestXI(career);
      const renderXiLine = (label, arr) => `<div class="cr-xi-row"><span>${label}</span><div>${arr.map((x) => `<b>${esc(x.player.short)} (${esc(x.club.short)} · ${x.player.ovr})</b>`).join(' · ')}</div></div>`;
      compHtml = `
        <div class="cr-leaders-grid">
          <div>
            <h4>MÁXIMOS GOLEADORES</h4>
            ${leaders.goals.length ? leaders.goals.map((x, i) => `<div class="hist-row"><b>${i + 1}. ${esc(x.player.name)} (${esc(x.club.short)})</b><span>${x.player.stats.goals} GOLES</span></div>`).join('') : '<p class="mute sm">Sin goles registrados todavía.</p>'}
          </div>
          <div>
            <h4>MÁXIMOS ASISTENTES</h4>
            ${leaders.assists.length ? leaders.assists.map((x, i) => `<div class="hist-row"><b>${i + 1}. ${esc(x.player.name)} (${esc(x.club.short)})</b><span>${x.player.stats.assists} ASIST.</span></div>`).join('') : '<p class="mute sm">Sin asistencias registradas todavía.</p>'}
          </div>
          <div>
            <h4>PARTICIPACIONES (G+A)</h4>
            ${(leaders.contributions || []).length ? leaders.contributions.map((x, i) => `<div class="hist-row"><b>${i + 1}. ${esc(x.player.name)} (${esc(x.club.short)})</b><span>${(x.player.stats.goals || 0) + (x.player.stats.assists || 0)} (${x.player.stats.goals || 0}G+${x.player.stats.assists || 0}A)</span></div>`).join('') : '<p class="mute sm">Sin participaciones todavía.</p>'}
          </div>
          <div>
            <h4>ARCO EN CERO + ATAJADAS (PORTEROS)</h4>
            ${leaders.keepers.map((x, i) => `<div class="hist-row"><b>${i + 1}. ${esc(x.player.name)} (${esc(x.club.short)})</b><span>${x.player.stats.cleanSheets || 0} V0 · ${x.player.stats.saves || 0} AT</span></div>`).join('')}
          </div>
        </div>
        <div class="cr-subblock">
          <h4>EQUIPO IDEAL DE LA TEMPORADA</h4>
          <div class="cr-xi-box">
            ${renderXiLine('DEL', xi.att)}
            ${renderXiLine('MED', xi.mid)}
            ${renderXiLine('DEF', xi.def)}
            ${renderXiLine('POR', xi.gk)}
          </div>
        </div>
      `;
    } else {
      compHtml = `
        <div class="cr-scroll-tall">
          ${career.dates.map((d, di) => {
            let matchTxt = '—';
            if (d.type === 'LIGA') {
              const rounds = career.userDivision === 2 ? career.secondLeagueRounds : career.leagueRounds;
              const fx = (rounds[d.round] || []).find((m) => m.a === career.clubId || m.b === career.clubId);
              if (fx) matchTxt = `${career.clubs[fx.a].short} ${fx.played ? `${fx.sa}-${fx.sb}` : 'vs'} ${career.clubs[fx.b].short}`;
              else matchTxt = 'Fecha libre';
            } else if (d.type === 'COPA') {
              const fx = (career.cup?.rounds?.[d.round] || []).find((m) => m.a === career.clubId || m.b === career.clubId);
              matchTxt = fx ? `${career.clubs[fx.a].short} ${fx.sa !== null ? `${fx.sa}-${fx.sb}` : 'vs'} ${career.clubs[fx.b].short}` : 'Eliminado';
            } else if (d.type === 'SUPERCOPA') {
              matchTxt = `${career.clubs[d.a].short} ${d.sa !== null ? `${d.sa}-${d.sb}` : 'vs'} ${career.clubs[d.b].short}`;
            }
            return `<div class="hist-row${di === career.dateIdx ? ' on' : ''}"><b>${di + 1}. ${esc(d.label)}</b><span>${esc(matchTxt)}</span></div>`;
          }).join('')}
        </div>
      `;
    }

    bodyHtml = `
      <div class="cr-card">
        <div class="cr-seg">
          <button class="chip${subTab === 'table' ? ' on' : ''}" data-act="compTab" data-arg="table">TABLAS DE LIGA</button>
          <button class="chip${subTab === 'rounds' ? ' on' : ''}" data-act="compTab" data-arg="rounds">JORNADAS</button>
          <button class="chip${subTab === 'cup' ? ' on' : ''}" data-act="compTab" data-arg="cup">${esc(cupTabTitle)}</button>
          <button class="chip${subTab === 'leaders' ? ' on' : ''}" data-act="compTab" data-arg="leaders">LÍDERES Y XI IDEAL</button>
          <button class="chip${subTab === 'cal' ? ' on' : ''}" data-act="compTab" data-arg="cal">CALENDARIO</button>
        </div>
        ${compHtml}
      </div>
    `;
    acts.compTab = (st) => { cs.careerCompTab = st; renderCareerHub(ui); };
    acts.divView = (dv) => { cs.careerDivView = Number(dv); renderCareerHub(ui); };
    acts.rndView = (rv) => { cs.careerRoundView = Number(rv); renderCareerHub(ui); };
  }

  // =========================================================================
  // TAB 7: CLUB, CUERPO TÉCNICO, FINANZAS Y LEGADO
  // =========================================================================
  if (tab === 'finances') {
    const canPickSponsor = career.sponsorChosenSeason !== career.season && career.dateIdx <= 1;
    const winRate = career.careerStats.played ? Math.round((career.careerStats.won / career.careerStats.played) * 100) : 0;

    bodyHtml = `
      <div class="cr-fin-grid">
        <section class="cr-card">
          <div class="cr-kicker">CUERPO TÉCNICO DEL CLUB</div>
          <div class="cr-train-grid">
            ${STAFF_DEFS.map((st) => {
              const lvl = career.staff[st.id] || 1;
              const cost = Math.round(st.baseCost * lvl * 10) / 10;
              return `<div class="cr-mini-card">
                <div class="cr-kicker">${esc(st.titles[lvl - 1]).toUpperCase()} (NV.${lvl}/3)</div>
                <b>${esc(st.name)}</b>
                <p class="mute sm">${esc(st.desc)}</p>
                <button class="btn go" data-nav data-act="hireStaff" data-arg="${esc(st.id)}" ${lvl >= 3 ? 'disabled' : ''}>${lvl >= 3 ? 'NIVEL MÁXIMO' : `CONTRATAR NV.${lvl + 1} ($${cost.toFixed(1)}M)`}</button>
              </div>`;
            }).join('')}
          </div>

          <div class="cr-subblock">
            <h4>INSTALACIONES DEL CLUB</h4>
            <div class="cr-train-grid">
              ${FACILITY_DEFS.map((f) => {
                const lvl = career.facilities[f.id] || 1;
                const cost = Math.round(f.baseCost * lvl * 10) / 10;
                return `<div class="cr-mini-card">
                  <div class="cr-kicker">NIVEL ${lvl} / 3</div>
                  <b>${esc(f.name)}</b>
                  <p class="mute sm">${esc(f.desc)}</p>
                  <button class="btn go" data-nav data-act="upgrade" data-arg="${esc(f.id)}" ${lvl >= 3 ? 'disabled' : ''}>${lvl >= 3 ? 'NIVEL MÁXIMO' : `MEJORAR ($${cost.toFixed(1)}M)`}</button>
                </div>`;
              }).join('')}
            </div>
          </div>

          <div class="cr-subblock">
            <h4>PATROCINADOR OFICIAL (TEMPORADA ${career.season})</h4>
            <div class="cr-train-grid">
              ${SPONSORS.map((sp) => {
                const active = career.sponsorId === sp.id;
                return `<div class="cr-mini-card${active ? ' active' : ''}">
                  <b>${esc(sp.name)}${active ? ' · ACTIVO' : ''}</b>
                  <p class="mute sm">${esc(sp.desc)}</p>
                  ${canPickSponsor && !active ? `<button class="btn" data-nav data-act="pickSponsor" data-arg="${esc(sp.id)}">ELEGIR PATROCINADOR</button>` : ''}
                </div>`;
              }).join('')}
            </div>
          </div>
        </section>

        <section class="cr-card">
          <div class="cr-kicker">LEGADO DEL DT, PRESTIGIO Y FINANZAS</div>
          <div class="cr-kpi-row">
            <div><span>PARTIDOS</span><b>${career.careerStats.played} (${winRate}% V)</b></div>
            <div><span>PRESTIGIO DT</span><b>${prestige} / 5.0 ★</b></div>
            <div><span>QUÍMICA</span><b>${chemistry}% FC IQ</b></div>
            <div><span>TÍTULOS</span><b>${career.careerStats.titles}</b></div>
          </div>
          <h4>RADAR DE BANQUILLOS (SEGÚN TU PRESTIGIO)</h4>
          <div class="cr-prestige">
            ${getAvailableJobs(career).map((j) => `
              <div class="hist-row"><b>${esc(j.name)} (${j.division === 1 ? '1.ª' : '2.ª'} Div)</b><span>${j.ovr} MED · Interés activo</span></div>
            `).join('') || '<p class="mute sm">Suma victorias para atraer clubes mayores al cierre de temporada.</p>'}
          </div>
          <h4>ÚLTIMOS MOVIMIENTOS</h4>
          <div class="cr-scroll">
            ${career.ledger.length ? career.ledger.slice(0, 10).map((l) => `
              <div class="hist-row"><b>${esc(l.label)}</b><span class="${l.amount >= 0 ? 'txt-ok' : 'txt-bad'}">${l.amount >= 0 ? '+' : ''}$${l.amount.toFixed(2)}M</span></div>
            `).join('') : '<p class="mute sm">Sin movimientos registrados aún.</p>'}
          </div>
          <h4>TROFEOS Y TEMPORADAS</h4>
          <div class="cr-scroll">
            ${career.trophies.map((tr) => `<div class="trophy"><b>🏆 ${esc(tr.name)}</b><span>Temp. ${tr.season} · ${esc(tr.club)}</span></div>`).join('')}
            ${career.history.map((h) => `<div class="hist-row"><b>Temp. ${h.season} · ${esc(h.clubName)} (${h.rank}.º ${h.division === 2 ? '2ª' : '1ª'})</b><span>${h.pts} pts · Goleador: ${esc(h.topScorer)}</span></div>`).join('')}
            ${!career.trophies.length && !career.history.length ? '<p class="mute sm">Completa temporadas y gana campeonatos para llenar la vitrina.</p>' : ''}
          </div>
        </section>
      </div>
    `;
    acts.hireStaff = (sid) => {
      const res = hireStaff(career, sid);
      if (res.ok) g.audio.ui('ok');
      saveAndRedraw(res.msg);
    };
    acts.upgrade = (fid) => {
      const res = upgradeFacility(career, fid);
      if (res.ok) g.audio.ui('ok');
      saveAndRedraw(res.msg);
    };
    acts.pickSponsor = (sid) => {
      const res = selectSponsor(career, sid);
      saveAndRedraw(res.msg);
    };
  }

  ui.render('career-hub', `
    <header class="cr-header">
      <div class="cr-club-id">
        <img src="${crestURL(baseTeam, 128)}" alt="">
        <div>
          <span class="eyebrow">TEMP. ${career.season} · ${career.userDivision === 2 ? '2.ª DIV' : '1.ª DIV'} · ${esc(info.label)} · DT ${esc(career.managerName)}</span>
          <h1>${esc(myClub.name)}</h1>
        </div>
      </div>
      <div class="cr-top-metrics">
        <div><span>MEDIA</span><b>${myClub.ovr}</b></div>
        <div><span>QUÍMICA FC IQ</span><b>${chemistry}%</b></div>
        <div><span>PRESTIGIO</span><b>${prestige}★</b></div>
        <div><span>LIGA</span><b>${myRank}.º</b></div>
        <div><span>PRESUPUESTO</span><b>$${career.budget.toFixed(1)}M</b></div>
        <div><span>SALARIOS</span><b>$${wageBill}/${career.wageCap}K</b></div>
        <div><span>CONFIANZA</span><b>${career.boardConfidence}%</b></div>
      </div>
      <div class="cr-top-btns">
        <button class="btn" data-act="backMenu">MENÚ</button>
        ${confirmReset
          ? '<button class="btn go" data-act="confirmNew">CONFIRMAR REINICIO</button><button class="btn" data-act="askReset">CANCELAR</button>'
          : '<button class="btn" data-act="askReset">NUEVA CARRERA</button>'}
      </div>
    </header>

    <nav class="cr-tabs">
      ${tabs.map(([id, label]) => `<button class="cr-tab${tab === id ? ' on' : ''}" data-act="tab" data-arg="${id}">${label}</button>`).join('')}
    </nav>

    ${notice ? `<div class="mp-notice">${esc(notice)}</div>` : ''}
    <div class="cr-body">${bodyHtml}</div>
  `, acts, () => { stopLiveSimTimer(cs); cs.liveSim = null; ui.main(); }, true);
}
