## Inspiration

[Write 1-2 sentences in your own words: did you or someone you know nearly fall for a message, or what drew you to this problem?]

People in the US reported losing about **$16 billion** to fraud in 2025 (FTC). The decision usually happens alone, in under a minute. The obvious helper, a cloud chatbot, wants the whole private message, along with your name and your bank. Spam filters guard the inbox before you see a message, but they only cover email, and they don't tell you why. I wanted a second opinion for the moment a message gets through, or arrives somewhere with no filter at all, that keeps the message on your device.

## What it does

Doorchain gives you a private second opinion on a suspicious message. It returns a verdict (likely scam, suspicious, no red flags or can't tell), the manipulation tactics used, who is being impersonated, and what to do next. It never says "safe".

- **On-device first.** On a supported device, the check runs entirely on-device with Gemini Nano, with no connection needed.
- **Cloud only with your approval.** The cloud is used for what the local model can't do. *Verify claims* builds a small pack of only the public claims from the message (the sender, the link, the number). You see it, edit it and approve it, then Gemini checks it against Google Search and cites sources.
- **Fresh knowledge comes down.** A small model's knowledge goes stale, so the cloud writes a weekly brief of current scams, and the local model reads it. Knowledge comes down. Messages never go up.
- **In your inbox.** A Chrome extension adds a right-click "Check with Doorchain" card in Gmail and other sites. "Open full result" shows the same result in the full app.
- **Circle.** If you choose, someone you trust is warned with the verdict only, never the message. A Firestore security rule means an alert can't contain message text.
- **Receipts.** Every check records where it ran, the mode, and the time, but never the message text.

## How I built it

Every model call goes through the **Firebase AI Logic** hybrid SDK, from one router module (`src/inference/router`). A test scans the source to enforce that no other model API is used. The mode is chosen from your consent:

| Mode | Used for |
| --- | --- |
| `ONLY_ON_DEVICE` | Checks when you haven't allowed the cloud, so nothing can leave |
| `PREFER_ON_DEVICE` | Checks once you've allowed the cloud, so a failure can fall back |
| `ONLY_IN_CLOUD` | Verify claims and the weekly brief, using Google Search grounding |
| `PREFER_IN_CLOUD` | Long or unsupported-language messages, with an on-device fallback |

One JSON schema constrains the output on both paths. `inferenceSource` from each response drives the on-screen label and the Receipts log. Other pieces:

- **App Check** with reCAPTCHA Enterprise is enforced.
- **Remote Config** holds the prompts and thresholds.
- **Firestore and Anonymous Auth** carry Circle.
- **Firebase Hosting** serves the app as a PWA.
- **Stack:** TypeScript (strict), React and Vite. The extension is Manifest V3.
- **Tests:** unit tests, Playwright flow tests (including offline), and Firestore rules tests.
- **Deterministic signals** can raise a verdict but never lower it.

## Challenges I ran into

- **Keeping the privacy promise strict.** I had to make sure nothing containing message content reaches the cloud without the matching consent, including in fallback paths. Strict private mode blocks the cloud entirely.
- **The small on-device model's limits.** It has a small input limit and a download state, and Chrome needs a tap before it will start a download. I used bounded output schemas and hard timeouts.
- **Cloud output getting cut off.** The weekly brief was truncated until I raised the cloud token budget.
- **A small card inside other people's pages.** The extension card is an injected overlay that sizes itself to its content. The message text is handed over after the `#` in the URL so it never reaches a server, and the card never remembers a cloud "yes".
- **Debug tokens in production.** I had to make sure an App Check debug token could never end up in the built app.
- **A result that changed on "Open full result".** Re-running the check gave a different wording, so the card now hands its finished result to the full page instead. The page only trusts "scam" or "suspicious" from a link, so a hand-made link can't fake a green result.

## What I learned

Hybrid inference is most useful when the two models do *different jobs*, not the same job twice. The local model is private but its knowledge is frozen. The cloud is current but not private. Mode choice should follow what the user has agreed to, and the interface should say out loud where each answer came from.

## What I measured

The test messages and code are in the repo.

- **On-device,** on a fresh set of 10 messages I wrote after tuning: all 5 scams were flagged, and 4 of 5 legitimate messages came back "no red flags" (the fifth was "suspicious").
- **Cloud:** 30 of 30 correct on my main set. I wrote that set while tuning, so treat it as optimistic.
- These are **small samples**, and not a claim of accuracy on real-world traffic.

## What's next

An Android share-sheet companion, so any messenger can send a message straight to Doorchain (not built yet), and weekly briefs for more regions and languages. Doorchain is a second opinion, not a guarantee, and it does not replace your email filter.
