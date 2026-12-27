// Controlador reutilizable de vista girable 360° (turntable 3D con ratón, táctil, slider y auto-giro)
// para todas las vistas personalizables del Modo Carrera de Jugador.

const angleStore = new Map();
const autoRafMap = new Map();

function normDeg(deg) {
  const v = ((Number(deg) || 0) % 360 + 360) % 360;
  return Math.round(v);
}

function viewLabel(deg) {
  const d = normDeg(deg);
  if (d <= 28 || d >= 332) return 'FRENTE';
  if (d >= 152 && d <= 208) return 'ESPALDA';
  if (d > 28 && d < 152) return 'PERFIL DER.';
  return 'PERFIL IZQ.';
}

/**
 * Envuelve un HTML frontal y uno trasero en un escenario 3D girable.
 */
export function wrapTurntableHTML(id, frontHTML, backHTML, opts = {}) {
  const compact = !!opts.compact;
  const saved = angleStore.get(id) || { yaw: 0, pitch: 0, auto: false };
  const yaw = normDeg(saved.yaw);
  const pitch = Math.max(-18, Math.min(18, Number(saved.pitch) || 0));
  const auto = !!saved.auto;
  const badge = `${yaw}° · ${viewLabel(yaw)}`;

  const innerStyle = `transform: rotateX(${pitch.toFixed(1)}deg) rotateY(${yaw}deg);`;
  const shinePct = ((yaw / 360) * 100).toFixed(1);

  return `
    <div class="tt-wrap${compact ? ' tt-compact' : ''}" data-tt-id="${id}">
      <div class="tt-stage" data-tt-stage="${id}" style="--tt-shine:${shinePct}%" title="Arrastra para girar 360°">
        <div class="tt-card" data-tt-card="${id}" style="${innerStyle}">
          <div class="tt-face tt-front">${frontHTML}</div>
          <div class="tt-face tt-back">${backHTML}</div>
        </div>
        <div class="tt-glare" aria-hidden="true"></div>
        <span class="tt-hint" data-tt-label="${id}">↻ ${badge}</span>
      </div>
      <div class="tt-controls">
        <button type="button" class="tt-btn" data-tt-step="-45" title="Girar -45°" aria-label="Girar izquierda">⟲</button>
        <input type="range" class="tt-slider" data-tt-slider="${id}" min="0" max="360" step="1" value="${yaw}" aria-label="Ángulo de rotación">
        <button type="button" class="tt-btn" data-tt-step="45" title="Girar +45°" aria-label="Girar derecha">⟳</button>
        <button type="button" class="tt-btn tt-auto${auto ? ' on' : ''}" data-tt-auto="${id}" title="Auto-girar 360°" aria-label="Auto-girar">AUTO</button>
        <button type="button" class="tt-btn" data-tt-reset="${id}" title="Volver al frente" aria-label="Restablecer vista">0°</button>
      </div>
    </div>
  `;
}

function applyTransform(root, id, state) {
  const card = root.querySelector(`[data-tt-card="${id}"]`);
  const stage = root.querySelector(`[data-tt-stage="${id}"]`);
  const label = root.querySelector(`[data-tt-label="${id}"]`);
  const slider = root.querySelector(`[data-tt-slider="${id}"]`);
  const yaw = normDeg(state.yaw);
  const pitch = Math.max(-18, Math.min(18, Number(state.pitch) || 0));
  if (card) card.style.transform = `rotateX(${pitch.toFixed(1)}deg) rotateY(${yaw}deg)`;
  if (stage) stage.style.setProperty('--tt-shine', `${((yaw / 360) * 100).toFixed(1)}%`);
  if (label) label.textContent = `↻ ${yaw}° · ${viewLabel(yaw)}`;
  if (slider && document.activeElement !== slider) slider.value = String(yaw);
}

function stopAuto(id) {
  const raf = autoRafMap.get(id);
  if (raf) {
    cancelAnimationFrame(raf);
    autoRafMap.delete(id);
  }
}

function startAuto(root, id) {
  stopAuto(id);
  let last = performance.now();
  const tick = (now) => {
    const wrap = root.querySelector(`[data-tt-id="${id}"]`);
    const st = angleStore.get(id);
    if (!wrap || !st || !st.auto) {
      autoRafMap.delete(id);
      return;
    }
    const dt = Math.min(0.08, (now - last) / 1000);
    last = now;
    st.yaw = (st.yaw + dt * 52) % 360;
    applyTransform(root, id, st);
    autoRafMap.set(id, requestAnimationFrame(tick));
  };
  autoRafMap.set(id, requestAnimationFrame(tick));
}

/**
 * Conecta eventos de arrastre (ratón/táctil), slider, botones y auto-giro
 * para todos los turntables dentro del contenedor `root`.
 */
export function bindAllTurntables(root) {
  if (!root) return;
  root.querySelectorAll('.tt-wrap[data-tt-id]').forEach((wrap) => {
    const id = wrap.getAttribute('data-tt-id');
    if (!id || wrap.dataset.ttBound === '1') return;
    wrap.dataset.ttBound = '1';

    let st = angleStore.get(id);
    if (!st) {
      st = { yaw: 0, pitch: 0, auto: false };
      angleStore.set(id, st);
    }

    const stage = wrap.querySelector(`[data-tt-stage="${id}"]`);
    const slider = wrap.querySelector(`[data-tt-slider="${id}"]`);
    const autoBtn = wrap.querySelector(`[data-tt-auto="${id}"]`);
    const resetBtn = wrap.querySelector(`[data-tt-reset="${id}"]`);

    // Drag con Pointer Events (desktop + móvil)
    if (stage) {
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let baseYaw = 0;
      let basePitch = 0;

      const onDown = (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        baseYaw = st.yaw;
        basePitch = st.pitch;
        st.auto = false;
        stopAuto(id);
        if (autoBtn) autoBtn.classList.remove('on');
        stage.classList.add('dragging');
        try { stage.setPointerCapture(e.pointerId); } catch (_) {}
      };
      const onMove = (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        st.yaw = normDeg(baseYaw + dx * 0.9);
        st.pitch = Math.max(-18, Math.min(18, basePitch - dy * 0.25));
        applyTransform(root, id, st);
      };
      const onUp = (e) => {
        if (!dragging) return;
        dragging = false;
        stage.classList.remove('dragging');
        try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      stage.addEventListener('pointerdown', onDown);
      stage.addEventListener('pointermove', onMove);
      stage.addEventListener('pointerup', onUp);
      stage.addEventListener('pointercancel', onUp);
    }

    if (slider) {
      slider.addEventListener('input', () => {
        st.auto = false;
        stopAuto(id);
        if (autoBtn) autoBtn.classList.remove('on');
        st.yaw = normDeg(slider.value);
        applyTransform(root, id, st);
      });
    }

    wrap.querySelectorAll('[data-tt-step]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        st.auto = false;
        stopAuto(id);
        if (autoBtn) autoBtn.classList.remove('on');
        st.yaw = normDeg(st.yaw + Number(btn.getAttribute('data-tt-step') || 0));
        applyTransform(root, id, st);
      });
    });

    if (autoBtn) {
      autoBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        st.auto = !st.auto;
        autoBtn.classList.toggle('on', st.auto);
        if (st.auto) startAuto(root, id);
        else stopAuto(id);
      });
    }

    if (resetBtn) {
      resetBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        st.auto = false;
        st.yaw = 0;
        st.pitch = 0;
        stopAuto(id);
        if (autoBtn) autoBtn.classList.remove('on');
        applyTransform(root, id, st);
      });
    }

    if (st.auto) startAuto(root, id);
  });
}

export function setTurntableAngle(root, id, yaw, pitch = 0) {
  const st = { yaw: normDeg(yaw), pitch: Math.max(-18, Math.min(18, pitch)), auto: false };
  angleStore.set(id, st);
  stopAuto(id);
  if (root) applyTransform(root, id, st);
}

export function getTurntableState(id) {
  return angleStore.get(id) || { yaw: 0, pitch: 0, auto: false };
}

/**
 * Actualiza solo el contenido frontal/trasero sin perder el ángulo ni el estado de auto-giro.
 */
export function updateTurntableFaces(root, id, frontHTML, backHTML) {
  if (!root) return;
  const wrap = root.querySelector(`[data-tt-id="${id}"]`);
  if (!wrap) return;
  const f = wrap.querySelector('.tt-front');
  const b = wrap.querySelector('.tt-back');
  if (f) f.innerHTML = frontHTML;
  if (b) b.innerHTML = backHTML;
}
