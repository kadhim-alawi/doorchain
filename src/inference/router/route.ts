// Policy layer of the router (blueprint sections 12 and 14): consent, the decision matrix, timeouts,
// typed outcomes and traces. Every model call still goes through ./index (the only firebase/ai importer).
import type { Config } from '../../config/defaults';
import type { Availability } from '../../diagnostics/chromeAvailability';
import { putBrief, type BriefRow, type ClaimItem } from '../../data/local';
import type { Consent } from '../consent';
import {
  CLAIMS_SCHEMA, CLAIMS_SCHEMA_BOUNDED, checkClaims, checkVerdict, VERDICT_SCHEMA, VERDICT_SCHEMA_BOUNDED, type Verdict,
} from '../schemas';
import { applySignals, basicVerdict, detectSignals, extractHosts, type Signal } from '../signals';
import { logTrace, type TraceEntry } from '../trace';
import { describeError, generate, initDeviceModel, resetModels, type GenerateOptions, type GenerateOutput, type ModeName } from './index';

export type Source = 'on_device' | 'in_cloud' | 'signals_only' | 'unreported';
export type FailKind =
  | 'consent_needed' | 'local_unavailable' | 'cloud_offline' | 'cloud_quota'
  | 'cloud_rejected' | 'cloud_error' | 'timeout' | 'invalid_output';

export interface RouteContext {
  config: Config;
  consents: Record<Consent, boolean>;
  /** "Strict private": nothing may ever reach the cloud. */
  strict: boolean;
  readiness: Availability;
  online: boolean;
  /** Cached "this week's scams" text fed to the local model. */
  brief?: string;
}

export interface Ok<T> {
  ok: true;
  value: T;
  source: Source;
  mode: ModeName | 'none';
  latencyMs: number;
  promptVersion: string;
  /** Why the app re-routed, in words. */
  fallbackReason?: string;
  /** True for a trimmed local read of a long message. */
  limited?: boolean;
}
export interface Fail {
  ok: false;
  kind: FailKind;
  message: string;
  needs?: Consent;
  /** The UI may offer an explicit "check in the cloud now" choice. */
  offerCloud?: boolean;
}
export type Outcome<T> = Ok<T> | Fail;

export interface CheckInput { text?: string; image?: { mimeType: 'image/png' | 'image/jpeg'; base64: string } }
export interface CheckResult { verdict: Verdict; signals: Signal[]; raisedBySignals: boolean; basic: boolean }

// ---------------------------------------------------------------- small helpers
class TimeoutError extends Error {
  constructor(ms: number) {
    super(`No answer after ${Math.round(ms / 1000)} seconds`);
    this.name = 'TimeoutError';
  }
}

async function guarded<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ac = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { ac.abort(); reject(new TimeoutError(ms)); }, ms);
  });
  try {
    return await Promise.race([run(ac.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export const timing = { wait: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) };

const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
const sourceOf = (s: string): Source => (s === 'on_device' || s === 'in_cloud' ? s : 'unreported');
const isLocalMode = (m: ModeName) => m === 'ONLY_ON_DEVICE';

export function classify(e: unknown): { kind: FailKind; message: string } {
  if (e instanceof Error && e.name === 'TimeoutError') return { kind: 'timeout', message: e.message };
  const info = describeError(e);
  const s = info.httpStatus;
  if (s === 429) return { kind: 'cloud_quota', message: 'The cloud service is busy or over its limit right now.' };
  if (s === 403) return { kind: 'cloud_rejected', message: 'Cannot reach the cloud securely right now.' };
  if (s !== undefined && s >= 500) return { kind: 'cloud_error', message: 'The cloud service had a problem.' };
  if (/failed to fetch|network/i.test(info.message) || info.name === 'TypeError') return { kind: 'cloud_offline', message: 'No connection to the cloud.' };
  return { kind: 'local_unavailable', message: info.message };
}

// The answers are short (prompts ask for under 150 words), but the cloud model may spend part of this budget on hidden thinking;
// 500 cut a brief off after one line. Raise it if answers are ever truncated again.
const CLOUD_TEXT_TOKENS = 2000;

type Ask = Pick<GenerateOptions, 'mode' | 'prompt' | 'image' | 'jsonSchema' | 'onDeviceSchema' | 'googleSearch' | 'maxOutputTokens'>;
type Asked = { ok: true; out: GenerateOutput; ms: number } | { ok: false; kind: FailKind; message: string; ms: number };

async function ask(a: Ask, ctx: RouteContext): Promise<Asked> {
  const cfg = ctx.config;
  const local = isLocalMode(a.mode);
  const budget = local ? cfg.local_timeout_ms : a.mode === 'PREFER_IN_CLOUD' ? cfg.cloud_timeout_ms + cfg.local_timeout_ms : Math.max(cfg.cloud_timeout_ms, cfg.local_timeout_ms);
  const t0 = performance.now();
  try {
    const out = await guarded(budget, (signal) => generate({ ...a, cloudModel: cfg.cloud_model_name, signal, timeoutMs: cfg.cloud_timeout_ms }));
    return { ok: true, out, ms: Math.round(performance.now() - t0) };
  } catch (e) {
    const c = classify(e);
    // A hung call may leave its session stuck; the next call builds a fresh one.
    if (c.kind === 'timeout') resetModels();
    return { ok: false, ...c, ms: Math.round(performance.now() - t0) };
  }
}

const done = (entry: TraceEntry) => void logTrace(entry).catch(() => undefined);

function parse<T>(text: string, check: (x: unknown) => string[]): { ok: true; value: T } | { ok: false } {
  try {
    const x: unknown = JSON.parse(text);
    return check(x).length ? { ok: false } : { ok: true, value: x as T };
  } catch {
    return { ok: false };
  }
}

/** Local language and length limits (blueprint: Remote Config max_local_chars, local languages). */
export function localLimit(text: string, cfg: Config): 'too_long' | 'language' | null {
  if (text.length > cfg.max_local_chars) return 'too_long';
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  return letters >= 20 && latin / letters < cfg.local_min_latin_ratio ? 'language' : null;
}

const describeSent = (input: CheckInput) => (input.image ? 'one screenshot' : `message text, ${input.text?.length ?? 0} characters`);

// ---------------------------------------------------------------- verdict call shared by check and deep read
async function verdictCall(
  mode: ModeName, input: CheckInput, ctx: RouteContext,
): Promise<{ ok: true; verdict: Verdict; source: Source; ms: number } | { ok: false; kind: FailKind; message: string; ms: number } | { ok: 'invalid'; ms: number }> {
  const cfg = ctx.config;
  const base = fill(cfg.triage_prompt, { brief: ctx.brief ? `\nCurrent scam patterns to keep in mind:\n${ctx.brief}\n` : '', message: input.text ?? '(see the attached screenshot)' });
  let total = 0;
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = attempt === 0 ? base : `${base}\n\nReturn ONLY one JSON object with exactly these keys: verdict, confidence, tactics, impersonates, reason.`;
    const r = await ask({ mode, prompt, image: input.image, jsonSchema: VERDICT_SCHEMA, onDeviceSchema: VERDICT_SCHEMA_BOUNDED }, ctx);
    total += r.ms;
    if (!r.ok) {
      // One retry for a local error that is not a timeout (blueprint: "local retry, then cloud with consent").
      if (isLocalMode(mode) && r.kind === 'local_unavailable' && attempt === 0) continue;
      return { ...r, ms: total };
    }
    const p = parse<Verdict>(r.out.text, checkVerdict);
    if (p.ok) return { ok: true, verdict: p.value, source: sourceOf(r.out.source), ms: total };
  }
  return { ok: 'invalid', ms: total };
}

function finishVerdict(
  v: Verdict, text: string, source: Source, mode: ModeName | 'none', ms: number, promptVersion: string, extra: Partial<Ok<CheckResult>> = {},
): Ok<CheckResult> {
  const signals = detectSignals(text, v.impersonates);
  const { verdict, raised } = applySignals(v, signals);
  return { ok: true, value: { verdict, signals, raisedBySignals: raised, basic: false }, source, mode, latencyMs: ms, promptVersion, ...extra };
}

/** What the small card hands to the full page so it can show the same result without asking the model again. */
export interface HandedResult { v: Verdict; source: Source; mode: ModeName | 'none'; ms: number; pv: string }

/** Rebuilds a result the card handed over. A link can be written by anyone, so only a verdict that makes the person
 *  MORE careful is trusted ("scam" or "suspicious"); anything else returns undefined and the page checks again itself. */
export function restoreResult(raw: string, text: string): Ok<CheckResult> | undefined {
  try {
    const h = JSON.parse(raw) as Partial<HandedResult>;
    if (checkVerdict(h.v).length > 0) return undefined;
    const v = h.v as Verdict;
    if (v.verdict !== 'likely_scam' && v.verdict !== 'suspicious') return undefined;
    if (h.source !== 'on_device' && h.source !== 'in_cloud') return undefined;
    const mode = (['PREFER_ON_DEVICE', 'ONLY_ON_DEVICE', 'PREFER_IN_CLOUD', 'ONLY_IN_CLOUD'] as const).find((m) => m === h.mode);
    if (!mode || typeof h.ms !== 'number' || typeof h.pv !== 'string') return undefined;
    return finishVerdict(v, text, h.source, mode, h.ms, h.pv.slice(0, 40));
  } catch {
    return undefined;
  }
}

/** Receipts row for a result the card already produced; the page makes no model call, and the row says so. */
export function recordHandedResult(o: Ok<CheckResult>, text: string): void {
  done({
    feature: 'check', modeAsked: o.mode, consent: o.mode === 'ONLY_ON_DEVICE' ? 'none' : 'cloud_check', sent: describeSent({ text }),
    promptVersion: o.promptVersion, source: o.source, latencyMs: o.latencyMs, outcome: 'ok', fallbackReason: 'result handed over from the card (checked there)',
  });
}

function basicResult(text: string, ms: number, promptVersion: string, why: string): Ok<CheckResult> {
  const signals = detectSignals(text);
  return {
    ok: true, value: { verdict: basicVerdict(signals), signals, raisedBySignals: false, basic: true },
    source: 'signals_only', mode: 'none', latencyMs: ms, promptVersion, fallbackReason: why,
  };
}

// ---------------------------------------------------------------- F1 check
export async function checkMessage(input: CheckInput, ctx: RouteContext, opts: { forceCloud?: boolean } = {}): Promise<Outcome<CheckResult>> {
  const cfg = ctx.config;
  const text = input.text ?? '';
  const pv = cfg.triage_prompt_version;
  const trace = (o: Outcome<CheckResult>, modeAsked: string, consent: string) =>
    done({
      feature: 'check', modeAsked, consent, sent: describeSent(input), promptVersion: pv,
      source: o.ok ? o.source : 'none', latencyMs: o.ok ? o.latencyMs : 0, outcome: o.ok ? 'ok' : o.kind,
      fallbackReason: o.ok ? o.fallbackReason : o.message,
    });
  const fail = (f: Fail, modeAsked: string): Fail => { trace(f, modeAsked, 'none'); return f; };

  const hasModel = ctx.readiness === 'available';
  const pending = ctx.readiness === 'downloading' || ctx.readiness === 'downloadable';
  const cloudOk = ctx.consents.cloud_check && !ctx.strict;

  // A long message or an unsupported language goes to deep read (F8), which asks its own consent.
  if (!opts.forceCloud && !input.image && cfg.enable_deep_read && localLimit(text, cfg)) return deepRead(text, ctx);

  let mode: ModeName;
  if (opts.forceCloud || (input.image && !cfg.local_images)) {
    if (ctx.strict) return fail({ ok: false, kind: 'local_unavailable', message: 'Strict private is on, so nothing is sent to the cloud.' }, 'ONLY_IN_CLOUD');
    if (!ctx.consents.cloud_check) return fail({ ok: false, kind: 'consent_needed', needs: 'cloud_check', message: 'Cloud checking needs your OK.' }, 'ONLY_IN_CLOUD');
    if (!ctx.online) return fail({ ok: false, kind: 'cloud_offline', message: 'You are offline, and this check needs the cloud.' }, 'ONLY_IN_CLOUD');
    mode = 'ONLY_IN_CLOUD';
  } else if (hasModel) {
    mode = cloudOk ? 'PREFER_ON_DEVICE' : 'ONLY_ON_DEVICE';
  } else if (pending) {
    return fail({ ok: false, kind: 'local_unavailable', offerCloud: !ctx.strict && ctx.online, message: 'The on-device model is still being set up.' }, 'ONLY_ON_DEVICE');
  } else {
    // This device has no model.
    if (!ctx.online) { const r = basicResult(text, 0, pv, 'offline and no on-device model'); trace(r, 'none', 'none'); return r; }
    if (ctx.strict) return fail({ ok: false, kind: 'local_unavailable', message: 'This device cannot check messages itself, and Strict private is on.' }, 'ONLY_ON_DEVICE');
    if (!ctx.consents.cloud_check) return fail({ ok: false, kind: 'consent_needed', needs: 'cloud_check', message: 'This device cannot check messages itself.' }, 'PREFER_ON_DEVICE');
    mode = 'PREFER_ON_DEVICE';
  }

  const consentUsed = mode === 'ONLY_ON_DEVICE' ? 'none' : 'cloud_check';
  let r = await verdictCall(mode, input, ctx);
  let reason: string | undefined;

  // Local mode failed: with consent and a connection, try the cloud and say why.
  const localish = isLocalMode(mode) || mode === 'PREFER_ON_DEVICE';
  if (!r.ok && localish && (r.kind === 'timeout' || r.kind === 'local_unavailable')) {
    if (cloudOk && ctx.online) {
      reason = r.kind === 'timeout' ? 'the on-device check timed out' : 'the on-device check failed';
      mode = 'ONLY_IN_CLOUD';
      r = await verdictCall(mode, input, ctx);
    } else {
      return fail({ ok: false, kind: r.kind, offerCloud: !ctx.strict && ctx.online, message: r.kind === 'timeout' ? 'The on-device check took too long and was stopped.' : r.message }, mode);
    }
  }
  if (r.ok === 'invalid') { const b = basicResult(text, r.ms, pv, 'the model did not return a usable answer'); trace(b, mode, consentUsed); return b; }
  if (!r.ok) return fail({ ok: false, kind: r.kind, message: r.message }, mode);

  const out = finishVerdict(r.verdict, text, r.source, mode, r.ms, pv, reason ? { fallbackReason: reason } : {});
  trace(out, mode, consentUsed);
  return out;
}

// ---------------------------------------------------------------- F8 deep read
export async function deepRead(text: string, ctx: RouteContext): Promise<Outcome<CheckResult>> {
  const cfg = ctx.config;
  const pv = cfg.triage_prompt_version;
  const trimmed = text.slice(0, cfg.max_local_chars);
  const input: CheckInput = { text };
  const trace = (o: Outcome<CheckResult>, mode: string, consent: string) =>
    done({
      feature: 'deep_read', modeAsked: mode, consent, sent: describeSent(input), promptVersion: pv,
      source: o.ok ? o.source : 'none', latencyMs: o.ok ? o.latencyMs : 0, outcome: o.ok ? 'ok' : o.kind,
      fallbackReason: o.ok ? o.fallbackReason : o.message,
    });

  const localLimited = async (why: string): Promise<Outcome<CheckResult>> => {
    if (ctx.readiness !== 'available') {
      if (!ctx.online) { const b = basicResult(text, 0, pv, why); trace(b, 'none', 'none'); return b; }
      const f: Fail = { ok: false, kind: 'local_unavailable', message: 'No on-device model is ready for a limited read.' };
      trace(f, 'ONLY_ON_DEVICE', 'none');
      return f;
    }
    const r = await verdictCall('ONLY_ON_DEVICE', { text: trimmed }, ctx);
    if (r.ok === 'invalid') { const b = basicResult(text, r.ms, pv, why); trace(b, 'ONLY_ON_DEVICE', 'none'); return b; }
    if (!r.ok) { const f: Fail = { ok: false, kind: r.kind, message: r.message }; trace(f, 'ONLY_ON_DEVICE', 'none'); return f; }
    const out = finishVerdict(r.verdict, text, r.source, 'ONLY_ON_DEVICE', r.ms, pv, { fallbackReason: why, limited: true });
    trace(out, 'ONLY_ON_DEVICE', 'none');
    return out;
  };

  if (ctx.strict || !ctx.online) return localLimited(ctx.strict ? 'Strict private is on: limited on-device read' : 'offline: limited on-device read');
  if (!ctx.consents.deep_read) {
    const f: Fail = { ok: false, kind: 'consent_needed', needs: 'deep_read', message: 'This message needs a fuller read than this device can give.' };
    trace(f, 'PREFER_IN_CLOUD', 'none');
    return f;
  }
  const r = await verdictCall('PREFER_IN_CLOUD', input, ctx);
  if (r.ok === 'invalid') { const b = basicResult(text, r.ms, pv, 'the model did not return a usable answer'); trace(b, 'PREFER_IN_CLOUD', 'deep_read'); return b; }
  if (!r.ok) {
    if (r.kind === 'cloud_quota' || r.kind === 'cloud_error' || r.kind === 'timeout' || r.kind === 'cloud_offline') {
      return localLimited(`the cloud ${r.kind === 'timeout' ? 'timed out' : 'was unavailable'}: limited on-device read`);
    }
    const f: Fail = { ok: false, kind: r.kind, message: r.message };
    trace(f, 'PREFER_IN_CLOUD', 'deep_read');
    return f;
  }
  const out = finishVerdict(r.verdict, text, r.source, 'PREFER_IN_CLOUD', r.ms, pv);
  trace(out, 'PREFER_IN_CLOUD', 'deep_read');
  return out;
}

// ---------------------------------------------------------------- F5 claims pack and verify
const PHONE_RE = /\+?\d[\d\s().-]{6,}\d/g;

export async function buildClaimsPack(text: string, ctx: RouteContext): Promise<ClaimItem[]> {
  const items: ClaimItem[] = [];
  const seen = new Set<string>();
  const add = (kind: ClaimItem['kind'], value: string) => {
    const v = value.trim();
    if (v && v.toLowerCase() !== 'none' && !seen.has(`${kind}:${v}`)) { seen.add(`${kind}:${v}`); items.push({ kind, value: v }); }
  };
  if (ctx.readiness === 'available') {
    const r = await ask({ mode: 'ONLY_ON_DEVICE', prompt: fill(ctx.config.claims_prompt, { message: text.slice(0, ctx.config.max_local_chars) }), jsonSchema: CLAIMS_SCHEMA, onDeviceSchema: CLAIMS_SCHEMA_BOUNDED }, ctx);
    if (r.ok) {
      const p = parse<{ claimedSender: string; pattern: string }>(r.out.text, checkClaims);
      if (p.ok) { add('sender', p.value.claimedSender); add('pattern', p.value.pattern); }
    }
  }
  for (const h of extractHosts(text)) add('domain', h);
  for (const m of text.match(PHONE_RE) ?? []) add('phone', m);
  done({
    feature: 'claims', modeAsked: ctx.readiness === 'available' ? 'ONLY_ON_DEVICE' : 'none', consent: 'none', sent: 'nothing (built on this device)',
    promptVersion: ctx.config.claims_prompt_version, source: ctx.readiness === 'available' ? 'on_device' : 'signals_only', latencyMs: 0, outcome: 'ok',
  });
  return items.slice(0, 8);
}

export interface VerifyResult { text: string; sources: Array<{ title: string; uri: string }>; searchSuggestionsHtml?: string }

export async function verifyClaims(items: ClaimItem[], ctx: RouteContext): Promise<Outcome<VerifyResult>> {
  const cfg = ctx.config;
  const pv = cfg.verify_prompt_version;
  const sent = `${items.length} claim${items.length === 1 ? '' : 's'}: ${items.map((i) => i.kind).join(', ')}`;
  const trace = (o: Outcome<VerifyResult>) =>
    done({
      feature: 'verify', modeAsked: 'ONLY_IN_CLOUD', consent: 'claims', sent, promptVersion: pv,
      source: o.ok ? o.source : 'none', latencyMs: o.ok ? o.latencyMs : 0, outcome: o.ok ? 'ok' : o.kind, fallbackReason: o.ok ? undefined : o.message,
    });
  const fail = (f: Fail): Fail => { trace(f); return f; };

  if (!items.length) return fail({ ok: false, kind: 'invalid_output', message: 'There is nothing to check.' });
  if (ctx.strict) return fail({ ok: false, kind: 'local_unavailable', message: 'Strict private is on, so nothing is sent to the cloud.' });
  if (!ctx.consents.claims) return fail({ ok: false, kind: 'consent_needed', needs: 'claims', message: 'Checking claims needs your OK.' });
  if (!ctx.online) return fail({ ok: false, kind: 'cloud_offline', message: 'You are offline. This check will run when you reconnect.' });

  const claims = items.map((i) => `- ${i.kind}: ${i.value}`).join('\n');
  const prompt = fill(cfg.verify_prompt, { claims });
  const delays = [1000, 3000];
  let last: Fail = { ok: false, kind: 'cloud_error', message: 'Verification is unavailable right now.' };
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    const r = await ask({ mode: 'ONLY_IN_CLOUD', prompt, googleSearch: true, maxOutputTokens: CLOUD_TEXT_TOKENS }, ctx);
    if (r.ok) {
      const out: Ok<VerifyResult> = {
        ok: true, value: { text: r.out.text.replace(/\*\*/g, '').trim(), sources: r.out.grounding?.sources ?? [], searchSuggestionsHtml: r.out.grounding?.searchSuggestionsHtml },
        source: sourceOf(r.out.source), mode: 'ONLY_IN_CLOUD', latencyMs: r.ms, promptVersion: pv,
      };
      trace(out);
      return out;
    }
    last = { ok: false, kind: r.kind, message: r.kind === 'cloud_quota' || r.kind === 'cloud_error' ? 'Verification is unavailable right now.' : r.message };
    if (r.kind !== 'cloud_quota' && r.kind !== 'cloud_error' && r.kind !== 'timeout') break;
    const delay = delays[attempt];
    if (delay !== undefined) await timing.wait(delay);
  }
  return fail(last);
}

// ---------------------------------------------------------------- F4 brief
export function weekId(d = new Date()): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(t.getUTCFullYear(), 0, 1);
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t.getTime() - yearStart) / 86_400_000 + 1) / 7)).padStart(2, '0')}`;
}

/** Returns the cached brief while it is fresh; otherwise makes at most one grounded cloud call. No user content is sent. */
export async function refreshBrief(region: string, ctx: RouteContext, cached?: BriefRow, force = false): Promise<Outcome<BriefRow>> {
  const cfg = ctx.config;
  const pv = cfg.brief_prompt_version;
  const age = cached ? (Date.now() - Date.parse(cached.createdAt)) / 3_600_000 : Infinity;
  if (cached && !force && age < cfg.brief_ttl_hours && cached.region === region) {
    return { ok: true, value: cached, source: 'unreported', mode: 'none', latencyMs: 0, promptVersion: cached.promptVersion, fallbackReason: 'cached' };
  }
  const trace = (o: Outcome<BriefRow>) =>
    done({
      feature: 'brief', modeAsked: 'ONLY_IN_CLOUD', consent: 'none (no message content)', sent: `region setting only: ${region}`, promptVersion: pv,
      source: o.ok ? o.source : 'none', latencyMs: o.ok ? o.latencyMs : 0, outcome: o.ok ? 'ok' : o.kind, fallbackReason: o.ok ? undefined : o.message,
    });
  const stale = (f: Fail): Outcome<BriefRow> => (cached ? { ok: true, value: cached, source: 'unreported', mode: 'none', latencyMs: 0, promptVersion: cached.promptVersion, fallbackReason: `kept the saved copy: ${f.message}` } : f);
  if (ctx.strict) return stale({ ok: false, kind: 'local_unavailable', message: 'Strict private is on.' });
  if (!ctx.online) return stale({ ok: false, kind: 'cloud_offline', message: 'You are offline.' });

  const r = await ask({ mode: 'ONLY_IN_CLOUD', prompt: fill(cfg.brief_prompt, { region }), googleSearch: true, maxOutputTokens: CLOUD_TEXT_TOKENS }, ctx);
  if (!r.ok) { const f: Fail = { ok: false, kind: r.kind, message: r.message }; trace(f); return stale(f); }
  const row: BriefRow = {
    weekId: weekId(), region, compactText: r.out.text.replace(/\*\*/g, '').trim(), sources: r.out.grounding?.sources ?? [],
    searchSuggestionsHtml: r.out.grounding?.searchSuggestionsHtml,
    model: cfg.cloud_model_name, promptVersion: pv, createdAt: new Date().toISOString(),
  };
  await putBrief(row);
  const out: Ok<BriefRow> = { ok: true, value: row, source: sourceOf(r.out.source), mode: 'ONLY_IN_CLOUD', latencyMs: r.ms, promptVersion: pv };
  trace(out);
  return out;
}

// ---------------------------------------------------------------- warm-up
/** A tiny on-device request, so the first real check is not the one that loads the model. Sends nothing anywhere; never throws. */
export async function warmDevice(ctx: RouteContext): Promise<void> {
  if (ctx.readiness !== 'available') return;
  const r = await ask({ mode: 'ONLY_ON_DEVICE', prompt: 'Reply with one word: ok' }, ctx);
  done({
    feature: 'prepare', modeAsked: 'ONLY_ON_DEVICE', consent: 'none', sent: 'a one-word warm-up prompt, no message', promptVersion: '-',
    source: r.ok ? sourceOf(r.out.source) : 'none', latencyMs: r.ms, outcome: r.ok ? 'ok' : r.kind, fallbackReason: r.ok ? 'warm-up' : r.message,
  });
}

// ---------------------------------------------------------------- F7 getting ready
/** Must run on a user gesture. Resolves when the on-device model is ready to answer. */
export async function prepareDevice(ctx: RouteContext, onProgress: (fraction: number) => void): Promise<Outcome<null>> {
  const t0 = performance.now();
  try {
    await initDeviceModel('ONLY_ON_DEVICE', ctx.config.cloud_model_name, onProgress);
    const ms = Math.round(performance.now() - t0);
    done({ feature: 'prepare', modeAsked: 'ONLY_ON_DEVICE', consent: 'none', sent: 'nothing', promptVersion: '-', source: 'on_device', latencyMs: ms, outcome: 'ok' });
    return { ok: true, value: null, source: 'on_device', mode: 'ONLY_ON_DEVICE', latencyMs: ms, promptVersion: '-' };
  } catch (e) {
    const c = classify(e);
    done({ feature: 'prepare', modeAsked: 'ONLY_ON_DEVICE', consent: 'none', sent: 'nothing', promptVersion: '-', source: 'none', latencyMs: 0, outcome: c.kind, fallbackReason: c.message });
    return { ok: false, kind: c.kind, message: c.message };
  }
}
