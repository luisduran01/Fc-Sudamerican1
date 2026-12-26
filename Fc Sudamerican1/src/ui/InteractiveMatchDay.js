// Módulo InteractiveMatchDay: dos modos jugables adicionales al partido 3D completo:
// 1. "Momentos Clave": ataques, penales, faltas y minutos finales con decisiones reales.
// 2. "Simulación Interactiva": pizarra en tiempo real minuto a minuto con intervenciones en vivo.

import { getTeam } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';
import { commitInteractiveMatchResult } from '../career/CareerLoop.js';
import { getMatchdayStatus, buildSubstituteScoreline } from '../career/CareerSave.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Modo 1: Jugar Momentos Clave (ataques, faltas, penales y minuto 89). */
export function openKeyMomentsMatch(ui, career, fx, onDone) {
  const p = career.player;
  const club = getTeam(career.clubId);
  const opp = getTeam(fx.opponentId);
  const callup = getMatchdayStatus(career, fx);
  const isSub = callup.code === 'suplente';
  const entryMinute = isSub ? (callup.entryMinute || 65) : 0;
  const subObj = isSub ? callup.subObjective : null;
  const initScore = isSub ? buildSubstituteScoreline(career, fx, entryMinute) : { scoreFor: 0, scoreAgainst: Math.random() < 0.48 ? 1 : 0 };

  const allMoments = [
    {
      min: "18'",
      title: 'CONTRAGOLPE EN BANDA',
      text: `Recibes con espacio frente al lateral de ${opp?.short || 'rival'}. ¿Qué jugada ejecutas?`,
      opts: [
        { id: 'dribble', lbl: 'Encarar y regatear hacia dentro', stat: 'regate' },
        { id: 'pass', lbl: 'Filtrar pase al compañero libre', stat: 'pase' },
        { id: 'shot', lbl: 'Recortar y disparar al palo lejano', stat: 'tiro' },
      ],
    },
    {
      min: "41'",
      title: 'TIRO LIBRE AL BORDE DEL ÁREA',
      text: 'Falta peligrosa a 22 metros. El estadio entero contiene la respiración.',
      opts: [
        { id: 'curve', lbl: 'Buscar la escuadra con rosca', stat: 'tiro' },
        { id: 'power', lbl: 'Disparo potente al palo del arquero', stat: 'fuerza' },
        { id: 'cross', lbl: 'Centro medido al segundo palo', stat: 'pase' },
      ],
    },
    {
      min: "64'",
      title: '¡PENAL A FAVOR!',
      text: `El árbitro señala el punto penal ante ${opp?.name || 'el rival'}. Tú tomas el balón.`,
      isPenalty: true,
      opts: [
        { id: 'pen_l', lbl: '⬅ Ajustar a la izquierda', stat: 'tiro' },
        { id: 'pen_c', lbl: '⬆ Picar al centro', stat: 'control' },
        { id: 'pen_r', lbl: '➡ Fuerte a la derecha', stat: 'tiro' },
      ],
    },
    {
      min: "88'",
      title: 'MINUTO FINAL DECISIVO',
      text: 'Última pelota del partido dentro del área rival. ¡Todo o nada!',
      opts: [
        { id: 'shot', lbl: 'Remate de primera al ángulo', stat: 'tiro' },
        { id: 'pass', lbl: 'Dejarla servida al 9', stat: 'pase' },
        { id: 'dribble', lbl: 'Amagar al arquero y definir', stat: 'regate' },
      ],
    },
  ];
  const moments = isSub
    ? [
        {
          min: `${entryMinute + 3}'`,
          title: 'PRIMERA PELOTA DESDE EL BANCO',
          text: `Acabas de ingresar fresco ante una defensa cansada de ${opp?.short || 'rival'}.`,
          opts: [
            { id: 'dribble', lbl: 'Arrancar en velocidad y encarar', stat: 'regate' },
            { id: 'pass', lbl: 'Asistir al espacio al delantero', stat: 'pase' },
            { id: 'shot', lbl: 'Probar de media distancia', stat: 'tiro' },
          ],
        },
        {
          min: `${Math.min(82, entryMinute + 12)}'`,
          title: '¡OCASIÓN CLARA EN EL ÁREA!',
          text: 'Un rebote queda suelto frente a ti. El DT espera tu impacto inmediato.',
          opts: [
            { id: 'shot', lbl: 'Definir al segundo palo', stat: 'tiro' },
            { id: 'pass', lbl: 'Pase de la muerte al compañero', stat: 'pase' },
            { id: 'dribble', lbl: 'Recorte corto y remate cruzado', stat: 'regate' },
          ],
        },
        allMoments[3],
      ]
    : allMoments;

  let idx = 0;
  let scoreFor = initScore.scoreFor;
  let scoreAgainst = initScore.scoreAgainst;
  let goals = 0;
  let assists = 0;
  let passes = isSub ? 2 : 6;
  let dribbles = isSub ? 0 : 1;
  let missedPenalty = false;
  let lastLog = isSub
    ? `🟡 Entras desde el banco al min ${entryMinute}' (${scoreFor}-${scoreAgainst}) · Objetivo: ${subObj?.label || 'Marca o asiste'}`
    : `Inicio del partido ante ${opp?.name || 'rival'}.`;

  const liveRating = () => clamp(6.0 + goals * 0.95 + assists * 0.65 + dribbles * 0.14 + passes * 0.04 + (scoreFor > scoreAgainst ? 0.5 : -0.2), 5.0, 10.0).toFixed(1);

  const render = () => {
    const m = moments[idx];
    if (!m) {
      const committed = commitInteractiveMatchResult(career, fx, {
        scoreFor, scoreAgainst, goals, assists, passes, dribbles, missedPenalty, simulated: false,
        matchStatus: isSub ? 'suplente' : 'titular',
        entryMinute,
        subObjective: subObj,
      });
      onDone(committed);
      return;
    }

    ui.render('pc-match-moments', `
      <div class="mg-wrap">
        <div class="mg-head">
          <span>${isSub ? `🟡 SUPLENTE (${entryMinute}')` : '⚡ MOMENTOS CLAVE'} · ${esc(club?.short)} ${scoreFor} - ${scoreAgainst} ${esc(opp?.short)}</span>
          <b>${m.min} · ★${liveRating()}</b>
        </div>
        ${isSub && subObj ? `<div class="pc-match-objective" style="margin-bottom:8px">🎯 <b>${esc(subObj.label)}</b></div>` : ''}
        <div class="pc-mini-stats">
          <span>GOLES <b>${goals}</b></span>
          <span>ASIST. <b>${assists}</b></span>
          <span>PASES <b>${passes}</b></span>
          <span>REGATES <b>${dribbles}</b></span>
        </div>
        <p class="mg-msg">${esc(lastLog)}</p>
        <div class="km-card">
          <span class="eco-badge eu">${m.min} · ${esc(m.title)}</span>
          <p>${esc(m.text)}</p>
        </div>
        <div class="mg-actions km-opts">
          ${m.opts.map((o) => `<button class="btn go" data-act="play" data-arg="${o.id}">${o.lbl}</button>`).join('')}
        </div>
      </div>
    `, {
      play: (optId) => {
        const opt = m.opts.find((x) => x.id === optId) || m.opts[0];
        const attrVal = p.attrs?.[opt.stat] ?? 74;
        const skillChance = clamp(0.42 + (attrVal - 68) * 0.015, 0.34, 0.86);
        const hit = Math.random() < skillChance;
        passes += 3 + Math.floor(Math.random() * 3);

        if (m.isPenalty) {
          if (hit) { scoreFor += 1; goals += 1; lastLog = `¡GOOOOL de penal! (${m.min})`; }
          else { missedPenalty = true; lastLog = `¡Atajó el arquero tu penal! (${m.min})`; }
        } else if (opt.id === 'pass' || opt.id === 'cross') {
          if (hit) { scoreFor += 1; assists += 1; lastLog = `¡ASISTENCIA BRILLANTE! Gol de ${club?.short} (${m.min})`; }
          else { lastLog = `Despejó la defensa tras tu buen intento (${m.min}).`; }
        } else if (opt.id === 'dribble') {
          dribbles += hit ? 2 : 1;
          if (hit && Math.random() < 0.65) { scoreFor += 1; goals += 1; lastLog = `¡Regate mágico y GOLAZO! (${m.min})`; }
          else if (hit) { lastLog = `¡Dejaste sentado al defensor! Gran acción individual (${m.min}).`; }
          else { lastLog = `Te cerraron justo antes del área (${m.min}).`; }
        } else {
          if (hit) { scoreFor += 1; goals += 1; lastLog = `¡GOLAZO espectacular de ${p.short}! (${m.min})`; }
          else { lastLog = `¡Se fue rosando el poste! Cerca del gol (${m.min}).`; }
        }

        // Ocasión rival puntual
        if (Math.random() < 0.28) {
          scoreAgainst += 1;
          lastLog += ` · Contraataque de ${opp?.short}: gol en contra.`;
        }
        idx += 1;
        ui.game.audio?.ui?.('ok');
        render();
      },
    }, () => {
      const committed = commitInteractiveMatchResult(career, fx, {
        scoreFor, scoreAgainst, goals, assists, passes, dribbles, missedPenalty, simulated: false,
        matchStatus: isSub ? 'suplente' : 'titular',
        entryMinute,
        subObjective: subObj,
      });
      onDone(committed);
    });
  };
  render();
}

/** Modo 2: Simulación Interactiva en tiempo real (pizarra minuto a minuto con intervenciones). */
export function openInteractiveSimMatch(ui, career, fx, onDone) {
  const p = career.player;
  const club = getTeam(career.clubId);
  const opp = getTeam(fx.opponentId);
  const callup = getMatchdayStatus(career, fx);
  const isSub = callup.code === 'suplente';
  const entryMinute = isSub ? (callup.entryMinute || 65) : 0;
  const subObj = isSub ? callup.subObjective : null;
  const initScore = isSub ? buildSubstituteScoreline(career, fx, entryMinute) : { scoreFor: 0, scoreAgainst: 0 };

  let minute = entryMinute;
  let scoreFor = initScore.scoreFor;
  let scoreAgainst = initScore.scoreAgainst;
  let goals = 0;
  let assists = 0;
  let passes = isSub ? 1 : 4;
  let dribbles = 0;
  let attitude = 'equilibrado'; // equilibrado | ofensivo | pressing
  const log = isSub
    ? [`${entryMinute}' · 🟡 Ingresas desde el banco (${scoreFor}-${scoreAgainst}) · Objetivo: ${subObj?.label || 'Marca o asiste'}`]
    : [`0' · Pitazo inicial: ${club?.name} vs ${opp?.name}`];
  let timer = null;

  const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
  const liveRating = () => clamp(6.0 + goals * 0.95 + assists * 0.65 + dribbles * 0.14 + passes * 0.04 + (scoreFor > scoreAgainst ? 0.45 : scoreFor < scoreAgainst ? -0.25 : 0.1), 5.0, 10.0).toFixed(1);

  const finalize = () => {
    stop();
    const committed = commitInteractiveMatchResult(career, fx, {
      scoreFor, scoreAgainst, goals, assists, passes, dribbles, simulated: true,
      matchStatus: isSub ? 'suplente' : 'titular',
      entryMinute,
      subObjective: subObj,
    });
    onDone(committed);
  };

  const stepMinute = (boost = false) => {
    if (minute >= 90) { finalize(); return; }
    minute = Math.min(90, minute + (isSub ? 4 : 6));
    passes += 2 + Math.floor(Math.random() * 2);
    const attMod = attitude === 'ofensivo' ? 0.07 : attitude === 'pressing' ? 0.04 : 0;
    const defRisk = attitude === 'ofensivo' ? 0.05 : 0;
    const myChance = 0.15 + attMod + (boost ? 0.24 : 0) + ((club?.ovr || 78) - (opp?.ovr || 78)) * 0.008;

    if (Math.random() < myChance) {
      if (Math.random() < 0.56) {
        scoreFor += 1; goals += 1;
        log.unshift(`${minute}' · ⚽ ¡GOOOOL de ${p.short}!`);
      } else {
        scoreFor += 1; assists += 1;
        log.unshift(`${minute}' · 🎯 ¡Asistencia de ${p.short} para el gol!`);
      }
    } else if (boost) {
      dribbles += 1;
      log.unshift(`${minute}' · ✨ Gran desborde de ${p.short}, suma en la calificación.`);
    } else if (Math.random() < 0.13 + defRisk) {
      scoreAgainst += 1;
      log.unshift(`${minute}' · ❌ Gol de ${opp?.short || 'rival'}.`);
    }
    if (log.length > 7) log.length = 7;
    if (minute >= 90) { finalize(); return; }
    render();
  };

  const render = () => {
    ui.render('pc-match-sim', `
      <div class="mg-wrap">
        <div class="mg-head">
          <span>${isSub ? `🟡 SUPLENTE (${entryMinute}')` : '📺 SIMULACIÓN EN VIVO'} · ${esc(club?.short)} ${scoreFor} - ${scoreAgainst} ${esc(opp?.short)}</span>
          <b>${minute}' · ★${liveRating()}</b>
        </div>
        ${isSub && subObj ? `<div class="pc-match-objective" style="margin-bottom:8px">🎯 <b>${esc(subObj.label)}</b></div>` : ''}
        <div class="pc-drill-track"><div class="pc-drill-sweet" style="left:0;width:${(minute / 90) * 100}%"></div></div>
        <div class="pc-mini-stats">
          <span>GOLES <b>${goals}</b></span>
          <span>ASIST. <b>${assists}</b></span>
          <span>PASES <b>${passes}</b></span>
          <span>REGATES <b>${dribbles}</b></span>
          <span>ACTITUD <b>${attitude.toUpperCase()}</b></span>
        </div>
        <div class="sim-log">
          ${log.map((l) => `<p>${esc(l)}</p>`).join('')}
        </div>
        <div class="mg-actions">
          <button class="btn go" data-act="askBall">⚡ PEDIR EL BALÓN</button>
          <button class="btn" data-act="setAtt" data-arg="ofensivo">ATACAR</button>
          <button class="btn" data-act="setAtt" data-arg="pressing">PRESIONAR</button>
          <button class="btn" data-act="finishNow">IR AL FINAL ▶</button>
        </div>
      </div>
    `, {
      askBall: () => { ui.game.audio?.ui?.('ok'); stepMinute(true); },
      setAtt: (a) => { attitude = a; log.unshift(`${minute}' · Cambio táctico: ${a.toUpperCase()}.`); render(); },
      finishNow: () => {
        while (minute < 90) {
          minute = Math.min(90, minute + 10);
          passes += 2;
          if (Math.random() < 0.16) { scoreFor += 1; if (Math.random() < 0.5) goals += 1; else assists += 1; }
          if (Math.random() < 0.14) scoreAgainst += 1;
        }
        finalize();
      },
    }, () => finalize());
  };

  render();
  timer = setInterval(() => stepMinute(false), 1200);
}
