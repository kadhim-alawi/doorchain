// F2 "What to do now": fixed, reviewed templates chosen by verdict and tactic. Never generated text.
import type { Tactic, Verdict } from './schemas';

const BY_VERDICT: Record<Verdict['verdict'], string> = {
  likely_scam: 'Do not reply, click any link or call any number in the message.',
  suspicious: 'Do not act on this message yet. Do not click links or share anything.',
  no_red_flags: 'No red flags is not the same as safe. If it asks for money, codes or quick action, stop and check first.',
  cannot_tell: 'This could not be judged. Treat it with care until you have confirmed it another way.',
};

const BY_TACTIC: Partial<Record<Tactic, string>> = {
  payment_request: 'Do not pay anything because of this message. Ask the sender how to pay through a way you already know.',
  unusual_payment_method: 'Real organisations do not ask for gift cards, crypto or wire transfers. Do not pay.',
  credential_request: 'Never share codes, passwords or PINs. If you already did, contact the real provider and change your password now.',
  suspicious_link: 'Do not open the link. Type the official website address yourself instead.',
  impersonation: 'If it claims to be a company you use, call the number on your card, bill or official website, not the one in the message.',
  threat: 'Threats and deadlines are a pressure tactic. Real organisations give you time and other ways to respond.',
  prize_or_refund: 'You cannot win a prize you did not enter, and real refunds do not need your card details or a code.',
  urgency: 'Slow down. Pressure to act in minutes is a common scam tactic.',
  secrecy: 'Anyone who asks you to keep it secret from family or your bank is a warning sign. Tell someone you trust.',
  emotional_appeal: 'Strong emotional stories are used to rush you. Check with the person on a number you already have.',
};

const CONFIRM = 'Confirm independently: contact the sender using a phone number or website you already trust.';

export function nextSteps(v: Pick<Verdict, 'verdict' | 'tactics'>): string[] {
  const steps = [BY_VERDICT[v.verdict]];
  for (const t of v.tactics) {
    const line = BY_TACTIC[t];
    if (line && steps.length < 2) steps.push(line);
  }
  steps.push(CONFIRM);
  return steps.slice(0, 3);
}
