import type { DirectiveType, ParsedSegment, VisualDirective } from './types';

const VALID_TYPES = new Set<DirectiveType>([
  'swatch',
  'palette',
  'wheel',
  'gradient',
  'scale',
  'saturation',
  'compare',
  'contrast',
  'experiment',
  'image-palette',
  'mix',
  'gamut',
  'cvd',
  'applied',
]);

/**
 * Parses key=value or key="quoted value" pairs inside a directive bracket.
 */
export function parseDirectiveParams(paramStr: string): Record<string, string> {
  const params: Record<string, string> = {};
  const regex = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(paramStr)) !== null) {
    const key = match[1].trim();
    const val = (match[2] ?? match[3] ?? match[4] ?? '').trim();
    params[key] = val;
  }
  return params;
}

/**
 * Splits a conversational Markdown response into prose and validated visual directive blocks.
 * When `isStreaming` is true, an incomplete trailing `::...` line is withheld cleanly
 * so raw directive syntax never flickers in the prose stream.
 */
export function parseMessageSegments(
  rawText: string,
  messageId: string,
  isStreaming = false
): { segments: ParsedSegment[]; pendingDirectiveType: DirectiveType | null } {
  const lines = rawText.split(/\r?\n/);
  const segments: ParsedSegment[] = [];
  let markdownBuffer: string[] = [];
  let pendingDirectiveType: DirectiveType | null = null;
  let visualIndex = 0;

  const flushMarkdown = () => {
    const joined = markdownBuffer.join('\n').trim();
    if (joined) {
      segments.push({ kind: 'markdown', content: joined });
    }
    markdownBuffer = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    const isLastLine = i === lines.length - 1;

    // Incomplete directive at end of active stream -> reserve slot without showing raw syntax
    if (isStreaming && isLastLine && trimmed.startsWith('::') && !trimmed.endsWith(']')) {
      const partialType = trimmed.slice(2).split('[')[0].trim() as DirectiveType;
      if (VALID_TYPES.has(partialType)) {
        pendingDirectiveType = partialType;
      } else {
        pendingDirectiveType = 'palette';
      }
      break;
    }

    const directiveMatch = trimmed.match(/^::([a-z-]+)\[(.*)\]$/);
    if (directiveMatch) {
      const type = directiveMatch[1] as DirectiveType;
      if (VALID_TYPES.has(type)) {
        flushMarkdown();
        const params = parseDirectiveParams(directiveMatch[2]);
        const directive: VisualDirective = {
          id: `${messageId}-vis-${visualIndex++}`,
          type,
          params,
          raw: trimmed,
        };
        segments.push({ kind: 'visual', directive });
        continue;
      }
    }

    markdownBuffer.push(line);
  }

  flushMarkdown();
  return { segments, pendingDirectiveType };
}
