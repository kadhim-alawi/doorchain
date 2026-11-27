import { useEffect, useRef, useState } from 'react';
import { enqueue, listQueue, updateQueue, type ClaimItem, type QueueRow } from '../data/local';
import { buildClaimsPack, verifyClaims, type VerifyResult } from '../inference/router/route';
import { ConsentSheet } from './ConsentSheet';
import { useApp } from './appState';

/** Google requires its Search suggestions markup to be shown with grounded answers; a shadow root keeps its styles contained. */
export function SearchSuggestions({ html }: { html: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    (el.shadowRoot ?? el.attachShadow({ mode: 'open' })).innerHTML = html;
  }, [html]);
  return <div ref={host} className="suggestions" />;
}

export function Sources({ items }: { items: Array<{ title: string; uri: string }> }) {
  if (!items.length) return null;
  return (
    <ul className="sources" aria-label="Sources">
      {items.map((s) => <li key={s.uri}><a href={s.uri} target="_blank" rel="noreferrer noopener">{s.title}</a></li>)}
    </ul>
  );
}

const KIND: Record<ClaimItem['kind'], string> = { sender: 'Claimed sender', domain: 'Link domain', phone: 'Phone number', pattern: 'Pattern' };

export function VerifyPanel({ text }: { text: string }) {
  const app = useApp();
  const [pack, setPack] = useState<ClaimItem[] | undefined>();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [result, setResult] = useState<VerifyResult | undefined>();
  const [message, setMessage] = useState('');

  const build = async () => {
    setBusy(true); setResult(undefined); setMessage('');
    setPack(await buildClaimsPack(text, app.ctx(await app.refreshReadiness())));
    setBusy(false);
  };

  const send = async () => {
    if (!pack) return;
    if (!app.consents.claims) { setAsking(true); return; }
    setBusy(true); setMessage('');
    const r = await verifyClaims(pack, app.ctx());
    if (r.ok) { setResult(r.value); }
    else if (r.kind === 'cloud_offline') {
      await enqueue(pack);
      setMessage('You are offline. Saved: this check will run when you reconnect.');
      setPack(undefined);
    } else setMessage(r.message);
    app.bumpQueue();
    setBusy(false);
  };

  return (
    <section className="card">
      <h3>Verify claims</h3>
      {!pack && !result && (
        <>
          <p>Look up the sender, link and phone number in this message with Google. You choose exactly what is sent.</p>
          <button onClick={() => void build()} disabled={busy || !text}>{busy ? 'Working…' : 'Verify claims'}</button>
          {!text && <p className="muted">Claims can be built from typed or pasted text, not from a screenshot alone.</p>}
        </>
      )}
      {pack && (
        <>
          <p><strong>This is everything that will be sent.</strong></p>
          {pack.length === 0 && <p className="muted">Nothing was found to check.</p>}
          <ul className="chips">
            {pack.map((c) => (
              <li key={`${c.kind}:${c.value}`}>
                <span className="muted">{KIND[c.kind]}:</span> {c.value}
                <button className="chip-x" aria-label={`Remove ${c.value}`} onClick={() => setPack(pack.filter((x) => x !== c))}>×</button>
              </li>
            ))}
          </ul>
          <button className="primary" disabled={busy || pack.length === 0} onClick={() => void send()}>{busy ? <>Checking<span className="dots" aria-hidden="true" /></> : 'Check these with Google'}</button>
        </>
      )}
      {message && <p role="status">{message}</p>}
      {result && (
        <div aria-live="polite">
          <p className="source"><strong>Checked in the cloud</strong> · <a href="#/receipts">see receipt</a></p>
          <p className="prewrap">{result.text}</p>
          <Sources items={result.sources} />
          {result.searchSuggestionsHtml && <SearchSuggestions html={result.searchSuggestionsHtml} />}
        </div>
      )}
      {asking && (
        <ConsentSheet
          consent="claims"
          onNo={() => setAsking(false)}
          onYes={() => { app.setConsentFlag('claims', true); setAsking(false); void send(); }}
        />
      )}
      <QueueList />
    </section>
  );
}

export function QueueList() {
  const app = useApp();
  const [rows, setRows] = useState<QueueRow[]>([]);
  useEffect(() => { void listQueue().then(setRows); }, [app.queueVersion]);
  const retry = async (id: number) => {
    await updateQueue(id, { status: 'queued', error: undefined });
    app.bumpQueue();
    await app.drainQueue();
  };
  if (!rows.length) return null;
  return (
    <div>
      <h4>Saved checks</h4>
      <ul className="queue">
        {rows.map((r) => (
          <li key={r.id}>
            <strong>{r.status === 'done' ? '✓ Done' : r.status === 'queued' ? 'Waiting for a connection' : r.status === 'running' ? 'Running…' : 'Could not finish'}</strong>
            {' · '}{r.claims.length} item{r.claims.length === 1 ? '' : 's'}
            {r.resultText && <p className="prewrap">{r.resultText}</p>}
            {r.sources && <Sources items={r.sources} />}
            {r.error && <p className="muted">{r.error}</p>}
            {r.status === 'failed' && r.id !== undefined && (
              <button onClick={() => void retry(r.id as number)}>Try again</button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
