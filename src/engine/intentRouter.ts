import {
  analyzeColor,
  computeContrast,
  computeDeltaE2000,
  generateHarmony,
  mixColors,
  parseColorToHex,
  shiftPalette,
} from './colorMath';
import type { AppliedContext, HarmonyType, VisualArtifact } from './types';

export interface LocalIntentResult {
  handled: boolean;
  responseMarkdown?: string;
  updatedArtifact?: VisualArtifact;
  newArtifact?: Omit<VisualArtifact, 'id' | 'createdAt' | 'updatedAt' | 'history'>;
}

const COLOR_TOKEN_REGEX =
  /#[0-9a-fA-F]{3,6}\b|oklch\([^)]+\)|rgb\([^)]+\)|hsl\([^)]+\)|\b(ultramarine|burnt sienna|raw sienna|burnt umber|raw umber|yellow ochre|ochre|verdigris|viridian|prussian blue|cobalt blue|cerulean|cadmium red|cadmium yellow|vermilion|cinnabar|tyrian purple|lead white|titanium white|ivory black|celadon|terracotta|sepia|carmine|indigo|malachite)\b/gi;

function extractColors(text: string): string[] {
  const matches = text.match(COLOR_TOKEN_REGEX) ?? [];
  const resolved: string[] = [];
  for (const m of matches) {
    const hex = parseColorToHex(m);
    if (hex && !resolved.includes(hex)) {
      resolved.push(hex);
    }
  }
  return resolved;
}

/**
 * Evaluates whether a user prompt can be answered deterministically by the local
 * colour computation engine & visual memory without spending LLM tokens.
 */
export function evaluateLocalIntent(
  input: string,
  artifacts: VisualArtifact[]
): LocalIntentResult {
  const text = input.trim();
  const lower = text.toLowerCase();
  const activeArtifact = artifacts[0]; // most recent artifact

  // 1. Visual Memory: Restore original version
  if (
    activeArtifact &&
    /\b(bring back|restore|revert)\b.*\b(original|first|initial)\b|\bundo\b/.test(lower)
  ) {
    const orig = activeArtifact.history[0];
    if (orig) {
      const updated: VisualArtifact = {
        ...activeArtifact,
        colors: [...orig.colors],
        proportions: [...orig.proportions],
        updatedAt: Date.now(),
        history: [
          ...activeArtifact.history,
          {
            version: activeArtifact.history.length + 1,
            timestamp: Date.now(),
            note: 'Restored original state',
            colors: [...orig.colors],
            proportions: [...orig.proportions],
          },
        ],
      };
      return {
        handled: true,
        updatedArtifact: updated,
        responseMarkdown:
          `Restored **${activeArtifact.title}** to its original palette state (${orig.colors.join(', ')}).\n\n` +
          `::palette[colors=${orig.colors.join(',')} proportions=${orig.proportions.join(',')} title="${activeArtifact.title} (Original)"]`,
      };
    }
  }

  // 2. Visual Memory: Modify colour warmth / saturation / lightness
  if (
    activeArtifact &&
    activeArtifact.colors.length > 0 &&
    /\b(warmer|cooler|saturation|saturate|desaturate|brighter|darker|lighter)\b/.test(lower) &&
    !/\bwhy\b|\bexplain\b|\bhow\b|\bhistory\b|\bpsychology\b/.test(lower)
  ) {
    let targetIndex: number | undefined;
    const ordMap: Record<string, number> = {
      first: 0,
      '1st': 0,
      second: 1,
      '2nd': 1,
      third: 2,
      '3rd': 2,
      fourth: 3,
      '4th': 3,
      fifth: 4,
      '5th': 4,
    };
    for (const [word, idx] of Object.entries(ordMap)) {
      if (lower.includes(word) && idx < activeArtifact.colors.length) {
        targetIndex = idx;
        break;
      }
    }

    const warmthDelta = /\bwarmer\b/.test(lower)
      ? 0.32
      : /\bcooler\b/.test(lower)
        ? -0.32
        : 0;
    const chromaScale = /\b(reduce|less|lower|desaturate)\b.*\bsaturation\b|\bdesaturate\b/.test(
      lower
    )
      ? 0.65
      : /\b(increase|more|boost|vibrant)\b.*\bsaturation\b/.test(lower)
        ? 1.28
        : undefined;
    const lightnessDelta = /\b(brighter|lighter)\b/.test(lower)
      ? 0.08
      : /\bdarker\b/.test(lower)
        ? -0.08
        : undefined;

    const baseColors =
      /\boriginal\b/.test(lower) && activeArtifact.history[0]
        ? activeArtifact.history[0].colors
        : activeArtifact.colors;

    const nextColors = shiftPalette(baseColors, {
      targetIndex,
      warmthDelta,
      chromaScale,
      lightnessDelta,
    });

    const noteParts: string[] = [];
    if (targetIndex !== undefined) noteParts.push(`colour #${targetIndex + 1}`);
    if (warmthDelta > 0) noteParts.push('warmer');
    if (warmthDelta < 0) noteParts.push('cooler');
    if (chromaScale !== undefined) noteParts.push(chromaScale < 1 ? 'reduced chroma' : 'boosted chroma');
    if (lightnessDelta !== undefined) noteParts.push(lightnessDelta > 0 ? 'lighter' : 'darker');
    const note = noteParts.join(', ') || 'palette refinement';

    const updated: VisualArtifact = {
      ...activeArtifact,
      colors: nextColors,
      updatedAt: Date.now(),
      history: [
        ...activeArtifact.history,
        {
          version: activeArtifact.history.length + 1,
          timestamp: Date.now(),
          note,
          colors: nextColors,
          proportions: [...activeArtifact.proportions],
        },
      ],
    };

    const targetNote =
      targetIndex !== undefined
        ? `Shifted colour ${targetIndex + 1} from \`${baseColors[targetIndex]}\` to \`${nextColors[targetIndex]}\` in perceptual OKLCH space.`
        : `Adjusted **${activeArtifact.title}** (${note}) in OKLCH space while preserving perceptual hue ordering.`;

    return {
      handled: true,
      updatedArtifact: updated,
      responseMarkdown:
        `${targetNote}\n\n` +
        `::palette[colors=${nextColors.join(',')} proportions=${activeArtifact.proportions.join(',')} title="${activeArtifact.title} · v${updated.history.length}"]`,
    };
  }

  // 3. Visual Memory: Applied contextual preview
  if (
    activeArtifact &&
    /\b(look like|preview|apply|show me)\b.*\b(perfume|luxury|brand|editorial|website|interface|ui|film|interior|poster)\b/.test(
      lower
    )
  ) {
    let context: AppliedContext = 'editorial';
    if (/perfume|luxury|packaging|fragrance/.test(lower)) context = 'luxury-packaging';
    else if (/website|interface|ui|app/.test(lower)) context = 'interface';
    else if (/film|cinema|grade|movie/.test(lower)) context = 'film-grade';
    else if (/interior|room|architecture/.test(lower)) context = 'interior';
    else if (/poster|typography/.test(lower)) context = 'poster';

    return {
      handled: true,
      responseMarkdown:
        `Applied **${activeArtifact.title}** (${activeArtifact.colors.join(', ')}) to a **${context.replace('-', ' ')}** composition. Adjust surface proportions or rotate chromatic roles directly below.\n\n` +
        `::applied[colors=${activeArtifact.colors.join(',')} context=${context} title="${activeArtifact.title}"]`,
    };
  }

  // 4. Visual Memory: Compare current with earlier palette
  if (
    artifacts.length >= 2 &&
    /\bcompare\b.*\b(earlier|previous|original|other)\b/.test(lower)
  ) {
    const current = artifacts[0];
    const earlier = artifacts[1];
    const de = computeDeltaE2000(current.colors[0], earlier.colors[0]);
    return {
      handled: true,
      responseMarkdown:
        `Comparing **${current.title}** with **${earlier.title}**. Their primary anchor colours differ by **ΔE2000 = ${de.deltaE}** (${de.interpretation.toLowerCase()}).\n\n` +
        `::compare[a=${earlier.colors[0]} b=${current.colors[0]} labelA="${earlier.title}" labelB="${current.title}"]\n\n` +
        `::palette[colors=${earlier.colors.join(',')} title="${earlier.title}"]\n\n` +
        `::palette[colors=${current.colors.join(',')} title="${current.title}"]`,
    };
  }

  const colors = extractColors(text);

  // 5. Direct Contrast Check
  if (
    colors.length >= 2 &&
    /\b(contrast|wcag|apca|readable|accessibility|accessible)\b/.test(lower) &&
    !/\bwhy\b|\bexplain\b/.test(lower)
  ) {
    const metrics = computeContrast(colors[0], colors[1]);
    return {
      handled: true,
      responseMarkdown:
        `Computed WCAG 2.1 and APCA perceptual contrast between **${metrics.foreground}** and **${metrics.background}** under D65 sRGB luminance assumptions:\n\n` +
        `- **WCAG 2.1 Ratio**: **${metrics.ratio}:1** (${metrics.aaaNormal ? 'Passes AAA Normal' : metrics.aaNormal ? 'Passes AA Normal' : metrics.aaLarge ? 'Passes AA Large only' : 'Fails AA'})\n` +
        `- **APCA Lightness Contrast**: **Lc ${metrics.apcaLc}**\n\n` +
        `::contrast[foreground=${metrics.foreground} background=${metrics.background}]`,
    };
  }

  // 6. Direct Colour Mixing (Additive vs Subtractive vs Perceptual)
  if (
    colors.length >= 2 &&
    /\b(mix|blend)\b/.test(lower) &&
    !/\bwhy\b|\bexplain\b|\btheory\b/.test(lower)
  ) {
    const mix = mixColors(colors[0], colors[1], 0.5);
    return {
      handled: true,
      responseMarkdown:
        `Comparing 50/50 mixing of **${mix.a}** and **${mix.b}** across three physical and perceptual models:\n\n` +
        `- **Additive Light (Linear sRGB)**: \`${mix.additive}\`\n` +
        `- **Subtractive Pigment (Kubelka-Munk spectral approximation)**: \`${mix.subtractive}\`\n` +
        `- **Perceptual Uniformity (OKLab)**: \`${mix.perceptual}\`\n\n` +
        `::mix[a=${mix.a} b=${mix.b}]`,
    };
  }

  // 7. Direct Colour Comparison
  if (
    colors.length >= 2 &&
    /\b(compare|difference|delta\s*e)\b/.test(lower) &&
    !/\bwhy\b|\bexplain\b/.test(lower)
  ) {
    const res = computeDeltaE2000(colors[0], colors[1]);
    return {
      handled: true,
      responseMarkdown:
        `Perceptual distance between **${colors[0]}** and **${colors[1]}**: **ΔE2000 = ${res.deltaE}** — *${res.interpretation}*.\n\n` +
        `::compare[a=${colors[0]} b=${colors[1]}]`,
    };
  }

  // 8. Direct Conversion / Swatch Inspection (only when purely asking to convert/inspect)
  if (
    colors.length === 1 &&
    /\b(convert|hex to|to oklch|to rgb|to lab|to hsl|to cmyk|inspect)\b/.test(lower) &&
    !/\bpalette\b|\bharmony\b|\bwhy\b|\bexplain\b/.test(lower)
  ) {
    const c = analyzeColor(colors[0]);
    return {
      handled: true,
      responseMarkdown:
        `Deterministic D65 colourimetric coordinates for **${c.hex}**:\n\n` +
        `- **OKLCH**: \`oklch(${c.oklch.l} ${c.oklch.c} ${c.oklch.h})\`\n` +
        `- **CIELAB**: \`lab(${c.lab.l} ${c.lab.a} ${c.lab.b})\`\n` +
        `- **sRGB**: \`rgb(${c.rgb.r}, ${c.rgb.g}, ${c.rgb.b})\` · **HSL**: \`hsl(${c.hsl.h}deg, ${c.hsl.s}%, ${c.hsl.l}%)\`\n` +
        `- **Relative Luminance**: \`${c.luminance}\` · **WCAG vs White**: \`${c.wcagOnWhite}:1\` · **vs Black**: \`${c.wcagOnBlack}:1\`\n\n` +
        `::swatch[color=${c.hex}]\n\n` +
        `::scale[base=${c.hex} space=oklch steps=9]`,
    };
  }

  // 9. Direct Harmony / Scale Generation
  if (
    colors.length === 1 &&
    /^(generate|create|make|show|give me)?\s*(an?\s*)?(complementary|analogous|triadic|split-complementary|tetradic|monochromatic)\b/.test(
      lower
    )
  ) {
    let harmony: HarmonyType = 'analogous';
    if (/split-complementary/.test(lower)) harmony = 'split-complementary';
    else if (/complementary/.test(lower)) harmony = 'complementary';
    else if (/triadic/.test(lower)) harmony = 'triadic';
    else if (/tetradic/.test(lower)) harmony = 'tetradic';
    else if (/monochromatic/.test(lower)) harmony = 'monochromatic';

    const pal = generateHarmony(colors[0], harmony, 5);
    return {
      handled: true,
      newArtifact: {
        title: `${harmony.charAt(0).toUpperCase() + harmony.slice(1)} (${colors[0]})`,
        kind: 'palette',
        colors: pal,
        proportions: [40, 25, 18, 10, 7],
        harmony,
      },
      responseMarkdown:
        `Generated a perceptually balanced **${harmony}** palette anchored at **${colors[0]}** in OKLCH space:\n\n` +
        `::palette[base=${colors[0]} harmony=${harmony} count=5]\n\n` +
        `::wheel[base=${colors[0]} harmony=${harmony}]`,
    };
  }

  return { handled: false };
}
