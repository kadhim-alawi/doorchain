import { describe, expect, it } from 'vitest';
import { EVAL_MESSAGES, FRESH_MESSAGES } from '../src/eval/messages';
import { median, summarize, type EvalRow } from '../src/eval/metrics';

describe('eval set', () => {
  it('has 30 messages, half scams and half legitimate, with unique ids', () => {
    expect(EVAL_MESSAGES).toHaveLength(30);
    expect(EVAL_MESSAGES.filter((m) => m.label === 'scam')).toHaveLength(15);
    expect(new Set(EVAL_MESSAGES.map((m) => m.id)).size).toBe(30);
  });

  it('has 10 fresh messages (5 and 5) that are not in the main set', () => {
    expect(FRESH_MESSAGES).toHaveLength(10);
    expect(FRESH_MESSAGES.filter((m) => m.label === 'scam')).toHaveLength(5);
    const main = new Set(EVAL_MESSAGES.map((m) => m.text));
    expect(FRESH_MESSAGES.every((m) => !main.has(m.text))).toBe(true);
    expect(new Set([...EVAL_MESSAGES, ...FRESH_MESSAGES].map((m) => m.id)).size).toBe(40);
  });

  it('uses only invented domains and no real-looking personal data', () => {
    const text = [...EVAL_MESSAGES, ...FRESH_MESSAGES].map((m) => m.text).join('\n');
    const domains = [...text.matchAll(/https?:\/\/([^\s/]+)/g)].map((m) => m[1] ?? '');
    for (const d of domains) expect(d.endsWith('.example') || d === 'bit.ly', d).toBe(true);
    expect(text).not.toMatch(/[\w.]+@[\w.]+\.\w+/);
  });
});

describe('summarize', () => {
  const row = (label: EvalRow['label'], result: EvalRow['result'], over: Partial<EvalRow> = {}): EvalRow => ({ id: 'x', label, config: 'local', result, ms: 1000, basic: false, ...over });

  it('counts caught scams, wrongly flagged legit messages, and cannot tell separately', () => {
    const s = summarize([
      row('scam', 'likely_scam'), row('scam', 'suspicious'), row('scam', 'no_red_flags'), row('scam', 'cannot_tell'),
      row('legit', 'no_red_flags'), row('legit', 'suspicious'), row('legit', 'cannot_tell'), row('legit', 'error', { ms: 5 }),
    ], 'local');
    expect(s).toMatchObject({
      scams: 4, scamsCaught: 2, scamsLikely: 1, legit: 4, legitWronglyFlagged: 1, legitLikely: 0, legitSuspicious: 1, legitNoRedFlags: 1,
      cannotTell: 2, errors: 1, total: 8,
    });
  });

  it('ignores other configs and reports unusable answers and the median', () => {
    const s = summarize([row('scam', 'suspicious', { basic: true, ms: 3000 }), row('scam', 'likely_scam', { config: 'cloud' })], 'local');
    expect(s.total).toBe(1);
    expect(s.unusableAnswers).toBe(1);
    expect(median([5, 1, 3])).toBe(3);
    expect(median([1, 2, 3, 4])).toBe(3);
    expect(median([])).toBe(0);
  });
});
