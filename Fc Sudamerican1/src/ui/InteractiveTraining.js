// Módulo InteractiveTraining: minijuegos cortos, activos y jugables para cada sesión
// de entrenamiento dinámica del Modo Carrera (escalados por nivel/OVR del jugador).

import { TRAINING_DRILLS, getDrillVariant, applyTrainingResult } from '../career/ProgressionSystem.js';
import { savePlayerCareer, getDailyTrainingState, consumeTrainingSlot } from '../career/CareerSave.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Abre el minijuego interactivo correspondiente (con variante de dificultad dinámica) y devuelve el resultado vía `onFinish(res)`. */
export function openTrainingMinigame(ui, career, drillId, onFinish) {
  const daily = getDailyTrainingState(career);
  if (!daily.canTrain) {
    onFinish({
      blocked: true,
      drillName: 'Entrenamiento diario',
      grade: 'LÍMITE',
      message: daily.injured
        ? 'Estás lesionado y no puedes entrenar hoy.'
        : `Límite diario alcanzado (${daily.used}/${daily.max}). Pasa al siguiente día para seguir entrenando.`,
    });
    return;
  }
  const baseDrill = TRAINING_DRILLS.find((d) => d.id === drillId) || TRAINING_DRILLS[0];
  const drill = getDrillVariant(baseDrill, career.player);
  const total = Math.max(1, drill.rounds || baseDrill.baseRounds || 6);
  const intervalMs = Math.max(580, drill.intervalMs || baseDrill.baseIntervalMs || 1200);
  const tierTag = drill.tier >= 2 ? ` · ${drill.tierLabel}` : '';
  let timer = null;
  const clearT = () => {
    if (timer) { clearInterval(timer); timer = null; }
  };

  const finish = (score) => {
    clearT();
    const slot = consumeTrainingSlot(career);
    if (!slot.ok) {
      onFinish({ blocked: true, drillName: drill.name, grade: 'LÍMITE', message: slot.msg });
      return;
    }
    const res = applyTrainingResult(career, drill.id, score);
    res.dailyUsed = slot.used;
    res.dailyMax = daily.max;
    res.dailyRemaining = slot.remaining;
    savePlayerCareer(career);
    ui.game.audio?.ui?.('ok');
    onFinish(res);
  };

  // 1. Recuperación activa
  if (drill.id === 'recovery_session') {
    finish(100);
    return;
  }

  // 2. Tiro al Blanco & Definición Bajo Presión (3x3 portería con diana móvil)
  if (drill.id === 'shooting_drill' || drill.id === 'pressure_finishing_drill') {
    const isPressure = drill.id === 'pressure_finishing_drill';
    let round = 0;
    let hits = 0;
    let targetIdx = Math.floor(Math.random() * 9);
    let canShoot = true;

    const render = (msg = isPressure ? '¡Remata antes de que cierre el defensor!' : '¡Haz clic en la diana dorada!') => {
      ui.render('pc-minigame', `
        <div class="mg-wrap">
          <div class="mg-head"><span>${isPressure ? '🔥' : '🎯'} ${esc(drill.name)}${tierTag}</span><b>Ronda ${Math.min(round + 1, total)}/${total} · Aciertos ${hits}</b></div>
          <p class="mg-msg">${esc(msg)}</p>
          <div class="mg-goal-grid">
            ${Array.from({ length: 9 }, (_, i) => `
              <button class="mg-cell${i === targetIdx ? ' target' : ''}" data-act="shoot" data-arg="${i}">
                ${i === targetIdx ? (isPressure ? '⚽' : '🎯') : '·'}
              </button>
            `).join('')}
          </div>
          <div class="mg-actions"><button class="btn" data-act="cancel">SALIR</button></div>
        </div>
      `, {
        shoot: (arg) => {
          if (!canShoot) return;
          canShoot = false;
          const idx = Number(arg);
          const ok = idx === targetIdx;
          if (ok) hits += 1;
          round += 1;
          if (round >= total) {
            finish(Math.round((hits / total) * 100));
            return;
          }
          targetIdx = Math.floor(Math.random() * 9);
          canShoot = true;
          render(ok ? '¡GOLAZO AL ÁNGULO! +1' : '¡Fuera! Mantén la mira rápida.');
        },
        cancel: () => { clearT(); onFinish(null); },
      }, () => { clearT(); onFinish(null); });
    };
    render();
    timer = setInterval(() => {
      if (canShoot) {
        targetIdx = Math.floor(Math.random() * 9);
        render(isPressure ? '¡Te enciman! Cambió el hueco de tiro.' : '¡La diana se movió! Dispara rápido.');
      }
    }, isPressure ? Math.max(580, Math.round(intervalMs * 0.85)) : intervalMs);
    return;
  }

  // 3. Slalom de Regate entre Conos & Anticipación Defensiva (carriles IZQ / CEN / DER)
  if (drill.id === 'dribble_drill' || drill.id === 'defensive_anticipation_drill') {
    const isDef = drill.id === 'defensive_anticipation_drill';
    const dirs = [
      { id: 'L', lbl: isDef ? '🛡 CORTAR IZQ' : '⬅ IZQUIERDA' },
      { id: 'C', lbl: isDef ? '🛡 CORTAR CEN' : '⬆ CENTRO' },
      { id: 'R', lbl: isDef ? '🛡 CORTAR DER' : '➡ DERECHA' },
    ];
    let step = 0;
    let okCount = 0;
    let needed = dirs[Math.floor(Math.random() * 3)];

    const render = (msg = isDef ? '¡Anticipa el carril del pase rival!' : '¡Elige el carril libre para esquivar los conos!') => {
      ui.render('pc-minigame', `
        <div class="mg-wrap">
          <div class="mg-head"><span>${isDef ? '🛡' : '⚡'} ${esc(drill.name)}${tierTag}</span><b>${isDef ? 'Corte' : 'Cono'} ${Math.min(step + 1, total)}/${total} · Aciertos ${okCount}</b></div>
          <p class="mg-msg">${esc(msg)}</p>
          <div class="mg-lane-show">
            ${dirs.map((d) => `<div class="mg-lane${d.id === needed.id ? ' free' : ' cone'}">${isDef ? (d.id === needed.id ? '⚽ PASE RIVAL' : '—') : (d.id === needed.id ? '🟢 LIBRE' : '🟠 CONO')}</div>`).join('')}
          </div>
          <div class="mg-actions">
            ${dirs.map((d) => `<button class="btn go" data-act="dodge" data-arg="${d.id}">${d.lbl}</button>`).join('')}
            <button class="btn" data-act="cancel">SALIR</button>
          </div>
        </div>
      `, {
        dodge: (arg) => {
          const hit = arg === needed.id;
          if (hit) okCount += 1;
          step += 1;
          if (step >= total) {
            finish(Math.round((okCount / total) * 100));
            return;
          }
          needed = dirs[Math.floor(Math.random() * 3)];
          render(isDef
            ? (hit ? '¡Anticipación perfecta! Robaste limpio.' : '¡Llegaste tarde! Lee el próximo pase.')
            : (hit ? '¡Gran quiebre de cintura!' : '¡Rozaste el cono! Sigue.'));
        },
        cancel: () => { clearT(); onFinish(null); },
      }, () => { clearT(); onFinish(null); });
    };
    render();
    if (drill.tier >= 2 || isDef) {
      timer = setInterval(() => {
        needed = dirs[Math.floor(Math.random() * 3)];
        render(isDef ? '¡Cambió la línea de pase!' : '¡Cierre rápido! Nuevo hueco libre.');
      }, intervalMs);
    }
    return;
  }

  // 4. Rondo al Primer Toque & Lectura Táctica
  if (drill.id === 'passing_drill' || drill.id === 'tactical_vision_drill') {
    const isTac = drill.id === 'tactical_vision_drill';
    const mates = isTac
      ? ['LATERAL ABIERTO', 'INTERIOR LIBRE', 'NÚMERO 9', 'EXTREMO OPUESTO']
      : ['EXTREMO IZQ', 'MEDIAPUNTA', 'DELANTERO', 'VOLANTE DER'];
    let step = 0;
    let okCount = 0;
    let activeMate = Math.floor(Math.random() * 4);

    const render = (msg = isTac ? '¡Encuentra la línea de pase desmarcada!' : '¡Pasa al primer toque al compañero libre!') => {
      ui.render('pc-minigame', `
        <div class="mg-wrap">
          <div class="mg-head"><span>${isTac ? '🧠' : '🎯'} ${esc(drill.name)}${tierTag}</span><b>Pase ${Math.min(step + 1, total)}/${total} · Precisión ${okCount}</b></div>
          <p class="mg-msg">${esc(msg)}</p>
          <div class="mg-rondo-grid">
            ${mates.map((m, i) => `
              <button class="mg-mate${i === activeMate ? ' open' : ''}" data-act="pass" data-arg="${i}">
                ${i === activeMate ? (isTac ? '✨ ' : '⚽ ') : ''}${m}
              </button>
            `).join('')}
          </div>
          <div class="mg-actions"><button class="btn" data-act="cancel">SALIR</button></div>
        </div>
      `, {
        pass: (arg) => {
          const hit = Number(arg) === activeMate;
          if (hit) okCount += 1;
          step += 1;
          if (step >= total) {
            finish(Math.round((okCount / total) * 100));
            return;
          }
          activeMate = (activeMate + 1 + Math.floor(Math.random() * 3)) % 4;
          render(hit ? (isTac ? '¡Visión de crack! Rompiste líneas.' : '¡Pase quirúrgico al pie!') : '¡Interceptado! Atención al espacio libre.');
        },
        cancel: () => { clearT(); onFinish(null); },
      }, () => { clearT(); onFinish(null); });
    };
    render();
    if (drill.tier >= 3 || isTac) {
      timer = setInterval(() => {
        activeMate = (activeMate + 1 + Math.floor(Math.random() * 3)) % 4;
        render('¡La presión se movió! Revisa el nuevo receptor.');
      }, Math.max(900, intervalMs));
    }
    return;
  }

  // 5. Control de Resistencia & Control Aéreo (barra de ritmo / ventana de caída)
  const isAerial = drill.id === 'aerial_control_drill';
  let rep = 0;
  const totalReps = isAerial ? Math.min(6, Math.max(4, total)) : total;
  let scoreSum = 0;
  let cursor = 0;
  let dir = 1;
  let sweetLeft = 36;
  const sweetW = Math.max(12, 22 - (drill.tier - 1) * 3);
  const cursorSpeed = (isAerial ? 4.1 : 3.8) + (drill.tier - 1) * 0.85;

  const renderBarDrill = (msg = isAerial ? '¡Amortigua el balón largo dentro de la zona verde!' : `¡Pulsa dentro de la zona verde (${totalReps} series)!`) => {
    ui.render('pc-minigame', `
      <div class="mg-wrap">
        <div class="mg-head"><span>${isAerial ? '🪂' : '🏃'} ${esc(drill.name)}${tierTag}</span><b>${isAerial ? 'Balón' : 'Serie'} ${Math.min(rep + 1, totalReps)}/${totalReps}</b></div>
        <p class="mg-msg">${esc(msg)}</p>
        <div class="pc-drill-track">
          <div class="pc-drill-sweet" style="left:${sweetLeft}%;width:${sweetW}%"></div>
          <div class="pc-drill-cursor" id="pc-drill-cursor" style="left:${cursor}%"></div>
        </div>
        <div class="mg-actions">
          <button class="btn go big" data-act="pulse">${isAerial ? '¡CONTROLAR EN EL AIRE!' : '¡MARCAR RITMO!'}</button>
          <button class="btn" data-act="cancel">SALIR</button>
        </div>
      </div>
    `, {
      pulse: () => {
        const center = sweetLeft + sweetW * 0.5;
        const dist = Math.abs(cursor - center);
        const repScore = dist <= sweetW * 0.5 ? 98 : Math.max(25, Math.round(92 - dist * 1.6));
        scoreSum += repScore;
        rep += 1;
        if (rep >= totalReps) {
          finish(Math.round(scoreSum / totalReps));
          return;
        }
        sweetLeft = 18 + Math.floor(Math.random() * (82 - sweetW - 18));
        renderBarDrill(repScore >= 85 ? (isAerial ? '¡Control de seda! Siguiente balón.' : '¡Ritmo perfecto! Siguiente serie.') : `Resultado: ${repScore} pts. ¡Ajusta el timing!`);
      },
      cancel: () => { clearT(); onFinish(null); },
    }, () => { clearT(); onFinish(null); });
  };

  renderBarDrill();
  timer = setInterval(() => {
    cursor += dir * cursorSpeed;
    if (cursor >= 100) { cursor = 100; dir = -1; }
    if (cursor <= 0) { cursor = 0; dir = 1; }
    const el = ui.root.querySelector('#pc-drill-cursor');
    if (el) el.style.left = `${cursor}%`;
  }, 30);
}
