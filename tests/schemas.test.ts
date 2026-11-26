import { describe, expect, it } from 'vitest';
import { checkVerdict, CONFIDENCES, TACTICS, VERDICT_SCHEMA, VERDICTS } from '../src/inference/schemas';

const good = {
  verdict: 'likely_scam',
  confidence: 'high',
  tactics: ['urgency', 'credential_request'],
  impersonates: 'Harborline Bank',
  reason: 'Asks for a code and threatens to close the account within 30 minutes.',
};

describe('checkVerdict', () => {
  it('accepts a well-formed verdict', () => {
    expect(checkVerdict(good)).toEqual([]);
  });

  it('accepts an empty tactics list', () => {
    expect(checkVerdict({ ...good, verdict: 'no_red_flags', tactics: [] })).toEqual([]);
  });

  it('rejects "safe" and other values outside the enums', () => {
    expect(checkVerdict({ ...good, verdict: 'safe' })).toHaveLength(1);
    expect(checkVerdict({ ...good, confidence: 'certain' })).toHaveLength(1);
    expect(checkVerdict({ ...good, tactics: ['urgency', 'vibes'] })).toHaveLength(1);
  });

  it('rejects missing fields and non-objects', () => {
    expect(checkVerdict(null)).toEqual(['not an object']);
    expect(checkVerdict('likely_scam')).toEqual(['not an object']);
    expect(checkVerdict({}).length).toBe(5);
  });

  it('rejects a reason over 30 words', () => {
    expect(checkVerdict({ ...good, reason: Array.from({ length: 31 }, () => 'word').join(' ') })).toEqual(['reason over 30 words']);
    expect(checkVerdict({ ...good, reason: Array.from({ length: 30 }, () => 'word').join(' ') })).toEqual([]);
  });
});

describe('VERDICT_SCHEMA', () => {
  it('uses the same enum lists as the validator', () => {
    expect(VERDICT_SCHEMA.properties.verdict.enum).toEqual([...VERDICTS]);
    expect(VERDICT_SCHEMA.properties.confidence.enum).toEqual([...CONFIDENCES]);
    expect(VERDICT_SCHEMA.properties.tactics.items.enum).toEqual([...TACTICS]);
    expect(VERDICT_SCHEMA.required).toEqual(['verdict', 'confidence', 'tactics', 'impersonates', 'reason']);
  });
});
