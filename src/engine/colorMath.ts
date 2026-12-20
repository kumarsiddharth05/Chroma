import {
  clampChroma,
  converter,
  differenceCiede2000,
  formatHex,
  inGamut,
  interpolate,
  parse,
  wcagContrast,
  wcagLuminance,
  type Oklch,
} from 'culori';
import type {
  ColorCoordinates,
  ContrastMetrics,
  CvdType,
  HarmonyType,
} from './types';

const toRgb = converter('rgb');
const toP3 = converter('p3');
const toHsl = converter('hsl');
const toHsv = converter('hsv');
const toLab = converter('lab');
const toLch = converter('lch');
const toOklab = converter('oklab');
const toOklch = converter('oklch');

const isInSrgb = inGamut('rgb');
const isInP3 = inGamut('p3');
const deltaE2000 = differenceCiede2000();

/** Curated historical pigments and artistic colour names beyond standard CSS keywords */
export const HISTORICAL_PIGMENTS: Record<string, string> = {
  'ultramarine': '#120A8F',
  'french ultramarine': '#1E2F97',
  'klein blue': '#002FA7',
  'international klein blue': '#002FA7',
  'burnt sienna': '#B7410E',
  'raw sienna': '#D68A59',
  'burnt umber': '#4A3222',
  'raw umber': '#826644',
  'yellow ochre': '#C89D3C',
  'ochre': '#CC7722',
  'verdigris': '#43B3AE',
  'viridian': '#40826D',
  'prussian blue': '#003153',
  'cobalt blue': '#0047AB',
  'cerulean': '#007BA7',
  'cadmium red': '#E30022',
  'cadmium yellow': '#FFF600',
  'vermilion': '#E34234',
  'cinnabar': '#E44D2E',
  'tyrian purple': '#66023C',
  'lead white': '#F4F1EA',
  'titanium white': '#FAFAFA',
  'ivory black': '#23201E',
  'lamp black': '#1C1C1B',
  'celadon': '#ACE1AF',
  'terracotta': '#C86446',
  'paynes grey': '#536878',
  "payne's grey": '#536878',
  'sepia': '#704214',
  'carmine': '#960018',
  'alizarin crimson': '#E32636',
  'naples yellow': '#FADA5E',
  'malachite': '#0BDA51',
  'lapis lazuli': '#26619C',
  'indigo': '#2B3A67',
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function round(v: number, digits = 3): number {
  const factor = 10 ** digits;
  return Math.round(v * factor) / factor;
}

function normalizeHue(h: number | undefined): number {
  if (typeof h !== 'number' || Number.isNaN(h)) return 0;
  const mod = h % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Resolves hex, CSS colour strings, or historical pigment names to a canonical #RRGGBB string.
 * Returns null if unparseable.
 */
export function parseColorToHex(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  const pigment = HISTORICAL_PIGMENTS[trimmed.toLowerCase()];
  if (pigment) return pigment;

  // Bare 6-char or 3-char hex without '#'
  const candidate = /^[0-9a-fA-F]{6}$|^[0-9a-fA-F]{3}$/.test(trimmed)
    ? `#${trimmed}`
    : trimmed;

  const parsed = parse(candidate);
  if (!parsed) return null;

  const clamped = clampChroma(parsed, 'oklch');
  const hex = formatHex(clamped);
  return hex ? hex.toUpperCase() : null;
}

/**
 * Full deterministic colourimetric breakdown using D65 / 2-degree standard observer assumptions.
 */
export function analyzeColor(input: string): ColorCoordinates {
  const cleaned = input.trim();
  const pigment = HISTORICAL_PIGMENTS[cleaned.toLowerCase()];
  const candidate = pigment
    ? pigment
    : /^[0-9a-fA-F]{6}$|^[0-9a-fA-F]{3}$/.test(cleaned)
      ? `#${cleaned}`
      : cleaned;

  const parsed = parse(candidate) ?? parse('#808080')!;
  const inSrgb = isInSrgb(parsed);
  const inP3 = isInP3(parsed);

  const clampedSrgb = clampChroma(parsed, 'oklch');
  const hex = (formatHex(clampedSrgb) ?? '#808080').toUpperCase();

  const rgb = toRgb(clampedSrgb);
  const p3 = toP3(parsed);
  const hsl = toHsl(clampedSrgb);
  const hsv = toHsv(clampedSrgb);
  const lab = toLab(parsed);
  const lch = toLch(parsed);
  const oklab = toOklab(parsed);
  const oklch = toOklch(parsed);

  const r = clamp01(rgb.r ?? 0);
  const g = clamp01(rgb.g ?? 0);
  const b = clamp01(rgb.b ?? 0);

  // Naïve uncalibrated CMYK (GCR=100%, explicit disclaimer in UI)
  const k = 1 - Math.max(r, g, b);
  const c = k >= 0.999 ? 0 : (1 - r - k) / (1 - k);
  const m = k >= 0.999 ? 0 : (1 - g - k) / (1 - k);
  const y = k >= 0.999 ? 0 : (1 - b - k) / (1 - k);

  // McCamy's CCT approximation from CIE 1931 xy chromaticity
  const cct = estimateCctKelvin(r, g, b);

  const lum = wcagLuminance(clampedSrgb);
  const wcagOnWhite = round(wcagContrast(clampedSrgb, '#FFFFFF'), 2);
  const wcagOnBlack = round(wcagContrast(clampedSrgb, '#000000'), 2);

  return {
    input: cleaned,
    hex,
    p3Css: `color(display-p3 ${round(p3.r ?? r, 4)} ${round(p3.g ?? g, 4)} ${round(p3.b ?? b, 4)})`,
    rgb: {
      r: Math.round(r * 255),
      g: Math.round(g * 255),
      b: Math.round(b * 255),
    },
    rgbFloat: { r: round(r, 4), g: round(g, 4), b: round(b, 4) },
    hsl: {
      h: Math.round(normalizeHue(hsl.h)),
      s: Math.round((hsl.s ?? 0) * 100),
      l: Math.round((hsl.l ?? 0) * 100),
    },
    hsv: {
      h: Math.round(normalizeHue(hsv.h)),
      s: Math.round((hsv.s ?? 0) * 100),
      v: Math.round((hsv.v ?? 0) * 100),
    },
    lab: {
      l: round(lab.l ?? 0, 2),
      a: round(lab.a ?? 0, 2),
      b: round(lab.b ?? 0, 2),
    },
    lch: {
      l: round(lch.l ?? 0, 2),
      c: round(lch.c ?? 0, 2),
      h: Math.round(normalizeHue(lch.h)),
    },
    oklab: {
      l: round(oklab.l ?? 0, 4),
      a: round(oklab.a ?? 0, 4),
      b: round(oklab.b ?? 0, 4),
    },
    oklch: {
      l: round(oklch.l ?? 0, 4),
      c: round(oklch.c ?? 0, 4),
      h: round(normalizeHue(oklch.h), 1),
    },
    cmyk: {
      c: Math.round(c * 100),
      m: Math.round(m * 100),
      y: Math.round(y * 100),
      k: Math.round(k * 100),
    },
    cct,
    luminance: round(lum, 4),
    inSrgb,
    inP3,
    wcagOnWhite,
    wcagOnBlack,
    idealTextHex: wcagOnBlack >= wcagOnWhite ? '#141413' : '#FFFFFF',
  };
}

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function linearToSrgbChannel(c: number): number {
  const clamped = clamp01(c);
  return clamped <= 0.0031308
    ? 12.92 * clamped
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

/** McCamy (1992) CCT approximation from linear sRGB -> CIE XYZ -> xy */
export function estimateCctKelvin(r: number, g: number, b: number): number | null {
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);
  const X = 0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb;
  const Y = 0.2126729 * lr + 0.7151522 * lg + 0.0721750 * lb;
  const Z = 0.0193339 * lr + 0.1191920 * lg + 0.9503041 * lb;
  const sum = X + Y + Z;
  if (sum <= 0.0001) return null;
  const x = X / sum;
  const y = Y / sum;
  const n = (x - 0.3320) / (0.1858 - y);
  const cct = 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33;
  if (!Number.isFinite(cct) || cct < 1000 || cct > 25000) return null;
  return Math.round(cct);
}

/**
 * WCAG 2.1 + simplified APCA (SAPC W3) perceptual contrast calculation.
 */
export function computeContrast(fgInput: string, bgInput: string): ContrastMetrics {
  const fg = parseColorToHex(fgInput) ?? '#141413';
  const bg = parseColorToHex(bgInput) ?? '#FFFFFF';
  const ratio = round(wcagContrast(fg, bg), 2);
  const apcaLc = round(computeApcaLc(fg, bg), 1);

  const suggestedForeground = suggestAccessibleForeground(fg, bg, 4.5);

  return {
    foreground: fg,
    background: bg,
    ratio,
    apcaLc,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3.0,
    aaaNormal: ratio >= 7.0,
    aaaLarge: ratio >= 4.5,
    suggestedForeground,
  };
}

function computeApcaLc(fgHex: string, bgHex: string): number {
  const fgRgb = toRgb(fgHex);
  const bgRgb = toRgb(bgHex);
  if (!fgRgb || !bgRgb) return 0;

  const lum = (rgb: { r?: number; g?: number; b?: number }) => {
    const r = clamp01(rgb.r ?? 0) ** 2.4;
    const g = clamp01(rgb.g ?? 0) ** 2.4;
    const b = clamp01(rgb.b ?? 0) ** 2.4;
    let y = 0.2126729 * r + 0.7151522 * g + 0.0721750 * b;
    if (y < 0.022) y += (0.022 - y) ** 1.414;
    return y;
  };

  const txtY = lum(fgRgb);
  const bgY = lum(bgRgb);
  if (Math.abs(bgY - txtY) < 0.0005) return 0;

  if (bgY > txtY) {
    const sapc = (bgY ** 0.56 - txtY ** 0.57) * 1.14;
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  } else {
    const sapc = (bgY ** 0.65 - txtY ** 0.62) * 1.14;
    return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
  }
}

/**
 * Finds the nearest OKLCH lightness that satisfies target WCAG contrast while keeping hue and chroma intact.
 */
export function suggestAccessibleForeground(
  fgHex: string,
  bgHex: string,
  targetRatio = 4.5
): string {
  if (wcagContrast(fgHex, bgHex) >= targetRatio) return fgHex;
  const fgOklch = toOklch(fgHex) ?? { mode: 'oklch', l: 0.5, c: 0, h: 0 };
  const bgLum = wcagLuminance(bgHex);
  const goDarker = bgLum > 0.18;

  let bestHex = goDarker ? '#141413' : '#FFFFFF';
  let minDist = Infinity;

  for (let i = 0; i <= 100; i++) {
    const l = i / 100;
    const candidate: Oklch = {
      mode: 'oklch',
      l,
      c: fgOklch.c ?? 0,
      h: fgOklch.h ?? 0,
    };
    const hex = formatHex(clampChroma(candidate, 'oklch'))?.toUpperCase();
    if (!hex) continue;
    if (wcagContrast(hex, bgHex) >= targetRatio) {
      const dist = Math.abs(l - (fgOklch.l ?? 0.5));
      if (dist < minDist) {
        minDist = dist;
        bestHex = hex;
      }
    }
  }
  return bestHex;
}

export function computeDeltaE2000(aInput: string, bInput: string): {
  deltaE: number;
  interpretation: string;
} {
  const a = parseColorToHex(aInput) ?? '#808080';
  const b = parseColorToHex(bInput) ?? '#808080';
  const de = round(deltaE2000(a, b), 2);
  let interpretation = 'Distinct chromatic separation';
  if (de < 1) interpretation = 'Imperceptible difference (< 1.0 JND)';
  else if (de < 2.3) interpretation = 'Just noticeable under close comparison';
  else if (de < 5) interpretation = 'Perceptibly distinct yet closely related';
  else if (de < 12) interpretation = 'Clearly separated colours';
  else if (de >= 35) interpretation = 'High perceptual contrast';
  return { deltaE: de, interpretation };
}

export function oklchToHex(l: number, c: number, h: number): string {
  const color: Oklch = {
    mode: 'oklch',
    l: clamp01(l),
    c: Math.max(0, c),
    h: normalizeHue(h),
  };
  return (formatHex(clampChroma(color, 'oklch')) ?? '#808080').toUpperCase();
}

export function generateHarmony(
  baseInput: string,
  harmony: HarmonyType,
  count = 5
): string[] {
  const baseHex = parseColorToHex(baseInput) ?? '#B7410E';
  const base = toOklch(baseHex) ?? { mode: 'oklch', l: 0.55, c: 0.14, h: 35 };
  const l = base.l ?? 0.55;
  const c = Math.max(0.03, base.c ?? 0.1);
  const h = normalizeHue(base.h);

  const raw: string[] = [];
  switch (harmony) {
    case 'complementary': {
      raw.push(
        baseHex,
        oklchToHex(Math.min(0.92, l + 0.24), c * 0.55, h),
        oklchToHex(Math.max(0.22, l - 0.18), c * 0.8, h),
        oklchToHex(l, c, h + 180),
        oklchToHex(Math.min(0.9, l + 0.2), c * 0.6, h + 180)
      );
      break;
    }
    case 'analogous': {
      const offsets = [-36, -18, 0, 18, 36];
      for (let i = 0; i < offsets.length; i++) {
        const lShift = (i - 2) * 0.04;
        raw.push(oklchToHex(clamp01(l + lShift), c * (i === 2 ? 1 : 0.88), h + offsets[i]));
      }
      break;
    }
    case 'triadic': {
      raw.push(
        baseHex,
        oklchToHex(Math.min(0.88, l + 0.18), c * 0.65, h),
        oklchToHex(l, c * 0.92, h + 120),
        oklchToHex(l, c * 0.92, h + 240),
        oklchToHex(Math.max(0.2, l - 0.24), c * 0.45, h + 240)
      );
      break;
    }
    case 'split-complementary': {
      raw.push(
        baseHex,
        oklchToHex(Math.min(0.9, l + 0.22), c * 0.5, h),
        oklchToHex(l, c * 0.9, h + 150),
        oklchToHex(l, c * 0.9, h + 210),
        oklchToHex(Math.max(0.22, l - 0.22), c * 0.6, h + 180)
      );
      break;
    }
    case 'tetradic': {
      raw.push(
        baseHex,
        oklchToHex(l, c * 0.9, h + 90),
        oklchToHex(l, c * 0.9, h + 180),
        oklchToHex(l, c * 0.9, h + 270),
        oklchToHex(0.93, 0.015, h)
      );
      break;
    }
    case 'monochromatic': {
      const lightnessSteps = [0.92, 0.74, l, Math.max(0.28, l - 0.18), 0.18];
      for (const ls of lightnessSteps) {
        const chromaScale = ls > 0.85 || ls < 0.22 ? 0.45 : 0.95;
        raw.push(oklchToHex(ls, c * chromaScale, h));
      }
      break;
    }
  }

  return raw.slice(0, Math.max(2, Math.min(8, count)));
}

export function generateTonalScale(
  baseInput: string,
  space: 'oklch' | 'lab' | 'hsl' = 'oklch',
  steps = 9
): Array<{ step: number; hex: string; lightness: number }> {
  const baseHex = parseColorToHex(baseInput) ?? '#B7410E';
  const count = Math.max(3, Math.min(15, steps));
  const result: Array<{ step: number; hex: string; lightness: number }> = [];

  if (space === 'hsl') {
    const hsl = toHsl(baseHex) ?? { mode: 'hsl', h: 0, s: 0.5, l: 0.5 };
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const l = 0.95 - t * 0.8;
      const hex = (formatHex({ mode: 'hsl', h: hsl.h ?? 0, s: hsl.s ?? 0, l }) ?? baseHex).toUpperCase();
      result.push({ step: (i + 1) * 100, hex, lightness: round(l, 2) });
    }
    return result;
  }

  if (space === 'lab') {
    const lch = toLch(baseHex) ?? { mode: 'lch', l: 50, c: 30, h: 30 };
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const l = 95 - t * 78;
      const bell = Math.sin(Math.PI * (0.15 + 0.7 * t));
      const hex = (
        formatHex(clampChroma({ mode: 'lch', l, c: (lch.c ?? 20) * (0.35 + 0.65 * bell), h: lch.h ?? 0 }, 'lch')) ??
        baseHex
      ).toUpperCase();
      result.push({ step: (i + 1) * 100, hex, lightness: round(l, 1) });
    }
    return result;
  }

  const oklch = toOklch(baseHex) ?? { mode: 'oklch', l: 0.55, c: 0.14, h: 35 };
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const l = 0.96 - t * 0.8;
    const chromaEnvelope = 0.32 + 0.68 * Math.sin(Math.PI * clamp01(0.1 + 0.8 * t));
    const hex = oklchToHex(l, (oklch.c ?? 0.1) * chromaEnvelope, oklch.h ?? 0);
    result.push({ step: (i + 1) * 100, hex, lightness: round(l, 3) });
  }
  return result;
}

export function generateSaturationScale(baseInput: string, steps = 7): string[] {
  const baseHex = parseColorToHex(baseInput) ?? '#B7410E';
  const oklch = toOklch(baseHex) ?? { mode: 'oklch', l: 0.55, c: 0.14, h: 35 };
  const l = oklch.l ?? 0.55;
  const h = oklch.h ?? 0;
  // Find maximum sRGB chroma at this lightness & hue
  const maxC = (toOklch(clampChroma({ mode: 'oklch', l, c: 0.4, h }, 'oklch'))?.c) ?? 0.25;
  const count = Math.max(3, Math.min(11, steps));
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    out.push(oklchToHex(l, maxC * t, h));
  }
  return out;
}

export function interpolateGradient(
  fromInput: string,
  toInput: string,
  space: 'srgb' | 'lab' | 'oklch' = 'oklch',
  steps = 11
): string[] {
  const from = parseColorToHex(fromInput) ?? '#1E3A8A';
  const to = parseColorToHex(toInput) ?? '#F59E0B';
  const mode = space === 'srgb' ? 'rgb' : space;
  const interp = interpolate([from, to], mode);
  const count = Math.max(3, Math.min(25, steps));
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const c = interp(t);
    const hex = formatHex(clampChroma(c, 'oklch'))?.toUpperCase() ?? from;
    out.push(hex);
  }
  return out;
}

/**
 * Computes Additive (Linear sRGB), Subtractive Pigment (Kubelka-Munk K/S spectral model),
 * and Perceptual (OKLab) mixing side-by-side.
 *
 * Explicit physical assumption:
 * - Additive assumes emissive sRGB primaries under D65.
 * - Subtractive approximates physical pigment scattering/absorption using a 7-band visible
 *   reflectance spectrum reconstructed from sRGB, mixed via Kubelka-Munk (1 - R)^2 / (2R).
 */
export function mixColors(
  aInput: string,
  bInput: string,
  ratio = 0.5
): {
  a: string;
  b: string;
  ratio: number;
  additive: string;
  subtractive: string;
  perceptual: string;
} {
  const a = parseColorToHex(aInput) ?? '#0038A8';
  const b = parseColorToHex(bInput) ?? '#FFD700';
  const t = clamp01(ratio);

  const rgbA = toRgb(a)!;
  const rgbB = toRgb(b)!;

  // 1. Additive Linear sRGB
  const linA = [
    srgbChannelToLinear(clamp01(rgbA.r ?? 0)),
    srgbChannelToLinear(clamp01(rgbA.g ?? 0)),
    srgbChannelToLinear(clamp01(rgbA.b ?? 0)),
  ];
  const linB = [
    srgbChannelToLinear(clamp01(rgbB.r ?? 0)),
    srgbChannelToLinear(clamp01(rgbB.g ?? 0)),
    srgbChannelToLinear(clamp01(rgbB.b ?? 0)),
  ];
  const addRgb = [
    linearToSrgbChannel(linA[0] * (1 - t) + linB[0] * t),
    linearToSrgbChannel(linA[1] * (1 - t) + linB[1] * t),
    linearToSrgbChannel(linA[2] * (1 - t) + linB[2] * t),
  ];
  const additive = (
    formatHex({ mode: 'rgb', r: addRgb[0], g: addRgb[1], b: addRgb[2] }) ?? a
  ).toUpperCase();

  // 2. Subtractive Pigment via 7-band Kubelka-Munk reflectance approximation
  const specA = linearRgbTo7BandReflectance(linA[0], linA[1], linA[2]);
  const specB = linearRgbTo7BandReflectance(linB[0], linB[1], linB[2]);
  const mixedSpec = specA.map((rA, idx) => {
    const rB = specB[idx];
    const ksA = (1 - rA) ** 2 / (2 * rA);
    const ksB = (1 - rB) ** 2 / (2 * rB);
    const ksMix = ksA * (1 - t) + ksB * t;
    return 1 + ksMix - Math.sqrt(ksMix * ksMix + 2 * ksMix);
  });
  const subLin = reflectance7BandToLinearRgb(mixedSpec);
  const subtractive = (
    formatHex(
      clampChroma(
        {
          mode: 'rgb',
          r: linearToSrgbChannel(subLin[0]),
          g: linearToSrgbChannel(subLin[1]),
          b: linearToSrgbChannel(subLin[2]),
        },
        'oklch'
      )
    ) ?? a
  ).toUpperCase();

  // 3. Perceptual OKLab
  const oklabInterp = interpolate([a, b], 'oklab');
  const perceptual = (
    formatHex(clampChroma(oklabInterp(t), 'oklch')) ?? a
  ).toUpperCase();

  return { a, b, ratio: round(t, 2), additive, subtractive, perceptual };
}

// Smooth spectral basis across 7 visible bands (420nm..660nm)
// Blue pigment absorbs red/yellow and retains a cyan-green tail (~505-545nm);
// Yellow pigment absorbs violet/blue (<490nm) strongly and reflects green+red (530-660nm).
function linearRgbTo7BandReflectance(r: number, g: number, b: number): number[] {
  const bases = [
    [0.01, 0.02, 0.97], // 430nm Violet-Blue
    [0.01, 0.08, 0.91], // 465nm Blue
    [0.02, 0.42, 0.56], // 505nm Cyan-Green overlap
    [0.08, 0.76, 0.16], // 545nm Green
    [0.42, 0.55, 0.03], // 580nm Yellow-Green
    [0.84, 0.15, 0.01], // 615nm Orange-Red
    [0.96, 0.04, 0.00], // 655nm Deep Red
  ];
  return bases.map(([wr, wg, wb]) => {
    const refl = wr * r + wg * g + wb * b;
    return Math.max(0.004, Math.min(0.992, refl));
  });
}

function reflectance7BandToLinearRgb(bands: number[]): [number, number, number] {
  const r =
    0.00 * bands[0] +
    0.00 * bands[1] +
    0.02 * bands[2] +
    0.06 * bands[3] +
    0.22 * bands[4] +
    0.35 * bands[5] +
    0.35 * bands[6];
  const g =
    0.01 * bands[0] +
    0.04 * bands[1] +
    0.18 * bands[2] +
    0.48 * bands[3] +
    0.24 * bands[4] +
    0.04 * bands[5] +
    0.01 * bands[6];
  const b =
    0.52 * bands[0] +
    0.42 * bands[1] +
    0.06 * bands[2] +
    0.00 * bands[3] +
    0.00 * bands[4] +
    0.00 * bands[5] +
    0.00 * bands[6];

  return [clamp01(r), clamp01(g), clamp01(b)];
}

/**
 * Viénot / Brettel 1997 linear-RGB Colour Vision Deficiency matrices.
 */
export function simulateCvd(input: string, type: CvdType): string {
  const hex = parseColorToHex(input) ?? '#808080';
  if (type === 'normal') return hex;
  const rgb = toRgb(hex)!;
  const r = srgbChannelToLinear(clamp01(rgb.r ?? 0));
  const g = srgbChannelToLinear(clamp01(rgb.g ?? 0));
  const b = srgbChannelToLinear(clamp01(rgb.b ?? 0));

  let nr = r;
  let ng = g;
  let nb = b;

  if (type === 'protanopia') {
    nr = 0.152286 * r + 1.052583 * g - 0.204868 * b;
    ng = 0.114503 * r + 0.786281 * g + 0.099216 * b;
    nb = -0.003882 * r - 0.048116 * g + 1.051998 * b;
  } else if (type === 'deuteranopia') {
    nr = 0.367322 * r + 0.860646 * g - 0.227968 * b;
    ng = 0.280085 * r + 0.672501 * g + 0.047413 * b;
    nb = -0.011820 * r + 0.042940 * g + 0.968881 * b;
  } else if (type === 'tritanopia') {
    nr = 1.255528 * r - 0.076749 * g - 0.178779 * b;
    ng = -0.078411 * r + 0.930809 * g + 0.147602 * b;
    nb = 0.004733 * r + 0.691367 * g + 0.303900 * b;
  } else if (type === 'achromatopsia') {
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    nr = y;
    ng = y;
    nb = y;
  }

  return (
    formatHex({
      mode: 'rgb',
      r: linearToSrgbChannel(nr),
      g: linearToSrgbChannel(ng),
      b: linearToSrgbChannel(nb),
    }) ?? hex
  ).toUpperCase();
}

/**
 * Deterministic palette transformation for conversational memory modifications
 * (e.g., "make the third colour warmer", "reduce saturation", "make brighter").
 */
export function shiftPalette(
  colors: string[],
  opts: {
    warmthDelta?: number; // positive = shift hue toward 45deg warm amber; negative = shift toward 240deg cool blue
    chromaScale?: number; // multiplier e.g. 0.75
    lightnessDelta?: number; // e.g. +0.08
    targetIndex?: number; // 0-based index, or undefined for whole palette
  }
): string[] {
  return colors.map((hex, idx) => {
    if (opts.targetIndex !== undefined && idx !== opts.targetIndex) return hex;
    const c = toOklch(hex);
    if (!c) return hex;
    let h = normalizeHue(c.h);
    let chroma = c.c ?? 0;
    let l = c.l ?? 0.5;

    if (opts.warmthDelta && opts.warmthDelta !== 0) {
      const targetHue = opts.warmthDelta > 0 ? 48 : 235;
      const diff = ((targetHue - h + 540) % 360) - 180;
      const strength = Math.min(0.65, Math.abs(opts.warmthDelta));
      h = normalizeHue(h + diff * strength);
      if (chroma < 0.03) chroma = 0.04;
    }

    if (opts.chromaScale !== undefined) {
      chroma = Math.max(0, chroma * opts.chromaScale);
    }

    if (opts.lightnessDelta !== undefined) {
      l = Math.max(0.06, Math.min(0.96, l + opts.lightnessDelta));
    }

    return oklchToHex(l, chroma, h);
  });
}

export function exportPaletteFormats(colors: string[], title = 'chroma-palette'): {
  css: string;
  json: string;
  svg: string;
  hexList: string;
} {
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'palette';
  const cssLines = colors.map((hex, i) => {
    const info = analyzeColor(hex);
    return `  --${slug}-${i + 1}: ${hex}; /* oklch(${info.oklch.l} ${info.oklch.c} ${info.oklch.h}) */`;
  });
  const css = `:root {\n${cssLines.join('\n')}\n}`;

  const jsonObj = {
    name: title,
    colors: colors.map((hex, i) => {
      const info = analyzeColor(hex);
      return {
        index: i + 1,
        hex,
        rgb: info.rgb,
        oklch: info.oklch,
        lab: info.lab,
      };
    }),
  };
  const json = JSON.stringify(jsonObj, null, 2);

  const width = colors.length * 120;
  const rects = colors
    .map(
      (hex, i) =>
        `<rect x="${i * 120}" y="0" width="120" height="140" fill="${hex}" />` +
        `<text x="${i * 120 + 12}" y="164" font-family="monospace" font-size="12" fill="#141413">${hex}</text>`
    )
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="180" viewBox="0 0 ${width} 180"><rect width="${width}" height="180" fill="#ffffff"/>${rects}</svg>`;

  return {
    css,
    json,
    svg,
    hexList: colors.join(', '),
  };
}
