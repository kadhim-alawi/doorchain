// The ONLY module allowed to import firebase/ai (tests/rules.test.ts enforces it).
// This is the spike-phase seed of the router: one generic generate(). The real router (four named
// instances, consent, re-routing, trace) replaces it after gate G0.
import {
  AIError,
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  type AI,
  type GenerativeModel,
  type HybridParams,
  type ModelParams,
  type Part,
  type SchemaRequest,
} from 'firebase/ai';
import { firebase } from '../../config/firebase';

export type ModeName = keyof typeof InferenceMode;
export const MODE_NAMES: readonly ModeName[] = ['PREFER_ON_DEVICE', 'ONLY_ON_DEVICE', 'PREFER_IN_CLOUD', 'ONLY_IN_CLOUD'];

export interface GenerateOptions {
  mode: ModeName;
  prompt: string;
  cloudModel: string;
  image?: { mimeType: 'image/png' | 'image/jpeg'; base64: string };
  /** Plain JSON Schema, applied to BOTH paths (cloud responseSchema, on-device responseConstraint). */
  jsonSchema?: object;
  /** Same shape as jsonSchema but with length limits, for the on-device path only. Falls back to jsonSchema. */
  onDeviceSchema?: object;
  /** Google Search tool, cloud only. Passed through inCloudParams. */
  googleSearch?: boolean;
  /** Spike E only: skip the hybrid wrapper and use the plain documented ModelParams form. */
  plainCloud?: boolean;
  /** Cloud-side cap on the answer length. */
  maxOutputTokens?: number;
  /** Cancels the HTTP request. Not proven to stop Chrome's local model, so callers also race a timer. */
  signal?: AbortSignal;
  /** SDK request timeout in ms (cloud). */
  timeoutMs?: number;
}

export interface GenerateOutput {
  text: string;
  /** `response.inferenceSource` as the SDK reports it (typed values are lowercase: on_device, in_cloud). */
  source: string;
  grounding?: {
    queries: string[];
    sources: Array<{ title: string; uri: string }>;
    /** Google requires showing this HTML (preferably inside a shadow DOM) when Search grounding is used. */
    searchSuggestionsHtml?: string;
  };
}

export interface ErrInfo { name: string; code?: string; httpStatus?: number; message: string }

let ai: AI | undefined;
let limitedUse = false;

/** `useLimitedUseAppCheckTokens` is fixed by the first getAI() call, so set it before any model call. */
export function configureAi(opts: { limitedUseAppCheckTokens: boolean }): void {
  if (ai) throw new Error('configureAi() must run before the first model call');
  limitedUse = opts.limitedUseAppCheckTokens;
}

function getAi(): AI {
  return (ai ??= getAI(firebase().app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: limitedUse }));
}

const models = new Map<string, GenerativeModel>();

function modelFor(o: GenerateOptions): GenerativeModel {
  const key = JSON.stringify([o.mode, o.cloudModel, o.jsonSchema, o.onDeviceSchema, o.googleSearch, o.plainCloud, o.maxOutputTokens]);
  let m = models.get(key);
  if (!m) {
    m = getGenerativeModel(getAi(), paramsFor(o));
    models.set(key, m);
  }
  return m;
}

function paramsFor(o: GenerateOptions): HybridParams | ModelParams {
  const tools = o.googleSearch ? [{ googleSearch: {} }] : undefined;
  if (o.plainCloud) return { model: o.cloudModel, tools };
  const generationConfig = {
    ...(o.maxOutputTokens ? { maxOutputTokens: o.maxOutputTokens } : {}),
    ...(o.jsonSchema ? { responseMimeType: 'application/json', responseSchema: o.jsonSchema as SchemaRequest } : {}),
  };
  return {
    mode: InferenceMode[o.mode],
    inCloudParams: {
      model: o.cloudModel,
      tools,
      generationConfig: Object.keys(generationConfig).length ? generationConfig : undefined,
    },
    onDeviceParams: o.jsonSchema ? { promptOptions: { responseConstraint: o.onDeviceSchema ?? o.jsonSchema } } : undefined,
  };
}

/** Forgets every cached model instance, so the next call builds a fresh one (used after a hung on-device call). */
export function resetModels(): void {
  models.clear();
}

/** Must run on or after a user gesture. Shares the model instance that generate() uses for the same mode. */
export function initDeviceModel(mode: ModeName, cloudModel: string, onProgress?: (fraction: number) => void): Promise<void> {
  return modelFor({ mode, cloudModel, prompt: '' }).initializeDeviceModel(onProgress);
}

export async function generate(o: GenerateOptions): Promise<GenerateOutput> {
  const parts: Array<string | Part> = [o.prompt];
  if (o.image) parts.push({ type: 'inlineData', inlineData: { mimeType: o.image.mimeType, data: o.image.base64 } });
  const { response } = await modelFor(o).generateContent(parts, { signal: o.signal, timeout: o.timeoutMs });
  const text = response.text();
  const meta = response.candidates?.[0]?.groundingMetadata;
  return {
    text,
    source: response.inferenceSource ?? 'unreported',
    grounding: meta && {
      queries: meta.webSearchQueries ?? [],
      sources: (meta.groundingChunks ?? []).flatMap((c) => (c.web?.uri ? [{ title: c.web.title ?? c.web.uri, uri: c.web.uri }] : [])),
      searchSuggestionsHtml: meta.searchEntryPoint?.renderedContent,
    },
  };
}

// Keeps pasted results free of project ids and keys.
const scrub = (s: string) =>
  s.replace(/projects\/[^/\s:]+/g, 'projects/<id>').replace(/([?&]key=)[^&\s"]+/g, '$1<redacted>').slice(0, 400);

export function describeError(e: unknown): ErrInfo {
  if (e instanceof AIError) return { name: e.name, code: e.code, httpStatus: e.customErrorData?.status, message: scrub(e.message) };
  if (e instanceof Error) return { name: e.name, message: scrub(e.message) };
  return { name: typeof e, message: scrub(String(e)) };
}
