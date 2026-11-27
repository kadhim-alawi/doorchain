// Plain-language wording for verdicts, tactics and sources (blueprint section 16, "Voice").
import type { Tactic, Verdict } from '../inference/schemas';
import type { Source } from '../inference/router/route';

export const VERDICT_TITLE: Record<Verdict['verdict'], string> = {
  likely_scam: 'This looks like a scam',
  suspicious: 'This looks suspicious',
  no_red_flags: 'No red flags found',
  cannot_tell: 'We cannot tell',
};

export const TACTIC_NOTE: Record<Tactic, { label: string; note: string }> = {
  urgency: { label: 'Pressure to hurry', note: 'Scams rush you so you do not stop to think.' },
  impersonation: { label: 'Pretends to be someone', note: 'It claims to come from a company or person you may trust.' },
  payment_request: { label: 'Asks for money', note: 'It wants a payment or a fee.' },
  credential_request: { label: 'Asks for codes or logins', note: 'Real companies do not ask for your codes or passwords by message.' },
  threat: { label: 'Threatens you', note: 'It warns of a loss or a penalty if you do not act.' },
  prize_or_refund: { label: 'Prize or refund', note: 'It offers money or a prize you did not ask for.' },
  secrecy: { label: 'Asks for secrecy', note: 'It tells you not to tell anyone.' },
  suspicious_link: { label: 'Suspicious link', note: 'The link may lead to a copy of a real website.' },
  unusual_payment_method: { label: 'Odd way to pay', note: 'Gift cards, crypto and wire transfers are hard to get back.' },
  emotional_appeal: { label: 'Plays on feelings', note: 'It uses fear, worry or sympathy to move you.' },
};

/** Plain words for how sure the check is. Kept apart from the ring's alert words (ALERT, CAUTION ...). */
export const SURENESS: Record<'high' | 'medium' | 'low', string> = { high: 'Very sure', medium: 'Fairly sure', low: 'Not sure' };

export const SOURCE_LABEL: Record<Source, string> = {
  on_device: 'Checked on this device',
  in_cloud: 'Checked in the cloud',
  signals_only: 'Basic check, on this device',
  unreported: 'Source not reported',
};
