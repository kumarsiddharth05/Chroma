import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, RotateCcw } from 'lucide-react';
import { analyzeColor, mixColors, parseColorToHex } from '../../engine/colorMath';
import type { ExperimentType } from '../../engine/types';
import { SpecimenFrame } from './SpecimenFrame';

export function OpticalExperimentViz({
  type: initialType = 'simultaneous-contrast',
  target = '#808080',
  bgA: initialBgA = '#181818',
  bgB: initialBgB = '#EDEDEB',
}: {
  type?: ExperimentType;
  target?: string;
  bgA?: string;
  bgB?: string;
}) {
  const [expType, setExpType] = useState<ExperimentType>(initialType);
  const [sampleHex, setSampleHex] = useState(() => parseColorToHex(target) ?? '#808080');
  const [bgA, setBgA] = useState(() => parseColorToHex(initialBgA) ?? '#181818');
  const [bgB, setBgB] = useState(() => parseColorToHex(initialBgB) ?? '#EDEDEB');
  const [isolated, setIsolated] = useState(false);
  const [hideBackgrounds, setHideBackgrounds] = useState(false);
  const [verifyEquivalence, setVerifyEquivalence] = useState(false);

  // Afterimage timer state
  const [afterimagePhase, setAfterimagePhase] = useState<'fixate' | 'white'>('fixate');
  const [secondsLeft, setSecondsLeft] = useState(12);

  useEffect(() => {
    if (expType !== 'afterimage' || afterimagePhase !== 'fixate') return;
    if (secondsLeft <= 0) {
      setAfterimagePhase('white');
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [expType, afterimagePhase, secondsLeft]);

  const sampleInfo = useMemo(() => analyzeColor(sampleHex), [sampleHex]);

  return (
    <SpecimenFrame
      title="Interactive Perceptual Experiment"
      meta={
        expType === 'simultaneous-contrast'
          ? 'Josef Albers Simultaneous Contrast · Two mathematically identical samples on contrasting surrounds'
          : expType === 'bezold'
            ? 'Bezold Effect · Changing a thin structural outline shifts perceived brightness & hue'
            : expType === 'munker-white'
              ? 'Munker-White Illusion · Identical grey bars embedded within opposing stripe frequencies'
              : 'Opponent-Process Afterimage · Prolonged cone adaptation reveals complementary opponent response'
      }
      testId="optical-experiment"
      actions={
        <select
          aria-label="Experiment type"
          value={expType}
          onChange={(e) => {
            setExpType(e.target.value as ExperimentType);
            setIsolated(false);
            setHideBackgrounds(false);
          }}
          className="px-2.5 py-1 text-xs rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)]"
        >
          <option value="simultaneous-contrast">Simultaneous Contrast</option>
          <option value="bezold">Bezold Effect</option>
          <option value="munker-white">Munker-White Illusion</option>
          <option value="afterimage">Opponent Afterimage</option>
        </select>
      }
    >
      {expType === 'simultaneous-contrast' && (
        <div>
          <div className="relative grid grid-cols-2 rounded overflow-hidden border border-[var(--border-hairline)]">
            {[
              { bg: bgA, label: 'Surround A' },
              { bg: bgB, label: 'Surround B' },
            ].map((panel, idx) => (
              <div
                key={idx}
                className="relative h-52 flex items-center justify-center transition-colors duration-200"
                style={{
                  backgroundColor: hideBackgrounds ? '#F4F4F2' : panel.bg,
                }}
              >
                {/* Isolation mask covers surrounding field without moving the central swatches */}
                {isolated && !hideBackgrounds && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#F4F4F2]/95 pointer-events-none transition-opacity"
                  />
                )}
                <div
                  data-testid={`contrast-sample-${idx}`}
                  className="relative z-10 w-16 h-16 rounded-xs transition-transform"
                  style={{ backgroundColor: sampleHex }}
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsolated((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 ${
                  isolated
                    ? 'bg-[var(--accent-ink)] text-[var(--accent-fg)] border-[var(--accent-ink)]'
                    : 'border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {isolated ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{isolated ? 'Restore Surrounds' : 'Isolate Samples'}</span>
              </button>

              <button
                type="button"
                onClick={() => setHideBackgrounds((v) => !v)}
                className="px-3 py-1.5 text-xs rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
              >
                {hideBackgrounds ? 'Show Backgrounds' : 'Remove Backgrounds'}
              </button>

              <button
                type="button"
                onClick={() => setVerifyEquivalence((v) => !v)}
                className="px-3 py-1.5 text-xs rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
              >
                {verifyEquivalence ? 'Hide Verification' : 'Verify Numeric Equivalence'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <label className="flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
                <span>Left</span>
                <input
                  type="color"
                  aria-label="Surround A colour"
                  value={bgA}
                  onChange={(e) => setBgA(e.target.value.toUpperCase())}
                  className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
                <span>Center</span>
                <input
                  type="color"
                  aria-label="Center sample colour"
                  value={sampleHex}
                  onChange={(e) => setSampleHex(e.target.value.toUpperCase())}
                  className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
                <span>Right</span>
                <input
                  type="color"
                  aria-label="Surround B colour"
                  value={bgB}
                  onChange={(e) => setBgB(e.target.value.toUpperCase())}
                  className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
                />
              </label>
            </div>
          </div>

          {verifyEquivalence && (
            <div className="mt-3 p-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <div className="text-[var(--ink-muted)]">Left Center Sample</div>
                <div className="font-mono-tabular font-medium text-[var(--ink-primary)] mt-0.5">
                  {sampleInfo.hex} · rgb({sampleInfo.rgb.r}, {sampleInfo.rgb.g}, {sampleInfo.rgb.b}) · Y={sampleInfo.luminance}
                </div>
              </div>
              <div>
                <div className="text-[var(--ink-muted)]">Right Center Sample</div>
                <div className="font-mono-tabular font-medium text-[var(--ink-primary)] mt-0.5">
                  {sampleInfo.hex} · rgb({sampleInfo.rgb.r}, {sampleInfo.rgb.g}, {sampleInfo.rgb.b}) · Y={sampleInfo.luminance}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {expType === 'bezold' && (
        <div>
          <div className="grid grid-cols-2 rounded overflow-hidden border border-[var(--border-hairline)]">
            {[bgA, bgB].map((outlineColor, idx) => (
              <div
                key={idx}
                className="h-52 p-4 flex items-center justify-center"
                style={{ backgroundColor: hideBackgrounds ? '#F4F4F2' : outlineColor }}
              >
                <div className="grid grid-cols-4 gap-1.5 w-full h-full">
                  {Array.from({ length: 16 }).map((_, cellIdx) => (
                    <div
                      key={cellIdx}
                      className="rounded-xs"
                      style={{
                        backgroundColor:
                          sampleHex === '#808080' ? '#B7410E' : sampleHex,
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-xs">
            <button
              type="button"
              onClick={() => setHideBackgrounds((v) => !v)}
              className="px-3 py-1.5 rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]"
            >
              {hideBackgrounds ? 'Restore Mortar Grids' : 'Equalize Mortar Grids'}
            </button>
            <span className="text-[var(--ink-muted)]">
              Identical terracotta tiles appear darker on black mortar and luminous on white mortar.
            </span>
          </div>
        </div>
      )}

      {expType === 'munker-white' && (
        <div>
          <div className="grid grid-cols-2 gap-3">
            {[false, true].map((invert, panelIdx) => (
              <div
                key={panelIdx}
                className="relative h-48 rounded overflow-hidden border border-[var(--border-hairline)] flex flex-col justify-between"
              >
                {Array.from({ length: 12 }).map((_, row) => {
                  const isDark = invert ? row % 2 === 1 : row % 2 === 0;
                  const showGreyBar = row >= 3 && row <= 8 && row % 2 === 0;
                  return (
                    <div
                      key={row}
                      className="flex-1 relative"
                      style={{
                        backgroundColor: isolated
                          ? '#F4F4F2'
                          : isDark
                            ? '#1A1A1A'
                            : '#F2F2EF',
                      }}
                    >
                      {showGreyBar && (
                        <div
                          className="absolute inset-y-0 left-1/4 right-1/4"
                          style={{ backgroundColor: sampleHex }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2 mt-3">
            <button
              type="button"
              onClick={() => setIsolated((v) => !v)}
              className="px-3 py-1.5 text-xs rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]"
            >
              {isolated ? 'Restore Stripe Induction' : 'Isolate Identical Grey Bars'}
            </button>
            <span className="font-mono-tabular text-xs text-[var(--ink-muted)]">
              Both bar sets are {sampleHex}
            </span>
          </div>
        </div>
      )}

      {expType === 'afterimage' && (
        <div>
          <div
            className="h-56 rounded border border-[var(--border-hairline)] flex flex-col items-center justify-center transition-colors duration-200"
            style={{
              backgroundColor: afterimagePhase === 'white' ? '#FAFAFA' : '#00A896',
            }}
          >
            <div className="w-3 h-3 rounded-full bg-[#141413] border border-white" />
            <p
              className={`text-xs mt-4 font-medium ${
                afterimagePhase === 'white' ? 'text-[#141413]' : 'text-white'
              }`}
            >
              {afterimagePhase === 'fixate'
                ? `Stare steadily at the central dot for ${secondsLeft}s…`
                : 'Continue looking at the dot: notice the warm magenta/coral opponent afterimage.'}
            </p>
          </div>
          <div className="flex items-center justify-between mt-3">
            <button
              type="button"
              onClick={() => {
                setAfterimagePhase('fixate');
                setSecondsLeft(12);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Restart 12s Adaptation</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setAfterimagePhase((p) => (p === 'fixate' ? 'white' : 'fixate'))
              }
              className="px-3 py-1.5 text-xs rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)]"
            >
              {afterimagePhase === 'fixate' ? 'Switch to Neutral Field Now' : 'Return to Stimulus'}
            </button>
          </div>
        </div>
      )}
    </SpecimenFrame>
  );
}

export function MixingLabViz({
  a = '#0038A8',
  b = '#FFD700',
}: {
  a?: string;
  b?: string;
}) {
  const [colorA, setColorA] = useState(() => parseColorToHex(a) ?? '#0038A8');
  const [colorB, setColorB] = useState(() => parseColorToHex(b) ?? '#FFD700');
  const [ratio, setRatio] = useState(0.5);

  const mix = useMemo(() => mixColors(colorA, colorB, ratio), [colorA, colorB, ratio]);

  const models = [
    {
      title: 'Additive Light (Linear sRGB)',
      desc: 'Emissive photon superposition',
      hex: mix.additive,
    },
    {
      title: 'Subtractive Pigment (Kubelka-Munk)',
      desc: '7-band absorption/scattering K/S',
      hex: mix.subtractive,
    },
    {
      title: 'Perceptual Uniformity (OKLab)',
      desc: 'Opponent-space chromatic midpoint',
      hex: mix.perceptual,
    },
  ];

  return (
    <SpecimenFrame
      title="Additive vs. Subtractive vs. Perceptual Mixing"
      meta={`Mixing ${colorA} (${Math.round((1 - ratio) * 100)}%) + ${colorB} (${Math.round(ratio * 100)}%)`}
      testId="mixing-lab"
      actions={
        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Mix colour A"
            value={colorA}
            onChange={(e) => setColorA(e.target.value.toUpperCase())}
            className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
          />
          <span className="text-xs text-[var(--ink-muted)]">+</span>
          <input
            type="color"
            aria-label="Mix colour B"
            value={colorB}
            onChange={(e) => setColorB(e.target.value.toUpperCase())}
            className="w-6 h-6 rounded border border-[var(--border-hairline)] cursor-pointer bg-transparent"
          />
        </div>
      }
    >
      <label className="block mb-4">
        <div className="flex justify-between text-xs text-[var(--ink-secondary)] mb-1.5">
          <span>{colorA}</span>
          <span className="font-mono-tabular">
            {Math.round((1 - ratio) * 100)} / {Math.round(ratio * 100)}
          </span>
          <span>{colorB}</span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.02}
          value={ratio}
          onChange={(e) => setRatio(Number(e.target.value))}
          className="chroma-slider w-full"
        />
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {models.map((m) => {
          const info = analyzeColor(m.hex);
          return (
            <div
              key={m.title}
              className="rounded border border-[var(--border-hairline)] overflow-hidden"
            >
              <div
                className="h-24 p-3 flex flex-col justify-between"
                style={{ backgroundColor: m.hex, color: info.idealTextHex }}
              >
                <span className="font-mono-tabular text-xs opacity-85">
                  oklch({info.oklch.l} {info.oklch.c} {info.oklch.h}°)
                </span>
                <span className="font-mono-tabular text-sm font-medium">{m.hex}</span>
              </div>
              <div className="p-2.5 bg-[var(--bg-surface)]">
                <div className="text-xs font-medium text-[var(--ink-primary)]">{m.title}</div>
                <div className="text-[11px] text-[var(--ink-muted)] mt-0.5">{m.desc}</div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[var(--ink-muted)] mt-3">
        Physical note: True paint mixing depends on pigment particle opacity and spectral reflectance curves; the Kubelka-Munk column approximates visible-band reflectance from sRGB primaries rather than simulating individual chemical pigments.
      </p>
    </SpecimenFrame>
  );
}
