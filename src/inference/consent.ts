// The three consents of blueprint section 12. Each is asked once, covers one kind of cloud request, and is revocable.

export const CONSENTS = ['cloud_check', 'deep_read', 'claims'] as const;
export type Consent = (typeof CONSENTS)[number];

export const CONSENT_TEXT: Record<Consent, { title: string; body: string; button: string }> = {
  cloud_check: {
    title: 'Check in the cloud?',
    body: 'This device cannot check messages itself. With your OK, the message you paste is sent to Google’s Gemini to be checked. On the free tier Google may keep it and people may review it. You can turn this off in Settings.',
    button: 'Yes, check in the cloud',
  },
  deep_read: {
    title: 'Read the whole message in the cloud?',
    body: 'This message is too long, or in a language this device may not read well. With your OK, the full message is sent to Google’s Gemini. On the free tier Google may keep it and people may review it.',
    button: 'Yes, read it in the cloud',
  },
  claims: {
    title: 'Check these claims with Google?',
    body: 'Only the items shown in the list are sent, not the message. Google Search is used to look them up. You can remove any item first.',
    button: 'Check these with Google',
  },
};
