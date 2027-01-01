// Módulo PlayerCreator: catálogo de personalización, arquitectura lista para
// assets gratuitos y construcción/normalización del futbolista del usuario.

import { TEAMS, getTeam, ATTR_KEYS } from '../data/TeamsData.js';
import { clamp } from '../core/MathUtils.js';

export const PLAYER_CAREER_ASSETS = {
  lockerBanner: './src/assets/images/player_career_locker_1797799471216.jpg',
  creatorBackdrop: './src/assets/images/player_creator_backdrop_1797799471181.jpg',
  trainingBanner: './src/assets/images/training_pitch_banner_1797799472220.jpg',
  transferBanner: './src/assets/images/transfer_desk_banner_1797799471713.jpg',
  // Placeholders extensibles para integrar sprites/retratos externos gratuitos en el futuro
  portraitFallback: null,
  bootsTexturePack: null,
  tattooOverlayPack: null,
};

export const CAREER_POSITIONS = [
  { id: 'ST', label: 'Delantero Centro (DC)', line: 'ATT', base: { ritmo: 72, aceleracion: 73, tiro: 75, pase: 62, regate: 70, defensa: 36, fisico: 68, resistencia: 68, control: 71, fuerza: 69 } },
  { id: 'LW', label: 'Extremo Izquierdo (EI)', line: 'ATT', base: { ritmo: 76, aceleracion: 77, tiro: 68, pase: 67, regate: 75, defensa: 38, fisico: 60, resistencia: 71, control: 74, fuerza: 58 } },
  { id: 'RW', label: 'Extremo Derecho (ED)', line: 'ATT', base: { ritmo: 76, aceleracion: 77, tiro: 68, pase: 67, regate: 75, defensa: 38, fisico: 60, resistencia: 71, control: 74, fuerza: 58 } },
  { id: 'CAM', label: 'Mediapunta (MCO)', line: 'MID', base: { ritmo: 69, aceleracion: 71, tiro: 69, pase: 75, regate: 75, defensa: 44, fisico: 60, resistencia: 70, control: 76, fuerza: 58 } },
  { id: 'CM', label: 'Mediocentro (MC)', line: 'MID', base: { ritmo: 66, aceleracion: 67, tiro: 63, pase: 74, regate: 70, defensa: 62, fisico: 67, resistencia: 75, control: 73, fuerza: 65 } },
  { id: 'CDM', label: 'Pivote Defensivo (MCD)', line: 'MID', base: { ritmo: 63, aceleracion: 64, tiro: 56, pase: 70, regate: 64, defensa: 74, fisico: 73, resistencia: 74, control: 68, fuerza: 72 } },
  { id: 'LB', label: 'Lateral Izquierdo (LI)', line: 'DEF', base: { ritmo: 74, aceleracion: 74, tiro: 52, pase: 67, regate: 66, defensa: 71, fisico: 66, resistencia: 75, control: 66, fuerza: 64 } },
  { id: 'RB', label: 'Lateral Derecho (LD)', line: 'DEF', base: { ritmo: 74, aceleracion: 74, tiro: 52, pase: 67, regate: 66, defensa: 71, fisico: 66, resistencia: 75, control: 66, fuerza: 64 } },
  { id: 'CB', label: 'Defensa Central (DFC)', line: 'DEF', base: { ritmo: 63, aceleracion: 61, tiro: 42, pase: 62, regate: 54, defensa: 76, fisico: 76, resistencia: 68, control: 60, fuerza: 76 } },
];

export const FOOT_OPTIONS = [
  { id: 'right', label: 'Derecho' },
  { id: 'left', label: 'Izquierdo' },
  { id: 'both', label: 'Ambidiestro' },
];

export const FACE_PRESETS = [
  { id: 0, label: 'Clásico', jaw: 0, brows: 'firm', beard: 'none' },
  { id: 1, label: 'Atlético', jaw: -2, brows: 'sharp', beard: 'stubble' },
  { id: 2, label: 'Juvenil', jaw: 2, brows: 'soft', beard: 'none' },
  { id: 3, label: 'Veterano', jaw: -3, brows: 'heavy', beard: 'full' },
  { id: 4, label: 'Perfilado', jaw: -1, brows: 'arched', beard: 'goatee' },
  { id: 5, label: 'Fuerte', jaw: 4, brows: 'firm', beard: 'stubble' },
];

export const SKIN_TONES = [
  { id: '#f3cfb3', label: 'Clara' },
  { id: '#e5b28c', label: 'Trigueña' },
  { id: '#cc9268', label: 'Bronceada' },
  { id: '#ad7048', label: 'Morena' },
  { id: '#855132', label: 'Oscura' },
  { id: '#59331e', label: 'Ébano' },
];

export const HAIR_STYLES = [
  { id: 0, label: 'Corto Deportivo' },
  { id: 1, label: 'Degradado Urbano' },
  { id: 2, label: 'Rizado Volumen' },
  { id: 3, label: 'Melena / Cinta' },
  { id: 4, label: 'Rapado Clásico' },
  { id: 5, label: 'Tupé Texturizado' },
  { id: 6, label: 'Trenzas / Rastitas' },
  { id: 7, label: 'Moño Samurái' },
  { id: 8, label: 'Undercut Raya' },
  { id: 9, label: 'Dibujado por ti' },
];

export const HAIR_COLORS = [
  { id: '#161311', label: 'Negro' },
  { id: '#3a2618', label: 'Castaño' },
  { id: '#7a5230', label: 'Castaño Claro' },
  { id: '#d4a64e', label: 'Rubio' },
  { id: '#b94426', label: 'Cobrizo' },
  { id: '#cfd4dc', label: 'Platino' },
  { id: '#1f77b4', label: 'Azul Fantasía' },
  { id: '#991b1b', label: 'Borgoña' },
];

export const HIGHLIGHT_COLORS = [
  { id: '#e2c275', label: 'Dorado' },
  { id: '#e5e7eb', label: 'Ceniza' },
  { id: '#b45309', label: 'Cobrizo' },
  { id: '#38bdf8', label: 'Hielo' },
  { id: '#f43f5e', label: 'Carmesí' },
  { id: '#10b981', label: 'Esmeralda' },
];

export const EYE_COLORS = [
  { id: '#3b2416', label: 'Café' },
  { id: '#1e1612', label: 'Oscuro' },
  { id: '#356840', label: 'Verde' },
  { id: '#2d68a8', label: 'Azul' },
  { id: '#8b6832', label: 'Ámbar' },
  { id: '#6e7682', label: 'Gris' },
];

export const FACIAL_HAIR_OPTIONS = [
  { id: 'clean', label: 'Limpio' },
  { id: 'stubble', label: 'Barba 3 días' },
  { id: 'full', label: 'Completa' },
  { id: 'goatee', label: 'Candado' },
  { id: 'mustache', label: 'Bigote' },
  { id: 'profiled', label: 'Perfilada' },
];

export const BROW_STYLES = [
  { id: 'natural', label: 'Naturales' },
  { id: 'thick', label: 'Gruesas' },
  { id: 'arched', label: 'Arqueadas' },
  { id: 'sharp', label: 'Afiladas' },
  { id: 'slit', label: 'Con corte' },
];

export const FACE_DETAIL_OPTIONS = [
  { id: 'none', label: 'Ninguno' },
  { id: 'scar_brow', label: 'Cicatriz ceja' },
  { id: 'scar_cheek', label: 'Cicatriz mejilla' },
  { id: 'freckles', label: 'Pecas' },
  { id: 'band_nose', label: 'Tira nasal' },
];

export const FACE_ACC_OPTIONS = [
  { id: 'none', label: 'Ninguno' },
  { id: 'visor_mask', label: 'Máscara protectora' },
  { id: 'sports_glasses', label: 'Gafas deportivas' },
  { id: 'stud_earring', label: 'Aretes discretos' },
];

export const BUILD_OPTIONS = [
  { id: 'lean', label: 'Delgado' },
  { id: 'athletic', label: 'Atlético' },
  { id: 'muscular', label: 'Musculoso' },
  { id: 'stocky', label: 'Robusto' },
];

export const HEADBAND_OPTIONS = [
  { id: 'none', label: 'Sin cinta' },
  { id: 'white', label: 'Blanca', color: '#f8fafc' },
  { id: 'black', label: 'Negra', color: '#111827' },
  { id: 'club', label: 'Del club', color: null },
  { id: 'gold', label: 'Dorada', color: '#eab308' },
  { id: 'red', label: 'Roja', color: '#dc2626' },
];

export const SLEEVE_STYLES = [
  { id: 'short', label: 'Corta' },
  { id: 'fitted_short', label: 'Corta ajustada' },
  { id: 'long', label: 'Manga larga' },
  { id: 'thermal', label: 'Térmica debajo' },
];

export const WRIST_ACC_OPTIONS = [
  { id: 'none', label: 'Ninguno', mask: 0 },
  { id: 'left', label: 'Muñequera izq.', mask: 1 },
  { id: 'right', label: 'Muñequera der.', mask: 2 },
  { id: 'both', label: 'Ambas muñecas', mask: 3 },
  { id: 'pro_tape', label: 'Vendaje pro', mask: 3 },
  { id: 'band', label: 'Brazalete', mask: 1 },
];

export const WRIST_COLORS = [
  { id: '#f8fafc', label: 'Blanco' },
  { id: '#111827', label: 'Negro' },
  { id: '#dc2626', label: 'Rojo' },
  { id: '#0ea5e9', label: 'Celeste' },
  { id: '#eab308', label: 'Dorado' },
  { id: '#22c55e', label: 'Verde' },
];

export const WATCH_OPTIONS = [
  { id: 'none', label: 'Sin reloj', strap: null, caseCol: null, dial: null },
  { id: 'gold', label: 'Reloj Oro', strap: '#d4a017', caseCol: '#facc15', dial: '#111827' },
  { id: 'silver', label: 'Reloj Plata', strap: '#94a3b8', caseCol: '#e2e8f0', dial: '#0f172a' },
  { id: 'rosegold', label: 'Oro Rosa', strap: '#c08474', caseCol: '#f0b8a8', dial: '#1e1b2e' },
  { id: 'diamond', label: 'Diamante VIP', strap: '#cbd5e1', caseCol: '#f8fafc', dial: '#38bdf8' },
  { id: 'sport', label: 'Deportivo', strap: '#1f2937', caseCol: '#374151', dial: '#22c55e' },
];

export const CHAIN_OPTIONS = [
  { id: 'none', label: 'Sin cadena', color: null, accent: null, pendant: null },
  { id: 'gold_chain', label: 'Cadena Oro', color: '#facc15', accent: '#fef08a', pendant: 'none' },
  { id: 'cuban_gold', label: 'Cubana Oro', color: '#eab308', accent: '#fef9c3', pendant: 'medallion' },
  { id: 'silver_chain', label: 'Cadena Plata', color: '#cbd5e1', accent: '#f8fafc', pendant: 'none' },
  { id: 'diamond_chain', label: 'Diamantes VIP', color: '#e2e8f0', accent: '#bae6fd', pendant: 'diamond' },
  { id: 'cross_gold', label: 'Cruz de Oro', color: '#facc15', accent: '#fef08a', pendant: 'cross' },
  { id: 'chrome_cross', label: 'Cruz Gótica Plata', color: '#e2e8f0', accent: '#f8fafc', pendant: 'gothic_cross' },
  { id: 'rosegold_chain', label: 'Oro Rosa', color: '#e8a598', accent: '#fce7f3', pendant: 'medallion' },
  { id: 'obsidian_chain', label: 'Ónix Negro', color: '#334155', accent: '#94a3b8', pendant: 'gothic_cross' },
];

export const RING_OPTIONS = [
  { id: 'none', label: 'Sin anillo', metal: null, gem: null, style: 'band' },
  { id: 'gold_band', label: 'Aro Oro 18k', metal: '#facc15', gem: null, style: 'band' },
  { id: 'silver_band', label: 'Aro Plata', metal: '#cbd5e1', gem: null, style: 'band' },
  { id: 'diamond_ring', label: 'Diamante VIP', metal: '#e2e8f0', gem: '#bae6fd', style: 'solitaire' },
  { id: 'ruby_signet', label: 'Sello Rubí', metal: '#eab308', gem: '#ef4444', style: 'signet' },
  { id: 'chrome_ring', label: 'Cruz Gótica', metal: '#e2e8f0', gem: '#0f172a', style: 'cross' },
  { id: 'champ_ring', label: 'Anillo Campeón', metal: '#f59e0b', gem: '#38bdf8', style: 'champ' },
];

export const TATTOO_OPTIONS = [
  { id: 'none', label: 'Sin tatuajes' },
  { id: 'custom', label: 'Dibujado por ti' },
  { id: 'arm_l', label: 'Brazo izquierdo' },
  { id: 'arm_r', label: 'Brazo derecho' },
  { id: 'both_arms', label: 'Ambos brazos' },
  { id: 'japanese', label: 'Manga Japonesa' },
  { id: 'tribal', label: 'Tribal Polinesio' },
  { id: 'lion_crown', label: 'León y Corona' },
  { id: 'wolf_geo', label: 'Lobo Geométrico' },
  { id: 'wings', label: 'Alas / Águila' },
  { id: 'neck', label: 'Cuello / Nuca' },
  { id: 'calf', label: 'Gemelos' },
  { id: 'full_tribal', label: 'Pack completo' },
];

export const TATTOO_INK_COLORS = [
  { id: '#111827', label: 'Tinta negra' },
  { id: '#1e3a5f', label: 'Azul marino' },
  { id: '#7f1d1d', label: 'Carmesí oscuro' },
  { id: '#064e3b', label: 'Verde tinta' },
  { id: '#4c1d95', label: 'Índigo' },
  { id: '#92400e', label: 'Bronce' },
];

export const TATTOO_ZONES = [
  { id: 'arm_l', label: 'Brazo izq.' },
  { id: 'arm_r', label: 'Brazo der.' },
  { id: 'both_arms', label: 'Ambos brazos' },
  { id: 'neck', label: 'Cuello' },
  { id: 'chest', label: 'Pecho' },
  { id: 'back', label: 'Espalda' },
  { id: 'calf', label: 'Gemelos' },
];

export const CHEST_TATTOO_OPTIONS = [
  { id: 'none', label: 'Sin tatuaje', img: '' },
  { id: 'lion_roses', label: 'León y Rosas', img: './src/assets/tattoos/pecho/leon_y_rosas.png' },
  { id: 'eagle_wings', label: 'Águila y Alas', img: './src/assets/tattoos/pecho/aguila_y_alas.png' },
  { id: 'compass_watch', label: 'Brújula y Reloj', img: './src/assets/tattoos/pecho/brujula_y_reloj.png' },
  { id: 'custom', label: 'Tu dibujo', img: '' },
];

export const BACK_TATTOO_OPTIONS = [
  { id: 'none', label: 'Sin tatuaje', img: '' },
  { id: 'guardian_angel', label: 'Ángel Guardián', img: './src/assets/tattoos/espalda/angel_guardian.png' },
  { id: 'oriental_dragon', label: 'Dragón Oriental', img: './src/assets/tattoos/espalda/dragon_oriental.png' },
  { id: 'samurai_oni', label: 'Samurái Guerrero', img: './src/assets/tattoos/espalda/samurai_guerrero.png' },
  { id: 'custom', label: 'Tu dibujo', img: '' },
];

export const ARM_TATTOO_OPTIONS = [
  { id: 'none', label: 'Sin tatuaje', img: '' },
  { id: 'wolf_forest', label: 'Lobo y Bosque', img: './src/assets/tattoos/brazos/lobo_bosque.png' },
  { id: 'clock_roses', label: 'Reloj y Rosas', img: './src/assets/tattoos/brazos/reloj_rosas.png' },
  { id: 'snake_flowers', label: 'Serpiente y Flores', img: './src/assets/tattoos/brazos/serpiente_flores.png' },
  { id: 'custom', label: 'Tu dibujo', img: '' },
];

export const LEG_TATTOO_OPTIONS = [
  { id: 'none', label: 'Sin tatuaje', img: '' },
  { id: 'tiger_bamboo', label: 'Tigre Realista', img: './src/assets/tattoos/piernas/tigre_realista.png' },
  { id: 'aztec_warrior', label: 'Guerrero Azteca', img: './src/assets/tattoos/piernas/guerrero_azteca.png' },
  { id: 'koi_lotus', label: 'Carpa Koi', img: './src/assets/tattoos/piernas/carpa_koi.png' },
  { id: 'custom', label: 'Tu dibujo', img: '' },
];

export const TATTOO_LIMB_SIDES = [
  { id: 'both', label: 'Ambos' },
  { id: 'left', label: 'Izquierdo' },
  { id: 'right', label: 'Derecho' },
];

// 10 nuevas personalizaciones de jugador para el Modo Carrera
export const ARM_SLEEVE_OPTIONS = [
  { id: 'none', label: 'Sin manga' },
  { id: 'left', label: 'Brazo izq.' },
  { id: 'right', label: 'Brazo der.' },
  { id: 'both', label: 'Ambos brazos' },
];

export const ARM_SLEEVE_COLORS = [
  { id: 'team', label: 'Del club' },
  { id: '#111827', label: 'Negro' },
  { id: '#f8fafc', label: 'Blanco' },
  { id: '#dc2626', label: 'Rojo' },
  { id: '#0284c7', label: 'Azul' },
  { id: '#eab308', label: 'Dorado' },
  { id: '#16a34a', label: 'Verde' },
  { id: '#a855f7', label: 'Violeta' },
];

export const KNEE_BRACE_OPTIONS = [
  { id: 'none', label: 'Sin rodillera' },
  { id: 'left', label: 'Rodilla izq.' },
  { id: 'right', label: 'Rodilla der.' },
  { id: 'both', label: 'Ambas rodillas' },
];

export const ANKLE_TAPE_OPTIONS = [
  { id: 'none', label: 'Sin tobillera' },
  { id: '#f8fafc', label: 'Blanca' },
  { id: '#111827', label: 'Negra' },
  { id: '#eab308', label: 'Dorada' },
  { id: '#dc2626', label: 'Roja' },
  { id: '#06b6d4', label: 'Cian' },
];

export const JERSEY_COLLAR_OPTIONS = [
  { id: 'crew', label: 'Redondo' },
  { id: 'vneck', label: 'Cuello en V' },
  { id: 'polo', label: 'Polo' },
  { id: 'raised', label: 'Cuello alto' },
];

export const UNDERSHIRT_COLORS = [
  { id: 'none', label: 'Ninguna' },
  { id: '#111827', label: 'Negra' },
  { id: '#f8fafc', label: 'Blanca' },
  { id: '#dc2626', label: 'Roja' },
  { id: '#0284c7', label: 'Azul' },
  { id: '#eab308', label: 'Dorada' },
  { id: '#16a34a', label: 'Verde' },
];

export const CAPTAIN_BAND_OPTIONS = [
  { id: 'none', label: 'Sin brazalete' },
  { id: 'gold', label: 'Capitán Oro' },
  { id: 'black', label: 'Negro Pro' },
  { id: 'blue', label: 'Azul Élite' },
  { id: 'red', label: 'Rojo Fuego' },
  { id: 'rainbow', label: 'Edición Élite' },
];

export const EARRING_OPTIONS = [
  { id: 'none', label: 'Sin aretes' },
  { id: 'diamond_stud', label: 'Diamante' },
  { id: 'gold_stud', label: 'Oro' },
  { id: 'gold_hoop', label: 'Aro Oro' },
  { id: 'silver_hoop', label: 'Aro Plata' },
  { id: 'cross_drop', label: 'Cruz Colgante' },
];

export const MOUTHGUARD_OPTIONS = [
  { id: 'none', label: 'Ninguno' },
  { id: '#f8fafc', label: 'Blanco' },
  { id: '#111827', label: 'Negro' },
  { id: '#facc15', label: 'Oro' },
  { id: '#dc2626', label: 'Rojo' },
  { id: '#06b6d4', label: 'Cian' },
];

export const FIELD_GLOVES_OPTIONS = [
  { id: 'none', label: 'Sin guantes' },
  { id: '#111827', label: 'Negros Pro' },
  { id: '#f8fafc', label: 'Blancos' },
  { id: '#dc2626', label: 'Rojos' },
  { id: '#1d4ed8', label: 'Azules' },
  { id: '#eab308', label: 'Dorados' },
];

export const SHIN_GUARD_OPTIONS = [
  { id: 'none', label: 'Ninguna' },
  { id: 'low', label: 'Mini' },
  { id: 'pro', label: 'Clásica Pro' },
  { id: 'carbon', label: 'Fibra Carbono' },
];

export const SHIRT_HEM_OPTIONS = [
  { id: 'tucked', label: 'Fajada' },
  { id: 'untucked', label: 'Por fuera' },
  { id: 'cropped', label: 'Corta Pro' },
];

export const COMPRESSION_SHORTS_OPTIONS = [
  { id: 'none', label: 'Sin licra' },
  { id: '#111827', label: 'Negra' },
  { id: '#f8fafc', label: 'Blanca' },
  { id: 'team', label: 'Del club' },
  { id: '#dc2626', label: 'Roja' },
  { id: '#0284c7', label: 'Azul' },
];

export const STUD_COLOR_OPTIONS = [
  { id: 'silver', label: 'Plata' },
  { id: 'gold', label: 'Oro' },
  { id: 'black', label: 'Negro' },
  { id: 'red', label: 'Rojo' },
  { id: 'cyan', label: 'Cian' },
  { id: 'lime', label: 'Voltio' },
];

export const EYE_BLACK_OPTIONS = [
  { id: 'none', label: 'Ninguna' },
  { id: 'classic', label: 'Clásica' },
  { id: 'double', label: 'Doble' },
  { id: 'cross', label: 'Cruz' },
  { id: 'war', label: 'Guerrero' },
];

export const NECK_TAPE_OPTIONS = [
  { id: 'none', label: 'Ninguna' },
  { id: '#06b6d4', label: 'Cian' },
  { id: '#ec4899', label: 'Rosa' },
  { id: '#111827', label: 'Negra' },
  { id: '#facc15', label: 'Amarilla' },
  { id: '#dc2626', label: 'Roja' },
];

export const NOSE_STRIP_OPTIONS = [
  { id: 'none', label: 'Sin tira' },
  { id: '#f8fafc', label: 'Blanca' },
  { id: '#111827', label: 'Negra' },
  { id: '#e5b28c', label: 'Piel' },
  { id: '#dc2626', label: 'Roja' },
];

export const NECK_SCARF_OPTIONS = [
  { id: 'none', label: 'Sin cuello' },
  { id: '#111827', label: 'Negro' },
  { id: '#f8fafc', label: 'Blanco' },
  { id: 'team', label: 'Del club' },
  { id: '#dc2626', label: 'Rojo' },
  { id: '#0284c7', label: 'Azul' },
];

export const BOOT_COLLAR_OPTIONS = [
  { id: 'none', label: 'Baja' },
  { id: 'mid', label: 'Calcetín medio' },
  { id: 'high', label: 'Calcetín alto' },
  { id: 'split', label: 'Corte Pro' },
];

export const NUMBER_STYLE_OPTIONS = [
  { id: 'classic', label: 'Clásico' },
  { id: 'sharp', label: 'Moderno' },
  { id: 'outline', label: 'Bordeado' },
  { id: 'gold', label: 'Dorado' },
  { id: 'retro', label: 'Retro' },
];

export const BOOT_COLORS = [
  { id: '#111827', label: 'Negro Ónix' },
  { id: '#0b0f19', label: 'Negro Mate' },
  { id: '#334155', label: 'Grafito' },
  { id: '#d8dee9', label: 'Diamante Plata' },
  { id: '#f8fafc', label: 'Blanco Puro' },
  { id: '#f472b6', label: 'Diamante Rosa' },
  { id: '#ec4899', label: 'Rosa Neón' },
  { id: '#fbcfe8', label: 'Rosa Pastel' },
  { id: '#e8a598', label: 'Oro Rosa' },
  { id: '#fb7185', label: 'Coral Fuego' },
  { id: '#dc2626', label: 'Rojo Carmesí' },
  { id: '#ff5a1f', label: 'Naranja Veneno' },
  { id: '#f97316', label: 'Naranja Fuego' },
  { id: '#eab308', label: 'Dorado' },
  { id: '#f59e0b', label: 'Oro Real' },
  { id: '#b45309', label: 'Cobre Metálico' },
  { id: '#a3e635', label: 'Voltio Ácido' },
  { id: '#22c55e', label: 'Verde Neón' },
  { id: '#2dd4bf', label: 'Turquesa Joya' },
  { id: '#06b6d4', label: 'Cian Eléctrico' },
  { id: '#bae6fd', label: 'Cromo Hielo' },
  { id: '#1e3a8a', label: 'Azul Noche' },
  { id: '#4f46e5', label: 'Índigo Galaxia' },
  { id: '#a855f7', label: 'Violeta' },
];

export const BOOT_SOLE_OPTIONS = [
  { id: 'matte', label: 'Mate' },
  { id: 'chrome', label: 'Cromada' },
  { id: 'gold', label: 'Dorada' },
  { id: 'rose_gold', label: 'Oro Rosa' },
  { id: 'iridescent', label: 'Tornasol' },
  { id: 'neon', label: 'Neón' },
];

export const BOOT_DESIGNS = [
  { id: 'diamond', label: 'Diamante' },
  { id: 'venom_hex', label: 'Panal Ágil' },
  { id: 'skull_street', label: 'Arte Urbano' },
  { id: 'galaxy', label: 'Nebulosa' },
  { id: 'speed_stripes', label: 'Rayas Pro' },
  { id: 'flame', label: 'Llamas' },
  { id: 'lightning', label: 'Relámpago' },
  { id: 'gold_collar', label: 'Collar Dorado' },
  { id: 'classic', label: 'Clásicas' },
  { id: 'custom', label: 'Dibujadas por ti' },
];

export const BOOT_LACE_COLORS = [
  { id: '#f8fafc', label: 'Blancos' },
  { id: '#111827', label: 'Negros' },
  { id: '#f472b6', label: 'Diamante Rosa' },
  { id: '#d8dee9', label: 'Plata' },
  { id: '#eab308', label: 'Dorados' },
  { id: '#dc2626', label: 'Rojos' },
  { id: '#a3e635', label: 'Voltio' },
  { id: '#06b6d4', label: 'Cian' },
  { id: '#a855f7', label: 'Violeta' },
];

/** Colección completa de botas ágiles de delantero con nombres genéricos (incluye la serie Diamante). */
export const BOOT_EDITIONS = [
  { id: 'diamante_liquido', label: 'Diamante Líquido', tag: 'ESPECIAL', bootPrimary: '#d8dee9', bootAccent: '#f472b6', bootLaces: '#f8fafc', bootSole: 'iridescent', bootDesign: 'diamond' },
  { id: 'diamante_rosa', label: 'Diamante Rosa', tag: 'ESPECIAL', bootPrimary: '#f472b6', bootAccent: '#fbcfe8', bootLaces: '#f8fafc', bootSole: 'rose_gold', bootDesign: 'diamond' },
  { id: 'pura_joya', label: 'Pura Joya Hielo', tag: 'DIAMANTE', bootPrimary: '#bae6fd', bootAccent: '#2dd4bf', bootLaces: '#f8fafc', bootSole: 'iridescent', bootDesign: 'diamond' },
  { id: 'naranja_veneno', label: 'Naranja Veneno', tag: 'CLÁSICA', bootPrimary: '#ff5a1f', bootAccent: '#0b0f19', bootLaces: '#0b0f19', bootSole: 'matte', bootDesign: 'venom_hex' },
  { id: 'oro_relampago', label: 'Oro Relámpago', tag: 'ESTELAR', bootPrimary: '#f59e0b', bootAccent: '#fef3c7', bootLaces: '#111827', bootSole: 'gold', bootDesign: 'gold_collar' },
  { id: 'arte_urbano', label: 'Osadía Urbana', tag: 'CALLE', bootPrimary: '#f8fafc', bootAccent: '#111827', bootLaces: '#dc2626', bootSole: 'chrome', bootDesign: 'skull_street' },
  { id: 'voltio_acido', label: 'Voltio Ácido', tag: 'AGILIDAD', bootPrimary: '#a3e635', bootAccent: '#111827', bootLaces: '#111827', bootSole: 'neon', bootDesign: 'venom_hex' },
  { id: 'furia_carmesi', label: 'Furia Carmesí', tag: 'ATAQUE', bootPrimary: '#dc2626', bootAccent: '#0b0f19', bootLaces: '#f8fafc', bootSole: 'chrome', bootDesign: 'flame' },
  { id: 'negro_sombra', label: 'Negro Sombra', tag: 'SIGILO', bootPrimary: '#0b0f19', bootAccent: '#eab308', bootLaces: '#111827', bootSole: 'gold', bootDesign: 'venom_hex' },
  { id: 'blanco_hielo', label: 'Blanco Sónico', tag: 'PRECISIÓN', bootPrimary: '#f8fafc', bootAccent: '#ec4899', bootLaces: '#111827', bootSole: 'chrome', bootDesign: 'lightning' },
  { id: 'grafito_menta', label: 'Grafito Menta', tag: 'URBANA', bootPrimary: '#334155', bootAccent: '#2dd4bf', bootLaces: '#2dd4bf', bootSole: 'matte', bootDesign: 'speed_stripes' },
  { id: 'galaxia_noche', label: 'Galaxia Noche', tag: 'NOCTURNA', bootPrimary: '#1e3a8a', bootAccent: '#4f46e5', bootLaces: '#bae6fd', bootSole: 'iridescent', bootDesign: 'galaxy' },
];

export const SOCK_STYLES = [
  { id: 'normal', label: 'Normales' },
  { id: 'high', label: 'Altas (rodilla)' },
  { id: 'low', label: 'Bajas' },
  { id: 'taped', label: 'Con vendaje' },
];

export const SOCK_COLORS = [
  { id: 'team', label: 'Del club' },
  { id: '#f8fafc', label: 'Blanco puro' },
  { id: '#111827', label: 'Negro ónix' },
  { id: '#dc2626', label: 'Rojo' },
  { id: '#7f1d1d', label: 'Burdeos' },
  { id: '#1d4ed8', label: 'Azul rey' },
  { id: '#0f172a', label: 'Azul marino' },
  { id: '#38bdf8', label: 'Celeste' },
  { id: '#06b6d4', label: 'Turquesa' },
  { id: '#16a34a', label: 'Verde esmeralda' },
  { id: '#a3e635', label: 'Voltio lima' },
  { id: '#facc15', label: 'Dorado' },
  { id: '#f97316', label: 'Naranja fuego' },
  { id: '#ec4899', label: 'Rosa neón' },
  { id: '#a855f7', label: 'Violeta' },
  { id: '#64748b', label: 'Gris titanio' },
  { id: '#e2d9c5', label: 'Crema' },
  { id: '#854d0e', label: 'Bronce' },
];

export const SHIRT_FITS = [
  { id: 'normal', label: 'Normal' },
  { id: 'fitted', label: 'Ajustada' },
];

export const CELEBRATION_OPTIONS = [
  { id: 0, label: 'Deslizamiento de rodillas' },
  { id: 1, label: 'Salto imperial' },
  { id: 2, label: 'Modo avión' },
  { id: 3, label: 'Voltereta acrobática' },
  { id: 4, label: 'Baile de fiesta' },
  { id: 5, label: 'Saludo a la grada' },
  { id: 6, label: 'Firma con la mano' },
  { id: 7, label: 'Silencio al rival' },
];

export const CREATOR_PRESETS = [
  {
    id: 'estrella_urbana',
    label: 'Estrella Urbana',
    desc: 'Fade + mechas + manga',
    pos: 'LW',
    heightCm: 176,
    appearance: {
      skin: '#cc9268', facePreset: 1, hairStyle: 1, hairColor: '#161311', hairGradient: '#3a2618',
      hairFade: 0.72, hasHighlights: true, hairHighlight: '#e2c275', eyeColor: '#3b2416',
      facialHair: 'stubble', browStyle: 'slit', faceDetail: 'scar_brow', faceAccessory: 'stud_earring',
      build: 'lean', headband: 'none', sleeveStyle: 'fitted_short', wristAcc: 'both', wristColor: '#f8fafc',
      tattoo: 'japanese', tattooInk: '#111827', tattooZone: 'both_arms',
      bootPrimary: '#f8fafc', bootAccent: '#eab308', bootSole: 'gold', sockStyle: 'low', shirtFit: 'fitted', celebration: 4,
    },
  },
  {
    id: 'clasico_10',
    label: 'Clásico 10',
    desc: 'Melena + cinta + elegancia',
    pos: 'CAM',
    heightCm: 175,
    appearance: {
      skin: '#e5b28c', facePreset: 0, hairStyle: 3, hairColor: '#3a2618', hairGradient: '#7a5230',
      hairFade: 0.25, hasHighlights: false, hairHighlight: '#e2c275', eyeColor: '#8b6832',
      facialHair: 'profiled', browStyle: 'arched', faceDetail: 'none', faceAccessory: 'none',
      build: 'athletic', headband: 'club', sleeveStyle: 'long', wristAcc: 'left', wristColor: '#f8fafc',
      tattoo: 'arm_l', tattooInk: '#1e3a5f', tattooZone: 'arm_l',
      bootPrimary: '#111827', bootAccent: '#eab308', bootSole: 'chrome', sockStyle: 'high', shirtFit: 'normal', celebration: 5,
    },
  },
  {
    id: 'tanque_area',
    label: 'Tanque de Área',
    desc: 'Musculoso + barba + león',
    pos: 'ST',
    heightCm: 192,
    appearance: {
      skin: '#ad7048', facePreset: 3, hairStyle: 7, hairColor: '#161311', hairGradient: '#161311',
      hairFade: 0.6, hasHighlights: false, hairHighlight: '#e5e7eb', eyeColor: '#1e1612',
      facialHair: 'full', browStyle: 'thick', faceDetail: 'band_nose', faceAccessory: 'none',
      build: 'muscular', headband: 'black', sleeveStyle: 'thermal', wristAcc: 'pro_tape', wristColor: '#111827',
      tattoo: 'lion_crown', tattooInk: '#111827', tattooZone: 'both_arms',
      bootPrimary: '#dc2626', bootAccent: '#f8fafc', bootSole: 'chrome', sockStyle: 'taped', shirtFit: 'fitted', celebration: 1,
    },
  },
  {
    id: 'extremo_viral',
    label: 'Extremo Viral',
    desc: 'Trenzas + máscara + neón',
    pos: 'RW',
    heightCm: 180,
    appearance: {
      skin: '#855132', facePreset: 4, hairStyle: 6, hairColor: '#161311', hairGradient: '#d4a64e',
      hairFade: 0.68, hasHighlights: true, hairHighlight: '#38bdf8', eyeColor: '#3b2416',
      facialHair: 'goatee', browStyle: 'sharp', faceDetail: 'none', faceAccessory: 'visor_mask',
      build: 'athletic', headband: 'white', sleeveStyle: 'short', wristAcc: 'right', wristColor: '#0ea5e9',
      tattoo: 'wolf_geo', tattooInk: '#1e3a5f', tattooZone: 'arm_r',
      bootPrimary: '#06b6d4', bootAccent: '#22c55e', bootSole: 'neon', sockStyle: 'high', shirtFit: 'fitted', celebration: 6,
    },
  },
];

export function randomizeCreatorDraft(draft) {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const pos = pick(CAREER_POSITIONS);
  const roleList = ROLE_STYLE_MAP[pos.id] || ['Equilibrado'];
  const skin = pick(SKIN_TONES).id;
  const hairColor = pick(HAIR_COLORS).id;
  const tat = pick(TATTOO_OPTIONS.filter((t) => t.id !== 'custom')).id;
  draft.pos = pos.id;
  draft.roleStyle = pick(roleList);
  draft.foot = pick(FOOT_OPTIONS).id;
  draft.heightCm = 166 + Math.floor(Math.random() * 32);
  draft.number = 1 + Math.floor(Math.random() * 98);
  draft.appearance = {
    ...draft.appearance,
    skin,
    facePreset: pick(FACE_PRESETS).id,
    hairStyle: pick(HAIR_STYLES).id,
    hairColor,
    hairGradient: Math.random() < 0.55 ? pick(HAIR_COLORS).id : hairColor,
    hairFade: Math.round((0.15 + Math.random() * 0.78) * 100) / 100,
    hasHighlights: Math.random() < 0.42,
    hairHighlight: pick(HIGHLIGHT_COLORS).id,
    eyeColor: pick(EYE_COLORS).id,
    facialHair: pick(FACIAL_HAIR_OPTIONS).id,
    browStyle: pick(BROW_STYLES).id,
    faceDetail: Math.random() < 0.55 ? 'none' : pick(FACE_DETAIL_OPTIONS).id,
    faceAccessory: Math.random() < 0.7 ? 'none' : pick(FACE_ACC_OPTIONS).id,
    build: pick(BUILD_OPTIONS).id,
    headband: Math.random() < 0.65 ? 'none' : pick(HEADBAND_OPTIONS).id,
    sleeveStyle: pick(SLEEVE_STYLES).id,
    wristAcc: pick(WRIST_ACC_OPTIONS).id,
    wristColor: pick(WRIST_COLORS).id,
    tattoo: tat,
    tattooInk: pick(TATTOO_INK_COLORS).id,
    tattooZone: pick(TATTOO_ZONES).id,
    bootPrimary: pick(BOOT_COLORS).id,
    bootAccent: pick(BOOT_COLORS).id,
    bootSole: pick(BOOT_SOLE_OPTIONS).id,
    sockStyle: pick(SOCK_STYLES).id,
    shirtFit: pick(SHIRT_FITS).id,
    celebration: pick(CELEBRATION_OPTIONS).id,
  };
  return draft;
}

export const ROLE_STYLE_MAP = {
  ST: ['Cazagoles', 'Delantero de Área', 'Segundo Punta'],
  LW: ['Extremo Explosivo', 'Interior Invertido', 'Regateador'],
  RW: ['Extremo Explosivo', 'Interior Invertido', 'Regateador'],
  CAM: ['Enganche Clásico', 'Creador de Juego', 'Llegador'],
  CM: ['Todoterreno', 'Organizador', 'Interior Mixto'],
  CDM: ['Recuperador', 'Pivote posicional', 'Ancla'],
  LB: ['Carrilero Largo', 'Lateral Defensivo', 'Apoyo Interior'],
  RB: ['Carrilero Largo', 'Lateral Defensivo', 'Apoyo Interior'],
  CB: ['Marcador Férreo', 'Central con Salida', 'Líbero'],
};

export function getPosDef(posId) {
  return CAREER_POSITIONS.find((p) => p.id === posId) || CAREER_POSITIONS[0];
}

export function computePlayerOvr(attrs, posId = 'ST') {
  const def = getPosDef(posId);
  const wByLine = {
    ATT: { tiro: 0.24, ritmo: 0.16, aceleracion: 0.13, regate: 0.16, control: 0.12, pase: 0.08, fisico: 0.06, resistencia: 0.03, fuerza: 0.02 },
    MID: { pase: 0.22, control: 0.16, regate: 0.15, resistencia: 0.12, tiro: 0.1, defensa: 0.1, ritmo: 0.07, aceleracion: 0.04, fuerza: 0.04 },
    DEF: { defensa: 0.28, fisico: 0.16, fuerza: 0.14, ritmo: 0.12, pase: 0.1, resistencia: 0.09, control: 0.06, aceleracion: 0.05 },
  };
  const w = wByLine[def.line] || wByLine.ATT;
  let sum = 0;
  let totalW = 0;
  for (const [k, wt] of Object.entries(w)) {
    sum += (attrs[k] || 60) * wt;
    totalW += wt;
  }
  return Math.round(clamp(sum / (totalW || 1), 40, 99));
}

export function getMarketInflationMult(season = 1) {
  const yrs = Math.max(0, Number(season || 1) - 1);
  return Math.round(clamp(Math.pow(1.048, yrs), 1, 2.25) * 1000) / 1000;
}

export function calcMarketValue(ovr, age = 19, form = 70, season = 1) {
  const ovrFactor = Math.pow(Math.max(1, ovr - 52), 2.15) * 0.028;
  const ageMul = age <= 21 ? 1.38 : age <= 24 ? 1.2 : age <= 28 ? 1.0 : age <= 31 ? 0.78 : 0.52;
  const formMul = clamp(0.82 + (form - 60) * 0.008, 0.72, 1.35);
  const inf = getMarketInflationMult(season);
  return Math.round(clamp(ovrFactor * ageMul * formMul * inf, 0.25, 295) * 100) / 100;
}

export function calcWeeklyWage(ovr, marketValue, season = 1) {
  const inf = getMarketInflationMult(season);
  const raw = (1.5 + marketValue * 1.4 + Math.max(0, ovr - 65) * 0.45) * (1 + (inf - 1) * 0.55);
  return Math.round(clamp(raw, 1.2, 480) * 10) / 10; // en miles de USD / semana
}

export function defaultCreatorDraft(teamId = null) {
  const firstClub = teamId ? getTeam(teamId) : TEAMS[0];
  return {
    name: 'Mateo Rivera',
    short: 'M. Rivera',
    age: 19,
    nationality: firstClub?.country || 'Argentina',
    number: 10,
    clubId: firstClub?.id || TEAMS[0].id,
    pos: 'CAM',
    roleStyle: ROLE_STYLE_MAP.CAM[0],
    foot: 'right',
    heightCm: 178,
    appearance: {
      skin: '#cc9268',
      facePreset: 1,
      hairStyle: 1,
      hairColor: '#161311',
      hairGradient: '#3a2618',
      hairFade: 0.45,
      hasHighlights: false,
      hairHighlight: '#e2c275',
      eyeColor: '#3b2416',
      facialHair: 'stubble',
      browStyle: 'natural',
      faceDetail: 'none',
      faceAccessory: 'none',
      build: 'athletic',
      headband: 'none',
      sleeveStyle: 'short',
      wristAcc: 'none',
      wristColor: '#f8fafc',
      watch: 'none',
      chain: 'none',
      tattoo: 'japanese',
      tattooInk: '#111827',
      tattooZone: 'arm_l',
      chestTattoo: 'none',
      backTattoo: 'none',
      chestTattooOpacity: 0.86,
      backTattooOpacity: 0.86,
      armTattoo: 'none',
      armTattooSide: 'both',
      armTattooLeft: 'none',
      armTattooRight: 'none',
      armTattooOpacity: 0.88,
      legTattoo: 'none',
      legTattooSide: 'both',
      legTattooLeft: 'none',
      legTattooRight: 'none',
      legTattooOpacity: 0.88,
      customTattoo: '',
      customHair: '',
      bootPrimary: '#06b6d4',
      bootAccent: '#f8fafc',
      bootSole: 'chrome',
      bootDesign: 'speed_stripes',
      bootLaces: '#f8fafc',
      customBoot: '',
      sockStyle: 'high',
      shirtFit: 'fitted',
      armSleeve: 'none',
      armSleeveColor: '#111827',
      kneeBrace: 'none',
      ankleTape: 'none',
      jerseyCollar: 'crew',
      undershirtColor: 'none',
      captainBand: 'none',
      earrings: 'none',
      mouthguard: 'none',
      glovesField: 'none',
      shinGuards: 'none',
      shirtUntuck: 'untucked',
      compressionShorts: 'none',
      studColor: 'silver',
      eyeBlack: 'none',
      neckTape: 'none',
      noseBridgeStrip: 'none',
      neckScarf: 'none',
      bootAnkleCollar: 'none',
      numberStyle: 'classic',
      celebration: 1,
    },
  };
}

export const DEV_TRAITS = [
  {
    id: 'finalizador_nato',
    label: 'Finalizador Nato',
    short: 'Finalizador',
    desc: '+45% progreso en Tiro y Control; +15% en Aceleración.',
    boostAttrs: { tiro: 1.45, control: 1.45, aceleracion: 1.15 },
    positions: ['ST', 'LW', 'RW'],
  },
  {
    id: 'motor_mediocampo',
    label: 'Motor de Medio Campo',
    short: 'Motor MC',
    desc: '+45% progreso en Resistencia y Pase; +20% en Defensa y Físico.',
    boostAttrs: { resistencia: 1.45, pase: 1.45, defensa: 1.2, fisico: 1.2 },
    positions: ['CM', 'CDM', 'CAM'],
  },
  {
    id: 'mago_regate',
    label: 'Mago del Regate',
    short: 'Mago Regate',
    desc: '+50% progreso en Regate y Control; +15% en Ritmo.',
    boostAttrs: { regate: 1.5, control: 1.5, ritmo: 1.15 },
    positions: ['LW', 'RW', 'CAM', 'ST'],
  },
  {
    id: 'muro_defensivo',
    label: 'Muro Defensivo',
    short: 'Muro DEF',
    desc: '+50% progreso en Defensa y Fuerza; +20% en Físico.',
    boostAttrs: { defensa: 1.5, fuerza: 1.5, fisico: 1.2 },
    positions: ['CB', 'CDM', 'LB', 'RB'],
  },
  {
    id: 'velocista_ruptura',
    label: 'Velocista de Ruptura',
    short: 'Velocista',
    desc: '+45% progreso en Ritmo y Aceleración; +15% en Regate.',
    boostAttrs: { ritmo: 1.45, aceleracion: 1.45, regate: 1.15 },
    positions: ['LW', 'RW', 'LB', 'RB', 'ST'],
  },
  {
    id: 'arquitecto_juego',
    label: 'Arquitecto de Juego',
    short: 'Arquitecto',
    desc: '+50% progreso en Pase y Control; +15% en Tiro.',
    boostAttrs: { pase: 1.5, control: 1.5, tiro: 1.15 },
    positions: ['CAM', 'CM', 'CDM'],
  },
  {
    id: 'guardian_arco',
    label: 'Guardián del Arco',
    short: 'Guardián',
    desc: '+45% progreso en Defensa, Fuerza y Control; +20% en Físico.',
    boostAttrs: { defensa: 1.45, fuerza: 1.45, control: 1.35, fisico: 1.2 },
    positions: ['GK'],
  },
];

export function defaultDevTraitForPos(pos = 'CAM') {
  if (pos === 'GK') return 'guardian_arco';
  if (pos === 'CB') return 'muro_defensivo';
  if (pos === 'LB' || pos === 'RB') return 'velocista_ruptura';
  if (pos === 'CDM' || pos === 'CM') return 'motor_mediocampo';
  if (pos === 'LW' || pos === 'RW') return 'mago_regate';
  if (pos === 'ST') return 'finalizador_nato';
  return 'arquitecto_juego';
}

export function getDevTraitDef(traitId, pos = 'CAM') {
  const found = DEV_TRAITS.find((t) => t.id === traitId);
  if (found) return found;
  const fallbackId = defaultDevTraitForPos(pos);
  return DEV_TRAITS.find((t) => t.id === fallbackId) || DEV_TRAITS[0];
}

export function createPlayerProfile(draft) {
  const base = defaultCreatorDraft(draft?.clubId);
  const posDef = getPosDef(draft?.pos || base.pos);
  const attrs = {};
  for (const k of ATTR_KEYS) {
    let val = posDef.base[k] ?? 65;
    const h = clamp(Number(draft?.heightCm ?? base.heightCm), 162, 202);
    if (k === 'fuerza' || k === 'fisico') val += Math.round((h - 178) * 0.25);
    if (k === 'aceleracion' || k === 'regate') val -= Math.round((h - 178) * 0.16);
    attrs[k] = clamp(val, 40, 88);
  }
  const ovr = computePlayerOvr(attrs, posDef.id);
  const age = clamp(Number(draft?.age ?? base.age), 16, 36);
  const name = String(draft?.name || base.name).trim().slice(0, 26) || 'Jugador';
  const parts = name.split(/\s+/);
  const short = parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}`.slice(0, 14) : name.slice(0, 14);
  const marketValue = calcMarketValue(ovr, age, 72);
  const wageK = calcWeeklyWage(ovr, marketValue);
  const devTrait = DEV_TRAITS.some((t) => t.id === draft?.devTrait)
    ? draft.devTrait
    : defaultDevTraitForPos(posDef.id);

  return {
    name,
    short,
    age,
    nationality: String(draft?.nationality || base.nationality).slice(0, 20),
    number: clamp(Number(draft?.number ?? 10), 1, 99),
    pos: posDef.id,
    roleStyle: draft?.roleStyle || (ROLE_STYLE_MAP[posDef.id]?.[0] || 'Equilibrado'),
    devTrait,
    attrProgress: {},
    loadState: {
      weeklyLoad: 0,
      consecutiveMatches: 0,
      highIntensityMins: 0,
      tacklesReceived: 0,
      lastInjuryRisk: 0,
      lastRestWeek: 0,
    },
    mentor: null,
    foot: ['right', 'left', 'both'].includes(draft?.foot) ? draft.foot : 'right',
    heightCm: clamp(Number(draft?.heightCm ?? base.heightCm), 162, 202),
    appearance: {
      ...base.appearance,
      ...(draft?.appearance || {}),
    },
    attrs,
    ovr,
    potential: clamp(ovr + Math.max(8, 28 - age), ovr + 4, 98),
    level: 1,
    xp: 0,
    xpNeed: 220,
    skillPoints: 2,
    marketValue,
    wageK,
    form: 72,        // 0..100
    morale: 78,      // 0..100
    fitness: 100,    // 0..100 (100 = fresco, bajo = fatiga)
    injuryWeeks: 0,
    injuryName: '',
    seasonStats: {
      apps: 0, goals: 0, assists: 0, passes: 0, dribbles: 0, tackles: 0, shots: 0, yellowCards: 0, redCards: 0, cleanSheets: 0, ratingSum: 0, avgRating: 0,
    },
    careerStats: {
      apps: 0, goals: 0, assists: 0, trophies: 0, yellowCards: 0, redCards: 0, cleanSheets: 0, bestRating: 0,
    },
  };
}

/** Convierte el futbolista creado al formato de plantilla compatible con el motor 3D de partidos. */
export function toMatchPlayerData(player) {
  const heightNorm = clamp((player.heightCm || 178) / 178, 0.9, 1.14);
  const ap = player.appearance || {};
  return {
    id: 'career_pro_user',
    name: player.name,
    short: player.short,
    number: player.number || 10,
    pos: player.pos || 'CAM',
    ovr: player.ovr || computePlayerOvr(player.attrs, player.pos),
    age: player.age || 19,
    foot: player.foot || 'right',
    height: heightNorm,
    skin: ap.skin || '#cc9268',
    facePreset: ap.facePreset ?? 1,
    hair: ap.hairColor || '#161311',
    hairStyle: ap.hairStyle ?? 1,
    hairGradient: ap.hairGradient || ap.hairColor || '#3a2618',
    hairFade: ap.hairFade ?? 0.4,
    hasHighlights: !!ap.hasHighlights,
    hairHighlight: ap.hairHighlight || '#e2c275',
    eyeColor: ap.eyeColor || '#3b2416',
    facialHair: ap.facialHair || 'clean',
    browStyle: ap.browStyle || 'natural',
    faceDetail: ap.faceDetail || 'none',
    faceAccessory: ap.faceAccessory || 'none',
    build: ap.build || 'athletic',
    headband: ap.headband || 'none',
    sleeveStyle: ap.sleeveStyle || 'short',
    wristAcc: ap.wristAcc || 'none',
    wristColor: ap.wristColor || '#f8fafc',
    watch: ap.watch || 'none',
    chain: ap.chain || 'none',
    chains: Array.isArray(ap.chains) ? [...ap.chains] : (ap.chain && ap.chain !== 'none' ? [ap.chain] : []),
    rings: Array.isArray(ap.rings) ? [...ap.rings] : [],
    customWatchCfg: ap.customWatchCfg || null,
    customChainCfg: ap.customChainCfg || null,
    customChains: Array.isArray(ap.customChains) ? [...ap.customChains] : (ap.customChainCfg ? [ap.customChainCfg] : []),
    customRings: Array.isArray(ap.customRings) ? [...ap.customRings] : (ap.customRingCfg ? [ap.customRingCfg] : []),
    tattoo: ap.tattoo || 'none',
    tattooInk: ap.tattooInk || '#111827',
    tattooZone: ap.tattooZone || 'arm_l',
    chestTattoo: ap.chestTattoo || 'none',
    backTattoo: ap.backTattoo || 'none',
    armTattoo: ap.armTattoo || 'none',
    armTattooSide: ap.armTattooSide || 'both',
    armTattooLeft: ap.armTattooLeft !== undefined ? ap.armTattooLeft : ((ap.armTattoo && ap.armTattoo !== 'none' && (ap.armTattooSide || 'both') !== 'right') ? ap.armTattoo : 'none'),
    armTattooRight: ap.armTattooRight !== undefined ? ap.armTattooRight : ((ap.armTattoo && ap.armTattoo !== 'none' && (ap.armTattooSide || 'both') !== 'left') ? ap.armTattoo : 'none'),
    legTattoo: ap.legTattoo || 'none',
    legTattooSide: ap.legTattooSide || 'both',
    legTattooLeft: ap.legTattooLeft !== undefined ? ap.legTattooLeft : ((ap.legTattoo && ap.legTattoo !== 'none' && (ap.legTattooSide || 'both') !== 'right') ? ap.legTattoo : 'none'),
    legTattooRight: ap.legTattooRight !== undefined ? ap.legTattooRight : ((ap.legTattoo && ap.legTattoo !== 'none' && (ap.legTattooSide || 'both') !== 'left') ? ap.legTattoo : 'none'),
    bootPrimary: ap.bootPrimary || '#06b6d4',
    bootAccent: ap.bootAccent || '#f8fafc',
    bootSole: ap.bootSole || 'chrome',
    bootDesign: ap.bootDesign || 'classic',
    bootLaces: ap.bootLaces || '#f8fafc',
    sockStyle: ap.sockStyle || 'high',
    sockColor: ap.sockColor || 'team',
    shirtFit: ap.shirtFit || 'fitted',
    armSleeve: ap.armSleeve || 'none',
    armSleeveColor: ap.armSleeveColor || '#111827',
    kneeBrace: ap.kneeBrace || 'none',
    ankleTape: ap.ankleTape || 'none',
    jerseyCollar: ap.jerseyCollar || 'crew',
    undershirtColor: ap.undershirtColor || 'none',
    captainBand: ap.captainBand || 'none',
    earrings: ap.earrings || 'none',
    mouthguard: ap.mouthguard || 'none',
    glovesField: ap.glovesField || 'none',
    shinGuards: ap.shinGuards || 'none',
    shirtUntuck: ap.shirtUntuck || 'untucked',
    compressionShorts: ap.compressionShorts || 'none',
    studColor: ap.studColor || 'silver',
    eyeBlack: ap.eyeBlack || 'none',
    neckTape: ap.neckTape || 'none',
    noseBridgeStrip: ap.noseBridgeStrip || 'none',
    neckScarf: ap.neckScarf || 'none',
    bootAnkleCollar: ap.bootAnkleCollar || 'none',
    numberStyle: ap.numberStyle || 'classic',
    celebration: ap.celebration ?? 0,
    attrs: { ...player.attrs },
    isCareerPro: true,
    pickScore: 9999,
  };
}

/** Inyecta al jugador creado dentro de la plantilla del club manteniendo compatibilidad total con Match.js. */
export function injectPlayerIntoTeam(teamBase, player, attrBoost = null) {
  const proData = toMatchPlayerData(player);
  if (attrBoost && typeof attrBoost === 'object') {
    for (const [k, delta] of Object.entries(attrBoost)) {
      if (typeof proData.attrs?.[k] === 'number' && delta) {
        proData.attrs[k] = Math.max(1, Math.min(99, proData.attrs[k] + delta));
      }
    }
  }
  const squad = teamBase.squad.map((p) => ({ ...p, attrs: { ...(p.attrs || {}) } }));
  // Buscar titular con la misma posición para reemplazar (o el primero no-arquero)
  let slot = squad.findIndex((p, idx) => idx < 11 && p.pos === proData.pos);
  if (slot < 0) slot = squad.findIndex((p, idx) => idx < 11 && p.pos !== 'GK');
  if (slot < 0) slot = 9;
  squad[slot] = { ...squad[slot], ...proData, id: 'career_pro_user', isCareerPro: true, pickScore: 9999 };
  return { ...teamBase, squad };
}
