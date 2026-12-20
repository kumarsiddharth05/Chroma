import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Sparkles } from 'lucide-react';
import { clampChroma, formatHex, inGamut } from 'culori';
import {
  analyzeColor,
  computeContrast,
  computeDeltaE2000,
  parseColorToHex,
  simulateCvd,
} from '../../engine/colorMath';
import type { CvdType } from '../../engine/types';
import { SpecimenFrame } from './SpecimenFrame';

const isInSrgb = inGamut('rgb');
const isInP3 = inGamut('p3');

export function ContrastDemo({
  foreground,
  background,
}: {
  foreground: string;
  background: string;
}) {
  const [fg, setFg] = useState(() => parseColorToHex(foreground) ?? '#FFFFFF');
  const [bg, setBg] = useState(() => parseColorToHex(background) ?? '#B7410E');

  const metrics = useMemo(() => computeContrast(fg, bg), [fg, bg]);

  return (
    <SpecimenFrame
      title="Contrast & Readability Laboratory"
      meta={`WCAG 2.1 Ratio ${metrics.ratio}:1 · APCA Perceptual Contrast Lc ${metrics.apcaLc}`}
      testId="contrast-demo"
      actions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFg(bg);
              setBg(fg);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-hairline)] rounded hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeftRight className="w-3 h-3" />
            <span>Swap</span>
          </button>
          {!metrics.aaNormal && (
            <button
              type="button"
              onClick={() => setFg(metrics.suggestedForeground)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[var(--accent-ink)] text-[var(--accent-fg)] rounded hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3 h-3" />
              <span>Snap to AA ({metrics.suggestedForeground})</span>
            </button>
          )}
        </div>
      }
    >
      <div
        className="p-6 rounded border border-[var(--border-hairline)] transition-colors"
        style={{ backgroundColor: bg, color: fg }}
      >
        <div className="font-display text-2xl font-medium leading-tight">
          Perception precedes measurement.
        </div>
        <p className="text-sm leading-relaxed mt-2 max-w-xl opacity-95">
          Typography legibility depends on luminance contrast, stroke weight, and surrounding field adaptation—never hue alone.
        </p>
        <div className="font-mono-tabular text-xs mt-3 opacity-85">
          12px Technical Specimen · FG {fg} on BG {bg}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
        <label className="flex items-center justify-between gap-3 px-3 py-2 rounded border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--ink-secondary)]">Foreground Ink</span>
          <div className="flex items-center gap-2">
            <span className="font-mono-tabular text-xs font-medium">{fg}</span>
            <input
              type="color"
              aria-label="Foreground colour"
              value={fg}
              onChange={(e) => setFg(e.target.value.toUpperCase())}
              className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
            />
          </div>
        </label>
        <label className="flex items-center justify-between gap-3 px-3 py-2 rounded border border-[var(--border-hairline)]">
          <span className="text-xs text-[var(--ink-secondary)]">Background Surface</span>
          <div className="flex items-center gap-2">
            <span className="font-mono-tabular text-xs font-medium">{bg}</span>
            <input
              type="color"
              aria-label="Background colour"
              value={bg}
              onChange={(e) => setBg(e.target.value.toUpperCase())}
              className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
            />
          </div>
        </label>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
        {[
          { label: 'AA Normal (≥4.5:1)', pass: metrics.aaNormal },
          { label: 'AA Large (≥3.0:1)', pass: metrics.aaLarge },
          { label: 'AAA Normal (≥7.0:1)', pass: metrics.aaaNormal },
          { label: 'APCA Body (|Lc|≥60)', pass: Math.abs(metrics.apcaLc) >= 60 },
        ].map((item) => (
          <div
            key={item.label}
            className="px-3 py-2 rounded border border-[var(--border-hairline)] flex items-center justify-between gap-2"
          >
            <span className="text-[11px] text-[var(--ink-secondary)]">{item.label}</span>
            <span
              className={`font-mono-tabular text-xs font-medium whitespace-nowrap ${
                item.pass ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {item.pass ? '✓ Pass' : '✕ Fail'}
            </span>
          </div>
        ))}
      </div>
    </SpecimenFrame>
  );
}

const CVD_MODES: Array<{ id: CvdType; label: string; prevalence: string }> = [
  { id: 'normal', label: 'Trichromacy', prevalence: 'Baseline vision' },
  { id: 'protanopia', label: 'Protanopia', prevalence: 'L-cone absent (~1% male)' },
  { id: 'deuteranopia', label: 'Deuteranopia', prevalence: 'M-cone absent (~1.1% male)' },
  { id: 'tritanopia', label: 'Tritanopia', prevalence: 'S-cone absent (<0.01%)' },
  { id: 'achromatopsia', label: 'Achromatopsia', prevalence: 'Monochromatic luminance' },
];

export function CvdSimulationViz({ colors }: { colors: string[] }) {
  const baseColors = useMemo(
    () =>
      (colors.length > 0 ? colors : ['#D9381E', '#2D8A4E', '#E9C46A', '#264653']).map(
        (c) => parseColorToHex(c) ?? '#808080'
      ),
    [colors]
  );
  const [mode, setMode] = useState<CvdType>('deuteranopia');

  const simulated = useMemo(
    () => baseColors.map((hex) => simulateCvd(hex, mode)),
    [baseColors, mode]
  );

  // Compute minimum pairwise Delta E2000 under current CVD mode
  const minPairDeltaE = useMemo(() => {
    if (simulated.length < 2) return 100;
    let minDe = Infinity;
    for (let i = 0; i < simulated.length; i++) {
      for (let j = i + 1; j < simulated.length; j++) {
        const de = computeDeltaE2000(simulated[i], simulated[j]).deltaE;
        if (de < minDe) minDe = de;
      }
    }
    return minDe;
  }, [simulated]);

  const activeInfo = CVD_MODES.find((m) => m.id === mode)!;

  return (
    <SpecimenFrame
      title="Colour Vision Deficiency Simulation"
      meta={`Viénot / Brettel linear-RGB transformation · ${activeInfo.prevalence}`}
      testId="cvd-simulation"
    >
      <div className="flex flex-wrap gap-1 p-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] mb-4">
        {CVD_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMode(m.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              mode === m.id
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <div className="text-xs text-[var(--ink-muted)] mb-1.5">Original Palette</div>
          <div className="flex h-16 rounded overflow-hidden border border-[var(--border-hairline)]">
            {baseColors.map((hex, i) => (
              <div
                key={i}
                className="flex-1 flex items-end p-1.5"
                style={{
                  backgroundColor: hex,
                  color: analyzeColor(hex).idealTextHex,
                }}
              >
                <span className="font-mono-tabular text-[10px]">{hex}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="text-xs text-[var(--ink-muted)] mb-1.5">
            Simulated ({activeInfo.label})
          </div>
          <div className="flex h-16 rounded overflow-hidden border border-[var(--border-hairline)]">
            {simulated.map((hex, i) => (
              <div
                key={i}
                className="flex-1 flex items-end p-1.5"
                style={{
                  backgroundColor: hex,
                  color: analyzeColor(hex).idealTextHex,
                }}
              >
                <span className="font-mono-tabular text-[10px]">{hex}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-[var(--ink-secondary)]">
          Minimum pairwise ΔE2000 under {activeInfo.label}:{' '}
          <strong className="font-mono-tabular text-[var(--ink-primary)]">
            {minPairDeltaE.toFixed(1)}
          </strong>
        </span>
        <span
          className={`font-medium ${
            minPairDeltaE < 8
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {minPairDeltaE < 8
            ? '▲ Low chromatic separation — reinforce with lightness or pattern'
            : '✓ Distinct perceptual separation maintained'}
        </span>
      </div>
    </SpecimenFrame>
  );
}

export function GamutViz({ initialColor }: { initialColor: string }) {
  const initialInfo = useMemo(
    () => analyzeColor(parseColorToHex(initialColor) ?? '#00FF99'),
    [initialColor]
  );
  const [hue, setHue] = useState(initialInfo.oklch.h);
  const [targetL, setTargetL] = useState(initialInfo.oklch.l);
  const [targetC, setTargetC] = useState(Math.max(initialInfo.oklch.c, 0.24));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const probeState = useMemo(() => {
    const raw = { mode: 'oklch' as const, l: targetL, c: targetC, h: hue };
    const inSrgb = isInSrgb(raw);
    const inP3 = isInP3(raw);
    const mappedHex = (formatHex(clampChroma(raw, 'oklch')) ?? '#808080').toUpperCase();
    return { inSrgb, inP3, mappedHex };
  }, [hue, targetL, targetC]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const img = ctx.createImageData(w, h);
    const data = img.data;

    for (let py = 0; py < h; py++) {
      const l = 1 - py / (h - 1);
      for (let px = 0; px < w; px++) {
        const c = (px / (w - 1)) * 0.37;
        const sample = { mode: 'oklch' as const, l, c, h: hue };
        const idx = (py * w + px) * 4;

        if (isInSrgb(sample)) {
          const hex = formatHex(sample);
          const r = parseInt(hex.slice(1, 3), 16);
          const g = parseInt(hex.slice(3, 5), 16);
          const b = parseInt(hex.slice(5, 7), 16);
          data[idx] = r;
          data[idx + 1] = g;
          data[idx + 2] = b;
          data[idx + 3] = 255;
        } else if (isInP3(sample)) {
          // Display-P3 only region: render gamut-mapped edge with subtle diagonal pattern to distinguish wider gamut
          const clamped = formatHex(clampChroma(sample, 'oklch'));
          const stripe = (px + py) % 6 < 2 ? 0.86 : 1;
          data[idx] = Math.round(parseInt(clamped.slice(1, 3), 16) * stripe);
          data[idx + 1] = Math.round(parseInt(clamped.slice(3, 5), 16) * stripe);
          data[idx + 2] = Math.round(parseInt(clamped.slice(5, 7), 16) * stripe);
          data[idx + 3] = 255;
        } else {
          // Out of Display-P3 gamut
          data[idx] = 232;
          data[idx + 1] = 232;
          data[idx + 2] = 228;
          data[idx + 3] = 255;
        }
      }
    }
    ctx.putImageData(img, 0, 0);

    // Draw probe target dot
    const tx = Math.min(w - 4, Math.max(4, (targetC / 0.37) * w));
    const ty = Math.min(h - 4, Math.max(4, (1 - targetL) * h));
    ctx.beginPath();
    ctx.arc(tx, ty, 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#141413';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx, ty, 4, 0, Math.PI * 2);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [hue, targetL, targetC]);

  return (
    <SpecimenFrame
      title={`OKLCH Gamut Slice · Hue ${Math.round(hue)}°`}
      meta="Solid = sRGB representable · Hatched edge = Display-P3 only · Grey = Outside P3"
      testId="gamut-viz"
    >
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px] gap-4 items-start">
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={280}
            height={180}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
              setTargetC(Math.round(nx * 0.37 * 1000) / 1000);
              setTargetL(Math.round((1 - ny) * 1000) / 1000);
            }}
            className="w-full h-48 rounded border border-[var(--border-hairline)] cursor-crosshair block"
          />
          <div className="flex justify-between text-[11px] font-mono-tabular text-[var(--ink-muted)] mt-1">
            <span>C = 0.00 (Achromatic)</span>
            <span>C = 0.37 (Peak Chroma)</span>
          </div>
        </div>

        <div className="space-y-3">
          <div
            className="h-20 rounded border border-[var(--border-hairline)] p-3 flex flex-col justify-between"
            style={{
              backgroundColor: probeState.mappedHex,
              color: analyzeColor(probeState.mappedHex).idealTextHex,
            }}
          >
            <span className="font-mono-tabular text-xs">
              {probeState.inSrgb
                ? 'Within sRGB'
                : probeState.inP3
                  ? 'Display-P3 Only (Clipped on sRGB)'
                  : 'Outside Display-P3'}
            </span>
            <span className="font-mono-tabular text-xs font-medium">
              Mapped sRGB: {probeState.mappedHex}
            </span>
          </div>

          <label className="block">
            <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1">
              <span>Hue</span>
              <span className="font-mono-tabular">{Math.round(hue)}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={359}
              value={Math.round(hue)}
              onChange={(e) => setHue(Number(e.target.value))}
              className="chroma-slider w-full"
            />
          </label>

          <label className="block">
            <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1">
              <span>Target Chroma (C)</span>
              <span className="font-mono-tabular">{targetC.toFixed(3)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={0.37}
              step={0.005}
              value={targetC}
              onChange={(e) => setTargetC(Number(e.target.value))}
              className="chroma-slider w-full"
            />
          </label>
        </div>
      </div>
    </SpecimenFrame>
  );
}
