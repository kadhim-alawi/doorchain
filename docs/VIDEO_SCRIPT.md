# Doorchain demo video script (target 2:50, hard limit 3:00)

Only the first three minutes are judged. Use invented names, numbers and brands in every sample.

**The video must stand alone.** A judge should understand what Doorchain is, why it is not just a spam filter, where the on-device model and the cloud model each work, and why that matters, without reading the README or the Devpost page. Two rules make that happen:
1. Every scene has an **on-screen caption** (large text, bottom third, 2 to 5 seconds). Captions say what the judge is looking at, e.g. "Checked on this device. Nothing sent."
2. The narration says the point out loud; the caption repeats it in a few words. A judge watching muted still gets it.

Story: Doorchain lives where you read (the card). The full app behind it is the proof.

## A. Preparation (before you press record)

**A1. Two browser windows**
- Window 1 (main): Chrome with the on-device model working. Open `http://localhost:5174/#/diagnostics` and check the App Check line says ok. If it shows 403, fix that first; the cloud scenes will not work without it.
- Window 2 (no model): a browser without the Prompt API (Edge, Firefox, or a Chrome profile without the model). Open `http://localhost:5174`.

**A2. Extension.** For the recording, change `APP` in `extension/background.js` to `http://localhost:5174` and reload the extension in `chrome://extensions`. Change it back afterwards.

**A3. Test first.** Do the Gmail right-click once and look at the card's source label. If it says "Checked on this device", scene 2 can claim it. If it shows the cloud question instead, change the narration and caption in scene 2 to "asks before using the cloud", and keep the empty-network-panel proof for the full app in scene 3.

**A4. Samples**

| Item | Details |
| --- | --- |
| Scam text | `Harborline Bank: your account is locked. Buy a gift card and read me the code within 30 minutes at https://harborline-verify.example/login` |
| Screenshot (not email) | PNG of an invented **text message** (SMS or chat bubble), e.g. "Parcelway: your parcel is held. Pay a 1.20 fee at parcelway-fee.example within 24h". It must look like a phone chat, so the judge sees this is not an email. |
| Arabic text | `تنبيه: تم تعليق حسابك المصرفي. اضغط على الرابط خلال ٣٠ دقيقة لتأكيد بياناتك` |
| Gmail email | An email in your own inbox containing the scam text (invented names only), already open |
| Circle | Two browser windows already joined to the same Circle |

**A5. Screen and captions**
- Record the whole browser window at 1080p or higher, Chrome zoom 125%.
- DevTools closed at first; open it docked on the right (Network tab, filter `firebasevertexai`) in scene 3.
- Close other tabs, turn off notifications.
- Clear Receipts and history in Settings so totals start at zero.
- Add captions in your video editor after recording (white text on a dark bar, same style every time).
- Do one full dry run. Cloud quota is limited: do not rehearse cloud steps many times.

## B. Scenes

### Scene 1: The problem (0:00-0:12)
- Screen: the Gmail email with the scam text, zoomed in.
- Do: hold 3 seconds, then highlight "30 minutes".
- Caption: "A message like this gives you about a minute to decide."
- Say: "People in the US reported losing about sixteen billion dollars to fraud last year. A message like this gives you about a minute to decide if it's real."

### Scene 2: What Doorchain is, and why not just a filter (0:12-0:34)
- Do:
  1. Select the message text in Gmail.
  2. Right-click, **Check with Doorchain**.
  3. The card drops in under the toolbar and checks by itself. Hold on the ring and verdict for about 4 seconds.
  4. Point at the source label.
- Caption, first: "Doorchain: a private second opinion on suspicious messages." Then: "Checked on this device." (use the card's real label)
- Say: "Your spam filter guards the inbox before you see a message. It doesn't cover texts or chats, and it doesn't tell you why. Doorchain is the second opinion for when a message gets through, or comes from anywhere else. Select it, right-click, and it checks on your device. Your message stays with you."

### Scene 3: The proof behind it (0:34-0:56)
- Do:
  1. Click **Open full result**. The full app opens on a finished result: red ring, "This looks like a scam", tactics, next steps.
  2. Point at "Checked on this device".
  3. Open **Receipts**: newest row, source `on_device`, "message text, N characters" (not the text).
  4. Open DevTools beside it, Network tab: no `firebasevertexai` request.
- Caption: "Source: on-device. Network: empty. Nothing was sent."
- Say: "Behind the card is the full app. Gemini Nano, running inside Chrome through Firebase AI Logic, read that message. The SDK reports where every answer came from, and we show it. Receipts says on-device, and the network panel is empty."

### Scene 4: Not just email, and offline (0:56-1:10)
- Do:
  1. On the Check screen, clear the box.
  2. Turn Wi-Fi off in the OS taskbar, visibly. The "You are offline" banner shows.
  3. Paste the text-message wording as plain text: `Parcelway: your parcel is held. Pay a 1.20 fee at parcelway-fee.example within 24h`
  4. Click **Check this message**. Verdict arrives (runs on the device).
  5. Turn Wi-Fi back on.
- Before this scene: close DevTools (F12) and make sure **Strict private** is off in Settings (it blocks the cloud scenes).
- Caption: "A text message. No internet. Same check, on the device."
- Say: "Texts, chats, anything. Even with no connection at all."
- Screenshots are NOT used: the router sends screenshots to the cloud unless `local_images` is on (untested), so they cannot be checked offline.

### Scene 5: Verify with Google (1:10-1:35)
- Do:
  1. Check the scam text again so a result is showing, then click **Verify claims**.
  2. The claims pack shows chips. Remove one with the x.
  3. Click **Check these with Google**. Consent question appears; click **Yes**.
  4. Findings appear with source links and the label "Checked in the cloud". Hold 3 seconds.
- Caption: "Cloud, only the public claims, only after you approve."
- Say: "The local model can't search the web. So Doorchain builds a pack of only the public claims: the sender, the link, the number. You see it, you edit it, you approve it. Then Gemini in the cloud checks those against Google Search and cites what it finds."
- Needs the lab quota and a working App Check token.

### Scene 6: Fresh knowledge comes down (1:35-1:50)
- Do: open **This week** and scroll the brief slowly. (There is no Evaluation tab: `#/eval` is a developer page that runs the test set live, so it is not shown.)
- Caption: "Cloud writes this week's scam brief. The local model reads it."
- Say: "A small model's knowledge goes stale, and scams change weekly. So the cloud writes a brief of current scams, and the local model reads it. Knowledge comes down. Your messages never go up."
- Do not say accuracy numbers in the video.

### Scene 7: A device with no model, and Arabic (1:50-2:12)
- Do:
  1. Switch to Window 2 (no model), Check screen.
  2. Show "This browser cannot check messages itself."
  3. Paste the scam text, click **Check this message**.
  4. "Check in the cloud?" appears. Hold 3 seconds, click **Yes**. Verdict appears, labelled cloud.
  5. Back in Window 1, paste the Arabic text, click **Check this message**. "Read the whole message in the cloud?" appears. Click **Not now**.
- Caption: "No local model? It says so and asks first."
- Say: "On a device with no local model, Doorchain says so and asks before using the cloud. One codebase, every device, no silent fallback."
- The Arabic offer has not been checked: confirm in the dry run, otherwise drop that half.

### Scene 8: Circle and closing (2:12-2:50)
- Do:
  1. Send a Circle alert in window A; show it arriving in window B (verdict only, no message text).
  2. Return to **Receipts** and show the running totals.
  3. Put `doorchain.web.app` and `github.com/kadhim-alawi/doorchain` on screen.
- Caption, over Circle: "Your Circle hears the verdict, never the message." Final caption: "On-device: private. Cloud: current. You decide each step."
- Say: "If you choose, the person you trust hears that you've met a scam: the verdict, never the message. Doorchain. Private messages never go up. Fresh knowledge comes down. Built on Firebase AI Logic hybrid inference."

## C. Narration straight through (about 320 words)

People in the US reported losing about sixteen billion dollars to fraud last year. A message like this gives you about a minute to decide if it's real. Your spam filter guards the inbox before you see a message. It doesn't cover texts or chats, and it doesn't tell you why. Doorchain is the second opinion for when a message gets through, or comes from anywhere else. Select it, right-click, and it checks on your device. Your message stays with you. Behind the card is the full app. Gemini Nano, running inside Chrome through Firebase AI Logic, read that message. The SDK reports where every answer came from, and we show it. Receipts says on-device, and the network panel is empty. Texts, chats, anything. Even with no connection at all. The local model can't search the web. So Doorchain builds a pack of only the public claims: the sender, the link, the number. You see it, you edit it, you approve it. Then Gemini in the cloud checks those against Google Search and cites what it finds. A small model's knowledge goes stale, and scams change weekly. So the cloud writes a brief of current scams, and the local model reads it. Knowledge comes down. Your messages never go up. On a device with no local model, Doorchain says so and asks before using the cloud. One codebase, every device, no silent fallback. If you choose, the person you trust hears that you've met a scam: the verdict, never the message. Doorchain. Private messages never go up. Fresh knowledge comes down.

## D. After recording
1. Put `APP` in `extension/background.js` back to `https://doorchain.web.app` and reload the extension.
2. Watch it muted: do the captions alone say what Doorchain is, what ran on the device and what went to the cloud?
3. Watch it with someone who has never seen the app, and ask them to explain it back in one sentence.
4. Add English captions for the narration too (separate from the on-screen labels), upload as public on YouTube, check the length is under 3:00.
5. Keep the app and video online until 17 Dec.

## Devpost note
Judges cannot easily install the extension. Keep the hosted app as the testing link, and say in the testing instructions that the extension (load unpacked from `extension/`) is the recommended way to use Doorchain. Add a short "Why not just a spam filter?" paragraph: filters protect the inbox before you see a message, only for email, silently; Doorchain is a second opinion you ask for, on any text or screenshot, with reasons, and it keeps the message on your device by default. Do not claim it is more accurate than a filter.

## Not verified
- Timing against a real recording. The narration is longer now (about 320 words); if you overrun, shorten scene 6 and cut scene 4's Wi-Fi shot first.
- On-device checks inside the Gmail card, the offline screenshot check and the Arabic deep-read offer have not been confirmed by hand.
- Cloud scenes (5, 6, 7) depend on the lab quota; record them first.
