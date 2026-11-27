# Progress

Deadline: Tue 1 Dec 2026, 01:00 Bahrain. Personal deadline: Mon 30 Nov, 18:00. Scope: nothing is cut (your call, 26 Nov). Build order is by priority, so if time runs out the last items go first: F10 Android, F9 Circle, F4.

## Done
**Day 1 (13 Nov):** repo, router seed, App Check, spike page (`/spikes.html`), runbook.
**Spike results (your runs):** both on-device and cloud answer in all four modes; verdict JSON valid on both paths; SDK falls back to on-device on (injected) 429, 503 and network errors in `PREFER_IN_CLOUD`; Search grounding returned 429 on the free tier; one on-device call hung ~15 min on a harmless message; cloud calls were slow (17 to 188 s).
**26 Nov build (web core, built and unit-tested, NOT yet tried in a browser):**
- F1 check (text; screenshots go to the cloud with consent until local images are confirmed), F2 next steps, F3 source label and Receipts (with JSON export), F5 verify with removable claims chips, F6 offline queue that drains on reconnect, F7 getting-ready with download progress, F8 deep read, F4 This week (brief, cached, fed into the local prompt), Settings (Strict private, consents, history, text size), Diagnostics.
- Router policy: consent gating, Strict private, hard timeouts, typed failures, one retry, re-route with a recorded reason, deterministic signals that only raise a verdict.
- Checks: `npm run typecheck` clean, `npm test` 67/67, `npm run build` OK (PWA service worker generated).

- Also built (26 Nov, later): 30-message eval set + `#/eval` runner page (three configs, raw JSON export), dev-only failure switch (`?dev=1` on the dev server), `firebase.json` for Hosting, tests for prompt injection and odd input. `npm test` 78/78, build OK, first-load JS 154 KB gzipped (target < 250 KB).

- **Eval results (your runs, 26 Nov)**, triage-2 prompt: main set 30 (tuned on it): scams 15/15 flagged, legitimate 15/15 no_red_flags. Fresh set 10 (written after the prompt was frozen): scams 5/5 flagged, legitimate 4/5 no_red_flags, 1 suspicious. No errors, median about 7 s. See DECISIONS D9, D10.
- **Circle built (F9)**: anonymous sign-in, optional Google upgrade, start/join with a 3-day invite code, "Warn my circle" button on a likely-scam or suspicious verdict (sends verdict, warning signs and impersonated name only, after an explicit confirm), live alerts list. **Firestore rules: 17 emulator tests pass** (`npm run test:rules`, needs Java 21; mutation check showed the tests fail when a rule is weakened). The Circle screens have NOT been tried in a browser, and two-account behaviour is unconfirmed.

- **Playwright flow tests (27 Nov), 8 passing, stable over 3 runs** (`npm run test:e2e`, uses installed Chrome): unsupported device (consent first, message never in a request body), declined consent, offline basic check, "cannot tell" never "no red flags", receipts without message text, Strict private, empty input and deep-read consent, and the app shell opening offline from the service worker (production build). They simulate a browser WITHOUT the on-device model; on-device inference is checked by hand.

- **Hosted (27 Nov): https://doorchain.web.app.** Production build scanned (no tokens or private values; the debug App Check branch is now removed from builds, `src/config/firebase.ts` reads each `VITE_*` by full name). Confirmed by you on the hosted site: reCAPTCHA Enterprise App Check token valid, on-device check works (10.7 s cold), App Check **enforced** for AI Logic (replay protection left off) and Firestore; This week returned the quota message (request got past App Check), Circle start and invite code work with Firestore enforced. Not yet confirmed on the hosted site: a successful cloud check (free-tier quota).

- **Sprint 3 lab account (27 Nov), your runs on `npm run dev -- --mode lab` (settings in git-ignored `.env.lab.local`):** App Check debug token ok; **Google Search grounding works** (This week brief returned 5 patterns with sources; Verify claims returned findings with sources and the search-suggestions bar). Found and fixed two bugs there: the cloud text calls were capped at 500 output tokens, which cut the brief to one line (now 2000), and the model's `**` bold marks showed as plain text (now stripped). Both fixes are in the code but not yet re-checked in a browser or deployed. The lab project is deleted after about 4 days; the hosted site stays on the `doorchain` project.

- **Cloud eval (27 Nov, your run on the lab quota, model gemini-3.8-flash, prompt triage-2):** main set of 30: scams 15/15 flagged likely scam, legitimate 15/15 no red flags, 0 errors, median 5.1 s (max about 10 s). Caveat: the prompt was tuned on this set, so it is the optimistic number; the cloud was not run on the 10 fresh messages (the eval page has no such option). For comparison the on-device run on the same set was also 30/30 (see above), so on this small sample the two are not told apart; on-device median about 7 s warm.

- **Accessibility pass (27 Nov, automated, my run):** axe-core (WCAG 2.2 AA + best practice) on all 6 screens plus the verdict card and consent sheet: 0 violations after fixes. Fixed: no level-one heading on any page (brand is now the h1), a disallowed ARIA label on the quoted message, explicit placeholder colour, 44 px remove buttons, and focus was lost after closing a consent sheet (now returns to the message box). Measured: text contrast 16.9:1, placeholder 6.8:1; no sideways scroll at 320 px width, also with 200% text; tab order sensible with a visible focus ring on every stop; Esc closes the sheet. Playwright now 10 passing (new: one h1 per screen, Esc and focus). NOT done: a real screen reader (NVDA/VoiceOver/TalkBack) run, high-contrast mode, Arabic/right-to-left layout, the Google search-suggestions bar (Google's own shadow DOM).

## Next (in order)
1. You try the app (steps below). Fix what breaks.
2. Firebase Hosting + reCAPTCHA Enterprise for the hosted URL; App Check enforcement (your console steps, then I wire the env).
4. Playwright flow tests incl. offline; run the eval (`#/eval`) for real numbers.
5. F9 Circle (sign-in, invites, alerts, Firestore rules + emulator tests).
6. F10 Android companion (needs Android Studio and a phone; only you can test it).
7. README, `docs/HYBRID.md`, accessibility pass, video, Devpost.

## What you must verify by hand now
Run `npm run dev` and open the URL in Chrome (with `.env.local` filled in). Then:
- [ ] The page loads with no red setup banner. The readiness line says the model is ready.
- [ ] Click "Try a sample", then "Check this message". Expect: "Checking on this device…", then a verdict card labelled "Checked on this device" with underlined phrases and 3 next steps.
- [ ] Receipts shows that check (mode ONLY_ON_DEVICE, source on_device, no message text in it).
- [ ] Switch Wi-Fi off, check another message: still works, offline banner shown.
- [ ] Click "Verify claims", remove a chip, "Check these with Google". It asks consent, then returns sourced findings or a plain "unavailable" message (grounding may hit the free-tier quota).
- [ ] This week tab loads or says why not.
Tell me anything that looks wrong, with a screenshot.

## Not checked
- Nothing in the new UI has been opened in a browser yet. On-device behaviour, offline and fallback in the app are unconfirmed until you do the checks above.
- Whether aborting a request stops Chrome's local model (we also race a timer, so the UI never hangs).
- Local screenshot input (spike B not run): screenshots go to the cloud with consent for now.
- `npm audit` has 8 findings (4 high), not triaged.
