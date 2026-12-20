import { useMemo, useState } from 'react';
import { Bookmark, Check, Copy, Download, RotateCcw } from 'lucide-react';
import {
  analyzeColor,
  exportPaletteFormats,
  generateHarmony,
  generateSaturationScale,
  generateTonalScale,
  parseColorToHex,
  shiftPalette,
} from '../../engine/colorMath';
import type { HarmonyType, VisualArtifact } from '../../engine/types';
import { SpecimenFrame } from './SpecimenFrame';

function useCopyText() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1400);
  };
  return { copiedKey, copy };
}

export function SwatchCard({
  initialColor,
  label,
  onSaveArtifact,
}: {
  initialColor: string;
  label?: string;
  onSaveArtifact?: (artifact: Omit<VisualArtifact, 'id' | 'createdAt' | 'updatedAt' | 'history'>) => void;
}) {
  const [hex, setHex] = useState(() => parseColorToHex(initialColor) ?? '#B7410E');
  const info = useMemo(() => analyzeColor(hex), [hex]);
  const { copiedKey, copy } = useCopyText();

  const rows: Array<{ key: string; label: string; value: string }> = [
    { key: 'hex', label: 'HEX', value: info.hex },
    {
      key: 'oklch',
      label: 'OKLCH',
      value: `oklch(${info.oklch.l} ${info.oklch.c} ${info.oklch.h})`,
    },
    {
      key: 'rgb',
      label: 'sRGB',
      value: `rgb(${info.rgb.r}, ${info.rgb.g}, ${info.rgb.b})`,
    },
    {
      key: 'hsl',
      label: 'HSL',
      value: `hsl(${info.hsl.h}deg, ${info.hsl.s}%, ${info.hsl.l}%)`,
    },
    {
      key: 'lab',
      label: 'CIELAB',
      value: `lab(${info.lab.l} ${info.lab.a} ${info.lab.b})`,
    },
    {
      key: 'cmyk',
      label: 'CMYK*',
      value: `${info.cmyk.c}% ${info.cmyk.m}% ${info.cmyk.y}% ${info.cmyk.k}%`,
    },
  ];

  return (
    <SpecimenFrame
      title={label ? `${label} · ${info.hex}` : `Colour Specimen · ${info.hex}`}
      meta={`D65 / 2° Standard Observer · Luminance ${info.luminance} · ${info.inSrgb ? 'In sRGB Gamut' : 'Gamut-mapped to sRGB'}`}
      testId="swatch-card"
      actions={
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] cursor-pointer whitespace-nowrap shrink-0">
            <span>Sample</span>
            <input
              type="color"
              aria-label="Adjust swatch colour"
              value={info.hex}
              onChange={(e) => setHex(e.target.value.toUpperCase())}
              className="w-6 h-6 rounded border border-[var(--border-hairline)] bg-transparent cursor-pointer"
            />
          </label>
          {onSaveArtifact && (
            <button
              type="button"
              onClick={() =>
                onSaveArtifact({
                  title: label || `Specimen ${info.hex}`,
                  kind: 'swatch',
                  colors: [info.hex],
                  proportions: [100],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[var(--border-hairline)] rounded hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Save</span>
            </button>
          )}
        </div>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-4 items-stretch">
        <div
          className="min-h-[128px] rounded border border-[var(--border-hairline)] flex flex-col justify-between p-3"
          style={{ backgroundColor: info.hex, color: info.idealTextHex }}
        >
          <span className="font-mono-tabular text-xs opacity-80">
            {info.cct ? `${info.cct} K` : 'Achromatic'}
          </span>
          <div>
            <div className="font-mono-tabular text-base font-medium">{info.hex}</div>
            <div className="text-[11px] opacity-85 mt-0.5">
              W {info.wcagOnWhite}:1 · B {info.wcagOnBlack}:1
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {rows.map((row) => (
            <button
              key={row.key}
              type="button"
              onClick={() => copy(row.key, row.value)}
              aria-label={`Copy ${row.label} value ${row.value}`}
              className="flex items-center justify-between gap-2 px-3 py-2 text-left rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] transition-colors"
            >
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--ink-muted)]">{row.label}</div>
                <div className="font-mono-tabular text-xs text-[var(--ink-primary)] truncate">
                  {row.value}
                </div>
              </div>
              {copiedKey === row.key ? (
                <Check className="w-3.5 h-3.5 text-[var(--ink-primary)] shrink-0" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
              )}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-[var(--ink-muted)] mt-3">
        *CMYK values reflect naïve uncalibrated GCR separation; press reproduction requires a target ICC profile (e.g., FOGRA39 or SWOP).
      </p>
    </SpecimenFrame>
  );
}

export function PaletteStrip({
  baseColor,
  explicitColors,
  harmony = 'analogous',
  count = 5,
  proportions: initialProportions,
  title,
  onSaveArtifact,
  onApplyPreview,
}: {
  baseColor?: string;
  explicitColors?: string[];
  harmony?: HarmonyType;
  count?: number;
  proportions?: number[];
  title?: string;
  onSaveArtifact?: (artifact: Omit<VisualArtifact, 'id' | 'createdAt' | 'updatedAt' | 'history'>) => void;
  onApplyPreview?: (colors: string[]) => void;
}) {
  const initialPalette = useMemo(() => {
    if (explicitColors && explicitColors.length > 0) {
      return explicitColors.map((c) => parseColorToHex(c) ?? '#808080');
    }
    return generateHarmony(baseColor ?? '#B7410E', harmony, count);
  }, [baseColor, explicitColors, harmony, count]);

  const [warmth, setWarmth] = useState(0);
  const [chromaScale, setChromaScale] = useState(1);
  const [lightnessDelta, setLightnessDelta] = useState(0);
  const [customEdits, setCustomEdits] = useState<Record<number, string>>({});
  const [exportFormat, setExportFormat] = useState<'none' | 'css' | 'json' | 'svg'>('none');
  const { copiedKey, copy } = useCopyText();

  const effectiveColors = useMemo(() => {
    const shifted = shiftPalette(initialPalette, {
      warmthDelta: warmth,
      chromaScale,
      lightnessDelta,
    });
    return shifted.map((c, idx) => customEdits[idx] ?? c);
  }, [initialPalette, warmth, chromaScale, lightnessDelta, customEdits]);

  const proportions = useMemo(() => {
    if (initialProportions && initialProportions.length === effectiveColors.length) {
      const sum = initialProportions.reduce((a, b) => a + b, 0) || 100;
      return initialProportions.map((p) => Math.round((p / sum) * 100));
    }
    const equal = Math.floor(100 / effectiveColors.length);
    return effectiveColors.map((_, idx) =>
      idx === 0 ? 100 - equal * (effectiveColors.length - 1) : equal
    );
  }, [initialProportions, effectiveColors]);

  const exports = useMemo(
    () => exportPaletteFormats(effectiveColors, title || 'chroma-palette'),
    [effectiveColors, title]
  );

  const resetAdjustments = () => {
    setWarmth(0);
    setChromaScale(1);
    setLightnessDelta(0);
    setCustomEdits({});
  };

  return (
    <SpecimenFrame
      title={title || `Palette Study · ${harmony}`}
      meta={`${effectiveColors.length} colours · Proportional area & OKLCH modulation`}
      testId="palette-strip"
      actions={
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={resetAdjustments}
            aria-label="Reset palette adjustments"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs border border-[var(--border-hairline)] rounded hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
          {onApplyPreview && (
            <button
              type="button"
              onClick={() => onApplyPreview(effectiveColors)}
              className="px-2.5 py-1.5 text-xs border border-[var(--border-hairline)] rounded hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
            >
              Apply Preview
            </button>
          )}
          {onSaveArtifact && (
            <button
              type="button"
              onClick={() =>
                onSaveArtifact({
                  title: title || `Palette (${effectiveColors[0]})`,
                  kind: 'palette',
                  colors: effectiveColors,
                  proportions,
                  harmony,
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[var(--accent-ink)] text-[var(--accent-fg)] rounded hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              <Bookmark className="w-3 h-3" />
              <span>Save</span>
            </button>
          )}
        </div>
      }
    >
      {/* Proportional area strip */}
      <div className="flex h-24 w-full rounded overflow-hidden border border-[var(--border-hairline)]">
        {effectiveColors.map((hex, idx) => {
          const info = analyzeColor(hex);
          return (
            <div
              key={`${idx}-${hex}`}
              style={{
                backgroundColor: hex,
                width: `${proportions[idx]}%`,
                color: info.idealTextHex,
              }}
              className="relative flex flex-col justify-between p-2 transition-[width] duration-150 group"
            >
              <span className="font-mono-tabular text-[11px] opacity-80">
                {proportions[idx]}%
              </span>
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => copy(`sw-${idx}`, hex)}
                  aria-label={`Copy ${hex}`}
                  className="font-mono-tabular text-xs font-medium truncate hover:underline text-left"
                >
                  {copiedKey === `sw-${idx}` ? 'Copied' : hex}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Individual editable chips */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-3">
        {effectiveColors.map((hex, idx) => {
          const info = analyzeColor(hex);
          return (
            <div
              key={idx}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border border-[var(--border-hairline)]"
            >
              <div className="flex items-center gap-2 min-w-0">
                <input
                  type="color"
                  aria-label={`Edit colour ${idx + 1}`}
                  value={hex}
                  onChange={(e) =>
                    setCustomEdits((prev) => ({
                      ...prev,
                      [idx]: e.target.value.toUpperCase(),
                    }))
                  }
                  className="w-5 h-5 rounded border border-[var(--border-hairline)] cursor-pointer shrink-0 bg-transparent"
                />
                <div className="min-w-0">
                  <div className="font-mono-tabular text-xs font-medium text-[var(--ink-primary)] truncate">
                    {hex}
                  </div>
                  <div className="font-mono-tabular text-[10px] text-[var(--ink-muted)] truncate">
                    L{Math.round(info.oklch.l * 100)} C{info.oklch.c.toFixed(2)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => copy(`chip-${idx}`, hex)}
                aria-label={`Copy hex ${hex}`}
                className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0"
              >
                {copiedKey === `chip-${idx}` ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Live perceptual OKLCH sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4 pt-3 border-t border-[var(--border-hairline)]">
        <label className="block">
          <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1.5">
            <span>Temperature Shift</span>
            <span className="font-mono-tabular">{warmth > 0 ? `+${warmth.toFixed(2)}` : warmth.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={-0.6}
            max={0.6}
            step={0.04}
            value={warmth}
            onChange={(e) => setWarmth(parseFloat(e.target.value))}
            className="chroma-slider w-full"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1.5">
            <span>Chroma Intensity</span>
            <span className="font-mono-tabular">{Math.round(chromaScale * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={1.6}
            step={0.05}
            value={chromaScale}
            onChange={(e) => setChromaScale(parseFloat(e.target.value))}
            className="chroma-slider w-full"
          />
        </label>

        <label className="block">
          <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1.5">
            <span>Lightness Offset</span>
            <span className="font-mono-tabular">{lightnessDelta > 0 ? `+${lightnessDelta.toFixed(2)}` : lightnessDelta.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={-0.24}
            max={0.24}
            step={0.02}
            value={lightnessDelta}
            onChange={(e) => setLightnessDelta(parseFloat(e.target.value))}
            className="chroma-slider w-full"
          />
        </label>
      </div>

      {/* Export bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 mt-4 pt-3 border-t border-[var(--border-hairline)]">
        <div className="flex items-center gap-1.5">
          <span className="text-xs text-[var(--ink-muted)] mr-1">Export:</span>
          {(['css', 'json', 'svg'] as const).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setExportFormat((prev) => (prev === fmt ? 'none' : fmt))}
              className={`px-2.5 py-1 text-xs rounded border transition-colors whitespace-nowrap shrink-0 ${
                exportFormat === fmt
                  ? 'bg-[var(--accent-ink)] text-[var(--accent-fg)] border-[var(--accent-ink)]'
                  : 'border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {fmt.toUpperCase()}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => copy('hexlist', exports.hexList)}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] whitespace-nowrap shrink-0"
        >
          {copiedKey === 'hexlist' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedKey === 'hexlist' ? 'Copied HEX list' : 'Copy all HEX'}</span>
        </button>
      </div>

      {exportFormat !== 'none' && (
        <div className="mt-3 p-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[var(--ink-secondary)]">
              {exportFormat.toUpperCase()} Specification
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  copy('export-code', exports[exportFormat])
                }
                className="inline-flex items-center gap-1 text-xs text-[var(--ink-primary)] hover:underline whitespace-nowrap"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedKey === 'export-code' ? 'Copied' : 'Copy'}</span>
              </button>
              {exportFormat === 'svg' && (
                <a
                  href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(exports.svg)}`}
                  download={`${(title || 'palette').toLowerCase().replace(/\s+/g, '-')}.svg`}
                  className="inline-flex items-center gap-1 text-xs text-[var(--ink-primary)] hover:underline whitespace-nowrap"
                >
                  <Download className="w-3 h-3" />
                  <span>Download SVG</span>
                </a>
              )}
            </div>
          </div>
          <pre className="font-mono-tabular text-[11px] leading-relaxed text-[var(--ink-primary)] overflow-x-auto max-h-40">
            {exports[exportFormat]}
          </pre>
        </div>
      )}
    </SpecimenFrame>
  );
}

export function TonalScaleViz({
  baseColor,
  space: initialSpace = 'oklch',
  steps: initialSteps = 9,
  mode = 'tonal',
}: {
  baseColor: string;
  space?: 'oklch' | 'lab' | 'hsl';
  steps?: number;
  mode?: 'tonal' | 'saturation';
}) {
  const [hex, setHex] = useState(() => parseColorToHex(baseColor) ?? '#B7410E');
  const [space, setSpace] = useState<'oklch' | 'lab' | 'hsl'>(initialSpace);
  const [steps, setSteps] = useState(initialSteps);
  const { copiedKey, copy } = useCopyText();

  const scale = useMemo(() => {
    if (mode === 'saturation') {
      return generateSaturationScale(hex, steps).map((h, i) => ({
        step: Math.round((i / Math.max(1, steps - 1)) * 100),
        hex: h,
        lightness: analyzeColor(h).oklch.c,
      }));
    }
    return generateTonalScale(hex, space, steps);
  }, [hex, space, steps, mode]);

  return (
    <SpecimenFrame
      title={mode === 'saturation' ? `Chromatic Intensity Scale · ${hex}` : `Tonal Lightness Ramp · ${hex}`}
      meta={
        mode === 'saturation'
          ? `Constant OKLCH lightness & hue · 0% to maximum in-gamut chroma`
          : `Perceptual ramp computed in ${space.toUpperCase()} space`
      }
      testId="tonal-scale"
      actions={
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Scale base colour"
            value={hex}
            onChange={(e) => setHex(e.target.value.toUpperCase())}
            className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
          />
          {mode === 'tonal' && (
            <select
              aria-label="Colour space"
              value={space}
              onChange={(e) => setSpace(e.target.value as 'oklch' | 'lab' | 'hsl')}
              className="px-2 py-1 text-xs rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
            >
              <option value="oklch">OKLCH</option>
              <option value="lab">CIELAB</option>
              <option value="hsl">HSL</option>
            </select>
          )}
          <select
            aria-label="Step count"
            value={steps}
            onChange={(e) => setSteps(Number(e.target.value))}
            className="px-2 py-1 text-xs rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
          >
            <option value={5}>5 steps</option>
            <option value={7}>7 steps</option>
            <option value={9}>9 steps</option>
            <option value={11}>11 steps</option>
          </select>
        </div>
      }
    >
      <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-9 gap-1.5">
        {scale.map((item) => {
          const info = analyzeColor(item.hex);
          return (
            <button
              key={item.step}
              type="button"
              onClick={() => copy(`scale-${item.step}`, item.hex)}
              aria-label={`Copy step ${item.step} (${item.hex})`}
              className="text-left rounded border border-[var(--border-hairline)] overflow-hidden hover:border-[var(--border-strong)] transition-colors"
            >
              <div
                className="h-14 p-1.5 flex items-end justify-between"
                style={{ backgroundColor: item.hex, color: info.idealTextHex }}
              >
                <span className="font-mono-tabular text-[10px]">
                  {mode === 'saturation' ? `${item.step}%` : item.step}
                </span>
              </div>
              <div className="p-1.5 bg-[var(--bg-surface)]">
                <div className="font-mono-tabular text-[11px] font-medium text-[var(--ink-primary)] truncate">
                  {copiedKey === `scale-${item.step}` ? 'Copied' : item.hex}
                </div>
                <div className="font-mono-tabular text-[10px] text-[var(--ink-muted)]">
                  W {info.wcagOnWhite}:1
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </SpecimenFrame>
  );
}
