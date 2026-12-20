import type {
  AppliedContext,
  ExperimentType,
  HarmonyType,
  VisualArtifact,
  VisualDirective,
} from '../../engine/types';
import { AppliedPreviewViz } from './AppliedPreviewViz';
import { ContrastDemo, CvdSimulationViz, GamutViz } from './ContrastAndCvd';
import { MixingLabViz, OpticalExperimentViz } from './ExperimentsAndMixing';
import { ImageAnalysisViz } from './ImageAnalysisViz';
import { PaletteStrip, SwatchCard, TonalScaleViz } from './SwatchAndPalette';
import { ColorWheelViz, ComparisonViz, GradientExplorer } from './WheelAndGradient';

export function DirectiveRenderer({
  directive,
  uploadedImageDataUrl,
  onSaveArtifact,
  onApplyPreview,
}: {
  directive: VisualDirective;
  uploadedImageDataUrl?: string;
  onSaveArtifact?: (artifact: Omit<VisualArtifact, 'id' | 'createdAt' | 'updatedAt' | 'history'>) => void;
  onApplyPreview?: (colors: string[]) => void;
}) {
  const { type, params } = directive;

  const parseColorsList = (raw?: string): string[] =>
    (raw ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const parseProportions = (raw?: string): number[] | undefined => {
    if (!raw) return undefined;
    const nums = raw
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    return nums.length > 0 ? nums : undefined;
  };

  switch (type) {
    case 'swatch':
      return (
        <SwatchCard
          initialColor={params.color ?? params.hex ?? '#B7410E'}
          label={params.label}
          onSaveArtifact={onSaveArtifact}
        />
      );

    case 'palette': {
      const explicit = parseColorsList(params.colors);
      return (
        <PaletteStrip
          baseColor={params.base ?? '#B7410E'}
          explicitColors={explicit.length > 0 ? explicit : undefined}
          harmony={(params.harmony as HarmonyType) ?? 'analogous'}
          count={params.count ? Number(params.count) : 5}
          proportions={parseProportions(params.proportions)}
          title={params.title}
          onSaveArtifact={onSaveArtifact}
          onApplyPreview={onApplyPreview}
        />
      );
    }

    case 'wheel':
      return (
        <ColorWheelViz
          baseColor={params.base ?? '#B7410E'}
          harmony={(params.harmony as HarmonyType) ?? 'triadic'}
        />
      );

    case 'gradient':
      return (
        <GradientExplorer
          fromColor={params.from ?? '#1E3A8A'}
          toColor={params.to ?? '#F59E0B'}
        />
      );

    case 'scale':
      return (
        <TonalScaleViz
          baseColor={params.base ?? '#1E3A8A'}
          space={(params.space as 'oklch' | 'lab' | 'hsl') ?? 'oklch'}
          steps={params.steps ? Number(params.steps) : 9}
          mode="tonal"
        />
      );

    case 'saturation':
      return (
        <TonalScaleViz
          baseColor={params.base ?? '#B7410E'}
          steps={params.steps ? Number(params.steps) : 7}
          mode="saturation"
        />
      );

    case 'compare':
      return (
        <ComparisonViz
          a={params.a ?? '#D97706'}
          b={params.b ?? '#B45309'}
          labelA={params.labelA}
          labelB={params.labelB}
        />
      );

    case 'contrast':
      return (
        <ContrastDemo
          foreground={params.foreground ?? params.fg ?? '#FFFFFF'}
          background={params.background ?? params.bg ?? '#B7410E'}
        />
      );

    case 'experiment':
      return (
        <OpticalExperimentViz
          type={(params.type as ExperimentType) ?? 'simultaneous-contrast'}
          target={params.target ?? '#808080'}
          bgA={params.bgA ?? '#181818'}
          bgB={params.bgB ?? '#EDEDEB'}
        />
      );

    case 'mix':
      return (
        <MixingLabViz
          a={params.a ?? '#0038A8'}
          b={params.b ?? '#FFD700'}
        />
      );

    case 'gamut':
      return <GamutViz initialColor={params.color ?? '#00FF99'} />;

    case 'cvd':
      return <CvdSimulationViz colors={parseColorsList(params.colors)} />;

    case 'applied':
      return (
        <AppliedPreviewViz
          colors={parseColorsList(params.colors)}
          context={(params.context as AppliedContext) ?? 'editorial'}
          title={params.title}
        />
      );

    case 'image-palette': {
      const specimenParam =
        params.specimen === 'still-life'
          ? 'still-life'
          : params.specimen === 'uploaded' && uploadedImageDataUrl
            ? 'uploaded'
            : 'amber-dunes';
      return (
        <ImageAnalysisViz
          specimen={specimenParam}
          uploadedDataUrl={specimenParam === 'uploaded' ? uploadedImageDataUrl : undefined}
          targetHue={params.targetHue ? Number(params.targetHue) : undefined}
          replaceHue={params.replaceHue ? Number(params.replaceHue) : undefined}
          title={params.title}
          onSaveArtifact={onSaveArtifact}
        />
      );
    }

    default:
      return null;
  }
}
