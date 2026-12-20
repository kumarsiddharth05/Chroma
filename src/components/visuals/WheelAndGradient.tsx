import { useMemo, useState } from 'react';
import {
  analyzeColor,
  computeDeltaE2000,
  generateHarmony,
  interpolateGradient,
  oklchToHex,
  parseColorToHex,
} from '../../engine/colorMath';
import type { HarmonyType } from '../../engine/types';
import { SpecimenFrame } from './SpecimenFrame';

export function ColorWheelViz({
  baseColor,
  harmony: initialHarmony = 'triadic',
}: {
  baseColor: string;
  harmony?: HarmonyType;
}) {
  const initialInfo = useMemo(
    () => analyzeColor(parseColorToHex(baseColor) ?? '#B7410E'),
    [baseColor]
  );
  const [hue, setHue] = useState(initialInfo.oklch.h);
  const [harmony, setHarmony] = useState<HarmonyType>(initialHarmony);

  const anchorHex = useMemo(
    () => oklchToHex(initialInfo.oklch.l, Math.max(0.11, initialInfo.oklch.c), hue),
    [initialInfo.oklch.l, initialInfo.oklch.c, hue]
  );

  const harmonyAngles = useMemo(() => {
    switch (harmony) {
      case 'complementary':
        return [0, 180];
      case 'analogous':
        return [-36, -18, 0, 18, 36];
      case 'triadic':
        return [0, 120, 240];
      case 'split-complementary':
        return [0, 150, 210];
      case 'tetradic':
        return [0, 90, 180, 270];
      case 'monochromatic':
        return [0];
    }
  }, [harmony]);

  const colors = useMemo(() => generateHarmony(anchorHex, harmony, 5), [anchorHex, harmony]);

  // SVG polar ring segments (36 slices)
  const cx = 130;
  const cy = 130;
  const rOuter = 104;
  const rInner = 68;

  const points = harmonyAngles.map((offset) => {
    const angleDeg = (hue + offset) % 360;
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const rMid = (rOuter + rInner) / 2;
    return {
      angleDeg: Math.round((angleDeg + 360) % 360),
      x: cx + rMid * Math.cos(rad),
      y: cy + rMid * Math.sin(rad),
      hex: oklchToHex(0.62, 0.16, angleDeg),
    };
  });

  return (
    <SpecimenFrame
      title={`OKLCH Perceptual Hue Geometry · ${harmony}`}
      meta={`Base hue ${Math.round(hue)}° · Click ring or scrub angle to explore angular symmetry`}
      testId="color-wheel"
      actions={
        <select
          aria-label="Harmony type"
          value={harmony}
          onChange={(e) => setHarmony(e.target.value as HarmonyType)}
          className="px-2.5 py-1 text-xs rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
        >
          <option value="complementary">Complementary</option>
          <option value="analogous">Analogous</option>
          <option value="triadic">Triadic</option>
          <option value="split-complementary">Split-Complementary</option>
          <option value="tetradic">Tetradic</option>
          <option value="monochromatic">Monochromatic</option>
        </select>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-[260px_1fr] gap-5 items-center">
        <div className="flex flex-col items-center">
          <svg
            width="260"
            height="260"
            viewBox="0 0 260 260"
            className="select-none"
            role="img"
            aria-label="Interactive OKLCH Hue Wheel"
          >
            {Array.from({ length: 72 }).map((_, i) => {
              const a0 = ((i * 5 - 90) * Math.PI) / 180;
              const a1 = (((i + 1) * 5 - 90 + 0.6) * Math.PI) / 180;
              const x1 = cx + rOuter * Math.cos(a0);
              const y1 = cy + rOuter * Math.sin(a0);
              const x2 = cx + rOuter * Math.cos(a1);
              const y2 = cy + rOuter * Math.sin(a1);
              const x3 = cx + rInner * Math.cos(a1);
              const y3 = cy + rInner * Math.sin(a1);
              const x4 = cx + rInner * Math.cos(a0);
              const y4 = cy + rInner * Math.sin(a0);
              const sliceHex = oklchToHex(0.68, 0.145, i * 5);
              return (
                <path
                  key={i}
                  d={`M ${x1} ${y1} A ${rOuter} ${rOuter} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${rInner} ${rInner} 0 0 0 ${x4} ${y4} Z`}
                  fill={sliceHex}
                  className="cursor-pointer"
                  onClick={() => setHue(i * 5)}
                />
              );
            })}

            {/* Geometric chord */}
            {points.length > 1 && (
              <polygon
                points={points.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="var(--ink-primary)"
                strokeWidth="1.25"
                strokeOpacity="0.65"
              />
            )}

            {points.map((pt, idx) => (
              <g key={idx}>
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={idx === 0 || (harmony === 'analogous' && idx === 2) ? 8 : 6}
                  fill={pt.hex}
                  stroke="var(--bg-surface)"
                  strokeWidth="2.5"
                />
              </g>
            ))}

            <text
              x={cx}
              y={cy - 4}
              textAnchor="middle"
              className="font-mono-tabular text-sm font-medium"
              fill="var(--ink-primary)"
            >
              {Math.round(hue)}°
            </text>
            <text
              x={cx}
              y={cy + 14}
              textAnchor="middle"
              className="text-[11px]"
              fill="var(--ink-muted)"
            >
              OKLCH Hue
            </text>
          </svg>
        </div>

        <div className="space-y-3">
          <label className="block">
            <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1.5">
              <span>Rotate Primary Hue</span>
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

          <div className="space-y-1.5">
            {colors.map((hex, i) => {
              const info = analyzeColor(hex);
              return (
                <div
                  key={i}
                  className="flex items-center justify-between gap-3 px-3 py-2 rounded border border-[var(--border-hairline)]"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-5 h-5 rounded border border-[var(--border-hairline)] shrink-0"
                      style={{ backgroundColor: hex }}
                    />
                    <span className="font-mono-tabular text-xs font-medium text-[var(--ink-primary)]">
                      {hex}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                    oklch({info.oklch.l} {info.oklch.c} {info.oklch.h}°)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </SpecimenFrame>
  );
}

export function GradientExplorer({
  fromColor,
  toColor,
}: {
  fromColor: string;
  toColor: string;
}) {
  const [from, setFrom] = useState(() => parseColorToHex(fromColor) ?? '#1E3A8A');
  const [to, setTo] = useState(() => parseColorToHex(toColor) ?? '#F59E0B');
  const [steps, setSteps] = useState(11);

  const spaces = useMemo(() => {
    return (['srgb', 'lab', 'oklch'] as const).map((space) => ({
      space,
      label:
        space === 'srgb'
          ? 'sRGB (Cartesian — dips through desaturated grey)'
          : space === 'lab'
            ? 'CIELAB (Uniform Lightness — slight hue drift in blues)'
            : 'OKLCH (Perceptual Polar — preserves chroma & hue)',
      stops: interpolateGradient(from, to, space, steps),
    }));
  }, [from, to, steps]);

  return (
    <SpecimenFrame
      title="Multi-Space Gradient Interpolation"
      meta={`Comparing ${from} -> ${to} across sRGB, CIELAB, and OKLCH`}
      testId="gradient-explorer"
      actions={
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Gradient start colour"
            value={from}
            onChange={(e) => setFrom(e.target.value.toUpperCase())}
            className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
          />
          <span className="text-xs text-[var(--ink-muted)]">to</span>
          <input
            type="color"
            aria-label="Gradient end colour"
            value={to}
            onChange={(e) => setTo(e.target.value.toUpperCase())}
            className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
          />
          <select
            aria-label="Gradient steps"
            value={steps}
            onChange={(e) => setSteps(Number(e.target.value))}
            className="px-2 py-1 text-xs rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
          >
            <option value={7}>7 stops</option>
            <option value={11}>11 stops</option>
            <option value={17}>17 stops</option>
          </select>
        </div>
      }
    >
      <div className="space-y-4">
        {spaces.map((item) => (
          <div key={item.space} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--ink-secondary)] font-medium">{item.label}</span>
              <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">
                Mid: {item.stops[Math.floor(item.stops.length / 2)]}
              </span>
            </div>
            <div
              className="h-9 w-full rounded border border-[var(--border-hairline)]"
              style={{
                background: `linear-gradient(90deg, ${item.stops.join(', ')})`,
              }}
            />
            <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${item.stops.length}, minmax(0, 1fr))` }}>
              {item.stops.map((s, idx) => (
                <div
                  key={idx}
                  title={s}
                  className="h-3 rounded-sm border border-[var(--border-hairline)]"
                  style={{ backgroundColor: s }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </SpecimenFrame>
  );
}

export function ComparisonViz({
  a,
  b,
  labelA = 'Sample A',
  labelB = 'Sample B',
}: {
  a: string;
  b: string;
  labelA?: string;
  labelB?: string;
}) {
  const [hexA, setHexA] = useState(() => parseColorToHex(a) ?? '#D97706');
  const [hexB, setHexB] = useState(() => parseColorToHex(b) ?? '#B45309');

  const infoA = useMemo(() => analyzeColor(hexA), [hexA]);
  const infoB = useMemo(() => analyzeColor(hexB), [hexB]);
  const delta = useMemo(() => computeDeltaE2000(hexA, hexB), [hexA, hexB]);

  const dL = (infoB.oklch.l - infoA.oklch.l).toFixed(3);
  const dC = (infoB.oklch.c - infoA.oklch.c).toFixed(3);
  const dH = Math.round(((infoB.oklch.h - infoA.oklch.h + 540) % 360) - 180);

  return (
    <SpecimenFrame
      title="Side-by-Side Perceptual Comparison"
      meta={`CIEDE2000 ΔE = ${delta.deltaE} · ${delta.interpretation}`}
      testId="comparison-viz"
    >
      <div className="grid grid-cols-2 gap-0 rounded overflow-hidden border border-[var(--border-hairline)]">
        <div
          className="p-4 min-h-[120px] flex flex-col justify-between"
          style={{ backgroundColor: hexA, color: infoA.idealTextHex }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium">{labelA}</span>
            <input
              type="color"
              aria-label={`Change ${labelA}`}
              value={hexA}
              onChange={(e) => setHexA(e.target.value.toUpperCase())}
              className="w-6 h-6 rounded border border-white/30 cursor-pointer bg-transparent"
            />
          </div>
          <div>
            <div className="font-mono-tabular text-base font-medium">{hexA}</div>
            <div className="font-mono-tabular text-[11px] opacity-85">
              oklch({infoA.oklch.l} {infoA.oklch.c} {infoA.oklch.h}°)
            </div>
          </div>
        </div>

        <div
          className="p-4 min-h-[120px] flex flex-col justify-between"
          style={{ backgroundColor: hexB, color: infoB.idealTextHex }}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium">{labelB}</span>
            <input
              type="color"
              aria-label={`Change ${labelB}`}
              value={hexB}
              onChange={(e) => setHexB(e.target.value.toUpperCase())}
              className="w-6 h-6 rounded border border-white/30 cursor-pointer bg-transparent"
            />
          </div>
          <div>
            <div className="font-mono-tabular text-base font-medium">{hexB}</div>
            <div className="font-mono-tabular text-[11px] opacity-85">
              oklch({infoB.oklch.l} {infoB.oklch.c} {infoB.oklch.h}°)
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
        <div className="p-2.5 rounded border border-[var(--border-hairline)]">
          <div className="text-[11px] text-[var(--ink-muted)]">CIEDE2000 ΔE</div>
          <div className="font-mono-tabular text-sm font-medium text-[var(--ink-primary)]">
            {delta.deltaE}
          </div>
        </div>
        <div className="p-2.5 rounded border border-[var(--border-hairline)]">
          <div className="text-[11px] text-[var(--ink-muted)]">Δ Lightness (L)</div>
          <div className="font-mono-tabular text-sm font-medium text-[var(--ink-primary)]">
            {Number(dL) >= 0 ? `+${dL}` : dL}
          </div>
        </div>
        <div className="p-2.5 rounded border border-[var(--border-hairline)]">
          <div className="text-[11px] text-[var(--ink-muted)]">Δ Chroma (C)</div>
          <div className="font-mono-tabular text-sm font-medium text-[var(--ink-primary)]">
            {Number(dC) >= 0 ? `+${dC}` : dC}
          </div>
        </div>
        <div className="p-2.5 rounded border border-[var(--border-hairline)]">
          <div className="text-[11px] text-[var(--ink-muted)]">Δ Hue Angle</div>
          <div className="font-mono-tabular text-sm font-medium text-[var(--ink-primary)]">
            {dH >= 0 ? `+${dH}°` : `${dH}°`}
          </div>
        </div>
      </div>
    </SpecimenFrame>
  );
}
