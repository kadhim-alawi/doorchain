import { useEffect, useRef } from 'react';
import { CONSENT_TEXT, type Consent } from '../inference/consent';

export function ConsentSheet({ consent, onYes, onNo }: { consent: Consent; onYes(): void; onNo(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    const before = document.activeElement;
    if (d && !d.open) d.showModal();
    // The sheet is unmounted, not closed, so the browser will not give focus back by itself.
    // If that element is gone or disabled (the Check button is while a check runs), use the message box.
    return () => {
      const usable = before instanceof HTMLElement && before.isConnected && !(before as HTMLButtonElement).disabled;
      (usable ? before : document.getElementById('msg'))?.focus();
    };
  }, []);
  const t = CONSENT_TEXT[consent];
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="sheet-title" onCancel={(e) => { e.preventDefault(); onNo(); }}>
      <h2 id="sheet-title">{t.title}</h2>
      <p>{t.body}</p>
      <div className="row">
        <button className="primary" onClick={onYes}>{t.button}</button>
        <button onClick={onNo}>Not now</button>
      </div>
    </dialog>
  );
}
