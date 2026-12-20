export type SurroundMode = 'paper' | 'n5' | 'darkroom';

export type HarmonyType =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'split-complementary'
  | 'tetradic'
  | 'monochromatic';

export type CvdType =
  | 'normal'
  | 'protanopia'
  | 'deuteranopia'
  | 'tritanopia'
  | 'achromatopsia';

export type AppliedContext =
  | 'editorial'
  | 'interface'
  | 'luxury-packaging'
  | 'film-grade'
  | 'interior'
  | 'poster';

export type ExperimentType =
  | 'simultaneous-contrast'
  | 'bezold'
  | 'munker-white'
  | 'afterimage';

export interface ColorCoordinates {
  input: string;
  hex: string;
  p3Css: string;
  rgb: { r: number; g: number; b: number };
  rgbFloat: { r: number; g: number; b: number };
  hsl: { h: number; s: number; l: number };
  hsv: { h: number; s: number; v: number };
  lab: { l: number; a: number; b: number };
  lch: { l: number; c: number; h: number };
  oklab: { l: number; a: number; b: number };
  oklch: { l: number; c: number; h: number };
  cmyk: { c: number; m: number; y: number; k: number };
  cct: number | null;
  luminance: number;
  inSrgb: boolean;
  inP3: boolean;
  wcagOnWhite: number;
  wcagOnBlack: number;
  idealTextHex: '#141413' | '#FFFFFF';
}

export interface ContrastMetrics {
  foreground: string;
  background: string;
  ratio: number;
  apcaLc: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
  suggestedForeground: string;
}

export type DirectiveType =
  | 'swatch'
  | 'palette'
  | 'wheel'
  | 'gradient'
  | 'scale'
  | 'saturation'
  | 'compare'
  | 'contrast'
  | 'experiment'
  | 'image-palette'
  | 'mix'
  | 'gamut'
  | 'cvd'
  | 'applied';

export interface VisualDirective {
  id: string;
  type: DirectiveType;
  params: Record<string, string>;
  raw: string;
}

export type ParsedSegment =
  | { kind: 'markdown'; content: string }
  | { kind: 'visual'; directive: VisualDirective };

export interface PaletteVersion {
  version: number;
  timestamp: number;
  note: string;
  colors: string[];
  proportions: number[];
}

export interface VisualArtifact {
  id: string;
  title: string;
  kind: 'palette' | 'swatch' | 'experiment' | 'applied';
  colors: string[];
  proportions: number[];
  harmony?: HarmonyType;
  context?: AppliedContext;
  createdAt: number;
  updatedAt: number;
  history: PaletteVersion[];
}

export interface ImageAnalysisSummary {
  width: number;
  height: number;
  dominantColors: Array<{ hex: string; percentage: number; oklch: { l: number; c: number; h: number } }>;
  luminanceHistogram: number[];
  averageLuminance: number;
  warmthRatio: number;
  averageChroma: number;
  dominantHueDeg: number;
}

export interface ImageAttachment {
  id: string;
  name: string;
  dataUrl: string;
  summary: ImageAnalysisSummary;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  image?: ImageAttachment;
  isStreaming?: boolean;
  isLocalComputation?: boolean;
  provider?: string;
  model?: string;
  error?: string;
}
