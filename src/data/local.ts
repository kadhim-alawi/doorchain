// IndexedDB through Dexie: history, verification queue, traces, brief cache, consents and settings.
// Message content never leaves the device from here. Storage can be blocked (private windows), so
// callers treat every function as best-effort.
import Dexie, { type EntityTable } from 'dexie';
import type { Verdict } from '../inference/schemas';
import type { Consent } from '../inference/consent';

export interface CheckRow {
  id?: number;
  at: string;
  inputKind: 'text' | 'image';
  /** Kept only when the person keeps history. */
  text?: string;
  verdict: Verdict;
  source: string;
  mode: string;
  latencyMs: number;
  promptVersion: string;
  signals: string[];
}

export interface QueueRow {
  id?: number;
  at: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  /** Only the approved claims, never the message. */
  claims: ClaimItem[];
  resultText?: string;
  sources?: Array<{ title: string; uri: string }>;
  error?: string;
}

export interface ClaimItem { kind: 'sender' | 'domain' | 'phone' | 'pattern'; value: string }

export interface TraceRow {
  id?: number;
  at: string;
  feature: 'check' | 'deep_read' | 'claims' | 'verify' | 'brief' | 'prepare';
  modeAsked: string;
  source: string;
  latencyMs: number;
  consent: string;
  sent: string;
  promptVersion: string;
  outcome: string;
  fallbackReason?: string;
}

export interface BriefRow {
  weekId: string;
  region: string;
  compactText: string;
  sources: Array<{ title: string; uri: string }>;
  /** Google's required Search suggestions markup, shown with the brief. */
  searchSuggestionsHtml?: string;
  model: string;
  promptVersion: string;
  createdAt: string;
}

interface KvRow { key: string; value: unknown }

class DoorchainDb extends Dexie {
  checks!: EntityTable<CheckRow, 'id'>;
  queue!: EntityTable<QueueRow, 'id'>;
  traces!: EntityTable<TraceRow, 'id'>;
  briefs!: EntityTable<BriefRow, 'weekId'>;
  kv!: EntityTable<KvRow, 'key'>;

  constructor(name = 'doorchain') {
    super(name);
    this.version(1).stores({ checks: '++id, at', queue: '++id, status, at', traces: '++id, at', briefs: 'weekId', kv: 'key' });
  }
}

export const db = new DoorchainDb();

// ---- consents and settings (kv)
export interface Settings { strict: boolean; keepHistory: boolean; region: string; textScale: number }
export const SETTING_DEFAULTS: Settings = { strict: false, keepHistory: true, region: 'worldwide', textScale: 1 };

async function getKv<T>(key: string, fallback: T): Promise<T> {
  try {
    const row = await db.kv.get(key);
    return row ? (row.value as T) : fallback;
  } catch {
    return fallback;
  }
}
async function setKv(key: string, value: unknown): Promise<void> {
  try {
    await db.kv.put({ key, value });
  } catch {
    /* storage blocked: the choice lasts only for this page load */
  }
}

export const getConsent = (c: Consent) => getKv<boolean>(`consent:${c}`, false);
export const setConsent = (c: Consent, on: boolean) => setKv(`consent:${c}`, on);
export const getSettings = async (): Promise<Settings> => ({ ...SETTING_DEFAULTS, ...(await getKv<Partial<Settings>>('settings', {})) });
export const saveSettings = (s: Settings) => setKv('settings', s);

// ---- history
export async function addCheck(row: CheckRow): Promise<void> {
  try { await db.checks.add(row); } catch { /* best effort */ }
}
export const listChecks = (): Promise<CheckRow[]> => db.checks.orderBy('at').reverse().limit(50).toArray().catch(() => []);
export const clearChecks = () => db.checks.clear().catch(() => undefined);

// ---- traces
export async function addTrace(row: TraceRow): Promise<void> {
  try { await db.traces.add(row); } catch { /* best effort */ }
}
export const listTraces = (): Promise<TraceRow[]> => db.traces.orderBy('at').reverse().limit(200).toArray().catch(() => []);
export const clearTraces = () => db.traces.clear().catch(() => undefined);

// ---- verification queue
export async function enqueue(claims: ClaimItem[]): Promise<number | undefined> {
  try { return await db.queue.add({ at: new Date().toISOString(), status: 'queued', claims }); } catch { return undefined; }
}
export const listQueue = (): Promise<QueueRow[]> => db.queue.orderBy('at').reverse().limit(30).toArray().catch(() => []);
export const updateQueue = (id: number, patch: Partial<QueueRow>) => db.queue.update(id, patch).catch(() => 0);

// ---- brief cache
export const getBrief = (weekId: string) => db.briefs.get(weekId).catch(() => undefined);
export const putBrief = (row: BriefRow) => db.briefs.put(row).catch(() => undefined);
export const latestBrief = () => db.briefs.orderBy('createdAt').last().catch(() => undefined);
