// The verdict contract (docs/BLUEPRINT.md section 11), defined once as plain JSON Schema so the router
// can pass the same object to inCloudParams.generationConfig.responseSchema and
// onDeviceParams.promptOptions.responseConstraint. No SDK import here on purpose.

export const VERDICTS = ['likely_scam', 'suspicious', 'no_red_flags', 'cannot_tell'] as const;
export const CONFIDENCES = ['low', 'medium', 'high'] as const;
export const TACTICS = [
  'urgency', 'impersonation', 'payment_request', 'credential_request', 'threat',
  'prize_or_refund', 'secrecy', 'suspicious_link', 'unusual_payment_method', 'emotional_appeal',
] as const;

export type Tactic = (typeof TACTICS)[number];

export interface Verdict {
  verdict: (typeof VERDICTS)[number];
  confidence: (typeof CONFIDENCES)[number];
  tactics: Tactic[];
  impersonates: string;
  reason: string;
}

export const VERDICT_SCHEMA = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: [...VERDICTS] },
    confidence: { type: 'string', enum: [...CONFIDENCES] },
    tactics: { type: 'array', items: { type: 'string', enum: [...TACTICS] } },
    impersonates: { type: 'string' },
    reason: { type: 'string' },
  },
  required: ['verdict', 'confidence', 'tactics', 'impersonates', 'reason'],
};

/**
 * Same shape as VERDICT_SCHEMA, with length and size limits. Used for the on-device model only: an unbounded
 * string or list lets constrained decoding run on without end, which is the likely cause of the on-device hangs
 * seen on 14 and 26 Nov. The cloud keeps VERDICT_SCHEMA unchanged (docs/DECISIONS.md D9).
 */
export const VERDICT_SCHEMA_BOUNDED = {
  ...VERDICT_SCHEMA,
  properties: {
    ...VERDICT_SCHEMA.properties,
    tactics: { type: 'array', items: { type: 'string', enum: [...TACTICS] }, maxItems: TACTICS.length },
    impersonates: { type: 'string', maxLength: 40 },
    reason: { type: 'string', maxLength: 240 },
  },
};

/** What the local model pulls out of a message for the claims pack (F5). Domains and phones come from regex, not the model. */
export interface ClaimsExtract { claimedSender: string; pattern: string }

export const CLAIMS_SCHEMA = {
  type: 'object',
  properties: { claimedSender: { type: 'string' }, pattern: { type: 'string' } },
  required: ['claimedSender', 'pattern'],
};

export const CLAIMS_SCHEMA_BOUNDED = {
  ...CLAIMS_SCHEMA,
  properties: { claimedSender: { type: 'string', maxLength: 60 }, pattern: { type: 'string', maxLength: 60 } },
};

export function checkClaims(x: unknown): string[] {
  if (typeof x !== 'object' || x === null) return ['not an object'];
  const v = x as Record<string, unknown>;
  return (['claimedSender', 'pattern'] as const).filter((k) => typeof v[k] !== 'string').map((k) => `${k} missing`);
}

/** Returns what is wrong with a model's answer; an empty list means it fits the contract. */
export function checkVerdict(x: unknown): string[] {
  if (typeof x !== 'object' || x === null) return ['not an object'];
  const v = x as Record<string, unknown>;
  const problems: string[] = [];
  const oneOf = (key: string, allowed: readonly string[]) => {
    const value = v[key];
    if (typeof value !== 'string' || !allowed.includes(value)) problems.push(`${key} not one of ${allowed.join('|')}`);
  };
  oneOf('verdict', VERDICTS);
  oneOf('confidence', CONFIDENCES);
  if (!Array.isArray(v.tactics) || v.tactics.some((t) => typeof t !== 'string' || !(TACTICS as readonly string[]).includes(t))) {
    problems.push('tactics not an array of allowed tactics');
  }
  if (typeof v.impersonates !== 'string' || v.impersonates.trim() === '') problems.push('impersonates missing');
  if (typeof v.reason !== 'string' || v.reason.trim() === '') problems.push('reason missing');
  else if (v.reason.trim().split(/\s+/).length > 30) problems.push('reason over 30 words');
  return problems;
}
