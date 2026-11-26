// The ONE named exception to "no direct Chrome AI API" (docs/DECISIONS.md D5): a read-only status
// question that carries no message content. Everything else goes through src/inference/router.
// tests/rules.test.ts allows the LanguageModel identifier in this file only.

export type Availability = 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported';

interface LanguageModelStatic { availability(): Promise<string> }

export async function deviceAvailability(): Promise<Availability> {
  const lm = (globalThis as { LanguageModel?: LanguageModelStatic }).LanguageModel;
  if (!lm) return 'unsupported';
  try {
    const a = await lm.availability();
    return a === 'available' || a === 'downloadable' || a === 'downloading' ? a : 'unavailable';
  } catch {
    return 'unavailable';
  }
}
