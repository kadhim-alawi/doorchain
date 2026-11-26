# Gate G0 spikes: runbook

Goal: find out what really works before we build on it. The page only records what happened. You and I decide G0 from your results.

## 1. Firebase console (do this first)
Menu names move around; if one is missing, search the console for it.

1. Go to console.firebase.google.com and create a project (Spark plan, no billing needed to start).
2. Project overview > add a **Web app**. Copy the three values `apiKey`, `projectId`, `appId`.
3. Build > **AI Logic** > Get started > choose the **Gemini Developer API**. Let it enable the API.
4. Build > **App Check** > Apps > your web app > register with **reCAPTCHA Enterprise**. (You need a reCAPTCHA Enterprise key from Google Cloud console > Security > reCAPTCHA; the key's allowed domains include `localhost`.)
5. Locally: copy `.env.example` to `.env.local` and fill the three values. Run `npm install` then `npm run dev` and open the printed URL in Chrome.
6. Open DevTools Console. App Check prints a **debug token**. In the console: App Check > Apps > your app > menu > **Manage debug tokens** > add it. Never paste it into the repo or into chat.
7. Leave enforcement **off** for spikes A to C. Before spike D, turn it **on** under App Check > APIs > Firebase AI Logic, then reload the page.

## 2. Chrome pre-checks (note what you see)
- `chrome://on-device-internals`: is a model listed? status?
- `chrome://components`: "Optimization Guide On Device Model" version.
- `chrome://flags`: search "Prompt API for Gemini Nano" and set it to Enabled; restart Chrome.
- In DevTools Console run `await LanguageModel.availability()` and note the answer (`available`, `downloadable`, `downloading`, `unavailable`).
- Note your Chrome version and whether the machine is ARM64 (the page shows this).

## 3. Run the spikes
Use the **Run label** box so results are readable (for example `flag-off`, `flag-on`, `offline`).

| Spike | What it tells us | Special setup |
|---|---|---|
| A | Does hybrid work at all; which side answers each mode; download progress | First run may download the model for minutes; stay on the tab |
| B | Can the on-device model read a screenshot | Run twice: multimodal flag on Default, then Enabled (`chrome://flags/#prompt-api-multimodal-input`) |
| C | Do both paths give valid verdict JSON (one message is Arabic) | Needs A to have worked |
| D | Offline behaviour and App Check | Once online, once with Wi-Fi off at OS level (label `offline`) |
| E | Does Search grounding work on the free tier | Repeat with cloud model `gemini-4-hydrogen` |
| F | Does the SDK fall back by itself on 429/503/network errors | Once online, once offline |

Also run D once with "limited-use App Check tokens" ticked (the page reloads).

## 4. Report back
Press **Copy all results** at the bottom of the page and paste the JSON here, plus:
- the pre-check notes from section 2,
- anything that looked wrong on screen (error text is in the JSON),
- Chrome version.

Results are saved in your browser (localStorage) between reloads. **Clear results** wipes them.
The JSON contains your Chrome user-agent and request paths with project ids replaced by `<id>`. It never contains keys or tokens. Skim it before pasting anyway.

## 5. After G0
Delete `src/spikes/`, the script tag in `index.html`, and this runbook's spike parts.
