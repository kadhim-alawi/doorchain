import { describe, expect, it } from 'vitest';
import { nextSteps } from '../src/inference/nextSteps';
import type { Verdict } from '../src/inference/schemas';
import { applySignals, basicVerdict, detectSignals, extractHosts } from '../src/inference/signals';
import { segments, tacticSpans } from '../src/ui/spans';

const v = (verdict: Verdict['verdict'], tactics: Verdict['tactics'] = []): Verdict => ({ verdict, confidence: 'medium', tactics, impersonates: 'none', reason: 'x' });

describe('detectSignals', () => {
  it('finds gift cards and crypto', () => {
    expect(detectSignals('Please buy a gift card and send the numbers').map((s) => s.id)).toContain('gift_card_or_crypto');
    expect(detectSignals('Pay in Bitcoin today').map((s) => s.id)).toContain('gift_card_or_crypto');
  });
  it('finds a request for a one-time code, not a mere mention', () => {
    expect(detectSignals('Reply with the code we just sent you').map((s) => s.id)).toContain('one_time_code');
    expect(detectSignals('Please share the verification code with me').map((s) => s.id)).toContain('one_time_code');
    expect(detectSignals('Your code is 123456. Do not share it.').map((s) => s.id)).not.toContain('one_time_code');
  });
  it('flags link shorteners', () => {
    expect(detectSignals('See https://bit.ly/abc123').map((s) => s.id)).toContain('link_shortener');
  });
  it('flags a link that does not match the claimed brand, and look-alikes, but not the real domain', () => {
    const t = 'Harborline Bank: log in at https://harborline-verify.example/login';
    expect(detectSignals(t, 'Harborline Bank').map((s) => s.id)).toContain('brand_domain_mismatch');
    expect(detectSignals('Visit https://totally-other.example', 'Harborline Bank').map((s) => s.id)).toContain('brand_domain_mismatch');
    expect(detectSignals('Visit https://harborline.example/help', 'Harborline Bank').map((s) => s.id)).not.toContain('brand_domain_mismatch');
  });
  it('finds nothing in a plain message', () => {
    expect(detectSignals('Hi Sam, your appointment is on Tuesday at 3.')).toEqual([]);
  });
  it('extracts hosts', () => {
    expect(extractHosts('go to https://A.example/x and harborline-verify.example')).toEqual(['a.example', 'harborline-verify.example']);
  });
});

describe('applySignals: only ever raises', () => {
  const strong = detectSignals('send a gift card');
  const weak = detectSignals('see https://bit.ly/x');

  it('does nothing without signals', () => {
    expect(applySignals(v('no_red_flags'), [])).toEqual({ verdict: v('no_red_flags'), raised: false });
  });
  it('raises no_red_flags and cannot_tell to suspicious', () => {
    expect(applySignals(v('no_red_flags'), weak).verdict.verdict).toBe('suspicious');
    expect(applySignals(v('cannot_tell'), weak).verdict.verdict).toBe('suspicious');
  });
  it('raises suspicious to likely_scam only on a strong signal', () => {
    expect(applySignals(v('suspicious'), weak).verdict.verdict).toBe('suspicious');
    expect(applySignals(v('suspicious'), strong).verdict.verdict).toBe('likely_scam');
  });
  it('never lowers a verdict and never drops tactics', () => {
    const out = applySignals(v('likely_scam', ['urgency']), weak).verdict;
    expect(out.verdict).toBe('likely_scam');
    expect(out.tactics).toEqual(['urgency', 'suspicious_link']);
  });
});

describe('basicVerdict', () => {
  it('is cannot_tell with no signals, never "no_red_flags" or safe', () => {
    expect(basicVerdict([]).verdict).toBe('cannot_tell');
  });
  it('rises with signals', () => {
    expect(basicVerdict(detectSignals('send a gift card')).verdict).toBe('likely_scam');
    expect(basicVerdict(detectSignals('see https://bit.ly/x')).verdict).toBe('suspicious');
  });
});

describe('nextSteps', () => {
  it('gives at most three steps and ends with independent confirmation', () => {
    const s = nextSteps({ verdict: 'likely_scam', tactics: ['urgency', 'credential_request', 'threat'] });
    expect(s).toHaveLength(3);
    expect(s[2]).toMatch(/Confirm independently/);
  });
  it('warns that no red flags is not safe', () => {
    expect(nextSteps({ verdict: 'no_red_flags', tactics: [] })[0]).toMatch(/not the same as safe/);
  });
});

describe('tacticSpans', () => {
  const text = 'Harborline Bank: locked. Verify within 30 minutes at https://harborline-verify.example/login';
  it('underlines tactics in the original text without overlaps', () => {
    const spans = tacticSpans(text, ['urgency', 'suspicious_link', 'threat', 'impersonation'], 'Harborline Bank');
    expect(spans.length).toBeGreaterThan(2);
    for (let i = 1; i < spans.length; i++) expect(spans[i]?.start).toBeGreaterThanOrEqual(spans[i - 1]?.end ?? 0);
    expect(segments(text, spans).map((s) => s.text).join('')).toBe(text);
  });
  it('returns no spans for unmatched tactics', () => {
    expect(tacticSpans('hello there', ['secrecy'])).toEqual([]);
  });
});
