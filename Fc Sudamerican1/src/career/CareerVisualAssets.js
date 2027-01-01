// Catálogo visual centralizado del Modo Carrera de un Jugador.
// Reúne todos los assets locales recortados bajo ./src/assets/career/ para
// personalizar apariencia, equipamiento, entrenamientos, rasgos, reputación,
// celebraciones, estilo de vida, balones y trofeos.

const BASE = './src/assets/career';

export const CAREER_BOOTS_GALLERY = [
  { id: 'voltio_acido', label: 'Voltio Ácido', tag: 'AGILIDAD', img: `${BASE}/boots/boot_green.jpg`, bootPrimary: '#a3e635', bootAccent: '#111827', bootLaces: '#111827', bootSole: 'neon', bootDesign: 'venom_hex' },
  { id: 'furia_carmesi', label: 'Furia Carmesí', tag: 'POTENCIA', img: `${BASE}/boots/boot_red.jpg`, bootPrimary: '#dc2626', bootAccent: '#1f2937', bootLaces: '#dc2626', bootSole: 'chrome', bootDesign: 'speed_stripes' },
  { id: 'galaxia_noche', label: 'Azul Eléctrico', tag: 'CONTROL', img: `${BASE}/boots/boot_blue.jpg`, bootPrimary: '#0284c7', bootAccent: '#bae6fd', bootLaces: '#1e3a8a', bootSole: 'iridescent', bootDesign: 'lightning' },
  { id: 'oro_relampago', label: 'Oro Real', tag: 'ESTELAR', img: `${BASE}/boots/boot_gold.jpg`, bootPrimary: '#f8fafc', bootAccent: '#eab308', bootLaces: '#f8fafc', bootSole: 'gold', bootDesign: 'gold_collar' },
];

export const CAREER_HAIR_GALLERY = [
  { id: 2, label: 'Rizado Fade', img: `${BASE}/hair/hair_curly_fade.jpg`, hairColor: '#161311', hairFade: 0.72 },
  { id: 5, label: 'Tupé Rubio', img: `${BASE}/hair/hair_quiff.jpg`, hairColor: '#d4a64e', hairFade: 0.65 },
  { id: 6, label: 'Trenzas Pro', img: `${BASE}/hair/hair_braids.jpg`, hairColor: '#161311', hairFade: 0.60 },
  { id: 8, label: 'Corte Raya', img: `${BASE}/hair/hair_buzz_part.jpg`, hairColor: '#261b14', hairFade: 0.85 },
];

export const CAREER_KIT_SHOWCASE = [
  { id: 'blue_stripes', label: 'Franjas Azul/Blanco', img: `${BASE}/kits/kit_blue_stripes.jpg`, shirtFit: 'fitted', jerseyCollar: 'vneck' },
  { id: 'dark_orange', label: 'Alternativa Carbón', img: `${BASE}/kits/kit_dark_orange.jpg`, shirtFit: 'fitted', jerseyCollar: 'crew' },
  { id: 'white_green', label: 'Visitante Esmeralda', img: `${BASE}/kits/kit_white_green.jpg`, shirtFit: 'normal', jerseyCollar: 'vneck' },
  { id: 'yellow_blue', label: 'Clásica Dorada', img: `${BASE}/kits/kit_yellow_blue.jpg`, shirtFit: 'fitted', jerseyCollar: 'vneck' },
];

export const CAREER_BUILD_GALLERY = [
  { id: 'athletic', label: 'Atlético', desc: 'Equilibrado', img: `${BASE}/builds/build_athletic.jpg` },
  { id: 'lean', label: 'Delgado', desc: 'Alta agilidad', img: `${BASE}/builds/build_lean.jpg` },
  { id: 'muscular', label: 'Musculoso', desc: 'Potencia pura', img: `${BASE}/builds/build_muscular.jpg` },
  { id: 'stocky', label: 'Robusto', desc: 'Fuerza y carrera', img: `${BASE}/builds/build_running.jpg` },
];

export const CAREER_TATTOO_SHOWCASE = [
  { id: 'japanese', zone: 'arm_l', label: 'Manga Completa', img: `${BASE}/tattoos/tat_sleeve.jpg` },
  { id: 'tribal', zone: 'arm_r', label: 'Brazalete Tribal', img: `${BASE}/tattoos/tat_armband.jpg` },
  { id: 'wings', zone: 'both_arms', label: 'Alas Antebrazo', img: `${BASE}/tattoos/tat_forearm_wings.jpg` },
  { id: 'neck', zone: 'neck', label: 'Cuello / Constelación', img: `${BASE}/tattoos/tat_neck.jpg` },
];

export const CAREER_CASUAL_WEAR = [
  { id: 'hoodie', label: 'Sudadera Concentración', tag: 'VIAJE', img: `${BASE}/casual/wear_hoodie.jpg` },
  { id: 'tracksuit', label: 'Chaqueta de Club', tag: 'PREVIA', img: `${BASE}/casual/wear_tracksuit.jpg` },
  { id: 'puffer', label: 'Abrigo de Invierno', tag: 'BANQUILLO', img: `${BASE}/casual/wear_puffer.jpg` },
  { id: 'polo', label: 'Polo y Gorra Oficial', tag: 'PRENSA', img: `${BASE}/casual/wear_polo.jpg` },
];

export const CAREER_ACCESSORIES_SHOWCASE = [
  { id: 'tape', label: 'Vendaje Pro', img: `${BASE}/accessories/acc_tape.jpg`, apply: { wristAcc: 'pro_tape', ankleTape: '#f8fafc' } },
  { id: 'sleeves', label: 'Mangas Compresión', img: `${BASE}/accessories/acc_sleeves.jpg`, apply: { armSleeve: 'both', armSleeveColor: '#111827' } },
  { id: 'captain', label: 'Brazalete Capitán', img: `${BASE}/accessories/acc_captain.jpg`, apply: { captainBand: 'red' } },
  { id: 'socks', label: 'Medias Pro', img: `${BASE}/accessories/acc_socks.jpg`, apply: { sockStyle: 'high' } },
  { id: 'headband', label: 'Cinta y Peto GPS', img: `${BASE}/accessories/acc_headband_vest.jpg`, apply: { headband: 'white' } },
  { id: 'smartwatch', label: 'Reloj Deportivo', img: `${BASE}/accessories/acc_smartwatch.jpg`, apply: { watch: 'sport' } },
];

export const CAREER_PITCH_GEAR = [
  { id: 'finger_tape', label: 'Vendaje Dedos', img: `${BASE}/gear/gear_finger_tape.jpg`, apply: { wristAcc: 'pro_tape' } },
  { id: 'shins', label: 'Espinilleras Pro', img: `${BASE}/gear/gear_custom_shins.jpg`, apply: { shinGuards: 'carbon' } },
  { id: 'snood', label: 'Cuello Térmico', img: `${BASE}/gear/gear_neck_snood.jpg`, apply: { neckScarf: '#111827' } },
  { id: 'thermal', label: 'Camiseta Térmica', img: `${BASE}/gear/gear_thermal_shirt.jpg`, apply: { sleeveStyle: 'thermal', undershirtColor: '#111827' } },
  { id: 'knee', label: 'Rodillera Médica', img: `${BASE}/gear/gear_knee_support.jpg`, apply: { kneeBrace: 'both' } },
  { id: 'skull_cap', label: 'Gorro Protector', img: `${BASE}/gear/gear_skull_cap.jpg`, apply: { headband: 'black' } },
  { id: 'gk_gloves', label: 'Guantes Pro', img: `${BASE}/gear/gear_gk_gloves.jpg`, apply: { glovesField: '#111827' } },
  { id: 'shins_alt', label: 'Espinilleras Fibra', img: `${BASE}/gear/gear_shin_guards.jpg`, apply: { shinGuards: 'pro' } },
  { id: 'straps', label: 'Cinta y Soporte', img: `${BASE}/gear/gear_straps.jpg`, apply: { ankleTape: '#111827' } },
];

export const CAREER_PERSONAL_EQUIPMENT = [
  { id: 'duffel', label: 'Bolsa de Equipo', img: `${BASE}/equipment/eq_duffel.jpg` },
  { id: 'bottles', label: 'Hidratación Pro', img: `${BASE}/equipment/eq_bottles.jpg` },
  { id: 'glasses', label: 'Gafas Deportivas', img: `${BASE}/equipment/eq_glasses.jpg`, apply: { faceAccessory: 'sports_glasses' } },
  { id: 'mask', label: 'Máscara Carbono', img: `${BASE}/equipment/eq_face_mask.jpg`, apply: { faceAccessory: 'visor_mask' } },
  { id: 'headset', label: 'Auriculares Élite', img: `${BASE}/equipment/eq_headset.jpg` },
  { id: 'bibs', label: 'Petos Entreno', img: `${BASE}/equipment/eq_bibs.jpg` },
];

export const CAREER_CELEBRATION_GALLERY = [
  { id: 0, label: 'Deslizamiento', img: `${BASE}/celebrations/cel_knee_slide.jpg` },
  { id: 1, label: 'Salto imperial', img: `${BASE}/celebrations/cel_siuuu.jpg` },
  { id: 2, label: 'Brazos al cielo', img: `${BASE}/celebrations/cel_arms_up.jpg` },
  { id: 3, label: 'Voltereta acrobática', img: `${BASE}/celebrations/cel_flip.jpg` },
  { id: 5, label: 'Escuchar a la grada', img: `${BASE}/celebrations/cel_listen.jpg` },
  { id: 6, label: 'Corazón a la afición', img: `${BASE}/celebrations/cel_heart.jpg` },
];

export const CAREER_REPUTATION_BADGES = {
  rookie: { id: 'rookie', label: 'PROSPECTO', img: `${BASE}/reputation/rep_rookie.jpg`, color: '#d97706' },
  rising: { id: 'rising', label: 'PROMESA', img: `${BASE}/reputation/rep_rising.jpg`, color: '#94a3b8' },
  leader: { id: 'leader', label: 'CAPITÁN', img: `${BASE}/reputation/rep_leader.jpg`, color: '#facc15' },
  icon: { id: 'icon', label: 'LEYENDA', img: `${BASE}/reputation/rep_icon.jpg`, color: '#38bdf8' },
};

export const CAREER_TRAIT_BADGES = {
  velocista: `${BASE}/traits/trait_speed.jpg`,
  velocista_ruptura: `${BASE}/traits/trait_speed.jpg`,
  tirador_faltas: `${BASE}/traits/trait_freekick.jpg`,
  arquitecto_juego: `${BASE}/traits/trait_freekick.jpg`,
  regateador: `${BASE}/traits/trait_dribbling.jpg`,
  mago_regate: `${BASE}/traits/trait_dribbling.jpg`,
  motor_mediocampo: `${BASE}/traits/trait_stamina.jpg`,
  resistencia: `${BASE}/traits/trait_stamina.jpg`,
  finalizador_nato: `${BASE}/traits/trait_powershot.jpg`,
  acrobatico: `${BASE}/traits/trait_acrobatic.jpg`,
  trickster: `${BASE}/traits/trait_trickster.jpg`,
  capitan: `${BASE}/traits/trait_iron_def.jpg`,
  muro_defensivo: `${BASE}/traits/trait_iron_def.jpg`,
  guardian_arco: `${BASE}/traits/trait_iron_def.jpg`,
};

export const CAREER_TRAINING_GEAR = {
  shooting_drill: `${BASE}/training/trn_mini_goal.jpg`,
  dribble_drill: `${BASE}/training/trn_cones.jpg`,
  passing_drill: `${BASE}/training/trn_rebounder.jpg`,
  fitness_drill: `${BASE}/training/trn_parachute.jpg`,
  aerial_control_drill: `${BASE}/training/trn_hurdles.jpg`,
  defensive_anticipation_drill: `${BASE}/training/trn_ladder.jpg`,
  pressure_finishing_drill: `${BASE}/training/trn_weight_vest.jpg`,
  tactical_vision_drill: `${BASE}/training/trn_bands.jpg`,
  recovery_session: `${BASE}/training/trn_foam_roller.jpg`,
};

export const CAREER_TRAINING_EQUIPMENT_LIST = [
  { id: 'cones', label: 'Conos Agilidad', img: `${BASE}/training/trn_cones.jpg` },
  { id: 'ladder', label: 'Escalera Velocidad', img: `${BASE}/training/trn_ladder.jpg` },
  { id: 'vest', label: 'Chaleco con Peso', img: `${BASE}/training/trn_weight_vest.jpg` },
  { id: 'hurdles', label: 'Vallas Bajas', img: `${BASE}/training/trn_hurdles.jpg` },
  { id: 'rebounder', label: 'Reboteador Pro', img: `${BASE}/training/trn_rebounder.jpg` },
  { id: 'parachute', label: 'Paracaídas Sprint', img: `${BASE}/training/trn_parachute.jpg` },
  { id: 'bands', label: 'Bandas Resistencia', img: `${BASE}/training/trn_bands.jpg` },
  { id: 'roller', label: 'Rodillo Masaje', img: `${BASE}/training/trn_foam_roller.jpg` },
  { id: 'goal', label: 'Miniportería', img: `${BASE}/training/trn_mini_goal.jpg` },
];

export const CAREER_LIFESTYLE_GALLERY = {
  recovery_cryo: `${BASE}/training/trn_foam_roller.jpg`,
  nutrition_chef: `${BASE}/equipment/eq_bottles.jpg`,
  personal_coach: `${BASE}/training/trn_weight_vest.jpg`,
  sport_car: `${BASE}/lifestyle/life_luggage.jpg`,
  penthouse: `${BASE}/lifestyle/life_grooming.jpg`,
  luxury_watch: `${BASE}/lifestyle/life_smartwatch.jpg`,
  diamond_chain: `${BASE}/lifestyle/life_vip_pass.jpg`,
  media_team: `${BASE}/lifestyle/life_press_mic.jpg`,
  local_boots: `${BASE}/boots/boot_green.jpg`,
  energy_drink: `${BASE}/equipment/eq_bottles.jpg`,
  street_wear: `${BASE}/casual/wear_hoodie.jpg`,
  global_tech: `${BASE}/lifestyle/life_headphones.jpg`,
  apex_global: `${BASE}/trophies/trophy_golden_ball.jpg`,
};

export const CAREER_MEDIA_ITEMS = [
  { id: 'press', label: 'Rueda de Prensa', img: `${BASE}/lifestyle/life_press_mic.jpg` },
  { id: 'travel', label: 'Viaje de Lujo', img: `${BASE}/lifestyle/life_luggage.jpg` },
  { id: 'watch', label: 'Reloj Rendimiento', img: `${BASE}/lifestyle/life_smartwatch.jpg` },
  { id: 'headphones', label: 'Auriculares Pro', img: `${BASE}/lifestyle/life_headphones.jpg` },
  { id: 'vip', label: 'Acreditación VIP', img: `${BASE}/lifestyle/life_vip_pass.jpg` },
  { id: 'grooming', label: 'Kit de Viaje', img: `${BASE}/lifestyle/life_grooming.jpg` },
];

export const CAREER_BALLS = {
  training: { id: 'training', label: 'Balón Entreno', img: `${BASE}/balls/ball_training.jpg` },
  league: { id: 'league', label: 'Oficial de Liga', img: `${BASE}/balls/ball_league.jpg` },
  winter: { id: 'winter', label: 'Invierno Alta Vis.', img: `${BASE}/balls/ball_winter.jpg` },
  golden: { id: 'golden', label: 'Balón Dorado', img: `${BASE}/balls/ball_golden.jpg` },
};

export const CAREER_TROPHIES = [
  { id: 'motm', label: 'Jugador del Partido', img: `${BASE}/trophies/trophy_motm.jpg` },
  { id: 'potm', label: 'Jugador del Mes', img: `${BASE}/trophies/trophy_potm.jpg` },
  { id: 'golden_boot', label: 'Bota de Oro', img: `${BASE}/trophies/trophy_golden_boot.jpg` },
  { id: 'golden_ball', label: 'Balón de Oro', img: `${BASE}/trophies/trophy_golden_ball.jpg` },
];

export function getReputationBadge(career) {
  const p = career?.player;
  const nar = career?.narrative;
  if (!p) return CAREER_REPUTATION_BADGES.rookie;
  const ovr = p.ovr || 70;
  const trophies = (nar?.trophies?.length || 0) + (p.careerStats?.trophies || 0);
  if (ovr >= 88 || trophies >= 4) return CAREER_REPUTATION_BADGES.icon;
  if (nar?.isCaptain || ovr >= 82 || trophies >= 2) return CAREER_REPUTATION_BADGES.leader;
  if (ovr >= 75 || (p.careerStats?.apps || 0) >= 12) return CAREER_REPUTATION_BADGES.rising;
  return CAREER_REPUTATION_BADGES.rookie;
}

export function getMatchBallForFixture(fixture, month = '') {
  if (!fixture) return CAREER_BALLS.training;
  const mo = String(month || fixture.month || '').toLowerCase();
  if (/final|copa|mundial|cl[aá]sico/.test(String(fixture.label || '').toLowerCase())) return CAREER_BALLS.golden;
  if (/jun|jul|ago|dic|ene|feb|inv/.test(mo)) return CAREER_BALLS.winter;
  return CAREER_BALLS.league;
}

export function getCelebrationImg(id) {
  return CAREER_CELEBRATION_GALLERY.find((c) => c.id === Number(id))?.img
    || CAREER_CELEBRATION_GALLERY[0].img;
}

export function getTrainingGearImg(drillId) {
  return CAREER_TRAINING_GEAR[drillId] || CAREER_BALLS.training.img;
}

export function getTraitBadgeImg(key) {
  return CAREER_TRAIT_BADGES[key] || `${BASE}/traits/trait_powershot.jpg`;
}

export function getLifestyleImg(id) {
  return CAREER_LIFESTYLE_GALLERY[id] || `${BASE}/lifestyle/life_vip_pass.jpg`;
}

export function getTrophyImg(textOrId) {
  const s = String(textOrId || '').toLowerCase();
  if (s.includes('balón de oro') || s.includes('balon de oro') || s === 'golden_ball') return CAREER_TROPHIES[3].img;
  if (s.includes('bota de oro') || s.includes('goleador') || s === 'golden_boot') return CAREER_TROPHIES[2].img;
  if (s.includes('mes') || s === 'potm') return CAREER_TROPHIES[1].img;
  return CAREER_TROPHIES[0].img;
}
