import { useState } from 'react';
import { ensureSignedIn, myCircle, savedName, sendAlert } from '../data/cloud';
import type { Verdict } from '../inference/schemas';
import { useApp } from './appState';
import { alertWording } from './CircleScreen';

/** Shown under a "likely scam" or "suspicious" verdict. Sends the verdict and warning signs only, after an explicit confirm. */
export function CircleAlert({ verdict }: { verdict: Verdict }) {
  const app = useApp();
  const [step, setStep] = useState<'idle' | 'confirm' | 'sending' | 'sent'>('idle');
  const [msg, setMsg] = useState('');

  const eligible = (verdict.verdict === 'likely_scam' || verdict.verdict === 'suspicious')
    && app.config.enable_circle && !app.settings.strict && !app.setupError;
  if (!eligible) return null;

  const send = async () => {
    setStep('sending'); setMsg('');
    try {
      const account = await ensureSignedIn();
      const circle = await myCircle(account.uid);
      if (!circle) { setMsg('You have no circle yet. Start one under Circle, then come back.'); setStep('idle'); return; }
      await sendAlert(account, circle.id, verdict, (await savedName(account.uid)) || account.displayName);
      setStep('sent');
    } catch (e) {
      setMsg((e as { code?: string }).code?.includes('permission') ? 'That was not allowed.' : 'Could not send. Check your connection and try again.');
      setStep('idle');
    }
  };

  return (
    <section className="card">
      <h3>Warn someone you trust</h3>
      {step === 'sent' && <p role="status">Sent. Your circle can see it under Circle.</p>}
      {step === 'idle' && (
        <button onClick={() => setStep('confirm')} disabled={!app.online}>Warn my circle</button>
      )}
      {!app.online && step === 'idle' && <p className="muted">You are offline. This needs a connection.</p>}
      {step === 'confirm' && (
        <>
          <p><strong>This will send only:</strong> “{alertWording(verdict)}” and the warning signs. <strong>Not the message.</strong></p>
          <div className="row">
            <button className="primary" onClick={() => void send()}>Send the warning</button>
            <button onClick={() => setStep('idle')}>Cancel</button>
          </div>
        </>
      )}
      {step === 'sending' && <p role="status">Sending…</p>}
      {msg && <p role="alert">{msg} <a href="#/circle">Open Circle</a></p>}
    </section>
  );
}
