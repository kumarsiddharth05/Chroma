import { useMemo, useState } from 'react';
import { Shuffle } from 'lucide-react';
import { analyzeColor, parseColorToHex } from '../../engine/colorMath';
import type { AppliedContext } from '../../engine/types';
import { SpecimenFrame } from './SpecimenFrame';

const CONTEXTS: Array<{ id: AppliedContext; label: string }> = [
  { id: 'editorial', label: 'Editorial' },
  { id: 'interface', label: 'UI Interface' },
  { id: 'luxury-packaging', label: 'Luxury Fragrance' },
  { id: 'film-grade', label: 'Film Grade' },
  { id: 'interior', label: 'Interior' },
  { id: 'poster', label: 'Swiss Poster' },
];

export function AppliedPreviewViz({
  colors,
  context: initialContext = 'editorial',
  title,
}: {
  colors: string[];
  context?: AppliedContext;
  title?: string;
}) {
  const baseColors = useMemo(() => {
    const clean = colors.map((c) => parseColorToHex(c) ?? '#808080');
    while (clean.length < 4) {
      clean.push(clean[clean.length - 1] ?? '#1C1917');
    }
    return clean;
  }, [colors]);

  const [context, setContext] = useState<AppliedContext>(initialContext);
  const [roleOffset, setRoleOffset] = useState(0);

  const roles = useMemo(() => {
    const n = baseColors.length;
    const pick = (i: number) => baseColors[(i + roleOffset) % n];
    const bg = pick(0);
    const surface = pick(1);
    const accent = pick(2);
    const secondary = pick(3);
    const bgInfo = analyzeColor(bg);
    const surfInfo = analyzeColor(surface);
    const accentInfo = analyzeColor(accent);
    return {
      bg,
      surface,
      accent,
      secondary,
      bgInk: bgInfo.idealTextHex,
      surfaceInk: surfInfo.idealTextHex,
      accentInk: accentInfo.idealTextHex,
    };
  }, [baseColors, roleOffset]);

  return (
    <SpecimenFrame
      title={title ? `Applied Composition · ${title}` : 'Applied Contextual Preview'}
      meta="Evaluate hierarchical proportion, surface contrast, and material atmosphere"
      testId="applied-preview"
      actions={
        <button
          type="button"
          onClick={() => setRoleOffset((r) => r + 1)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--border-hairline)] rounded hover:bg-[var(--bg-subtle)] transition-colors whitespace-nowrap shrink-0"
        >
          <Shuffle className="w-3 h-3" />
          <span>Rotate Roles</span>
        </button>
      }
    >
      <div className="flex flex-wrap gap-1 p-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] mb-4">
        {CONTEXTS.map((ctx) => (
          <button
            key={ctx.id}
            type="button"
            onClick={() => setContext(ctx.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              context === ctx.id
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {ctx.label}
          </button>
        ))}
      </div>

      {context === 'editorial' && (
        <div
          className="rounded border border-[var(--border-hairline)] p-6 sm:p-8 transition-colors"
          style={{ backgroundColor: roles.bg, color: roles.bgInk }}
        >
          <div className="text-xs tracking-widest uppercase opacity-70">
            Monograph No. 14 · Perceptual Chromatics
          </div>
          <h5 className="font-display text-2xl sm:text-3xl font-medium mt-2 leading-tight max-w-lg">
            On Restraint, Proportion &amp; Material Light
          </h5>
          <div
            className="mt-5 p-4 rounded border border-black/10 grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-4 items-center"
            style={{ backgroundColor: roles.surface, color: roles.surfaceInk }}
          >
            <p className="text-xs sm:text-sm leading-relaxed opacity-90">
              When chromatic saturation occupies less than twelve percent of the page area, low-chroma surfaces acquire architectural depth.
            </p>
            <div
              className="h-16 rounded flex items-center justify-center font-mono-tabular text-xs font-medium"
              style={{ backgroundColor: roles.accent, color: roles.accentInk }}
            >
              Plate I
            </div>
          </div>
        </div>
      )}

      {context === 'interface' && (
        <div
          className="rounded border border-[var(--border-hairline)] p-5 transition-colors"
          style={{ backgroundColor: roles.bg, color: roles.bgInk }}
        >
          <div className="flex items-center justify-between pb-3 border-b border-current/15">
            <span className="font-medium text-sm">Studio Index</span>
            <button
              type="button"
              className="px-3 py-1.5 text-xs font-medium rounded"
              style={{ backgroundColor: roles.accent, color: roles.accentInk }}
            >
              Publish Tokens
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
            <div
              className="p-4 rounded border border-current/10"
              style={{ backgroundColor: roles.surface, color: roles.surfaceInk }}
            >
              <div className="text-xs opacity-70">Primary Surface</div>
              <div className="font-mono-tabular text-lg font-medium mt-1">60% Field</div>
              <div className="text-xs opacity-80 mt-2">
                Background {roles.bg} · Card {roles.surface}
              </div>
            </div>
            <div
              className="p-4 rounded border border-current/10"
              style={{ backgroundColor: roles.secondary, color: analyzeColor(roles.secondary).idealTextHex }}
            >
              <div className="text-xs opacity-70">Secondary Panel</div>
              <div className="font-mono-tabular text-lg font-medium mt-1">30% Structure</div>
              <div className="text-xs opacity-80 mt-2">Accent reserved at {roles.accent}</div>
            </div>
          </div>
        </div>
      )}

      {context === 'luxury-packaging' && (
        <div
          className="rounded border border-[var(--border-hairline)] p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-center gap-8 transition-colors"
          style={{ backgroundColor: roles.bg, color: roles.bgInk }}
        >
          {/* Minimalist perfume flacon */}
          <div className="flex flex-col items-center">
            <div
              className="w-8 h-6 rounded-t-xs border border-black/15"
              style={{ backgroundColor: roles.accent }}
            />
            <div
              className="w-28 h-36 rounded-sm border border-black/15 flex items-center justify-center p-3 shadow-xs"
              style={{ backgroundColor: roles.surface, color: roles.surfaceInk }}
            >
              <div className="border border-current/25 w-full h-full flex flex-col items-center justify-center text-center px-2">
                <span className="font-display text-sm tracking-wide">NOCTURNE</span>
                <span className="text-[9px] tracking-widest uppercase mt-1 opacity-75">
                  Eau de Parfum
                </span>
              </div>
            </div>
          </div>
          {/* Rigid box */}
          <div
            className="w-40 h-44 rounded-xs border border-black/15 p-4 flex flex-col justify-between"
            style={{ backgroundColor: roles.secondary, color: analyzeColor(roles.secondary).idealTextHex }}
          >
            <div className="font-mono-tabular text-[10px] opacity-75">50 ML · EXTRAIT</div>
            <div>
              <div className="font-display text-base">Maison Gris</div>
              <div className="h-0.5 w-8 mt-1.5" style={{ backgroundColor: roles.accent }} />
            </div>
          </div>
        </div>
      )}

      {context === 'film-grade' && (
        <div className="rounded overflow-hidden border border-[var(--border-hairline)] bg-[#0A0A0A] p-3">
          <div
            className="h-44 relative rounded-xs overflow-hidden flex items-end p-5"
            style={{
              background: `linear-gradient(135deg, ${roles.bg} 0%, ${roles.surface} 55%, ${roles.accent} 100%)`,
            }}
          >
            <div
              className="absolute right-8 top-6 w-20 h-20 rounded-full opacity-60 blur-xl"
              style={{ backgroundColor: roles.secondary }}
            />
            <div className="relative z-10 flex items-end justify-between w-full">
              <div style={{ color: roles.bgInk }}>
                <div className="font-mono-tabular text-[10px] tracking-widest uppercase opacity-75">
                  2.39:1 Anamorphic Grade
                </div>
                <div className="font-display text-lg mt-0.5">Shadows · Midtones · Highlights</div>
              </div>
              <div className="flex gap-1.5">
                {[roles.bg, roles.surface, roles.accent].map((c, i) => (
                  <span
                    key={i}
                    className="w-4 h-4 rounded-full border border-white/40"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {context === 'interior' && (
        <div
          className="rounded border border-[var(--border-hairline)] p-6 grid grid-cols-12 gap-3 h-52"
          style={{ backgroundColor: roles.bg }}
        >
          <div
            className="col-span-7 rounded-xs p-4 flex flex-col justify-between border border-black/10"
            style={{ backgroundColor: roles.surface, color: roles.surfaceInk }}
          >
            <span className="text-xs opacity-75">Plaster Wall · 60%</span>
            <div className="h-8 w-24 rounded-xs" style={{ backgroundColor: roles.accent }} />
          </div>
          <div className="col-span-5 flex flex-col gap-3">
            <div
              className="flex-1 rounded-xs p-3 text-xs border border-black/10"
              style={{ backgroundColor: roles.secondary, color: analyzeColor(roles.secondary).idealTextHex }}
            >
              Upholstery · 30%
            </div>
            <div
              className="h-12 rounded-xs p-3 text-xs flex items-center"
              style={{ backgroundColor: roles.accent, color: roles.accentInk }}
            >
              Hardware Accent · 10%
            </div>
          </div>
        </div>
      )}

      {context === 'poster' && (
        <div
          className="rounded border border-[var(--border-hairline)] p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch"
          style={{ backgroundColor: roles.bg, color: roles.bgInk }}
        >
          <div className="flex flex-col justify-between">
            <div className="font-mono-tabular text-xs opacity-75">KUNSTHALLE ZÜRICH · 2026</div>
            <div className="font-display text-3xl font-semibold leading-none my-4">
              FARBE &amp; LICHT
            </div>
            <div className="text-xs opacity-80">Josef Albers · Interaction Study</div>
          </div>
          <div
            className="min-h-[120px] p-4 flex items-center justify-center"
            style={{ backgroundColor: roles.surface }}
          >
            <div
              className="w-20 h-20"
              style={{ backgroundColor: roles.accent }}
            />
          </div>
        </div>
      )}
    </SpecimenFrame>
  );
}
