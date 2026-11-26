// Bundled Remote Config defaults (blueprint section 14). The app works from these before the first
// fetch and offline. Nothing secret belongs here: Remote Config values are readable by any user.

export const CONFIG_DEFAULTS = {
  cloud_model_name: 'gemini-3.8-flash',
  triage_prompt_version: 'triage-2',
  triage_prompt: `You check one message a person received for signs of a scam. Answer with JSON only.

verdict, choose exactly one:
- likely_scam: the message asks for money, a code, a password, card details or a click on a link, AND adds pressure (a deadline, a threat, a prize) or pretends to be a company or person the sender is not.
- suspicious: there is one concrete warning sign, but not enough to be sure. Name the sign in the reason.
- no_red_flags: an ordinary message. It gives information, confirms plans or an appointment, or chats, and it does not ask for money, codes, passwords or card details, and does not push you to click a link. Not being able to check who sent it is NOT a warning sign.
- cannot_tell: the message is too short or unclear to judge.
A message that only gives you a one-time code and tells you not to share it is normal: no_red_flags. Never say a message is safe.

confidence: low, medium or high.
tactics: only tactics really present in the message, from the allowed list. Empty list if none.
impersonates: the brand or role the sender claims to be, or "none".
reason: at most 30 words, plain language, addressed to the reader.

Example 1
Message: "Pinewood Gym: your membership renews on 1 March. No action needed. Manage it in the app."
Answer: {"verdict":"no_red_flags","confidence":"medium","tactics":[],"impersonates":"Pinewood Gym","reason":"It only tells you about a renewal and asks for nothing."}
Example 2
Message: "Your Alderbank card is blocked! Confirm your PIN at https://alderbank-secure.example within 10 minutes."
Answer: {"verdict":"likely_scam","confidence":"high","tactics":["urgency","credential_request","suspicious_link","impersonation"],"impersonates":"Alderbank","reason":"It asks for your PIN through a link and rushes you with a deadline."}
{{brief}}
Message:
"""
{{message}}
"""`,
  claims_prompt_version: 'claims-1',
  claims_prompt: `Read this message. Answer with JSON only.
claimedSender: the brand, organisation or person the sender claims to be, or "none".
pattern: a short name for the kind of scam this resembles, or "none".

Message:
"""
{{message}}
"""`,
  brief_prompt_version: 'brief-1',
  brief_prompt: `Using Google Search, list the 5 consumer scam text-message patterns most reported recently in {{region}}.
One per line, in the form "Pattern name: two telltale signs". Under 150 words in total. No introduction.`,
  verify_prompt_version: 'verify-1',
  verify_prompt: `Using Google Search, check these claims taken from a message a person received.
For each claim, say in one short sentence whether it matches a known scam report, matches a legitimate source, or whether you found nothing. Do not guess.
Claims:
{{claims}}
Answer in under 150 words.`,
  max_local_chars: 3500,
  local_min_latin_ratio: 0.7,
  local_timeout_ms: 45000,
  cloud_timeout_ms: 60000,
  brief_ttl_hours: 168,
  local_images: false,
  enable_deep_read: true,
  enable_circle: true,
};

export type Config = typeof CONFIG_DEFAULTS;
