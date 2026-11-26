// Spike helper: logs every fetch (host + path only, no query strings, no ids) and can make the
// AI Logic endpoint fail on purpose, to see what the SDK does with 429, 503 and network errors.

export type Fault = 'none' | '429' | '503' | 'network';

export interface NetEntry {
  method: string;
  host: string;
  path: string;
  status: number | 'network-error';
  ms: number;
  injected: boolean;
}

// RequestOptions.baseUrl default in @firebase/ai (used for both Gemini providers).
const AI_HOST = 'firebasevertexai.googleapis.com';

function injectedResponse(fault: Exclude<Fault, 'none'>): Response {
  if (fault === 'network') throw new TypeError('Failed to fetch (injected by spike F)');
  const [code, status] = fault === '429' ? [429, 'RESOURCE_EXHAUSTED'] : [503, 'UNAVAILABLE'];
  return new Response(JSON.stringify({ error: { code, status, message: `injected by spike F: ${status}` } }), {
    status: code,
    headers: { 'content-type': 'application/json' },
  });
}

export function installProbe(target: { fetch: typeof fetch } = globalThis) {
  const realFetch = target.fetch.bind(target);
  const probe = { fault: 'none' as Fault, log: [] as NetEntry[] };

  target.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), 'http://localhost');
    const fault = probe.fault;
    const injected = fault !== 'none' && url.host === AI_HOST;
    const entry = {
      method: (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase(),
      host: url.host,
      path: url.pathname.replace(/\/(projects|apps)\/(?:\d+:\d+:\w+:\w+|[^/:]+)/g, '/$1/<id>'),
      injected,
    };
    const t0 = performance.now();
    const record = (status: NetEntry['status']) => probe.log.push({ ...entry, status, ms: Math.round(performance.now() - t0) });
    try {
      const res = injected ? injectedResponse(fault) : await realFetch(input, init);
      record(res.status);
      return res;
    } catch (e) {
      record('network-error');
      throw e;
    }
  };
  return probe;
}
