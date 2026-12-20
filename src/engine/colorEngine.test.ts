import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeColor,
  computeContrast,
  computeDeltaE2000,
  generateHarmony,
  generateTonalScale,
  mixColors,
  parseColorToHex,
  shiftPalette,
  simulateCvd,
} from './colorMath';
import { parseMessageSegments } from './directiveParser';
import { evaluateLocalIntent } from './intentRouter';
import type { VisualArtifact } from './types';

test('parseColorToHex resolves hex, CSS colors, and historical pigments', () => {
  assert.equal(parseColorToHex('#b7410e'), '#B7410E');
  assert.equal(parseColorToHex('B7410E'), '#B7410E');
  assert.equal(parseColorToHex('burnt sienna'), '#B7410E');
  assert.equal(parseColorToHex('ultramarine'), '#120A8F');
  assert.equal(parseColorToHex('not-a-color'), null);
});

test('analyzeColor computes deterministic D65 coordinates and WCAG ratios', () => {
  const white = analyzeColor('#FFFFFF');
  assert.equal(white.luminance, 1);
  assert.equal(white.wcagOnBlack, 21);
  assert.equal(white.wcagOnWhite, 1);

  const sienna = analyzeColor('#B7410E');
  assert.deepEqual(sienna.rgb, { r: 183, g: 65, b: 14 });
  assert.ok(sienna.oklch.l > 0.45 && sienna.oklch.l < 0.65);
  assert.ok(sienna.wcagOnWhite > 5);
});

test('computeContrast evaluates AA/AAA and suggests accessible foreground', () => {
  const fail = computeContrast('#9CA3AF', '#FFFFFF');
  assert.equal(fail.aaNormal, false);
  const fixed = computeContrast(fail.suggestedForeground, '#FFFFFF');
  assert.equal(fixed.aaNormal, true);
});

test('mixColors distinguishes additive light from subtractive pigment mixing', () => {
  // Blue + Yellow: additive approaches neutral grey/sage; subtractive Kubelka-Munk yields green
  const mixed = mixColors('#0038A8', '#FFD700', 0.5);
  assert.notEqual(mixed.additive, mixed.subtractive);
  const subRgb = analyzeColor(mixed.subtractive).rgb;
  // Subtractive blue + yellow must have green channel stronger than red and blue
  assert.ok(subRgb.g > subRgb.r && subRgb.g > subRgb.b, `Expected green-dominant subtractive mix, got ${JSON.stringify(subRgb)}`);
});

test('simulateCvd preserves greyscale neutrality and reduces red-green separation in protanopia', () => {
  assert.equal(simulateCvd('#808080', 'protanopia'), '#808080');
  const normalDiff = computeDeltaE2000('#D9381E', '#2D8A4E').deltaE;
  const deutDiff = computeDeltaE2000(
    simulateCvd('#D9381E', 'deuteranopia'),
    simulateCvd('#2D8A4E', 'deuteranopia')
  ).deltaE;
  assert.ok(deutDiff < normalDiff);
});

test('generateHarmony and generateTonalScale produce requested lengths', () => {
  const pal = generateHarmony('#B7410E', 'analogous', 5);
  assert.equal(pal.length, 5);
  const scale = generateTonalScale('#1E3A8A', 'oklch', 9);
  assert.equal(scale.length, 9);
  assert.ok(scale[0].lightness > scale[8].lightness);
});

test('parseMessageSegments handles interleaved Markdown and streaming incomplete directives', () => {
  const complete = parseMessageSegments(
    'Here is a palette:\n\n::palette[base=#B7410E harmony=analogous count=5]\n\nAnd a contrast check:\n\n::contrast[foreground=#FFFFFF background=#B7410E]',
    'msg-1',
    false
  );
  assert.equal(complete.pendingDirectiveType, null);
  assert.equal(complete.segments.length, 4);
  assert.equal(complete.segments[1].kind, 'visual');
  if (complete.segments[1].kind === 'visual') {
    assert.equal(complete.segments[1].directive.type, 'palette');
    assert.equal(complete.segments[1].directive.params.base, '#B7410E');
  }

  const streaming = parseMessageSegments(
    'Explaining simultaneous contrast.\n\n::experiment[type=simultaneous',
    'msg-2',
    true
  );
  assert.equal(streaming.pendingDirectiveType, 'experiment');
  assert.equal(streaming.segments.length, 1);
});

test('evaluateLocalIntent executes deterministic conversions and visual memory edits', () => {
  const conv = evaluateLocalIntent('Convert #B7410E to OKLCH', []);
  assert.equal(conv.handled, true);
  assert.ok(conv.responseMarkdown?.includes('::swatch[color=#B7410E]'));

  const artifact: VisualArtifact = {
    id: 'pal-1',
    title: 'Editorial Warmth',
    kind: 'palette',
    colors: ['#1C1917', '#78716C', '#3B82F6', '#E7E5E4'],
    proportions: [40, 25, 20, 15],
    createdAt: 1000,
    updatedAt: 1000,
    history: [
      {
        version: 1,
        timestamp: 1000,
        note: 'Initial',
        colors: ['#1C1917', '#78716C', '#3B82F6', '#E7E5E4'],
        proportions: [40, 25, 20, 15],
      },
    ],
  };

  const edit = evaluateLocalIntent('Make the third colour slightly warmer', [artifact]);
  assert.equal(edit.handled, true);
  assert.ok(edit.updatedArtifact);
  assert.notEqual(edit.updatedArtifact!.colors[2], '#3B82F6');
  assert.equal(edit.updatedArtifact!.colors[0], '#1C1917');

  const shifted = shiftPalette(artifact.colors, { chromaScale: 0.5 });
  assert.ok(analyzeColor(shifted[2]).oklch.c < analyzeColor(artifact.colors[2]).oklch.c);
});
