// Sistema de Riqueza, Lujo Personalizado (SVG), Bolsa, Bienes Raíces y 20 sistemas VIP
// para el Modo Carrera de Jugador. Se integra con career.offPitch.balanceK (en $k USD).

import { clamp } from '../core/MathUtils.js';
import { ensureNarrativeState } from './NarrativeSystem.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const cleanText = (s, max = 18) => String(s ?? '').replace(/[\r\n\t<>"]/g, '').trim().slice(0, max);

// ---------- Catálogos de Personalización de Lujo (estilo tatuajes) ----------

export const HOUSE_STYLES = [
  { id: 'moderna', name: 'Moderna Minimalista', baseK: 140 },
  { id: 'mediterranea', name: 'Villa Mediterránea', baseK: 185 },
  { id: 'penthouse', name: 'Penthouse Panorámico', baseK: 220 },
  { id: 'hacienda', name: 'Hacienda Privada', baseK: 260 },
  { id: 'mansion', name: 'Mansión Élite', baseK: 390 },
  { id: 'chalet', name: 'Chalet Alpino', baseK: 295 },
  { id: 'loft', name: 'Loft Industrial', baseK: 165 },
  { id: 'futurista', name: 'Casa Futurista Domo', baseK: 420 },
  { id: 'palacio', name: 'Palacio Neo-Clásico', baseK: 640 },
  { id: 'isla', name: 'Villa Sobre el Agua', baseK: 520 },
];
export const HOUSE_CITIES = ['Buenos Aires', 'Madrid', 'Miami', 'Río de Janeiro', 'Lisboa', 'Milán', 'Dubái', 'Londres'];
export const HOUSE_AMENITIES = [
  { id: 'pool', name: 'Piscina infinita', costK: 35, morale: 1, fame: 1 },
  { id: 'pitch', name: 'Cancha privada', costK: 55, fitness: 2, xp: 4 },
  { id: 'gym', name: 'Gimnasio pro', costK: 40, fitness: 2, xp: 3 },
  { id: 'cinema', name: 'Cine privado', costK: 25, morale: 1, fame: 1 },
  { id: 'security', name: 'Portón & CCTV', costK: 30, secBonus: 12 },
  { id: 'helipad', name: 'Helipuerto', costK: 95, fame: 5, morale: 1 },
];

export const CHAIN_MATERIALS = [
  { id: 'oro', name: 'Oro 18k', color: '#f5c542', hi: '#fff3b0', dark: '#a97914', costK: 18 },
  { id: 'oro_rosa', name: 'Oro Rosa', color: '#e5988b', hi: '#ffd6cc', dark: '#9e5449', costK: 20 },
  { id: 'oro_blanco', name: 'Oro Blanco', color: '#dbe4f0', hi: '#ffffff', dark: '#7c8ba1', costK: 24 },
  { id: 'platino', name: 'Platino', color: '#c4cdd9', hi: '#f8fafc', dark: '#5e6b7c', costK: 32 },
  { id: 'diamante', name: 'Full Diamantes', color: '#a5f3fc', hi: '#ffffff', dark: '#22d3ee', costK: 55 },
];
export const CHAIN_LINKS = [
  { id: 'cubana', name: 'Cubana', costK: 8 },
  { id: 'figaro', name: 'Figaro', costK: 6 },
  { id: 'soga', name: 'Soga', costK: 9 },
  { id: 'tennis', name: 'Tennis', costK: 18 },
];
export const CHAIN_PENDANTS = [
  { id: 'initials', name: 'Iniciales', costK: 7 },
  { id: 'number', name: 'Dorsal', costK: 6 },
  { id: 'crown', name: 'Corona', costK: 11 },
  { id: 'trophy', name: 'Trofeo', costK: 14 },
  { id: 'lightning', name: 'Rayo', costK: 9 },
  { id: 'star', name: 'Estrella', costK: 10 },
  { id: 'ball', name: 'Balón Oro', costK: 15 },
  { id: 'diamond', name: 'Diamante Esmeralda', costK: 19 },
  { id: 'wing', name: 'Alas de Campeón', costK: 13 },
  { id: 'lion', name: 'León Imperial', costK: 21 },
  { id: 'anchor', name: 'Ancla Náutica', costK: 11 },
  { id: 'globe', name: 'Globo Mundial', costK: 24 },
  { id: 'gothic_cross', name: 'Cruz Gótica CH', costK: 18 },
];

export const RING_METALS = [
  { id: 'oro', name: 'Oro 18k', color: '#f5c542', hi: '#fff3b0', dark: '#a97914', costK: 10 },
  { id: 'oro_rosa', name: 'Oro Rosa', color: '#e5988b', hi: '#ffd6cc', dark: '#9e5449', costK: 12 },
  { id: 'plata', name: 'Plata .925', color: '#cbd5e1', hi: '#ffffff', dark: '#475569', costK: 8 },
  { id: 'platino', name: 'Platino 950', color: '#dbe4f0', hi: '#ffffff', dark: '#64748b', costK: 18 },
  { id: 'onix', name: 'Acero Ónix', color: '#334155', hi: '#94a3b8', dark: '#0f172a', costK: 11 },
];
export const RING_SHAPES = [
  { id: 'solitaire', name: 'Solitario', costK: 6 },
  { id: 'signet', name: 'Sello Real', costK: 8 },
  { id: 'gothic_cross', name: 'Cruz Gótica', costK: 12 },
  { id: 'champ', name: 'Anillo Campeón', costK: 18 },
  { id: 'eternity', name: 'Eternity Pavé', costK: 14 },
  { id: 'double_band', name: 'Doble Banda', costK: 9 },
];
export const RING_GEMS = [
  { id: 'none', name: 'Sin gema', color: null, hi: null, costK: 0 },
  { id: 'diamond', name: 'Diamante VVS', color: '#e0f2fe', hi: '#ffffff', costK: 14 },
  { id: 'ruby', name: 'Rubí', color: '#ef4444', hi: '#fecaca', costK: 10 },
  { id: 'emerald', name: 'Esmeralda', color: '#22c55e', hi: '#bbf7d0', costK: 11 },
  { id: 'sapphire', name: 'Zafiro', color: '#3b82f6', hi: '#bfdbfe', costK: 10 },
  { id: 'onyx', name: 'Ónix Negro', color: '#0f172a', hi: '#64748b', costK: 7 },
  { id: 'amethyst', name: 'Amatista', color: '#a855f7', hi: '#e9d5ff', costK: 9 },
];
export const RING_FINGERS = [
  { id: 'thumb', name: 'Pulgar' },
  { id: 'index', name: 'Índice' },
  { id: 'middle', name: 'Medio' },
  { id: 'ring', name: 'Anular' },
  { id: 'pinky', name: 'Meñique' },
];
export const RING_HANDS = [
  { id: 'left', name: 'Izquierda' },
  { id: 'right', name: 'Derecha' },
];

export const CAR_BODIES = [
  { id: 'supercar', name: 'Superdeportivo', baseK: 120 },
  { id: 'suv', name: 'SUV de Lujo', baseK: 95 },
  { id: 'sedan', name: 'Sedán Ejecutivo', baseK: 75 },
  { id: 'classic', name: 'Clásico Colección', baseK: 110 },
  { id: 'electric', name: 'GT Eléctrico', baseK: 105 },
  { id: 'hypercar', name: 'Hiperdeportivo', baseK: 260 },
  { id: 'pickup', name: 'Pickup Monstruo 4x4', baseK: 115 },
  { id: 'convertible', name: 'Cabrio Roadster', baseK: 145 },
  { id: 'muscle', name: 'Muscle V8 Clásico', baseK: 98 },
  { id: 'limo', name: 'Limusina Ejecutiva', baseK: 230 },
  { id: 'f1', name: 'Monoplaza Circuito', baseK: 490 },
];
export const CAR_FINISHES = [
  { id: 'metalico', name: 'Metálico', costK: 0 },
  { id: 'mate', name: 'Mate', costK: 8 },
  { id: 'perlado', name: 'Perlado', costK: 12 },
  { id: 'cromo', name: 'Cromo', costK: 20 },
];
export const CAR_RIMS = [
  { id: 'clasica', name: 'Clásicas', color: '#cbd5e1', costK: 0 },
  { id: 'deportiva', name: 'Deportivas', color: '#64748b', costK: 6 },
  { id: 'dorada', name: 'Doradas', color: '#eab308', costK: 10 },
  { id: 'negra', name: 'Fibra Negra', color: '#1e293b', costK: 8 },
];

export const WATCH_CASES = [
  { id: 'acero', name: 'Acero 904L', color: '#cbd5e1', dark: '#475569', costK: 16 },
  { id: 'oro', name: 'Oro Amarillo', color: '#f5c542', dark: '#a16207', costK: 34 },
  { id: 'oro_rosa', name: 'Oro Rosa', color: '#e5988b', dark: '#9a3412', costK: 38 },
  { id: 'titanio', name: 'Titanio', color: '#94a3b8', dark: '#334155', costK: 28 },
  { id: 'ceramica', name: 'Cerámica Negra', color: '#1e293b', dark: '#020617', costK: 32 },
];
export const WATCH_DIALS = [
  { id: 'clasico', name: 'Clásico', costK: 0 },
  { id: 'cronografo', name: 'Cronógrafo', costK: 10 },
  { id: 'esqueleto', name: 'Esqueleto', costK: 18 },
  { id: 'diver', name: 'Diver', costK: 8 },
];
export const WATCH_STRAPS = [
  { id: 'cuero', name: 'Cuero', costK: 2 },
  { id: 'metal', name: 'Metal', costK: 6 },
  { id: 'caucho', name: 'Caucho Sport', costK: 3 },
];
export const WATCH_BEZELS = [
  { id: 'liso', name: 'Liso', costK: 0 },
  { id: 'taquimetro', name: 'Taquímetro', costK: 6 },
  { id: 'ceramica', name: 'Cerámica', costK: 8 },
  { id: 'diamantes', name: 'Bisel Diamantes', costK: 26 },
];
export const WATCH_SHAPES = [
  { id: 'redondo', name: 'Redondo Clásico', costK: 0 },
  { id: 'octagonal', name: 'Octagonal Royal', costK: 18 },
  { id: 'cuadrado', name: 'Cuadrado Avant', costK: 12 },
  { id: 'tonneau', name: 'Tonneau Racing', costK: 24 },
  { id: 'cojin', name: 'Cojín Vintage', costK: 14 },
  { id: 'tourbillon', name: 'Tourbillon Imperial', costK: 42 },
  { id: 'rectangular', name: 'Rectangular Tank', costK: 16 },
  { id: 'oval_dress', name: 'Ovalado Gala', costK: 15 },
  { id: 'diver_bezel', name: 'Diver Submarino', costK: 22 },
  { id: 'aviator_fluted', name: 'Aviador Estriado', costK: 20 },
  { id: 'driver_bullhead', name: 'Bullhead Crono', costK: 26 },
  { id: 'skeleton_hex', name: 'Hexagonal Esqueleto', costK: 34 },
  { id: 'futurista_led', name: 'Futurista Cyber', costK: 30 },
  { id: 'sport_chrono', name: 'Sport Taquímetro', costK: 19 },
  { id: 'diamond_crown', name: 'Corona Diamantes', costK: 48 },
];

export const SCRATCH_TIERS = [
  { id: 'artesanal', name: 'Artesanal Custom', carK: 85, chainK: 24, watchK: 28, color: '#cbd5e1', accent: '#38bdf8' },
  { id: 'oro', name: 'Edición Oro 18k', carK: 145, chainK: 48, watchK: 56, color: '#f5c542', accent: '#fef08a' },
  { id: 'titanio', name: 'Titanio Pro', carK: 195, chainK: 62, watchK: 74, color: '#94a3b8', accent: '#22d3ee' },
  { id: 'diamante', name: 'Única Diamante', carK: 320, chainK: 98, watchK: 125, color: '#a5f3fc', accent: '#f0abfc' },
];

export const LUXURY_SWATCHES = [
  '#f8fafc', '#0f172a', '#dc2626', '#ef4444', '#f97316',
  '#eab308', '#22c55e', '#0ea5e9', '#1d4ed8', '#7c3aed',
  '#ec4899', '#e2d9c5', '#8b5e3c', '#0f766e', '#64748b',
];

// ---------- Bolsa de Acciones ----------

export const STOCK_CATALOG = [
  { sym: 'FCSA', name: 'FC Sudamérica SA', sector: 'Fútbol', basePrice: 14.5, vol: 0.085, divPct: 0.9 },
  { sym: 'NRGT', name: 'Norte Sportswear', sector: 'Deporte', basePrice: 28.0, vol: 0.065, divPct: 1.1 },
  { sym: 'VRTX', name: 'Vortex Tech', sector: 'Tecnología', basePrice: 42.0, vol: 0.11, divPct: 0.4 },
  { sym: 'SOLX', name: 'Sol Energía Verde', sector: 'Energía', basePrice: 19.5, vol: 0.075, divPct: 1.3 },
  { sym: 'BANC', name: 'Banco Pacífico', sector: 'Finanzas', basePrice: 24.0, vol: 0.045, divPct: 1.7 },
  { sym: 'AURA', name: 'Aura Luxury Group', sector: 'Lujo', basePrice: 54.0, vol: 0.08, divPct: 0.8 },
  { sym: 'INMO', name: 'InmoLatam REIT', sector: 'Inmobiliaria', basePrice: 16.0, vol: 0.04, divPct: 2.1 },
  { sym: 'MDBA', name: 'MediaGol Stream', sector: 'Media', basePrice: 31.5, vol: 0.095, divPct: 0.5 },
];

// ---------- Criptomonedas (feature #3) ----------

export const CRYPTO_CATALOG = [
  { sym: 'BTC', name: 'BitGol (BTC)', basePrice: 62.0, vol: 0.16 },
  { sym: 'ETH', name: 'EtherLiga (ETH)', basePrice: 18.0, vol: 0.21 },
  { sym: 'GOLC', name: 'GolCoin (GOLC)', basePrice: 3.2, vol: 0.32 },
  { sym: 'SOL', name: 'Solana FC (SOL)', basePrice: 8.5, vol: 0.26 },
];

// ---------- Bienes Raíces para Arrendar ----------

export const PROPERTY_CATALOG = [
  { id: 'studio', name: 'Estudio Urbano', city: 'Montevideo', costK: 65, baseRentK: 2.2, maintK: 0.35, occBase: 0.92, icon: '🏢' },
  { id: 'depto', name: 'Depto. Céntrico', city: 'Buenos Aires', costK: 120, baseRentK: 4.3, maintK: 0.6, occBase: 0.89, icon: '🏬' },
  { id: 'casa', name: 'Casa Suburbana', city: 'Bogotá', costK: 195, baseRentK: 7.1, maintK: 0.95, occBase: 0.86, icon: '🏡' },
  { id: 'duplex', name: 'Dúplex Frente al Mar', city: 'Río de Janeiro', costK: 310, baseRentK: 11.8, maintK: 1.5, occBase: 0.84, icon: '🏖️' },
  { id: 'local', name: 'Local Comercial', city: 'Madrid', costK: 430, baseRentK: 17.5, maintK: 2.0, occBase: 0.88, icon: '🏪' },
  { id: 'torre', name: 'Edificio Boutique', city: 'Miami', costK: 760, baseRentK: 33.0, maintK: 3.8, occBase: 0.85, icon: '🏙️' },
];

// ---------- 20 Nuevas Categorías VIP ----------

export const JET_MODELS = [
  { id: 'light_jet', name: 'Citation Light Jet', costK: 520, fame: 10, fitness: 2, upkeepK: 2.8 },
  { id: 'mid_jet', name: 'Gulfstream Executive', costK: 980, fame: 16, fitness: 4, upkeepK: 4.8 },
  { id: 'ultra_jet', name: 'Global Ultra-Long', costK: 1850, fame: 24, fitness: 5, upkeepK: 7.5 },
];

export const YACHT_MODELS = [
  { id: 'cruiser', name: 'Yate Sport 18m', costK: 360, fame: 8, morale: 2, upkeepK: 1.9 },
  { id: 'superyacht', name: 'Superyate 34m', costK: 820, fame: 15, morale: 4, upkeepK: 4.2 },
  { id: 'megayacht', name: 'Megayate 60m', costK: 1650, fame: 24, morale: 5, upkeepK: 7.8 },
];

export const ART_CATALOG = [
  { id: 'art_mural', name: 'Óleo "La Diez"', artist: 'R. Montoya', costK: 35, apprMin: 0.01, apprMax: 0.06, fame: 2 },
  { id: 'art_sculpt', name: 'Escultura Bronce Balón', artist: 'M. Valdés', costK: 68, apprMin: 0.01, apprMax: 0.07, fame: 3 },
  { id: 'art_pop', name: 'Lienzo Pop Continental', artist: 'L. Prado', costK: 125, apprMin: 0.005, apprMax: 0.085, fame: 5 },
  { id: 'art_master', name: 'Obra Maestra Histórica', artist: 'Colección Museo', costK: 280, apprMin: 0.015, apprMax: 0.075, fame: 9 },
];

export const COLLECTIBLE_CATALOG = [
  { id: 'col_dunk', name: 'Sneakers Edición Dorada', costK: 12, apprMin: 0.005, apprMax: 0.055, fame: 1 },
  { id: 'col_jersey', name: 'Camiseta Final 1986 Firmada', costK: 42, apprMin: 0.01, apprMax: 0.065, fame: 3 },
  { id: 'col_boots', name: 'Botines de Leyenda #10', costK: 78, apprMin: 0.012, apprMax: 0.075, fame: 4 },
  { id: 'col_watch_v', name: 'Reloj Subasta 1968', costK: 145, apprMin: 0.01, apprMax: 0.06, fame: 6 },
];

export const BUSINESS_CATALOG = [
  { id: 'cafe', name: 'Cafetería Especialidad', costK: 55, weeklyK: 2.6, maxLvl: 4, icon: '☕' },
  { id: 'barber', name: 'Barbería VIP', costK: 75, weeklyK: 3.6, maxLvl: 4, icon: '💈' },
  { id: 'gym', name: 'Gimnasio Élite', costK: 140, weeklyK: 6.8, maxLvl: 4, icon: '🏋️' },
  { id: 'restaurant', name: 'Restaurante de Autor', costK: 210, weeklyK: 10.5, maxLvl: 4, icon: '🍽️' },
  { id: 'club', name: 'Club Nocturno Exclusivo', costK: 340, weeklyK: 18.2, maxLvl: 4, icon: '🎧' },
  { id: 'hotel', name: 'Hotel Boutique', costK: 580, weeklyK: 32.0, maxLvl: 4, icon: '🏨' },
];

export const VIP_DEALS = [
  { id: 'vip_watch', brand: 'Chrono Élite', category: 'Relojes', minFame: 35, weeklyK: 6.5, bonusK: 18, icon: '⌚' },
  { id: 'vip_perfume', brand: 'Noir 10 Fragrance', category: 'Perfumes', minFame: 50, weeklyK: 10.0, bonusK: 28, icon: '✨' },
  { id: 'vip_auto', brand: 'Veloce Motors', category: 'Autos', minFame: 68, weeklyK: 16.0, bonusK: 48, icon: '🏎️' },
  { id: 'vip_game', brand: 'ProBall Studio', category: 'Videojuegos', minFame: 80, weeklyK: 22.0, bonusK: 70, icon: '🎮' },
];

export const STAFF_CATALOG = [
  { id: 'chef', name: 'Chef & Nutricionista', hireK: 18, weeklyK: 1.4, desc: '+4 energía/sem y +2 moral/sem.', icon: '👨‍🍳' },
  { id: 'physio', name: 'Fisioterapeuta Privado', hireK: 24, weeklyK: 1.9, desc: '+10% XP y acelera recuperación de lesiones.', icon: '🩺' },
  { id: 'security', name: 'Guardia de Seguridad', hireK: 20, weeklyK: 1.6, desc: 'Protege patrimonio contra robos y escándalos.', icon: '🛡️' },
  { id: 'advisor', name: 'Asesor Financiero', hireK: 28, weeklyK: 2.2, desc: '-45% impuesto patrimonial y +25% dividendos.', icon: '📊' },
  { id: 'lawyer', name: 'Abogado Deportivo', hireK: 32, weeklyK: 2.4, desc: '+25% regalías de marca y blindaje legal.', icon: '⚖️' },
];

export const PET_CATALOG = [
  { id: 'dog_cane', name: 'Cane Corso Campeón', kind: 'Perro Élite', costK: 14, upkeepK: 0.3, morale: 2, fame: 1, prizeK: 0, icon: '🐕' },
  { id: 'dog_pomer', name: 'Pomerania Viral', kind: 'Perro VIP', costK: 18, upkeepK: 0.3, morale: 2, fame: 3, prizeK: 0, icon: '🐶' },
  { id: 'horse_std', name: 'Caballo Purasangre', kind: 'Cuadra Hípica', costK: 110, upkeepK: 1.4, morale: 2, fame: 4, prizeK: 8.5, icon: '🐎' },
  { id: 'horse_champ', name: 'Purasangre Derbi', kind: 'Cuadra Élite', costK: 260, upkeepK: 2.8, morale: 3, fame: 7, prizeK: 21.0, icon: '🏆' },
];

export const VACATION_CATALOG = [
  { id: 'vac_pata', name: 'Patagonia Lodge', costK: 12, fitness: 14, morale: 10, followers: 2500, fame: 1, icon: '🏔️' },
  { id: 'vac_tokio', name: 'Tokio Neon VIP', costK: 28, fitness: 12, morale: 14, followers: 8500, fame: 3, icon: '🗼' },
  { id: 'vac_monaco', name: 'Mónaco Grand Prix', costK: 55, fitness: 10, morale: 18, followers: 18000, fame: 5, icon: '🏎️' },
  { id: 'vac_maldivas', name: 'Maldivas Atolón Privado', costK: 85, fitness: 24, morale: 22, followers: 26000, fame: 6, icon: '🏝️' },
];

export const FOUNDATION_TIERS = [
  { id: 'f_small', name: 'Becas Escolares', costK: 25, karma: 10, fame: 3, morale: 5, followers: 6000 },
  { id: 'f_pitch', name: 'Cancha Comunitaria', costK: 75, karma: 22, fame: 6, morale: 9, followers: 18000 },
  { id: 'f_acad', name: 'Academia Juvenil Propia', costK: 190, karma: 40, fame: 12, morale: 14, followers: 48000 },
];

export const TYCOON_RANKS = [
  { min: 0, title: 'Promesa Ahorrador', color: '#94a3b8' },
  { min: 250, title: 'Inversor Inteligente', color: '#38bdf8' },
  { min: 750, title: 'Empresario del Deporte', color: '#22c55e' },
  { min: 1800, title: 'Magnate Sudamericano', color: '#f59e0b' },
  { min: 4000, title: 'Ícono Multimillonario', color: '#e879f9' },
];

// ---------- Inicialización & Migración Segura ----------

function ensureOffPitchBalance(career) {
  if (!career.offPitch) {
    career.offPitch = {
      balanceK: 60, ownedLifestyle: [], activeSponsors: [], sponsorLog: [],
      agentTier: 'standard', goalBonusK: 2.5, totalEarnedK: 60, signingBonusPaidK: 0,
    };
  }
  if (typeof career.offPitch.balanceK !== 'number' || Number.isNaN(career.offPitch.balanceK)) {
    career.offPitch.balanceK = 60;
  }
  return career.offPitch;
}

export function ensureWealthState(career) {
  if (!career) return null;
  if (!career.wealth) {
    const stockMarket = {};
    for (const s of STOCK_CATALOG) {
      stockMarket[s.sym] = { price: s.basePrice, history: [s.basePrice, round2(s.basePrice * 1.01), s.basePrice] };
    }
    const cryptoMarket = {};
    for (const c of CRYPTO_CATALOG) {
      cryptoMarket[c.sym] = { price: c.basePrice, history: [c.basePrice, round2(c.basePrice * 0.96), c.basePrice] };
    }
    career.wealth = {
      customItems: [],
      equipped: { house: null, chain: null, car: null, watch: null, ring: null },
      equippedChains: [],
      equippedRings: [],
      stockMarket,
      stocks: {}, // { sym: { shares, avgPrice } }
      cryptoMarket,
      crypto: {}, // { sym: { units, avgPrice } }
      properties: [],
      bondsK: 0,
      bondInterestEarnedK: 0,
      loanK: 0,
      loanRatePct: 2.2,
      artOwned: [],
      collectiblesOwned: [],
      businesses: [],
      personalBrand: { active: false, name: '', color: '#eab308', accent: '#0f172a', emblem: 'crown', level: 1, totalRoyaltiesK: 0 },
      vipSponsors: [],
      foundation: { totalDonatedK: 0, karma: 0, academies: 0 },
      esports: { owned: false, level: 1, name: '', totalPrizeK: 0 },
      staff: [],
      pets: [],
      jet: null,
      yacht: null,
      insurance: false,
      vacationsTaken: 0,
      netWorthHistory: [],
      eventsLog: [],
      taxPaidTotalK: 0,
      rentCollectedTotalK: 0,
      dividendsTotalK: 0,
      seq: 1,
    };
  }
  const w = career.wealth;
  if (!Array.isArray(w.customItems)) w.customItems = [];
  if (!w.equipped) w.equipped = { house: null, chain: null, car: null, watch: null, ring: null };
  if (!Array.isArray(w.equippedChains)) w.equippedChains = w.equipped.chain ? [w.equipped.chain] : [];
  if (!Array.isArray(w.equippedRings)) w.equippedRings = w.equipped.ring ? [w.equipped.ring] : [];
  if (!w.stockMarket) w.stockMarket = {};
  for (const s of STOCK_CATALOG) {
    if (!w.stockMarket[s.sym]) w.stockMarket[s.sym] = { price: s.basePrice, history: [s.basePrice] };
  }
  if (!w.stocks) w.stocks = {};
  if (!w.cryptoMarket) w.cryptoMarket = {};
  for (const c of CRYPTO_CATALOG) {
    if (!w.cryptoMarket[c.sym]) w.cryptoMarket[c.sym] = { price: c.basePrice, history: [c.basePrice] };
  }
  if (!w.crypto) w.crypto = {};
  if (!Array.isArray(w.properties)) w.properties = [];
  if (typeof w.bondsK !== 'number') w.bondsK = 0;
  if (typeof w.loanK !== 'number') w.loanK = 0;
  if (!Array.isArray(w.artOwned)) w.artOwned = [];
  if (!Array.isArray(w.collectiblesOwned)) w.collectiblesOwned = [];
  if (!Array.isArray(w.businesses)) w.businesses = [];
  if (!w.personalBrand) w.personalBrand = { active: false, name: '', color: '#eab308', accent: '#0f172a', emblem: 'crown', level: 1, totalRoyaltiesK: 0 };
  if (!Array.isArray(w.vipSponsors)) w.vipSponsors = [];
  if (!w.foundation) w.foundation = { totalDonatedK: 0, karma: 0, academies: 0 };
  if (!w.esports) w.esports = { owned: false, level: 1, name: '', totalPrizeK: 0 };
  if (!Array.isArray(w.staff)) w.staff = [];
  if (!Array.isArray(w.pets)) w.pets = [];
  if (!Array.isArray(w.netWorthHistory)) w.netWorthHistory = [];
  if (!Array.isArray(w.eventsLog)) w.eventsLog = [];
  if (typeof w.seq !== 'number') w.seq = 1;
  return w;
}

function logWealthEvent(career, text) {
  const w = ensureWealthState(career);
  w.eventsLog.unshift({ week: career.week || 1, text: String(text) });
  if (w.eventsLog.length > 24) w.eventsLog.length = 24;
}

// ---------- Borradores & Precios del Estudio de Lujo ----------

export function defaultStudioDraft(kind, career = null) {
  const p = career?.player;
  const initials = (p?.name || 'FC').split(/\s+/).map((x) => x[0] || '').join('').slice(0, 2).toUpperCase() || 'FC';
  const num = String(p?.shirtNumber || 10);
  if (kind === 'house') {
    return {
      style: 'moderna',
      city: 'Miami',
      facadeColor: '#f8fafc',
      roofColor: '#1e293b',
      accentColor: '#eab308',
      size: 2,
      amenities: ['pool', 'gym'],
      customName: `Villa ${p?.short || 'Elite'}`.slice(0, 20),
    };
  }
  if (kind === 'chain') {
    return {
      material: 'oro',
      linkType: 'cubana',
      thickness: 2,
      pendantType: 'initials',
      pendantText: initials,
      iced: false,
    };
  }
  if (kind === 'ring') {
    return {
      metal: 'plata',
      shape: 'gothic_cross',
      gem: 'diamond',
      bandWidth: 2,
      finger: 'ring',
      hand: 'left',
      engraving: `${initials} ${num}`.slice(0, 12),
    };
  }
  if (kind === 'car') {
    return {
      bodyType: 'supercar',
      paintColor: '#dc2626',
      finish: 'metalico',
      rims: 'dorada',
      spoiler: true,
      interiorColor: '#0f172a',
      plate: `${initials}-${num}PRO`.slice(0, 9),
    };
  }
  return {
    caseMaterial: 'oro',
    shape: 'redondo',
    dialColor: '#0f172a',
    dialStyle: 'cronografo',
    strapType: 'metal',
    strapColor: '#1e293b',
    bezel: 'diamantes',
    engraving: `${initials} #${num}`.slice(0, 14),
  };
}

function isValidScratchUrl(url) {
  return typeof url === 'string' && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(url) && url.length < 360000;
}

export function calcCustomPriceK(kind, cfg = {}) {
  if (cfg.scratch && ['chain', 'car', 'watch'].includes(kind)) {
    const tier = SCRATCH_TIERS.find((x) => x.id === cfg.scratchTier) || SCRATCH_TIERS[0];
    return kind === 'car' ? tier.carK : kind === 'chain' ? tier.chainK : tier.watchK;
  }
  if (kind === 'house') {
    const st = HOUSE_STYLES.find((x) => x.id === cfg.style) || HOUSE_STYLES[0];
    const szMul = cfg.size === 3 ? 1.45 : cfg.size === 1 ? 0.78 : 1;
    const amCost = (cfg.amenities || []).reduce((acc, id) => {
      const a = HOUSE_AMENITIES.find((x) => x.id === id);
      return acc + (a ? a.costK : 0);
    }, 0);
    return round1(st.baseK * szMul + amCost);
  }
  if (kind === 'chain') {
    const mat = CHAIN_MATERIALS.find((x) => x.id === cfg.material) || CHAIN_MATERIALS[0];
    const lk = CHAIN_LINKS.find((x) => x.id === cfg.linkType) || CHAIN_LINKS[0];
    const pd = CHAIN_PENDANTS.find((x) => x.id === cfg.pendantType) || CHAIN_PENDANTS[0];
    const thickMul = cfg.thickness === 3 ? 1.55 : cfg.thickness === 1 ? 0.75 : 1;
    return round1((mat.costK + lk.costK) * thickMul + pd.costK + (cfg.iced ? 22 : 0));
  }
  if (kind === 'ring') {
    const mt = RING_METALS.find((x) => x.id === cfg.metal) || RING_METALS[0];
    const sh = RING_SHAPES.find((x) => x.id === cfg.shape) || RING_SHAPES[0];
    const gm = RING_GEMS.find((x) => x.id === cfg.gem) || RING_GEMS[0];
    const bwMul = cfg.bandWidth === 3 ? 1.25 : cfg.bandWidth === 1 ? 0.85 : 1;
    return round1((mt.costK + sh.costK) * bwMul + gm.costK);
  }
  if (kind === 'car') {
    const bd = CAR_BODIES.find((x) => x.id === cfg.bodyType) || CAR_BODIES[0];
    const fn = CAR_FINISHES.find((x) => x.id === cfg.finish) || CAR_FINISHES[0];
    const rm = CAR_RIMS.find((x) => x.id === cfg.rims) || CAR_RIMS[0];
    return round1(bd.baseK + fn.costK + rm.costK + (cfg.spoiler ? 5 : 0));
  }
  const cs = WATCH_CASES.find((x) => x.id === cfg.caseMaterial) || WATCH_CASES[0];
  const dl = WATCH_DIALS.find((x) => x.id === cfg.dialStyle) || WATCH_DIALS[0];
  const sr = WATCH_STRAPS.find((x) => x.id === cfg.strapType) || WATCH_STRAPS[0];
  const bz = WATCH_BEZELS.find((x) => x.id === cfg.bezel) || WATCH_BEZELS[0];
  const sh = WATCH_SHAPES.find((x) => x.id === cfg.shape) || WATCH_SHAPES[0];
  return round1(cs.costK + dl.costK + sr.costK + bz.costK + sh.costK);
}

export function buyCustomItem(career, kind, rawCfg) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  if (!['house', 'chain', 'car', 'watch', 'ring'].includes(kind)) return { ok: false, msg: 'Categoría inválida.' };
  const cfg = { ...defaultStudioDraft(kind, career), ...rawCfg };
  if (cfg.scratch && ['chain', 'car', 'watch'].includes(kind)) {
    if (!isValidScratchUrl(cfg.scratchDataUrl)) {
      return { ok: false, msg: 'Primero dibuja tu diseño en el lienzo libre.' };
    }
    cfg.scratch = true;
    cfg.scratchTier = SCRATCH_TIERS.some((t) => t.id === cfg.scratchTier) ? cfg.scratchTier : 'artesanal';
    cfg.customLabel = cleanText(cfg.customLabel, 20) || (kind === 'car' ? 'Auto 1/1 Custom' : kind === 'chain' ? 'Cadena 1/1 Custom' : 'Reloj 1/1 Custom');
  } else {
    delete cfg.scratch;
    delete cfg.scratchDataUrl;
    if (kind === 'house') {
      cfg.customName = cleanText(cfg.customName, 20) || 'Casa Custom';
      cfg.amenities = Array.isArray(cfg.amenities) ? cfg.amenities.filter((id) => HOUSE_AMENITIES.some((a) => a.id === id)) : [];
    } else if (kind === 'chain') {
      cfg.pendantText = cleanText(cfg.pendantText, 4).toUpperCase() || 'FC';
    } else if (kind === 'ring') {
      cfg.engraving = cleanText(cfg.engraving, 12).toUpperCase() || 'VIP';
      cfg.finger = RING_FINGERS.some((f) => f.id === cfg.finger) ? cfg.finger : 'ring';
      cfg.hand = cfg.hand === 'right' ? 'right' : 'left';
    } else if (kind === 'car') {
      cfg.plate = cleanText(cfg.plate, 9).toUpperCase() || 'PRO-10';
    } else if (kind === 'watch') {
      cfg.engraving = cleanText(cfg.engraving, 14) || 'CAMPEON';
    }
  }
  const priceK = calcCustomPriceK(kind, cfg);
  if (op.balanceK < priceK) return { ok: false, msg: `Saldo insuficiente ($${priceK}k requeridos, tienes $${op.balanceK.toFixed(1)}k).` };

  op.balanceK = round1(op.balanceK - priceK);
  const id = `cx_${w.seq++}`;
  const labelMap = {
    house: cfg.customName,
    chain: cfg.scratch ? `✨ ${cfg.customLabel}` : `Cadena ${(CHAIN_LINKS.find((x) => x.id === cfg.linkType)?.name || '')} ${cfg.pendantText}`,
    ring: `Anillo ${(RING_SHAPES.find((x) => x.id === cfg.shape)?.name || '')} ${(RING_METALS.find((x) => x.id === cfg.metal)?.name || '')}`.trim(),
    car: cfg.scratch ? `✨ ${cfg.customLabel}` : `${(CAR_BODIES.find((x) => x.id === cfg.bodyType)?.name || 'Auto')} [${cfg.plate}]`,
    watch: cfg.scratch ? `✨ ${cfg.customLabel}` : `Reloj ${(WATCH_CASES.find((x) => x.id === cfg.caseMaterial)?.name || '')} "${cfg.engraving}"`,
  };
  const item = { id, kind, label: labelMap[kind], cfg, paidK: priceK, valueK: priceK, boughtWeek: career.week || 1 };
  w.customItems.unshift(item);
  w.equipped[kind] = id;
  if (kind === 'chain') {
    if (!w.equippedChains.includes(id)) w.equippedChains.push(id);
  } else if (kind === 'ring') {
    if (!w.equippedRings.includes(id)) w.equippedRings.push(id);
  }
  syncEquippedAppearance(career, kind);

  const fameGain = Math.min(10, Math.max(2, Math.round(priceK / 35)));
  nar.meters.fame = clamp((nar.meters.fame || 0) + fameGain, 0, 100);
  career.player.morale = clamp((career.player.morale || 70) + 4, 0, 100);
  logWealthEvent(career, `Diseño propio adquirido: ${item.label} (-$${priceK}k, +${fameGain} Fama).`);
  career.news.unshift({ week: career.week, text: `Estrenaste ${item.label} personalizado (-$${priceK}k).` });
  return { ok: true, item, msg: `¡${item.label} creado y equipado! (+${fameGain} Fama)` };
}

export function getEquippedCustomItem(career, kind) {
  const w = career?.wealth;
  if (!w || !w.equipped || !Array.isArray(w.customItems)) return null;
  const id = w.equipped[kind];
  if (!id) return null;
  return w.customItems.find((x) => x.id === id && x.kind === kind) || null;
}

export function syncEquippedAppearance(career, onlyKind = null) {
  if (!career?.player) return;
  const ap = (career.player.appearance ||= {});
  const w = ensureWealthState(career);
  const kinds = onlyKind ? [onlyKind] : ['watch', 'chain', 'car', 'ring'];

  for (const kind of kinds) {
    const it = w.customItems.find((x) => x.id === w.equipped[kind] && x.kind === kind) || null;
    if (kind === 'watch') {
      if (!it) {
        if (ap.customWatchCfg) {
          ap.customWatchCfg = null;
          ap.watch = 'none';
        }
        continue;
      }
      const cfg = it.cfg || {};
      const cs = WATCH_CASES.find((x) => x.id === cfg.caseMaterial) || WATCH_CASES[0];
      const presetMap = { oro: 'gold', oro_rosa: 'rosegold', acero: 'silver', titanio: 'silver', ceramica: 'sport' };
      ap.watch = cfg.bezel === 'diamantes' || cfg.shape === 'diamond_crown' ? 'diamond' : (presetMap[cfg.caseMaterial] || 'gold');
      ap.customWatchCfg = {
        id: it.id,
        label: it.label,
        shape: cfg.shape || 'redondo',
        caseMaterial: cfg.caseMaterial || 'oro',
        caseColor: cs.color,
        caseDark: cs.dark,
        dialColor: cfg.dialColor || '#0f172a',
        dialStyle: cfg.dialStyle || 'cronografo',
        strapType: cfg.strapType || 'metal',
        strapColor: cfg.strapType === 'metal' ? cs.color : (cfg.strapColor || '#1e293b'),
        bezel: cfg.bezel || 'diamantes',
        engraving: cleanText(cfg.engraving, 14) || 'CAMPEON',
        scratch: !!cfg.scratch,
        scratchDataUrl: cfg.scratch && isValidScratchUrl(cfg.scratchDataUrl) ? cfg.scratchDataUrl : '',
      };
    } else if (kind === 'chain') {
      const validIds = (w.equippedChains || []).filter((cid) => w.customItems.some((x) => x.id === cid && x.kind === 'chain'));
      w.equippedChains = validIds;
      const customChains = validIds.map((cid) => {
        const ci = w.customItems.find((x) => x.id === cid && x.kind === 'chain');
        const cfg = ci.cfg || {};
        const mat = CHAIN_MATERIALS.find((x) => x.id === cfg.material) || CHAIN_MATERIALS[0];
        return {
          id: ci.id,
          label: ci.label,
          material: cfg.material || 'oro',
          color: mat.color,
          hi: mat.hi,
          dark: mat.dark,
          linkType: cfg.linkType || 'cubana',
          thickness: Number(cfg.thickness) || 2,
          pendantType: cfg.pendantType || 'initials',
          pendantText: cleanText(cfg.pendantText, 4).toUpperCase() || 'FC',
          iced: !!cfg.iced,
          scratch: !!cfg.scratch,
          scratchDataUrl: cfg.scratch && isValidScratchUrl(cfg.scratchDataUrl) ? cfg.scratchDataUrl : '',
        };
      });
      ap.customChains = customChains;
      if (!customChains.length) {
        if (ap.customChainCfg) {
          ap.customChainCfg = null;
          if (!Array.isArray(ap.chains) || !ap.chains.length) ap.chain = 'none';
        }
        w.equipped.chain = null;
        continue;
      }
      const primary = customChains[0];
      w.equipped.chain = primary.id;
      const presetMap = { oro: primary.linkType === 'cubana' ? 'cuban_gold' : 'gold_chain', oro_rosa: 'rosegold_chain', oro_blanco: 'silver_chain', platino: 'silver_chain', diamante: 'diamond_chain' };
      ap.chain = primary.iced ? 'diamond_chain' : (presetMap[primary.material] || 'gold_chain');
      ap.customChainCfg = primary;
    } else if (kind === 'ring') {
      const validIds = (w.equippedRings || []).filter((rid) => w.customItems.some((x) => x.id === rid && x.kind === 'ring'));
      w.equippedRings = validIds;
      const customRings = validIds.map((rid) => {
        const ri = w.customItems.find((x) => x.id === rid && x.kind === 'ring');
        const cfg = ri.cfg || {};
        const mt = RING_METALS.find((x) => x.id === cfg.metal) || RING_METALS[0];
        const gm = RING_GEMS.find((x) => x.id === cfg.gem) || RING_GEMS[0];
        return {
          id: ri.id,
          label: ri.label,
          metal: cfg.metal || 'plata',
          metalColor: mt.color,
          metalHi: mt.hi,
          metalDark: mt.dark,
          shape: cfg.shape || 'gothic_cross',
          gem: cfg.gem || 'diamond',
          gemColor: gm.color,
          gemHi: gm.hi,
          bandWidth: Number(cfg.bandWidth) || 2,
          finger: cfg.finger || 'ring',
          hand: cfg.hand === 'right' ? 'right' : 'left',
          engraving: cleanText(cfg.engraving, 12).toUpperCase() || 'VIP',
        };
      });
      ap.customRings = customRings;
      ap.customRingCfg = customRings[0] || null;
      w.equipped.ring = customRings[0]?.id || null;
    } else if (kind === 'car') {
      if (!it) {
        ap.customCarCfg = null;
        continue;
      }
      const cfg = it.cfg || {};
      ap.customCarCfg = {
        id: it.id,
        label: it.label,
        bodyType: cfg.bodyType || 'supercar',
        paintColor: cfg.paintColor || '#dc2626',
        finish: cfg.finish || 'metalico',
        rims: cfg.rims || 'dorada',
        spoiler: !!cfg.spoiler,
        interiorColor: cfg.interiorColor || '#0f172a',
        plate: cleanText(cfg.plate, 9).toUpperCase() || 'PRO-10',
        scratch: !!cfg.scratch,
        scratchDataUrl: cfg.scratch && isValidScratchUrl(cfg.scratchDataUrl) ? cfg.scratchDataUrl : '',
      };
    }
  }
}

export function equipCustomItem(career, itemId) {
  const w = ensureWealthState(career);
  const it = w.customItems.find((x) => x.id === itemId);
  if (!it) return { ok: false, msg: 'Artículo no encontrado.' };
  if (it.kind === 'chain') {
    if (!w.equippedChains.includes(it.id)) w.equippedChains.push(it.id);
    w.equipped.chain = it.id;
  } else if (it.kind === 'ring') {
    if (!w.equippedRings.includes(it.id)) w.equippedRings.push(it.id);
    w.equipped.ring = it.id;
  } else {
    w.equipped[it.kind] = it.id;
  }
  syncEquippedAppearance(career, it.kind);
  return { ok: true, item: it, msg: `${it.label} equipado y visible en tu jugador.` };
}

export function unequipCustomItem(career, itemId) {
  const w = ensureWealthState(career);
  const it = w.customItems.find((x) => x.id === itemId);
  if (!it) return { ok: false, msg: 'Artículo no encontrado.' };
  if (it.kind === 'chain') {
    w.equippedChains = w.equippedChains.filter((id) => id !== itemId);
    w.equipped.chain = w.equippedChains[0] || null;
  } else if (it.kind === 'ring') {
    w.equippedRings = w.equippedRings.filter((id) => id !== itemId);
    w.equipped.ring = w.equippedRings[0] || null;
  } else if (w.equipped[it.kind] === itemId) {
    w.equipped[it.kind] = null;
  }
  syncEquippedAppearance(career, it.kind);
  return { ok: true, item: it, msg: `${it.label} quitado.` };
}

export function sellCustomItem(career, itemId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const idx = w.customItems.findIndex((x) => x.id === itemId);
  if (idx < 0) return { ok: false, msg: 'Artículo no encontrado.' };
  const it = w.customItems[idx];
  const saleK = round1(it.valueK * (it.kind === 'house' ? 0.96 : 0.78));
  op.balanceK = round1(op.balanceK + saleK);
  w.customItems.splice(idx, 1);
  if (it.kind === 'chain') {
    w.equippedChains = w.equippedChains.filter((id) => id !== it.id);
    w.equipped.chain = w.equippedChains[0] || null;
    syncEquippedAppearance(career, 'chain');
  } else if (it.kind === 'ring') {
    w.equippedRings = w.equippedRings.filter((id) => id !== it.id);
    w.equipped.ring = w.equippedRings[0] || null;
    syncEquippedAppearance(career, 'ring');
  } else if (w.equipped[it.kind] === it.id) {
    const next = w.customItems.find((x) => x.kind === it.kind);
    w.equipped[it.kind] = next ? next.id : null;
    syncEquippedAppearance(career, it.kind);
  }
  logWealthEvent(career, `Vendiste ${it.label} por $${saleK}k.`);
  return { ok: true, msg: `Vendiste ${it.label} (+$${saleK}k).` };
}

// ---------- Bolsa de Acciones ----------

export function buyStock(career, sym, shares = 1) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const meta = STOCK_CATALOG.find((s) => s.sym === sym);
  const mkt = w.stockMarket[sym];
  const qty = Math.max(1, Math.floor(Number(shares) || 1));
  if (!meta || !mkt) return { ok: false, msg: 'Acción inválida.' };
  const costK = round1(mkt.price * qty);
  if (op.balanceK < costK) return { ok: false, msg: `Necesitas $${costK}k para ${qty} acc. de ${sym}.` };
  op.balanceK = round1(op.balanceK - costK);
  const pos = w.stocks[sym] || { shares: 0, avgPrice: 0 };
  const totalCost = pos.shares * pos.avgPrice + costK;
  pos.shares += qty;
  pos.avgPrice = round2(totalCost / pos.shares);
  w.stocks[sym] = pos;
  logWealthEvent(career, `Bolsa: compraste ${qty} ${sym} a $${mkt.price.toFixed(2)}k (-$${costK}k).`);
  return { ok: true, msg: `Compraste ${qty} acción(es) de ${sym} (-$${costK}k).` };
}

export function sellStock(career, sym, shares = 1) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const pos = w.stocks[sym];
  const mkt = w.stockMarket[sym];
  if (!pos || pos.shares <= 0 || !mkt) return { ok: false, msg: `No tienes acciones de ${sym}.` };
  const qty = Math.min(pos.shares, Math.max(1, Math.floor(Number(shares) || 1)));
  const procK = round1(mkt.price * qty);
  const pnlK = round1((mkt.price - pos.avgPrice) * qty);
  op.balanceK = round1(op.balanceK + procK);
  pos.shares -= qty;
  if (pos.shares <= 0) delete w.stocks[sym];
  logWealthEvent(career, `Bolsa: vendiste ${qty} ${sym} (+$${procK}k, G/P ${pnlK >= 0 ? '+' : ''}$${pnlK}k).`);
  return { ok: true, msg: `Vendiste ${qty} ${sym} (+$${procK}k, ${pnlK >= 0 ? '+' : ''}$${pnlK}k).` };
}

// ---------- Criptomonedas ----------

export function buyCrypto(career, sym, units = 1) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const meta = CRYPTO_CATALOG.find((c) => c.sym === sym);
  const mkt = w.cryptoMarket[sym];
  const qty = Math.max(0.5, Number(units) || 1);
  if (!meta || !mkt) return { ok: false, msg: 'Cripto inválida.' };
  const costK = round1(mkt.price * qty);
  if (op.balanceK < costK) return { ok: false, msg: `Necesitas $${costK}k para ${qty} ${sym}.` };
  op.balanceK = round1(op.balanceK - costK);
  const pos = w.crypto[sym] || { units: 0, avgPrice: 0 };
  const totalCost = pos.units * pos.avgPrice + costK;
  pos.units = round2(pos.units + qty);
  pos.avgPrice = round2(totalCost / pos.units);
  w.crypto[sym] = pos;
  logWealthEvent(career, `Cripto: compraste ${qty} ${sym} (-$${costK}k).`);
  return { ok: true, msg: `Compraste ${qty} ${sym} (-$${costK}k).` };
}

export function sellCrypto(career, sym, units = 1) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const pos = w.crypto[sym];
  const mkt = w.cryptoMarket[sym];
  if (!pos || pos.units <= 0 || !mkt) return { ok: false, msg: `No posees ${sym}.` };
  const qty = Math.min(pos.units, Math.max(0.5, Number(units) || 1));
  const procK = round1(mkt.price * qty);
  op.balanceK = round1(op.balanceK + procK);
  pos.units = round2(pos.units - qty);
  if (pos.units <= 0.01) delete w.crypto[sym];
  logWealthEvent(career, `Cripto: vendiste ${qty} ${sym} (+$${procK}k).`);
  return { ok: true, msg: `Vendiste ${qty} ${sym} (+$${procK}k).` };
}

// ---------- Bienes Raíces para Arrendar ----------

export function getPropertyOccupancy(prop) {
  const mult = Number(prop.rentMult) || 1;
  const base = Number(prop.occBase) || 0.88;
  const lvlBoost = ((prop.level || 1) - 1) * 0.03;
  // Subir el alquiler reduce la ocupación; bajarlo garantiza ocupación plena
  const penalty = mult > 1 ? (mult - 1) * 0.72 : (mult - 1) * 0.35;
  return clamp(base + lvlBoost - penalty, 0.25, 1);
}

export function buyProperty(career, typeId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const tpl = PROPERTY_CATALOG.find((x) => x.id === typeId);
  if (!tpl) return { ok: false, msg: 'Inmueble no encontrado.' };
  if (op.balanceK < tpl.costK) return { ok: false, msg: `Necesitas $${tpl.costK}k (puedes pedir un préstamo en Banca).` };
  op.balanceK = round1(op.balanceK - tpl.costK);
  const prop = {
    id: `pr_${w.seq++}`,
    typeId: tpl.id,
    name: `${tpl.name} #${w.properties.length + 1}`,
    city: tpl.city,
    icon: tpl.icon,
    level: 1,
    valueK: tpl.costK,
    baseRentK: tpl.baseRentK,
    maintK: tpl.maintK,
    occBase: tpl.occBase,
    rentMult: 1.0,
    totalCollectedK: 0,
  };
  w.properties.unshift(prop);
  logWealthEvent(career, `Inmobiliaria: compraste ${prop.name} en ${prop.city} (-$${tpl.costK}k).`);
  career.news.unshift({ week: career.week, text: `Compraste ${prop.name} para arrendar (-$${tpl.costK}k).` });
  return { ok: true, prop, msg: `¡${prop.name} comprado! Alquiler base $${tpl.baseRentK}k/sem.` };
}

export function setPropertyRent(career, propId, mult) {
  const w = ensureWealthState(career);
  const prop = w.properties.find((x) => x.id === propId);
  if (!prop) return { ok: false, msg: 'Propiedad no encontrada.' };
  prop.rentMult = round2(clamp(Number(mult) || 1, 0.7, 1.5));
  const occ = Math.round(getPropertyOccupancy(prop) * 100);
  const rent = round1(prop.baseRentK * prop.rentMult);
  return { ok: true, msg: `${prop.name}: alquiler fijado en $${rent}k/sem (ocupación est. ${occ}%).` };
}

export function upgradeProperty(career, propId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const prop = w.properties.find((x) => x.id === propId);
  if (!prop) return { ok: false, msg: 'Propiedad no encontrada.' };
  if (prop.level >= 5) return { ok: false, msg: 'Esta propiedad ya está renovada al máximo (Nv. 5).' };
  const costK = round1(prop.valueK * 0.22);
  if (op.balanceK < costK) return { ok: false, msg: `Renovación requiere $${costK}k.` };
  op.balanceK = round1(op.balanceK - costK);
  prop.level += 1;
  prop.valueK = round1(prop.valueK * 1.18);
  prop.baseRentK = round1(prop.baseRentK * 1.24);
  logWealthEvent(career, `Renovaste ${prop.name} a Nv.${prop.level} (-$${costK}k).`);
  return { ok: true, msg: `${prop.name} renovado a Nv.${prop.level}! Nuevo alquiler $${round1(prop.baseRentK * prop.rentMult)}k/sem.` };
}

export function sellProperty(career, propId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const idx = w.properties.findIndex((x) => x.id === propId);
  if (idx < 0) return { ok: false, msg: 'Propiedad no encontrada.' };
  const prop = w.properties[idx];
  const saleK = round1(prop.valueK * 0.96);
  op.balanceK = round1(op.balanceK + saleK);
  w.properties.splice(idx, 1);
  logWealthEvent(career, `Vendiste ${prop.name} por $${saleK}k.`);
  return { ok: true, msg: `Vendiste ${prop.name} (+$${saleK}k).` };
}

// ---------- Bonos y Préstamos Bancarios (#4 & #20) ----------

export function depositBond(career, amountK) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const amt = round1(Math.max(10, Number(amountK) || 0));
  if (op.balanceK < amt) return { ok: false, msg: `Saldo insuficiente ($${amt}k requeridos).` };
  op.balanceK = round1(op.balanceK - amt);
  w.bondsK = round1(w.bondsK + amt);
  logWealthEvent(career, `Plazo fijo: depositaste $${amt}k (rinde +1.6% semanal).`);
  return { ok: true, msg: `Depositaste $${amt}k en bonos seguros.` };
}

export function withdrawBond(career, amountK) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  if (w.bondsK <= 0) return { ok: false, msg: 'No tienes capital en bonos.' };
  const amt = round1(Math.min(w.bondsK, Math.max(10, Number(amountK) || w.bondsK)));
  w.bondsK = round1(w.bondsK - amt);
  op.balanceK = round1(op.balanceK + amt);
  return { ok: true, msg: `Retiraste $${amt}k de tus bonos.` };
}

export function takeLoan(career, amountK) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const amt = round1(Math.max(25, Number(amountK) || 50));
  const summary = getWealthSummary(career);
  const maxCredit = Math.max(150, round1(summary.grossAssetsK * 0.65 + (career.player?.ovr || 65) * 4));
  if (w.loanK + amt > maxCredit) return { ok: false, msg: `Límite de crédito excedido (máx $${maxCredit}k).` };
  w.loanK = round1(w.loanK + amt);
  op.balanceK = round1(op.balanceK + amt);
  logWealthEvent(career, `Préstamo bancario aprobado: +$${amt}k (interés ${w.loanRatePct}%/sem).`);
  return { ok: true, msg: `Préstamo de $${amt}k acreditado. Deuda total: $${w.loanK}k.` };
}

export function repayLoan(career, amountK) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  if (w.loanK <= 0) return { ok: false, msg: 'No tienes deudas pendientes.' };
  const amt = round1(Math.min(w.loanK, op.balanceK, Math.max(10, Number(amountK) || w.loanK)));
  if (amt <= 0) return { ok: false, msg: 'Saldo insuficiente para amortizar.' };
  op.balanceK = round1(op.balanceK - amt);
  w.loanK = round1(w.loanK - amt);
  logWealthEvent(career, `Amortizaste $${amt}k de préstamo (resta $${w.loanK}k).`);
  return { ok: true, msg: `Pagaste $${amt}k de tu deuda. Resta: $${w.loanK}k.` };
}

// ---------- Jet, Yate, Arte, Coleccionables, Mascotas (#1, #2, #5, #16, #17) ----------

export function buyJet(career, modelId, tailName = '', liveryColor = '#f8fafc') {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const m = JET_MODELS.find((x) => x.id === modelId);
  if (!m) return { ok: false, msg: 'Modelo de jet inválido.' };
  if (op.balanceK < m.costK) return { ok: false, msg: `Necesitas $${m.costK}k para ${m.name}.` };
  op.balanceK = round1(op.balanceK - m.costK);
  const cleanName = cleanText(tailName, 14) || `${career.player?.short || 'PRO'}-JET`;
  w.jet = { modelId: m.id, name: m.name, tailName: cleanName, color: liveryColor || '#f8fafc', valueK: m.costK, upkeepK: m.upkeepK, fitness: m.fitness };
  nar.meters.fame = clamp((nar.meters.fame || 0) + m.fame, 0, 100);
  logWealthEvent(career, `Compraste jet privado ${m.name} "${cleanName}" (-$${m.costK}k).`);
  return { ok: true, msg: `¡${m.name} "${cleanName}" listo en pista! (+${m.fame} Fama)` };
}

export function buyYacht(career, modelId, yachtName = '', hullColor = '#0f172a') {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const m = YACHT_MODELS.find((x) => x.id === modelId);
  if (!m) return { ok: false, msg: 'Modelo de yate inválido.' };
  if (op.balanceK < m.costK) return { ok: false, msg: `Necesitas $${m.costK}k para ${m.name}.` };
  op.balanceK = round1(op.balanceK - m.costK);
  const cleanName = cleanText(yachtName, 16) || `Don ${career.player?.short || '10'}`;
  w.yacht = { modelId: m.id, name: m.name, customName: cleanName, color: hullColor || '#0f172a', valueK: m.costK, upkeepK: m.upkeepK, morale: m.morale };
  nar.meters.fame = clamp((nar.meters.fame || 0) + m.fame, 0, 100);
  logWealthEvent(career, `Compraste ${m.name} "${cleanName}" (-$${m.costK}k).`);
  return { ok: true, msg: `¡${m.name} "${cleanName}" zarpando! (+${m.fame} Fama)` };
}

export function buyArt(career, artId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const a = ART_CATALOG.find((x) => x.id === artId);
  if (!a) return { ok: false, msg: 'Obra inválida.' };
  if (w.artOwned.some((x) => x.artId === artId)) return { ok: false, msg: 'Ya posees esta obra.' };
  if (op.balanceK < a.costK) return { ok: false, msg: `Necesitas $${a.costK}k.` };
  op.balanceK = round1(op.balanceK - a.costK);
  w.artOwned.push({ id: `art_${w.seq++}`, artId: a.id, name: a.name, artist: a.artist, paidK: a.costK, valueK: a.costK, apprMin: a.apprMin, apprMax: a.apprMax });
  nar.meters.fame = clamp((nar.meters.fame || 0) + a.fame, 0, 100);
  logWealthEvent(career, `Subasta de arte: adquiriste "${a.name}" (-$${a.costK}k).`);
  return { ok: true, msg: `¡"${a.name}" se suma a tu galería!` };
}

export function sellArt(career, id) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const idx = w.artOwned.findIndex((x) => x.id === id);
  if (idx < 0) return { ok: false, msg: 'Obra no encontrada.' };
  const a = w.artOwned.splice(idx, 1)[0];
  op.balanceK = round1(op.balanceK + a.valueK);
  return { ok: true, msg: `Subastaste "${a.name}" (+$${a.valueK}k).` };
}

export function buyCollectible(career, colId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const c = COLLECTIBLE_CATALOG.find((x) => x.id === colId);
  if (!c) return { ok: false, msg: 'Coleccionable inválido.' };
  if (w.collectiblesOwned.some((x) => x.colId === colId)) return { ok: false, msg: 'Ya está en tu colección.' };
  if (op.balanceK < c.costK) return { ok: false, msg: `Necesitas $${c.costK}k.` };
  op.balanceK = round1(op.balanceK - c.costK);
  w.collectiblesOwned.push({ id: `col_${w.seq++}`, colId: c.id, name: c.name, paidK: c.costK, valueK: c.costK, apprMin: c.apprMin, apprMax: c.apprMax });
  nar.meters.fame = clamp((nar.meters.fame || 0) + c.fame, 0, 100);
  logWealthEvent(career, `Colección: adquiriste ${c.name} (-$${c.costK}k).`);
  return { ok: true, msg: `¡${c.name} añadido a tu vitrina!` };
}

export function sellCollectible(career, id) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const idx = w.collectiblesOwned.findIndex((x) => x.id === id);
  if (idx < 0) return { ok: false, msg: 'Artículo no encontrado.' };
  const c = w.collectiblesOwned.splice(idx, 1)[0];
  op.balanceK = round1(op.balanceK + c.valueK);
  return { ok: true, msg: `Vendiste ${c.name} (+$${c.valueK}k).` };
}

export function buyPet(career, petId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const p = PET_CATALOG.find((x) => x.id === petId);
  if (!p) return { ok: false, msg: 'Opción inválida.' };
  if (op.balanceK < p.costK) return { ok: false, msg: `Necesitas $${p.costK}k.` };
  op.balanceK = round1(op.balanceK - p.costK);
  w.pets.push({ id: `pet_${w.seq++}`, petId: p.id, name: p.name, kind: p.kind, icon: p.icon, valueK: p.costK, upkeepK: p.upkeepK, morale: p.morale, prizeK: p.prizeK });
  nar.meters.fame = clamp((nar.meters.fame || 0) + p.fame, 0, 100);
  career.player.morale = clamp((career.player.morale || 70) + p.morale * 2, 0, 100);
  logWealthEvent(career, `Sumaste a tu familia/cuadra: ${p.name} (-$${p.costK}k).`);
  return { ok: true, msg: `¡${p.name} ya está contigo!` };
}

// ---------- Negocios, Marca Personal, E-Sports, Fundación, Patrocinios VIP (#6-#10) ----------

export function buyBusiness(career, bizId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const b = BUSINESS_CATALOG.find((x) => x.id === bizId);
  if (!b) return { ok: false, msg: 'Negocio inválido.' };
  if (op.balanceK < b.costK) return { ok: false, msg: `Necesitas $${b.costK}k para abrir ${b.name}.` };
  op.balanceK = round1(op.balanceK - b.costK);
  const inst = { id: `bz_${w.seq++}`, bizId: b.id, name: b.name, icon: b.icon, level: 1, maxLvl: b.maxLvl, valueK: b.costK, weeklyK: b.weeklyK };
  w.businesses.push(inst);
  logWealthEvent(career, `Abriste negocio: ${b.name} (+$${b.weeklyK}k/sem).`);
  return { ok: true, msg: `¡${b.name} inaugurado! Genera $${b.weeklyK}k/sem.` };
}

export function upgradeBusiness(career, id) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const b = w.businesses.find((x) => x.id === id);
  if (!b) return { ok: false, msg: 'Negocio no encontrado.' };
  if (b.level >= b.maxLvl) return { ok: false, msg: 'Negocio al nivel máximo.' };
  const costK = round1(b.valueK * 0.45);
  if (op.balanceK < costK) return { ok: false, msg: `Expansión requiere $${costK}k.` };
  op.balanceK = round1(op.balanceK - costK);
  b.level += 1;
  b.valueK = round1(b.valueK * 1.35);
  b.weeklyK = round1(b.weeklyK * 1.4);
  return { ok: true, msg: `${b.name} ampliado a Nv.${b.level} (+$${b.weeklyK}k/sem).` };
}

export function sellBusiness(career, id) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const idx = w.businesses.findIndex((x) => x.id === id);
  if (idx < 0) return { ok: false, msg: 'Negocio no encontrado.' };
  const b = w.businesses.splice(idx, 1)[0];
  const saleK = round1(b.valueK * 0.85);
  op.balanceK = round1(op.balanceK + saleK);
  return { ok: true, msg: `Vendiste ${b.name} (+$${saleK}k).` };
}

export function savePersonalBrand(career, name, color = '#eab308', accent = '#0f172a', emblem = 'crown') {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const clean = cleanText(name, 16) || `${career.player?.short || 'PRO'}10`;
  if (!w.personalBrand.active) {
    const launchK = 90;
    if (op.balanceK < launchK) return { ok: false, msg: `Lanzar tu marca personal cuesta $${launchK}k.` };
    op.balanceK = round1(op.balanceK - launchK);
    w.personalBrand = { active: true, name: clean, color, accent, emblem, level: 1, totalRoyaltiesK: 0 };
    nar.meters.fame = clamp((nar.meters.fame || 0) + 8, 0, 100);
    logWealthEvent(career, `Lanzaste tu marca "${clean}" (-$${launchK}k, +8 Fama).`);
    return { ok: true, msg: `¡Marca "${clean}" lanzada! Recibirás regalías semanales.` };
  }
  w.personalBrand.name = clean;
  w.personalBrand.color = color;
  w.personalBrand.accent = accent;
  w.personalBrand.emblem = emblem;
  return { ok: true, msg: `Identidad de marca "${clean}" actualizada.` };
}

export function upgradePersonalBrand(career) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  if (!w.personalBrand.active) return { ok: false, msg: 'Primero lanza tu marca personal.' };
  if (w.personalBrand.level >= 5) return { ok: false, msg: 'Tu marca ya es un gigante mundial.' };
  const costK = round1(80 * w.personalBrand.level);
  if (op.balanceK < costK) return { ok: false, msg: `Necesitas $${costK}k para expandir.` };
  op.balanceK = round1(op.balanceK - costK);
  w.personalBrand.level += 1;
  return { ok: true, msg: `¡"${w.personalBrand.name}" subió a Nv.${w.personalBrand.level}!` };
}

export function signVipSponsor(career, dealId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const d = VIP_DEALS.find((x) => x.id === dealId);
  if (!d) return { ok: false, msg: 'Acuerdo inválido.' };
  if (w.vipSponsors.includes(dealId)) return { ok: false, msg: 'Acuerdo VIP ya firmado.' };
  if ((nar.meters.fame || 0) < d.minFame) return { ok: false, msg: `Necesitas ${d.minFame} de Fama.` };
  w.vipSponsors.push(dealId);
  op.balanceK = round1(op.balanceK + d.bonusK);
  nar.meters.fame = clamp((nar.meters.fame || 0) + 3, 0, 100);
  logWealthEvent(career, `Patrocinio VIP: ${d.brand} (+$${d.bonusK}k prima, +$${d.weeklyK}k/sem).`);
  return { ok: true, msg: `¡Firmaste con ${d.brand}! +$${d.bonusK}k prima.` };
}

export function investEsports(career, teamName = '') {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  if (!w.esports.owned) {
    const costK = 85;
    if (op.balanceK < costK) return { ok: false, msg: `Fundar equipo e-sports cuesta $${costK}k.` };
    op.balanceK = round1(op.balanceK - costK);
    w.esports = { owned: true, level: 1, name: cleanText(teamName, 16) || `${career.player?.short || 'PRO'} Gaming`, totalPrizeK: 0 };
    logWealthEvent(career, `Fundaste tu equipo e-sports "${w.esports.name}" (-$${costK}k).`);
    return { ok: true, msg: `¡Equipo "${w.esports.name}" inscrito en torneos!` };
  }
  if (w.esports.level >= 5) return { ok: false, msg: 'Equipo e-sports al máximo nivel.' };
  const upK = round1(55 * w.esports.level);
  if (op.balanceK < upK) return { ok: false, msg: `Mejorar roster cuesta $${upK}k.` };
  op.balanceK = round1(op.balanceK - upK);
  w.esports.level += 1;
  return { ok: true, msg: `¡"${w.esports.name}" subió a Nv.${w.esports.level}! Mayores premios.` };
}

export function donateFoundation(career, tierId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const t = FOUNDATION_TIERS.find((x) => x.id === tierId);
  if (!t) return { ok: false, msg: 'Programa inválido.' };
  if (op.balanceK < t.costK) return { ok: false, msg: `Necesitas $${t.costK}k.` };
  op.balanceK = round1(op.balanceK - t.costK);
  w.foundation.totalDonatedK = round1(w.foundation.totalDonatedK + t.costK);
  w.foundation.karma = clamp((w.foundation.karma || 0) + t.karma, 0, 100);
  if (t.id === 'f_acad') w.foundation.academies = (w.foundation.academies || 0) + 1;
  nar.meters.fame = clamp((nar.meters.fame || 0) + t.fame, 0, 100);
  career.player.morale = clamp((career.player.morale || 70) + t.morale, 0, 100);
  if (career.ecosystem) {
    career.ecosystem.followers = (career.ecosystem.followers || 12000) + t.followers;
    career.ecosystem.socialSentiment = clamp((career.ecosystem.socialSentiment || 0) + 8, -100, 100);
  }
  logWealthEvent(career, `Fundación: ${t.name} (-$${t.costK}k, +${t.karma} Karma, +${t.fame} Fama).`);
  return { ok: true, msg: `¡Gracias por apoyar "${t.name}"! (+${t.karma} Karma, +${t.fame} Fama)` };
}

// ---------- Staff de Élite, Vacaciones y Seguro (#11-#15, #18, #19) ----------

export function toggleStaff(career, staffId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const s = STAFF_CATALOG.find((x) => x.id === staffId);
  if (!s) return { ok: false, msg: 'Profesional inválido.' };
  const idx = w.staff.indexOf(staffId);
  if (idx >= 0) {
    w.staff.splice(idx, 1);
    return { ok: true, msg: `Despediste a tu ${s.name}.` };
  }
  if (op.balanceK < s.hireK) return { ok: false, msg: `Contratar requiere $${s.hireK}k.` };
  op.balanceK = round1(op.balanceK - s.hireK);
  w.staff.push(staffId);
  logWealthEvent(career, `Contrataste a: ${s.name} (-$${s.hireK}k, $${s.weeklyK}k/sem).`);
  return { ok: true, msg: `¡${s.name} contratado! Beneficios activos.` };
}

export function takeVacation(career, vacId) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const v = VACATION_CATALOG.find((x) => x.id === vacId);
  if (!v) return { ok: false, msg: 'Destino inválido.' };
  if (op.balanceK < v.costK) return { ok: false, msg: `Necesitas $${v.costK}k.` };
  op.balanceK = round1(op.balanceK - v.costK);
  w.vacationsTaken = (w.vacationsTaken || 0) + 1;
  career.player.fitness = clamp((career.player.fitness || 75) + v.fitness, 15, 100);
  career.player.morale = clamp((career.player.morale || 70) + v.morale, 15, 100);
  nar.meters.fame = clamp((nar.meters.fame || 0) + v.fame, 0, 100);
  if (career.ecosystem) career.ecosystem.followers = (career.ecosystem.followers || 12000) + v.followers;
  logWealthEvent(career, `Viaje VIP a ${v.name} (+${v.fitness} energía, +${v.morale} moral).`);
  return { ok: true, msg: `¡Escapada a ${v.name}! Energía y moral recargadas.` };
}

export function toggleInsurance(career) {
  const w = ensureWealthState(career);
  w.insurance = !w.insurance;
  return {
    ok: true,
    msg: w.insurance
      ? 'Seguro Patrimonial Total activado ($2.5k/sem). Bienes protegidos.'
      : 'Seguro Patrimonial desactivado.',
  };
}

// ---------- Bonos de Rendimiento & Resumen Patrimonial ----------

export function getWealthTrainingBonuses(career) {
  const w = ensureWealthState(career);
  let fitnessPerWeek = 0;
  let moralePerWeek = 0;
  let xpBonusPct = 0;
  let injuryRecoveryBonus = 0;

  if (w.staff.includes('chef')) { fitnessPerWeek += 4; moralePerWeek += 2; }
  if (w.staff.includes('physio')) { xpBonusPct += 10; injuryRecoveryBonus += 1; }
  if (w.jet) fitnessPerWeek += w.jet.fitness || 2;
  if (w.yacht) moralePerWeek += w.yacht.morale || 2;
  for (const pet of w.pets) moralePerWeek += pet.morale || 1;
  for (const item of w.customItems) {
    if (item.kind !== 'house') continue;
    for (const amId of (item.cfg?.amenities || [])) {
      const am = HOUSE_AMENITIES.find((a) => a.id === amId);
      if (!am) continue;
      fitnessPerWeek += am.fitness || 0;
      moralePerWeek += am.morale || 0;
      xpBonusPct += am.xp || 0;
    }
  }
  return { fitnessPerWeek, moralePerWeek, xpBonusPct, injuryRecoveryBonus };
}

export function getWealthSummary(career) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const cashK = round1(op.balanceK);
  const stocksK = round1(Object.entries(w.stocks).reduce((acc, [sym, pos]) => {
    const px = w.stockMarket[sym]?.price || 0;
    return acc + pos.shares * px;
  }, 0));
  const cryptoK = round1(Object.entries(w.crypto).reduce((acc, [sym, pos]) => {
    const px = w.cryptoMarket[sym]?.price || 0;
    return acc + pos.units * px;
  }, 0));
  const bondsK = round1(w.bondsK);
  const propertiesK = round1(w.properties.reduce((acc, pr) => acc + (pr.valueK || 0), 0));
  const businessesK = round1(w.businesses.reduce((acc, b) => acc + (b.valueK || 0), 0));
  const customK = round1(w.customItems.reduce((acc, c) => acc + (c.valueK || 0), 0));
  const artColK = round1(
    w.artOwned.reduce((a, x) => a + x.valueK, 0) +
    w.collectiblesOwned.reduce((a, x) => a + x.valueK, 0) +
    w.pets.reduce((a, x) => a + x.valueK, 0)
  );
  const fleetK = round1((w.jet?.valueK || 0) + (w.yacht?.valueK || 0));
  const grossAssetsK = round1(cashK + stocksK + cryptoK + bondsK + propertiesK + businessesK + customK + artColK + fleetK);
  const debtK = round1(w.loanK || 0);
  const netWorthK = round1(grossAssetsK - debtK);

  const weeklyRentEstK = round1(w.properties.reduce((acc, pr) => {
    const occ = getPropertyOccupancy(pr);
    return acc + pr.baseRentK * pr.rentMult * occ - pr.maintK;
  }, 0));
  const weeklyBizK = round1(w.businesses.reduce((acc, b) => acc + b.weeklyK, 0));
  const weeklyVipK = round1(w.vipSponsors.reduce((acc, id) => acc + (VIP_DEALS.find((d) => d.id === id)?.weeklyK || 0), 0));
  const weeklyBrandEstK = w.personalBrand?.active
    ? round1((w.personalBrand.level * 2.2 + (career.narrative?.meters?.fame || 20) * 0.08) * (w.staff.includes('lawyer') ? 1.25 : 1))
    : 0;
  const weeklyBondK = round1(w.bondsK * 0.016);
  const weeklyPassiveK = round1(weeklyRentEstK + weeklyBizK + weeklyVipK + weeklyBrandEstK + weeklyBondK);

  const staffCostK = round1(w.staff.reduce((acc, id) => acc + (STAFF_CATALOG.find((s) => s.id === id)?.weeklyK || 0), 0));
  const upkeepK = round1(
    staffCostK +
    (w.jet?.upkeepK || 0) +
    (w.yacht?.upkeepK || 0) +
    w.pets.reduce((acc, p) => acc + (p.upkeepK || 0), 0) +
    (w.insurance ? 2.5 : 0) +
    (w.loanK > 0 ? Math.max(0.5, w.loanK * (w.loanRatePct / 100)) : 0)
  );

  let rank = TYCOON_RANKS[0];
  for (const r of TYCOON_RANKS) {
    if (netWorthK >= r.min) rank = r;
  }
  return {
    cashK, stocksK, cryptoK, bondsK, propertiesK, businessesK,
    customK, artColK, fleetK, grossAssetsK, debtK, netWorthK,
    weeklyPassiveK, upkeepK, weeklyRentEstK, weeklyBizK, weeklyBrandEstK,
    rank,
  };
}

// ---------- Ciclo Económico Semanal ----------

export function tickWealthWeek(career, perf = null) {
  const op = ensureOffPitchBalance(career);
  const w = ensureWealthState(career);
  const nar = ensureNarrativeState(career);
  const fame = nar.meters?.fame || 20;
  const notes = [];

  // 1) Fluctuación Bolsa + Dividendos
  let divIncome = 0;
  const advMul = w.staff.includes('advisor') ? 1.25 : 1.0;
  for (const s of STOCK_CATALOG) {
    const mkt = w.stockMarket[s.sym];
    const shock = (Math.random() - 0.48) * 2 * s.vol;
    mkt.price = Math.max(2.5, round2(mkt.price * (1 + shock)));
    mkt.history.push(mkt.price);
    if (mkt.history.length > 20) mkt.history.shift();
    const pos = w.stocks[s.sym];
    if (pos && pos.shares > 0) {
      divIncome += pos.shares * mkt.price * (s.divPct / 100) * advMul;
    }
  }
  divIncome = round1(divIncome);
  w.dividendsTotalK = round1((w.dividendsTotalK || 0) + divIncome);

  // 2) Fluctuación Cripto (alta volatilidad)
  for (const c of CRYPTO_CATALOG) {
    const mkt = w.cryptoMarket[c.sym];
    const shock = (Math.random() - 0.49) * 2 * c.vol;
    mkt.price = Math.max(0.25, round2(mkt.price * (1 + shock)));
    mkt.history.push(mkt.price);
    if (mkt.history.length > 20) mkt.history.shift();
  }

  // 3) Alquileres de viviendas & mantenimiento
  let rentNet = 0;
  for (const pr of w.properties) {
    const occ = getPropertyOccupancy(pr);
    const gross = pr.baseRentK * pr.rentMult * occ * (0.94 + Math.random() * 0.12);
    const net = round1(gross - pr.maintK);
    rentNet += net;
    pr.totalCollectedK = round1((pr.totalCollectedK || 0) + Math.max(0, net));
    pr.valueK = round1(pr.valueK * (1 + 0.004 + Math.random() * 0.006));
  }
  rentNet = round1(rentNet);
  w.rentCollectedTotalK = round1((w.rentCollectedTotalK || 0) + Math.max(0, rentNet));

  // 4) Interés compuesto en bonos / plazos fijos
  let bondGain = 0;
  if (w.bondsK > 0) {
    bondGain = round1(w.bondsK * 0.016 * advMul);
    w.bondsK = round1(w.bondsK + bondGain);
    w.bondInterestEarnedK = round1((w.bondInterestEarnedK || 0) + bondGain);
  }

  // 5) Negocios, Patrocinios VIP, Marca Personal, E-Sports & Premios hípicos
  const bizIn = round1(w.businesses.reduce((a, b) => a + b.weeklyK * (0.9 + Math.random() * 0.2), 0));
  const vipIn = round1(w.vipSponsors.reduce((a, id) => a + (VIP_DEALS.find((d) => d.id === id)?.weeklyK || 0), 0));
  let brandIn = 0;
  if (w.personalBrand?.active) {
    const goalsBonus = (perf?.goals || 0) * 1.4;
    brandIn = round1((w.personalBrand.level * 2.2 + fame * 0.08 + goalsBonus) * (w.staff.includes('lawyer') ? 1.25 : 1));
    w.personalBrand.totalRoyaltiesK = round1((w.personalBrand.totalRoyaltiesK || 0) + brandIn);
  }
  let esportsIn = 0;
  if (w.esports?.owned && Math.random() < 0.45) {
    esportsIn = round1((4 + Math.random() * 9) * w.esports.level);
    w.esports.totalPrizeK = round1((w.esports.totalPrizeK || 0) + esportsIn);
    notes.push(`🏆 ${w.esports.name} ganó +$${esportsIn}k en torneo`);
  }
  let raceIn = 0;
  for (const pet of w.pets) {
    if (pet.prizeK > 0 && Math.random() < 0.28) {
      const won = round1(pet.prizeK * (0.7 + Math.random() * 0.8));
      raceIn += won;
      notes.push(`🐎 ${pet.name} ganó carrera (+$${won}k)`);
    }
  }

  // 6) Apreciación de casas custom, arte y coleccionables
  for (const c of w.customItems) {
    if (c.kind === 'house') c.valueK = round1(c.valueK * (1 + 0.004 + Math.random() * 0.006));
  }
  for (const a of w.artOwned) {
    a.valueK = round1(a.valueK * (1 + a.apprMin + Math.random() * (a.apprMax - a.apprMin)));
  }
  for (const col of w.collectiblesOwned) {
    const fameLift = fame >= 75 ? 0.01 : 0;
    col.valueK = round1(col.valueK * (1 + col.apprMin + fameLift + Math.random() * (col.apprMax - col.apprMin)));
  }

  // 7) Gastos: staff, jet, yate, mascotas, seguro, intereses deuda & impuesto patrimonial
  const staffCost = w.staff.reduce((a, id) => a + (STAFF_CATALOG.find((s) => s.id === id)?.weeklyK || 0), 0);
  const fleetCost = (w.jet?.upkeepK || 0) + (w.yacht?.upkeepK || 0);
  const petCost = w.pets.reduce((a, p) => a + (p.upkeepK || 0), 0);
  const insCost = w.insurance ? 2.5 : 0;
  let loanPay = 0;
  if (w.loanK > 0) {
    const interest = w.loanK * (w.loanRatePct / 100);
    const amort = Math.min(w.loanK, Math.max(2, w.loanK * 0.04));
    loanPay = round1(interest + amort);
    w.loanK = Math.max(0, round1(w.loanK - amort));
  }
  const summaryBeforeTax = getWealthSummary(career);
  const rawTax = summaryBeforeTax.netWorthK > 450 ? (summaryBeforeTax.netWorthK - 450) * 0.0045 : 0;
  const taxK = round1(w.staff.includes('advisor') ? rawTax * 0.55 : rawTax);
  w.taxPaidTotalK = round1((w.taxPaidTotalK || 0) + taxK);

  const totalIn = round1(divIncome + rentNet + bizIn + vipIn + brandIn + esportsIn + raceIn);
  const totalOut = round1(staffCost + fleetCost + petCost + insCost + loanPay + taxK);
  const netDelta = round1(totalIn - totalOut);
  op.balanceK = Math.max(0, round1(op.balanceK + netDelta));

  // 8) Evento aleatorio semanal (protección con Seguridad & Seguro Patrimonial)
  if (summaryBeforeTax.grossAssetsK > 180 && Math.random() < 0.22) {
    const roll = Math.random();
    if (roll < 0.48) {
      const windfall = round1(4 + Math.random() * 14 + fame * 0.12);
      op.balanceK = round1(op.balanceK + windfall);
      notes.push(`Evento VIP: invitación privada / bono comercial +$${windfall}k`);
    } else if (w.staff.includes('security') || w.insurance) {
      notes.push(`🛡️ Intento de incidente patrimonial evitado por tu ${w.staff.includes('security') ? 'Seguridad' : 'Seguro Total'}.`);
    } else {
      const loss = round1(Math.min(op.balanceK, 5 + Math.random() * 14));
      op.balanceK = Math.max(0, round1(op.balanceK - loss));
      notes.push(`⚠️ Gasto imprevisto de mantenimiento/robo: -$${loss}k (considera Seguridad o Seguro).`);
    }
  }

  if (totalIn > 0 || totalOut > 0) {
    logWealthEvent(career, `Sem ${career.week}: Ingresos +$${totalIn}k · Gastos -$${totalOut}k (Neto ${netDelta >= 0 ? '+' : ''}$${netDelta}k).`);
  }
  for (const n of notes) logWealthEvent(career, n);

  const finalSum = getWealthSummary(career);
  w.netWorthHistory.push(finalSum.netWorthK);
  if (w.netWorthHistory.length > 20) w.netWorthHistory.shift();
  return { totalIn, totalOut, netDelta, notes };
}

// ---------- Vistas Previas SVG en Vivo (Estilo Tatuajes) ----------

export function renderSparklineSVG(values = [], color = '#22c55e', w = 110, h = 28) {
  const arr = values.length > 1 ? values : [1, 1];
  const min = Math.min(...arr);
  const max = Math.max(...arr);
  const span = Math.max(0.001, max - min);
  const pts = arr.map((v, i) => {
    const x = (i / (arr.length - 1)) * (w - 4) + 2;
    const y = h - 3 - ((v - min) / span) * (h - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const fillPts = `2,${h - 1} ${pts} ${w - 2},${h - 1}`;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="wl-spark"><polygon points="${fillPts}" fill="${esc(color)}" opacity="0.16"/><polyline points="${pts}" fill="none" stroke="${esc(color)}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

function renderScratchFrameSVG(kind, cfg = {}, side = 'front') {
  const tier = SCRATCH_TIERS.find((x) => x.id === cfg.scratchTier) || SCRATCH_TIERS[0];
  const label = esc(cleanText(cfg.customLabel, 20) || (kind === 'car' ? 'AUTO 1/1' : kind === 'chain' ? 'CADENA 1/1' : 'RELOJ 1/1'));
  const imgUrl = isValidScratchUrl(cfg.scratchDataUrl) ? cfg.scratchDataUrl : '';
  const kindTxt = kind === 'car' ? 'AUTO CUSTOM 1/1' : kind === 'chain' ? 'CADENA CUSTOM 1/1' : 'RELOJ CUSTOM 1/1';
  if (side === 'back') {
    return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Reverso pieza custom">
      <defs>
        <radialGradient id="scBackBg" cx="50%" cy="45%" r="70%">
          <stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#020617"/>
        </radialGradient>
      </defs>
      <rect width="320" height="185" fill="url(#scBackBg)"/>
      <rect x="16" y="14" width="288" height="157" rx="14" fill="#0b1220" stroke="${tier.color}" stroke-width="2.5"/>
      <rect x="24" y="22" width="272" height="141" rx="10" fill="none" stroke="${tier.accent}" stroke-width="1" stroke-dasharray="6 4" opacity="0.7"/>
      <text x="160" y="54" text-anchor="middle" font-size="10" font-weight="800" fill="${tier.accent}" letter-spacing="2">CERTIFICADO DE PIEZA ÚNICA</text>
      <text x="160" y="82" text-anchor="middle" font-size="18" font-weight="900" fill="${tier.color}" font-family="Barlow Condensed, sans-serif">${label}</text>
      <line x1="88" y1="94" x2="232" y2="94" stroke="${tier.color}" stroke-opacity="0.45" stroke-width="1"/>
      <text x="160" y="114" text-anchor="middle" font-size="11" font-weight="700" fill="#e2e8f0">${kindTxt} · ${esc(tier.name.toUpperCase())}</text>
      <text x="160" y="135" text-anchor="middle" font-size="9.5" font-weight="700" fill="#94a3b8">EDICIÓN 1 DE 1 · HECHO DESDE CERO</text>
      <circle cx="160" cy="153" r="6" fill="${tier.color}"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Vista previa custom desde cero">
    <defs>
      <radialGradient id="scBg" cx="50%" cy="46%" r="68%">
        <stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#020617"/>
      </radialGradient>
    </defs>
    <rect width="320" height="185" fill="url(#scBg)"/>
    <ellipse cx="160" cy="146" rx="118" ry="11" fill="#000000" opacity="0.48"/>
    <rect x="8" y="8" width="304" height="169" rx="12" fill="none" stroke="${tier.color}" stroke-width="1.5" stroke-opacity="0.55"/>
    ${imgUrl
      ? `<image href="${imgUrl}" x="10" y="10" width="300" height="148" preserveAspectRatio="xMidYMid meet"/>`
      : `<text x="160" y="92" text-anchor="middle" font-size="13" font-weight="700" fill="#94a3b8">Dibuja tu ${kind === 'car' ? 'auto' : kind === 'chain' ? 'cadena' : 'reloj'} en el lienzo libre →</text>`}
    <rect x="14" y="152" width="166" height="22" rx="6" fill="#020617" opacity="0.86" stroke="${tier.color}" stroke-width="1"/>
    <text x="22" y="167" font-size="10.5" font-weight="800" fill="${tier.color}">✨ ${label}</text>
    <text x="304" y="167" text-anchor="end" font-size="9.5" font-weight="800" fill="${tier.accent}">1/1 · ${esc(tier.name.toUpperCase())}</text>
  </svg>`;
}

export function renderCustomHouseSVG(cfg = {}) {
  const style = cfg.style || 'moderna';
  const facade = esc(cfg.facadeColor || '#f8fafc');
  const roof = esc(cfg.roofColor || '#1e293b');
  const accent = esc(cfg.accentColor || '#eab308');
  const ams = Array.isArray(cfg.amenities) ? cfg.amenities : [];
  const sizeScale = cfg.size === 3 ? 1.12 : cfg.size === 1 ? 0.88 : 1.0;
  const label = esc(cleanText(cfg.customName, 20) || 'MI RESIDENCIA');

  let houseBody = '';
  if (style === 'penthouse') {
    houseBody = `<rect x="108" y="34" width="104" height="98" rx="4" fill="${facade}" stroke="${roof}" stroke-width="2"/>
      <rect x="102" y="28" width="116" height="9" rx="2" fill="${roof}"/>
      <rect x="118" y="46" width="84" height="18" rx="2" fill="#0ea5e9" opacity="0.65"/>
      <rect x="118" y="72" width="84" height="18" rx="2" fill="#0ea5e9" opacity="0.55"/>
      <rect x="118" y="98" width="84" height="22" rx="2" fill="#facc15" opacity="0.4"/>`;
  } else if (style === 'mediterranea' || style === 'hacienda') {
    houseBody = `<rect x="82" y="78" width="156" height="54" rx="2" fill="${facade}" stroke="#0f172a" stroke-opacity="0.25"/>
      <polygon points="72,80 160,40 248,80" fill="${roof}"/>
      <rect x="116" y="64" width="88" height="16" fill="${facade}"/>
      <rect x="96" y="92" width="24" height="22" rx="10" fill="#1e293b"/>
      <rect x="200" y="92" width="24" height="22" rx="10" fill="#1e293b"/>
      <rect x="148" y="96" width="24" height="36" rx="12" fill="${accent}"/>`;
  } else if (style === 'mansion') {
    houseBody = `<rect x="58" y="82" width="204" height="50" fill="${facade}"/>
      <rect x="92" y="54" width="136" height="32" fill="${facade}"/>
      <rect x="86" y="48" width="148" height="8" fill="${roof}"/>
      <rect x="52" y="78" width="216" height="6" fill="${roof}"/>
      <rect x="102" y="62" width="116" height="18" fill="#38bdf8" opacity="0.55"/>
      <rect x="70" y="94" width="38" height="26" fill="#0284c7" opacity="0.6"/>
      <rect x="212" y="94" width="38" height="26" fill="#0284c7" opacity="0.6"/>
      <rect x="142" y="96" width="36" height="36" fill="${accent}"/>`;
  } else if (style === 'chalet') {
    houseBody = `<polygon points="62,132 160,34 258,132" fill="${facade}" stroke="${roof}" stroke-width="2"/>
      <polygon points="50,118 160,24 270,118 258,128 160,40 62,128" fill="${roof}"/>
      <polygon points="102,120 160,60 218,120" fill="#0ea5e9" opacity="0.55"/>
      <rect x="146" y="98" width="28" height="34" fill="${accent}"/>
      <rect x="196" y="48" width="16" height="30" fill="#475569"/>`;
  } else if (style === 'loft') {
    houseBody = `<rect x="78" y="62" width="164" height="70" fill="${facade}" stroke="${roof}" stroke-width="2"/>
      <rect x="72" y="56" width="176" height="8" fill="${roof}"/>
      <g fill="#0ea5e9" opacity="0.58">
        <rect x="92" y="72" width="32" height="50"/><rect x="132" y="72" width="32" height="24"/>
        <rect x="172" y="72" width="32" height="50"/><rect x="210" y="72" width="20" height="24"/>
      </g>
      <rect x="134" y="102" width="28" height="30" fill="${accent}"/>`;
  } else if (style === 'futurista') {
    houseBody = `<ellipse cx="160" cy="112" rx="98" ry="54" fill="${facade}" stroke="${accent}" stroke-width="2.2"/>
      <ellipse cx="160" cy="112" rx="68" ry="34" fill="#0ea5e9" opacity="0.52"/>
      <rect x="52" y="122" width="216" height="12" rx="6" fill="${roof}"/>
      <rect x="142" y="94" width="36" height="38" rx="18" fill="${accent}"/>
      <line x1="160" y1="58" x2="160" y2="38" stroke="${accent}" stroke-width="2"/>
      <circle cx="160" cy="36" r="4" fill="#38bdf8"/>`;
  } else if (style === 'palacio') {
    houseBody = `<rect x="48" y="76" width="224" height="56" fill="${facade}"/>
      <polygon points="88,76 160,38 232,76" fill="${roof}"/>
      <rect x="132" y="28" width="56" height="16" rx="8" fill="${accent}"/>
      <g fill="${roof}" opacity="0.65">
        <rect x="64" y="76" width="8" height="56"/><rect x="94" y="76" width="8" height="56"/>
        <rect x="124" y="76" width="8" height="56"/><rect x="188" y="76" width="8" height="56"/>
        <rect x="218" y="76" width="8" height="56"/><rect x="248" y="76" width="8" height="56"/>
      </g>
      <rect x="142" y="92" width="36" height="40" rx="18" fill="${accent}"/>`;
  } else if (style === 'isla') {
    houseBody = `<rect x="0" y="126" width="320" height="59" fill="#0284c7"/>
      <path d="M0 146 Q40 140 80 146 T160 146 T240 146 T320 146" fill="none" stroke="#bae6fd" stroke-width="1.5" opacity="0.6"/>
      <rect x="76" y="114" width="168" height="14" rx="2" fill="#8b5e3c"/>
      <rect x="92" y="128" width="8" height="24" fill="#5c3d28"/><rect x="156" y="128" width="8" height="24" fill="#5c3d28"/><rect x="220" y="128" width="8" height="24" fill="#5c3d28"/>
      <rect x="86" y="72" width="148" height="42" fill="${facade}"/>
      <polygon points="74,74 160,40 246,74" fill="${roof}"/>
      <rect x="102" y="82" width="52" height="24" fill="#38bdf8" opacity="0.72"/>
      <rect x="172" y="80" width="34" height="34" fill="${accent}"/>`;
  } else {
    houseBody = `<rect x="84" y="74" width="152" height="58" fill="${facade}"/>
      <rect x="130" y="48" width="106" height="28" fill="${facade}"/>
      <rect x="76" y="70" width="168" height="7" fill="${roof}"/>
      <rect x="124" y="44" width="118" height="7" fill="${roof}"/>
      <rect x="98" y="88" width="54" height="28" fill="#38bdf8" opacity="0.65"/>
      <rect x="166" y="92" width="26" height="40" fill="${accent}"/>
      <rect x="142" y="54" width="82" height="16" fill="#facc15" opacity="0.45"/>`;
  }

  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Vista previa casa">
    <defs>
      <linearGradient id="hSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0f172a"/><stop offset="65%" stop-color="#1e3a5f"/><stop offset="100%" stop-color="#38bdf8"/>
      </linearGradient>
      <linearGradient id="hPool" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0284c7"/>
      </linearGradient>
    </defs>
    <rect width="320" height="185" fill="url(#hSky)"/>
    <circle cx="272" cy="36" r="18" fill="#fef08a" opacity="0.88"/>
    ${style !== 'isla' ? `<rect x="0" y="132" width="320" height="53" fill="#14532d"/><rect x="0" y="132" width="320" height="4" fill="#166534"/>` : ''}
    ${ams.includes('pitch') && style !== 'isla' ? `<g><rect x="14" y="142" width="66" height="32" rx="2" fill="#15803d" stroke="#f8fafc" stroke-width="1.2"/><line x1="47" y1="142" x2="47" y2="174" stroke="#f8fafc" stroke-width="1"/><circle cx="47" cy="158" r="6" fill="none" stroke="#f8fafc" stroke-width="1"/></g>` : ''}
    ${ams.includes('pool') && style !== 'isla' ? `<g><rect x="94" y="148" width="132" height="22" rx="5" fill="url(#hPool)" stroke="#e2e8f0" stroke-width="1.8"/><line x1="108" y1="156" x2="155" y2="156" stroke="#bae6fd" stroke-width="1.2" opacity="0.7"/><line x1="170" y1="162" x2="210" y2="162" stroke="#bae6fd" stroke-width="1.2" opacity="0.7"/></g>` : ''}
    <g transform="translate(160 132) scale(${sizeScale}) translate(-160 -132)">
      ${houseBody}
      ${ams.includes('gym') ? `<rect x="238" y="102" width="34" height="30" fill="${facade}" stroke="${accent}" stroke-width="1.5"/><rect x="243" y="108" width="24" height="12" fill="#38bdf8" opacity="0.5"/>` : ''}
      ${ams.includes('helipad') ? `<g><ellipse cx="272" cy="154" rx="28" ry="12" fill="#334155" stroke="#eab308" stroke-width="1.8"/><text x="272" y="158" text-anchor="middle" font-size="11" font-weight="800" fill="#eab308">H</text></g>` : ''}
    </g>
    ${ams.includes('security') ? `<g><rect x="6" y="122" width="308" height="10" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="6 4"/></g>` : ''}
    <rect x="10" y="10" width="142" height="24" rx="6" fill="#020617" opacity="0.72" stroke="${accent}" stroke-width="1"/>
    <text x="18" y="26" font-size="11" font-weight="700" fill="#f8fafc">${label}</text>
  </svg>`;
}

export function renderCustomHouseBackSVG(cfg = {}) {
  const facade = esc(cfg.facadeColor || '#f8fafc');
  const roof = esc(cfg.roofColor || '#1e293b');
  const accent = esc(cfg.accentColor || '#eab308');
  const ams = Array.isArray(cfg.amenities) ? cfg.amenities : [];
  const label = esc(cleanText(cfg.customName, 20) || 'MI RESIDENCIA');
  const city = esc(cleanText(cfg.city, 18) || 'MIAMI');
  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Vista trasera casa">
    <defs>
      <linearGradient id="hbSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#090d16"/><stop offset="70%" stop-color="#1e293b"/><stop offset="100%" stop-color="#475569"/>
      </linearGradient>
    </defs>
    <rect width="320" height="185" fill="url(#hbSky)"/>
    <circle cx="52" cy="36" r="14" fill="#e2e8f0" opacity="0.82"/>
    <rect x="0" y="126" width="320" height="59" fill="#064e3b"/>
    <rect x="66" y="70" width="188" height="56" fill="${facade}" stroke="${roof}" stroke-width="2"/>
    <rect x="60" y="64" width="200" height="8" fill="${roof}"/>
    <rect x="84" y="84" width="152" height="32" rx="3" fill="#0ea5e9" opacity="0.48"/>
    <line x1="134" y1="84" x2="134" y2="116" stroke="${roof}" stroke-width="2"/>
    <line x1="186" y1="84" x2="186" y2="116" stroke="${roof}" stroke-width="2"/>
    <rect x="44" y="120" width="232" height="10" fill="#334155"/>
    <rect x="76" y="138" width="168" height="32" rx="8" fill="#0284c7" stroke="#e2e8f0" stroke-width="2"/>
    <line x1="94" y1="150" x2="150" y2="150" stroke="#bae6fd" stroke-width="1.4" opacity="0.75"/>
    <line x1="176" y1="158" x2="224" y2="158" stroke="#bae6fd" stroke-width="1.4" opacity="0.75"/>
    ${ams.includes('cinema') ? `<rect x="260" y="134" width="44" height="28" rx="4" fill="#1e293b" stroke="${accent}" stroke-width="1.5"/><text x="282" y="152" text-anchor="middle" font-size="8" font-weight="800" fill="${accent}">CINE</text>` : ''}
    ${ams.includes('helipad') ? `<ellipse cx="38" cy="150" rx="22" ry="10" fill="#334155" stroke="#eab308" stroke-width="1.6"/><text x="38" y="154" text-anchor="middle" font-size="10" font-weight="800" fill="#eab308">H</text>` : ''}
    <rect x="10" y="10" width="194" height="22" rx="6" fill="#020617" opacity="0.78" stroke="${accent}" stroke-width="1"/>
    <text x="18" y="25" font-size="10" font-weight="800" fill="#f8fafc">JARDÍN TRASERO · ${label} · ${city}</text>
  </svg>`;
}

export function renderCustomChainSVG(cfg = {}) {
  if (cfg.scratch) return renderScratchFrameSVG('chain', cfg, 'front');
  const mat = CHAIN_MATERIALS.find((x) => x.id === cfg.material) || CHAIN_MATERIALS[0];
  const linkType = cfg.linkType || 'cubana';
  const sw = cfg.thickness === 3 ? 13 : cfg.thickness === 1 ? 7 : 10;
  const iced = !!cfg.iced;
  const pType = cfg.pendantType || 'initials';
  const pText = esc(cleanText(cfg.pendantText, 4).toUpperCase() || 'FC');
  const dash = linkType === 'figaro' ? '14 4 6 4' : linkType === 'soga' ? '5 3' : linkType === 'tennis' ? '2 3' : '12 3';

  let pendantSvg = '';
  if (pType === 'crown') {
    pendantSvg = `<polygon points="134,116 142,100 154,110 160,94 166,110 178,100 186,116 182,134 138,134" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="2"/>`;
  } else if (pType === 'trophy') {
    pendantSvg = `<path d="M142,96 h36 v16 a18,18 0 0 1 -36,0 z M154,130 h12 v14 h-12 z M144,144 h32 v8 h-32 z" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="2"/>`;
  } else if (pType === 'lightning') {
    pendantSvg = `<polygon points="164,92 142,126 158,126 152,154 178,116 162,116" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="2"/>`;
  } else if (pType === 'star') {
    pendantSvg = `<polygon points="160,92 169,112 190,114 174,129 178,150 160,139 142,150 146,129 130,114 151,112" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="2"/>`;
  } else if (pType === 'ball') {
    pendantSvg = `<circle cx="160" cy="122" r="24" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="2"/><polygon points="160,108 170,116 166,128 154,128 150,116" fill="${mat.dark}"/>`;
  } else if (pType === 'diamond') {
    pendantSvg = `<polygon points="146,96 174,96 186,114 160,152 134,114" fill="#cffafe" stroke="#22d3ee" stroke-width="2.2"/><polygon points="146,96 160,114 174,96" fill="#ffffff" opacity="0.85"/><line x1="134" y1="114" x2="186" y2="114" stroke="#0891b2" stroke-width="1.4"/>`;
  } else if (pType === 'wing') {
    pendantSvg = `<path d="M160 120 Q138 96 116 106 Q128 118 142 122 Q122 126 116 138 Q138 140 160 132 Q182 140 204 138 Q198 126 178 122 Q192 118 204 106 Q182 96 160 120 Z" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="1.8"/><circle cx="160" cy="124" r="9" fill="${mat.hi}" stroke="${mat.dark}" stroke-width="1.6"/>`;
  } else if (pType === 'lion') {
    pendantSvg = `<circle cx="160" cy="124" r="26" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="2.2"/><polygon points="160,94 172,104 186,102 182,118 190,130 176,142 160,152 144,142 130,130 138,118 134,102 148,104" fill="none" stroke="${mat.dark}" stroke-width="2"/><circle cx="151" cy="120" r="2.8" fill="#0f172a"/><circle cx="169" cy="120" r="2.8" fill="#0f172a"/><polygon points="156,128 164,128 160,134" fill="#0f172a"/>`;
  } else if (pType === 'anchor') {
    pendantSvg = `<circle cx="160" cy="100" r="6" fill="none" stroke="url(#chGrad)" stroke-width="4"/><line x1="160" y1="106" x2="160" y2="146" stroke="url(#chGrad)" stroke-width="6"/><line x1="142" y1="116" x2="178" y2="116" stroke="url(#chGrad)" stroke-width="5"/><path d="M134 132 Q160 162 186 132" fill="none" stroke="url(#chGrad)" stroke-width="6" stroke-linecap="round"/>`;
  } else if (pType === 'globe') {
    pendantSvg = `<circle cx="160" cy="124" r="25" fill="#0ea5e9" stroke="${mat.color}" stroke-width="4"/><ellipse cx="160" cy="124" rx="12" ry="24" fill="none" stroke="${mat.hi}" stroke-width="1.6"/><line x1="135" y1="124" x2="185" y2="124" stroke="${mat.hi}" stroke-width="1.6"/><line x1="140" y1="110" x2="180" y2="110" stroke="${mat.hi}" stroke-width="1"/><line x1="140" y1="138" x2="180" y2="138" stroke="${mat.hi}" stroke-width="1"/>`;
  } else if (pType === 'gothic_cross') {
    pendantSvg = `<g transform="translate(160 124)">
      <path d="M-9 -28 Q0 -21 9 -28 L6 -10 L26 -10 Q19 0 26 10 L6 8 L9 30 Q0 23 -9 30 L-6 8 L-26 10 Q-19 0 -26 -10 L-6 -10 Z" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="0" cy="0" r="5.2" fill="${iced ? '#e0f2fe' : mat.hi}" stroke="${mat.dark}" stroke-width="1.2"/>
    </g>`;
  } else {
    pendantSvg = `<circle cx="160" cy="124" r="27" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="2.5"/>
      <circle cx="160" cy="124" r="21" fill="#0f172a" opacity="0.28"/>
      <text x="160" y="132" text-anchor="middle" font-size="22" font-weight="900" fill="${iced ? '#e0f2fe' : '#0f172a'}" font-family="Oswald, sans-serif">${pText}</text>`;
  }

  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Vista previa cadena">
    <defs>
      <radialGradient id="chBg" cx="50%" cy="45%" r="65%">
        <stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#020617"/>
      </radialGradient>
      <linearGradient id="chGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${mat.hi}"/><stop offset="45%" stop-color="${mat.color}"/><stop offset="100%" stop-color="${mat.dark}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="185" fill="url(#chBg)"/>
    <path d="M 78 6 C 76 74, 118 102, 160 102 C 202 102, 244 74, 242 6" fill="none" stroke="${mat.dark}" stroke-width="${sw + 3}" stroke-linecap="round"/>
    <path d="M 78 6 C 76 74, 118 102, 160 102 C 202 102, 244 74, 242 6" fill="none" stroke="url(#chGrad)" stroke-width="${sw}" stroke-dasharray="${dash}" stroke-linecap="round"/>
    ${iced ? `<path d="M 78 6 C 76 74, 118 102, 160 102 C 202 102, 244 74, 242 6" fill="none" stroke="#ffffff" stroke-width="${Math.max(2, sw * 0.35)}" stroke-dasharray="2 9" opacity="0.95"/>` : ''}
    <rect x="155" y="92" width="10" height="14" rx="3" fill="url(#chGrad)" stroke="${mat.dark}" stroke-width="1"/>
    ${pendantSvg}
    ${iced ? `<g fill="#ffffff"><circle cx="136" cy="108" r="2.6"/><circle cx="184" cy="112" r="2.2"/><circle cx="160" cy="154" r="2.5"/><circle cx="110" cy="64" r="2"/><circle cx="212" cy="64" r="2.3"/></g>` : ''}
    <text x="160" y="176" text-anchor="middle" font-size="11" font-weight="700" fill="${mat.hi}" opacity="0.85">${esc(mat.name.toUpperCase())} · ${esc(linkType.toUpperCase())}${iced ? ' · ICED' : ''}</text>
  </svg>`;
}

export function renderCustomChainBackSVG(cfg = {}) {
  if (cfg.scratch) return renderScratchFrameSVG('chain', cfg, 'back');
  const mat = CHAIN_MATERIALS.find((x) => x.id === cfg.material) || CHAIN_MATERIALS[0];
  const pText = esc(cleanText(cfg.pendantText, 4).toUpperCase() || 'FC');
  const mark = cfg.material === 'platino' ? 'PT 950' : cfg.material === 'diamante' ? 'VVS1 · 18K' : 'AU 750 · 18K';
  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Reverso cadena">
    <rect width="320" height="185" fill="#090d16"/>
    <path d="M 78 6 C 82 54, 120 72, 160 72 C 200 72, 238 54, 242 6" fill="none" stroke="${mat.dark}" stroke-width="11" stroke-linecap="round"/>
    <rect x="130" y="60" width="60" height="24" rx="6" fill="${mat.color}" stroke="${mat.dark}" stroke-width="2"/>
    <text x="160" y="76" text-anchor="middle" font-size="9" font-weight="900" fill="#0f172a">BROCHE PRO</text>
    <circle cx="160" cy="126" r="30" fill="${mat.color}" stroke="${mat.dark}" stroke-width="2.5"/>
    <circle cx="160" cy="126" r="24" fill="none" stroke="${mat.dark}" stroke-width="1.2" stroke-dasharray="3 2"/>
    <text x="160" y="122" text-anchor="middle" font-size="13" font-weight="900" fill="#0f172a">${pText}</text>
    <text x="160" y="138" text-anchor="middle" font-size="8.5" font-weight="800" fill="#0f172a">${mark}</text>
    <text x="160" y="175" text-anchor="middle" font-size="10" font-weight="700" fill="${mat.hi}">SELLO DE AUTENTICIDAD · REVERSO</text>
  </svg>`;
}

export function renderCustomCarSVG(cfg = {}) {
  if (cfg.scratch) return renderScratchFrameSVG('car', cfg, 'front');
  const body = cfg.bodyType || 'supercar';
  const paint = esc(cfg.paintColor || '#dc2626');
  const interior = esc(cfg.interiorColor || '#0f172a');
  const rimObj = CAR_RIMS.find((r) => r.id === cfg.rims) || CAR_RIMS[0];
  const plate = esc(cleanText(cfg.plate, 9).toUpperCase() || 'PRO-10');
  const isMatte = cfg.finish === 'mate';
  const isChrome = cfg.finish === 'cromo';

  const bodyPath = body === 'suv'
    ? 'M 42 118 L 48 82 L 92 78 L 116 52 L 234 52 L 266 78 L 284 88 L 284 118 Z'
    : body === 'sedan'
    ? 'M 38 118 L 44 92 L 96 86 L 128 60 L 210 60 L 246 86 L 286 94 L 286 118 Z'
    : body === 'classic'
    ? 'M 42 118 L 46 96 L 112 90 L 140 62 L 204 62 L 228 90 L 282 94 L 282 118 Z'
    : body === 'hypercar'
    ? 'M 30 118 L 44 96 L 104 82 L 152 58 L 228 62 L 264 84 L 292 98 L 292 118 Z'
    : body === 'pickup'
    ? 'M 32 116 L 34 80 L 124 80 L 128 50 L 204 50 L 232 76 L 288 84 L 288 116 Z'
    : body === 'convertible'
    ? 'M 36 118 L 46 94 L 106 88 L 124 88 L 182 88 L 208 66 L 218 86 L 284 94 L 284 118 Z'
    : body === 'muscle'
    ? 'M 34 118 L 40 88 L 96 84 L 124 60 L 194 60 L 214 84 L 286 88 L 286 118 Z'
    : body === 'limo'
    ? 'M 20 118 L 24 88 L 62 84 L 84 62 L 246 62 L 268 86 L 302 92 L 302 118 Z'
    : body === 'f1'
    ? 'M 24 114 L 44 96 L 98 92 L 138 78 L 166 90 L 234 98 L 296 108 L 296 118 L 24 118 Z'
    : 'M 34 118 L 48 92 L 108 82 L 146 62 L 218 62 L 258 84 L 288 94 L 288 118 Z';

  const winPath = body === 'suv'
    ? 'M 118 58 L 228 58 L 254 80 L 106 80 Z'
    : body === 'pickup'
    ? 'M 134 56 L 200 56 L 222 76 L 134 76 Z'
    : body === 'convertible'
    ? 'M 192 70 L 208 68 L 220 86 L 196 86 Z'
    : body === 'limo'
    ? 'M 90 68 L 240 68 L 258 84 L 78 84 Z'
    : body === 'f1'
    ? 'M 128 84 Q 148 68 170 84 Z'
    : 'M 142 66 L 210 66 L 242 84 L 118 84 Z';

  const w1x = body === 'limo' ? 76 : 94;
  const w2x = body === 'limo' ? 248 : body === 'f1' ? 242 : 232;
  const wR = body === 'pickup' ? 25 : 22;

  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Vista previa auto">
    <defs>
      <linearGradient id="cBg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#0b1220"/><stop offset="72%" stop-color="#1e293b"/><stop offset="100%" stop-color="#020617"/>
      </linearGradient>
      <linearGradient id="cPaint" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${isChrome ? '#ffffff' : paint}" stop-opacity="1"/>
        <stop offset="55%" stop-color="${paint}" stop-opacity="1"/>
        <stop offset="100%" stop-color="#020617" stop-opacity="${isMatte ? '0.88' : '0.96'}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="185" fill="url(#cBg)"/>
    <ellipse cx="160" cy="132" rx="138" ry="14" fill="#000000" opacity="0.55"/>
    <rect x="0" y="132" width="320" height="53" fill="#0f172a"/>
    <line x1="0" y1="132" x2="320" y2="132" stroke="#38bdf8" stroke-opacity="0.35" stroke-width="1"/>
    ${cfg.spoiler || body === 'f1' ? `<g><path d="${body === 'f1' ? 'M 36 96 L 22 68 L 58 68 L 48 96 Z' : 'M 42 84 L 28 70 L 58 70 L 52 84 Z'}" fill="${interior}" stroke="#94a3b8" stroke-width="1"/></g>` : ''}
    ${body === 'f1' ? `<path d="M 278 106 L 306 106 L 306 118 L 286 118 Z" fill="${interior}" stroke="#94a3b8"/>` : ''}
    <path d="${bodyPath}" fill="url(#cPaint)" stroke="#ffffff" stroke-opacity="${isMatte ? '0.08' : '0.28'}" stroke-width="1.4"/>
    <path d="${winPath}" fill="${interior}" stroke="#94a3b8" stroke-opacity="0.4"/>
    ${body === 'muscle' ? `<rect x="220" y="76" width="34" height="9" rx="2" fill="#1e293b" stroke="#94a3b8" stroke-width="0.8"/>` : ''}
    ${!isMatte ? `<path d="M 96 92 L 242 90" stroke="#ffffff" stroke-width="2" opacity="0.35"/>` : ''}
    ${body !== 'f1' ? `<ellipse cx="${body === 'limo' ? 296 : 282}" cy="99" rx="7" ry="4" fill="#fef08a"/><rect x="${body === 'limo' ? 24 : 38}" y="96" width="12" height="5" rx="2" fill="#ef4444"/>` : ''}
    <g>
      <circle cx="${w1x}" cy="120" r="${wR}" fill="#090d16" stroke="#334155" stroke-width="2"/>
      <circle cx="${w1x}" cy="120" r="${wR - 8}" fill="${rimObj.color}"/>
      <circle cx="${w1x}" cy="120" r="5" fill="#0f172a"/>
      <circle cx="${w2x}" cy="120" r="${wR}" fill="#090d16" stroke="#334155" stroke-width="2"/>
      <circle cx="${w2x}" cy="120" r="${wR - 8}" fill="${rimObj.color}"/>
      <circle cx="${w2x}" cy="120" r="5" fill="#0f172a"/>
    </g>
    <rect x="114" y="150" width="92" height="22" rx="4" fill="#f8fafc" stroke="#0f172a" stroke-width="2"/>
    <rect x="114" y="150" width="92" height="6" rx="2" fill="#1d4ed8"/>
    <text x="160" y="168" text-anchor="middle" font-size="11" font-weight="900" fill="#0f172a" font-family="monospace">${plate}</text>
  </svg>`;
}

export function renderCustomCarBackSVG(cfg = {}) {
  if (cfg.scratch) return renderScratchFrameSVG('car', cfg, 'back');
  const paint = esc(cfg.paintColor || '#dc2626');
  const interior = esc(cfg.interiorColor || '#0f172a');
  const plate = esc(cleanText(cfg.plate, 9).toUpperCase() || 'PRO-10');
  const body = cfg.bodyType || 'supercar';
  const isWide = body === 'suv' || body === 'pickup';
  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Vista trasera auto">
    <rect width="320" height="185" fill="#0b1220"/>
    <rect x="0" y="132" width="320" height="53" fill="#0f172a"/>
    <ellipse cx="160" cy="134" rx="116" ry="12" fill="#000" opacity="0.6"/>
    ${cfg.spoiler || body === 'f1' ? `<rect x="64" y="48" width="192" height="9" rx="3" fill="${interior}" stroke="#94a3b8"/><rect x="92" y="57" width="8" height="20" fill="#1e293b"/><rect x="220" y="57" width="8" height="20" fill="#1e293b"/>` : ''}
    <rect x="66" y="${isWide ? 46 : 70}" width="188" height="${isWide ? 82 : 58}" rx="14" fill="${paint}" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.6"/>
    <rect x="86" y="${isWide ? 54 : 76}" width="148" height="20" rx="6" fill="${interior}" stroke="#94a3b8" stroke-opacity="0.4"/>
    <rect x="76" y="96" width="168" height="8" rx="4" fill="#ef4444"/>
    <rect x="76" y="98" width="168" height="3" rx="1.5" fill="#fca5a5" opacity="0.75"/>
    <rect x="88" y="116" width="144" height="12" rx="4" fill="#020617"/>
    <circle cx="104" cy="122" r="5" fill="#94a3b8"/><circle cx="120" cy="122" r="5" fill="#94a3b8"/>
    <circle cx="200" cy="122" r="5" fill="#94a3b8"/><circle cx="216" cy="122" r="5" fill="#94a3b8"/>
    <rect x="122" y="106" width="76" height="16" rx="3" fill="#f8fafc" stroke="#0f172a" stroke-width="1.5"/>
    <text x="160" y="118" text-anchor="middle" font-size="9" font-weight="900" fill="#0f172a" font-family="monospace">${plate}</text>
    <text x="160" y="168" text-anchor="middle" font-size="10.5" font-weight="800" fill="#94a3b8">VISTA TRASERA · ${esc(body.toUpperCase())}</text>
  </svg>`;
}

function buildWatchCaseSVG(shape, cs, dial, bezel, isBack = false) {
  const stroke = isBack ? cs.dark : (bezel === 'ceramica' ? '#020617' : cs.dark);
  const face = isBack ? '#1e293b' : dial;
  const sw = bezel === 'taquimetro' && !isBack ? 4 : 2.2;
  switch (shape) {
    case 'octagonal':
      return `<polygon points="136,34 184,34 214,64 214,112 184,142 136,142 106,112 106,64" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <polygon points="140,44 180,44 204,68 204,108 180,132 140,132 116,108 116,68" fill="${face}" stroke="${stroke}" stroke-width="2"/>
        <g fill="${cs.dark}" opacity="0.72"><circle cx="143" cy="40" r="1.6"/><circle cx="177" cy="40" r="1.6"/><circle cx="208" cy="67" r="1.6"/><circle cx="208" cy="109" r="1.6"/><circle cx="177" cy="136" r="1.6"/><circle cx="143" cy="136" r="1.6"/><circle cx="112" cy="109" r="1.6"/><circle cx="112" cy="67" r="1.6"/></g>`;
    case 'cuadrado':
      return `<rect x="108" y="36" width="104" height="104" rx="14" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <rect x="118" y="46" width="84" height="84" rx="10" fill="${face}" stroke="${stroke}" stroke-width="2"/>`;
    case 'tonneau':
      return `<path d="M126 32 Q160 22 194 32 Q218 88 194 144 Q160 154 126 144 Q102 88 126 32 Z" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <path d="M134 44 Q160 36 186 44 Q204 88 186 132 Q160 140 134 132 Q116 88 134 44 Z" fill="${face}" stroke="${stroke}" stroke-width="2"/>`;
    case 'cojin':
      return `<rect x="105" y="33" width="110" height="110" rx="34" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <circle cx="160" cy="88" r="44" fill="${face}" stroke="${stroke}" stroke-width="2"/>`;
    case 'tourbillon':
      return `<circle cx="160" cy="88" r="56" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <circle cx="160" cy="88" r="46" fill="${face}" stroke="${stroke}" stroke-width="2.5"/>
        ${isBack ? '' : `<circle cx="160" cy="112" r="14" fill="#020617" stroke="#eab308" stroke-width="2"/><circle cx="160" cy="112" r="9" fill="none" stroke="#f8fafc" stroke-width="1.2" stroke-dasharray="3 2"/><line x1="151" y1="112" x2="169" y2="112" stroke="#eab308" stroke-width="1.5"/>`}`;
    case 'rectangular':
      return `<rect x="118" y="30" width="84" height="116" rx="8" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <rect x="128" y="42" width="64" height="92" rx="5" fill="${face}" stroke="${stroke}" stroke-width="2"/>`;
    case 'oval_dress':
      return `<ellipse cx="160" cy="88" rx="64" ry="50" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <ellipse cx="160" cy="88" rx="52" ry="40" fill="${face}" stroke="${stroke}" stroke-width="2"/>`;
    case 'diver_bezel':
      return `<circle cx="160" cy="88" r="58" fill="#0f172a" stroke="${cs.color}" stroke-width="4" stroke-dasharray="6 3"/>
        <circle cx="160" cy="88" r="54" fill="${cs.color}" stroke="${cs.dark}" stroke-width="2"/>
        <circle cx="160" cy="88" r="46" fill="${isBack ? '#1e293b' : '#020617'}" stroke="#38bdf8" stroke-width="2"/>
        <circle cx="160" cy="88" r="39" fill="${face}" stroke="${cs.dark}" stroke-width="1.4"/>
        ${isBack ? '' : `<polygon points="160,44 155,52 165,52" fill="#facc15"/>`}`;
    case 'aviator_fluted':
      return `<circle cx="160" cy="88" r="57" fill="${cs.color}" stroke="#fef3c7" stroke-width="3.5" stroke-dasharray="2.5 2.5"/>
        <circle cx="160" cy="88" r="50" fill="${cs.color}" stroke="${cs.dark}" stroke-width="2"/>
        <circle cx="160" cy="88" r="44" fill="${face}" stroke="${stroke}" stroke-width="2"/>
        ${isBack ? '' : `<polygon points="160,49 156,57 164,57" fill="#f8fafc"/>`}`;
    case 'driver_bullhead':
      return `<rect x="132" y="24" width="12" height="14" rx="3" fill="${cs.color}" stroke="${cs.dark}" stroke-width="1.5"/>
        <rect x="176" y="24" width="12" height="14" rx="3" fill="${cs.color}" stroke="${cs.dark}" stroke-width="1.5"/>
        <rect x="152" y="20" width="16" height="16" rx="4" fill="#ef4444" stroke="${cs.dark}" stroke-width="1.5"/>
        <circle cx="160" cy="88" r="55" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <circle cx="160" cy="88" r="45" fill="${face}" stroke="${stroke}" stroke-width="2.5"/>`;
    case 'skeleton_hex':
      return `<polygon points="160,29 212,59 212,117 160,147 108,117 108,59" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <polygon points="160,39 203,64 203,112 160,137 117,112 117,64" fill="${face}" stroke="${stroke}" stroke-width="2"/>
        ${isBack ? '' : `<circle cx="160" cy="88" r="24" fill="none" stroke="#eab308" stroke-width="2.2" stroke-dasharray="5 3"/><circle cx="145" cy="76" r="10" fill="none" stroke="#94a3b8" stroke-width="1.6"/><circle cx="176" cy="100" r="11" fill="none" stroke="#cbd5e1" stroke-width="1.6"/>`}`;
    case 'futurista_led':
      return `<polygon points="122,38 198,38 220,88 198,138 122,138 100,88" fill="#0f172a" stroke="#22d3ee" stroke-width="3"/>
        <polygon points="128,46 192,46 210,88 192,130 128,130 110,88" fill="${face}" stroke="${cs.color}" stroke-width="2"/>
        ${isBack ? '' : `<text x="160" y="96" text-anchor="middle" font-size="20" font-weight="900" font-family="monospace" fill="#22d3ee" opacity="0.92">10:10</text>`}`;
    case 'sport_chrono':
      return `<rect x="210" y="56" width="12" height="12" rx="3" fill="#ef4444" stroke="${cs.dark}" stroke-width="1.2"/>
        <rect x="210" y="108" width="12" height="12" rx="3" fill="${cs.color}" stroke="${cs.dark}" stroke-width="1.2"/>
        <circle cx="160" cy="88" r="56" fill="#0f172a" stroke="${cs.color}" stroke-width="3.5"/>
        <circle cx="160" cy="88" r="46" fill="${face}" stroke="#ef4444" stroke-width="2"/>`;
    case 'diamond_crown':
      return `<polygon points="160,26 210,48 222,88 210,128 160,150 110,128 98,88 110,48" fill="${cs.color}" stroke="#e0f2fe" stroke-width="3"/>
        <circle cx="160" cy="88" r="52" fill="${cs.color}" stroke="#38bdf8" stroke-width="1.8"/>
        <circle cx="160" cy="88" r="44" fill="${face}" stroke="#e0f2fe" stroke-width="2.2"/>
        ${isBack ? '' : `<polygon points="160,42 156,49 164,49" fill="#a5f3fc"/>`}`;
    default:
      return `<circle cx="160" cy="88" r="56" fill="${cs.color}" stroke="${cs.dark}" stroke-width="3"/>
        <circle cx="160" cy="88" r="46" fill="${face}" stroke="${stroke}" stroke-width="${sw}"/>`;
  }
}

export function renderWatchShapeThumbSVG(shapeId, caseColor = '#f5c542', dialColor = '#0f172a') {
  const cs = { color: esc(caseColor), dark: '#0f172a' };
  return `<svg viewBox="96 20 128 136" class="wl-watch-thumb" aria-hidden="true">${buildWatchCaseSVG(shapeId, cs, esc(dialColor), 'liso', false)}
    <line x1="160" y1="88" x2="160" y2="66" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/>
    <line x1="160" y1="88" x2="178" y2="78" stroke="#f8fafc" stroke-width="3" stroke-linecap="round"/>
    <circle cx="160" cy="88" r="4" fill="${cs.color}"/>
  </svg>`;
}

export function renderCustomWatchSVG(cfg = {}) {
  if (cfg.scratch) return renderScratchFrameSVG('watch', cfg, 'front');
  const cs = WATCH_CASES.find((x) => x.id === cfg.caseMaterial) || WATCH_CASES[0];
  const dial = esc(cfg.dialColor || '#0f172a');
  const dialStyle = cfg.dialStyle || 'cronografo';
  const shape = cfg.shape || 'redondo';
  const shapeObj = WATCH_SHAPES.find((x) => x.id === shape) || WATCH_SHAPES[0];
  const strapColor = cfg.strapType === 'metal' ? cs.color : esc(cfg.strapColor || '#1e293b');
  const bezel = cfg.bezel || 'diamantes';
  const eng = esc(cleanText(cfg.engraving, 14) || 'CAMPEON');
  const isDigital = shape === 'futurista_led';

  const marks = isDigital ? '' : Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    const rx = shape === 'oval_dress' ? 40 : 34;
    const ry = shape === 'oval_dress' ? 30 : 34;
    const x1 = 160 + Math.cos(a) * rx;
    const y1 = 88 + Math.sin(a) * ry;
    const x2 = 160 + Math.cos(a) * (rx + 6);
    const y2 = 88 + Math.sin(a) * (ry + 5);
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${bezel === 'diamantes' || shape === 'diamond_crown' ? '#e0f2fe' : cs.color}" stroke-width="${i % 3 === 0 ? 2.4 : 1.3}"/>`;
  }).join('');

  const showGems = bezel === 'diamantes' || shape === 'diamond_crown';
  const gemDots = showGems ? Array.from({ length: shape === 'diamond_crown' ? 20 : 16 }, (_, i) => {
    const cnt = shape === 'diamond_crown' ? 20 : 16;
    const a = (i * Math.PI * 2) / cnt;
    const rx = shape === 'oval_dress' ? 56 : 48;
    const ry = shape === 'oval_dress' ? 44 : 48;
    const gx = 160 + Math.cos(a) * rx;
    const gy = 88 + Math.sin(a) * ry;
    return `<circle cx="${gx.toFixed(1)}" cy="${gy.toFixed(1)}" r="${shape === 'diamond_crown' ? 2.8 : 2.4}" fill="#e0f2fe" stroke="#38bdf8" stroke-width="0.6"/>`;
  }).join('') : '';

  const caseSvg = buildWatchCaseSVG(shape, cs, dial, bezel, false);

  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Vista previa reloj">
    <defs>
      <radialGradient id="wBg" cx="50%" cy="48%" r="60%">
        <stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#020617"/>
      </radialGradient>
    </defs>
    <rect width="320" height="185" fill="url(#wBg)"/>
    <rect x="136" y="4" width="48" height="42" rx="4" fill="${strapColor}" stroke="#0f172a"/>
    <rect x="136" y="130" width="48" height="42" rx="4" fill="${strapColor}" stroke="#0f172a"/>
    ${cfg.strapType === 'metal' ? `<line x1="149" y1="4" x2="149" y2="172" stroke="#0f172a" stroke-opacity="0.35"/><line x1="171" y1="4" x2="171" y2="172" stroke="#0f172a" stroke-opacity="0.35"/>` : ''}
    ${shape !== 'driver_bullhead' ? `<rect x="212" y="80" width="12" height="16" rx="3" fill="${cs.color}" stroke="${cs.dark}"/>` : ''}
    ${caseSvg}
    ${gemDots}
    ${marks}
    ${!isDigital && (dialStyle === 'cronografo' || shape === 'sport_chrono' || shape === 'driver_bullhead') ? `<circle cx="144" cy="96" r="10" fill="none" stroke="${cs.color}" stroke-width="1"/><circle cx="176" cy="96" r="10" fill="none" stroke="${cs.color}" stroke-width="1"/><circle cx="160" cy="112" r="9" fill="none" stroke="${cs.color}" stroke-width="1"/>` : ''}
    ${!isDigital && dialStyle === 'esqueleto' ? `<circle cx="160" cy="88" r="18" fill="none" stroke="#eab308" stroke-width="2" stroke-dasharray="4 3"/><circle cx="160" cy="88" r="9" fill="none" stroke="#cbd5e1" stroke-width="1.5"/>` : ''}
    ${isDigital ? '' : `
      <line x1="160" y1="88" x2="160" y2="62" stroke="#f8fafc" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="160" y1="88" x2="184" y2="74" stroke="#f8fafc" stroke-width="2.2" stroke-linecap="round"/>
      <line x1="160" y1="88" x2="146" y2="112" stroke="#ef4444" stroke-width="1.3" stroke-linecap="round"/>
      <circle cx="160" cy="88" r="3.5" fill="${cs.color}"/>
    `}
    <rect x="10" y="10" width="126" height="20" rx="5" fill="#020617" opacity="0.78" stroke="${cs.color}" stroke-width="0.9"/>
    <text x="16" y="23.5" font-size="8.6" font-weight="800" fill="${cs.color}">${esc(shapeObj.name.toUpperCase())}</text>
    <rect x="86" y="156" width="148" height="22" rx="6" fill="#020617" opacity="0.82" stroke="${cs.color}" stroke-width="1"/>
    <text x="160" y="171" text-anchor="middle" font-size="10.5" font-weight="700" fill="${cs.color}">“${eng}”</text>
  </svg>`;
}

export function renderCustomWatchBackSVG(cfg = {}) {
  if (cfg.scratch) return renderScratchFrameSVG('watch', cfg, 'back');
  const cs = WATCH_CASES.find((x) => x.id === cfg.caseMaterial) || WATCH_CASES[0];
  const shape = cfg.shape || 'redondo';
  const strapColor = cfg.strapType === 'metal' ? cs.color : esc(cfg.strapColor || '#1e293b');
  const eng = esc(cleanText(cfg.engraving, 14) || 'CAMPEON');
  const backCase = buildWatchCaseSVG(shape, cs, '#1e293b', cfg.bezel || 'liso', true);
  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Tapa trasera reloj">
    <rect width="320" height="185" fill="#090d16"/>
    <rect x="136" y="4" width="48" height="42" rx="4" fill="${strapColor}" stroke="#0f172a"/>
    <rect x="136" y="130" width="48" height="42" rx="4" fill="${strapColor}" stroke="#0f172a"/>
    ${backCase}
    <circle cx="160" cy="88" r="32" fill="none" stroke="#eab308" stroke-width="1.8" stroke-dasharray="5 3"/>
    <path d="M128 88 A32 32 0 0 1 192 88 L160 88 Z" fill="#eab308" opacity="0.78"/>
    <circle cx="160" cy="88" r="9" fill="#cbd5e1" stroke="#334155" stroke-width="2"/>
    <text x="160" y="66" text-anchor="middle" font-size="7.5" font-weight="900" fill="#f8fafc">SAPPHIRE · 300M</text>
    <rect x="78" y="156" width="164" height="22" rx="6" fill="#020617" opacity="0.9" stroke="${cs.color}" stroke-width="1"/>
    <text x="160" y="171" text-anchor="middle" font-size="10" font-weight="800" fill="${cs.color}">GRABADO: “${eng}”</text>
  </svg>`;
}

export function renderBrandBadgeSVG(brand = {}) {
  const c = esc(brand.color || '#eab308');
  const a = esc(brand.accent || '#0f172a');
  const nm = esc(cleanText(brand.name, 14) || 'MI MARCA');
  const sym = brand.emblem === 'star' ? '★' : brand.emblem === 'bolt' ? '⚡' : brand.emblem === 'shield' ? '◆' : '♛';
  return `<svg viewBox="0 0 120 120" class="wl-brand-svg">
    <rect x="6" y="6" width="108" height="108" rx="22" fill="${a}" stroke="${c}" stroke-width="5"/>
    <text x="60" y="62" text-anchor="middle" font-size="42" fill="${c}">${sym}</text>
    <text x="60" y="96" text-anchor="middle" font-size="12" font-weight="900" fill="#f8fafc" font-family="Barlow Condensed, sans-serif">${nm}</text>
  </svg>`;
}

export function renderBrandBadgeBackSVG(brand = {}) {
  const c = esc(brand.color || '#eab308');
  const a = esc(brand.accent || '#0f172a');
  const nm = esc(cleanText(brand.name, 14) || 'MI MARCA');
  const lvl = Number(brand.level) || 1;
  return `<svg viewBox="0 0 120 120" class="wl-brand-svg">
    <rect x="6" y="6" width="108" height="108" rx="22" fill="#090d16" stroke="${c}" stroke-width="4" stroke-dasharray="6 3"/>
    <circle cx="60" cy="48" r="22" fill="${a}" stroke="${c}" stroke-width="2.5"/>
    <text x="60" y="53" text-anchor="middle" font-size="11" font-weight="900" fill="${c}">NV.${lvl}</text>
    <text x="60" y="84" text-anchor="middle" font-size="9.5" font-weight="800" fill="#f8fafc">${nm}</text>
    <text x="60" y="99" text-anchor="middle" font-size="7.5" font-weight="700" fill="#94a3b8">OFICIAL · 100%</text>
  </svg>`;
}

export function renderCustomRingSVG(cfg = {}) {
  const mt = RING_METALS.find((x) => x.id === cfg.metal) || RING_METALS[2];
  const sh = RING_SHAPES.find((x) => x.id === cfg.shape) || RING_SHAPES[2];
  const gm = RING_GEMS.find((x) => x.id === cfg.gem) || RING_GEMS[1];
  const fn = RING_FINGERS.find((x) => x.id === cfg.finger) || RING_FINGERS[3];
  const handTxt = cfg.hand === 'right' ? 'DER.' : 'IZQ.';
  const bandSw = cfg.bandWidth === 3 ? 20 : cfg.bandWidth === 1 ? 10 : 15;
  const eng = esc(cleanText(cfg.engraving, 12) || 'VIP');

  let topHead = '';
  if (sh.id === 'gothic_cross') {
    topHead = `<g transform="translate(160 64)">
      <path d="M-8 -22 Q0 -16 8 -22 L5 -7 L22 -7 Q16 0 22 7 L5 7 L8 22 Q0 16 -8 22 L-5 7 L-22 7 Q-16 0 -22 -7 L-5 -7 Z" fill="url(#rgMet)" stroke="${mt.dark}" stroke-width="2" stroke-linejoin="round"/>
      ${gm.color ? `<circle cx="0" cy="0" r="6.2" fill="${gm.color}" stroke="${mt.dark}" stroke-width="1.2"/><circle cx="-1.8" cy="-1.8" r="2" fill="${gm.hi}"/>` : ''}
    </g>`;
  } else if (sh.id === 'signet') {
    topHead = `<g transform="translate(160 66)">
      <rect x="-22" y="-14" width="44" height="28" rx="9" fill="url(#rgMet)" stroke="${mt.dark}" stroke-width="2.2"/>
      ${gm.color ? `<rect x="-12" y="-8" width="24" height="16" rx="5" fill="${gm.color}" stroke="${mt.dark}" stroke-width="1.2"/><line x1="-8" y1="-4" x2="-2" y2="4" stroke="${gm.hi}" stroke-width="1.8"/>` : `<text x="0" y="5" text-anchor="middle" font-size="11" font-weight="900" fill="${mt.dark}">${eng.slice(0, 3)}</text>`}
    </g>`;
  } else if (sh.id === 'champ') {
    topHead = `<g transform="translate(160 65)">
      <polygon points="-24,-14 24,-14 30,0 24,14 -24,14 -30,0" fill="url(#rgMet)" stroke="${mt.dark}" stroke-width="2.2"/>
      <polygon points="-16,-8 16,-8 20,0 16,8 -16,8 -20,0" fill="${gm.color || '#0ea5e9'}" stroke="${mt.hi}" stroke-width="1"/>
      <text x="0" y="4" text-anchor="middle" font-size="9.5" font-weight="900" fill="#0f172a">★</text>
      <circle cx="-22" cy="0" r="2" fill="#e0f2fe"/><circle cx="22" cy="0" r="2" fill="#e0f2fe"/>
    </g>`;
  } else if (sh.id === 'eternity') {
    const stones = [-44, -30, -15, 0, 15, 30, 44].map((dx, idx) =>
      `<circle cx="${160 + dx}" cy="${66 + Math.abs(idx - 3) * 2.5}" r="${gm.color ? 5.2 : 3.5}" fill="${gm.color || '#e0f2fe'}" stroke="${mt.dark}" stroke-width="1"/>`
    ).join('');
    topHead = `<g>${stones}</g>`;
  } else if (sh.id === 'double_band') {
    topHead = `<ellipse cx="160" cy="80" rx="54" ry="28" fill="none" stroke="${mt.hi}" stroke-width="7" opacity="0.88"/>
      ${gm.color ? `<polygon points="160,44 172,58 160,72 148,58" fill="${gm.color}" stroke="${mt.dark}" stroke-width="1.4"/><circle cx="158" cy="54" r="2.2" fill="${gm.hi}"/>` : ''}`;
  } else {
    topHead = `<g transform="translate(160 58)">
      <polygon points="-10,12 10,12 14,-2 -14,-2" fill="url(#rgMet)" stroke="${mt.dark}" stroke-width="1.4"/>
      <polygon points="0,-24 18,-4 0,10 -18,-4" fill="${gm.color || '#e0f2fe'}" stroke="${mt.dark}" stroke-width="1.6"/>
      <polygon points="0,-24 8,-4 0,0 -8,-4" fill="${gm.hi || '#ffffff'}" opacity="0.85"/>
    </g>`;
  }

  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Vista previa anillo">
    <defs>
      <radialGradient id="rgBg" cx="50%" cy="46%" r="65%">
        <stop offset="0%" stop-color="#1e293b"/><stop offset="100%" stop-color="#020617"/>
      </radialGradient>
      <linearGradient id="rgMet" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${mt.hi}"/><stop offset="45%" stop-color="${mt.color}"/><stop offset="100%" stop-color="${mt.dark}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="185" fill="url(#rgBg)"/>
    <ellipse cx="160" cy="148" rx="74" ry="10" fill="#000000" opacity="0.46"/>
    <ellipse cx="160" cy="104" rx="52" ry="38" fill="none" stroke="${mt.dark}" stroke-width="${bandSw + 4}"/>
    <ellipse cx="160" cy="104" rx="52" ry="38" fill="none" stroke="url(#rgMet)" stroke-width="${bandSw}"/>
    <ellipse cx="160" cy="104" rx="52" ry="38" fill="none" stroke="${mt.hi}" stroke-width="2" opacity="0.55"/>
    ${topHead}
    <rect x="10" y="10" width="142" height="20" rx="5" fill="#020617" opacity="0.78" stroke="${mt.color}" stroke-width="0.9"/>
    <text x="16" y="23.5" font-size="8.6" font-weight="800" fill="${mt.hi}">${esc(sh.name.toUpperCase())}</text>
    <rect x="206" y="10" width="104" height="20" rx="5" fill="#020617" opacity="0.78" stroke="${mt.color}" stroke-width="0.9"/>
    <text x="258" y="23.5" text-anchor="middle" font-size="8.4" font-weight="800" fill="#e2e8f0">${esc(fn.name.toUpperCase())} · ${handTxt}</text>
    <text x="160" y="175" text-anchor="middle" font-size="10.2" font-weight="700" fill="${mt.hi}" opacity="0.9">${esc(mt.name.toUpperCase())} · ${esc(gm.name.toUpperCase())}</text>
  </svg>`;
}

export function renderCustomRingBackSVG(cfg = {}) {
  const mt = RING_METALS.find((x) => x.id === cfg.metal) || RING_METALS[2];
  const eng = esc(cleanText(cfg.engraving, 12) || 'VIP');
  const mark = mt.id === 'platino' ? 'PT 950' : mt.id === 'plata' ? 'AG 925' : mt.id === 'onix' ? 'STEEL 316L' : 'AU 750 · 18K';
  return `<svg viewBox="0 0 320 185" class="wl-studio-svg" aria-label="Grabado interior anillo">
    <rect width="320" height="185" fill="#090d16"/>
    <ellipse cx="160" cy="94" rx="72" ry="50" fill="none" stroke="${mt.dark}" stroke-width="24"/>
    <ellipse cx="160" cy="94" rx="72" ry="50" fill="none" stroke="${mt.color}" stroke-width="18"/>
    <path d="M106 106 Q160 128 214 106" fill="none" stroke="${mt.dark}" stroke-width="2"/>
    <text x="160" y="88" text-anchor="middle" font-size="11" font-weight="900" fill="${mt.hi}" letter-spacing="1.5">GRABADO INTERIOR</text>
    <text x="160" y="108" text-anchor="middle" font-size="16" font-weight="900" fill="${mt.color}" font-family="Oswald, sans-serif">“${eng}”</text>
    <text x="160" y="168" text-anchor="middle" font-size="9.5" font-weight="800" fill="#94a3b8">${mark} · HECHO A MEDIDA</text>
  </svg>`;
}

