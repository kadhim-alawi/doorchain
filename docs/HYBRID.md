# How the hybrid behaviour works, and how to see each part

Setup first: see the README. Each section below says what to do and what you should see. Items marked **[A]** were not independently verified by the author on every setup.

## 1. Local (on-device) check
Needs desktop Chrome with Gemini Nano. Check `chrome://on-device-internals` (model listed) or the Diagnostics page ("On-device model: available").

1. Open the app, **Try a sample**, **Check this message**.
2. You should see "Checking on this device…", then a verdict labelled **Checked on this device**.
3. Open **Receipts**: the row shows source `on_device`, and no message text.

Notes: the first run may download the model. A warm check took about 7 s on the author's machine (Snapdragon X, Windows ARM64, Chrome 157), 10 s cold. On-device calls use a bounded JSON schema and a hard timeout.

## 2. Cloud check
The router picks the cloud path when the device cannot check, or for steps that are cloud-only (verify claims, deep read, weekly brief). Message content goes only after consent.

1. In a browser without the model (or with Chrome AI removed), paste a message and click **Check this message**.
2. The consent sheet "Check in the cloud?" appears and says what is sent and that free-tier content may be used by Google.
3. After you agree, the verdict is labelled **Checked in the cloud** and the receipt shows source `in_cloud`.

Cloud calls can return a "busy or over its limit" message on a free-tier quota.

## 3. Fallback
Two kinds:
- **Local fails, cloud takes over** (only with consent): timeouts, invalid JSON after one retry, or a missing model re-route to the cloud. The receipt records the reason.
- **Cloud fails, device takes over**: the SDK's `PREFER_IN_CLOUD` mode falls back to the device on 429, 503 and network errors (seen in the spike with injected failures).

To trigger failures on purpose, run `npm run dev` and open `http://localhost:5173/?dev=1`. A panel appears with 429, 503 and network error switches for cloud calls.

## 4. Offline
1. Load the app once online (the service worker caches it).
2. DevTools > Network > Offline, or turn off Wi-Fi.
3. A banner says you are offline. Checks still run on the device. With no model you get a labelled **Basic check, on this device** that uses only fixed safety rules; a harmless-looking message gets **We cannot tell**, never "no red flags".
4. Cloud-only actions are queued; they run when the connection returns (see the queue under Verify claims).

Playwright covers the no-model offline cases (`npm run test:e2e`). On-device offline inference is a manual check **[A]**.

## 5. Strict private
Settings > **Strict private**. Nothing is ever sent to the cloud, and the consent sheet never appears. If the device cannot check a message you get the basic check only.

## 6. What is sent where
| Action | Where it runs | Needs consent |
|---|---|---|
| Check text | On device | No |
| Check text, device cannot | Cloud | Yes |
| Screenshot check | Cloud | Yes |
| Verify claims (Google Search grounding) | Cloud | Yes, each time |
| Deep read of long text | Cloud | Yes |
| This week brief | Cloud (region only, no message) | No message is sent |
| Circle alert | Firestore (verdict, signs, impersonated name only) | Explicit confirm |

## 7. Reproduce the numbers
`#/eval` in the app runs the 30-message set and the 10-message fresh set on the device and exports raw JSON. Prompt `triage-2` is frozen; the fresh set is the honest result (scams 5/5 flagged, legitimate 4/5, one marked suspicious).
