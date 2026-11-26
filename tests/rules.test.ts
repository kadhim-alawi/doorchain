import { describe, expect, it } from 'vitest';

// Reads every source file as text, so the "never bend" rules in CLAUDE.md hold even for code nobody has run.
const sources = import.meta.glob<string>('../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

// Allowed only inside src/inference/router/.
const ROUTER_ONLY = /['"](firebase\/(ai|vertexai)|@firebase\/(ai|vertexai))['"]/;

// The one named exception (docs/DECISIONS.md D5): a read-only availability question, no message content.
const CHROME_AI_ALLOWED_IN = '/diagnostics/chromeAvailability.ts';

// Not allowed anywhere, router included.
const NEVER: Array<[string, RegExp]> = [
  ['another model SDK', /['"](@google\/genai|@google\/generative-ai|openai|@anthropic-ai\/sdk)['"]/],
  ['direct model endpoint', /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/],
  ['Cloud Functions', /['"]firebase\/functions['"]/],
];

// Chrome's built-in AI, called directly. Allowed in one file only.
const CHROME_AI = /\b(?:window|self|globalThis)\.(?:ai|Summarizer|Writer|Rewriter|Translator|LanguageDetector|Proofreader)\b|\bLanguageModel\b/;

describe('hard rules', () => {
  it('scans real files, including the router', () => {
    const paths = Object.keys(sources);
    expect(paths.length).toBeGreaterThan(3);
    expect(paths.some((p) => p.includes('/inference/router/'))).toBe(true);
  });

  it('only src/inference/router imports firebase/ai', () => {
    const offenders = Object.entries(sources)
      .filter(([path, text]) => !path.includes('/inference/router/') && ROUTER_ONLY.test(text))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it.each(NEVER)('no source file uses %s', (_name, pattern) => {
    const offenders = Object.entries(sources).filter(([, text]) => pattern.test(text)).map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it('Chrome built-in AI is touched only by the diagnostics availability file', () => {
    const offenders = Object.entries(sources)
      .filter(([path, text]) => !path.endsWith(CHROME_AI_ALLOWED_IN) && CHROME_AI.test(text))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it('the exception file exists and asks only for availability', () => {
    const file = Object.entries(sources).find(([p]) => p.endsWith(CHROME_AI_ALLOWED_IN));
    expect(file).toBeDefined();
    expect(file?.[1]).not.toMatch(/LanguageModel\)?\.?create|\.prompt\(|promptStreaming/);
  });

  it('the patterns do catch what they should (guard against a vacuous pass)', () => {
    expect(ROUTER_ONLY.test(`import { getAI } from 'firebase/ai';`)).toBe(true);
    const bad = ['const s = await LanguageModel.create();', 'self.ai.languageModel', 'window.Summarizer', 'globalThis.LanguageModel'];
    for (const text of bad) expect(CHROME_AI.test(text), text).toBe(true);
    const others = [`from "@google/genai"`, 'https://generativelanguage.googleapis.com/v1', `from 'firebase/functions'`];
    for (const text of others) expect(NEVER.some(([, re]) => re.test(text)), text).toBe(true);
  });
});
