/**
 * 4 Championship Venue Themes + Full-Spectrum HSL Felt & Rail Customizer
 * + 5 Procedural Handcrafted Cue Designs
 */

export type VenueThemeId =
  | 'crucible_classic'
  | 'matchroom_championship'
  | 'seoul_carom_gp'
  | 'midnight_lounge_vip';

export type CueSkinId =
  | 'classic_maple'
  | 'carbon_pro'
  | 'pearl_inlay'
  | 'golden_dragon'
  | 'minimal_ivory';

export interface HSLColor {
  h: number; // 0..360
  s: number; // 0..100
  l: number; // 0..100
}

export interface VenueThemeSpec {
  id: VenueThemeId;
  name: string;
  subtitle: string;
  /** Primary Simonis cloth color (HSL) */
  feltHsl: HSLColor;
  /** Cushion rail frame color (HSL) */
  railHsl: HSLColor;
  /** Rail surface style */
  railStyle: 'mahogany' | 'matte_carbon' | 'brushed_silver' | 'smoked_walnut';
  /** Corner casting & metal accent hex */
  metalAccentHex: string;
  metalRoughness: number;
  /** Diamond sight inlay color */
  sightColorHex: string;
  /** Overhead studio light color temperature */
  keyLightHex: string;
  keyLightIntensity: number;
  hemiSkyHex: string;
  hemiGroundHex: string;
  /** Arena background & fog color */
  arenaBgHex: string;
  carpetHex: string;
  /** HUD accent tone */
  uiAccentHex: string;
}

export interface CueSkinSpec {
  id: CueSkinId;
  name: string;
  subtitle: string;
  shaftHex: string;
  forearmHex: string;
  inlayHex: string;
  wrapHex: string;
  buttCapHex: string;
  metalRingHex: string;
  shaftRoughness: number;
  buttRoughness: number;
}

export interface CustomAppearanceState {
  venueId: VenueThemeId;
  useCustomHsl: boolean;
  customFeltHsl: HSLColor;
  customRailHsl: HSLColor;
  cueSkinId: CueSkinId;
}

export const VENUE_THEMES: Record<VenueThemeId, VenueThemeSpec> = {
  crucible_classic: {
    id: 'crucible_classic',
    name: 'Crucible Classic',
    subtitle: 'Anh Quốc Cổ Điển · Nỉ Lục Bảo · Gỗ Gụ & Đồng Thau',
    feltHsl: { h: 152, s: 64, l: 24 },
    railHsl: { h: 16, s: 56, l: 17 },
    railStyle: 'mahogany',
    metalAccentHex: '#d4ab59',
    metalRoughness: 0.22,
    sightColorHex: '#f6edd4',
    keyLightHex: '#fff3dc',
    keyLightIntensity: 2.35,
    hemiSkyHex: '#8eb2c9',
    hemiGroundHex: '#251a12',
    arenaBgHex: '#0a0d0f',
    carpetHex: '#181414',
    uiAccentHex: '#d9b15f',
  },
  matchroom_championship: {
    id: 'matchroom_championship',
    name: 'Matchroom Championship',
    subtitle: 'Giải Quốc Tế · Simonis Tournament Blue · 5500K',
    feltHsl: { h: 204, s: 76, l: 33 },
    railHsl: { h: 218, s: 18, l: 12 },
    railStyle: 'matte_carbon',
    metalAccentHex: '#c8d2de',
    metalRoughness: 0.20,
    sightColorHex: '#e6f2ff',
    keyLightHex: '#f7fbff',
    keyLightIntensity: 2.45,
    hemiSkyHex: '#9ec5e8',
    hemiGroundHex: '#121822',
    arenaBgHex: '#070b12',
    carpetHex: '#101722',
    uiAccentHex: '#38bdf8',
  },
  seoul_carom_gp: {
    id: 'seoul_carom_gp',
    name: 'Seoul Carom Grand Prix',
    subtitle: 'Đấu Trường 3 Băng · Xanh Hoàng Gia · Khung Bạc LED',
    feltHsl: { h: 222, s: 68, l: 28 },
    railHsl: { h: 220, s: 14, l: 24 },
    railStyle: 'brushed_silver',
    metalAccentHex: '#e2e8f0',
    metalRoughness: 0.18,
    sightColorHex: '#fef3c7',
    keyLightHex: '#f8faff',
    keyLightIntensity: 2.45,
    hemiSkyHex: '#a5b4fc',
    hemiGroundHex: '#141726',
    arenaBgHex: '#080914',
    carpetHex: '#121424',
    uiAccentHex: '#f5c542',
  },
  midnight_lounge_vip: {
    id: 'midnight_lounge_vip',
    name: 'Midnight Lounge VIP',
    subtitle: 'Thượng Lưu · Nỉ Đỏ Rượu Vang · Gỗ Óc Chó & Vàng Hồng',
    feltHsl: { h: 350, s: 58, l: 23 },
    railHsl: { h: 24, s: 24, l: 13 },
    railStyle: 'smoked_walnut',
    metalAccentHex: '#d89b82',
    metalRoughness: 0.24,
    sightColorHex: '#f5e1d5',
    keyLightHex: '#ffeed9',
    keyLightIntensity: 2.25,
    hemiSkyHex: '#9aa7bf',
    hemiGroundHex: '#211517',
    arenaBgHex: '#0c090b',
    carpetHex: '#191215',
    uiAccentHex: '#e5a086',
  },
};

export const CUE_SKINS: Record<CueSkinId, CueSkinSpec> = {
  classic_maple: {
    id: 'classic_maple',
    name: 'Cổ Điển Maple',
    subtitle: 'Gỗ thích Canada · Tay cuốn chỉ lanh',
    shaftHex: '#e8d3ad',
    forearmHex: '#5a2b18',
    inlayHex: '#f3e3c2',
    wrapHex: '#1c1b19',
    buttCapHex: '#f0e7d6',
    metalRingHex: '#d4ab59',
    shaftRoughness: 0.34,
    buttRoughness: 0.16,
  },
  carbon_pro: {
    id: 'carbon_pro',
    name: 'Carbon Đen Pro',
    subtitle: 'Ngọn Carbon giảm bạt (Low-Deflection)',
    shaftHex: '#1e2229',
    forearmHex: '#12151a',
    inlayHex: '#38bdf8',
    wrapHex: '#0d0f13',
    buttCapHex: '#242933',
    metalRingHex: '#94a3b8',
    shaftRoughness: 0.26,
    buttRoughness: 0.22,
  },
  pearl_inlay: {
    id: 'pearl_inlay',
    name: 'Khảm Ngọc Trai',
    subtitle: 'Gỗ mun đen khảm xà cừ tinh xảo',
    shaftHex: '#ebd8b7',
    forearmHex: '#17171c',
    inlayHex: '#dbeafe',
    wrapHex: '#242228',
    buttCapHex: '#e2e8f0',
    metalRingHex: '#cbd5e1',
    shaftRoughness: 0.32,
    buttRoughness: 0.12,
  },
  golden_dragon: {
    id: 'golden_dragon',
    name: 'Rồng Vàng Hoàng Gia',
    subtitle: 'Sơn mài đỏ thẫm khắc chỉ vàng 24K',
    shaftHex: '#edd6ab',
    forearmHex: '#591318',
    inlayHex: '#f5c542',
    wrapHex: '#1c1212',
    buttCapHex: '#d4a238',
    metalRingHex: '#f3cf6d',
    shaftRoughness: 0.30,
    buttRoughness: 0.14,
  },
  minimal_ivory: {
    id: 'minimal_ivory',
    name: 'Tối Giản Trắng',
    subtitle: 'Phiên bản phòng tranh đương đại',
    shaftHex: '#f0e5d1',
    forearmHex: '#ebe7df',
    inlayHex: '#2c3340',
    wrapHex: '#c9c4ba',
    buttCapHex: '#20242c',
    metalRingHex: '#d8b467',
    shaftRoughness: 0.30,
    buttRoughness: 0.15,
  },
};

export function hslToCss(hsl: HSLColor, deltaL = 0, deltaS = 0): string {
  const h = ((hsl.h % 360) + 360) % 360;
  const s = Math.max(0, Math.min(100, hsl.s + deltaS));
  const l = Math.max(0, Math.min(100, hsl.l + deltaL));
  return `hsl(${h.toFixed(0)}, ${s.toFixed(0)}%, ${l.toFixed(0)}%)`;
}

export function hslToHex(hsl: HSLColor): string {
  const h = (((hsl.h % 360) + 360) % 360) / 360;
  const s = Math.max(0, Math.min(100, hsl.s)) / 100;
  const l = Math.max(0, Math.min(100, hsl.l)) / 100;
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  let r: number, g: number, b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function resolveVenueTheme(appearance: CustomAppearanceState): VenueThemeSpec {
  const base = VENUE_THEMES[appearance.venueId];
  if (!appearance.useCustomHsl) return base;
  return {
    ...base,
    feltHsl: { ...appearance.customFeltHsl },
    railHsl: { ...appearance.customRailHsl },
  };
}
