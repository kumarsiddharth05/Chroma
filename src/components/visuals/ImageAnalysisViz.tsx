import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { analyzeColor } from '../../engine/colorMath';
import { analyzeImageData, applySelectiveHueShift } from '../../engine/imageAnalysis';
import type { ImageAnalysisSummary, VisualArtifact } from '../../engine/types';
import { SpecimenFrame } from './SpecimenFrame';

export const BUILTIN_SPECIMENS: Record<
  'amber-dunes' | 'still-life',
  { label: string; src: string; defaultTargetHue: number; defaultReplaceHue: number }
> = {
  'amber-dunes': {
    label: 'Amber Atmospheric Haze (Film Study)',
    src: '/src/assets/images/specimen_amber_dunes_1797240767035.jpg',
    defaultTargetHue: 28,
    defaultReplaceHue: 278,
  },
  'still-life': {
    label: 'Ultramarine, Verdigris & Ochre (Pigment Study)',
    src: '/src/assets/images/specimen_still_life_1797240766939.jpg',
    defaultTargetHue: 222,
    defaultReplaceHue: 12,
  },
};

export function ImageAnalysisViz({
  specimen = 'amber-dunes',
  uploadedDataUrl,
  targetHue: initialTargetHue,
  replaceHue: initialReplaceHue,
  title,
  onSaveArtifact,
}: {
  specimen?: 'amber-dunes' | 'still-life' | 'uploaded';
  uploadedDataUrl?: string;
  targetHue?: number;
  replaceHue?: number;
  title?: string;
  onSaveArtifact?: (artifact: Omit<VisualArtifact, 'id' | 'createdAt' | 'updatedAt' | 'history'>) => void;
}) {
  const [activeSpecimen, setActiveSpecimen] = useState<'amber-dunes' | 'still-life' | 'uploaded'>(
    uploadedDataUrl ? 'uploaded' : specimen === 'still-life' ? 'still-life' : 'amber-dunes'
  );

  const specCfg =
    activeSpecimen === 'uploaded'
      ? {
          label: 'Uploaded Image',
          src: uploadedDataUrl || BUILTIN_SPECIMENS['amber-dunes'].src,
          defaultTargetHue: initialTargetHue ?? 28,
          defaultReplaceHue: initialReplaceHue ?? 275,
        }
      : BUILTIN_SPECIMENS[activeSpecimen];

  const [targetHue, setTargetHue] = useState(
    initialTargetHue ?? specCfg.defaultTargetHue
  );
  const [replaceHue, setReplaceHue] = useState(
    initialReplaceHue ?? specCfg.defaultReplaceHue
  );
  const [tolerance, setTolerance] = useState(55);
  const [strength, setStrength] = useState(1);
  const [splitPos, setSplitPos] = useState(50);
  const [enableRecolor, setEnableRecolor] = useState(true);
  const [summary, setSummary] = useState<ImageAnalysisSummary | null>(null);
  const [sampledPixel, setSampledPixel] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceImageDataRef = useRef<ImageData | null>(null);

  // Load image into offscreen canvas & extract pixel summary
  useEffect(() => {
    setLoadError(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const maxW = 640;
      const scale = Math.min(1, maxW / img.naturalWidth);
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));

      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const offCtx = off.getContext('2d');
      if (!offCtx) return;
      offCtx.drawImage(img, 0, 0, w, h);
      const imgData = offCtx.getImageData(0, 0, w, h);
      sourceImageDataRef.current = imgData;
      setSummary(analyzeImageData(imgData));
    };
    img.onerror = () => setLoadError(true);
    img.src = specCfg.src;
  }, [specCfg.src]);

  // Render original + selectively recoloured split view
  useEffect(() => {
    const canvas = canvasRef.current;
    const src = sourceImageDataRef.current;
    if (!canvas || !src || !summary) return;

    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const recolored = enableRecolor
      ? applySelectiveHueShift(src, targetHue, replaceHue, tolerance, strength)
      : src;

    // Put recolored on full canvas, then clip left side with original
    ctx.putImageData(recolored, 0, 0);

    if (enableRecolor && splitPos > 0) {
      const splitX = Math.round((splitPos / 100) * src.width);
      const origCanvas = document.createElement('canvas');
      origCanvas.width = src.width;
      origCanvas.height = src.height;
      const octx = origCanvas.getContext('2d');
      if (octx) {
        octx.putImageData(src, 0, 0);
        ctx.drawImage(origCanvas, 0, 0, splitX, src.height, 0, 0, splitX, src.height);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(splitX - 1, 0, 2, src.height);
      }
    }
  }, [summary, targetHue, replaceHue, tolerance, strength, splitPos, enableRecolor]);

  const sampledInfo = useMemo(
    () => (sampledPixel ? analyzeColor(sampledPixel) : null),
    [sampledPixel]
  );

  const handleSampleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.min(canvas.width - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * canvas.width)));
    const y = Math.min(canvas.height - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * canvas.height)));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const px = ctx.getImageData(x, y, 1, 1).data;
    const hex = `#${[px[0], px[1], px[2]]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()}`;
    setSampledPixel(hex);
  };

  return (
    <SpecimenFrame
      title={title || `Image Chromatic Study · ${specCfg.label}`}
      meta={
        summary
          ? `${summary.width}×${summary.height}px · Mean Luminance ${summary.averageLuminance} · Warm Hue Share ${summary.warmthRatio}%`
          : 'Analyzing pixel luminance & chromatic clusters…'
      }
      testId="image-analysis-viz"
      actions={
        <div className="flex items-center gap-2">
          {!uploadedDataUrl && (
            <select
              aria-label="Study specimen"
              value={activeSpecimen}
              onChange={(e) => {
                const next = e.target.value as 'amber-dunes' | 'still-life';
                setActiveSpecimen(next);
                setTargetHue(BUILTIN_SPECIMENS[next].defaultTargetHue);
                setReplaceHue(BUILTIN_SPECIMENS[next].defaultReplaceHue);
              }}
              className="px-2 py-1 text-xs rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
            >
              <option value="amber-dunes">Amber Dunes</option>
              <option value="still-life">Pigment Still Life</option>
            </select>
          )}
          <button
            type="button"
            onClick={() => setEnableRecolor((v) => !v)}
            className={`px-2.5 py-1 text-xs rounded border transition-colors whitespace-nowrap shrink-0 ${
              enableRecolor
                ? 'bg-[var(--accent-ink)] text-[var(--accent-fg)] border-[var(--accent-ink)]'
                : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            {enableRecolor ? 'Split Grade Active' : 'Original Only'}
          </button>
        </div>
      }
    >
      {loadError ? (
        <div className="h-56 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] flex items-center justify-center text-xs text-[var(--ink-muted)]">
          Image specimen unavailable in canvas context.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative rounded overflow-hidden border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
            <canvas
              ref={canvasRef}
              onClick={handleSampleClick}
              className="w-full h-auto block cursor-crosshair"
            />
            {enableRecolor && (
              <div className="flex items-center justify-between px-3 py-1.5 text-[11px] font-mono-tabular bg-[var(--bg-canvas)] border-t border-[var(--border-hairline)] text-[var(--ink-secondary)]">
                <span>Before (Original)</span>
                <span>Click image to sample pixel</span>
                <span>After (Hue {replaceHue}°)</span>
              </div>
            )}
          </div>

          {sampledInfo && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-5 h-5 rounded border border-[var(--border-hairline)] shrink-0"
                  style={{ backgroundColor: sampledInfo.hex }}
                />
                <span className="font-mono-tabular font-medium">Sampled: {sampledInfo.hex}</span>
                <span className="font-mono-tabular text-[var(--ink-muted)]">
                  oklch({sampledInfo.oklch.l} {sampledInfo.oklch.c} {sampledInfo.oklch.h}°)
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTargetHue(Math.round(sampledInfo.hsl.h))}
                className="text-xs underline text-[var(--ink-primary)] whitespace-nowrap"
              >
                Target this hue ({sampledInfo.hsl.h}°)
              </button>
            </div>
          )}

          {enableRecolor && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <label className="block">
                <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1">
                  <span>Before / After Split</span>
                  <span className="font-mono-tabular">{splitPos}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPos}
                  onChange={(e) => setSplitPos(Number(e.target.value))}
                  className="chroma-slider w-full"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1">
                  <span>Source Hue</span>
                  <span className="font-mono-tabular">{targetHue}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={targetHue}
                  onChange={(e) => setTargetHue(Number(e.target.value))}
                  className="chroma-slider w-full"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1">
                  <span>Replacement Hue</span>
                  <span className="font-mono-tabular">{replaceHue}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={replaceHue}
                  onChange={(e) => setReplaceHue(Number(e.target.value))}
                  className="chroma-slider w-full"
                />
              </label>

              <label className="block">
                <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1">
                  <span>Hue Tolerance</span>
                  <span className="font-mono-tabular">±{tolerance}°</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={15}
                    max={110}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    className="chroma-slider w-full"
                  />
                  <button
                    type="button"
                    aria-label="Reset hue replacement"
                    onClick={() => {
                      setTargetHue(specCfg.defaultTargetHue);
                      setReplaceHue(specCfg.defaultReplaceHue);
                      setTolerance(55);
                      setStrength(1);
                      setSplitPos(50);
                    }}
                    className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </label>
            </div>
          )}

          {summary && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-hairline)]">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[var(--ink-secondary)]">
                    Extracted K-Means Palette
                  </span>
                  {onSaveArtifact && (
                    <button
                      type="button"
                      onClick={() =>
                        onSaveArtifact({
                          title: title || specCfg.label,
                          kind: 'palette',
                          colors: summary.dominantColors.map((c) => c.hex),
                          proportions: summary.dominantColors.map((c) => c.percentage),
                        })
                      }
                      className="text-xs underline text-[var(--ink-primary)]"
                    >
                      Save Palette
                    </button>
                  )}
                </div>
                <div className="flex h-12 rounded overflow-hidden border border-[var(--border-hairline)]">
                  {summary.dominantColors.map((c, idx) => (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: c.hex,
                        width: `${Math.max(10, c.percentage)}%`,
                        color: analyzeColor(c.hex).idealTextHex,
                      }}
                      className="flex flex-col justify-between p-1.5"
                    >
                      <span className="font-mono-tabular text-[10px]">{c.percentage}%</span>
                      <span className="font-mono-tabular text-[10px] truncate">{c.hex}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--ink-secondary)] mb-2">
                  Luminance Distribution (Shadows → Highlights)
                </div>
                <div className="h-12 flex items-end gap-0.5 px-1.5 py-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                  {summary.luminanceHistogram.map((val, idx) => (
                    <div
                      key={idx}
                      className="flex-1 bg-[var(--ink-primary)] opacity-75 rounded-t-[1px]"
                      style={{ height: `${Math.max(4, val)}%` }}
                      title={`Bin ${idx + 1}/16: ${val}%`}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </SpecimenFrame>
  );
}
