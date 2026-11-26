# Decisions

Newest at the bottom. Status: **decided** (made by me from the docs, no real alternative) or **open** (needs the user).

## D1. Pinned versions (decided, 13 Nov; updated 26 Nov)
firebase 13.4.0 (`@firebase/ai` 3.1.0), vite 8.3.8, typescript 7.0.2, vitest 5.1.0, react 19.3.1, dexie 4.4.7, vite-plugin-pwa 2.0.0, Node 22. Exact pins via `.npmrc`. (firebase moved from 13.3.0 to 13.4.0 when dependencies were added on 26 Nov.)

## D2. Docs differ from, or add to, the blueprint (decided, 13 Nov)
- **Download progress without a direct Chrome call.** The SDK has `model.initializeDeviceModel(onProgress)` (progress 0 to 1, must run on a user gesture). The router exposes it as `initDeviceModel`. So "no direct Chrome API" holds and we still get a progress bar.
- **No SDK availability check.** The SDK cannot tell you whether the on-device model is ready. Only Chrome's own `LanguageModel.availability()` can. See D5.
- **Real enum names.** `InferenceMode.PREFER_ON_DEVICE | ONLY_ON_DEVICE | PREFER_IN_CLOUD | ONLY_IN_CLOUD`. The sample code in the docs contains a placeholder `INFERENCE_MODE` that does not exist; not used.
- **Where the source of an answer is read.** `response.inferenceSource` is `'on_device'` or `'in_cloud'`.
- **Structured output uses two different fields.** Cloud: `inCloudParams.generationConfig.responseMimeType` + `responseSchema`. On device: `onDeviceParams.promptOptions.responseConstraint`. The router sends the same schema to both.
- **On-device limits.** Text, or text plus one JPEG/PNG image; 9216 tokens; no tools, no grounding, no chat. Search grounding is cloud-only.
- **App Check replay protection.** `useLimitedUseAppCheckTokens` is chosen at the first `getAI` call and cannot change later (`ALREADY_INITIALIZED`). The spike page therefore toggles it with a page reload. Without it, enforcement can return 403 "you must enforce Firebase App Check".
- **App Check auto-enforcement** began 2 Nov 2026 and may be delayed to 21 Jan 2027.
- **Model ids.** `gemini-3.8-flash`, `gemini-3.5-flash-lite` and `gemini-4-hydrogen` need no billing; `gemini-4-argon` and `gemini-4-carbon` need Blaze. Retired ids return 404.

## D3. Debug App Check only in dev builds (decided)
`self.FIREBASE_APPCHECK_DEBUG_TOKEN` is set only when `import.meta.env.DEV`. A production build always uses reCAPTCHA Enterprise. Debug tokens live in `.env.local` or the console, never in git.

## D7. Defaults applied while D4 and D5 are unanswered (26 Nov)
- D4: free tier with plain consent wording ("Google may keep it and people may review it"). Reason: the quota account lasts 4 days and the blueprint says the live app must run on the free tier or your own billing during judging.
- D5: option A. `LanguageModel.availability()` is called in exactly one file, `src/diagnostics/chromeAvailability.ts`, and `tests/rules.test.ts` enforces that no other file mentions Chrome's AI API.
Either can be reversed on request.

## D8. Deviations from the blueprint (26 Nov)
- Fonts: system serif and sans stacks instead of two self-hosted families (no font files available offline; zero extra requests).
- Screenshots: sent to the cloud with consent until spike B proves local image input (`local_images` Remote Config key, default false).
- `triage` uses `PREFER_ON_DEVICE` only after cloud consent; without consent it uses `ONLY_ON_DEVICE`, so nothing can reach the cloud silently when a local call fails.
- Timeouts: on-device 45 s, cloud 60 s (Remote Config keys `local_timeout_ms`, `cloud_timeout_ms`), after a spike run showed a 15-minute on-device hang and 100 s+ cloud calls.

## D9. Bounded schema for the on-device model (26 Nov, UNTESTED fix)
Evidence: an on-device call hung ~15 min in spike C (14 Nov), and in the 26 Nov eval the 8th check hung and the 22 after it all timed out at 45 s (the stuck session blocked later calls). Guess: the schema had no length or size limits, so constrained decoding could run on without end.
Change: the on-device path gets `VERDICT_SCHEMA_BOUNDED` (maxLength on `reason` and `impersonates`, maxItems on `tactics`); the cloud path keeps the plain schema, so the blueprint's "one schema on both paths" holds for shape and enums, not for limits. After any timeout the router forgets its cached model instances so the next call builds a fresh session.
Status: not proven. If the eval still hangs, the next step is to lower local_timeout_ms and treat the on-device model as unavailable for the rest of the page load after two timeouts.

## D10. Triage prompt v2 (26 Nov)
Eval run on triage-1 (on-device, no brief, 30 messages, 0 errors, median 8.2 s): all 15 scams rated likely_scam; of 15 legitimate messages, 10 suspicious, 4 likely_scam, 1 no_red_flags. The model used "suspicious" as a default for ordinary messages.
Change: triage-2 defines each verdict, says ordinary messages with no money/code/password/link request are no_red_flags, and gives two worked examples that are NOT in the eval set.
Caveat: the prompt was changed after seeing results on this same 30-message set, so numbers on it are optimistic ("tuned on the test"). Any figure quoted must say so, or be re-measured on messages written after the prompt was frozen.

Results with triage-2 (on-device, no brief, 0 errors both runs):
- Main set (30, tuned on it, so optimistic): scams 15/15 flagged (13 likely_scam, 2 suspicious); legitimate 15/15 no_red_flags; median 7.1 s.
- Fresh set (10, written after the prompt was frozen): scams 5/5 flagged (4 likely_scam, 1 suspicious); legitimate 4/5 no_red_flags, 1 suspicious, 0 likely_scam; median 7.2 s.
Prompt is frozen at triage-2. Ten messages is a very small sample; quote counts, not percentages.

## D4. Free-tier data use vs privacy messaging (default applied, see D7)
On the free Gemini Developer API tier, Google may use content to improve its products and humans may review it. That conflicts with any "we never keep your data" wording and must shape the section 12 consent text for the hosted app.

Options:
- **A (recommended):** Move the project to Blaze with a low budget alert, so paid-tier data terms apply, and keep the consent copy simple. Reason: the product's promise is privacy; paid terms let us say it truthfully. Cost for a hackathon is cents, but it needs a billing account.
- **B:** Stay on the free tier and write the consent copy to say plainly that cloud checks on the free tier may be reviewed by Google. Honest, but weaker story and judges may notice.

## D5. Availability check wording (OPEN: user decides)
The blueprint wants a diagnostics row for "is the on-device model ready" but also forbids calling Chrome's AI API directly.

Options:
- **A (recommended):** Allow `LanguageModel.availability()` (a read-only status question, no message content) in one diagnostics file only, as a named exception, with the rules test updated to allow exactly that file. Reason: it is the only way to tell "not supported" from "still downloading", which the UI states in section 16 need.
- **B:** Forbid it everywhere. Try `ONLY_ON_DEVICE` and read the error, and drop the availability row. Simpler rule, but the user sees vaguer messages.

## D6. Windows ARM64 risk (open question, tested by spike A)
This machine is Windows 11 on ARM64 (Snapdragon X). Support for Gemini Nano on Windows ARM64 is not documented. If spike A cannot get the model on this laptop, we test on another machine before deciding G0.
