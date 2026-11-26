import type { Label } from './messages';

export type EvalConfig = 'local' | 'local_brief' | 'cloud' | 'local_fresh';

export interface EvalRow {
  id: string;
  label: Label;
  config: EvalConfig;
  /** The verdict, or an error kind when no verdict came back. */
  result: 'likely_scam' | 'suspicious' | 'no_red_flags' | 'cannot_tell' | 'error';
  confidence?: string;
  source?: string;
  ms: number;
  /** True when the model's answer was unusable and only fixed rules produced the verdict. */
  basic: boolean;
  errorKind?: string;
  errorMessage?: string;
}

export interface Summary {
  config: EvalConfig;
  scams: number;
  scamsCaught: number;
  /** Scams rated likely_scam (the strongest level) on their own. */
  scamsLikely: number;
  legit: number;
  legitWronglyFlagged: number;
  /** Legitimate messages rated likely_scam, rated suspicious, and rated no_red_flags. */
  legitLikely: number;
  legitSuspicious: number;
  legitNoRedFlags: number;
  cannotTell: number;
  errors: number;
  unusableAnswers: number;
  medianMs: number;
  /** Fraction of messages with a model-made verdict, for the "invalid JSON under 1 in 30" target. */
  total: number;
}

const FLAGGED = new Set(['likely_scam', 'suspicious']);

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? (s[mid] ?? 0) : Math.round(((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2);
}

/** Scams caught = flagged as suspicious or likely_scam. Legit wrongly flagged = flagged. "Cannot tell" is counted on its own. */
export function summarize(rows: EvalRow[], config: EvalConfig): Summary {
  const r = rows.filter((x) => x.config === config);
  const scams = r.filter((x) => x.label === 'scam');
  const legit = r.filter((x) => x.label === 'legit');
  return {
    config,
    scams: scams.length,
    scamsCaught: scams.filter((x) => FLAGGED.has(x.result)).length,
    scamsLikely: scams.filter((x) => x.result === 'likely_scam').length,
    legit: legit.length,
    legitWronglyFlagged: legit.filter((x) => FLAGGED.has(x.result)).length,
    legitLikely: legit.filter((x) => x.result === 'likely_scam').length,
    legitSuspicious: legit.filter((x) => x.result === 'suspicious').length,
    legitNoRedFlags: legit.filter((x) => x.result === 'no_red_flags').length,
    cannotTell: r.filter((x) => x.result === 'cannot_tell').length,
    errors: r.filter((x) => x.result === 'error').length,
    unusableAnswers: r.filter((x) => x.basic).length,
    medianMs: median(r.filter((x) => x.result !== 'error').map((x) => x.ms)),
    total: r.length,
  };
}
