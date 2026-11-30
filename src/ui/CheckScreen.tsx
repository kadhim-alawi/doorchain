import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { addCheck, clearChecks, getSettings, listChecks, type CheckRow } from '../data/local';
import type { Consent } from '../inference/consent';
import { checkMessage, prepareDevice, recordHandedResult, restoreResult, type CheckInput, type CheckResult, type Fail, type Ok } from '../inference/router/route';
import { AUTORUN, COMPACT } from './compact';
import { CompactCard } from './CompactCard';
import { ConsentSheet } from './ConsentSheet';
import { VerdictCard } from './VerdictCard';
import { VerifyPanel } from './VerifyPanel';
import { useApp } from './appState';
import { isImageFile, prepareImage, type PreparedImage } from './image';
import { VERDICT_TITLE } from './labels';
import { SAMPLES } from './samples';

type Phase = 'idle' | 'checking' | 'done';

/** Text handed to the page by the Android share sheet (?text=) or the browser extension (#/check?text=).
 *  The extension uses the part after # because the browser never sends it to a server. It is removed from the address bar once read. */
function takeSharedText(): { text: string; res: string | null } {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const fromHash = q.get('text');
  const text = fromHash ?? new URLSearchParams(location.search).get('text') ?? '';
  const res = q.get('res'); // the card's finished result, if it handed one over
  if (fromHash !== null) history.replaceState(null, '', `${location.pathname}${location.search}#/check`);
  return { text, res };
}

export function CheckScreen() {
  const app = useApp();
  const [shared] = useState(takeSharedText);
  const [text, setText] = useState(shared.text);
  const [image, setImage] = useState<PreparedImage | undefined>();
  // A result handed over by the small card is shown as it is (no second model run). Only the full page does this.
  const [result, setResult] = useState<{ ok: Ok<CheckResult>; text: string } | undefined>(() => {
    const ok = !COMPACT && shared.res ? restoreResult(shared.res, shared.text.trim()) : undefined;
    return ok && { ok, text: shared.text.trim() };
  });
  const [phase, setPhase] = useState<Phase>(result ? 'done' : 'idle');
  const [failure, setFailure] = useState<Fail | undefined>();
  const [asking, setAsking] = useState<{ consent: Consent; again: boolean } | undefined>();
  const [history, setHistory] = useState<CheckRow[]>([]);
  const [progress, setProgress] = useState<number | undefined>();
  const [prepError, setPrepError] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => { void listChecks().then(setHistory); }, [result, app.settings.keepHistory]);

  const attach = async (file: Blob | null | undefined) => {
    if (file && isImageFile(file)) setImage(await prepareImage(file).catch(() => undefined));
  };
  const onPaste = (e: ClipboardEvent) => {
    const f = [...e.clipboardData.files].find(isImageFile);
    if (f) { e.preventDefault(); void attach(f); }
  };
  const onDrop = (e: DragEvent) => {
    const f = [...e.dataTransfer.files].find(isImageFile);
    if (f) { e.preventDefault(); void attach(f); }
  };

  const run = async (forceCloud = false) => {
    const input: CheckInput = { text: text.trim() || undefined, image: image && { mimeType: image.mimeType, base64: image.base64 } };
    if (!input.text && !input.image) return;
    setPhase('checking'); setFailure(undefined); setResult(undefined);
    const ctx = app.ctx(await app.refreshReadiness());
    const o = await checkMessage(input, ctx, { forceCloud });
    if (o.ok) {
      setResult({ ok: o, text: text.trim() });
      setPhase('done');
      if (app.settings.keepHistory) {
        void addCheck({
          at: new Date().toISOString(), inputKind: input.image ? 'image' : 'text', text: input.text, verdict: o.value.verdict,
          source: o.source, mode: o.mode, latencyMs: o.latencyMs, promptVersion: o.promptVersion, signals: o.value.signals.map((s) => s.id),
        }).then(() => listChecks().then(setHistory));
      }
    } else if (o.kind === 'consent_needed' && o.needs) {
      setPhase('idle');
      setAsking({ consent: o.needs, again: forceCloud });
    } else {
      setFailure(o);
      setPhase('idle');
    }
  };

  // The extension's card opens already holding the selected text: check it straight away, so the person taps once, not twice.
  // Not while the model is still downloading or downloadable: Chrome needs a tap before it will start that download.
  // A long message can push the verdict below the card's visible part: bring it into view when it arrives.
  const resultBox = useRef<HTMLDivElement>(null);
  useEffect(() => { if (COMPACT && result) resultBox.current?.scrollIntoView({ block: 'nearest' }); }, [result]);

  // The full page did not run this check itself, so record the handed-over one in Receipts once (if history is on).
  useEffect(() => {
    if (!result || !shared.res) return;
    recordHandedResult(result.ok, result.text);
    void getSettings().then((s) => {
      if (!s.keepHistory) return;
      const o = result.ok;
      void addCheck({
        at: new Date().toISOString(), inputKind: 'text', text: result.text, verdict: o.value.verdict,
        source: o.source, mode: o.mode, latencyMs: o.latencyMs, promptVersion: o.promptVersion, signals: o.value.signals.map((x) => x.id),
      }).then(() => listChecks().then(setHistory));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, []);

  const autoRan = useRef(!!result);
  useEffect(() => {
    if (!AUTORUN || autoRan.current || !text.trim()) return;
    autoRan.current = true;
    void app.refreshReadiness().then((rd) => { if (rd !== 'downloadable' && rd !== 'downloading') void run(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on open
  }, []);

  const getReady = async () => {
    setPrepError(''); setProgress(0);
    const r = await prepareDevice(app.ctx(), setProgress);
    if (!r.ok) setPrepError(r.message);
    setProgress(undefined);
    await app.refreshReadiness();
  };

  const r = app.readiness;
  const localFirst = r === 'available' && !(app.consents.cloud_check && !app.settings.strict);

  if (COMPACT) {
    return (
      <div>
        {/* Only say something when there is something to do or know; a ready device needs no line. */}
        {(r !== 'available' || !app.online) && <ReadinessLine onGetReady={getReady} progress={progress} error={prepError} />}
        <blockquote className="quote">{text}</blockquote>
        {/* The card checks by itself on open, so the button is only here while it works, or when it did not start
            (model still to download, cloud question declined, a failure). Once a result shows it goes away. */}
        {(phase === 'checking' || !result) && (
          <p><button className="primary" onClick={() => void run()} disabled={phase === 'checking' || !text.trim()} aria-busy={phase === 'checking'}>{phase === 'checking' ? <>Checking<span className="dots" aria-hidden="true" /></> : 'Check this message'}</button></p>
        )}
        {failure && (
          <section className="card error" role="alert">
            <p><strong>{failure.message}</strong></p>
            {failure.offerCloud && <button onClick={() => void run(true)}>Check in the cloud now</button>}
          </section>
        )}
        {result && <div ref={resultBox}><CompactCard result={result.ok} text={result.text} /></div>}
        {asking && (
          <ConsentSheet
            consent={asking.consent}
            onNo={() => setAsking(undefined)}
            onYes={() => { app.setConsentFlag(asking.consent, true); const again = asking.again; setAsking(undefined); void run(again); }}
          />
        )}
      </div>
    );
  }

  return (
    <div>
      <ReadinessLine onGetReady={getReady} progress={progress} error={prepError} />

      <label htmlFor="msg" className="big-label">Paste a message you are unsure about</label>
      <div className="inputbox" onDrop={onDrop} onDragOver={(e) => e.preventDefault()}>
        <textarea
          id="msg" ref={box} rows={6} value={text} onChange={(e) => setText(e.target.value)} onPaste={onPaste}
          placeholder="Type, paste or drop a message or screenshot here"
        />
        {image && (
          <div className="thumb">
            <img src={image.dataUrl} alt="Your screenshot" />
            <button onClick={() => setImage(undefined)}>Remove screenshot</button>
          </div>
        )}
      </div>
      <div className="row">
        <button className="primary" onClick={() => void run()} disabled={phase === 'checking' || (!text.trim() && !image)} aria-busy={phase === 'checking'}>
          {phase === 'checking' ? <>Checking<span className="dots" aria-hidden="true" /></> : 'Check this message'}
        </button>
        <label className="filebtn">
          Add a screenshot
          <input type="file" accept="image/png,image/jpeg" onChange={(e) => void attach(e.target.files?.[0])} />
        </label>
        <button className="link" onClick={() => { setText(SAMPLES[0]); setImage(undefined); }}>Try a sample</button>
      </div>

      {phase === 'checking' && (
        <p role="status" className="muted">{localFirst ? 'Checking on this device' : 'Checking'}<span className="dots" aria-hidden="true" /></p>
      )}

      {failure && (
        <section className="card error" role="alert">
          <p><strong>{failure.message}</strong></p>
          {failure.offerCloud && <button onClick={() => void run(true)}>Check in the cloud now</button>}
          {failure.kind === 'timeout' && <p className="muted">Nothing was sent anywhere. You can try again or shorten the message.</p>}
        </section>
      )}

      {result && (
        <>
          <VerdictCard result={result.ok} text={result.text} />
          <VerifyPanel text={result.text} />
        </>
      )}

      {!result && history.length === 0 && phase === 'idle' && !failure && (
        <section className="card first">
          <p>Doorchain gives you a second opinion on a message that feels wrong.</p>
          <p>It checks on this device first. Nothing leaves it unless you say so.</p>
          <p>It never says a message is “safe”. It tells you what to look at and what to do.</p>
          <p><button className="link" onClick={() => setText(SAMPLES[1])}>Try another sample</button></p>
        </section>
      )}

      {history.length > 0 && (
        <section>
          <h3>Recent checks</h3>
          <ul className="history">
            {history.slice(0, 8).map((h) => (
              <li key={h.id}>
                <span className={`dot v-${h.verdict.verdict}`} aria-hidden="true" />
                <strong>{VERDICT_TITLE[h.verdict.verdict]}</strong>
                <span className="muted"> · {new Date(h.at).toLocaleString()}</span>
                {h.text && <button className="link" onClick={() => { setText(h.text ?? ''); setImage(undefined); }}>use again</button>}
              </li>
            ))}
          </ul>
          <button className="link" onClick={() => void clearChecks().then(() => setHistory([]))}>Clear history</button>
        </section>
      )}

      {asking && (
        <ConsentSheet
          consent={asking.consent}
          onNo={() => setAsking(undefined)}
          onYes={() => { app.setConsentFlag(asking.consent, true); const again = asking.again; setAsking(undefined); void run(again); }}
        />
      )}
    </div>
  );
}

function ReadinessLine({ onGetReady, progress, error }: { onGetReady(): void; progress?: number; error: string }) {
  const { readiness, online } = useApp();
  const text: Record<typeof readiness, string> = {
    checking: 'Checking this device…',
    available: 'Ready. This device can check messages itself, and nothing leaves it.',
    downloadable: 'This device can check messages itself after a one-time download.',
    downloading: 'Setting up the on-device model. This happens once.',
    unavailable: 'This device cannot check messages itself. You can choose cloud checking when you check a message.',
    unsupported: 'This browser cannot check messages itself. You can choose cloud checking when you check a message.',
  };
  return (
    <div className="ready" aria-live="polite">
      {!online && <p className="banner">You are offline. {readiness === 'available' ? 'Checks still work on this device.' : 'Checks that need the cloud will wait.'}</p>}
      <p className="muted">{text[readiness]}</p>
      {(readiness === 'downloadable' || readiness === 'downloading') && (
        <p>
          {progress === undefined
            ? <button onClick={onGetReady}>{readiness === 'downloadable' ? 'Download now (one time)' : 'Show download progress'}</button>
            : <><progress value={progress} max={1} aria-label="Download progress" /> {Math.round(progress * 100)}%</>}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
