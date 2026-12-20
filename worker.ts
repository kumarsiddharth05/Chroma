import { getActiveProviderStatus, streamColorTheoryResponse } from './server/inference';

interface Env {
  CHAT_LIMIT: { limit(input: { key: string }): Promise<{ success: boolean }> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/health' && request.method === 'GET') {
      return Response.json({ ok: true, ...getActiveProviderStatus() });
    }
    if (url.pathname !== '/api/chat/stream') return new Response('Not found', { status: 404 });
    const fail = (status: number, error: string) => Response.json({ error }, { status });
    if (request.method !== 'POST') return fail(405, 'POST required');
    const origin = request.headers.get('origin');
    if (origin && origin !== url.origin) return fail(403, 'Invalid origin');
    if (!request.headers.get('content-type')?.startsWith('application/json')) return fail(415, 'JSON required');
    const key = request.headers.get('CF-Connecting-IP') || 'local';
    if (!(await env.CHAT_LIMIT.limit({ key })).success) return fail(429, 'Try again in a minute');
    const size = Number(request.headers.get('content-length') ?? -1);
    if (size < 0) return fail(411, 'Content length required');
    if (size > 10 * 1024 * 1024) return fail(413, 'Request too large');
    const body = await request.json().catch(() => null);
    if (!Array.isArray(body?.messages) || !body.messages.length ||
        !body.messages.every((m: any) => ['user', 'assistant'].includes(m?.role) && typeof m.text === 'string')) {
      return fail(400, 'Invalid messages');
    }
    if (!getActiveProviderStatus().configured) return fail(503, 'AI provider not configured');

    const abort = new AbortController();
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (event: string, data: unknown) => {
          if (!abort.signal.aborted) controller.enqueue(encoder.encode(
            'event: ' + event + '\ndata: ' + JSON.stringify(data) + '\n\n'
          ));
        };
        const failed = () => send('error', { message: 'AI request failed. Please retry.' });
        void streamColorTheoryResponse(body, {
          onMeta: info => send('meta', info),
          onDelta: text => send('delta', { text }),
          onDone: () => send('done', { ok: true }),
          onError: failed,
        }, abort.signal).catch(failed).finally(() => {
          if (!abort.signal.aborted) controller.close();
        });
      },
      cancel() { abort.abort(); },
    });
    return new Response(stream, { headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
    } });
  },
};

