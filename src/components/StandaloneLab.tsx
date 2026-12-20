import { useState } from 'react';
import type { VisualArtifact } from '../engine/types';
import { AppliedPreviewViz } from './visuals/AppliedPreviewViz';
import { ContrastDemo, CvdSimulationViz, GamutViz } from './visuals/ContrastAndCvd';
import { MixingLabViz, OpticalExperimentViz } from './visuals/ExperimentsAndMixing';
import { PaletteStrip, SwatchCard, TonalScaleViz } from './visuals/SwatchAndPalette';
import { ColorWheelViz, ComparisonViz, GradientExplorer } from './visuals/WheelAndGradient';

type LabInstrument =
  | 'palette'
  | 'swatch'
  | 'contrast'
  | 'experiments'
  | 'mixing'
  | 'gamut'
  | 'applied';

const INSTRUMENTS: Array<{ id: LabInstrument; label: string }> = [
  { id: 'palette', label: 'Harmonies & Scales' },
  { id: 'swatch', label: 'Colourimetry' },
  { id: 'contrast', label: 'Contrast & CVD' },
  { id: 'experiments', label: 'Illusions' },
  { id: 'mixing', label: 'Mixing Lab' },
  { id: 'gamut', label: 'Gamut' },
  { id: 'applied', label: 'Applied Previews' },
];

export function StandaloneLab({
  activeColors,
  onSaveArtifact,
}: {
  activeColors: string[];
  onSaveArtifact: (artifact: Omit<VisualArtifact, 'id' | 'createdAt' | 'updatedAt' | 'history'>) => void;
}) {
  const [instrument, setInstrument] = useState<LabInstrument>('palette');
  const [appliedColors, setAppliedColors] = useState<string[]>(activeColors);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
      <div className="mb-5">
        <h1 className="font-display text-2xl font-medium text-[var(--ink-primary)]">
          Colour Computation Laboratory
        </h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Deterministic perceptual colourimetry, optical experiments, and design previews operating entirely locally.
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] mb-6 overflow-x-auto">
        {INSTRUMENTS.map((inst) => (
          <button
            key={inst.id}
            type="button"
            onClick={() => setInstrument(inst.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
              instrument === inst.id
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
            }`}
          >
            {inst.label}
          </button>
        ))}
      </div>

      {instrument === 'palette' && (
        <div>
          <PaletteStrip
            baseColor={activeColors[0] ?? '#B7410E'}
            harmony="analogous"
            count={5}
            title="OKLCH Harmonic Study"
            onSaveArtifact={onSaveArtifact}
            onApplyPreview={(cols) => {
              setAppliedColors(cols);
              setInstrument('applied');
            }}
          />
          <ColorWheelViz baseColor={activeColors[0] ?? '#B7410E'} harmony="triadic" />
          <TonalScaleViz baseColor={activeColors[0] ?? '#B7410E'} space="oklch" steps={9} />
          <GradientExplorer fromColor="#1E3A8A" toColor="#F59E0B" />
        </div>
      )}

      {instrument === 'swatch' && (
        <div>
          <SwatchCard
            initialColor={activeColors[0] ?? '#B7410E'}
            label="Burnt Sienna"
            onSaveArtifact={onSaveArtifact}
          />
          <ComparisonViz
            a={activeColors[0] ?? '#B7410E'}
            b={activeColors[1] ?? '#1E3A8A'}
            labelA="Specimen A"
            labelB="Specimen B"
          />
          <TonalScaleViz
            baseColor={activeColors[0] ?? '#B7410E'}
            steps={7}
            mode="saturation"
          />
        </div>
      )}

      {instrument === 'contrast' && (
        <div>
          <ContrastDemo foreground="#FFFFFF" background={activeColors[0] ?? '#B7410E'} />
          <CvdSimulationViz colors={activeColors} />
        </div>
      )}

      {instrument === 'experiments' && (
        <div>
          <OpticalExperimentViz
            type="simultaneous-contrast"
            target="#808080"
            bgA="#181818"
            bgB="#EDEDEB"
          />
        </div>
      )}

      {instrument === 'mixing' && (
        <div>
          <MixingLabViz a="#0038A8" b="#FFD700" />
        </div>
      )}

      {instrument === 'gamut' && (
        <div>
          <GamutViz initialColor="#00FF99" />
        </div>
      )}

      {instrument === 'applied' && (
        <div>
          <AppliedPreviewViz
            colors={appliedColors}
            context="editorial"
            title="Active Specimen Palette"
          />
        </div>
      )}
    </div>
  );
}
