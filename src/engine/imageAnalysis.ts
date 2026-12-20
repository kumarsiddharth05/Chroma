import { converter, formatHex } from 'culori';
import type { ImageAnalysisSummary } from './types';

const toOklch = converter('oklch');

interface RgbSample {
  r: number;
  g: number;
  b: number;
}

/**
 * Performs browser-side k-means clustering, luminance histogramming, and temperature/chroma
 * extraction on raw Canvas ImageData pixels.
 */
export function analyzeImageData(imageData: ImageData): ImageAnalysisSummary {
  const { width, height, data } = imageData;
  const totalPixels = width * height;
  // Subsample cleanly to ~4000 pixels for instant (<15ms) k-means clustering
  const step = Math.max(1, Math.floor(totalPixels / 4000));
  const samples: RgbSample[] = [];
  const histogram = new Array<number>(16).fill(0);

  let lumSum = 0;
  let warmCount = 0;
  let chromaSum = 0;
  const hueBins = new Array<number>(36).fill(0);

  for (let i = 0; i < totalPixels; i += step) {
    const idx = i * 4;
    const a = data[idx + 3];
    if (a < 128) continue;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];

    samples.push({ r, g, b });

    // Relative luminance approximation
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    lumSum += lum;
    const bin = Math.min(15, Math.floor(lum * 16));
    histogram[bin]++;

    const oklch = toOklch({ mode: 'rgb', r: r / 255, g: g / 255, b: b / 255 });
    const c = oklch?.c ?? 0;
    const h = oklch?.h ?? 0;
    chromaSum += c;
    if (c > 0.025) {
      const hueIdx = Math.floor((((h % 360) + 360) % 360) / 10);
      hueBins[hueIdx] += c;
      // Warm hues roughly 0..105 deg and 330..360 deg in OKLCH
      if (h < 105 || h > 330) warmCount++;
    }
  }

  const count = Math.max(1, samples.length);
  const maxHist = Math.max(1, ...histogram);
  const normalizedHist = histogram.map((v) => Math.round((v / maxHist) * 100));

  let peakHueBin = 0;
  for (let i = 1; i < hueBins.length; i++) {
    if (hueBins[i] > hueBins[peakHueBin]) peakHueBin = i;
  }

  const clusters = kMeansRgb(samples, 5, 10);
  const dominantColors = clusters.map((cl) => {
    const hex = (
      formatHex({ mode: 'rgb', r: cl.r / 255, g: cl.g / 255, b: cl.b / 255 }) ?? '#808080'
    ).toUpperCase();
    const ok = toOklch(hex);
    return {
      hex,
      percentage: Math.round((cl.count / count) * 100),
      oklch: {
        l: Math.round((ok?.l ?? 0.5) * 1000) / 1000,
        c: Math.round((ok?.c ?? 0) * 1000) / 1000,
        h: Math.round(((ok?.h ?? 0) % 360 + 360) % 360),
      },
    };
  });

  return {
    width,
    height,
    dominantColors,
    luminanceHistogram: normalizedHist,
    averageLuminance: Math.round((lumSum / count) * 1000) / 1000,
    warmthRatio: Math.round((warmCount / count) * 100),
    averageChroma: Math.round((chromaSum / count) * 1000) / 1000,
    dominantHueDeg: peakHueBin * 10 + 5,
  };
}

function kMeansRgb(
  samples: RgbSample[],
  k: number,
  iterations: number
): Array<{ r: number; g: number; b: number; count: number }> {
  if (samples.length === 0) {
    return [{ r: 128, g: 128, b: 128, count: 1 }];
  }

  // Deterministic k-means++ style evenly spaced initialization (reproducible!)
  const centroids: RgbSample[] = [];
  for (let i = 0; i < k; i++) {
    const idx = Math.min(samples.length - 1, Math.floor(((i + 0.5) / k) * samples.length));
    centroids.push({ ...samples[idx] });
  }

  const counts = new Array<number>(k).fill(0);

  for (let iter = 0; iter < iterations; iter++) {
    const sums = Array.from({ length: k }, () => ({ r: 0, g: 0, b: 0, n: 0 }));
    for (const s of samples) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let j = 0; j < k; j++) {
        const dr = s.r - centroids[j].r;
        const dg = s.g - centroids[j].g;
        const db = s.b - centroids[j].b;
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) {
          bestDist = d;
          bestIdx = j;
        }
      }
      sums[bestIdx].r += s.r;
      sums[bestIdx].g += s.g;
      sums[bestIdx].b += s.b;
      sums[bestIdx].n += 1;
    }

    for (let j = 0; j < k; j++) {
      if (sums[j].n > 0) {
        centroids[j].r = Math.round(sums[j].r / sums[j].n);
        centroids[j].g = Math.round(sums[j].g / sums[j].n);
        centroids[j].b = Math.round(sums[j].b / sums[j].n);
      }
      counts[j] = sums[j].n;
    }
  }

  return centroids
    .map((c, idx) => ({ ...c, count: counts[idx] }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
}

/**
 * Selective hue replacement on Canvas ImageData pixels while preserving luminance and saturation.
 */
export function applySelectiveHueShift(
  source: ImageData,
  targetHueDeg: number,
  replaceHueDeg: number,
  toleranceDeg = 55,
  strength = 1
): ImageData {
  const out = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
  const data = out.data;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 10) continue;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    const l = (max + min) / 2;

    if (d < 0.03) continue; // skip true neutrals

    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;

    const dist = Math.abs(((h - targetHueDeg + 540) % 360) - 180);
    if (dist <= toleranceDeg) {
      const falloff = (1 - dist / toleranceDeg) * strength;
      const hueDiff = ((replaceHueDeg - targetHueDeg + 540) % 360) - 180;
      const newH = ((h + hueDiff * falloff) % 360 + 360) % 360;
      const [nr, ng, nb] = hslToRgb255(newH, s, l);
      data[i] = nr;
      data[i + 1] = ng;
      data[i + 2] = nb;
    }
  }
  return out;
}

function hslToRgb255(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}
