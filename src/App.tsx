import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  ImagePlus,
  Menu,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import { generateHarmony, parseColorToHex } from './engine/colorMath';
import { parseMessageSegments } from './engine/directiveParser';
import { analyzeImageData } from './engine/imageAnalysis';
import { evaluateLocalIntent } from './engine/intentRouter';
import type {
  ChatMessage,
  HarmonyType,
  ImageAttachment,
  SurroundMode,
  VisualArtifact,
} from './engine/types';
import { MarkdownView } from './components/MarkdownView';
import { SpecimenLedger } from './components/SpecimenLedger';
import { StandaloneLab } from './components/StandaloneLab';
import { DirectiveRenderer } from './components/visuals/DirectiveRenderer';
import { ImageAnalysisViz } from './components/visuals/ImageAnalysisViz';

type ActiveView = 'dialogue' | 'laboratory' | 'image-study' | 'ledger';

const STORAGE_MESSAGES_KEY = 'chroma.dialogue.messages.v1';
const STORAGE_ARTIFACTS_KEY = 'chroma.memory.artifacts.v1';
const STORAGE_SURROUND_KEY = 'chroma.surround.v1';

const CURATED_INQUIRIES = [
  {
    title: 'Simultaneous Contrast',
    prompt: 'Why does the same grey look different on two different backgrounds?',
  },
  {
    title: 'Aesthetics of Restraint',
    prompt: 'What makes a colour palette feel expensive?',
  },
  {
    title: 'Cinematic Colour Grading',
    prompt: 'What would happen if we replaced the orange in Blade Runner 2049 with violet?',
  },
  {
    title: 'Atmospheric Physics',
    prompt: 'Why is the sky blue, and why does sunset turn amber and crimson?',
  },
  {
    title: 'Deterministic OKLCH',
    prompt: 'Convert #B7410E to OKLCH',
  },
];

function createArtifactId(existing: VisualArtifact[]): string {
  return `pal-${existing.length + 1}-${Date.now().toString(36).slice(-4)}`;
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('dialogue');
  const [surround, setSurround] = useState<SurroundMode>(() => {
    const saved = localStorage.getItem(STORAGE_SURROUND_KEY);
    return saved === 'n5' || saved === 'darkroom' ? saved : 'paper';
  });

  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_MESSAGES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatMessage[];
        return parsed.map((m) => ({ ...m, isStreaming: false }));
      }
    } catch {
      // ignore corrupted storage
    }
    return [];
  });

  const [artifacts, setArtifacts] = useState<VisualArtifact[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_ARTIFACTS_KEY);
      if (raw) return JSON.parse(raw) as VisualArtifact[];
    } catch {
      // ignore
    }
    return [];
  });

  const [input, setInput] = useState('');
  const [pendingImage, setPendingImage] = useState<ImageAttachment | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync viewing surround to root HTML attributes
  useEffect(() => {
    const root = document.documentElement;
    if (surround === 'paper') {
      root.removeAttribute('data-surround');
      root.classList.remove('dark');
    } else if (surround === 'n5') {
      root.setAttribute('data-surround', 'n5');
      root.classList.remove('dark');
    } else {
      root.setAttribute('data-surround', 'darkroom');
      root.classList.add('dark');
    }
    localStorage.setItem(STORAGE_SURROUND_KEY, surround);
  }, [surround]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_MESSAGES_KEY,
        JSON.stringify(messages.map((m) => ({ ...m, isStreaming: false })))
      );
    } catch {
      // quota fallback: store without heavy image dataUrls
      try {
        localStorage.setItem(
          STORAGE_MESSAGES_KEY,
          JSON.stringify(
            messages.map((m) => ({ ...m, image: undefined, isStreaming: false }))
          )
        );
      } catch {
        // ignore
      }
    }
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ARTIFACTS_KEY, JSON.stringify(artifacts));
    } catch {
      // ignore
    }
  }, [artifacts]);

  const showNotice = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage((prev) => (prev === msg ? null : prev)), 2400);
  };

  const saveArtifact = (
    draft: Omit<VisualArtifact, 'id' | 'createdAt' | 'updatedAt' | 'history'>
  ) => {
    const now = Date.now();
    setArtifacts((prev) => {
      const id = createArtifactId(prev);
      const next: VisualArtifact = {
        ...draft,
        id,
        createdAt: now,
        updatedAt: now,
        history: [
          {
            version: 1,
            timestamp: now,
            note: 'Created',
            colors: [...draft.colors],
            proportions: [...draft.proportions],
          },
        ],
      };
      return [next, ...prev];
    });
    showNotice(`Saved "${draft.title}" to Ledger`);
  };

  const extractAndPersistDirectives = (rawText: string) => {
    const { segments } = parseMessageSegments(rawText, 'extract', false);
    for (const seg of segments) {
      if (seg.kind !== 'visual') continue;
      if (seg.directive.type === 'palette') {
        const p = seg.directive.params;
        const explicit = (p.colors ?? '')
          .split(',')
          .map((s) => parseColorToHex(s))
          .filter((x): x is string => Boolean(x));
        const colors =
          explicit.length > 0
            ? explicit
            : generateHarmony(
                p.base ?? '#B7410E',
                (p.harmony as HarmonyType) ?? 'analogous',
                p.count ? Number(p.count) : 5
              );
        const proportions = (p.proportions ?? '')
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isFinite(n) && n > 0);
        const equal = Math.floor(100 / colors.length);
        const finalProps =
          proportions.length === colors.length
            ? proportions
            : colors.map((_, i) =>
                i === 0 ? 100 - equal * (colors.length - 1) : equal
              );

        const now = Date.now();
        const title = p.title || `Dialogue Study (${colors[0]})`;
        setArtifacts((prev) => {
          // Avoid duplicating identical consecutive palette
          if (
            prev[0] &&
            prev[0].colors.join(',') === colors.join(',') &&
            prev[0].title === title
          ) {
            return prev;
          }
          return [
            {
              id: createArtifactId(prev),
              title,
              kind: 'palette',
              colors,
              proportions: finalProps,
              harmony: (p.harmony as HarmonyType) ?? undefined,
              createdAt: now,
              updatedAt: now,
              history: [
                {
                  version: 1,
                  timestamp: now,
                  note: 'Generated in Dialogue',
                  colors,
                  proportions: finalProps,
                },
              ],
            },
            ...prev,
          ];
        });
      }
    }
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        const maxW = 480;
        const scale = Math.min(1, maxW / img.naturalWidth);
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const summary = analyzeImageData(ctx.getImageData(0, 0, w, h));
        setPendingImage({
          id: `img-${Date.now()}`,
          name: file.name,
          dataUrl,
          summary,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setMessages((prev) =>
      prev.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m))
    );
  };

  const runStreamingRequest = async (
    historyForApi: Array<{ role: 'user' | 'assistant'; text: string }>,
    assistantId: string,
    attachedImage?: ImageAttachment,
    continuationPrefix?: string
  ) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setIsStreaming(true);

    let accumulated = continuationPrefix ?? '';

    try {
      const base64Parts = attachedImage?.dataUrl.split(',');
      const mimeMatch = attachedImage?.dataUrl.match(/^data:([^;]+);base64,/);

      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: historyForApi,
          memoryArtifacts: artifacts.slice(0, 4).map((a) => ({
            id: a.id,
            title: a.title,
            colors: a.colors,
            proportions: a.proportions,
          })),
          imageSummary: attachedImage?.summary,
          imageBase64: base64Parts?.[1],
          imageMimeType: mimeMatch?.[1],
          continuationPrefix,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Server returned ${response.status}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = 'message';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (!line) {
            currentEvent = 'message';
            continue;
          }
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
            continue;
          }
          if (line.startsWith('data:')) {
            const dataStr = line.slice(5).trim();
            try {
              const payload = JSON.parse(dataStr);
              if (currentEvent === 'meta') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? { ...m, provider: payload.provider, model: payload.model }
                      : m
                  )
                );
              } else if (currentEvent === 'delta' && typeof payload.text === 'string') {
                accumulated += payload.text;
                const snapshot = accumulated;
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, text: snapshot } : m
                  )
                );
              } else if (currentEvent === 'error') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId
                      ? {
                          ...m,
                          isStreaming: false,
                          error: payload.message || 'Inference error occurred.',
                        }
                      : m
                  )
                );
              } else if (currentEvent === 'done') {
                setMessages((prev) =>
                  prev.map((m) =>
                    m.id === assistantId ? { ...m, isStreaming: false } : m
                  )
                );
              }
            } catch {
              // ignore incomplete SSE line
            }
          }
        }
      }
      extractAndPersistDirectives(accumulated);
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Connection interrupted.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, isStreaming: false, error: msg } : m
          )
        );
      }
    } finally {
      setIsStreaming(false);
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, isStreaming: false } : m))
      );
      abortRef.current = null;
    }
  };

  const submitPrompt = async (customText?: string) => {
    const promptText = (customText ?? input).trim();
    if (!promptText && !pendingImage) return;
    if (isStreaming) return;

    const effectivePrompt =
      promptText || 'Analyze the chromatic composition, dominant palette, and tonal structure of this image.';
    const attached = pendingImage ?? undefined;

    if (!customText) setInput('');
    setPendingImage(null);
    setActiveView('dialogue');

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: effectivePrompt,
      timestamp: Date.now(),
      image: attached,
    };

    // Evaluate deterministic local colour computation & visual memory intents first
    if (!attached) {
      const localResult = evaluateLocalIntent(effectivePrompt, artifacts);
      if (localResult.handled && localResult.responseMarkdown) {
        if (localResult.updatedArtifact) {
          setArtifacts((prev) =>
            prev.map((a) =>
              a.id === localResult.updatedArtifact!.id ? localResult.updatedArtifact! : a
            )
          );
        }
        if (localResult.newArtifact) {
          saveArtifact(localResult.newArtifact);
        }
        const localAssistant: ChatMessage = {
          id: `asst-${Date.now() + 1}`,
          role: 'assistant',
          text: localResult.responseMarkdown,
          timestamp: Date.now() + 1,
          isLocalComputation: true,
        };
        setMessages((prev) => [...prev, userMsg, localAssistant]);
        setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
        return;
      }
    }

    const assistantId = `asst-${Date.now() + 1}`;
    const placeholderAssistant: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      timestamp: Date.now() + 1,
      isStreaming: true,
    };

    const nextMessages = [...messages, userMsg, placeholderAssistant];
    setMessages(nextMessages);
    setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);

    const historyForApi = [...messages, userMsg].map((m) => ({
      role: m.role,
      text: m.text,
    }));

    await runStreamingRequest(historyForApi, assistantId, attached);
  };

  const handleContinueMessage = async (msgIndex: number) => {
    const target = messages[msgIndex];
    if (!target || target.role !== 'assistant' || isStreaming) return;
    const priorHistory = messages.slice(0, msgIndex).map((m) => ({
      role: m.role,
      text: m.text,
    }));
    setMessages((prev) =>
      prev.map((m) =>
        m.id === target.id ? { ...m, isStreaming: true, error: undefined } : m
      )
    );
    await runStreamingRequest(priorHistory, target.id, undefined, target.text);
  };

  const startNewInquiry = () => {
    if (isStreaming) stopStreaming();
    setMessages([]);
    setPendingImage(null);
    setActiveView('dialogue');
  };

  // Most recent uploaded image across the thread for ImageAnalysisViz directive resolution
  const latestUploadedImageUrl = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].image?.dataUrl) return messages[i].image!.dataUrl;
    }
    return undefined;
  }, [messages]);

  const activeLabColors = useMemo(
    () =>
      artifacts[0]?.colors ?? [
        '#B7410E',
        '#1E3A8A',
        '#D97706',
        '#2D6A4F',
        '#1C1917',
      ],
    [artifacts]
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[var(--bg-canvas)]/95 backdrop-blur-xs border-b border-[var(--border-hairline)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('dialogue')}
            className="font-display text-xl font-medium tracking-tight text-[var(--ink-primary)] whitespace-nowrap shrink-0"
          >
            Chroma
          </button>

          {/* Zone 2: 4 clean single-line text links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                ['dialogue', 'Dialogue'],
                ['laboratory', 'Laboratory'],
                ['image-study', 'Image Study'],
                ['ledger', `Ledger (${artifacts.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveView(id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeView === id
                    ? 'border-[var(--ink-primary)] text-[var(--ink-primary)]'
                    : 'border-transparent text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={startNewInquiry}
              className="px-4 py-2 text-xs font-medium rounded bg-[var(--accent-ink)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
            >
              New Inquiry
            </button>
            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileNavOpen((v) => !v)}
              className="md:hidden p-2 rounded border border-[var(--border-hairline)] text-[var(--ink-primary)]"
            >
              {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <div className="md:hidden border-t border-[var(--border-hairline)] px-4 py-2 flex items-center gap-4 overflow-x-auto bg-[var(--bg-canvas)]">
            {(
              [
                ['dialogue', 'Dialogue'],
                ['laboratory', 'Laboratory'],
                ['image-study', 'Image Study'],
                ['ledger', `Ledger (${artifacts.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveView(id);
                  setMobileNavOpen(false);
                }}
                className={`py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  activeView === id
                    ? 'text-[var(--ink-primary)] underline underline-offset-4'
                    : 'text-[var(--ink-secondary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Workspace Surround Calibration Bar (below top bar per design rules) */}
      <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-[var(--ink-muted)]">
            Viewing Surround Calibration · D65 Standard Field
          </span>
          <div
            role="group"
            aria-label="Viewing surround calibration"
            className="flex items-center gap-1 p-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)]"
          >
            {(
              [
                ['paper', 'Paper'],
                ['n5', 'Munsell N5'],
                ['darkroom', 'Darkroom'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setSurround(mode)}
                className={`px-2.5 py-1 text-xs rounded transition-colors whitespace-nowrap shrink-0 ${
                  surround === mode
                    ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium'
                    : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">
        {activeView === 'laboratory' && (
          <StandaloneLab
            activeColors={activeLabColors}
            onSaveArtifact={saveArtifact}
          />
        )}

        {activeView === 'image-study' && (
          <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-6">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <div>
                <h1 className="font-display text-2xl font-medium text-[var(--ink-primary)]">
                  Image Chromatic Intelligence
                </h1>
                <p className="text-sm text-[var(--ink-secondary)] mt-1">
                  Inspect pixel values, luminance histograms, k-means palettes, and selective hue recolouring.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] whitespace-nowrap shrink-0"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Upload Image</span>
              </button>
            </div>
            <ImageAnalysisViz
              specimen={pendingImage ? 'uploaded' : 'amber-dunes'}
              uploadedDataUrl={pendingImage?.dataUrl ?? latestUploadedImageUrl}
              onSaveArtifact={saveArtifact}
            />
          </div>
        )}

        {activeView === 'ledger' && (
          <SpecimenLedger
            artifacts={artifacts}
            onRestoreVersion={(artifactId, versionIndex) => {
              setArtifacts((prev) =>
                prev.map((a) => {
                  if (a.id !== artifactId) return a;
                  const target = a.history[versionIndex];
                  if (!target) return a;
                  return {
                    ...a,
                    colors: [...target.colors],
                    proportions: [...target.proportions],
                    updatedAt: Date.now(),
                    history: [
                      ...a.history,
                      {
                        version: a.history.length + 1,
                        timestamp: Date.now(),
                        note: `Restored v${target.version}`,
                        colors: [...target.colors],
                        proportions: [...target.proportions],
                      },
                    ],
                  };
                })
              );
              showNotice('Restored palette revision');
            }}
            onDeleteArtifact={(id) => {
              setArtifacts((prev) => prev.filter((a) => a.id !== id));
            }}
            onDiscussArtifact={(prompt) => {
              setActiveView('dialogue');
              submitPrompt(prompt);
            }}
            onOpenApplied={(cols) => {
              setArtifacts((prev) => {
                const found = prev.find((a) => a.colors.join(',') === cols.join(','));
                if (!found) return prev;
                return [found, ...prev.filter((a) => a.id !== found.id)];
              });
              setActiveView('laboratory');
            }}
          />
        )}

        {activeView === 'dialogue' && (
          <div className="flex-1 flex flex-col max-w-3xl w-full mx-auto px-4 sm:px-6">
            {messages.length === 0 ? (
              <div className="flex-1 flex flex-col justify-center py-10 sm:py-14">
                <p className="text-xs tracking-wide text-[var(--ink-muted)]">
                  Perceptual Science · Art History · Colourimetry
                </p>
                <h1 className="font-display text-3xl sm:text-4xl font-medium text-[var(--ink-primary)] mt-2 leading-tight max-w-xl text-balance">
                  Explore how light, pigment, and human vision construct colour.
                </h1>
                <p className="text-sm sm:text-[15px] text-[var(--ink-secondary)] mt-3 leading-relaxed max-w-xl">
                  Ask a theoretical question, examine optical illusions, verify contrast math, or upload an image to analyze its tonal structure.
                </p>

                <div className="mt-8 border-t border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)]">
                  {CURATED_INQUIRIES.map((q) => (
                    <button
                      key={q.title}
                      type="button"
                      onClick={() => submitPrompt(q.prompt)}
                      className="w-full py-3.5 flex items-baseline justify-between gap-4 text-left group hover:bg-[var(--bg-surface)]/70 px-2 -mx-2 rounded transition-colors"
                    >
                      <span className="text-sm text-[var(--ink-primary)] group-hover:underline underline-offset-4">
                        {q.prompt}
                      </span>
                      <span className="text-xs text-[var(--ink-muted)] whitespace-nowrap shrink-0">
                        {q.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 py-6 space-y-8" data-testid="dialogue-thread">
                {messages.map((msg, msgIdx) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="pt-4 border-t border-[var(--border-hairline)] first:border-t-0 first:pt-0">
                        <div className="text-xs text-[var(--ink-muted)] mb-1.5">
                          Inquiry
                        </div>
                        <p className="font-display text-lg text-[var(--ink-primary)] leading-snug">
                          {msg.text}
                        </p>
                        {msg.image && (
                          <div className="mt-3 flex items-center gap-3 p-2.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] max-w-md">
                            <img
                              src={msg.image.dataUrl}
                              alt={msg.image.name}
                              referrerPolicy="no-referrer"
                              className="w-16 h-12 object-cover rounded border border-[var(--border-hairline)]"
                            />
                            <div className="min-w-0 text-xs">
                              <div className="font-medium text-[var(--ink-primary)] truncate">
                                {msg.image.name}
                              </div>
                              <div className="font-mono-tabular text-[var(--ink-muted)] mt-0.5">
                                {msg.image.summary.dominantColors
                                  .slice(0, 3)
                                  .map((c) => c.hex)
                                  .join(' · ')}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  }

                  const { segments, pendingDirectiveType } = parseMessageSegments(
                    msg.text,
                    msg.id,
                    Boolean(msg.isStreaming)
                  );

                  return (
                    <article key={msg.id} className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                        <span>
                          {msg.isLocalComputation
                            ? 'Local Computation Engine'
                            : 'Chroma Theorist'}
                        </span>
                        {msg.isStreaming && (
                          <span className="font-mono-tabular">Streaming response…</span>
                        )}
                      </div>

                      {msg.text.length === 0 && msg.isStreaming && (
                        <div className="py-3 text-sm text-[var(--ink-muted)]">
                          Preparing analysis and visual specimens…
                        </div>
                      )}

                      {segments.map((seg, idx) =>
                        seg.kind === 'markdown' ? (
                          <MarkdownView key={`${msg.id}-md-${idx}`} content={seg.content} />
                        ) : (
                          <DirectiveRenderer
                            key={seg.directive.id}
                            directive={seg.directive}
                            uploadedImageDataUrl={latestUploadedImageUrl}
                            onSaveArtifact={saveArtifact}
                            onApplyPreview={(cols) => {
                              saveArtifact({
                                title: `Applied Study (${cols[0]})`,
                                kind: 'palette',
                                colors: cols,
                                proportions: [40, 25, 18, 10, 7].slice(0, cols.length),
                              });
                              setActiveView('laboratory');
                            }}
                          />
                        )
                      )}

                      {pendingDirectiveType && (
                        <div className="my-4 h-36 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-center text-xs text-[var(--ink-muted)]">
                          Constructing interactive {pendingDirectiveType} visualisation…
                        </div>
                      )}

                      {msg.error && (
                        <div className="p-3 rounded border border-rose-300 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
                          <span>{msg.error}</span>
                          <button
                            type="button"
                            onClick={() => handleContinueMessage(msgIdx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-current font-medium whitespace-nowrap shrink-0"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Retry / Continue</span>
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
                <div ref={threadEndRef} />
              </div>
            )}

            {/* Composer */}
            <div className="sticky bottom-0 bg-[var(--bg-canvas)]/95 backdrop-blur-xs pt-3 pb-4 border-t border-[var(--border-hairline)]">
              {pendingImage && (
                <div className="mb-2.5 flex items-center justify-between gap-3 px-3 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={pendingImage.dataUrl}
                      alt={pendingImage.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 object-cover rounded border border-[var(--border-hairline)]"
                    />
                    <div className="min-w-0 text-xs">
                      <div className="font-medium text-[var(--ink-primary)] truncate">
                        {pendingImage.name}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-[var(--ink-muted)] truncate">
                        Extracted {pendingImage.summary.dominantColors.map((c) => c.hex).join(' · ')}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove attached image"
                    onClick={() => setPendingImage(null)}
                    className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitPrompt();
                }}
                className="flex items-end gap-2 p-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] focus-within:border-[var(--ink-primary)] transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileChange}
                  className="hidden"
                  aria-label="Upload reference image"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach image for colour analysis"
                  title="Upload image"
                  className="p-2 rounded text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors shrink-0"
                >
                  <ImagePlus className="w-4 h-4" />
                </button>

                <label htmlFor="chroma-prompt" className="sr-only">
                  Ask about colour theory, pigments, perception, or enter a colour value
                </label>
                <textarea
                  id="chroma-prompt"
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      submitPrompt();
                    }
                  }}
                  placeholder="Ask about colour perception, contrast, pigments, or enter #HEX…"
                  className="flex-1 resize-none bg-transparent text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] py-2 px-1 focus:outline-none max-h-32"
                />

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    aria-label="Stop response"
                    className="p-2 rounded bg-[var(--accent-ink)] text-[var(--accent-fg)] hover:opacity-90 transition-opacity shrink-0"
                  >
                    <Square className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    aria-label="Send inquiry"
                    disabled={!input.trim() && !pendingImage}
                    className="p-2 rounded bg-[var(--accent-ink)] text-[var(--accent-fg)] disabled:opacity-35 hover:opacity-90 transition-opacity shrink-0"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </form>
            </div>
          </div>
        )}
      </main>

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 right-6 z-40 px-3.5 py-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--ink-primary)] shadow-sm"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
