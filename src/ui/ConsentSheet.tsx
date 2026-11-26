import { useEffect, useRef } from 'react';
import { CONSENT_TEXT, type Consent } from '../inference/consent';

export function ConsentSheet({ consent, onYes, onNo }: { consent: Consent; onYes(): void; onNo(): void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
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
