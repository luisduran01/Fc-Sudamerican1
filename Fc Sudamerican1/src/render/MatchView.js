// Vista 3D del partido: monta la escena (estadio, figuras, balón, marcas) y
// la dibuja a partir de "fotogramas" de simulación, ya sean en directo o de
// una repetición. No contiene reglas ni lógica de juego.

import { lerp, lerpAngle, angDiff, clamp, hexToRgb } from '../core/MathUtils.js';
import { BALL, PITCH, FUTSAL_PITCH, resolveTurf } from '../core/Config.js';
import { turfWearAt } from '../match/Physics.js';
import {
  createCenterPitchCrestTexture,
  createSparkFlareTexture,
  createWeatherGlintTexture,
  createPenaltyBoxStripeTexture,
  createGoalLineGlowTexture,
  createPlayerRingChevronTexture,
  createPassArrowPivotTexture,
  createSetPieceLandingPivotTexture,
} from './FreeAssets.js';
import { REFEREE_KIT } from '../data/TeamsData.js';
import { FRAME_SIZE, HEADER, STRIDE, ENTITIES } from '../match/Replay.js';
import * as M from './Mat4.js';
import { Scene, Camera } from './GL.js';
import { unitSphere, groundQuad, billboardQuad, unitBox } from './Geo.js';
import { ballTexture, blobTexture, markersTexture, kitAtlas, drawScoreboard } from './Textures.js';
import { buildStadium, buildFutsalArena, environment, futsalEnvironment, updateGlow } from './Stadium.js';
import { Figures, makeLook } from './PlayerModel.js';
import { CameraDirector } from './Camera.js';

const T = M.create(), Q = M.create();
const BALL_VIS = BALL.R * 1.18;

/** Datos que necesita la vista a partir de un partido. */
export function viewSetup(match, weather, quality) {
  if (typeof weather === 'boolean') weather = weather ? 'noche' : 'soleado';
  const roster = match.roster.map((p) => ({
    data: p.data,
    kit: p.isGK ? p.team.gkKit : p.team.kit,
    team: p.team.data,
    isGK: p.isGK,
  }));
  const bench = match.teams.map((t) => (t.initialBench || t.bench || []).map((b) => ({
    data: b,
    kit: b.role === 'GK' ? t.gkKit : t.kit,
    team: t.data,
    isGK: b.role === 'GK',
  })));
  return {
    home: match.teams[0].data, away: match.teams[1].data,
    awayKit: match.teams[1].kit,
    roster, bench, weather: weather || 'soleado',
    turfCondition: match.turf || 'auto',
    ballStyle: match.ballStyle || 'clasico',
    altitudeM: Number(match.altitudeM) || 50,
    isFutsal: !!match.isFutsal,
    quality,
  };
}

export class MatchView {
  constructor(renderer, setup) {
    const r = renderer;
    this.r = r;
    this.setup = setup;
    const qp = (setup.quality && typeof setup.quality === 'object') ? setup.quality : null;
    const qNum = qp ? qp.crowd : (setup.quality ?? 1);
    this.qPreset = qp;
    this.animDetail = qp ? qp.animDetail : (qNum >= 0.9 ? 2 : qNum >= 0.5 ? 1 : 0);
    this.clothEnabled = qp ? qp.cloth !== false : qNum >= 0.35;
    this.fxCap = qp ? (qp.fxCap || 420) : 720;
    this.scene = new Scene();
    this.cam = new Camera();
    this.director = new CameraDirector(this.cam);
    this.isFutsal = !!setup.isFutsal;
    this.director.futsalMode = this.isFutsal;
    this.env = this.isFutsal ? futsalEnvironment() : environment(setup.weather);
    this.turf = resolveTurf(setup.turfCondition || 'auto', setup.weather);
    this.stadium = (this.isFutsal ? buildFutsalArena : buildStadium)(r, this.scene, {
      home: setup.home, away: setup.away, weather: setup.weather, night: this.isFutsal || setup.weather === 'noche',
      quality: qNum,
      pitchSize: qp ? qp.pitchSize : undefined,
      aniso: qp ? qp.aniso : undefined,
      precipScale: qp ? qp.precipScale : undefined,
      tifo: qp ? qp.tifo : undefined,
      awayColor: setup.awayKit ? setup.awayKit.shirt : undefined, awayKit: setup.awayKit,
    });

    // Camisetas: 22 titulares + suplentes + árbitro + 2 asistentes
    const entries = setup.roster.map((e) => ({ kit: e.kit, number: e.data.number, name: e.data.short, team: e.team }));
    const benchOffsets = [entries.length, 0];
    const benchList0 = (setup.bench && setup.bench[0]) || [];
    for (const e of benchList0) entries.push({ kit: e.kit, number: e.data.number, name: e.data.short, team: e.team });
    benchOffsets[1] = entries.length;
    const benchList1 = (setup.bench && setup.bench[1]) || [];
    for (const e of benchList1) entries.push({ kit: e.kit, number: e.data.number, name: e.data.short, team: e.team });
    const refOffset = entries.length;
    for (let i = 0; i < 3; i++) entries.push({ kit: REFEREE_KIT, number: '' });
    const atlasCell = qp ? qp.atlasCell : (qNum >= 1 ? 384 : 192);
    const atlas = kitAtlas(entries, atlasCell);
    this.atlasTex = r.texture(atlas.canvas, { aniso: qp ? Math.min(4, qp.aniso) : 4 });
    this.figures = new Figures(r, this.scene, this.atlasTex, ENTITIES + 2);
    this.looks = setup.roster.map((e, i) => {
      const l = makeLook(e.data, e.kit, atlas.rects[i], e.isGK, i);
      if (this.isFutsal) l.futsal = true;
      return l;
    });
    this.benchLooks = [
      benchList0.map((e, i) => {
        const l = makeLook(e.data, e.kit, atlas.rects[benchOffsets[0] + i], e.isGK, i + 30);
        if (this.isFutsal) l.futsal = true;
        return l;
      }),
      benchList1.map((e, i) => {
        const l = makeLook(e.data, e.kit, atlas.rects[benchOffsets[1] + i], e.isGK, i + 50);
        if (this.isFutsal) l.futsal = true;
        return l;
      }),
    ];
    while (this.looks.length < 22) this.looks.push(null);
    const refData = { height: 1, skin: '#d9a57e', hair: '#22201c', hairStyle: 0, number: 0 };
    for (let i = 0; i < 3; i++) {
      const look = makeLook({ ...refData, hairStyle: i === 1 ? 1 : 0 }, REFEREE_KIT, atlas.rects[refOffset + i], false, i + 3);
      look.boots = [0.08, 0.08, 0.09];
      if (this.isFutsal) look.futsal = true;
      if (i > 0) look.flag = i === 1 ? [0.95, 0.85, 0.1] : [0.95, 0.3, 0.1];
      this.looks.push(look);
    }

    // Balón (+ estela para tiros potentes; naranja en nieve o estilos desbloqueables)
    this.ballGeo = r.geometry(unitSphere(20, 14));
    this.ballBatch = r.batch(this.ballGeo, 16);
    this.scene.add({ geo: this.ballGeo, batch: this.ballBatch, mat: { map: r.texture(ballTexture(setup.weather === 'nieve', setup.ballStyle || 'clasico'), { aniso: 4 }), spec: 0.45 }, castShadow: true });
    this.ballQ = [0, 0, 0, 1];
    this.ballLast = null;
    this.ballTrail = [];

    // Orbes de power-ups y dianas 3D
    this.puGeo = r.geometry(unitSphere(12, 8));
    this.puBatch = r.batch(this.puGeo, 72);
    this.scene.add({ geo: this.puGeo, batch: this.puBatch, mat: { blend: 'alpha', unlit: true, noShadow: true } });

    // Partículas de césped (briznas), polvo, agua, nieve, chispas, confeti y pirotecnia
    this.fxGeo = r.geometry(unitBox());
    this.fxBatch = r.batch(this.fxGeo, this.fxCap);
    this.scene.add({ geo: this.fxGeo, batch: this.fxBatch, mat: { blend: 'alpha', noShadow: true } });
    this.fx = Array.from({ length: this.fxCap }, () => ({
      life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
      r: 1, g: 1, b: 1, s: 0.05, sx: 1, sy: 1, sz: 1, rot: 0, spin: 0, kind: 'blade',
    }));
    this.fxHead = 0;
    this.fxActive = 0;
    this.prevStates = new Int8Array(ENTITIES);
    this.kin = Array.from({ length: ENTITIES }, () => ({
      has: false, x: 0, z: 0, facing: 0, fwd: 1, lat: 0, turn: 0, accel: 0, prevSp: 0,
      prevY: 0, wasAir: false, landImpact: 0, prevState: 0,
    }));

    // Sombras de contacto y marcas sobre el césped
    this.quadGeo = r.geometry(groundQuad());
    this.blobs = r.batch(this.quadGeo, ENTITIES + 4);
    this.scene.add({ geo: this.quadGeo, batch: this.blobs, mat: { map: r.texture(blobTexture()), blend: 'alpha', unlit: true, noShadow: true, offset: true } });
    this.marks = r.batch(this.quadGeo, 160);
    this.markTex = r.texture(markersTexture());
    this.scene.add({ geo: this.quadGeo, batch: this.marks, mat: { map: this.markTex, blend: 'alpha', unlit: true, noShadow: true, offset: true } });
    this.billGeo = r.geometry(billboardQuad());
    this.bills = r.batch(this.billGeo, 6);
    this.scene.add({ geo: this.billGeo, batch: this.bills, mat: { map: this.markTex, blend: 'alpha', unlit: true, noShadow: true, doubleSided: true, noDepth: true } });

    // Ondas de impacto cinéticas aditivas (asset kick_burst_fx) para tiros, paradas, entradas y regates
    const burstTex = r.loadImageTexture('./src/assets/images/kick_burst_fx_1797716253728.jpg', {
      mip: true, aniso: 1, fallbackColor: [0, 0, 0, 255],
    });
    this.burstCap = 36;
    this.burstBatch = r.batch(this.billGeo, this.burstCap);
    this.scene.add({
      geo: this.billGeo,
      batch: this.burstBatch,
      mat: { map: burstTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });
    this.bursts = Array.from({ length: this.burstCap }, () => ({
      life: 0, max: 0.4, x: 0, y: 0, z: 0, s0: 0.4, s1: 2.2, r: 1, g: 1, b: 1, flat: false,
    }));
    this.burstHead = 0;
    this.burstActive = 0;
    this.netActiveT = 0;

    // Flecha luminosa de dirección de pase y tiro (asset pass_direction_arrow sobre negro puro)
    const aimTex = r.loadImageTexture('./src/assets/images/pass_direction_arrow_1797718171071.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.aimBatch = r.batch(this.quadGeo, 6);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.aimBatch,
      mat: { map: aimTex, blend: 'add', unlit: true, noShadow: true, offset: true },
    });

    // Efectos aditivos exclusivos del arquero (assets gk_save_burst y gk_dive_trail sobre negro puro)
    const gkSaveTex = r.loadImageTexture('./src/assets/images/gk_save_burst_1797719805609.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.gkSaveCap = 10;
    this.gkSaveBatch = r.batch(this.billGeo, this.gkSaveCap);
    this.scene.add({
      geo: this.billGeo,
      batch: this.gkSaveBatch,
      mat: { map: gkSaveTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });
    this.gkSaves = Array.from({ length: this.gkSaveCap }, () => ({
      life: 0, max: 0.45, x: 0, y: 1, z: 0, s0: 0.6, s1: 2.8, r: 1, g: 1, b: 1,
    }));
    this.gkSaveHead = 0;

    const gkTrailTex = r.loadImageTexture('./src/assets/images/gk_dive_trail_1797719807209.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.gkTrailCap = 10;
    this.gkTrailBatch = r.batch(this.quadGeo, this.gkTrailCap);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.gkTrailBatch,
      mat: { map: gkTrailTex, blend: 'add', unlit: true, noShadow: true, offset: true, doubleSided: true },
    });
    this.gkTrails = Array.from({ length: this.gkTrailCap }, () => ({
      life: 0, max: 0.48, x: 0, y: 0.6, z: 0, ang: 0, len: 3.4, wid: 1.4,
    }));
    this.gkTrailHead = 0;

    // Assets aditivos gratuitos de balón parado: diana de penalti, spray, onda de golpeo, zona de córner y nodos curvos
    const penTargetTex = r.loadImageTexture('./src/assets/images/setpiece_target_ring_1797720434478.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.penTargetBatch = r.batch(this.billGeo, 4);
    this.scene.add({
      geo: this.billGeo,
      batch: this.penTargetBatch,
      mat: { map: penTargetTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true, noDepth: true },
    });

    const sprayTex = r.loadImageTexture('./src/assets/images/setpiece_spray_glow_1797720433637.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.sprayBatch = r.batch(this.quadGeo, 6);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.sprayBatch,
      mat: { map: sprayTex, blend: 'add', unlit: true, noShadow: true, offset: true },
    });

    const spRingTex = r.loadImageTexture('./src/assets/images/setpiece_kick_ring_1797720435241.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.spRingCap = 8;
    this.spRingBatch = r.batch(this.quadGeo, this.spRingCap);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.spRingBatch,
      mat: { map: spRingTex, blend: 'add', unlit: true, noShadow: true, offset: true },
    });
    this.spRings = Array.from({ length: this.spRingCap }, () => ({
      life: 0, max: 0.52, x: 0, y: 0.05, z: 0, s0: 0.5, s1: 3.4, r: 1, g: 0.9, b: 0.55,
    }));
    this.spRingHead = 0;

    const dropZoneTex = r.loadImageTexture('./src/assets/images/corner_zone_pulse_1797720434603.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.dropZoneBatch = r.batch(this.quadGeo, 4);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.dropZoneBatch,
      mat: { map: dropZoneTex, blend: 'add', unlit: true, noShadow: true, offset: true },
    });

    const arcDotTex = r.loadImageTexture('./src/assets/images/setpiece_arc_dot_1797720435236.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.arcDotBatch = r.batch(this.billGeo, 20);
    this.scene.add({
      geo: this.billGeo,
      batch: this.arcDotBatch,
      mat: { map: arcDotTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });

    // === 9 NUEVOS ASSETS GRATUITOS DE PULIDO VISUAL (6 raster + 3 procedurales) ===
    // #1 Confeti y fuegos artificiales luminosos de gol
    const goalFlareTex = r.loadImageTexture('./src/assets/images/goal_confetti_flare_1797737537731.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.goalFlareCap = 6;
    this.goalFlareBatch = r.batch(this.billGeo, this.goalFlareCap);
    this.scene.add({
      geo: this.billGeo,
      batch: this.goalFlareBatch,
      mat: { map: goalFlareTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });
    this.goalFlares = Array.from({ length: this.goalFlareCap }, () => ({
      life: 0, max: 1.4, x: 0, y: 2.5, z: 0, s0: 1.2, s1: 7.5, r: 1, g: 0.94, b: 0.72,
    }));
    this.goalFlareHead = 0;

    // #2 Estelas aerodinámicas de Turbo Sprint
    const speedLineTex = r.loadImageTexture('./src/assets/images/sprint_speed_lines_1797737535890.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.speedLineCap = 12;
    this.speedLineBatch = r.batch(this.quadGeo, this.speedLineCap);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.speedLineBatch,
      mat: { map: speedLineTex, blend: 'add', unlit: true, noShadow: true, offset: true, doubleSided: true },
    });
    this.speedLines = Array.from({ length: this.speedLineCap }, () => ({
      life: 0, max: 0.34, x: 0, y: 0.65, z: 0, ang: 0, len: 2.6, wid: 1.0,
    }));
    this.speedLineHead = 0;

    // #3 Onda de impacto de entradas/barridas
    const tackleTex = r.loadImageTexture('./src/assets/images/tackle_turf_blast_1797737535871.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.tackleCap = 10;
    this.tackleBatch = r.batch(this.quadGeo, this.tackleCap);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.tackleBatch,
      mat: { map: tackleTex, blend: 'add', unlit: true, noShadow: true, offset: true },
    });
    this.tackles = Array.from({ length: this.tackleCap }, () => ({
      life: 0, max: 0.42, x: 0, y: 0.05, z: 0, s0: 0.5, s1: 2.8, r: 1, g: 0.92, b: 0.62,
    }));
    this.tackleHead = 0;

    // #4 Destello starburst para tarjetas amarillas/rojas y VAR
    const cardFlashTex = r.loadImageTexture('./src/assets/images/card_flash_emblem_1797737536796.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.cardFlashCap = 6;
    this.cardFlashBatch = r.batch(this.billGeo, this.cardFlashCap);
    this.scene.add({
      geo: this.billGeo,
      batch: this.cardFlashBatch,
      mat: { map: cardFlashTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true, noDepth: true },
    });
    this.cardFlashes = Array.from({ length: this.cardFlashCap }, () => ({
      life: 0, max: 0.72, x: 0, y: 2.4, z: 0, s0: 0.6, s1: 3.4, r: 1, g: 0.88, b: 0.32,
    }));
    this.cardFlashHead = 0;

    // #5 Haces anamórficos de reflectores nocturnos del estadio
    const floodFlareTex = r.loadImageTexture('./src/assets/images/stadium_flood_flare_1797737537642.jpg', {
      mip: true, aniso: 1, fallbackColor: [0, 0, 0, 255],
    });
    this.floodFlareBatch = r.batch(this.billGeo, 6);
    this.scene.add({
      geo: this.billGeo,
      batch: this.floodFlareBatch,
      mat: { map: floodFlareTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });

    // #6 Aura energética de disparo potente / balón en llamas / jugador en racha
    const powerAuraTex = r.loadImageTexture('./src/assets/images/ball_power_aura_1797737537390.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.powerAuraBatch = r.batch(this.billGeo, 14);
    this.scene.add({
      geo: this.billGeo,
      batch: this.powerAuraBatch,
      mat: { map: powerAuraTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });

    // #7 Emblema geométrico procedural del círculo central
    const centerCrestTex = r.texture(createCenterPitchCrestTexture());
    this.centerCrestBatch = r.batch(this.quadGeo, 2);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.centerCrestBatch,
      mat: { map: centerCrestTex, blend: 'alpha', unlit: true, noShadow: true, offset: true },
    });

    // #8 Destello radial procedural de 8 puntas para caños, combos y timing verde
    const sparkTex = r.texture(createSparkFlareTexture());
    this.sparkCap = 18;
    this.sparkBatch = r.batch(this.billGeo, this.sparkCap);
    this.scene.add({
      geo: this.billGeo,
      batch: this.sparkBatch,
      mat: { map: sparkTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });
    this.sparks = Array.from({ length: this.sparkCap }, () => ({
      life: 0, max: 0.45, x: 0, y: 1, z: 0, s0: 0.35, s1: 1.85, r: 1, g: 0.9, b: 0.5,
    }));
    this.sparkHead = 0;

    // #9 Reflejo bokeh climático bajo reflectores en lluvia/nieve
    const glintTex = r.texture(createWeatherGlintTexture());
    this.glintBatch = r.batch(this.billGeo, 16);
    this.scene.add({
      geo: this.billGeo,
      batch: this.glintBatch,
      mat: { map: glintTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });

    // === 9 NUEVOS ASSETS GRATUITOS ADICIONALES (6 raster VFX + 3 procedurales) ===
    // #N1 Onda hexagonal luminosa de impacto en la red
    const netRippleTex = r.loadImageTexture('./src/assets/images/net_ripple_glow_1797738017128.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.netRippleCap = 6;
    this.netRippleBatch = r.batch(this.billGeo, this.netRippleCap);
    this.scene.add({
      geo: this.billGeo,
      batch: this.netRippleBatch,
      mat: { map: netRippleTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });
    this.netRipples = Array.from({ length: this.netRippleCap }, () => ({
      life: 0, max: 0.72, x: 0, y: 1.3, z: 0, s0: 0.6, s1: 4.8, r: 0.45, g: 1, b: 0.72,
    }));
    this.netRippleHead = 0;

    // #N2 Haz láser de fuera de juego estilo retransmisión
    const offsideBeamTex = r.loadImageTexture('./src/assets/images/offside_flag_beam_1797738021504.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.offsideBeamCap = 3;
    this.offsideBeamBatch = r.batch(this.quadGeo, this.offsideBeamCap);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.offsideBeamBatch,
      mat: { map: offsideBeamTex, blend: 'add', unlit: true, noShadow: true, offset: true, doubleSided: true },
    });
    this.offsideBeams = Array.from({ length: this.offsideBeamCap }, () => ({
      life: 0, max: 1.75, x: 0, y: 0.04, z: 0, width: 68,
    }));
    this.offsideBeamHead = 0;

    // #N3 Halo dorado de saque inicial e intro en el círculo central
    const kickoffHaloTex = r.loadImageTexture('./src/assets/images/kickoff_halo_ring_1797738021530.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.kickoffHaloBatch = r.batch(this.quadGeo, 2);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.kickoffHaloBatch,
      mat: { map: kickoffHaloTex, blend: 'add', unlit: true, noShadow: true, offset: true },
    });

    // #N4 Anillo de energía con chevrones para power-ups, racha e intercepciones
    const staminaRingTex = r.loadImageTexture('./src/assets/images/stamina_pulse_ring_1797738022472.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.staminaRingCap = 10;
    this.staminaRingBatch = r.batch(this.quadGeo, this.staminaRingCap);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.staminaRingBatch,
      mat: { map: staminaRingTex, blend: 'add', unlit: true, noShadow: true, offset: true },
    });
    this.staminaRings = Array.from({ length: this.staminaRingCap }, () => ({
      life: 0, max: 0.68, x: 0, y: 0.045, z: 0, s0: 0.8, s1: 3.4, r: 0.35, g: 1, b: 0.88,
    }));
    this.staminaRingHead = 0;

    // #N5 Chispas metálicas incandescentes al impactar palo o larguero
    const postSparkTex = r.loadImageTexture('./src/assets/images/post_clang_spark_1797738022846.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.postSparkCap = 6;
    this.postSparkBatch = r.batch(this.billGeo, this.postSparkCap);
    this.scene.add({
      geo: this.billGeo,
      batch: this.postSparkBatch,
      mat: { map: postSparkTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });
    this.postSparks = Array.from({ length: this.postSparkCap }, () => ({
      life: 0, max: 0.56, x: 0, y: 1.5, z: 0, s0: 0.45, s1: 3.6, r: 1, g: 0.88, b: 0.62,
    }));
    this.postSparkHead = 0;

    // #N6 Ondas acústicas expansivas del silbato arbitral
    const whistleWaveTex = r.loadImageTexture('./src/assets/images/whistle_sound_wave_1797738023460.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.whistleWaveCap = 6;
    this.whistleWaveBatch = r.batch(this.quadGeo, this.whistleWaveCap);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.whistleWaveBatch,
      mat: { map: whistleWaveTex, blend: 'add', unlit: true, noShadow: true, offset: true },
    });
    this.whistleWaves = Array.from({ length: this.whistleWaveCap }, () => ({
      life: 0, max: 0.85, x: 0, y: 0.05, z: 0, s0: 0.9, s1: 9.5, r: 0.82, g: 0.95, b: 1,
    }));
    this.whistleWaveHead = 0;

    // #N7 Tapete radial luminoso procedural para el punto de penalti
    const penSpotMatTex = r.texture(createPenaltyBoxStripeTexture());
    this.penSpotMatBatch = r.batch(this.quadGeo, 2);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.penSpotMatBatch,
      mat: { map: penSpotMatTex, blend: 'alpha', unlit: true, noShadow: true, offset: true },
    });

    // #N8 Haz láser procedural de línea de gol (Goal-Line Tech)
    const goalLineGlowTex = r.texture(createGoalLineGlowTexture());
    this.goalLineGlowBatch = r.batch(this.quadGeo, 4);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.goalLineGlowBatch,
      mat: { map: goalLineGlowTex, blend: 'add', unlit: true, noShadow: true, offset: true, doubleSided: true },
    });
    this.goalLineGlowT = 0;
    this.goalLineGlowSide = 0;

    // #N9 Retícula direccional con chevrones bajo el jugador activo
    const activeRingTex = r.texture(createPlayerRingChevronTexture());
    this.activeRingBatch = r.batch(this.quadGeo, 4);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.activeRingBatch,
      mat: { map: activeRingTex, blend: 'alpha', unlit: true, noShadow: true, offset: true },
    });

    // #N11 Flecha direccional pivotada en el pie del jugador para pase/tiro
    const passArrowPivotTex = r.texture(createPassArrowPivotTexture());
    this.passArrowBatch = r.batch(this.quadGeo, 6);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.passArrowBatch,
      mat: { map: passArrowPivotTex, blend: 'alpha', unlit: true, noShadow: true, offset: true },
    });

    // #N12 Retícula pivotada de receptor de pase / zona de caída
    const passLockPivotTex = r.texture(createSetPieceLandingPivotTexture());
    this.passLockBatch = r.batch(this.quadGeo, 6);
    this.scene.add({
      geo: this.quadGeo,
      batch: this.passLockBatch,
      mat: { map: passLockPivotTex, blend: 'alpha', unlit: true, noShadow: true, offset: true },
    });

    // === VFX DE TÉCNICAS ESPECIALES GENÉRICAS (Cometa Descendente & Cañón del Rugido) ===
    const cometTex = r.loadImageTexture('./src/assets/images/curve_drop_trail_1797799472210.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.cometCap = 12;
    this.cometBatch = r.batch(this.billGeo, this.cometCap);
    this.scene.add({
      geo: this.billGeo,
      batch: this.cometBatch,
      mat: { map: cometTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });
    this.comets = Array.from({ length: this.cometCap }, () => ({
      life: 0, max: 0.65, x: 0, y: 1, z: 0, s0: 0.7, s1: 4.8,
    }));
    this.cometHead = 0;

    const roarTex = r.loadImageTexture('./src/assets/images/roar_cannon_blast_1797799473269.jpg', {
      mip: true, aniso: 2, fallbackColor: [0, 0, 0, 255],
    });
    this.roarCap = 10;
    this.roarBatch = r.batch(this.billGeo, this.roarCap);
    this.scene.add({
      geo: this.billGeo,
      batch: this.roarBatch,
      mat: { map: roarTex, blend: 'add', unlit: true, noShadow: true, doubleSided: true },
    });
    this.roars = Array.from({ length: this.roarCap }, () => ({
      life: 0, max: 0.56, x: 0, y: 1, z: 0, s0: 0.8, s1: 5.4,
    }));
    this.roarHead = 0;

    this.prev = new Float32Array(FRAME_SIZE);
    this.cur = new Float32Array(FRAME_SIZE);
    this.f = new Float32Array(FRAME_SIZE);
    this.hasPrev = false;
    this.exciteTarget = [0.02, 0.02];
    this.exciteNow = [0.02, 0.02];
    this.focus = { x: 0, y: 0, z: 0 };
    this.focusOverride = null;
    this.sbInfo = null;
    this.sbKey = '';
    this.colors = {
      home: hexToRgb(setup.home.home.shirt),
      mark: [1, 0.86, 0.2],
    };
  }

  setWeather(weather) {
    this.setup.weather = weather;
    this.env = environment(weather);
    this.turf = resolveTurf(this.setup.turfCondition || 'auto', weather);
  }

  triggerNetImpact(x, y, z, vx = 0, vy = 0, vz = 0) {
    this.netActiveT = 2.6;
    const nets = this.stadium && this.stadium.goalNets;
    const net = nets ? (x < 0 ? nets.west : nets.east) : null;
    if (net && net.xpbd) {
      net.xpbd.applyBallImpact(x, y, z, vx, vy, vz, BALL.R);
    }
    const sp = Math.hypot(vx, vy, vz);
    if (sp > 10) this.spawnBurst(x, Math.max(0.35, y), z, 0.55, 2.8, 0.44, [1.0, 0.9, 0.32], false);
    if (this.turf.moisture > 0.65 && sp > 8) {
      this.spawnFX(x, Math.max(0.25, y), z, 10, 'water');
    }
  }

  triggerNetRipple(x, speed = 16, z = 0) {
    this.netActiveT = 2.6;
    const nets = this.stadium && this.stadium.goalNets;
    const net = nets ? (x < 0 ? nets.west : nets.east) : null;
    if (net && net.xpbd) {
      const sign = x < 0 ? -1 : 1;
      net.xpbd.applyBallImpact(x, 1.15, z, sign * (speed || 14), 1.5, 0, BALL.R);
    }
    if (this.turf.moisture > 0.65) this.spawnFX(x, 1.2, z, 8, 'water');
  }

  triggerPostHit(x, y, z, speed = 14) {
    this.netActiveT = 1.6;
    if (speed > 4) {
      this.spawnFX(x, y, z, 11, 'spark');
      this.spawnBurst(x, y, z, 0.35, 2.1, 0.36, [1.0, 0.96, 0.72], false);
    }
    const nets = this.stadium && this.stadium.goalNets;
    const net = nets ? (x < 0 ? nets.west : nets.east) : null;
    if (net && net.xpbd) net.xpbd.applyPostVibration(speed);
  }

  triggerBounce(x, z, v = 3) {
    if (v < 1.2) return;
    const w = this.setup.weather;
    const wear = turfWearAt(x, z);
    if (this.turf.moisture > 0.6) {
      this.spawnFX(x, 0.06, z, Math.round(clamp(v * 0.9, 3, 14)), 'water');
    } else if (w === 'nieve') {
      this.spawnFX(x, 0.06, z, Math.round(clamp(v * 0.8, 3, 10)), 'snow');
    } else {
      const blades = Math.round(clamp(v * 0.55, 2, 7));
      this.spawnFX(x, 0.05, z, blades, 'blade');
      if (wear > 0.1 || this.turf.moisture < 0.14) {
        this.spawnFX(x, 0.06, z, Math.round(clamp(v * 0.6, 2, 8)), 'dust');
      }
    }
  }

  launchFireworks(x, z, colors = []) {
    const palette = colors.length ? colors.map((c) => (Array.isArray(c) ? c : hexToRgb(c))) : [[1, 0.84, 0.2], [0.22, 0.74, 0.97], [0.98, 0.44, 0.52]];
    const bursts = 3;
    for (let b = 0; b < bursts; b++) {
      const bx = x + (Math.random() - 0.5) * 14;
      const by = 5.5 + Math.random() * 4.8;
      const bz = z + (Math.random() - 0.5) * 14;
      const col = palette[b % palette.length];
      for (let i = 0; i < 28; i++) {
        const p = this.fx[this.fxHead];
        this.fxHead = (this.fxHead + 1) % this.fx.length;
        const th = Math.random() * Math.PI * 2;
        const ph = (Math.random() - 0.35) * Math.PI;
        const sp = 3.2 + Math.random() * 6.5;
        p.kind = 'firework';
        p.x = bx; p.y = by; p.z = bz;
        p.vx = Math.cos(th) * Math.cos(ph) * sp;
        p.vy = Math.sin(ph) * sp + 2.2;
        p.vz = Math.sin(th) * Math.cos(ph) * sp;
        p.max = 1.05 + Math.random() * 0.7;
        p.life = p.max;
        this.fxActive++;
        p.rot = Math.random() * 6.28;
        p.spin = (Math.random() - 0.5) * 12;
        p.s = 0.14 + Math.random() * 0.1;
        p.sx = p.s; p.sy = p.s; p.sz = p.s;
        p.r = clamp(col[0] + (Math.random() - 0.5) * 0.2, 0.1, 1);
        p.g = clamp(col[1] + (Math.random() - 0.5) * 0.2, 0.1, 1);
        p.b = clamp(col[2] + (Math.random() - 0.5) * 0.2, 0.1, 1);
      }
      this.spawnBurst(bx, by, bz, 0.6, 5.2, 0.62, col, false);
    }
  }

  confettiBurst(x, z, kitColor) {
    const kRgb = kitColor ? hexToRgb(kitColor) : [1, 0.85, 0.24];
    const cols = [kRgb, [1, 0.86, 0.25], [0.22, 0.74, 0.97], [0.98, 0.98, 1]];
    const n = Math.min(48, this.fxCap);
    for (let i = 0; i < n; i++) {
      const p = this.fx[this.fxHead];
      this.fxHead = (this.fxHead + 1) % this.fx.length;
      const a = Math.random() * Math.PI * 2;
      const sp = 1.6 + Math.random() * 4.8;
      const col = cols[i % cols.length];
      p.kind = 'confetti';
      p.x = x + (Math.random() - 0.5) * 3.5;
      p.y = 2.4 + Math.random() * 2.5;
      p.z = z + (Math.random() - 0.5) * 3.5;
      p.vx = Math.cos(a) * sp;
      p.vy = 2.8 + Math.random() * 4.2;
      p.vz = Math.sin(a) * sp;
      p.max = 1.6 + Math.random() * 0.9;
      p.life = p.max;
      this.fxActive++;
      p.rot = Math.random() * 6.28;
      p.spin = (Math.random() - 0.5) * 16;
      p.s = 0.09;
      p.sx = 0.11; p.sy = 0.025; p.sz = 0.07;
      p.r = col[0]; p.g = col[1]; p.b = col[2];
    }
    this.spawnBurst(x, 0.18, z, 0.8, 5.8, 0.65, kRgb, true);
  }

  applySub(slotIndex, side, benchLookIdx) {
    if (slotIndex < 0 || slotIndex >= 22) return;
    const bl = this.benchLooks[side] && this.benchLooks[side][benchLookIdx];
    if (bl) this.looks[slotIndex] = bl;
  }

  /** Guarda el estado actual de la simulación como fotograma más reciente. */
  capture(match) {
    const t = this.prev;
    this.prev = this.cur;
    this.cur = t;
    match.writeFrame(this.cur, 0);
    if (!this.hasPrev) {
      this.prev.set(this.cur);
      this.hasPrev = true;
      for (let i = 0; i < ENTITIES; i++) this.kin[i].has = false;
    }
  }

  /** Fotogramas arbitrarios (repeticiones, escena del menú). */
  setFrames(a, aOff, b, bOff) {
    this.prev.set(a.subarray(aOff, aOff + FRAME_SIZE));
    this.cur.set(b.subarray(bOff, bOff + FRAME_SIZE));
    this.hasPrev = true;
  }

  /** Recibe un fotograma de red autoritativo e interpola suavemente hacia él. */
  pushFrame(frame) {
    const t = this.prev;
    this.prev = this.cur;
    this.cur = t;
    this.cur.set(frame);
    if (!this.hasPrev) { this.prev.set(this.cur); this.hasPrev = true; }
  }

  /** Asigna directamente dos fotogramas de red para interpolación por tiempo real. */
  setOnlineFrames(frameA, frameB) {
    this.prev.set(frameA);
    this.cur.set(frameB);
    this.hasPrev = true;
  }

  /** Reacción del público: valores 0..1 para afición local y visitante. */
  excite(home, away, hold = 0) {
    this.exciteTarget[0] = home;
    this.exciteTarget[1] = away;
    this.exciteHold = hold;
  }

  setScoreboard(info) {
    const key = `${info.score[0]}-${info.score[1]}-${info.clock}-${info.banner || ''}`;
    if (key === this.sbKey) return;
    this.sbKey = key;
    drawScoreboard(this.stadium.scoreboard.canvas, { ...info, isFutsal: this.isFutsal });
    this.r.updateTexture(this.stadium.scoreboard.tex, this.stadium.scoreboard.canvas);
  }

  interpolate(alpha) {
    const a = this.prev, b = this.cur, f = this.f;
    const extAlpha = Math.max(0, Math.min(1.25, alpha));
    const clampedAlpha = Math.max(0, Math.min(1, alpha));
    const ballJump = Math.abs(b[0] - a[0]) > 4 || Math.abs(b[2] - a[2]) > 4;
    const bt = ballJump ? 1 : extAlpha;
    f[0] = lerp(a[0], b[0], bt); f[1] = Math.max(0.11, lerp(a[1], b[1], bt)); f[2] = lerp(a[2], b[2], bt);
    for (let e = 0, k = HEADER; e < ENTITIES; e++, k += STRIDE) {
      const sa = a[k + 6], sb = b[k + 6];
      f[k + 6] = sb;
      if (sb < 0) continue;
      const jump = sa < 0 || Math.abs(b[k] - a[k]) > 3 || Math.abs(b[k + 2] - a[k + 2]) > 3; // recolocación
      const t = jump ? 1 : extAlpha;
      const tc = jump ? 1 : clampedAlpha;
      f[k] = lerp(a[k], b[k], t);
      f[k + 1] = Math.max(0, lerp(a[k + 1], b[k + 1], tc));
      f[k + 2] = lerp(a[k + 2], b[k + 2], t);
      f[k + 3] = lerpAngle(a[k + 3], b[k + 3], tc);
      f[k + 4] = lerp(a[k + 4], b[k + 4], tc);
      f[k + 5] = lerp(a[k + 5], b[k + 5], tc);
      f[k + 7] = sa === sb && b[k + 7] >= a[k + 7] ? lerp(a[k + 7], b[k + 7], tc) : b[k + 7];
      f[k + 8] = b[k + 8];
    }
    return f;
  }

  /**
   * Dibuja un fotograma.
   * overlay: { controlled, target, aim: { x, z, angle, power }, hideMarks }
   */
  draw(alpha, dt, time, overlay = {}) {
    const f = this.interpolate(alpha);
    const fig = this.figures;
    fig.begin();
    this.blobs.reset();
    this.marks.reset();
    this.aimBatch.reset();
    if (this.penTargetBatch) this.penTargetBatch.reset();
    if (this.sprayBatch) this.sprayBatch.reset();
    if (this.dropZoneBatch) this.dropZoneBatch.reset();
    if (this.arcDotBatch) this.arcDotBatch.reset();
    if (this.floodFlareBatch) this.floodFlareBatch.reset();
    if (this.powerAuraBatch) this.powerAuraBatch.reset();
    if (this.centerCrestBatch) this.centerCrestBatch.reset();
    if (this.glintBatch) this.glintBatch.reset();
    if (this.kickoffHaloBatch) this.kickoffHaloBatch.reset();
    if (this.penSpotMatBatch) this.penSpotMatBatch.reset();
    if (this.goalLineGlowBatch) this.goalLineGlowBatch.reset();
    if (this.activeRingBatch) this.activeRingBatch.reset();
    if (this.passArrowBatch) this.passArrowBatch.reset();
    if (this.passLockBatch) this.passLockBatch.reset();
    this.bills.reset();
    this.puBatch.reset();
    const night = this.env.night;
    const blobA = night ? 0.85 : 0.5;

    const bx0 = f[0], by0 = f[1], bz0 = f[2];
    const isStorm = this.setup.weather === 'lluvia' || this.setup.weather === 'nieve';
    const windBase = isStorm ? 4.8 : 2.1;
    const windX = Math.cos(time * 0.45) * windBase + Math.sin(time * 1.35) * 0.85;
    const windZ = Math.sin(time * 0.38 + 0.7) * windBase * 0.65 + Math.cos(time * 1.1) * 0.6;
    const a = this.prev, b = this.cur;
    for (let e = 0, k = HEADER; e < ENTITIES; e++, k += STRIDE) {
      const st = f[k + 6];
      const kin = this.kin[e];
      if (st < 0) { kin.has = false; continue; }
      const x = f[k], y = f[k + 1], z = f[k + 2], facing = f[k + 3], sp = f[k + 4];
      const relocated = !kin.has || Math.abs(x - kin.x) > 3.5 || Math.abs(z - kin.z) > 3.5;
      if (relocated || dt <= 0) {
        kin.has = true;
        kin.x = x; kin.z = z; kin.facing = facing;
        kin.fwd = 1; kin.lat = 0; kin.turn = 0; kin.accel = 0; kin.prevSp = sp;
        kin.prevY = y; kin.wasAir = false; kin.landImpact = 0; kin.prevState = st;
      } else {
        const simDx = b[k] - a[k], simDz = b[k + 2] - a[k + 2];
        const simDist = Math.hypot(simDx, simDz);
        let targetFwd = 1, targetLat = 0;
        if (simDist > 0.002 && sp > 0.25) {
          const mx = simDx / simDist, mz = simDz / simDist;
          const fx = Math.cos(facing), fz = Math.sin(facing);
          targetFwd = mx * fx + mz * fz;
          targetLat = -mx * fz + mz * fx;
        }
        const dFace = angDiff(kin.facing, facing);
        const rawTurn = dt > 0.001 ? clamp(dFace / dt, -10, 10) : 0;
        const rawAccel = dt > 0.001 ? clamp((sp - kin.prevSp) / dt, -18, 18) : 0;
        const vy = dt > 0.001 ? clamp((y - kin.prevY) / dt, -15, 15) : 0;
        const inAirNow = y > 0.08 || st === 5 || st === 6;
        if (kin.wasAir && !inAirNow && st !== 5 && st !== 6) {
          kin.landImpact = clamp(Math.max(0.75, -vy * 0.25), 0.75, 1.55);
        } else if ((kin.prevState === 5 && st === 0) || (kin.prevState === 6 && st === 4)) {
          kin.landImpact = Math.max(kin.landImpact, 1.15);
        } else {
          kin.landImpact = Math.max(0, kin.landImpact - dt * 5.0);
        }
        const kKin = 1 - Math.exp(-14 * dt);
        const kTurn = 1 - Math.exp(-11 * dt);
        kin.fwd += (targetFwd - kin.fwd) * kKin;
        kin.lat += (targetLat - kin.lat) * kKin;
        kin.turn += (rawTurn - kin.turn) * kTurn;
        kin.accel += (rawAccel - kin.accel) * kTurn;
        kin.x = x; kin.z = z; kin.facing = facing; kin.prevSp = sp;
        kin.prevY = y; kin.wasAir = inAirNow; kin.prevState = st;
      }
      const bdx = bx0 - x, bdz = bz0 - z;
      const ballDist = Math.hypot(bdx, bdz);
      const ballYaw = ballDist > 0.15 ? angDiff(facing, Math.atan2(bdz, bdx)) : 0;
      const ballPitch = Math.atan2((by0 - (y + 1.5)), Math.max(0.5, ballDist));
      const cutForce = sp > 2.2 ? clamp((1 - kin.fwd) * 0.65 + Math.abs(kin.turn) * 0.09, 0, 1.2) : 0;

      const camDist = Math.hypot(this.cam.pos[0] - x, this.cam.pos[1] - y, this.cam.pos[2] - z);
      const pLook = this.looks[e];
      if (!pLook) continue;
      if (pLook.wear && dt > 0 && e < 22) {
        const wetMul = 0.65 + (this.turf?.moisture || 0.2) * 1.45;
        pLook.wear.sweat = clamp(pLook.wear.sweat + (0.0014 + sp * 0.00055) * dt, 0, 1);
        if (st === 2 || st === 3 || st === 4 || st === 6) {
          pLook.wear.dirt = clamp(pLook.wear.dirt + 0.09 * wetMul * dt, 0, 1);
        } else if (sp > 2.5) {
          pLook.wear.dirt = clamp(pLook.wear.dirt + 0.0012 * wetMul * dt, 0, 1);
        }
      }
      const prevStKin = kin.prevState;
      if (st === 1 && prevStKin !== 1) kin.recoilPulse = 0.85;
      else kin.recoilPulse = Math.max(0, (kin.recoilPulse || 0) - dt * 3.8);
      if (st === 9 && f[k + 7] === -2) kin.impactPulse = Math.max(0, (kin.impactPulse || 0) - dt * 8.0);
      else if ((st === 4 || st === 10) && prevStKin !== st) kin.impactPulse = 1.2;
      else if (st === 2 || st === 3) kin.impactPulse = Math.max(kin.impactPulse || 0, 0.55);
      else if (kin.accel < -9.5) kin.impactPulse = Math.max(kin.impactPulse || 0, clamp((-kin.accel - 9.5) * 0.08, 0, 0.65));
      else kin.impactPulse = Math.max(0, (kin.impactPulse || 0) - dt * 4.2);

      fig.emit(pLook, x, y, z, facing, sp, f[k + 5], st, f[k + 7], f[k + 8], time, dt, {
        snap: relocated,
        fwdDot: kin.fwd,
        latDot: kin.lat,
        turnRate: kin.turn,
        accel: kin.accel,
        ballYaw,
        ballPitch,
        ballDist,
        cutForce,
        landImpact: kin.landImpact,
        impactPulse: kin.impactPulse || 0,
        recoilPulse: kin.recoilPulse || 0,
        moisture: this.turf?.moisture || 0.14,
        fatigue: Math.min(1, pLook.wear?.sweat || 0),
        windX,
        windZ,
        seed: e,
        headScale: overlay.bigHead ? 1.9 : 1,
        animDetail: this.animDetail,
        camDist,
      });
      M.fromTranslation(T, x, 0.012, z);
      const s = st === 3 || st === 4 || st === 6 ? 1.55 : st === 5 ? 1.15 : 0.95;
      M.scale(T, T, s, 1, s);
      this.blobs.push(T, 1, 1, 1, blobA * Math.max(0.3, 1 - y * 0.5));

      const prevSt = this.prevStates[e];
      this.prevStates[e] = st;
      const auxRaw = Math.round(f[k + 8]);
      const flags = Math.floor(auxRaw / 100);
      const varCode = (flags >> 10) & 7;
      const auxCode = (auxRaw % 10) - 2;
      if (st === 1 && prevSt !== 1) {
        const kx = x + Math.cos(f[k + 3]) * 0.45, kz = z + Math.sin(f[k + 3]) * 0.45;
        if (varCode === 1 && (auxCode === -2 || auxCode === 4)) {
          this.spawnFX(kx, 0.45, kz, 6, 'spark');
          this.spawnFX(kx, 0.25, kz, 6, 'gold');
          this.spawnBurst(kx, 0.42, kz, 0.45, 2.5, 0.36, [1.0, 0.85, 0.28], false);
        } else if (auxCode >= 4 || auxCode <= -1) {
          this.spawnFX(kx, 0.16, kz, 9, 'turf');
          this.spawnFX(kx, 0.22, kz, 4, 'gold');
          this.spawnBurst(kx, 0.25, kz, 0.38, 2.0, 0.32, [0.45, 0.92, 1.0], false);
        } else {
          this.spawnFX(kx, 0.14, kz, 5, 'turf');
        }
      }
      else if (st === 2 && prevSt !== 2) {
        const tx = x + Math.cos(f[k + 3]) * 0.45, tz = z + Math.sin(f[k + 3]) * 0.45;
        this.spawnFX(tx, 0.08, tz, auxCode === 4 ? 7 : 5, 'turf');
        this.spawnTackleBlast(tx, 0.05, tz, auxCode === 4 ? 2.7 : 2.1);
        this.spawnBurst(tx, 0.05, tz, 0.35, 1.9, 0.32, [0.85, 0.96, 1.0], true);
      }
      else if (st === 3 && Math.sin(time * 47 + e) > 0.1) this.spawnFX(x, 0.08, z, 3, 'turf');
      else if (st === 5 && prevSt !== 5 && auxCode === 5) this.spawnFX(x, 0.08, z, 5, 'turf');
      else if (st === 5 && prevSt !== 5 && auxCode === 4) {
        this.spawnFX(x, 1.85, z, 6, 'spark');
        this.spawnGkSaveBurst(x, 1.85, z, 2.5, 0.42);
      }
      else if (prevSt === 5 && st !== 5) this.spawnFX(x, 0.06, z, 5, 'turf');
      else if (st === 9 && auxCode === 2 && sp > 0.4 && Math.sin(time * 45 + e) > 0.05) this.spawnFX(x, 0.06, z, 3, 'turf');
      else if (st === 6 && prevSt !== 6) {
        this.spawnFX(x, 0.18, z, varCode === 1 || varCode === 3 ? 8 : 9, varCode === 1 || varCode === 3 ? 'spark' : 'turf');
        const dvx = x - (this.prev[k] || x);
        const dvz = z - (this.prev[k + 2] || z);
        const diveAng = Math.hypot(dvx, dvz) > 0.01
          ? Math.atan2(dvz, dvx)
          : f[k + 3] + (auxCode < 0 ? -Math.PI / 2 : Math.PI / 2);
        const highDive = varCode === 2 || Math.abs(auxCode) >= 2;
        this.spawnGkDiveTrail(x, highDive ? 1.15 : 0.48, z, highDive ? 3.8 : 3.2, highDive ? 1.65 : 1.35, diveAng);
        this.spawnBurst(x, 0.45, z, 0.42, 2.3, 0.36, [0.32, 0.88, 1.0], false);
      }
      else if (prevSt === 6 && st === 4) this.spawnFX(x, 0.08, z, 7, 'turf');
      else if (st === 4 && prevSt !== 4 && auxCode === 0) this.spawnFX(x, 0.08, z, 6, 'turf');
      else if (st === 4 && auxCode >= 2 && sp > 1.4 && Math.sin(time * 48 + e) > 0.2) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 0 && cutForce > 0.52 && Math.sin(time * 52 + e) > 0.35) this.spawnFX(x, 0.06, z, 2, 'turf');
      else if (st === 0 && auxCode >= 1 && auxCode <= 7 && Math.sin(time * 42 + e) > 0.65) {
        this.spawnFX(x, 0.06, z, 2, 'turf');
        this.spawnBurst(x, 0.08, z, 0.3, 1.5, 0.28, [1.0, 0.86, 0.28], true);
      }
      else if (st === 0 && (flags & 128) && sp > 6.5 && Math.sin(time * 58 + e) > 0.35) {
        this.spawnFX(x, 0.06, z, 2, 'turf');
        if (Math.sin(time * 28 + e * 3) > 0.45) this.spawnSpeedLine(x, 0.58, z, facing, 2.75, 1.05);
      }
      else if (st === 0 && (flags & 32) && Math.sin(time * 40 + e) > 0.82) this.spawnFX(x, 0.05, z, 1, 'turf');
      else if (st === 0 && sp > 7.4 && Math.sin(time * 53 + e * 3) > 0.85) {
        this.spawnFX(x, 0.05, z, 2, 'turf');
        if (Math.sin(time * 20 + e) > 0.55) this.spawnSpeedLine(x, 0.54, z, facing, 2.25, 0.86);
      }
      // Vaho frío en partidos de nieve o en altitud andina (>= 2000m)
      if (this.animDetail >= 1 && (this.setup.weather === 'nieve' || (this.setup.altitudeM || 0) >= 2000) && Math.sin(time * 3.1 + e * 2.7) > 0.96) {
        this.spawnFX(x + Math.cos(facing) * 0.2, y + 1.58, z + Math.sin(facing) * 0.2, 1, 'snow');
      }
    }

    // Balón: rueda según desplazamiento y spin lateral + estela de disparo potente o con efecto
    const bx = f[0], by = f[1], bz = f[2], spinY = f[3] || 0;
    const bScale = overlay.ballScale || 1;
    const bVis = BALL_VIS * bScale;
    const bRad = BALL.R * bScale;
    const prevTrail = this.ballTrail[0];
    const bSpeed = prevTrail && dt > 0 ? Math.hypot(bx - prevTrail[0], by - prevTrail[1], bz - prevTrail[2]) / Math.max(dt, 1 / 120) : 0;
    this.rollBall(bx, by, bz, spinY, dt, bScale);
    M.fromTranslation(T, bx, by + (bVis - bRad), bz);
    M.multiply(T, T, this.quatMatrix());
    M.scale(T, T, bVis, bVis, bVis);
    this.ballBatch.reset();
    this.ballBatch.push(T, 1, 1, 1, 1);
    const curved = Math.abs(spinY) > 0.42 && bSpeed > 11;
    if (bSpeed > 18 || overlay.trailGold || curved) {
      this.ballTrail.unshift([bx, by + (bVis - bRad), bz]);
      if (this.ballTrail.length > 9) this.ballTrail.length = 9;
      for (let i = 1; i < this.ballTrail.length; i++) {
        const pt = this.ballTrail[i];
        const k = 1 - i / this.ballTrail.length;
        const sc = bVis * (0.35 + 0.55 * k);
        M.fromTranslation(T, pt[0], pt[1], pt[2]);
        M.scale(T, T, sc, sc, sc);
        if (overlay.trailGold) this.ballBatch.push(T, 1, 0.84, 0.24, k * 0.42);
        else if (overlay.ballTrailColor) {
          const tc = overlay.ballTrailColor;
          this.ballBatch.push(T, tc[0], tc[1], tc[2], k * 0.38);
        } else if (curved) this.ballBatch.push(T, 0.45, 0.86, 1, k * 0.32);
        else this.ballBatch.push(T, 0.88, 0.96, 1, k * 0.34);
      }
      if ((overlay.trailGold || overlay.ballTrailColor) && Math.sin(time * 60) > 0.2) this.spawnFX(bx, by + 0.1, bz, 1, 'gold');
    } else if (this.ballTrail.length) {
      this.ballTrail.length = 0;
    }
    if (by <= bRad + 0.08 && bSpeed > 11.5 && this.turf.moisture > 0.6 && Math.sin(time * 65) > 0.05) {
      this.spawnFX(bx, 0.05, bz, 2, 'water');
    }
    this.updateFX(dt);
    this.updateBursts(dt);
    this.updateGkFX(dt);
    this.updateSetPieceFX(dt);
    this.updatePolishFX(dt, time, bx, by, bz, bSpeed, overlay, night);
    M.fromTranslation(T, bx, 0.014, bz);
    const bs = (0.36 + by * 0.12) * Math.sqrt(bScale);
    M.scale(T, T, bs, 1, bs);
    this.blobs.push(T, 1, 1, 1, Math.max(0.25, 0.95 - by * 0.07));

    // Spray evanescente de libre / penalti sobre el césped (asset setpiece_spray_glow)
    if (overlay.spray) {
      const sp = overlay.spray;
      const aSp = clamp(sp.alpha ?? 1, 0, 1);
      if (aSp > 0.02) {
        M.fromTranslation(T, sp.x, 0.018, sp.z);
        M.scale(T, T, 1.02, 1, 1.02);
        this.marks.push(T, 0.96, 0.98, 1, 0.62 * aSp, 0.5, 0, 0.25, 1);
        if (sp.wallX !== undefined && this.sprayBatch) {
          const wLen = sp.wallLen || 3.4;
          const wAng = sp.wallAngle || 0;
          M.fromTranslation(T, sp.wallX, 0.024, sp.wallZ);
          M.rotateY(T, T, -wAng + Math.PI * 0.5);
          M.scale(T, T, wLen * 1.28, 1, 0.92);
          this.sprayBatch.push(T, 0.96, 0.99, 1, 0.95 * aSp, 0.06, 0.36, 0.88, 0.28);
        } else if (sp.wallX !== undefined) {
          const wLen = sp.wallLen || 3.2;
          const wAng = sp.wallAngle || 0;
          const pxDir = -Math.sin(wAng);
          const pzDir = Math.cos(wAng);
          const dots = 7;
          for (let i = 0; i < dots; i++) {
            const off = ((i / (dots - 1)) - 0.5) * wLen;
            M.fromTranslation(T, sp.wallX + pxDir * off, 0.016, sp.wallZ + pzDir * off);
            M.scale(T, T, 0.44, 1, 0.44);
            this.marks.push(T, 0.96, 0.98, 1, 0.55 * aSp, 0.5, 0, 0.25, 1);
          }
        }
      }
    }

    // Diana luminosa de penalti dentro de la portería (asset setpiece_target_ring)
    if (overlay.penTarget && this.penTargetBatch) {
      const pt = overlay.penTarget;
      const col = pt.color || [0.35, 1.0, 0.92];
      const pulse = 1 + Math.sin(time * 9) * 0.07;
      const sc = (pt.scale || 1.05) * pulse;
      this.billboard(T, pt.x, pt.y, pt.z, sc);
      this.penTargetBatch.push(T, col[0], col[1], col[2], 0.96);
    }

    // Baliza táctica giratoria de caída para córners y faltas (asset corner_zone_pulse)
    if (overlay.dropZone && this.dropZoneBatch) {
      const dz = overlay.dropZone;
      const col = dz.color || [1.0, 0.86, 0.32];
      const sc = (dz.scale || 4.1) * (1 + Math.sin(time * 6.5) * 0.06);
      M.fromTranslation(T, dz.x, 0.028, dz.z);
      M.rotateY(T, T, time * 0.65);
      M.scale(T, T, sc, 1, sc);
      this.dropZoneBatch.push(T, col[0], col[1], col[2], 0.90);
    }

    // Marcas del jugador controlado (J1 amarillo, J2 / rival humano cian)
    if (!overlay.hideMarks) {
      const mc = this.colors.mark;
      const mc2 = [0.22, 0.74, 0.97];
      if (Array.isArray(overlay.arc)) {
        const arcPts = overlay.arc;
        const ac = overlay.arcColor || overlay.arc.color || mc;
        for (let i = 0; i < arcPts.length && i < 16; i++) {
          const pt = arcPts[i];
          const py = Math.max(0.05, pt.y || 0.05);
          if (this.arcDotBatch) {
            const sc = (pt.s || 0.42) * 1.15;
            this.billboard(T, pt.x, py, pt.z, sc);
            this.arcDotBatch.push(T, ac[0], ac[1], ac[2], pt.a ?? 0.9, 0.22, 0.36, 0.40, 0.40);
          } else {
            const sc = pt.s || 0.45;
            M.fromTranslation(T, pt.x, py, pt.z);
            M.scale(T, T, sc, 1, sc);
            this.marks.push(T, ac[0], ac[1], ac[2], pt.a ?? 0.78, 0.5, 0, 0.25, 1);
          }
        }
      }
      const drawControlled = (idx, color) => {
        if (idx === undefined || idx < 0) return;
        const k = HEADER + idx * STRIDE;
        if (f[k + 6] < 0) return;
        const x = f[k], z = f[k + 2];
        if (this.activeRingBatch) {
          M.fromTranslation(T, x, 0.022, z);
          M.rotateY(T, T, time * 1.15);
          M.scale(T, T, 1.88, 1, 1.88);
          this.activeRingBatch.push(T, color[0], color[1], color[2], 0.92);
        } else {
          M.fromTranslation(T, x, 0.02, z);
          M.scale(T, T, 1.5, 1, 1.5);
          this.marks.push(T, color[0], color[1], color[2], 0.95, 0, 0, 0.25, 1);
        }
        this.billboard(T, x, f[k + 1] + 2.25, z, 0.42);
        this.bills.push(T, color[0], color[1], color[2], 0.95, 0.75, 0, 0.25, 1);
      };
      drawControlled(overlay.controlled, mc);
      drawControlled(overlay.controlled2, mc2);
      const tPulse = 1.3 + Math.sin(time * 8) * 0.16;
      if (overlay.target !== undefined && overlay.target >= 0) {
        const k = HEADER + overlay.target * STRIDE;
        if (this.passLockBatch) {
          M.fromTranslation(T, f[k], 0.025, f[k + 2]);
          M.rotateY(T, T, -time * 1.45);
          M.scale(T, T, tPulse * 1.18, 1, tPulse * 1.18);
          this.passLockBatch.push(T, 0.35, 0.94, 1.0, 0.88);
        } else {
          M.fromTranslation(T, f[k], 0.02, f[k + 2]);
          M.scale(T, T, tPulse, 1, tPulse);
          this.marks.push(T, 0.45, 0.92, 1, 0.65, 0.5, 0, 0.25, 1);
        }
      }
      if (overlay.target2 !== undefined && overlay.target2 >= 0 && overlay.target2 !== overlay.target) {
        const k = HEADER + overlay.target2 * STRIDE;
        if (this.passLockBatch) {
          M.fromTranslation(T, f[k], 0.025, f[k + 2]);
          M.rotateY(T, T, -time * 1.45);
          M.scale(T, T, tPulse * 1.14, 1, tPulse * 1.14);
          this.passLockBatch.push(T, mc2[0], mc2[1], mc2[2], 0.85);
        } else {
          M.fromTranslation(T, f[k], 0.02, f[k + 2]);
          M.scale(T, T, tPulse, 1, tPulse);
          this.marks.push(T, mc2[0], mc2[1], mc2[2], 0.62, 0.5, 0, 0.25, 1);
        }
      }
      const drawAim = (a, color) => {
        if (!a) return;
        const pwr = clamp(a.power || 0, 0, 1);
        const len = 3.1 + pwr * 5.2;
        const wid = 1.65 + pwr * 0.55;
        const pulse = 0.88 + Math.sin(time * 12) * 0.12;
        // Tintado sutil para preservar el degradado cian/blanco/dorado original del asset
        const cr = lerp(1, color[0], 0.25);
        const cg = lerp(1, color[1], 0.22);
        const cb = lerp(1, color[2], 0.25);
        const cx = a.x + Math.cos(a.angle) * (len * 0.52 + 0.55);
        const cz = a.z + Math.sin(a.angle) * (len * 0.52 + 0.55);
        if (this.passArrowBatch) {
          // Pivote en la cola (pivotX = 0.08): se traslada al origen del balón y rota directo
          const pivotOffset = len * 0.42 + 0.42;
          M.fromTranslation(T, a.x + Math.cos(a.angle) * pivotOffset, 0.035, a.z + Math.sin(a.angle) * pivotOffset);
          M.rotateY(T, T, -a.angle);
          M.scale(T, T, len * 0.96, 1, wid * 0.78);
          this.passArrowBatch.push(T, lerp(0.95, color[0], 0.55), lerp(0.98, color[1], 0.55), lerp(1, color[2], 0.55), 0.92 * pulse);
        } else {
          M.fromTranslation(T, cx, 0.032, cz);
          M.rotateY(T, T, -a.angle);
          M.scale(T, T, len, 1, wid);
          this.aimBatch.push(T, cr, cg, cb, 0.96 * pulse, 0.28, 0.28, 0.53, 0.44);
          // Eco de profundidad más suave para reforzar legibilidad en césped soleado o nocturno
          M.fromTranslation(T, cx + Math.cos(a.angle) * 0.22, 0.028, cz + Math.sin(a.angle) * 0.22);
          M.rotateY(T, T, -a.angle);
          M.scale(T, T, len * 1.04, 1, wid * 1.18);
          this.aimBatch.push(T, cr * 0.55, cg * 0.65, cb * 0.85, 0.42 * pulse, 0.28, 0.28, 0.53, 0.44);
        }
      };
      drawAim(overlay.aim, mc);
      drawAim(overlay.aim2, mc2);
      const drawPassPreview = (pp) => {
        if (!pp) return;
        const dx = pp.tx - pp.x, dz = pp.tz - pp.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.2) return;
        const col = pp.manual
          ? [1.0, 0.78, 0.28]
          : pp.strong
            ? [0.32, 1.0, 0.58]
            : [0.35, 0.94, 1.0];
        const pulse = 0.88 + Math.sin(time * 14) * 0.12;
        const steps = clamp(Math.floor(dist / 2.2), 4, 14);
        for (let i = 1; i <= steps; i++) {
          const u = i / (steps + 1);
          const px = pp.x + dx * u;
          const pz = pp.z + dz * u;
          const sz = pp.hasTarget ? 0.34 : 0.28;
          M.fromTranslation(T, px, 0.036, pz);
          M.scale(T, T, sz, 1, sz);
          this.marks.push(T, col[0], col[1], col[2], (0.58 + u * 0.34) * pulse, 0.5, 0, 0.25, 1);
        }
        // Marcador final en el destino exacto (compañero o punto manual)
        const endR = (pp.hasTarget ? 1.55 : 0.92) + Math.sin(time * 11) * 0.12;
        if (this.passLockBatch && pp.hasTarget) {
          M.fromTranslation(T, pp.tx, 0.038, pp.tz);
          M.rotateY(T, T, time * 2.2);
          M.scale(T, T, endR * 1.15, 1, endR * 1.15);
          this.passLockBatch.push(T, col[0], col[1], col[2], 0.95);
        } else {
          M.fromTranslation(T, pp.tx, 0.038, pp.tz);
          M.scale(T, T, endR, 1, endR);
          this.marks.push(T, col[0], col[1], col[2], 0.86, 0, 0, 0.25, 1);
        }
      };
      drawPassPreview(overlay.passPreview);
      drawPassPreview(overlay.passPreview2);
    }

    // Jugadores En Racha (aura ígnea)
    if (Array.isArray(overlay.onFirePlayers)) {
      const pulse = 1.68 + Math.sin(time * 9) * 0.16;
      for (const idx of overlay.onFirePlayers) {
        if (idx < 0 || idx >= ENTITIES) continue;
        const k = HEADER + idx * STRIDE;
        if (f[k + 6] < 0) continue;
        const x = f[k], z = f[k + 2];
        M.fromTranslation(T, x, 0.024, z);
        M.scale(T, T, pulse, 1, pulse);
        this.marks.push(T, 1.0, 0.45, 0.12, 0.78, 0, 0, 0.25, 1);
        if (Math.sin(time * 38 + idx * 5) > 0.78) this.spawnFX(x, 0.25, z, 1, 'gold');
      }
    }

    // Jugadores en Modo Leyenda (aura dorada imperial)
    if (Array.isArray(overlay.ultimatePlayers)) {
      const upulse = 1.9 + Math.sin(time * 11) * 0.22;
      for (const idx of overlay.ultimatePlayers) {
        if (idx < 0 || idx >= ENTITIES) continue;
        const k = HEADER + idx * STRIDE;
        if (f[k + 6] < 0) continue;
        const x = f[k], z = f[k + 2];
        M.fromTranslation(T, x, 0.026, z);
        M.scale(T, T, upulse, 1, upulse);
        this.marks.push(T, 1.0, 0.88, 0.25, 0.88, 0, 0, 0.25, 1);
        if (Math.sin(time * 42 + idx * 3) > 0.65) this.spawnFX(x, 0.35, z, 1, 'gold');
      }
    }

    // Zonas de escuadra brillante en tiros libres directos / Desafío de Faltas
    if (overlay.topBinsActive) {
      const F = this.isFutsal ? FUTSAL_PITCH : PITCH;
      const gx = (bx >= 0 ? 1 : -1) * (F.HL + 0.06);
      const yCorner = F.GOAL_H - 0.42;
      const zCorner = F.GOAL_HW - 0.48;
      const sc = 0.42 + Math.sin(time * 6) * 0.05;
      for (const sz of [-zCorner, zCorner]) {
        M.fromTranslation(T, gx, yCorner, sz);
        M.scale(T, T, 0.14, sc, sc);
        this.puBatch.push(T, 1.0, 0.82, 0.18, 0.72);
      }
    }

    // Orbes 3D de Power-ups (modo Caos)
    if (Array.isArray(overlay.powerups)) {
      const PU_COLS = {
        turbo: [0.98, 0.75, 0.14],
        cannon: [0.98, 0.44, 0.52],
        magnet: [0.22, 0.74, 0.97],
        shield: [0.20, 0.83, 0.60],
      };
      for (const pu of overlay.powerups) {
        const col = PU_COLS[pu.kind] || [1, 0.85, 0.25];
        const bob = 0.78 + Math.sin(time * 4 + (pu.id || 0)) * 0.16;
        const ringR = 1.35 + Math.sin(time * 5 + (pu.id || 0)) * 0.18;
        M.fromTranslation(T, pu.x, 0.022, pu.z);
        M.scale(T, T, ringR, 1, ringR);
        this.marks.push(T, col[0], col[1], col[2], 0.82, 0, 0, 0.25, 1);
        M.fromTranslation(T, pu.x, bob, pu.z);
        M.scale(T, T, 0.42, 0.42, 0.42);
        this.puBatch.push(T, col[0], col[1], col[2], 0.92);
        M.fromTranslation(T, pu.x, bob, pu.z);
        M.scale(T, T, 0.66, 0.66, 0.66);
        this.puBatch.push(T, col[0], col[1], col[2], 0.28);
      }
    }

    // Dianas 3D (modo Tiro al Blanco)
    if (Array.isArray(overlay.targets)) {
      for (const tgt of overlay.targets) {
        if (tgt.hit) continue;
        const gold = (tgt.pts || 0) >= 250;
        const col = gold ? [0.98, 0.75, 0.14] : [0.96, 0.25, 0.34];
        const rOuter = tgt.r || 0.7;
        M.fromTranslation(T, tgt.x, tgt.y, tgt.z);
        M.scale(T, T, 0.14, rOuter, rOuter);
        this.puBatch.push(T, col[0], col[1], col[2], 0.88);
        M.fromTranslation(T, tgt.x - 0.05, tgt.y, tgt.z);
        M.scale(T, T, 0.16, rOuter * 0.64, rOuter * 0.64);
        this.puBatch.push(T, 0.98, 0.98, 1.0, 0.95);
        M.fromTranslation(T, tgt.x - 0.09, tgt.y, tgt.z);
        M.scale(T, T, 0.18, rOuter * 0.32, rOuter * 0.32);
        this.puBatch.push(T, col[0], col[1], col[2], 0.98);
      }
    }

    // Cámara
    const fo = this.focusOverride;
    this.focus.x = fo ? fo.x : bx; this.focus.y = fo ? fo.y : by; this.focus.z = fo ? fo.z : bz;
    this.cam.aspect = this.r.canvas.width / this.r.canvas.height;
    this.director.update(dt, this.focus);
    const nearVisible = this.cam.pos[2] < (this.isFutsal ? 14 : 47);
    for (const it of this.stadium.near) it.visible = nearVisible;
    this.updateCloth(dt, windX, windZ, bx, by, bz);
    updateGlow(this.stadium, this.cam);

    // Ambiente
    const ex = this.exciteNow, et = this.exciteTarget;
    for (let i = 0; i < 2; i++) ex[i] += (et[i] - ex[i]) * Math.min(1, dt * 3);
    if (this.exciteHold > 0) this.exciteHold -= dt;
    else { et[0] += (0.02 - et[0]) * Math.min(1, dt * 0.6); et[1] += (0.02 - et[1]) * Math.min(1, dt * 0.6); }
    // Pulso luminoso en vallas LED cuando la grada celebra (cero coste GPU extra)
    if (this.stadium && this.stadium.adsMat) {
      const exMax = Math.max(ex[0], ex[1]);
      this.stadium.adsMat.emissive = (this.isFutsal ? 0.10 : night ? 0.18 : 0.04) + exMax * (this.isFutsal ? 0.18 : 0.42);
    }
    this.env.excite = ex;
    this.env.shadowFocus[0] = this.focus.x * 0.8;
    this.env.shadowFocus[1] = this.focus.z * 0.6;
    this.r.render(this.scene, this.cam, this.env, time);
  }

  billboard(o, x, y, z, s) {
    const v = this.cam.view;
    o[0] = v[0] * s; o[1] = v[4] * s; o[2] = v[8] * s; o[3] = 0;
    o[4] = v[1] * s; o[5] = v[5] * s; o[6] = v[9] * s; o[7] = 0;
    o[8] = v[2]; o[9] = v[6]; o[10] = v[10]; o[11] = 0;
    o[12] = x; o[13] = y; o[14] = z; o[15] = 1;
  }

  rollBall(x, y, z, spinY = 0, dt = 0, scale = 1) {
    const l = this.ballLast;
    if (!l) { this.ballLast = [x, y, z]; return; }
    const dx = x - l[0], dz = z - l[2];
    l[0] = x; l[1] = y; l[2] = z;
    const d = Math.hypot(dx, dz);
    const q = this.ballQ;
    if (d >= 1e-5 && d <= 3) {
      // Eje de giro: vertical x dirección de avance
      const ax = dz / d, az = -dx / d;
      const half = (d / (BALL.R * Math.max(0.5, scale))) * 0.5;
      const s = Math.sin(half), c = Math.cos(half);
      const rx = ax * s, rz = az * s, rw = c;
      const nx = rw * q[0] + rx * q[3] - rz * q[1];
      const ny = rw * q[1] - rx * q[2] + rz * q[0];
      const nz = rw * q[2] + rx * q[1] + rz * q[3];
      const nw = rw * q[3] - rx * q[0] - rz * q[2];
      const n = Math.hypot(nx, ny, nz, nw) || 1;
      q[0] = nx / n; q[1] = ny / n; q[2] = nz / n; q[3] = nw / n;
    }
    if (Math.abs(spinY) > 0.02 && dt > 0) {
      const halfY = (-spinY * 14 * Math.min(dt, 0.05)) * 0.5;
      const ry = Math.sin(halfY), rw = Math.cos(halfY);
      const nx = rw * q[0] + ry * q[2];
      const ny = rw * q[1] + ry * q[3];
      const nz = rw * q[2] - ry * q[0];
      const nw = rw * q[3] - ry * q[1];
      const n = Math.hypot(nx, ny, nz, nw) || 1;
      q[0] = nx / n; q[1] = ny / n; q[2] = nz / n; q[3] = nw / n;
    }
  }

  quatMatrix() {
    const [x, y, z, w] = this.ballQ;
    const o = Q;
    o[0] = 1 - 2 * (y * y + z * z); o[1] = 2 * (x * y + z * w); o[2] = 2 * (x * z - y * w); o[3] = 0;
    o[4] = 2 * (x * y - z * w); o[5] = 1 - 2 * (x * x + z * z); o[6] = 2 * (y * z + x * w); o[7] = 0;
    o[8] = 2 * (x * z + y * w); o[9] = 2 * (y * z - x * w); o[10] = 1 - 2 * (x * x + y * y); o[11] = 0;
    o[12] = 0; o[13] = 0; o[14] = 0; o[15] = 1;
    return o;
  }

  updateCloth(dt, windX = 1.4, windZ = 0.6, bx = 0, by = 0, bz = 0) {
    if (!dt || dt <= 0 || !this.stadium) return;
    if (this.netActiveT > 0) this.netActiveT = Math.max(0, this.netActiveT - dt);
    const nets = this.stadium.goalNets;
    if (nets && (this.clothEnabled || this.netActiveT > 0)) {
      for (const key of ['west', 'east']) {
        const net = nets[key];
        if (net && net.xpbd && net.xpbd.step(dt, windX, windZ, bx, by, bz)) {
          this.r.updateGeometry(net.geo, net.xpbd.vertices);
        }
      }
    }
    if (!this.clothEnabled) return;
    const flags = this.stadium.cornerFlags;
    if (flags) {
      for (let i = 0; i < flags.length; i++) {
        const fl = flags[i];
        fl.sim.step(dt, windX, windZ, bx, by, bz);
        this.r.updateGeometry(fl.geo, fl.sim.vertices);
      }
    }
  }

  spawnBurst(x, y, z, s0 = 0.4, s1 = 2.2, dur = 0.36, color = [0.45, 0.92, 1.0], flat = false) {
    if (!this.bursts) return;
    const b = this.bursts[this.burstHead];
    this.burstHead = (this.burstHead + 1) % this.bursts.length;
    if (b.life <= 0) this.burstActive++;
    b.life = dur; b.max = dur;
    b.x = x; b.y = y; b.z = z;
    b.s0 = s0; b.s1 = s1;
    b.r = color[0]; b.g = color[1]; b.b = color[2];
    b.flat = flat;
  }

  updateBursts(dt) {
    if (!this.burstBatch) return;
    this.burstBatch.reset();
    if (!this.burstActive || !dt || dt <= 0) return;
    const step = Math.min(dt, 0.05);
    let alive = 0;
    for (let i = 0; i < this.bursts.length; i++) {
      const b = this.bursts[i];
      if (b.life <= 0) continue;
      b.life -= step;
      if (b.life <= 0) continue;
      alive++;
      const t = 1 - b.life / b.max;
      const sc = lerp(b.s0, b.s1, 1 - (1 - t) * (1 - t));
      const a = Math.sin((1 - t) * Math.PI * 0.5) * 0.92;
      if (b.flat) {
        M.fromTranslation(T, b.x, b.y, b.z);
        M.rotateX(T, T, -Math.PI / 2);
        M.scale(T, T, sc, sc, 1);
      } else {
        this.billboard(T, b.x, b.y, b.z, sc);
      }
      this.burstBatch.push(T, b.r, b.g, b.b, a);
    }
    this.burstActive = alive;
  }

  spawnGkSaveBurst(x, y, z, scale = 2.6, dur = 0.44, color = [0.68, 1.0, 0.96]) {
    if (!this.gkSaves || this.qPreset?.id === 'ultrabaja') return;
    const b = this.gkSaves[this.gkSaveHead];
    this.gkSaveHead = (this.gkSaveHead + 1) % this.gkSaves.length;
    b.life = dur; b.max = dur;
    b.x = x; b.y = y; b.z = z;
    b.s0 = Math.max(0.45, scale * 0.28);
    b.s1 = scale;
    b.r = color[0]; b.g = color[1]; b.b = color[2];
  }

  spawnGkDiveTrail(x, y, z, len = 3.4, wid = 1.4, ang = 0) {
    if (!this.gkTrails || this.qPreset?.id === 'ultrabaja') return;
    const t = this.gkTrails[this.gkTrailHead];
    this.gkTrailHead = (this.gkTrailHead + 1) % this.gkTrails.length;
    t.life = 0.48; t.max = 0.48;
    t.x = x; t.y = Math.max(0.05, y); t.z = z;
    t.ang = ang; t.len = len; t.wid = wid;
  }

  updateGkFX(dt) {
    const step = dt && dt > 0 ? Math.min(dt, 0.05) : 0;
    if (this.gkSaveBatch && this.gkSaves) {
      this.gkSaveBatch.reset();
      for (let i = 0; i < this.gkSaves.length; i++) {
        const b = this.gkSaves[i];
        if (b.life <= 0) continue;
        if (step > 0) b.life -= step;
        if (b.life <= 0) continue;
        const p = 1 - b.life / b.max;
        const sc = lerp(b.s0, b.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.95;
        this.billboard(T, b.x, b.y, b.z, sc);
        this.gkSaveBatch.push(T, b.r, b.g, b.b, a);
      }
    }
    if (this.gkTrailBatch && this.gkTrails) {
      this.gkTrailBatch.reset();
      for (let i = 0; i < this.gkTrails.length; i++) {
        const t = this.gkTrails[i];
        if (t.life <= 0) continue;
        if (step > 0) t.life -= step;
        if (t.life <= 0) continue;
        const p = 1 - t.life / t.max;
        const scLen = t.len * (0.72 + p * 0.48);
        const scWid = t.wid * (1 - p * 0.25);
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.85;
        M.fromTranslation(T, t.x, t.y, t.z);
        M.rotateY(T, T, -t.ang);
        M.scale(T, T, scLen, 1, scWid);
        this.gkTrailBatch.push(T, 0.72, 1.0, 0.96, a, 0.08, 0.22, 0.84, 0.56);
      }
    }
  }

  spawnSetPieceRing(x, y, z, scale = 3.6, color = [1.0, 0.9, 0.52]) {
    if (!this.spRings || this.qPreset?.id === 'ultrabaja') return;
    const g = this.spRings[this.spRingHead];
    this.spRingHead = (this.spRingHead + 1) % this.spRings.length;
    g.life = 0.54; g.max = 0.54;
    g.x = x; g.y = Math.max(0.04, y); g.z = z;
    g.s0 = Math.max(0.55, scale * 0.22);
    g.s1 = scale;
    g.r = color[0]; g.g = color[1]; g.b = color[2];
  }

  updateSetPieceFX(dt) {
    if (!this.spRingBatch || !this.spRings) return;
    this.spRingBatch.reset();
    const step = dt && dt > 0 ? Math.min(dt, 0.05) : 0;
    for (let i = 0; i < this.spRings.length; i++) {
      const g = this.spRings[i];
      if (g.life <= 0) continue;
      if (step > 0) g.life -= step;
      if (g.life <= 0) continue;
      const p = 1 - g.life / g.max;
      const sc = lerp(g.s0, g.s1, 1 - (1 - p) * (1 - p));
      const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.92;
      M.fromTranslation(T, g.x, g.y, g.z);
      M.rotateY(T, T, p * 0.65);
      M.scale(T, T, sc, 1, sc);
      this.spRingBatch.push(T, g.r, g.g, g.b, a);
    }
  }

  spawnGoalFlare(x, y, z, scale = 8.2, color = [1.0, 0.92, 0.58]) {
    if (!this.goalFlares || this.qPreset?.id === 'ultrabaja') return;
    const g = this.goalFlares[this.goalFlareHead];
    this.goalFlareHead = (this.goalFlareHead + 1) % this.goalFlares.length;
    g.life = 1.45; g.max = 1.45;
    g.x = x; g.y = Math.max(2.0, y); g.z = z;
    g.s0 = scale * 0.24; g.s1 = scale;
    g.r = color[0]; g.g = color[1]; g.b = color[2];
  }

  spawnSpeedLine(x, y, z, ang = 0, len = 2.6, wid = 0.95) {
    if (!this.speedLines || this.qPreset?.id === 'ultrabaja') return;
    const s = this.speedLines[this.speedLineHead];
    this.speedLineHead = (this.speedLineHead + 1) % this.speedLines.length;
    s.life = 0.34; s.max = 0.34;
    s.x = x - Math.cos(ang) * 0.85; s.y = y; s.z = z - Math.sin(ang) * 0.85;
    s.ang = ang; s.len = len; s.wid = wid;
  }

  spawnTackleBlast(x, y, z, scale = 2.4, color = [1.0, 0.92, 0.62]) {
    if (!this.tackles || this.qPreset?.id === 'ultrabaja') return;
    const t = this.tackles[this.tackleHead];
    this.tackleHead = (this.tackleHead + 1) % this.tackles.length;
    t.life = 0.42; t.max = 0.42;
    t.x = x; t.y = Math.max(0.04, y); t.z = z;
    t.s0 = scale * 0.24; t.s1 = scale;
    t.r = color[0]; t.g = color[1]; t.b = color[2];
  }

  spawnCardFlash(x, y, z, scale = 3.6, color = [1.0, 0.88, 0.28]) {
    if (!this.cardFlashes || this.qPreset?.id === 'ultrabaja') return;
    const f = this.cardFlashes[this.cardFlashHead];
    this.cardFlashHead = (this.cardFlashHead + 1) % this.cardFlashes.length;
    f.life = 0.72; f.max = 0.72;
    f.x = x; f.y = Math.max(1.8, y); f.z = z;
    f.s0 = scale * 0.28; f.s1 = scale;
    f.r = color[0]; f.g = color[1]; f.b = color[2];
  }

  spawnSparkFlare(x, y, z, scale = 1.85, color = [1.0, 0.92, 0.56]) {
    if (!this.sparks || this.qPreset?.id === 'ultrabaja') return;
    const s = this.sparks[this.sparkHead];
    this.sparkHead = (this.sparkHead + 1) % this.sparks.length;
    s.life = 0.46; s.max = 0.46;
    s.x = x; s.y = Math.max(0.25, y); s.z = z;
    s.s0 = scale * 0.24; s.s1 = scale;
    s.r = color[0]; s.g = color[1]; s.b = color[2];
  }

  spawnNetRippleGlow(x, y, z, scale = 4.6, color = [0.45, 1.0, 0.72]) {
    if (!this.netRipples || this.qPreset?.id === 'ultrabaja') return;
    const now = performance.now();
    if (this._netRippleAt && now - this._netRippleAt < 220 && scale < 5.5) return;
    this._netRippleAt = now;
    const n = this.netRipples[this.netRippleHead];
    this.netRippleHead = (this.netRippleHead + 1) % this.netRipples.length;
    n.life = 0.72; n.max = 0.72;
    n.x = x; n.y = Math.max(0.7, y); n.z = z;
    n.s0 = scale * 0.16; n.s1 = scale;
    n.r = color[0]; n.g = color[1]; n.b = color[2];
  }

  spawnOffsideBeam(x, z = 0) {
    if (!this.offsideBeams || this.qPreset?.id === 'ultrabaja') return;
    const b = this.offsideBeams[this.offsideBeamHead];
    this.offsideBeamHead = (this.offsideBeamHead + 1) % this.offsideBeams.length;
    b.life = 1.75; b.max = 1.75;
    b.x = x; b.y = 0.04; b.z = z;
    b.width = PITCH.HW * 2.05;
  }

  spawnStaminaRing(x, z, scale = 3.2, color = [0.35, 1.0, 0.88]) {
    if (!this.staminaRings || this.qPreset?.id === 'ultrabaja') return;
    const s = this.staminaRings[this.staminaRingHead];
    this.staminaRingHead = (this.staminaRingHead + 1) % this.staminaRings.length;
    s.life = 0.68; s.max = 0.68;
    s.x = x; s.y = 0.045; s.z = z;
    s.s0 = scale * 0.25; s.s1 = scale;
    s.r = color[0]; s.g = color[1]; s.b = color[2];
  }

  spawnPostClangSpark(x, y, z, scale = 3.6, color = [1.0, 0.88, 0.62]) {
    if (!this.postSparks || this.qPreset?.id === 'ultrabaja') return;
    const p = this.postSparks[this.postSparkHead];
    this.postSparkHead = (this.postSparkHead + 1) % this.postSparks.length;
    p.life = 0.56; p.max = 0.56;
    p.x = x; p.y = Math.max(0.45, y); p.z = z;
    p.s0 = scale * 0.14; p.s1 = scale;
    p.r = color[0]; p.g = color[1]; p.b = color[2];
  }

  spawnWhistleWave(x, z, scale = 9.0, color = [0.82, 0.95, 1.0]) {
    if (!this.whistleWaves || this.qPreset?.id === 'ultrabaja') return;
    const w = this.whistleWaves[this.whistleWaveHead];
    this.whistleWaveHead = (this.whistleWaveHead + 1) % this.whistleWaves.length;
    w.life = 0.85; w.max = 0.85;
    w.x = x; w.y = 0.05; w.z = z;
    w.s0 = 0.9; w.s1 = scale;
    w.r = color[0]; w.g = color[1]; w.b = color[2];
  }

  triggerGoalLineGlow(side = 0, dur = 2.0) {
    this.goalLineGlowSide = side;
    this.goalLineGlowT = Math.max(this.goalLineGlowT || 0, dur);
  }

  spawnCometVortex(x, y, z, scale = 4.6) {
    if (!this.comets || this.qPreset?.id === 'ultrabaja') return;
    const c = this.comets[this.cometHead];
    this.cometHead = (this.cometHead + 1) % this.comets.length;
    c.life = 0.65; c.max = 0.65;
    c.x = x; c.y = Math.max(0.45, y); c.z = z;
    c.s0 = scale * 0.22; c.s1 = scale;
  }

  spawnRoarBlast(x, y, z, scale = 5.4) {
    if (!this.roars || this.qPreset?.id === 'ultrabaja') return;
    const r = this.roars[this.roarHead];
    this.roarHead = (this.roarHead + 1) % this.roars.length;
    r.life = 0.56; r.max = 0.56;
    r.x = x; r.y = Math.max(0.45, y); r.z = z;
    r.s0 = scale * 0.20; r.s1 = scale;
  }

  updatePolishFX(dt, time, bx, by, bz, bSpeed, overlay, night) {
    const step = dt && dt > 0 ? Math.min(dt, 0.05) : 0;
    const lowSpec = this.qPreset?.id === 'ultrabaja';

    // #7 Emblema sutil del círculo central sobre el césped
    if (this.centerCrestBatch) {
      M.fromTranslation(T, 0, 0.015, 0);
      M.scale(T, T, 9.2, 1, 9.2);
      this.centerCrestBatch.push(T, 1, 1, 1, night ? 0.52 : 0.34);
    }

    // #5 Haces anamórficos en reflectores de estadio (noche o celebración de gol)
    if (!lowSpec && this.floodFlareBatch && (night || this.setup.weather === 'atardecer' || overlay.goalCeleb)) {
      const aBase = night ? 0.42 : overlay.goalCeleb ? 0.34 : 0.20;
      const pulse = 0.88 + Math.sin(time * 2.2) * 0.12;
      const spots = [
        [-48, 22, -32], [48, 22, -32], [-48, 22, 32], [48, 22, 32],
      ];
      for (let i = 0; i < spots.length; i++) {
        const sp = spots[i];
        this.billboard(T, sp[0], sp[1], sp[2], 14.5 * pulse);
        M.scale(T, T, 1.9, 0.48, 1);
        this.floodFlareBatch.push(T, 0.92, 0.96, 1.0, aBase * pulse);
      }
    }

    // #6 Aura energética alrededor del balón potente/dorado y jugadores en racha
    if (!lowSpec && this.powerAuraBatch) {
      if (bSpeed > 22 || overlay.trailGold) {
        const k = clamp((bSpeed - 18) / 14, 0.38, 1);
        const sc = 0.88 + Math.sin(time * 22) * 0.14;
        this.billboard(T, bx, by + 0.11, bz, sc);
        const col = overlay.trailGold ? [1.0, 0.86, 0.32] : [0.95, 0.82, 0.56];
        this.powerAuraBatch.push(T, col[0], col[1], col[2], 0.72 * k);
      }
      if (Array.isArray(overlay.onFirePlayers)) {
        for (let i = 0; i < overlay.onFirePlayers.length && i < 6; i++) {
          const idx = overlay.onFirePlayers[i];
          if (idx < 0 || idx >= ENTITIES) continue;
          const k = HEADER + idx * STRIDE;
          if (this.f[k + 6] < 0) continue;
          const pulse = 1.65 + Math.sin(time * 8 + idx) * 0.15;
          this.billboard(T, this.f[k], this.f[k + 1] + 0.95, this.f[k + 2], pulse);
          this.powerAuraBatch.push(T, 1.0, 0.78, 0.35, 0.28);
        }
      }
    }

    // #9 Reflejos bokeh climáticos suaves en lluvia o nieve
    if (!lowSpec && this.glintBatch && (this.setup.weather === 'lluvia' || this.setup.weather === 'nieve')) {
      const snow = this.setup.weather === 'nieve';
      for (let i = 0; i < 10; i++) {
        const gx = bx + Math.sin(time * 0.35 + i * 2.4) * 26;
        const gz = bz + Math.cos(time * 0.28 + i * 1.9) * 18;
        const gy = ((8.5 - ((time * (snow ? 1.4 : 4.2) + i * 1.7) % 8.5)) + 0.8);
        const sc = snow ? 0.55 + (i % 3) * 0.18 : 0.78 + (i % 3) * 0.22;
        this.billboard(T, gx, gy, gz, sc);
        this.glintBatch.push(T, 0.85, 0.95, 1.0, snow ? 0.42 : 0.28);
      }
    }

    // Actualizar bursts #1, #2, #3, #4 y #8
    if (this.goalFlareBatch && this.goalFlares) {
      this.goalFlareBatch.reset();
      for (let i = 0; i < this.goalFlares.length; i++) {
        const g = this.goalFlares[i];
        if (g.life <= 0) continue;
        if (step > 0) g.life -= step;
        if (g.life <= 0) continue;
        const p = 1 - g.life / g.max;
        const sc = lerp(g.s0, g.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.95;
        this.billboard(T, g.x, g.y + p * 2.8, g.z, sc);
        M.scale(T, T, 1.45, 0.95, 1);
        this.goalFlareBatch.push(T, g.r, g.g, g.b, a);
      }
    }
    if (this.speedLineBatch && this.speedLines) {
      this.speedLineBatch.reset();
      for (let i = 0; i < this.speedLines.length; i++) {
        const s = this.speedLines[i];
        if (s.life <= 0) continue;
        if (step > 0) s.life -= step;
        if (s.life <= 0) continue;
        const p = 1 - s.life / s.max;
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.82;
        M.fromTranslation(T, s.x, s.y, s.z);
        M.rotateY(T, T, -s.ang);
        M.scale(T, T, s.len * (0.8 + p * 0.45), 1, s.wid * (1 - p * 0.25));
        this.speedLineBatch.push(T, 0.72, 0.96, 1.0, a, 0.08, 0.22, 0.84, 0.56);
      }
    }
    if (this.tackleBatch && this.tackles) {
      this.tackleBatch.reset();
      for (let i = 0; i < this.tackles.length; i++) {
        const t = this.tackles[i];
        if (t.life <= 0) continue;
        if (step > 0) t.life -= step;
        if (t.life <= 0) continue;
        const p = 1 - t.life / t.max;
        const sc = lerp(t.s0, t.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.88;
        M.fromTranslation(T, t.x, t.y, t.z);
        M.rotateY(T, T, p * 0.8);
        M.scale(T, T, sc, 1, sc);
        this.tackleBatch.push(T, t.r, t.g, t.b, a);
      }
    }
    if (this.cardFlashBatch && this.cardFlashes) {
      this.cardFlashBatch.reset();
      for (let i = 0; i < this.cardFlashes.length; i++) {
        const f = this.cardFlashes[i];
        if (f.life <= 0) continue;
        if (step > 0) f.life -= step;
        if (f.life <= 0) continue;
        const p = 1 - f.life / f.max;
        const sc = lerp(f.s0, f.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.95;
        this.billboard(T, f.x, f.y + p * 0.65, f.z, sc);
        this.cardFlashBatch.push(T, f.r, f.g, f.b, a);
      }
    }
    if (this.sparkBatch && this.sparks) {
      this.sparkBatch.reset();
      for (let i = 0; i < this.sparks.length; i++) {
        const s = this.sparks[i];
        if (s.life <= 0) continue;
        if (step > 0) s.life -= step;
        if (s.life <= 0) continue;
        const p = 1 - s.life / s.max;
        const sc = lerp(s.s0, s.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.94;
        this.billboard(T, s.x, s.y + p * 0.45, s.z, sc);
        this.sparkBatch.push(T, s.r, s.g, s.b, a);
      }
    }

    // === ACTUALIZACIÓN DE LOS 9 NUEVOS ASSETS ===
    // #N3 Halo dorado de saque inicial e intro
    if (!lowSpec && this.kickoffHaloBatch && (overlay.isKickoff || overlay.isIntro)) {
      const pulse = 1 + Math.sin(time * 2.8) * 0.04;
      M.fromTranslation(T, 0, 0.025, 0);
      M.rotateY(T, T, time * 0.22);
      M.scale(T, T, 11.2 * pulse, 1, 11.2 * pulse);
      this.kickoffHaloBatch.push(T, 1.0, 0.92, 0.68, night ? 0.58 : 0.42);
    }

    // #N7 Tapete radial luminoso en el punto de penalti durante PENALTY/SHOOTOUT
    if (this.penSpotMatBatch && overlay.penTarget) {
      const F = this.isFutsal ? FUTSAL_PITCH : PITCH;
      const px = (overlay.penTarget.x >= 0 ? 1 : -1) * (F.HL - (this.isFutsal ? F.PEN2_SPOT : 11));
      const pulse = 1 + Math.sin(time * 4.5) * 0.05;
      M.fromTranslation(T, px, 0.024, 0);
      M.rotateY(T, T, -time * 0.5);
      M.scale(T, T, (this.isFutsal ? 2.6 : 3.8) * pulse, 1, (this.isFutsal ? 2.6 : 3.8) * pulse);
      this.penSpotMatBatch.push(T, 1, 1, 1, 0.88);
    }

    // #N8 Haz láser de tecnología de gol (Goal-Line Tech)
    if (this.goalLineGlowT > 0) this.goalLineGlowT = Math.max(0, this.goalLineGlowT - step);
    if (!lowSpec && this.goalLineGlowBatch && (this.goalLineGlowT > 0 || overlay.goalCeleb || overlay.penTarget)) {
      const F = this.isFutsal ? FUTSAL_PITCH : PITCH;
      const alpha = this.goalLineGlowT > 0
        ? clamp(this.goalLineGlowT * 0.7, 0.25, 0.88)
        : overlay.goalCeleb ? 0.72 : 0.40;
      const drawGoalLine = (gx) => {
        M.fromTranslation(T, gx, 0.032, 0);
        M.rotateY(T, T, Math.PI * 0.5);
        M.scale(T, T, this.isFutsal ? 5.2 : 8.6, 1, 0.95);
        this.goalLineGlowBatch.push(T, 0.35, 1.0, 0.74, alpha);
      };
      if (this.goalLineGlowSide === 1) drawGoalLine(F.HL - 0.05);
      else if (this.goalLineGlowSide === -1) drawGoalLine(-F.HL + 0.05);
      else {
        drawGoalLine(F.HL - 0.05);
        drawGoalLine(-F.HL + 0.05);
      }
    }

    // #N1 Ondas hexagonales en la red
    if (this.netRippleBatch && this.netRipples) {
      this.netRippleBatch.reset();
      for (let i = 0; i < this.netRipples.length; i++) {
        const n = this.netRipples[i];
        if (n.life <= 0) continue;
        if (step > 0) n.life -= step;
        if (n.life <= 0) continue;
        const p = 1 - n.life / n.max;
        const sc = lerp(n.s0, n.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.88;
        this.billboard(T, n.x, n.y, n.z, sc);
        this.netRippleBatch.push(T, n.r, n.g, n.b, a);
      }
    }

    // #N2 Haces láser de fuera de juego
    if (this.offsideBeamBatch && this.offsideBeams) {
      this.offsideBeamBatch.reset();
      for (let i = 0; i < this.offsideBeams.length; i++) {
        const b = this.offsideBeams[i];
        if (b.life <= 0) continue;
        if (step > 0) b.life -= step;
        if (b.life <= 0) continue;
        const p = 1 - b.life / b.max;
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.92;
        M.fromTranslation(T, b.x, b.y, 0);
        M.rotateY(T, T, Math.PI * 0.5);
        M.scale(T, T, b.width, 1, 2.4);
        this.offsideBeamBatch.push(T, 1.0, 0.36, 0.28, a);
      }
    }

    // #N4 Anillos de energía con chevrones
    if (this.staminaRingBatch && this.staminaRings) {
      this.staminaRingBatch.reset();
      for (let i = 0; i < this.staminaRings.length; i++) {
        const s = this.staminaRings[i];
        if (s.life <= 0) continue;
        if (step > 0) s.life -= step;
        if (s.life <= 0) continue;
        const p = 1 - s.life / s.max;
        const sc = lerp(s.s0, s.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.90;
        M.fromTranslation(T, s.x, s.y, s.z);
        M.rotateY(T, T, p * 2.2);
        M.scale(T, T, sc, 1, sc);
        this.staminaRingBatch.push(T, s.r, s.g, s.b, a);
      }
    }

    // #N5 Chispas metálicas de palo/larguero
    if (this.postSparkBatch && this.postSparks) {
      this.postSparkBatch.reset();
      for (let i = 0; i < this.postSparks.length; i++) {
        const s = this.postSparks[i];
        if (s.life <= 0) continue;
        if (step > 0) s.life -= step;
        if (s.life <= 0) continue;
        const p = 1 - s.life / s.max;
        const sc = lerp(s.s0, s.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.96;
        this.billboard(T, s.x, s.y, s.z, sc);
        this.postSparkBatch.push(T, s.r, s.g, s.b, a);
      }
    }

    // #N6 Ondas acústicas del silbato
    if (this.whistleWaveBatch && this.whistleWaves) {
      this.whistleWaveBatch.reset();
      for (let i = 0; i < this.whistleWaves.length; i++) {
        const w = this.whistleWaves[i];
        if (w.life <= 0) continue;
        if (step > 0) w.life -= step;
        if (w.life <= 0) continue;
        const p = 1 - w.life / w.max;
        const sc = lerp(w.s0, w.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.72;
        M.fromTranslation(T, w.x, w.y, w.z);
        M.rotateY(T, T, p * 0.6);
        M.scale(T, T, sc, 1, sc);
        this.whistleWaveBatch.push(T, w.r, w.g, w.b, a);
      }
    }

    if (this.cometBatch && this.comets) {
      this.cometBatch.reset();
      for (let i = 0; i < this.comets.length; i++) {
        const c = this.comets[i];
        if (c.life <= 0) continue;
        if (step > 0) c.life -= step;
        if (c.life <= 0) continue;
        const p = 1 - c.life / c.max;
        const sc = lerp(c.s0, c.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.94;
        this.billboard(T, c.x, c.y, c.z, sc);
        M.rotateZ(T, T, p * 3.8);
        this.cometBatch.push(T, 0.45, 0.92, 1.0, a);
      }
    }
    if (this.roarBatch && this.roars) {
      this.roarBatch.reset();
      for (let i = 0; i < this.roars.length; i++) {
        const r = this.roars[i];
        if (r.life <= 0) continue;
        if (step > 0) r.life -= step;
        if (r.life <= 0) continue;
        const p = 1 - r.life / r.max;
        const sc = lerp(r.s0, r.s1, 1 - (1 - p) * (1 - p));
        const a = Math.sin((1 - p) * Math.PI * 0.5) * 0.96;
        this.billboard(T, r.x, r.y, r.z, sc);
        M.rotateZ(T, T, p * 0.9);
        this.roarBatch.push(T, 1.0, 0.86, 0.48, a);
      }
    }
  }

  spawnFX(x, y, z, count, kind = 'turf') {
    const w = this.setup.weather;
    const moisture = this.turf ? this.turf.moisture : 0.22;
    const wear = turfWearAt(x, z);
    for (let i = 0; i < count; i++) {
      let k = kind;
      if (k === 'turf') {
        if (this.isFutsal) k = Math.random() < 0.72 ? 'spark' : 'dust';
        else if (moisture > 0.6) k = Math.random() < 0.78 ? 'water' : 'blade';
        else if (w === 'nieve') k = 'snow';
        else if (wear > 0.14 || moisture < 0.14) k = Math.random() < 0.55 ? 'blade' : 'dust';
        else k = Math.random() < 0.8 ? 'blade' : 'dust';
      }
      const p = this.fx[this.fxHead];
      this.fxHead = (this.fxHead + 1) % this.fx.length;
      const a = Math.random() * Math.PI * 2;
      const sp = k === 'spark' ? 2.4 + Math.random() * 4.0
        : k === 'water' ? 1.4 + Math.random() * 3.4
          : k === 'dust' ? 0.4 + Math.random() * 1.4
            : 1.0 + Math.random() * 2.8;
      p.kind = k;
      p.x = x + (Math.random() - 0.5) * 0.24;
      p.y = y;
      p.z = z + (Math.random() - 0.5) * 0.24;
      p.vx = Math.cos(a) * sp;
      p.vy = (k === 'spark' ? 1.8 : k === 'water' ? 1.3 : k === 'dust' ? 0.5 : 1.15) + Math.random() * (k === 'dust' ? 1.1 : 2.5);
      p.vz = Math.sin(a) * sp;
      p.max = k === 'spark' ? 0.22 + Math.random() * 0.16 : k === 'dust' ? 0.42 + Math.random() * 0.34 : 0.28 + Math.random() * 0.28;
      p.life = p.max;
      this.fxActive++;
      p.rot = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 14;
      p.s = k === 'gold' ? 0.065 : k === 'spark' ? 0.045 : k === 'dust' ? 0.06 + Math.random() * 0.05 : 0.036 + Math.random() * 0.03;
      if (k === 'blade') {
        p.sx = 0.022; p.sy = 0.065 + Math.random() * 0.04; p.sz = 0.012;
        p.r = 0.14; p.g = 0.44 + Math.random() * 0.18; p.b = 0.14;
      } else if (k === 'water') {
        p.sx = p.s * 0.72; p.sy = p.s * 1.25; p.sz = p.s * 0.72;
        p.r = 0.76; p.g = 0.9; p.b = 1.0;
      } else if (k === 'dust') {
        p.sx = p.s; p.sy = p.s * 0.65; p.sz = p.s;
        p.r = 0.56; p.g = 0.48; p.b = 0.34;
      } else if (k === 'snow') {
        p.sx = p.s; p.sy = p.s; p.sz = p.s;
        p.r = 0.93; p.g = 0.97; p.b = 1;
      } else if (k === 'gold') {
        p.sx = p.s; p.sy = p.s; p.sz = p.s;
        p.r = 1; p.g = 0.85; p.b = 0.24;
      } else if (k === 'spark') {
        p.sx = p.s * 1.6; p.sy = p.s * 0.65; p.sz = p.s * 0.65;
        p.r = 0.98; p.g = 0.98; p.b = 1.0;
      } else {
        p.sx = p.s; p.sy = p.s; p.sz = p.s;
        p.r = 0.2; p.g = 0.5; p.b = 0.2;
      }
    }
  }

  updateFX(dt) {
    this.fxBatch.reset();
    if (!this.fxActive || !dt || dt <= 0) return;
    const step = Math.min(dt, 0.05);
    let alive = 0;
    for (let i = 0; i < this.fx.length; i++) {
      const p = this.fx[i];
      if (p.life <= 0) continue;
      p.life -= step;
      if (p.life <= 0) continue;
      alive++;
      const g = p.kind === 'dust' ? 1.8 : p.kind === 'snow' ? 4.5 : p.kind === 'confetti' ? 2.6 : p.kind === 'firework' ? 4.2 : 9.8;
      p.vy -= g * step;
      if (p.kind === 'dust' || p.kind === 'confetti' || p.kind === 'firework') {
        const d = Math.exp((p.kind === 'confetti' ? -1.4 : p.kind === 'firework' ? -0.9 : -3.2) * step);
        p.vx *= d; p.vz *= d;
      }
      p.x += p.vx * step;
      p.y = Math.max(0.02, p.y + p.vy * step);
      p.z += p.vz * step;
      p.rot += p.spin * step;
      const k = p.life / p.max;
      M.fromTranslation(T, p.x, p.y, p.z);
      if (p.kind === 'blade' || p.kind === 'confetti') {
        M.rotateY(T, T, p.rot);
        M.rotateX(T, T, p.rot * 0.7);
        const sc = p.kind === 'confetti' ? (0.85 + 0.3 * k) : (0.6 + 0.4 * k);
        M.scale(T, T, p.sx * sc, p.sy * sc, p.sz * sc);
        this.fxBatch.push(T, p.r, p.g, p.b, p.kind === 'confetti' ? Math.min(0.95, k * 1.2) : k * 0.88);
      } else if (p.kind === 'firework') {
        const sc = 0.45 + 0.85 * Math.sin(k * Math.PI * 0.5);
        M.scale(T, T, p.sx * sc, p.sy * sc, p.sz * sc);
        this.fxBatch.push(T, p.r, p.g, p.b, Math.min(1, k * 1.35));
      } else if (p.kind === 'dust') {
        const grow = 1.65 - 0.65 * k;
        M.scale(T, T, p.sx * grow, p.sy * grow, p.sz * grow);
        this.fxBatch.push(T, p.r, p.g, p.b, k * 0.42);
      } else {
        const sc = 0.6 + 0.4 * k;
        M.scale(T, T, p.sx * sc, p.sy * sc, p.sz * sc);
        this.fxBatch.push(T, p.r, p.g, p.b, k * 0.78);
      }
    }
    this.fxActive = alive;
  }
}
