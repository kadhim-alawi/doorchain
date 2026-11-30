# Doorchain

A second opinion on a message that feels wrong. Paste a text, email or screenshot and Doorchain tells you whether it looks like a scam, which parts worry it, and what to do next. It checks **on your device first**; nothing leaves it unless you say so. It never says a message is "safe".

Built solo for Google #BuildHybridAI 2026 with the Firebase AI Logic hybrid SDK (Chrome's on-device Gemini Nano, with Gemini in the cloud as a consented fallback).

Live demo: https://doorchain.web.app (needs desktop Chrome with the on-device model for the on-device path; other browsers get the consented cloud path or a basic offline check).

## What it does
- **Check**: verdict (likely scam / suspicious / no red flags / cannot tell), confidence, who it pretends to be, underlined warning phrases, three next steps.
- **Receipts**: every check records where it ran (on device or cloud), the mode, the time and why, never the message text. Exportable as JSON.
- **Verify claims** (cloud, Google Search grounding, per-use consent) and **Read the whole message** for long text (cloud, consent).
- **This week**: a short weekly list of scams in your region, built in the cloud from public search results, cached on the device and used to sharpen the on-device prompt.
- **Offline**: the app opens offline; checks run on the device; with no model it gives a labelled basic check from fixed rules. Cloud checks wait in a queue and run when you are back online.
- **Strict private**: a setting that blocks all cloud calls.
- **Circle**: warn a person you trust. They see only the verdict, the warning signs and the impersonated name, enforced by Firestore rules.

## Run it locally (about 10 minutes)
Needs Node 22.12+, a recent desktop Chrome with the Prompt API (tested on Chrome 157) and a Firebase project. Full hybrid behaviour is in [docs/HYBRID.md](docs/HYBRID.md).

1. `npm install`
2. Create a Firebase project, add a Web app, enable **AI Logic** with the Gemini Developer API, and register **App Check** (steps in [docs/SPIKES.md](docs/SPIKES.md), sections 1 and 2).
3. Copy `.env.example` to `.env.local` and fill the three `VITE_FIREBASE_*` values. Keep `VITE_APPCHECK_DEBUG=true` for the dev server.
4. `npm run dev`, open the printed URL, open DevTools, and register the printed App Check debug token in the console (App Check > Apps > Manage debug tokens). Never commit it.
5. Click **Try a sample** then **Check this message**.

The first on-device check may download Gemini Nano, which is several GB. Use Wi-Fi.

## Browser extension (right-click check)
The extension is not on the Chrome Web Store. To try it: open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the `extension/` folder. Then select text on any page, right-click and choose **Check with Doorchain**. It opens a small card that checks by itself; **Open full result** shows the same result in the full app.

## Commands
| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run typecheck` | TypeScript strict check |
| `npm test` | Unit tests (Vitest) |
| `npm run test:rules` | Firestore rules tests on the emulator (needs Java 21) |
| `npm run test:e2e` | Playwright flow tests, including offline, with installed Chrome |
| `npm run build` | Production build with the service worker |

On Windows, run Vitest from a shell whose path uses an uppercase drive letter (`C:\...`).

## How it is built
- Every model call goes through one module, `src/inference/router`, which is the only importer of `firebase/ai`. `tests/rules.test.ts` enforces this.
- Firebase App Check is started before any AI call (`src/config/firebase.ts`).
- Consent gates every cloud call that carries message content. Deterministic signals can raise a verdict, never lower it.
- Config (model name, prompts, timeouts) comes from Remote Config with bundled defaults.

## Privacy
Message text stays on the device unless you give consent for that single use. On the free Gemini Developer API tier, Google may use cloud content to improve its products and humans may review it; the consent text says so. Circle alerts never contain the message.

## Status and honest limits
See [docs/PROGRESS.md](docs/PROGRESS.md) and [docs/DECISIONS.md](docs/DECISIONS.md). On-device quality was measured on 30 invented messages the prompt was tuned on and 10 written afterwards; the second set is the honest number. Screenshots are sent to the cloud (with consent) because on-device image input was not verified. The Android companion is not part of this build yet.

## Licence
Apache-2.0. All sample messages use invented names and numbers.
