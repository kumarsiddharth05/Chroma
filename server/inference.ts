import { GoogleGenAI, type Content, type Part } from '@google/genai';
import { buildContextSummary, COLOR_THEORIST_SYSTEM_PROMPT } from './systemPrompt';

export interface InferenceMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface StreamInferenceRequest {
  messages: InferenceMessage[];
  memoryArtifacts?: Array<{
    id: string;
    title: string;
    colors: string[];
    proportions?: number[];
  }>;
  imageSummary?: {
    width: number;
    height: number;
    dominantColors: Array<{ hex: string; percentage: number }>;
    averageLuminance: number;
    warmthRatio: number;
    dominantHueDeg: number;
  };
  imageBase64?: string;
  imageMimeType?: string;
  continuationPrefix?: string;
}

export interface StreamCallbacks {
  onMeta: (info: { provider: string; model: string }) => void;
  onDelta: (text: string) => void;
  onDone: () => void;
  onError: (message: string, status?: number) => void;
}

const GROQ_MODEL = 'openai/gpt-oss-120b';
const GEMINI_MODEL = 'gemini-3.5-flash-lite';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function getActiveProviderStatus(): {
  configured: boolean;
  primaryProvider: 'groq' | 'gemini' | 'none';
  model: string;
} {
  if (process.env.GROQ_API_KEY?.trim()) {
    return { configured: true, primaryProvider: 'groq', model: GROQ_MODEL };
  }
  if (process.env.GEMINI_API_KEY?.trim()) {
    return { configured: true, primaryProvider: 'gemini', model: GEMINI_MODEL };
  }
  return { configured: false, primaryProvider: 'none', model: 'none' };
}

/**
 * Provider-independent streaming orchestration.
 * Uses Groq GPT-OSS 120B when GROQ_API_KEY is available for text turns,
 * and Gemini (`gemini-4-hydrogen`) as the native multimodal/server-side provider.
 */
export async function streamColorTheoryResponse(
  req: StreamInferenceRequest,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  const hasImage = Boolean(req.imageBase64 && req.imageMimeType);

  const contextBlock = buildContextSummary(
    req.memoryArtifacts ?? [],
    req.imageSummary
  );

  const systemInstruction = contextBlock
    ? `${COLOR_THEORIST_SYSTEM_PROMPT}\n\n${contextBlock}`
    : COLOR_THEORIST_SYSTEM_PROMPT;

  // Token-aware window: keep last 8 turns to minimize latency & token overhead
  const windowedMessages = req.messages.slice(-8);

  if (groqKey && !hasImage) {
    try {
      await streamViaGroq(groqKey, systemInstruction, windowedMessages, req.continuationPrefix, callbacks, signal);
      return;
    } catch (err) {
      // If Gemini is available as fallback on Groq rate-limit/timeout, recover seamlessly
      const geminiClient = getGeminiClient();
      if (!geminiClient || signal?.aborted) {
        callbacks.onError(err instanceof Error ? err.message : 'Groq inference failed');
        return;
      }
    }
  }

  const geminiClient = getGeminiClient();
  if (!geminiClient) {
    callbacks.onError(
      'No inference provider is configured. Please attach GEMINI_API_KEY in Settings > Secrets.',
      500
    );
    return;
  }

  await streamViaGemini(
    geminiClient,
    systemInstruction,
    windowedMessages,
    req.imageBase64,
    req.imageMimeType,
    req.continuationPrefix,
    callbacks,
    signal
  );
}

async function streamViaGroq(
  apiKey: string,
  systemPrompt: string,
  messages: InferenceMessage[],
  continuationPrefix: string | undefined,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  callbacks.onMeta({ provider: 'groq', model: GROQ_MODEL });

  const groqMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: systemPrompt },
    ...messages.map((m) => ({
      role: m.role,
      content: m.text,
    })),
  ];

  if (continuationPrefix) {
    groqMessages.push({
      role: 'assistant',
      content: continuationPrefix,
    });
    groqMessages.push({
      role: 'user',
      content: 'Continue seamlessly from the exact point where the response paused.',
    });
  }

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      messages: groqMessages,
      stream: true,
      temperature: 0.65,
      max_tokens: 1800,
    }),
    signal,
  });

  if (!res.ok || !res.body) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Groq API error (${res.status}): ${errText.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') {
        callbacks.onDone();
        return;
      }
      try {
        const parsed = JSON.parse(payload);
        const delta = parsed?.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          callbacks.onDelta(delta);
        }
      } catch {
        // Ignore partial SSE JSON chunks across frame boundaries
      }
    }
  }
  callbacks.onDone();
}

async function streamViaGemini(
  ai: GoogleGenAI,
  systemInstruction: string,
  messages: InferenceMessage[],
  imageBase64: string | undefined,
  imageMimeType: string | undefined,
  continuationPrefix: string | undefined,
  callbacks: StreamCallbacks,
  signal?: AbortSignal
): Promise<void> {
  callbacks.onMeta({ provider: 'gemini', model: GEMINI_MODEL });

  const contents: Content[] = messages.map((m, idx) => {
    const isLastUser = idx === messages.length - 1 && m.role === 'user';
    const parts: Part[] = [{ text: m.text }];
    if (isLastUser && imageBase64 && imageMimeType) {
      parts.unshift({
        inlineData: {
          mimeType: imageMimeType,
          data: imageBase64,
        },
      });
    }
    return {
      role: m.role === 'assistant' ? 'model' : 'user',
      parts,
    };
  });

  if (continuationPrefix) {
    contents.push({
      role: 'model',
      parts: [{ text: continuationPrefix }],
    });
    contents.push({
      role: 'user',
      parts: [{ text: 'Continue seamlessly from where your explanation paused without repeating prior text.' }],
    });
  }

  const candidateModels = [GEMINI_MODEL, 'gemini-4-hydrogen'];
  let emittedText = '';

  for (let mIdx = 0; mIdx < candidateModels.length; mIdx++) {
    const model = candidateModels[mIdx];
    let attempt = 0;
    const maxAttempts = mIdx === 0 ? 2 : 1;

    while (attempt < maxAttempts) {
      attempt++;
      try {
        const activeContents: Content[] = emittedText
          ? [
              ...contents,
              { role: 'model', parts: [{ text: emittedText }] },
              {
                role: 'user',
                parts: [
                  {
                    text: 'Continue seamlessly from the exact word where your response paused without repeating prior text.',
                  },
                ],
              },
            ]
          : contents;

        const stream = await ai.models.generateContentStream({
          model,
          contents: activeContents,
          config: {
            systemInstruction,
          },
        });

        for await (const chunk of stream) {
          if (signal?.aborted) return;
          const text = chunk.text;
          if (text) {
            emittedText += text;
            callbacks.onDelta(text);
          }
        }
        callbacks.onDone();
        return;
      } catch (err: unknown) {
        if (signal?.aborted) return;
        const message = err instanceof Error ? err.message : 'Inference request failed';
        const isTransient = /429|RESOURCE_EXHAUSTED|UNAVAILABLE|503|timeout/i.test(message);

        if (isTransient && attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 500 * attempt));
          continue;
        }
        if (isTransient && mIdx < candidateModels.length - 1) {
          callbacks.onMeta({ provider: 'gemini', model: candidateModels[mIdx + 1] });
          break; // continue seamlessly on fallback model
        }
        callbacks.onError(
          isTransient
            ? 'The inference service is momentarily busy. Click Retry / Continue to resume.'
            : message
        );
        return;
      }
    }
  }
}
