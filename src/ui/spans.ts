// Finds where in the original message each tactic shows up, so the card can underline it.
// shortcut: keyword patterns, English only. Upgrade if the eval set shows many tactics with no underline.
import type { Tactic } from '../inference/schemas';

const PATTERNS: Partial<Record<Tactic, RegExp>> = {
  urgency: /\b(?:urgent(?:ly)?|immediately|within \d+ (?:minutes?|hours?)|right now|asap|final notice|last chance|expires?|today only)\b/gi,
  threat: /\b(?:suspended|locked|closed|blocked|legal action|arrest(?:ed)?|penalty|terminated|deactivated)\b/gi,
  payment_request: /\b(?:pay(?:ment)?|fee|deposit|transfer|re-?delivery fee)\b/gi,
  unusual_payment_method: /\b(?:gift\s?cards?|bitcoin|crypto(?:currency)?|wire transfer|western union)\b/gi,
  credential_request: /\b(?:password|passcode|otp|pin|verification code|one[- ]time (?:code|password)|verify your \w+|log ?in|reply with the code)\b/gi,
  suspicious_link: /\bhttps?:\/\/[^\s<>"')]+/gi,
  prize_or_refund: /\b(?:won|winner|prize|reward|refund|lottery)\b/gi,
  secrecy: /\b(?:don'?t tell|keep (?:this|it) (?:secret|private|between us)|confidential)\b/gi,
  emotional_appeal: /\b(?:help me|emergency|accident|hospital|in trouble|please hurry)\b/gi,
};

export interface Span { start: number; end: number; tactic: Tactic }
export type Segment = { text: string; tactic?: Tactic };

export function tacticSpans(text: string, tactics: readonly Tactic[], impersonates = 'none'): Span[] {
  const spans: Span[] = [];
  for (const tactic of tactics) {
    let re = PATTERNS[tactic];
    if (tactic === 'impersonation' && impersonates.toLowerCase() !== 'none' && impersonates.trim()) {
      re = new RegExp(impersonates.trim().split(/\s+/)[0]?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') ?? '', 'gi');
    }
    if (!re) continue;
    for (const m of text.matchAll(re)) {
      if (m[0] && m.index !== undefined) spans.push({ start: m.index, end: m.index + m[0].length, tactic });
    }
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  const kept: Span[] = [];
  for (const s of spans) if (!kept.length || s.start >= (kept.at(-1)?.end ?? 0)) kept.push(s);
  return kept;
}

export function segments(text: string, spans: readonly Span[]): Segment[] {
  const out: Segment[] = [];
  let at = 0;
  for (const s of spans) {
    if (s.start > at) out.push({ text: text.slice(at, s.start) });
    out.push({ text: text.slice(s.start, s.end), tactic: s.tactic });
    at = s.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
