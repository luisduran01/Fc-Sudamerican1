// Interfaz del Imperio Personal (Modo Carrera de Jugador):
// Vitrina 360°, Estudio de Lujo SVG con +20 nuevos modelos, Lienzo Libre "Crear de 0"
// (Autos, Cadenas y Relojes), Bolsa & Cripto, Inmobiliaria, Negocios & Marca Personal, Staff, Flota VIP y Banca.

import {
  HOUSE_STYLES, HOUSE_CITIES, HOUSE_AMENITIES,
  CHAIN_MATERIALS, CHAIN_LINKS, CHAIN_PENDANTS,
  RING_METALS, RING_SHAPES, RING_GEMS, RING_FINGERS, RING_HANDS,
  CAR_BODIES, CAR_FINISHES, CAR_RIMS,
  WATCH_CASES, WATCH_DIALS, WATCH_STRAPS, WATCH_BEZELS, WATCH_SHAPES,
  SCRATCH_TIERS,
  LUXURY_SWATCHES, STOCK_CATALOG, CRYPTO_CATALOG, PROPERTY_CATALOG,
  JET_MODELS, YACHT_MODELS, ART_CATALOG, COLLECTIBLE_CATALOG,
  BUSINESS_CATALOG, VIP_DEALS, STAFF_CATALOG, PET_CATALOG,
  VACATION_CATALOG, FOUNDATION_TIERS,
  ensureWealthState, defaultStudioDraft, calcCustomPriceK,
  buyCustomItem, equipCustomItem, unequipCustomItem, sellCustomItem,
  buyStock, sellStock, buyCrypto, sellCrypto,
  getPropertyOccupancy, buyProperty, setPropertyRent, upgradeProperty, sellProperty,
  depositBond, withdrawBond, takeLoan, repayLoan,
  buyJet, buyYacht, buyArt, sellArt, buyCollectible, sellCollectible, buyPet,
  buyBusiness, upgradeBusiness, sellBusiness,
  savePersonalBrand, upgradePersonalBrand, signVipSponsor, investEsports, donateFoundation,
  toggleStaff, takeVacation, toggleInsurance,
  getWealthSummary,
  renderSparklineSVG,
  renderCustomHouseSVG, renderCustomHouseBackSVG,
  renderCustomChainSVG, renderCustomChainBackSVG,
  renderCustomRingSVG, renderCustomRingBackSVG,
  renderCustomCarSVG, renderCustomCarBackSVG,
  renderCustomWatchSVG, renderCustomWatchBackSVG, renderWatchShapeThumbSVG,
  renderBrandBadgeSVG, renderBrandBadgeBackSVG,
} from '../career/WealthSystem.js';
import { ensureOffPitchState } from '../career/OffPitchSystem.js';
import { ensureNarrativeState } from '../career/NarrativeSystem.js';
import { savePlayerCareer } from '../career/CareerSave.js';
import { PLAYER_CAREER_ASSETS } from '../career/PlayerCreator.js';
import { wrapTurntableHTML, bindAllTurntables, updateTurntableFaces } from './Turntable.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function ensureScratchState(st, kind, career) {
  if (!st.wlScratch) st.wlScratch = {};
  if (!st.wlScratch[kind]) {
    const defName = kind === 'car'
      ? `Hyper ${career?.player?.short || '10'}`.slice(0, 20)
      : kind === 'chain'
        ? `Cadena ${career?.player?.short || '10'}`.slice(0, 20)
        : `Reloj ${career?.player?.short || '10'}`.slice(0, 20);
    st.wlScratch[kind] = {
      dataUrl: '',
      history: [],
      tool: 'brush',
      color: kind === 'car' ? '#ef4444' : '#f5c542',
      size: 6,
      mirror: kind !== 'car',
      glow: kind !== 'car',
      showGuide: true,
      tier: 'oro',
      label: defName,
    };
  }
  return st.wlScratch[kind];
}

function ensureUiState(ui, career) {
  if (!ui.state.wlSub) ui.state.wlSub = 'estudio';
  if (!ui.state.wlKind) ui.state.wlKind = 'watch';
  if (!ui.state.wlMode) ui.state.wlMode = { car: 'catalog', chain: 'catalog', watch: 'catalog' };
  if (!ui.state.wlDrafts) {
    ui.state.wlDrafts = {
      house: defaultStudioDraft('house', career),
      chain: defaultStudioDraft('chain', career),
      ring: defaultStudioDraft('ring', career),
      car: defaultStudioDraft('car', career),
      watch: defaultStudioDraft('watch', career),
    };
  }
  if (!ui.state.wlDrafts.ring) ui.state.wlDrafts.ring = defaultStudioDraft('ring', career);
  if (!ui.state.wlDrafts.watch.shape) ui.state.wlDrafts.watch.shape = 'redondo';
  return ui.state;
}

function renderFrontByKind(kind, cfg) {
  if (kind === 'house') return renderCustomHouseSVG(cfg);
  if (kind === 'chain') return renderCustomChainSVG(cfg);
  if (kind === 'ring') return renderCustomRingSVG(cfg);
  if (kind === 'car') return renderCustomCarSVG(cfg);
  return renderCustomWatchSVG(cfg);
}

function renderBackByKind(kind, cfg) {
  if (kind === 'house') return renderCustomHouseBackSVG(cfg);
  if (kind === 'chain') return renderCustomChainBackSVG(cfg);
  if (kind === 'ring') return renderCustomRingBackSVG(cfg);
  if (kind === 'car') return renderCustomCarBackSVG(cfg);
  return renderCustomWatchBackSVG(cfg);
}

function buildEffectiveDraft(st, kind, career) {
  if (['car', 'chain', 'watch'].includes(kind) && st.wlMode?.[kind] === 'scratch') {
    const sc = ensureScratchState(st, kind, career);
    return {
      scratch: true,
      scratchDataUrl: sc.dataUrl || '',
      scratchTier: sc.tier || 'oro',
      customLabel: sc.label || `${kind} 1/1`,
    };
  }
  return st.wlDrafts[kind];
}

function swatchRow(act, field, current) {
  return `<div class="wl-swatches">${LUXURY_SWATCHES.map((hex) => `
    <button type="button" class="wl-sw${current === hex ? ' on' : ''}" data-act="${act}" data-arg="${field}:${hex}" style="background:${hex}" title="${hex}" aria-label="${hex}"></button>
  `).join('')}</div>`;
}

function buildPreviewPlayer(career, kind, effCfg) {
  const base = career?.player || {};
  const ap = { ...(base.appearance || {}) };
  if (kind === 'watch') {
    const cs = WATCH_CASES.find((x) => x.id === effCfg.caseMaterial) || WATCH_CASES[0];
    ap.watch = effCfg.bezel === 'diamantes' || effCfg.shape === 'diamond_crown' ? 'diamond' : 'gold';
    ap.customWatchCfg = {
      shape: effCfg.shape || 'redondo',
      caseMaterial: effCfg.caseMaterial || 'oro',
      caseColor: cs.color,
      caseDark: cs.dark,
      dialColor: effCfg.dialColor || '#0f172a',
      dialStyle: effCfg.dialStyle || 'cronografo',
      strapType: effCfg.strapType || 'metal',
      strapColor: effCfg.strapType === 'metal' ? cs.color : (effCfg.strapColor || '#1e293b'),
      bezel: effCfg.bezel || 'diamantes',
      engraving: effCfg.engraving || 'CAMPEON',
      scratch: !!effCfg.scratch,
      scratchDataUrl: effCfg.scratchDataUrl || '',
    };
  } else if (kind === 'chain') {
    const mat = CHAIN_MATERIALS.find((x) => x.id === effCfg.material) || CHAIN_MATERIALS[0];
    const previewCh = {
      id: '__preview__',
      material: effCfg.material || 'oro',
      color: mat.color,
      hi: mat.hi,
      dark: mat.dark,
      linkType: effCfg.linkType || 'cubana',
      thickness: Number(effCfg.thickness) || 2,
      pendantType: effCfg.pendantType || 'initials',
      pendantText: String(effCfg.pendantText || 'FC').toUpperCase().slice(0, 4),
      iced: !!effCfg.iced,
      scratch: !!effCfg.scratch,
      scratchDataUrl: effCfg.scratchDataUrl || '',
    };
    const existing = Array.isArray(ap.customChains) ? ap.customChains : [];
    ap.chain = effCfg.iced ? 'diamond_chain' : 'gold_chain';
    ap.customChainCfg = previewCh;
    ap.customChains = [...existing, previewCh];
  } else if (kind === 'ring') {
    const mt = RING_METALS.find((x) => x.id === effCfg.metal) || RING_METALS[0];
    const gm = RING_GEMS.find((x) => x.id === effCfg.gem) || RING_GEMS[0];
    const previewRg = {
      id: '__preview_ring__',
      metal: effCfg.metal || 'plata',
      metalColor: mt.color,
      metalHi: mt.hi,
      metalDark: mt.dark,
      shape: effCfg.shape || 'gothic_cross',
      gem: effCfg.gem || 'diamond',
      gemColor: gm.color,
      gemHi: gm.hi,
      bandWidth: Number(effCfg.bandWidth) || 2,
      finger: effCfg.finger || 'ring',
      hand: effCfg.hand === 'right' ? 'right' : 'left',
    };
    const existingR = Array.isArray(ap.customRings) ? ap.customRings : [];
    ap.customRingCfg = previewRg;
    ap.customRings = [...existingR, previewRg];
  }
  return { ...base, appearance: ap };
}

export function renderWealthTabHTML(ui, career, opts = {}) {
  const renderAvatar = typeof opts.renderAvatar === 'function' ? opts.renderAvatar : null;
  const st = ensureUiState(ui, career);
  const w = ensureWealthState(career);
  const op = ensureOffPitchState(career);
  const nar = ensureNarrativeState(career);
  const sum = getWealthSummary(career);
  const fame = nar.meters?.fame || 0;
  const sub = st.wlSub;

  const banner = `
    <div class="pc-banner wl-banner" style="background-image:linear-gradient(90deg, rgba(6,10,18,0.94), rgba(15,23,42,0.72)), url('${PLAYER_CAREER_ASSETS.lockerBanner}')">
      <div class="pc-banner-left">
        ${renderAvatar ? `<div class="pc-banner-avatar" title="Tu jugador con todo lo equipado">${renderAvatar(career.player, { zoom: 'bling' })}</div>` : ''}
        <div>
          <span class="wl-rank-badge" style="border-color:${sum.rank.color};color:${sum.rank.color}">★ ${esc(sum.rank.title.toUpperCase())}</span>
          <h2>BOUTIQUE DE LUJO E IMPERIO</h2>
          <p>Compra y personaliza <b>${WATCH_SHAPES.length} modelos de relojes</b>, <b>${CAR_BODIES.length} autos</b> y cadenas — todo se ve en tu jugador y en la llegada al estadio.</p>
        </div>
      </div>
      <div class="pc-banner-kpis">
        <div><b>$${sum.netWorthK.toFixed(0)}k</b><span>PATRIMONIO</span></div>
        <div><b>$${sum.cashK.toFixed(1)}k</b><span>EFECTIVO</span></div>
        <div><b style="color:#4ade80">+$${sum.weeklyPassiveK.toFixed(1)}k</b><span>PASIVO/SEM</span></div>
        <div><b style="color:${sum.upkeepK > 0 ? '#f87171' : '#94a3b8'}">-$${sum.upkeepK.toFixed(1)}k</b><span>GASTOS/SEM</span></div>
      </div>
    </div>
    <div class="wl-subtabs">
      <button type="button" class="pc-chip${sub === 'estudio' ? ' on' : ''}" data-act="wlSub" data-arg="estudio">💎 BOUTIQUE 360° (${WATCH_SHAPES.length} RELOJES)</button>
      <button type="button" class="pc-chip${sub === 'vitrina' ? ' on' : ''}" data-act="wlSub" data-arg="vitrina">🏛️ LO COMPRADO (${w.customItems.length})</button>
      <button type="button" class="pc-chip${sub === 'bolsa' ? ' on' : ''}" data-act="wlSub" data-arg="bolsa">📈 BOLSA, CRIPTO Y BANCA</button>
      <button type="button" class="pc-chip${sub === 'inmo' ? ' on' : ''}" data-act="wlSub" data-arg="inmo">🏠 INMOBILIARIA (${w.properties.length})</button>
      <button type="button" class="pc-chip${sub === 'negocios' ? ' on' : ''}" data-act="wlSub" data-arg="negocios">🏢 NEGOCIOS, ARTE Y MARCA</button>
      <button type="button" class="pc-chip${sub === 'vip' ? ' on' : ''}" data-act="wlSub" data-arg="vip">🛩️ STAFF, FLOTA Y VIP</button>
    </div>
  `;

  let content = '';

  if (sub === 'vitrina') {
    const eqCards = ['watch', 'chain', 'ring', 'car', 'house'].map((k) => {
      const id = k === 'chain' ? (w.equippedChains?.[0] || w.equipped.chain) : k === 'ring' ? (w.equippedRings?.[0] || w.equipped.ring) : w.equipped[k];
      const item = w.customItems.find((x) => x.id === id);
      const titles = { house: 'RESIDENCIA', chain: 'CADENAS', ring: 'ANILLOS', car: 'AUTO', watch: 'RELOJ' };
      const extraCnt = k === 'chain' ? (w.equippedChains?.length || 0) : k === 'ring' ? (w.equippedRings?.length || 0) : 0;
      return `
        <div class="wl-showcase-card">
          <div class="wl-sc-head"><span>${titles[k]}${extraCnt > 1 ? ` (${extraCnt})` : ''}</span>${item ? `<b>$${item.valueK.toFixed(0)}k</b>` : '<b class="pc-muted">—</b>'}</div>
          ${item
            ? wrapTurntableHTML(`sc_${k}`, renderFrontByKind(k, item.cfg), renderBackByKind(k, item.cfg), { compact: true })
            : `<div class="wl-sc-empty"><p>Sin ${titles[k].toLowerCase()} equipada</p><button type="button" class="pc-chip" data-act="wlGoStudio" data-arg="${k}">COMPRAR / DISEÑAR</button></div>`}
          <div class="wl-sc-foot">
            <span>${item ? esc(item.label) : 'Personaliza la tuya en la Boutique'}</span>
            ${item && k === 'car' ? `<button type="button" class="btn go wl-mini-btn" data-act="wlWatchCarArrival">VER LLEGADA 🚗</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    const equippedAvatarCard = renderAvatar ? `
      <section class="pc-card wl-equipped-hero">
        <div class="wl-eq-avatar-stage">${renderAvatar(career.player, { zoom: 'body' })}</div>
        <div class="wl-eq-info">
          <h3>TU JUGADOR CON TODO LO EQUIPADO</h3>
          <p class="pc-muted">Reloj, varias cadenas, anillos en tus 5 dedos y auto comprados aquí se ven en el avatar, los partidos 3D y la llegada al estadio.</p>
          <div class="pc-eq-badges">
            <span>⌚ ${esc(career.player?.appearance?.customWatchCfg?.label || (career.player?.appearance?.watch && career.player.appearance.watch !== 'none' ? career.player.appearance.watch : 'Sin reloj'))}</span>
            <span>📿 ${(w.equippedChains?.length || 0) > 0 ? `${w.equippedChains.length} cadena(s) custom` : esc(career.player?.appearance?.chain && career.player.appearance.chain !== 'none' ? career.player.appearance.chain : 'Sin cadena')}</span>
            <span>💍 ${(w.equippedRings?.length || 0) > 0 ? `${w.equippedRings.length} anillo(s) custom` : ((career.player?.appearance?.rings?.length || 0) > 0 ? `${career.player.appearance.rings.length} anillo(s)` : 'Sin anillos')}</span>
            <span>🏎️ ${esc(career.player?.appearance?.customCarCfg?.label || 'Sin auto custom')}</span>
          </div>
          <div class="pc-chips" style="margin-top:8px">
            <button type="button" class="pc-chip on" data-act="wlGoStudio" data-arg="watch">⌚ Relojes (${WATCH_SHAPES.length})</button>
            <button type="button" class="pc-chip" data-act="wlGoStudio" data-arg="chain">📿 Cadenas</button>
            <button type="button" class="pc-chip" data-act="wlGoStudio" data-arg="ring">💍 Anillos</button>
            <button type="button" class="pc-chip" data-act="wlGoStudio" data-arg="car">🏎️ Autos</button>
            ${w.equipped.car ? `<button type="button" class="btn go" data-act="wlWatchCarArrival">VER LLEGADA EN AUTO 🚗</button>` : ''}
          </div>
        </div>
      </section>
    ` : '';

    content = `
      ${equippedAvatarCard}
      <div class="wl-kpi-strip">
        <div><span>ACCIONES</span><b>$${sum.stocksK.toFixed(1)}k</b></div>
        <div><span>CRIPTO</span><b>$${sum.cryptoK.toFixed(1)}k</b></div>
        <div><span>BONOS</span><b>$${sum.bondsK.toFixed(1)}k</b></div>
        <div><span>INMUEBLES</span><b>$${sum.propertiesK.toFixed(1)}k</b></div>
        <div><span>NEGOCIOS</span><b>$${sum.businessesK.toFixed(1)}k</b></div>
        <div><span>LUJO CUSTOM</span><b>$${sum.customK.toFixed(1)}k</b></div>
        <div><span>FLOTA VIP</span><b>$${sum.fleetK.toFixed(1)}k</b></div>
        <div><span>ARTE/COL.</span><b>$${sum.artColK.toFixed(1)}k</b></div>
        <div><span>DEUDA</span><b style="color:${sum.debtK > 0 ? '#f87171' : '#94a3b8'}">$${sum.debtK.toFixed(1)}k</b></div>
      </div>
      <div class="wl-showcase-grid">${eqCards}</div>
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>EVOLUCIÓN DEL PATRIMONIO NETO</h3>
          <div class="wl-chart-box">
            ${renderSparklineSVG(w.netWorthHistory.length > 1 ? w.netWorthHistory : [sum.netWorthK, sum.netWorthK], sum.rank.color, 360, 74)}
          </div>
          <div class="pc-mini-stats">
            <span>RENTAS COB. <b>$${(w.rentCollectedTotalK || 0).toFixed(1)}k</b></span>
            <span>DIVIDENDOS <b>$${(w.dividendsTotalK || 0).toFixed(1)}k</b></span>
            <span>INTERÉS BONO <b>$${(w.bondInterestEarnedK || 0).toFixed(1)}k</b></span>
            <span>IMPUESTOS <b>$${(w.taxPaidTotalK || 0).toFixed(1)}k</b></span>
            <span>KARMA FUND. <b>${w.foundation?.karma || 0}</b></span>
            <span>SEGURO <b>${w.insurance ? 'ACTIVO' : 'NO'}</b></span>
          </div>
          ${w.personalBrand?.active ? `
            <div class="wl-brand-strip">
              ${wrapTurntableHTML('brand_vit', renderBrandBadgeSVG(w.personalBrand), renderBrandBadgeBackSVG(w.personalBrand), { compact: true })}
              <div>
                <strong>Marca Personal: ${esc(w.personalBrand.name)} (Nv.${w.personalBrand.level})</strong>
                <p>Regalías est.: +$${sum.weeklyBrandEstK.toFixed(1)}k/sem · Total: $${(w.personalBrand.totalRoyaltiesK || 0).toFixed(1)}k</p>
              </div>
            </div>
          ` : ''}
        </section>
        <section class="pc-card">
          <h3>BITÁCORA FINANCIERA Y EVENTOS</h3>
          <div class="pc-news wl-log">
            ${(w.eventsLog || []).length
              ? w.eventsLog.slice(0, 12).map((ev) => `<p><b>S${ev.week}:</b> ${esc(ev.text)}</p>`).join('')
              : `<p class="pc-muted">Empieza diseñando tu casa/auto, comprando acciones o una vivienda para arrendar.</p>`}
          </div>
        </section>
      </div>
    `;
  } else if (sub === 'estudio') {
    const kind = st.wlKind;
    const canScratch = ['car', 'chain', 'watch'].includes(kind);
    const isScratch = canScratch && st.wlMode?.[kind] === 'scratch';
    const effCfg = buildEffectiveDraft(st, kind, career);
    const cfg = st.wlDrafts[kind];
    const priceK = calcCustomPriceK(kind, effCfg);
    const canAfford = op.balanceK >= priceK;
    const ownedSame = w.customItems.filter((x) => x.kind === kind);

    let controls = '';
    if (isScratch) {
      const sc = ensureScratchState(st, kind, career);
      const labelWord = kind === 'car' ? 'AUTO' : kind === 'chain' ? 'CADENA' : 'RELOJ';
      const tools = [
        ['brush', 'Pincel'],
        ['line', 'Línea'],
        ['rect', 'Rect'],
        ['circle', 'Círculo'],
        ['star', 'Brillo'],
        ['eraser', 'Goma'],
      ];
      controls = `
        <div class="wl-scratch-panel">
          <p class="pc-studio-hint">Diseña tu <b>${labelWord}</b> 100% desde 0 con ratón o dedo. Se actualiza en vivo en la vista girable 360° y se guarda en tu vitrina como pieza única 1/1.</p>
          <label class="wl-field"><span>NOMBRE DE TU ${labelWord} 1/1</span>
            <input type="text" class="wl-input" id="wlScratchName" maxlength="20" value="${esc(sc.label)}" placeholder="Ej: Mi Edición Leyenda">
          </label>
          <div class="wl-field"><span>CALIDAD Y EDICIÓN</span>
            <div class="pc-chips">${SCRATCH_TIERS.map((t) => {
              const p = kind === 'car' ? t.carK : kind === 'chain' ? t.chainK : t.watchK;
              return `<button type="button" class="pc-chip${sc.tier === t.id ? ' on' : ''}" data-act="wlScTier" data-arg="${t.id}">${esc(t.name)} ($${p}k)</button>`;
            }).join('')}</div>
          </div>
          <div class="wl-field"><span>HERRAMIENTA</span>
            <div class="pc-chips">${tools.map(([tid, tl]) => `<button type="button" class="pc-chip${sc.tool === tid ? ' on' : ''}" data-act="wlScTool" data-arg="${tid}">${tl}</button>`).join('')}</div>
          </div>
          <div class="wl-scratch-canvas-wrap${sc.showGuide ? ' with-guide' : ''}" data-guide-kind="${kind}">
            <canvas id="wlScratchCanvas" width="320" height="160" class="wl-scratch-canvas"></canvas>
          </div>
          <div class="wl-scratch-bar">
            <label class="wl-size-lbl">Grosor <b id="wlScSizeVal">${sc.size}</b>px
              <input type="range" id="wlScSize" min="1" max="26" value="${sc.size}">
            </label>
            <button type="button" class="pc-chip${sc.mirror ? ' on' : ''}" data-act="wlScToggle" data-arg="mirror">⇄ Espejo</button>
            <button type="button" class="pc-chip${sc.glow ? ' on' : ''}" data-act="wlScToggle" data-arg="glow">✨ Brillo</button>
            <button type="button" class="pc-chip${sc.showGuide ? ' on' : ''}" data-act="wlScToggle" data-arg="showGuide">Guía</button>
          </div>
          <div class="wl-field"><span>COLOR / METAL</span>
            <div class="wl-swatches">${['#f8fafc', '#cbd5e1', '#94a3b8', '#0f172a', '#f5c542', '#e5988b', '#a5f3fc', '#dc2626', '#f97316', '#22c55e', '#0ea5e9', '#1d4ed8', '#7c3aed', '#ec4899', '#eab308'].map((hex) => `
              <button type="button" class="wl-sw${sc.color === hex ? ' on' : ''}" data-act="wlScColor" data-arg="${hex}" style="background:${hex}" aria-label="${hex}"></button>
            `).join('')}</div>
          </div>
          <div class="pc-chips">
            <button type="button" class="pc-chip" data-act="wlScStamp">📐 Cargar plantilla base</button>
            <button type="button" class="pc-chip" data-act="wlScUndo">↶ Deshacer</button>
            <button type="button" class="pc-chip" data-act="wlScClear">🗑 Limpiar todo</button>
          </div>
        </div>
      `;
    } else if (kind === 'house') {
      controls = `
        <label class="wl-field"><span>NOMBRE DE TU RESIDENCIA</span>
          <input type="text" class="wl-input" data-wl-text="house:customName" maxlength="20" value="${esc(cfg.customName)}">
        </label>
        <div class="wl-field"><span>ESTILO ARQUITECTÓNICO (${HOUSE_STYLES.length} modelos)</span>
          <div class="pc-chips">${HOUSE_STYLES.map((x) => `<button type="button" class="pc-chip${cfg.style === x.id ? ' on' : ''}" data-act="wlSet" data-arg="style:${x.id}">${esc(x.name)} ($${x.baseK}k)</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>CIUDAD</span>
          <div class="pc-chips">${HOUSE_CITIES.map((c) => `<button type="button" class="pc-chip${cfg.city === c ? ' on' : ''}" data-act="wlSet" data-arg="city:${esc(c)}">${esc(c)}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>TAMAÑO</span>
          <div class="pc-chips">${[[1, 'Compacta'], [2, 'Grande'], [3, 'Palacio']].map(([v, l]) => `<button type="button" class="pc-chip${cfg.size === v ? ' on' : ''}" data-act="wlSetNum" data-arg="size:${v}">${l}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>COLOR DE FACHADA</span>${swatchRow('wlSet', 'facadeColor', cfg.facadeColor)}</div>
        <div class="wl-field"><span>COLOR DE TECHO</span>${swatchRow('wlSet', 'roofColor', cfg.roofColor)}</div>
        <div class="wl-field"><span>DETALLES / PUERTA</span>${swatchRow('wlSet', 'accentColor', cfg.accentColor)}</div>
        <div class="wl-field"><span>EXTRAS Y AMENITIES</span>
          <div class="pc-chips">${HOUSE_AMENITIES.map((a) => `<button type="button" class="pc-chip${(cfg.amenities || []).includes(a.id) ? ' on' : ''}" data-act="wlToggleAm" data-arg="${a.id}">${esc(a.name)} (+$${a.costK}k)</button>`).join('')}</div>
        </div>
      `;
    } else if (kind === 'chain') {
      controls = `
        <label class="wl-field"><span>TEXTO / INICIALES DEL DIJE (máx 4)</span>
          <input type="text" class="wl-input" data-wl-text="chain:pendantText" maxlength="4" value="${esc(cfg.pendantText)}">
        </label>
        <div class="wl-field"><span>MATERIAL</span>
          <div class="pc-chips">${CHAIN_MATERIALS.map((x) => `<button type="button" class="pc-chip${cfg.material === x.id ? ' on' : ''}" data-act="wlSet" data-arg="material:${x.id}">${esc(x.name)} ($${x.costK}k)</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>TIPO DE ESLABÓN</span>
          <div class="pc-chips">${CHAIN_LINKS.map((x) => `<button type="button" class="pc-chip${cfg.linkType === x.id ? ' on' : ''}" data-act="wlSet" data-arg="linkType:${x.id}">${esc(x.name)} (+$${x.costK}k)</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>GROSOR</span>
          <div class="pc-chips">${[[1, 'Fina'], [2, 'Clásica'], [3, 'Pesada']].map(([v, l]) => `<button type="button" class="pc-chip${cfg.thickness === v ? ' on' : ''}" data-act="wlSetNum" data-arg="thickness:${v}">${l}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>DIJE / COLGANTE (${CHAIN_PENDANTS.length} modelos)</span>
          <div class="pc-chips">${CHAIN_PENDANTS.map((x) => `<button type="button" class="pc-chip${cfg.pendantType === x.id ? ' on' : ''}" data-act="wlSet" data-arg="pendantType:${x.id}">${esc(x.name)} (+$${x.costK}k)</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>BAÑO DE DIAMANTES</span>
          <button type="button" class="pc-chip${cfg.iced ? ' on' : ''}" data-act="wlToggleBool" data-arg="iced">${cfg.iced ? '💎 ICED OUT ACTIVADO (+$22k)' : 'Activar Iced Out (+$22k)'}</button>
        </div>
      `;
    } else if (kind === 'ring') {
      controls = `
        <p class="pc-studio-hint">Crea tu anillo personalizado y elige exactamente en qué <b>mano y dedo</b> se verá. ¡Puedes llevar varios puestos al mismo tiempo!</p>
        <label class="wl-field"><span>GRABADO INTERIOR (máx 12)</span>
          <input type="text" class="wl-input" data-wl-text="ring:engraving" maxlength="12" value="${esc(cfg.engraving)}">
        </label>
        <div class="wl-field"><span>MODELO / DISEÑO (${RING_SHAPES.length} modelos)</span>
          <div class="pc-chips">${RING_SHAPES.map((x) => `<button type="button" class="pc-chip${cfg.shape === x.id ? ' on' : ''}" data-act="wlSet" data-arg="shape:${x.id}">${esc(x.name)} (+$${x.costK}k)</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>METAL</span>
          <div class="pc-chips">${RING_METALS.map((x) => `<button type="button" class="pc-chip${cfg.metal === x.id ? ' on' : ''}" data-act="wlSet" data-arg="metal:${x.id}">${esc(x.name)} ($${x.costK}k)</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>GEMA / PIEDRA</span>
          <div class="pc-chips">${RING_GEMS.map((x) => `<button type="button" class="pc-chip${cfg.gem === x.id ? ' on' : ''}" data-act="wlSet" data-arg="gem:${x.id}">${esc(x.name)}${x.costK ? ` (+$${x.costK}k)` : ''}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>GROSOR DE BANDA</span>
          <div class="pc-chips">${[[1, 'Fina'], [2, 'Clásica'], [3, 'Ancha']].map(([v, l]) => `<button type="button" class="pc-chip${cfg.bandWidth === v ? ' on' : ''}" data-act="wlSetNum" data-arg="bandWidth:${v}">${l}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>MANO</span>
          <div class="pc-chips">${RING_HANDS.map((x) => `<button type="button" class="pc-chip${cfg.hand === x.id ? ' on' : ''}" data-act="wlSet" data-arg="hand:${x.id}">${esc(x.name)}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>DEDO</span>
          <div class="pc-chips">${RING_FINGERS.map((x) => `<button type="button" class="pc-chip${cfg.finger === x.id ? ' on' : ''}" data-act="wlSet" data-arg="finger:${x.id}">${esc(x.name)}</button>`).join('')}</div>
        </div>
      `;
    } else if (kind === 'car') {
      controls = `
        <label class="wl-field"><span>PATENTE / PLACA PERSONALIZADA</span>
          <input type="text" class="wl-input" data-wl-text="car:plate" maxlength="9" value="${esc(cfg.plate)}">
        </label>
        <div class="wl-field"><span>CARROCERÍA (${CAR_BODIES.length} modelos)</span>
          <div class="pc-chips">${CAR_BODIES.map((x) => `<button type="button" class="pc-chip${cfg.bodyType === x.id ? ' on' : ''}" data-act="wlSet" data-arg="bodyType:${x.id}">${esc(x.name)} ($${x.baseK}k)</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>ACABADO DE PINTURA</span>
          <div class="pc-chips">${CAR_FINISHES.map((x) => `<button type="button" class="pc-chip${cfg.finish === x.id ? ' on' : ''}" data-act="wlSet" data-arg="finish:${x.id}">${esc(x.name)}${x.costK ? ` (+$${x.costK}k)` : ''}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>COLOR DE CARROCERÍA</span>${swatchRow('wlSet', 'paintColor', cfg.paintColor)}</div>
        <div class="wl-field"><span>COLOR DE INTERIOR / VIDRIOS</span>${swatchRow('wlSet', 'interiorColor', cfg.interiorColor)}</div>
        <div class="wl-field"><span>LLANTAS</span>
          <div class="pc-chips">${CAR_RIMS.map((x) => `<button type="button" class="pc-chip${cfg.rims === x.id ? ' on' : ''}" data-act="wlSet" data-arg="rims:${x.id}">${esc(x.name)}${x.costK ? ` (+$${x.costK}k)` : ''}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>ALERÓN DEPORTIVO</span>
          <button type="button" class="pc-chip${cfg.spoiler ? ' on' : ''}" data-act="wlToggleBool" data-arg="spoiler">${cfg.spoiler ? '✓ Alerón GT (+$5k)' : 'Añadir alerón (+$5k)'}</button>
        </div>
      `;
    } else {
      const selCase = WATCH_CASES.find((x) => x.id === cfg.caseMaterial) || WATCH_CASES[0];
      controls = `
        <label class="wl-field"><span>GRABADO EN LA TAPA (máx 14)</span>
          <input type="text" class="wl-input" data-wl-text="watch:engraving" maxlength="14" value="${esc(cfg.engraving)}">
        </label>
        <div class="wl-field"><span>ELIGE TU MODELO DE RELOJ (${WATCH_SHAPES.length} MODELOS)</span>
          <div class="wl-watch-grid">${WATCH_SHAPES.map((x, idx) => `
            <button type="button" class="wl-watch-card${(cfg.shape || 'redondo') === x.id ? ' on' : ''}" data-act="wlSet" data-arg="shape:${x.id}">
              ${renderWatchShapeThumbSVG(x.id, selCase.color, cfg.dialColor || '#0f172a')}
              <strong>${idx + 1}. ${esc(x.name)}</strong>
              <span>${x.costK ? `+$${x.costK}k` : 'Base'}</span>
            </button>
          `).join('')}</div>
        </div>
        <div class="wl-field"><span>MATERIAL</span>
          <div class="pc-chips">${WATCH_CASES.map((x) => `<button type="button" class="pc-chip${cfg.caseMaterial === x.id ? ' on' : ''}" data-act="wlSet" data-arg="caseMaterial:${x.id}">${esc(x.name)} ($${x.costK}k)</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>ESFERA / MECANISMO</span>
          <div class="pc-chips">${WATCH_DIALS.map((x) => `<button type="button" class="pc-chip${cfg.dialStyle === x.id ? ' on' : ''}" data-act="wlSet" data-arg="dialStyle:${x.id}">${esc(x.name)}${x.costK ? ` (+$${x.costK}k)` : ''}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>COLOR DE ESFERA</span>${swatchRow('wlSet', 'dialColor', cfg.dialColor)}</div>
        <div class="wl-field"><span>BISEL</span>
          <div class="pc-chips">${WATCH_BEZELS.map((x) => `<button type="button" class="pc-chip${cfg.bezel === x.id ? ' on' : ''}" data-act="wlSet" data-arg="bezel:${x.id}">${esc(x.name)}${x.costK ? ` (+$${x.costK}k)` : ''}</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>CORREA</span>
          <div class="pc-chips">${WATCH_STRAPS.map((x) => `<button type="button" class="pc-chip${cfg.strapType === x.id ? ' on' : ''}" data-act="wlSet" data-arg="strapType:${x.id}">${esc(x.name)} (+$${x.costK}k)</button>`).join('')}</div>
        </div>
        <div class="wl-field"><span>COLOR DE CORREA</span>${swatchRow('wlSet', 'strapColor', cfg.strapColor)}</div>
      `;
    }

    const liveOnPlayerHTML = (renderAvatar && (kind === 'watch' || kind === 'chain' || kind === 'ring')) ? `
      <div class="wl-player-preview">
        <div class="wl-pp-stage">${renderAvatar(buildPreviewPlayer(career, kind, effCfg), { zoom: kind === 'ring' ? 'hand' : 'bling' })}</div>
        <div>
          <strong>VISTA EN TU JUGADOR</strong>
          <p>${kind === 'watch' ? 'Así se verá tu reloj en la muñeca izquierda.' : kind === 'ring' ? 'Así se verá tu anillo en el dedo elegido de tu mano de 5 dedos.' : 'Tus cadenas se apilan con estilo en el cuello sin taparse entre sí.'}</p>
        </div>
      </div>
    ` : '';

    content = `
      <div class="wl-studio-wrap">
        <section class="pc-card wl-studio-left">
          <div class="wl-kind-tabs">
            <button type="button" class="pc-chip${kind === 'watch' ? ' on' : ''}" data-act="wlKind" data-arg="watch">⌚ RELOJES (${WATCH_SHAPES.length})</button>
            <button type="button" class="pc-chip${kind === 'ring' ? ' on' : ''}" data-act="wlKind" data-arg="ring">💍 ANILLOS</button>
            <button type="button" class="pc-chip${kind === 'chain' ? ' on' : ''}" data-act="wlKind" data-arg="chain">📿 CADENAS</button>
            <button type="button" class="pc-chip${kind === 'car' ? ' on' : ''}" data-act="wlKind" data-arg="car">🏎️ AUTOS (${CAR_BODIES.length})</button>
            <button type="button" class="pc-chip${kind === 'house' ? ' on' : ''}" data-act="wlKind" data-arg="house">🏠 CASAS</button>
          </div>
          <div id="wlStudioPreview" class="wl-preview-stage">
            ${wrapTurntableHTML(`studio_${kind}`, renderFrontByKind(kind, effCfg), renderBackByKind(kind, effCfg))}
          </div>
          ${liveOnPlayerHTML}
          <div class="wl-buy-bar">
            <div>
              <span>${isScratch ? 'PIEZA ÚNICA 1/1 DESDE 0' : 'PRECIO DEL DISEÑO'}</span>
              <b class="wl-price">$${priceK.toFixed(1)}k</b>
            </div>
            <button type="button" class="btn${canAfford ? ' go' : ''}" data-act="wlBuyCustom" ${canAfford ? '' : 'disabled'}>${canAfford ? (isScratch ? 'FABRICAR 1/1 Y EQUIPAR' : 'COMPRAR Y EQUIPAR') : 'SALDO INSUFICIENTE'}</button>
          </div>
          <h4>MIS PIEZAS COMPRADAS (${ownedSame.length})${kind === 'chain' || kind === 'ring' ? ' · MULTI-EQUIPAR' : ''}</h4>
          <div class="pc-cal-list lf-list">
            ${ownedSame.length ? ownedSame.map((it) => {
              const isMulti = kind === 'chain' || kind === 'ring';
              const isOn = kind === 'chain'
                ? (w.equippedChains || []).includes(it.id)
                : kind === 'ring'
                  ? (w.equippedRings || []).includes(it.id)
                  : w.equipped[kind] === it.id;
              return `
              <div class="lf-row${isOn ? ' owned' : ''}">
                <div><strong>${esc(it.label)}</strong><p>Valor est.: $${it.valueK.toFixed(1)}k · Sem. ${it.boughtWeek}${kind === 'ring' ? ` · ${esc((RING_FINGERS.find((f) => f.id === it.cfg?.finger)?.name || 'Anular'))} ${it.cfg?.hand === 'right' ? 'Der.' : 'Izq.'}` : ''}</p></div>
                <div class="wl-btn-row">
                  ${kind === 'car' && isOn ? `<button type="button" class="btn go wl-mini-btn" data-act="wlWatchCarArrival">LLEGADA 🚗</button>` : ''}
                  ${isOn
                    ? (isMulti
                      ? `<button type="button" class="pc-chip on" data-act="wlUnequip" data-arg="${it.id}">✓ PUESTO · QUITAR</button>`
                      : `<b class="eco-badge ok">EQUIPADO</b>`)
                    : `<button type="button" class="pc-chip" data-act="wlEquip" data-arg="${it.id}">${isMulti ? 'PONER' : 'EQUIPAR'}</button>`}
                  <button type="button" class="pc-chip" data-act="wlSellCustom" data-arg="${it.id}">VENDER</button>
                </div>
              </div>
            `;
            }).join('') : `<p class="pc-muted">Aún no compras piezas en esta categoría.</p>`}
          </div>
        </section>
        <section class="pc-card wl-studio-right">
          <div class="wl-studio-head">
            <h3>${kind === 'house' ? 'PERSONALIZAR RESIDENCIA' : kind === 'chain' ? 'CADENA / JOYA (APILABLES)' : kind === 'ring' ? 'ANILLO PERSONALIZADO' : kind === 'car' ? 'AUTO DEPORTIVO' : 'RELOJ DE LUJO'}</h3>
            ${canScratch ? `
              <div class="wl-mode-switch">
                <button type="button" class="pc-chip${!isScratch ? ' on' : ''}" data-act="wlMode" data-arg="catalog">CATÁLOGO</button>
                <button type="button" class="pc-chip wl-scratch-tab${isScratch ? ' on' : ''}" data-act="wlMode" data-arg="scratch">✨ CREAR DE 0</button>
              </div>
            ` : ''}
          </div>
          ${controls}
        </section>
      </div>
    `;
  } else if (sub === 'bolsa') {
    content = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>BOLSA DE ACCIONES (DIVIDENDOS SEMANALES)</h3>
          <div class="wl-mkt-list">
            ${STOCK_CATALOG.map((s) => {
              const mkt = w.stockMarket[s.sym];
              const pos = w.stocks[s.sym];
              const prev = mkt.history.length > 1 ? mkt.history[mkt.history.length - 2] : mkt.price;
              const chg = prev > 0 ? ((mkt.price - prev) / prev) * 100 : 0;
              const up = chg >= 0;
              const pnl = pos ? (mkt.price - pos.avgPrice) * pos.shares : 0;
              return `
                <div class="wl-mkt-row">
                  <div class="wl-mkt-info">
                    <strong>${esc(s.sym)} <span>${esc(s.sector)}</span></strong>
                    <p>${esc(s.name)} · Div. ${s.divPct}%/sem</p>
                    ${pos ? `<small style="color:${pnl >= 0 ? '#4ade80' : '#f87171'}">Tienes ${pos.shares} (${pnl >= 0 ? '+' : ''}$${pnl.toFixed(1)}k)</small>` : ''}
                  </div>
                  ${renderSparklineSVG(mkt.history, up ? '#22c55e' : '#ef4444', 86, 26)}
                  <div class="wl-mkt-px">
                    <b>$${mkt.price.toFixed(2)}k</b>
                    <span style="color:${up ? '#4ade80' : '#f87171'}">${up ? '▲' : '▼'} ${Math.abs(chg).toFixed(1)}%</span>
                  </div>
                  <div class="wl-btn-row">
                    <button type="button" class="pc-chip" data-act="wlBuyStock" data-arg="${s.sym}:1">+1</button>
                    <button type="button" class="pc-chip" data-act="wlBuyStock" data-arg="${s.sym}:5">+5</button>
                    <button type="button" class="pc-chip" data-act="wlSellStock" data-arg="${s.sym}:1" ${pos ? '' : 'disabled'}>-1</button>
                    <button type="button" class="pc-chip" data-act="wlSellStock" data-arg="${s.sym}:9999" ${pos ? '' : 'disabled'}>TODO</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>
        <section class="pc-card">
          <h3>CRIPTOMONEDAS (ALTA VOLATILIDAD)</h3>
          <div class="wl-mkt-list">
            ${CRYPTO_CATALOG.map((c) => {
              const mkt = w.cryptoMarket[c.sym];
              const pos = w.crypto[c.sym];
              const prev = mkt.history.length > 1 ? mkt.history[mkt.history.length - 2] : mkt.price;
              const chg = prev > 0 ? ((mkt.price - prev) / prev) * 100 : 0;
              const up = chg >= 0;
              return `
                <div class="wl-mkt-row">
                  <div class="wl-mkt-info">
                    <strong>${esc(c.sym)}</strong>
                    <p>${esc(c.name)}</p>
                    ${pos ? `<small>Tienes ${pos.units} u.</small>` : ''}
                  </div>
                  ${renderSparklineSVG(mkt.history, up ? '#38bdf8' : '#f97316', 86, 26)}
                  <div class="wl-mkt-px">
                    <b>$${mkt.price.toFixed(2)}k</b>
                    <span style="color:${up ? '#4ade80' : '#f87171'}">${up ? '▲' : '▼'} ${Math.abs(chg).toFixed(1)}%</span>
                  </div>
                  <div class="wl-btn-row">
                    <button type="button" class="pc-chip" data-act="wlBuyCrypto" data-arg="${c.sym}:1">+1</button>
                    <button type="button" class="pc-chip" data-act="wlSellCrypto" data-arg="${c.sym}:1" ${pos ? '' : 'disabled'}>-1</button>
                    <button type="button" class="pc-chip" data-act="wlSellCrypto" data-arg="${c.sym}:9999" ${pos ? '' : 'disabled'}>TODO</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <h4>BONOS Y PLAZO FIJO (+1.6%/SEM SEGURO)</h4>
          <p class="pc-muted">Capital invertido: <b>$${w.bondsK.toFixed(1)}k</b> · Intereses ganados: <b>$${(w.bondInterestEarnedK || 0).toFixed(1)}k</b></p>
          <div class="pc-chips">
            <button type="button" class="pc-chip" data-act="wlBondIn" data-arg="25">DEPOSITAR $25k</button>
            <button type="button" class="pc-chip" data-act="wlBondIn" data-arg="100">DEPOSITAR $100k</button>
            <button type="button" class="pc-chip" data-act="wlBondOut" data-arg="25" ${w.bondsK >= 10 ? '' : 'disabled'}>RETIRAR $25k</button>
            <button type="button" class="pc-chip" data-act="wlBondOut" data-arg="99999" ${w.bondsK > 0 ? '' : 'disabled'}>RETIRAR TODO</button>
          </div>
          <h4>PRÉSTAMOS E HIPOTECAS (${w.loanRatePct}%/SEM)</h4>
          <p class="pc-muted">Deuda actual: <b style="color:${w.loanK > 0 ? '#f87171' : '#4ade80'}">$${w.loanK.toFixed(1)}k</b> (puedes pedir crédito para comprar viviendas o acciones).</p>
          <div class="pc-chips">
            <button type="button" class="pc-chip" data-act="wlLoan" data-arg="50">PEDIR $50k</button>
            <button type="button" class="pc-chip" data-act="wlLoan" data-arg="150">PEDIR $150k</button>
            <button type="button" class="pc-chip" data-act="wlRepay" data-arg="50" ${w.loanK > 0 ? '' : 'disabled'}>PAGAR $50k</button>
            <button type="button" class="pc-chip" data-act="wlRepay" data-arg="99999" ${w.loanK > 0 ? '' : 'disabled'}>SALDAR</button>
          </div>
        </section>
      </div>
    `;
  } else if (sub === 'inmo') {
    content = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>COMPRAR VIVIENDAS PARA ARRENDAR</h3>
          <div class="pc-cal-list lf-list">
            ${PROPERTY_CATALOG.map((pr) => {
              const afford = op.balanceK >= pr.costK;
              return `
                <div class="lf-row">
                  <div>
                    <strong>${pr.icon} ${esc(pr.name)} <span>${esc(pr.city)}</span></strong>
                    <p>Alquiler base: <b>$${pr.baseRentK}k/sem</b> · Mant.: -$${pr.maintK}k · Ocupación base ${Math.round(pr.occBase * 100)}%</p>
                  </div>
                  <button type="button" class="btn${afford ? ' go' : ''}" data-act="wlBuyProp" data-arg="${pr.id}" ${afford ? '' : 'disabled'}>$${pr.costK}k</button>
                </div>
              `;
            }).join('')}
          </div>
        </section>
        <section class="pc-card">
          <h3>MIS PROPIEDADES EN ALQUILER (${w.properties.length})</h3>
          <p class="pc-muted">Renta neta estimada: <b style="color:#4ade80">+$${sum.weeklyRentEstK.toFixed(1)}k/sem</b> · Total cobrado: <b>$${(w.rentCollectedTotalK || 0).toFixed(1)}k</b></p>
          <div class="pc-cal-list lf-list">
            ${w.properties.length ? w.properties.map((pr) => {
              const occ = Math.round(getPropertyOccupancy(pr) * 100);
              const curRent = (pr.baseRentK * pr.rentMult).toFixed(1);
              const upCost = (pr.valueK * 0.22).toFixed(0);
              return `
                <div class="wl-prop-card">
                  <div class="wl-prop-top">
                    <strong>${pr.icon} ${esc(pr.name)} <span>Nv.${pr.level}/5 · ${esc(pr.city)}</span></strong>
                    <b>Valor $${pr.valueK.toFixed(0)}k</b>
                  </div>
                  <p>Alquiler: <b>$${curRent}k/sem</b> · Ocupación est.: <b>${occ}%</b> · Cobrado: $${(pr.totalCollectedK || 0).toFixed(1)}k</p>
                  <div class="pc-chips">
                    <button type="button" class="pc-chip${pr.rentMult <= 0.85 ? ' on' : ''}" data-act="wlSetRent" data-arg="${pr.id}:0.8">ECONÓMICO (80%)</button>
                    <button type="button" class="pc-chip${pr.rentMult > 0.85 && pr.rentMult < 1.15 ? ' on' : ''}" data-act="wlSetRent" data-arg="${pr.id}:1.0">JUSTO (100%)</button>
                    <button type="button" class="pc-chip${pr.rentMult >= 1.15 && pr.rentMult < 1.35 ? ' on' : ''}" data-act="wlSetRent" data-arg="${pr.id}:1.25">PREMIUM (125%)</button>
                    <button type="button" class="pc-chip${pr.rentMult >= 1.35 ? ' on' : ''}" data-act="wlSetRent" data-arg="${pr.id}:1.45">LUJO (145%)</button>
                  </div>
                  <div class="wl-btn-row" style="margin-top:6px">
                    <button type="button" class="btn" data-act="wlUpProp" data-arg="${pr.id}" ${pr.level >= 5 ? 'disabled' : ''}>RENOVAR ($${upCost}k)</button>
                    <button type="button" class="btn warn" data-act="wlSellProp" data-arg="${pr.id}">VENDER</button>
                  </div>
                </div>
              `;
            }).join('') : `<p class="pc-muted">Aún no tienes viviendas en alquiler. Compra tu primera propiedad o pide un préstamo hipotecario en Banca.</p>`}
          </div>
        </section>
      </div>
    `;
  } else if (sub === 'negocios') {
    const br = w.personalBrand;
    const brandObj = br.active ? br : { name: `${career.player?.short || 'PRO'}10`, color: '#eab308', accent: '#0f172a', emblem: 'crown', level: 1 };
    content = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>NEGOCIOS Y FRANQUICIAS</h3>
          <div class="pc-cal-list lf-list">
            ${BUSINESS_CATALOG.map((b) => `
              <div class="lf-row">
                <div><strong>${b.icon} ${esc(b.name)}</strong><p>Genera <b>+$${b.weeklyK}k/sem</b> (ampliable a Nv.${b.maxLvl})</p></div>
                <button type="button" class="btn${op.balanceK >= b.costK ? ' go' : ''}" data-act="wlBuyBiz" data-arg="${b.id}" ${op.balanceK >= b.costK ? '' : 'disabled'}>$${b.costK}k</button>
              </div>
            `).join('')}
          </div>
          ${w.businesses.length ? `<h4>MIS NEGOCIOS</h4><div class="pc-cal-list lf-list">${w.businesses.map((b) => `
            <div class="lf-row owned">
              <div><strong>${b.icon} ${esc(b.name)} <span>Nv.${b.level}/${b.maxLvl}</span></strong><p>+$${b.weeklyK.toFixed(1)}k/sem · Valor $${b.valueK.toFixed(0)}k</p></div>
              <div class="wl-btn-row">
                <button type="button" class="pc-chip" data-act="wlUpBiz" data-arg="${b.id}" ${b.level >= b.maxLvl ? 'disabled' : ''}>AMPLIAR</button>
                <button type="button" class="pc-chip" data-act="wlSellBiz" data-arg="${b.id}">VENDER</button>
              </div>
            </div>
          `).join('')}</div>` : ''}
          <h4>EQUIPO DE E-SPORTS</h4>
          <div class="lf-row${w.esports.owned ? ' owned' : ''}">
            <div>
              <strong>🎮 ${w.esports.owned ? esc(w.esports.name) + ` (Nv.${w.esports.level})` : 'Fundar Club de E-Sports'}</strong>
              <p>${w.esports.owned ? `Premios ganados: $${(w.esports.totalPrizeK || 0).toFixed(1)}k · Opción de mejorar roster.` : 'Compite cada semana por premios en torneos digitales.'}</p>
            </div>
            <button type="button" class="btn go" data-act="wlEsports">${w.esports.owned ? `MEJORAR ($${55 * w.esports.level}k)` : 'FUNDAR ($85k)'}</button>
          </div>
        </section>
        <section class="pc-card">
          <h3>MARCA PERSONAL DE ROPA / BOTINES (360°)</h3>
          <div class="wl-brand-editor">
            <div id="wlBrandPreview" class="wl-brand-tt">
              ${wrapTurntableHTML('brand_edit', renderBrandBadgeSVG(brandObj), renderBrandBadgeBackSVG(brandObj), { compact: true })}
            </div>
            <div style="flex:1">
              <input type="text" id="wlBrandName" class="wl-input" maxlength="16" placeholder="Nombre de tu marca" value="${esc(br.name || `${career.player?.short || 'PRO'}10`)}">
              <div class="pc-chips" style="margin-top:6px">
                ${['crown', 'star', 'bolt', 'shield'].map((em) => `<button type="button" class="pc-chip${(br.emblem || 'crown') === em ? ' on' : ''}" data-act="wlBrandEmblem" data-arg="${em}">${em === 'crown' ? '♛' : em === 'star' ? '★' : em === 'bolt' ? '⚡' : '◆'}</button>`).join('')}
              </div>
              <div class="wl-btn-row" style="margin-top:6px">
                <button type="button" class="btn go" data-act="wlSaveBrand">${br.active ? 'ACTUALIZAR MARCA' : 'LANZAR ($90k)'}</button>
                ${br.active && br.level < 5 ? `<button type="button" class="btn" data-act="wlUpBrand">EXP. Nv.${br.level + 1} ($${80 * br.level}k)</button>` : ''}
              </div>
            </div>
          </div>
          <h4>FUNDACIÓN BENÉFICA (KARMA ${w.foundation?.karma || 0})</h4>
          <div class="pc-chips">${FOUNDATION_TIERS.map((f) => `
            <button type="button" class="pc-chip" data-act="wlDonate" data-arg="${f.id}">${esc(f.name)} ($${f.costK}k · +${f.fame} Fama)</button>
          `).join('')}</div>
          <h4>SUBASTA DE ARTE Y COLECCIONABLES</h4>
          <div class="pc-cal-list lf-list">
            ${ART_CATALOG.map((a) => {
              const own = w.artOwned.find((x) => x.artId === a.id);
              return `<div class="lf-row${own ? ' owned' : ''}">
                <div><strong>🖼️ ${esc(a.name)}</strong><p>${esc(a.artist)} · +${a.fame} Fama${own ? ` · Valor $${own.valueK.toFixed(1)}k` : ''}</p></div>
                ${own ? `<button type="button" class="pc-chip" data-act="wlSellArt" data-arg="${own.id}">SUBASTAR</button>` : `<button type="button" class="btn" data-act="wlBuyArt" data-arg="${a.id}">$${a.costK}k</button>`}
              </div>`;
            }).join('')}
            ${COLLECTIBLE_CATALOG.map((c) => {
              const own = w.collectiblesOwned.find((x) => x.colId === c.id);
              return `<div class="lf-row${own ? ' owned' : ''}">
                <div><strong>👟 ${esc(c.name)}</strong><p>Edición limitada · +${c.fame} Fama${own ? ` · Valor $${own.valueK.toFixed(1)}k` : ''}</p></div>
                ${own ? `<button type="button" class="pc-chip" data-act="wlSellCol" data-arg="${own.id}">VENDER</button>` : `<button type="button" class="btn" data-act="wlBuyCol" data-arg="${c.id}">$${c.costK}k</button>`}
              </div>`;
            }).join('')}
          </div>
        </section>
      </div>
    `;
  } else {
    content = `
      <div class="pc-grid2 pc-hub-cols">
        <section class="pc-card">
          <h3>STAFF DE ÉLITE Y SEGURO PATRIMONIAL</h3>
          <div class="pc-cal-list lf-list">
            ${STAFF_CATALOG.map((s) => {
              const hired = w.staff.includes(s.id);
              return `<div class="lf-row${hired ? ' owned' : ''}">
                <div><strong>${s.icon} ${esc(s.name)} <span>$${s.weeklyK}k/sem</span></strong><p>${esc(s.desc)}</p></div>
                <button type="button" class="btn${hired ? ' warn' : ' go'}" data-act="wlStaff" data-arg="${s.id}">${hired ? 'DESPEDIR' : `CONTRATAR ($${s.hireK}k)`}</button>
              </div>`;
            }).join('')}
            <div class="lf-row${w.insurance ? ' owned' : ''}">
              <div><strong>🛡️ Seguro Patrimonial Total <span>$2.5k/sem</span></strong><p>Protege tus casas, autos, flota y cuentas contra incidentes.</p></div>
              <button type="button" class="btn${w.insurance ? ' warn' : ' go'}" data-act="wlIns">${w.insurance ? 'DESACTIVAR' : 'ACTIVAR'}</button>
            </div>
          </div>
          <h4>PATROCINIOS VIP ADICIONALES (FAMA ${fame}%)</h4>
          <div class="pc-cal-list lf-list">
            ${VIP_DEALS.map((d) => {
              const done = w.vipSponsors.includes(d.id);
              const ok = fame >= d.minFame;
              return `<div class="lf-row${done ? ' owned' : ''}">
                <div><strong>${d.icon} ${esc(d.brand)} <span>+$${d.weeklyK}k/sem</span></strong><p>${esc(d.category)} · Prima $${d.bonusK}k · Req. Fama ${d.minFame}</p></div>
                ${done ? `<b class="eco-badge ok">FIRMADO</b>` : `<button type="button" class="btn${ok ? ' go' : ''}" data-act="wlVip" data-arg="${d.id}" ${ok ? '' : 'disabled'}>${ok ? 'FIRMAR' : `FAMA ${d.minFame}`}</button>`}
              </div>`;
            }).join('')}
          </div>
        </section>
        <section class="pc-card">
          <h3>FLOTA PRIVADA: JET Y YATE</h3>
          <div class="pc-cal-list lf-list">
            ${JET_MODELS.map((j) => {
              const own = w.jet?.modelId === j.id;
              return `<div class="lf-row${own ? ' owned' : ''}">
                <div><strong>🛩️ ${esc(j.name)}</strong><p>+$${j.upkeepK}k/sem mant. · +${j.fitness} energía/sem · +${j.fame} Fama</p></div>
                ${own ? `<b class="eco-badge ok">TU JET</b>` : `<button type="button" class="btn" data-act="wlJet" data-arg="${j.id}">$${j.costK}k</button>`}
              </div>`;
            }).join('')}
            ${YACHT_MODELS.map((y) => {
              const own = w.yacht?.modelId === y.id;
              return `<div class="lf-row${own ? ' owned' : ''}">
                <div><strong>🛥️ ${esc(y.name)}</strong><p>+$${y.upkeepK}k/sem mant. · +${y.morale} moral/sem · +${y.fame} Fama</p></div>
                ${own ? `<b class="eco-badge ok">TU YATE</b>` : `<button type="button" class="btn" data-act="wlYacht" data-arg="${y.id}">$${y.costK}k</button>`}
              </div>`;
            }).join('')}
          </div>
          <h4>MASCOTAS DE ÉLITE Y CUADRA HÍPICA</h4>
          <div class="pc-chips">${PET_CATALOG.map((pt) => `
            <button type="button" class="pc-chip" data-act="wlPet" data-arg="${pt.id}">${pt.icon} ${esc(pt.name)} ($${pt.costK}k)</button>
          `).join('')}</div>
          ${w.pets.length ? `<p class="pc-muted">Activos: ${w.pets.map((x) => `${x.icon} ${esc(x.name)}`).join(' · ')}</p>` : ''}
          <h4>VIAJES Y VACACIONES EXCLUSIVAS (${w.vacationsTaken || 0})</h4>
          <div class="pc-cal-list lf-list">
            ${VACATION_CATALOG.map((v) => `
              <div class="lf-row">
                <div><strong>${v.icon} ${esc(v.name)}</strong><p>+${v.fitness} energía · +${v.morale} moral · +${(v.followers / 1000).toFixed(1)}k seguidores</p></div>
                <button type="button" class="btn go" data-act="wlVac" data-arg="${v.id}">$${v.costK}k</button>
              </div>
            `).join('')}
          </div>
        </section>
      </div>
    `;
  }

  return `${banner}<div class="wl-body">${content}</div>`;
}

function drawWireframeStamp(ctx, kind, color) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 'car') {
    ctx.beginPath();
    ctx.moveTo(30, 108); ctx.lineTo(44, 80); ctx.lineTo(106, 68);
    ctx.lineTo(148, 44); ctx.lineTo(222, 46); ctx.lineTo(260, 74);
    ctx.lineTo(292, 86); ctx.lineTo(292, 108); ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(92, 110, 22, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(232, 110, 22, 0, Math.PI * 2); ctx.stroke();
  } else if (kind === 'chain') {
    ctx.beginPath();
    ctx.moveTo(76, 8); ctx.bezierCurveTo(74, 72, 118, 92, 160, 92);
    ctx.bezierCurveTo(202, 92, 246, 72, 244, 8); ctx.stroke();
    ctx.beginPath(); ctx.arc(160, 120, 26, 0, Math.PI * 2); ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(15,23,42,0.18)';
    ctx.strokeRect(136, 6, 48, 30);
    ctx.strokeRect(136, 124, 48, 30);
    ctx.beginPath(); ctx.arc(160, 80, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(160, 80, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(160, 80); ctx.lineTo(160, 56); ctx.moveTo(160, 80); ctx.lineTo(182, 72); ctx.stroke();
  }
  ctx.restore();
}

function drawStarShape(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.38;
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(ang) * rad;
    const y = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function bindScratchCanvas(root, st, career) {
  const canvas = root.querySelector('#wlScratchCanvas');
  if (!canvas) return;
  const kind = st.wlKind;
  const sc = ensureScratchState(st, kind, career);
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;

  const paintExisting = () => {
    ctx.clearRect(0, 0, W, H);
    if (sc.dataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, W, H);
        ctx.drawImage(img, 0, 0, W, H);
      };
      img.src = sc.dataUrl;
    }
  };
  paintExisting();

  const syncPreview = () => {
    const cfg = buildEffectiveDraft(st, kind, career);
    updateTurntableFaces(root, `studio_${kind}`, renderFrontByKind(kind, cfg), renderBackByKind(kind, cfg));
  };

  const sizeInp = root.querySelector('#wlScSize');
  const sizeVal = root.querySelector('#wlScSizeVal');
  if (sizeInp) {
    sizeInp.addEventListener('input', () => {
      sc.size = Number(sizeInp.value) || 6;
      if (sizeVal) sizeVal.textContent = String(sc.size);
    });
  }

  const nameInp = root.querySelector('#wlScratchName');
  if (nameInp) {
    nameInp.addEventListener('input', () => {
      sc.label = nameInp.value;
      syncPreview();
    });
  }

  let drawing = false;
  let startX = 0;
  let startY = 0;
  let snapData = null;

  const getPt = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * W,
      y: ((e.clientY - r.top) / Math.max(1, r.height)) * H,
    };
  };

  const setupStroke = () => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = sc.size || 6;
    if (sc.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.shadowBlur = 0;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = sc.color;
      ctx.fillStyle = sc.color;
      ctx.shadowColor = sc.glow ? sc.color : 'transparent';
      ctx.shadowBlur = sc.glow ? Math.max(4, sc.size * 0.9) : 0;
    }
  };

  const pushHistory = () => {
    sc.history.push(sc.dataUrl || '');
    if (sc.history.length > 20) sc.history.shift();
  };

  const commit = () => {
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    sc.dataUrl = canvas.toDataURL('image/png');
    syncPreview();
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    pushHistory();
    drawing = true;
    const pt = getPt(e);
    startX = pt.x;
    startY = pt.y;
    snapData = ctx.getImageData(0, 0, W, H);
    setupStroke();
    if (sc.tool === 'star') {
      drawStarShape(ctx, pt.x, pt.y, Math.max(6, sc.size * 2.2));
      if (sc.mirror) drawStarShape(ctx, W - pt.x, pt.y, Math.max(6, sc.size * 2.2));
      drawing = false;
      commit();
      return;
    }
    if (sc.tool === 'brush' || sc.tool === 'eraser') {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, (sc.size || 6) / 2, 0, Math.PI * 2);
      ctx.fill();
      if (sc.mirror) {
        ctx.beginPath();
        ctx.arc(W - pt.x, pt.y, (sc.size || 6) / 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const pt = getPt(e);
    setupStroke();
    if (sc.tool === 'brush' || sc.tool === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      if (sc.mirror) {
        ctx.beginPath();
        ctx.moveTo(W - startX, startY);
        ctx.lineTo(W - pt.x, pt.y);
        ctx.stroke();
      }
      startX = pt.x;
      startY = pt.y;
    } else if (snapData) {
      ctx.putImageData(snapData, 0, 0);
      setupStroke();
      if (sc.tool === 'line') {
        ctx.beginPath(); ctx.moveTo(startX, startY); ctx.lineTo(pt.x, pt.y); ctx.stroke();
        if (sc.mirror) {
          ctx.beginPath(); ctx.moveTo(W - startX, startY); ctx.lineTo(W - pt.x, pt.y); ctx.stroke();
        }
      } else if (sc.tool === 'rect') {
        ctx.strokeRect(startX, startY, pt.x - startX, pt.y - startY);
        if (sc.mirror) ctx.strokeRect(W - startX, startY, -(pt.x - startX), pt.y - startY);
      } else if (sc.tool === 'circle') {
        const r = Math.hypot(pt.x - startX, pt.y - startY);
        ctx.beginPath(); ctx.arc(startX, startY, r, 0, Math.PI * 2); ctx.stroke();
        if (sc.mirror) {
          ctx.beginPath(); ctx.arc(W - startX, startY, r, 0, Math.PI * 2); ctx.stroke();
        }
      }
    }
  });

  const endDraw = (e) => {
    if (!drawing) return;
    drawing = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    commit();
  };
  canvas.addEventListener('pointerup', endDraw);
  canvas.addEventListener('pointercancel', endDraw);
}

export function bindWealthLiveInputs(ui, career) {
  const root = document.getElementById('ui');
  if (!root) return;
  const st = ensureUiState(ui, career);
  root.querySelectorAll('[data-wl-text]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const [kind, field] = inp.getAttribute('data-wl-text').split(':');
      if (!st.wlDrafts[kind]) return;
      st.wlDrafts[kind][field] = inp.value;
      if (st.wlKind === kind) {
        const cfg = buildEffectiveDraft(st, kind, career);
        updateTurntableFaces(root, `studio_${kind}`, renderFrontByKind(kind, cfg), renderBackByKind(kind, cfg));
      }
    });
  });
  const brandInp = root.querySelector('#wlBrandName');
  if (brandInp) {
    brandInp.addEventListener('input', () => {
      const w = ensureWealthState(career);
      const bObj = {
        name: brandInp.value || `${career.player?.short || 'PRO'}10`,
        color: w.personalBrand?.color || '#eab308',
        accent: w.personalBrand?.accent || '#0f172a',
        emblem: w.personalBrand?.emblem || 'crown',
        level: w.personalBrand?.level || 1,
      };
      updateTurntableFaces(root, 'brand_edit', renderBrandBadgeSVG(bObj), renderBrandBadgeBackSVG(bObj));
    });
  }
  bindScratchCanvas(root, st, career);
  bindAllTurntables(root);
}

export function createWealthActions(ui, career, g, rerender, onPreviewCar = null) {
  const st = ensureUiState(ui, career);
  const done = (r) => {
    savePlayerCareer(career);
    if (r?.ok) g.audio.ui('ok');
    rerender(r?.msg || '');
  };
  return {
    wlSub: (s) => { st.wlSub = s; rerender(''); },
    wlKind: (k) => { st.wlKind = k; rerender(''); },
    wlMode: (m) => {
      if (!st.wlMode) st.wlMode = {};
      st.wlMode[st.wlKind] = m;
      if (m === 'scratch') ensureScratchState(st, st.wlKind, career);
      rerender('');
    },
    wlGoStudio: (k) => { st.wlSub = 'estudio'; st.wlKind = k; rerender(''); },
    wlSet: (arg) => {
      const idx = arg.indexOf(':');
      const field = arg.slice(0, idx);
      const val = arg.slice(idx + 1);
      st.wlDrafts[st.wlKind][field] = val;
      rerender('');
    },
    wlSetNum: (arg) => {
      const [field, val] = arg.split(':');
      st.wlDrafts[st.wlKind][field] = Number(val);
      rerender('');
    },
    wlToggleBool: (field) => {
      st.wlDrafts[st.wlKind][field] = !st.wlDrafts[st.wlKind][field];
      rerender('');
    },
    wlToggleAm: (amId) => {
      const cur = st.wlDrafts.house.amenities || [];
      st.wlDrafts.house.amenities = cur.includes(amId) ? cur.filter((x) => x !== amId) : [...cur, amId];
      rerender('');
    },
    wlScTool: (t) => { ensureScratchState(st, st.wlKind, career).tool = t; rerender(''); },
    wlScColor: (c) => { ensureScratchState(st, st.wlKind, career).color = c; rerender(''); },
    wlScTier: (t) => { ensureScratchState(st, st.wlKind, career).tier = t; rerender(''); },
    wlScToggle: (f) => {
      const sc = ensureScratchState(st, st.wlKind, career);
      sc[f] = !sc[f];
      rerender('');
    },
    wlScUndo: () => {
      const sc = ensureScratchState(st, st.wlKind, career);
      if (sc.history.length) sc.dataUrl = sc.history.pop() || '';
      rerender('');
    },
    wlScClear: () => {
      const sc = ensureScratchState(st, st.wlKind, career);
      sc.history.push(sc.dataUrl || '');
      sc.dataUrl = '';
      rerender('');
    },
    wlScStamp: () => {
      const sc = ensureScratchState(st, st.wlKind, career);
      const cv = document.createElement('canvas');
      cv.width = 320; cv.height = 160;
      const ctx = cv.getContext('2d');
      if (sc.dataUrl) {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, 0, 0, 320, 160);
          drawWireframeStamp(ctx, st.wlKind, sc.color || '#f5c542');
          sc.history.push(sc.dataUrl || '');
          sc.dataUrl = cv.toDataURL('image/png');
          rerender('Plantilla base cargada.');
        };
        img.src = sc.dataUrl;
      } else {
        drawWireframeStamp(ctx, st.wlKind, sc.color || '#f5c542');
        sc.history.push('');
        sc.dataUrl = cv.toDataURL('image/png');
        rerender('Plantilla base cargada.');
      }
    },
    wlBuyCustom: () => {
      const cfg = buildEffectiveDraft(st, st.wlKind, career);
      const r = buyCustomItem(career, st.wlKind, cfg);
      savePlayerCareer(career);
      if (r?.ok) {
        g.audio.ui('ok');
        const cinMap = { car: 'car_arrival', house: 'house_reveal', watch: 'bling_showcase', chain: 'bling_showcase' };
        const cinId = cinMap[st.wlKind];
        if (cinId && typeof onPreviewCar === 'function') {
          onPreviewCar(r.msg || '¡Nueva pieza estrenada!', cinId);
          return;
        }
      }
      rerender(r?.msg || '');
    },
    wlWatchCarArrival: () => {
      if (typeof onPreviewCar === 'function') {
        g.audio.ui('ok');
        onPreviewCar('¡Gran entrada al estadio con tu auto!', 'car_arrival');
      }
    },
    wlEquip: (id) => done(equipCustomItem(career, id)),
    wlUnequip: (id) => done(unequipCustomItem(career, id)),
    wlSellCustom: (id) => done(sellCustomItem(career, id)),
    wlBuyStock: (arg) => { const [s, n] = arg.split(':'); done(buyStock(career, s, Number(n))); },
    wlSellStock: (arg) => { const [s, n] = arg.split(':'); done(sellStock(career, s, Number(n))); },
    wlBuyCrypto: (arg) => { const [s, n] = arg.split(':'); done(buyCrypto(career, s, Number(n))); },
    wlSellCrypto: (arg) => { const [s, n] = arg.split(':'); done(sellCrypto(career, s, Number(n))); },
    wlBondIn: (amt) => done(depositBond(career, Number(amt))),
    wlBondOut: (amt) => done(withdrawBond(career, Number(amt))),
    wlLoan: (amt) => done(takeLoan(career, Number(amt))),
    wlRepay: (amt) => done(repayLoan(career, Number(amt))),
    wlBuyProp: (id) => done(buyProperty(career, id)),
    wlSetRent: (arg) => { const [id, m] = arg.split(':'); done(setPropertyRent(career, id, Number(m))); },
    wlUpProp: (id) => done(upgradeProperty(career, id)),
    wlSellProp: (id) => done(sellProperty(career, id)),
    wlBuyBiz: (id) => done(buyBusiness(career, id)),
    wlUpBiz: (id) => done(upgradeBusiness(career, id)),
    wlSellBiz: (id) => done(sellBusiness(career, id)),
    wlEsports: () => done(investEsports(career)),
    wlBrandEmblem: (em) => {
      const w = ensureWealthState(career);
      w.personalBrand.emblem = em;
      savePlayerCareer(career);
      rerender('');
    },
    wlSaveBrand: () => {
      const w = ensureWealthState(career);
      const inp = document.getElementById('wlBrandName');
      const name = inp ? inp.value : w.personalBrand.name;
      const r = savePersonalBrand(career, name, w.personalBrand.color || '#eab308', w.personalBrand.accent || '#0f172a', w.personalBrand.emblem || 'crown');
      savePlayerCareer(career);
      if (r?.ok) {
        g.audio.ui('ok');
        if (typeof onPreviewCar === 'function') {
          onPreviewCar(r.msg || '¡Marca lanzada!', 'brand_shoot');
          return;
        }
      }
      rerender(r?.msg || '');
    },
    wlUpBrand: () => done(upgradePersonalBrand(career)),
    wlDonate: (id) => done(donateFoundation(career, id)),
    wlBuyArt: (id) => done(buyArt(career, id)),
    wlSellArt: (id) => done(sellArt(career, id)),
    wlBuyCol: (id) => done(buyCollectible(career, id)),
    wlSellCol: (id) => done(sellCollectible(career, id)),
    wlStaff: (id) => done(toggleStaff(career, id)),
    wlIns: () => done(toggleInsurance(career)),
    wlVip: (id) => done(signVipSponsor(career, id)),
    wlJet: (id) => {
      const r = buyJet(career, id);
      savePlayerCareer(career);
      if (r?.ok) {
        g.audio.ui('ok');
        if (typeof onPreviewCar === 'function') {
          onPreviewCar(r.msg || '¡Jet privado listo!', 'jet_arrival');
          return;
        }
      }
      rerender(r?.msg || '');
    },
    wlYacht: (id) => {
      const r = buyYacht(career, id);
      savePlayerCareer(career);
      if (r?.ok) {
        g.audio.ui('ok');
        if (typeof onPreviewCar === 'function') {
          onPreviewCar(r.msg || '¡Superyate VIP listo!', 'yacht_party');
          return;
        }
      }
      rerender(r?.msg || '');
    },
    wlPet: (id) => done(buyPet(career, id)),
    wlVac: (id) => done(takeVacation(career, id)),
  };
}
