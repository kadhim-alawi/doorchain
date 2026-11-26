import { useEffect, useState } from 'react';
import {
  createCircle, createInvite, ensureSignedIn, joinCircle, myCircle, saveName, savedName, signInWithGoogle, signOutUser, watchAlerts,
  type Account, type AlertRow, type CircleInfo,
} from '../data/cloud';
import { TACTIC_NOTE, VERDICT_TITLE } from './labels';
import { useApp } from './appState';
import type { Tactic, Verdict } from '../inference/schemas';

const plainError = (e: unknown) => {
  const code = (e as { code?: string }).code ?? '';
  if (code.includes('permission-denied')) return 'That was not allowed. The code may have expired, or the circle may be full.';
  if (code.includes('unavailable') || code.includes('network')) return 'No connection right now. Try again when you are online.';
  return e instanceof Error ? e.message : 'Something went wrong.';
};

export function CircleScreen() {
  const app = useApp();
  const [account, setAccount] = useState<Account | undefined>();
  const [circle, setCircle] = useState<CircleInfo | undefined>();
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [invite, setInvite] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  const enabled = app.config.enable_circle && !app.setupError && !app.settings.strict;

  useEffect(() => {
    if (!enabled || !app.online) { setReady(true); return; }
    void (async () => {
      try {
        const a = await ensureSignedIn();
        setAccount(a);
        setName((await savedName(a.uid).catch(() => '')) || a.displayName);
        setCircle(await myCircle(a.uid));
      } catch (e) { setMsg(plainError(e)); }
      setReady(true);
    })();
  }, [enabled, app.online]);

  useEffect(() => {
    if (!circle) return;
    let stop: (() => void) | undefined;
    void watchAlerts(circle.id, setAlerts, (e) => setMsg(plainError(e))).then((u) => { stop = u; });
    return () => stop?.();
  }, [circle]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setMsg('');
    try { await fn(); } catch (e) { setMsg(plainError(e)); }
    setBusy(false);
  };

  if (!app.config.enable_circle) return <p>Circle is switched off.</p>;
  if (app.settings.strict) return <div><h2>Circle</h2><p>Strict private is on, so Circle is turned off. You can change that in Settings.</p></div>;
  if (app.setupError) return <div><h2>Circle</h2><p>Circle needs the cloud, which is not available right now.</p></div>;

  const who = name.trim() || 'Someone you know';

  return (
    <div>
      <h2>Circle</h2>
      <p className="muted">Pick someone you trust. When you get a “likely scam” result you can warn them. They see only the verdict, the warning signs and who the message pretended to be. <strong>Never the message itself.</strong></p>
      {!app.online && <p className="banner">You are offline. Circle needs a connection to send or receive.</p>}
      {!ready && <p role="status">Loading…</p>}

      {account && (
        <section className="card">
          <h3>You</h3>
          <label>Name your circle will see <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={() => void saveName(account.uid, name.trim()).catch(() => undefined)} /></label>
          <p className="muted">
            {account.isAnonymous ? 'You are using Circle without an account. ' : 'Signed in with Google. '}
            {account.isAnonymous
              ? <button className="link" onClick={() => void run(async () => { const a = await signInWithGoogle(); setAccount(a); setName((n) => n || a.displayName); })}>Sign in with Google to keep your circle on other devices</button>
              : <button className="link" onClick={() => void run(async () => { await signOutUser(); setAccount(undefined); setCircle(undefined); setAlerts([]); })}>Sign out</button>}
          </p>
        </section>
      )}

      {account && !circle && (
        <section className="card">
          <h3>Start or join a circle</h3>
          <div className="row">
            <button className="primary" disabled={busy || !app.online} onClick={() => void run(async () => setCircle(await createCircle(account.uid, who)))}>Start a circle</button>
          </div>
          <label>Have a code? <input value={code} maxLength={12} onChange={(e) => setCode(e.target.value)} /></label>
          <div className="row">
            <button disabled={busy || !app.online || code.trim().length < 4} onClick={() => void run(async () => setCircle(await joinCircle(account.uid, who, code)))}>Join with this code</button>
          </div>
        </section>
      )}

      {account && circle && (
        <section className="card">
          <h3>Your circle ({circle.memberUids.length} {circle.memberUids.length === 1 ? 'person' : 'people'})</h3>
          {circle.ownerUid === account.uid && (
            <>
              <button disabled={busy || !app.online} onClick={() => void run(async () => setInvite(await createInvite(account.uid, circle.id)))}>Make an invite code</button>
              {invite && <p>Give them this code. It works for 3 days: <strong className="code">{invite}</strong></p>}
            </>
          )}
          <h4>Alerts</h4>
          {alerts.length === 0 ? <p className="muted">No alerts yet.</p> : (
            <ul className="history">
              {alerts.map((a) => (
                <li key={a.id}>
                  <strong>{a.fromName}</strong> got a message that {a.verdict === 'likely_scam' ? 'looks like a scam' : 'looks suspicious'}
                  {a.impersonates.toLowerCase() !== 'none' && <> pretending to be {a.impersonates}</>}.
                  {a.tactics.length > 0 && <span className="muted"> Warning signs: {a.tactics.map((t) => TACTIC_NOTE[t as Tactic]?.label ?? t).join(', ')}.</span>}
                  {a.at && <span className="muted"> {a.at.toLocaleString()}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {msg && <p role="alert">{msg}</p>}
    </div>
  );
}

export type AlertableVerdict = Pick<Verdict, 'verdict' | 'tactics' | 'impersonates'>;
export const alertWording = (v: AlertableVerdict) => `${VERDICT_TITLE[v.verdict]}${v.impersonates.toLowerCase() === 'none' ? '' : `, pretending to be ${v.impersonates}`}`;
