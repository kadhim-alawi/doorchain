// Append-only log of every model call, for Receipts and the test script (blueprint section 14).
// Rows describe what was asked and what was sent in words ("message text, 214 characters"), never the content itself.
import { addTrace, listTraces, type TraceRow } from '../data/local';

export type TraceEntry = Omit<TraceRow, 'id' | 'at'>;

export async function logTrace(entry: TraceEntry): Promise<void> {
  await addTrace({ ...entry, at: new Date().toISOString() });
}

export async function exportTracesJson(): Promise<string> {
  return JSON.stringify({ app: 'doorchain', exportedAt: new Date().toISOString(), traces: await listTraces() }, null, 2);
}
