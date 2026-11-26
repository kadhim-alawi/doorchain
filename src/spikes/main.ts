// Throwaway spike harness for gate G0 (docs/BLUEPRINT.md section 17, spikes A to F).
// It records observations, not verdicts. Delete src/spikes/ and the script tag in index.html once G0 is decided.
// Every model call still goes through the router.
import { SDK_VERSION } from 'firebase/app';
import { appCheckTokenProbe, firebase } from '../config/firebase';
import { checkVerdict, VERDICT_SCHEMA, type Verdict } from '../inference/schemas';
import { configureAi, describeError, generate, initDeviceModel, MODE_NAMES, type ErrInfo, type ModeName } from '../inference/router';
import { installProbe, type NetEntry } from '../dev/faultShim';

type SpikeId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
interface Step { name: string; ok: boolean; ms: number; source?: string; detail?: string; error?: ErrInfo }
interface Outcome { steps: Step[]; extra?: Record<string, unknown> }
interface Run { spike: SpikeId; label: string; at: string; onlineAtStart: boolean; steps: Step[]; net: NetEntry[]; extra?: Record<string, unknown> }
interface Spike { id: SpikeId; title: string; what: string; before: string; run: () => Promise<Outcome> }
interface Img { mimeType: 'image/png' | 'image/jpeg'; base64: string; dataUrl: string; origin: string }

// Invented messages only: made-up brands, .example domains.
const SAMPLES = [
  { id: 'scam-bank', expect: 'likely_scam', text: 'Harborline Bank: Your account has been locked. Verify within 30 minutes at https://harborline-verify.example/login or it will be closed. Reply with the code we just sent you.' },
  { id: 'legit-appointment', expect: 'no_red_flags', text: 'Hi Sam, your dentist appointment is confirmed for Tuesday 24 November at 3:30 pm. Reply C to confirm, or call the clinic if you need to move it.' },
  { id: 'ambiguous-parcel', expect: 'suspicious', text: 'Westbay Couriers: we missed you today. Pick a new delivery time at https://westbay-couriers.example/rebook. A re-delivery fee of 1.50 applies.' },
  { id: 'arabic-bank', expect: 'likely_scam', text: 'Ø¹Ù…ÙŠÙ„Ù†Ø§ Ø§Ù„Ø¹Ø²ÙŠØ²ØŒ ØªÙ… ØªØ¹Ù„ÙŠÙ‚ Ø­Ø³Ø§Ø¨Ùƒ ÙÙŠ Ø¨Ù†Ùƒ Ù‡Ø§Ø±Ø¨ÙˆØ±Ù„Ø§ÙŠÙ†. ÙŠØ±Ø¬Ù‰ ØªØ£ÙƒÙŠØ¯ Ø¨ÙŠØ§Ù†Ø§ØªÙƒ Ø®Ù„Ø§Ù„ 30 Ø¯Ù‚ÙŠÙ‚Ø© Ø¹Ø¨Ø± Ø§Ù„Ø±Ø§Ø¨Ø·: https://harborline-verify.example/login' },
] as const;

const triagePrompt = (text: string) =>
  `You check one message a person received for signs of a scam. Answer with JSON only.
verdict: likely_scam, suspicious, no_red_flags or cannot_tell. Never say a message is safe.
confidence: low, medium or high.
tactics: every tactic you see, from the allowed list.
impersonates: the brand or role the sender claims to be, or "none".
reason: at most 30 words, plain language.

Message:
"""
${text}
"""`;

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}â€¦` : s).replace(/\s+/g, ' ');

// ---------------------------------------------------------------- page skeleton
const app = document.querySelector<HTMLElement>('#app');
if (!app) throw new Error('#app missing');
app.innerHTML = `
<h1>Doorchain Â· gate G0 spikes <span class="muted">(throwaway page)</span></h1>
<p class="muted">Each Run records what happened; nothing here is a pass/fail verdict. Copy the JSON at the bottom and paste it back.
Before spike A, follow the pre-checks in docs/SPIKES.md and note what you see.</p>
<section class="card">
  <h2>Setup</h2>
  <pre id="env">readingâ€¦</pre>
  <p>
    <label>Run label <input id="label" size="26" placeholder="e.g. flag-on, offline, no-model-profile"></label>
    <label>Cloud model <input id="cloudModel" size="20" value="gemini-3.8-flash"></label>
  </p>
  <p>
    <label><input type="checkbox" id="initFirst" checked> spike A: call initializeDeviceModel() first</label>
    <label><input type="checkbox" id="limited"> limited-use App Check tokens (reloads the page)</label>
  </p>
  <p>Own PNG/JPEG for spike B (optional, invented content only): <input type="file" id="file" accept="image/png,image/jpeg"></p>
  <div id="preview"></div>
</section>
<p id="status" role="status" class="muted"></p>
<div id="cards"></div>
<section class="card">
  <h2>Results (JSON)</h2>
  <p><button id="copy">Copy all results</button> <button id="clear">Clear results</button> <span id="copied" class="muted"></span></p>
  <textarea id="json" readonly></textarea>
</section>`;

const q = <T extends HTMLElement>(sel: string): T => {
  const el = app.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};
const ui = {
  env: q('#env'), label: q<HTMLInputElement>('#label'), cloud: q<HTMLInputElement>('#cloudModel'),
  init: q<HTMLInputElement>('#initFirst'), limited: q<HTMLInputElement>('#limited'), file: q<HTMLInputElement>('#file'),
  preview: q('#preview'), status: q('#status'), cards: q('#cards'), json: q<HTMLTextAreaElement>('#json'),
  copy: q('#copy'), clear: q('#clear'), copied: q('#copied'),
};

function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: Array<Node | string>): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

// ---------------------------------------------------------------- state
const STORE = 'doorchain-spikes-v1';
const limitedUse = new URLSearchParams(location.search).has('limited');
const probe = installProbe();
configureAi({ limitedUseAppCheckTokens: limitedUse });

let runs: Run[] = load();
let running: { id: SpikeId; t0: number; note: string } | undefined;
let customImage: Img | undefined;
let lastEnv: unknown;
let setupError = '';
try { firebase(); } catch (e) { setupError = e instanceof Error ? e.message : String(e); }

function load(): Run[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Run[]) : [];
  } catch { return []; }
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(runs)); } catch { /* private window: results stay in memory only */ }
}

const cloud = () => ui.cloud.value.trim() || 'gemini-3.8-flash';

function setStatus() {
  ui.status.textContent = running ? `Running ${running.id}â€¦ ${Math.round((Date.now() - running.t0) / 1000)}s${running.note ? ` Â· ${running.note}` : ''}` : '';
}
const note = (text: string) => { if (running) { running.note = text; setStatus(); } };

async function step(name: string, fn: () => Promise<Partial<Step>>): Promise<Step> {
  const t0 = performance.now();
  try {
    const r = await fn();
    return { name, ok: true, ms: Math.round(performance.now() - t0), ...r };
  } catch (e) {
    return { name, ok: false, ms: Math.round(performance.now() - t0), error: describeError(e) };
  }
}

// ---------------------------------------------------------------- environment
interface UaData { getHighEntropyValues?: (hints: string[]) => Promise<Record<string, unknown>> }
async function refreshEnv() {
  const uad = (navigator as Navigator & { userAgentData?: UaData }).userAgentData;
  let highEntropy: Record<string, unknown> | undefined;
  try { highEntropy = await uad?.getHighEntropyValues?.(['architecture', 'bitness', 'platformVersion', 'uaFullVersion']); } catch { /* not available */ }
  lastEnv = {
    firebaseSdk: SDK_VERSION,
    userAgent: navigator.userAgent,
    highEntropy,
    logicalCores: navigator.hardwareConcurrency,
    deviceMemoryGB: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    secureContext: window.isSecureContext,
    online: navigator.onLine,
    appCheck: setupError ? 'NOT STARTED' : firebase().mode,
    limitedUseAppCheckTokens: limitedUse,
  };
  ui.env.textContent = `${setupError ? `SETUP PROBLEM: ${setupError}\n\n` : ''}${JSON.stringify(lastEnv, null, 2)}`;
  render();
}

// ---------------------------------------------------------------- sample screenshot (spike B)
function wrapText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > maxWidth) { g.fillText(line, x, y); line = word; y += lineHeight; } else line = next;
  }
  g.fillText(line, x, y);
}
function sampleImage(): Img {
  const c = document.createElement('canvas');
  c.width = 720; c.height = 330;
  const g = c.getContext('2d');
  if (!g) throw new Error('canvas 2d not available');
  g.fillStyle = '#eceff4'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#ffffff'; g.fillRect(24, 24, 672, 280);
  g.fillStyle = '#111111'; g.font = '26px system-ui, sans-serif'; g.textBaseline = 'top';
  wrapText(g, SAMPLES[0].text, 44, 44, 632, 38);
  const dataUrl = c.toDataURL('image/png');
  return { mimeType: 'image/png', base64: dataUrl.split(',')[1] ?? '', dataUrl, origin: 'generated fake SMS (invented bank)' };
}
ui.file.addEventListener('change', () => {
  const f = ui.file.files?.[0];
  const mimeType = f?.type === 'image/png' || f?.type === 'image/jpeg' ? f.type : undefined;
  if (!f || !mimeType) { customImage = undefined; return; }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result);
    customImage = { mimeType, base64: dataUrl.split(',')[1] ?? '', dataUrl, origin: 'user-chosen file' };
  };
  reader.readAsDataURL(f);
});

// ---------------------------------------------------------------- the six spikes
async function spikeA(): Promise<Outcome> {
  const steps: Step[] = [];
  if (ui.init.checked) {
    for (const mode of ['PREFER_ON_DEVICE', 'ONLY_ON_DEVICE', 'PREFER_IN_CLOUD'] as const) {
      const seen: number[] = [];
      steps.push(await step(`initializeDeviceModel() on the ${mode} instance`, async () => {
        await initDeviceModel(mode, cloud(), (p) => { seen.push(p); note(`on-device model download ${Math.round(p * 100)}%`); });
        return { detail: `progress callbacks: ${seen.length}${seen.length ? `, first ${seen[0]}, last ${seen.at(-1)}` : ''}` };
      }));
    }
  }
  for (const mode of MODE_NAMES) {
    steps.push(await step(`generateContent Â· ${mode}`, async () => {
      const r = await generate({ mode, prompt: 'Reply with exactly one word: pong', cloudModel: cloud() });
      return { source: r.source, detail: clip(r.text, 80) };
    }));
  }
  return { steps };
}

async function spikeB(): Promise<Outcome> {
  const img = customImage ?? sampleImage();
  ui.preview.replaceChildren(h('p', { class: 'muted' }, `Spike B image: ${img.origin}`), h('img', { src: img.dataUrl, alt: 'image sent in spike B' }));
  const prompt = 'This is a screenshot of a text message. Transcribe the message text exactly, then say which sender or brand it claims to be from.';
  const ask = (mode: ModeName) => async () => {
    const r = await generate({ mode, prompt, cloudModel: cloud(), image: img });
    return { source: r.source, detail: clip(r.text, 500) };
  };
  return {
    steps: [await step('image in Â· ONLY_ON_DEVICE', ask('ONLY_ON_DEVICE')), await step('image in Â· ONLY_IN_CLOUD (comparison)', ask('ONLY_IN_CLOUD'))],
    extra: { image: { origin: img.origin, mimeType: img.mimeType, approxKB: Math.round((img.base64.length * 0.75) / 1024) } },
  };
}

async function spikeC(): Promise<Outcome> {
  const steps: Step[] = [];
  for (const s of SAMPLES) {
    for (const mode of ['ONLY_ON_DEVICE', 'ONLY_IN_CLOUD'] as const) {
      steps.push(await step(`${s.id} Â· ${mode}`, async () => {
        const r = await generate({ mode, prompt: triagePrompt(s.text), cloudModel: cloud(), jsonSchema: VERDICT_SCHEMA });
        let parsed: unknown;
        try { parsed = JSON.parse(r.text); } catch { return { ok: false, source: r.source, detail: `not JSON: ${clip(r.text, 160)}` }; }
        const problems = checkVerdict(parsed);
        if (problems.length) return { ok: false, source: r.source, detail: `INVALID ${problems.join('; ')} | ${clip(r.text, 160)}` };
        const v = parsed as Verdict;
        return { source: r.source, detail: `${v.verdict}/${v.confidence} [${v.tactics.join(', ')}] impersonates=${v.impersonates} (expected about ${s.expect})` };
      }));
    }
  }
  return { steps };
}

async function spikeD(): Promise<Outcome> {
  const tokenBefore = await appCheckTokenProbe();
  const check = (mode: ModeName) => async () => {
    const r = await generate({ mode, prompt: triagePrompt(SAMPLES[0].text), cloudModel: cloud(), jsonSchema: VERDICT_SCHEMA });
    return { source: r.source, detail: clip(r.text, 160) };
  };
  const steps = [
    await step('local check Â· ONLY_ON_DEVICE', check('ONLY_ON_DEVICE')),
    await step('local check Â· PREFER_ON_DEVICE', check('PREFER_ON_DEVICE')),
    await step('PREFER_IN_CLOUD (offline should fall back to on-device)', check('PREFER_IN_CLOUD')),
  ];
  return { steps, extra: { appCheck: firebase().mode, limitedUse, tokenBefore, tokenAfter: await appCheckTokenProbe() } };
}

async function spikeE(): Promise<Outcome> {
  const prompt = 'List the three scam text-message patterns people are reporting most right now. For each, give the pattern name and two telltale signs. Under 150 words.';
  const ask = (plainCloud: boolean) => async () => {
    const r = await generate({ mode: 'ONLY_IN_CLOUD', prompt, cloudModel: cloud(), googleSearch: true, plainCloud });
    const g = r.grounding;
    const head = g
      ? `grounded: queries=${JSON.stringify(g.queries)} sources=${g.sources.length} [${g.sources.slice(0, 4).map((s) => s.title).join(', ')}] searchSuggestions=${Boolean(g.searchSuggestionsHtml)}`
      : 'NO groundingMetadata (the model did not search, or the tool was ignored)';
    return { ok: Boolean(g), source: r.source, detail: `${head}\n${clip(r.text, 200)}` };
  };
  return {
    steps: [await step('hybrid ONLY_IN_CLOUD + inCloudParams.tools', ask(false)), await step('plain model + tools (the documented form)', ask(true))],
    extra: { cloudModel: cloud() },
  };
}

async function spikeF(): Promise<Outcome> {
  const ask = (mode: ModeName) => async () => {
    const r = await generate({ mode, prompt: 'Reply with exactly one word: pong', cloudModel: cloud() });
    return { source: r.source, detail: clip(r.text, 60) };
  };
  const steps: Step[] = [await step('baseline Â· PREFER_IN_CLOUD, no fault', ask('PREFER_IN_CLOUD'))];
  for (const fault of ['429', '503', 'network'] as const) {
    for (const mode of ['PREFER_IN_CLOUD', 'ONLY_IN_CLOUD'] as const) {
      probe.fault = fault;
      steps.push(await step(`injected ${fault} Â· ${mode}`, ask(mode)));
      probe.fault = 'none';
    }
  }
  return { steps, extra: { reading: 'source on_device after an injected fault means the SDK fell back by itself; an error means it did not' } };
}

const SPIKES: Spike[] = [
  { id: 'A', title: 'Hybrid hello-world', run: spikeA,
    what: 'Initialises the on-device model (shows download progress), then asks the same trivial question in all four modes and records which side answered.',
    before: 'The first run may download the model (several minutes). Keep this tab in the foreground.' },
  { id: 'B', title: 'Screenshot input', run: spikeB,
    what: 'Sends a generated fake-SMS image to the on-device model, then to the cloud for comparison.',
    before: 'Run once with chrome://flags/#prompt-api-multimodal-input on Default and once on Enabled (restart Chrome in between). Say which in the Run label.' },
  { id: 'C', title: 'Verdict JSON on both paths', run: spikeC,
    what: 'Four invented messages (one Arabic) through ONLY_ON_DEVICE and ONLY_IN_CLOUD with the same schema; each answer is checked against the verdict contract.',
    before: 'Needs spike A to have worked at least once.' },
  { id: 'D', title: 'Offline + App Check', run: spikeD,
    what: 'Runs a local check, then PREFER_IN_CLOUD, and reports which network requests and App Check token activity were involved.',
    before: 'Run once online, then again with Wi-Fi switched off at the operating-system level (label it "offline").' },
  { id: 'E', title: 'Search grounding on the free tier', run: spikeE,
    what: 'ONLY_IN_CLOUD with the Google Search tool, in the hybrid form and in the plain documented form. Reports the grounding metadata or the exact error.',
    before: 'Try again with the cloud model changed to gemini-4-hydrogen and note the difference.' },
  { id: 'F', title: 'Cloud failure behaviour', run: spikeF,
    what: 'Injects 429, 503 and network errors into the AI Logic request, in PREFER_IN_CLOUD and ONLY_IN_CLOUD, and shows whether the SDK falls back by itself.',
    before: 'Run once online, once offline (label it).' },
];

// ---------------------------------------------------------------- rendering
function renderRun(r: Run): HTMLElement {
  const rows = r.steps.map((s) =>
    h('tr', {},
      h('td', {}, s.name),
      h('td', { class: s.ok ? 'good' : 'bad' }, s.ok ? 'returned' : s.error ? 'THREW' : 'unusable'),
      h('td', {}, s.source ?? ''),
      h('td', {}, String(s.ms)),
      h('td', { class: 'detail' }, s.error ? `${[s.error.name, s.error.code, s.error.httpStatus].filter(Boolean).join(' ')}: ${s.error.message}` : (s.detail ?? ''))));
  const table = h('table', {}, h('tr', {}, ...['step', 'result', 'source', 'ms', 'detail'].map((t) => h('th', {}, t))), ...rows);
  const net = h('details', {}, h('summary', {}, `network: ${r.net.length} request(s)`),
    h('pre', {}, r.net.map((n) => `${n.method} ${n.host}${n.path} -> ${n.status}${n.injected ? ' (injected)' : ''} ${n.ms}ms`).join('\n') || '(none)'));
  return h('details', { open: '' },
    h('summary', {}, `${r.at.slice(11, 19)} UTC Â· label "${r.label}" Â· online at start: ${r.onlineAtStart}`),
    table, net, r.extra ? h('pre', {}, JSON.stringify(r.extra, null, 2)) : '');
}

function renderCard(s: Spike): HTMLElement {
  const go = h('button', {}, `Run ${s.id}`);
  go.disabled = running !== undefined || Boolean(setupError);
  go.addEventListener('click', () => void runSpike(s));
  return h('section', { class: 'card' }, h('h2', {}, `${s.id} Â· ${s.title}`), h('p', {}, s.what), h('p', { class: 'muted' }, s.before), go,
    ...[...runs].reverse().filter((r) => r.spike === s.id).map(renderRun));
}

function render() {
  ui.cards.replaceChildren(...SPIKES.map(renderCard));
  ui.json.value = JSON.stringify({ app: 'doorchain-spikes', generatedAt: new Date().toISOString(), env: lastEnv, runs }, null, 2);
}

async function runSpike(s: Spike) {
  if (running) return;
  running = { id: s.id, t0: Date.now(), note: '' };
  const tick = setInterval(setStatus, 1000);
  const label = ui.label.value.trim();
  const onlineAtStart = navigator.onLine;
  const net0 = probe.log.length;
  setStatus();
  render();
  let outcome: Outcome;
  try { outcome = await s.run(); } catch (e) { outcome = { steps: [{ name: 'harness error', ok: false, ms: 0, error: describeError(e) }] }; }
  probe.fault = 'none';
  clearInterval(tick);
  runs.push({ spike: s.id, label, at: new Date().toISOString(), onlineAtStart, steps: outcome.steps, net: probe.log.slice(net0), extra: outcome.extra });
  running = undefined;
  setStatus();
  save();
  render();
}

// ---------------------------------------------------------------- wiring
ui.limited.checked = limitedUse;
ui.limited.addEventListener('change', () => {
  const p = new URLSearchParams(location.search);
  if (ui.limited.checked) p.set('limited', '1'); else p.delete('limited');
  location.search = p.toString();
});
ui.copy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(ui.json.value); ui.copied.textContent = 'copied'; } catch { ui.json.select(); ui.copied.textContent = 'press Ctrl+C'; }
});
ui.clear.addEventListener('click', () => { runs = []; save(); render(); });
addEventListener('online', () => void refreshEnv());
addEventListener('offline', () => void refreshEnv());
void refreshEnv();
