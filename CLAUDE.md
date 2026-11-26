# Doorchain: working rules

Solo entry for Google #BuildHybridAI 2026. Spec: `docs/BLUEPRINT.md` (source of truth). Deadline: Tue 1 Dec 2026, 01:00 Bahrain (UTC+3). Feature freeze: 25 Nov 23:59.

## Rules that never bend
1. Every model call goes through the Firebase AI Logic SDK, from one module: `src/inference/router`. No other model API, no Chrome built-in AI API called directly, no Cloud Functions. `tests/rules.test.ts` enforces this by scanning the source.
2. Firebase App Check is initialised before any AI Logic call (`src/config/firebase.ts`).
3. Nothing containing message content reaches the cloud without the matching consent from blueprint section 12. There is no "safe" verdict. Deterministic signals can raise a verdict, never lower it.
4. No secrets, debug tokens, real brands or personal data in the repo or its history. Sample messages use invented names and numbers. Licence: Apache-2.0.
5. Build only what sections 11 to 16 specify. No extra features, UI kits or dependencies without asking first.
6. The SDK is newer than training data. Read the current official pages (section 15) and the Firebase agent skills before writing `firebase/ai`, App Check, Remote Config or Prompt API code. Pin exact versions. If docs contradict the blueprint, the docs win: record it in `docs/DECISIONS.md` and tell the user.
7. Only the user can: run Chrome's on-device model, use the Firebase console, create reCAPTCHA keys, test on a phone, submit to Devpost, record the video. When work depends on these, stop and give exact steps plus what to report back. Never say on-device inference, offline behaviour or fallback works until the user confirmed it in their own browser. Blueprint items marked [A] are untested assumptions.

## How to work
- Follow blueprint section 17 one day at a time: restate the acceptance condition, build to it, run tests, commit, update `docs/PROGRESS.md`, end with a short list of what the user must check by hand.
- Do not start the Android companion until the user says the 22 Nov go/no-go passed.
- If behind, propose cuts in this order: Android, Circle, deep read.
- Commit or push only when the user asks. Trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- When asking the user to decide, give concrete options, mark the recommended one, give a short reason. Explain in plain language.

## Quality bar
TypeScript strict. Vitest unit tests. Playwright flow tests including offline mode. Firestore rules tests on the emulator. Every section 16 state designed. Every section 18 row has a test or a written manual check. README and `docs/HYBRID.md` must let a stranger reproduce local, cloud, fallback and offline behaviour in ten minutes.

## Repo conventions
- `src/inference/router/index.ts` is the only importer of `firebase/ai`.
- `src/inference/schemas.ts` holds the verdict contract; the JSON schema sent to both model paths and `checkVerdict` come from the same lists.
- `src/config/firebase.ts` is the only place that creates the Firebase app and App Check.
- `src/spikes/` and `index.html` are the throwaway G0 page. Delete them once G0 is decided.
- Config comes from `VITE_*` env vars (see `.env.example`). Put real values in `.env.local` (git-ignored).
- Exact dependency versions only (`.npmrc` has `save-exact=true`).
- Commands: `npm run dev`, `npm run typecheck`, `npm test`, `npm run build`.

## Known gotcha (Windows)
Run Vitest from a shell whose path uses an uppercase drive letter (`C:\...`). With a lowercase `c:\...` working directory, Vitest 5.1.0 loads itself twice and every test file fails with "failed to find the current suite". The PowerShell tool in this workspace works; Git Bash opened at `/c/...` does not.
