// Deterministic checks that sit outside the model (blueprint section 11). They can RAISE a verdict, never lower it.
import type { Tactic, Verdict } from './schemas';

export type SignalId = 'gift_card_or_crypto' | 'link_shortener' | 'brand_domain_mismatch' | 'one_time_code';
export interface Signal { id: SignalId; tactic: Tactic; strong: boolean; note: string }

const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'cutt.ly', 'rb.gy', 'ow.ly', 'shorturl.at', 'tiny.cc'];
const URL_RE = /\bhttps?:\/\/[^\s<>"')]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|info|xyz|top|click|link|co|io|me|support|online|site|app|example)\b/gi;
const PAYMENT_RE = /\b(gift\s?cards?|itunes card|google play card|steam card|bitcoin|btc|crypto(?:currency)?|usdt|ethereum|western union|moneygram|wire transfer)\b/i;
const CODE_ASK_RE = /\b(?:send|reply|share|give|read|tell|forward|provide|enter)\b[^.\n]{0,40}\b(?:code|otp|passcode|pin)\b|\b(?:code|otp|passcode|pin)\b[^.\n]{0,20}\b(?:send|reply|share|give|read|tell|forward|provide)\b/i;

export function extractHosts(text: string): string[] {
  const hosts = new Set<string>();
  for (const m of text.matchAll(URL_RE)) {
    try {
      hosts.add(new URL(/^https?:/i.test(m[0]) ? m[0] : `https://${m[0]}`).hostname.toLowerCase());
    } catch { /* not a URL after all */ }
  }
  return [...hosts];
}

// shortcut: first-word brand match only; look-alike detection is a heuristic. Upgrade with a brand list if the eval set shows misses.
function brandToken(impersonates: string): string {
  return (impersonates.toLowerCase().match(/[a-z0-9]{3,}/)?.[0]) ?? '';
}

export function detectSignals(text: string, impersonates = 'none'): Signal[] {
  const out: Signal[] = [];
  const hosts = extractHosts(text);
  if (PAYMENT_RE.test(text)) out.push({ id: 'gift_card_or_crypto', tactic: 'unusual_payment_method', strong: true, note: 'Asks for gift cards, crypto or a wire transfer.' });
  if (CODE_ASK_RE.test(text)) out.push({ id: 'one_time_code', tactic: 'credential_request', strong: true, note: 'Asks you to send or share a code.' });
  if (hosts.some((h) => SHORTENERS.includes(h))) out.push({ id: 'link_shortener', tactic: 'suspicious_link', strong: false, note: 'Uses a link shortener, which hides where the link goes.' });
  const token = impersonates.toLowerCase() === 'none' ? '' : brandToken(impersonates);
  if (token && hosts.length) {
    const lookalike = (h: string) => h.split('.')[0]?.includes(token) && h.split('.')[0] !== token;
    const mismatch = hosts.every((h) => !h.includes(token)) || hosts.some(lookalike);
    if (mismatch) out.push({ id: 'brand_domain_mismatch', tactic: 'suspicious_link', strong: false, note: `The link does not look like the real ${impersonates} website.` });
  }
  return out;
}

/** Union of tactics; a verdict moves up, never down. Returns whether the signals changed anything. */
export function applySignals(v: Verdict, signals: Signal[]): { verdict: Verdict; raised: boolean } {
  if (!signals.length) return { verdict: v, raised: false };
  const tactics = [...new Set([...v.tactics, ...signals.map((s) => s.tactic)])];
  let verdict = v.verdict;
  if (verdict === 'no_red_flags' || verdict === 'cannot_tell') verdict = 'suspicious';
  else if (verdict === 'suspicious' && signals.some((s) => s.strong)) verdict = 'likely_scam';
  const raised = verdict !== v.verdict || tactics.length !== v.tactics.length;
  return { verdict: { ...v, verdict, tactics }, raised };
}

/** The "basic check" used when no model can run: signals alone, clearly labelled by the caller. */
export function basicVerdict(signals: Signal[], impersonates = 'none'): Verdict {
  const strong = signals.some((s) => s.strong);
  return {
    verdict: signals.length ? (strong ? 'likely_scam' : 'suspicious') : 'cannot_tell',
    confidence: 'low',
    tactics: [...new Set(signals.map((s) => s.tactic))],
    impersonates,
    reason: signals.length ? 'Basic check only: some warning signs were found.' : 'Basic check only: no model was available, so this could not be judged.',
  };
}
