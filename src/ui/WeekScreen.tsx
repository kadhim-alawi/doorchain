import { useState } from 'react';
import { SearchSuggestions, Sources } from './VerifyPanel';
import { useApp } from './appState';

export function WeekScreen() {
  const app = useApp();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const b = app.brief;

  const refresh = async () => {
    setBusy(true); setMsg('');
    const r = await app.refreshWeek(true);
    if (!r.ok) setMsg(r.message);
    else if (r.fallbackReason?.startsWith('kept')) setMsg(`Showing the saved copy. ${r.fallbackReason}.`);
    setBusy(false);
  };

  const lines = (b?.compactText ?? '').split('\n').map((l) => l.replace(/^[-*•\d.\s]+/, '').trim()).filter(Boolean);

  return (
    <div>
      <h2>This week’s scams</h2>
      <p className="muted">A short list built in the cloud from public search results. No message of yours is sent to make it. It also helps the on-device check know what to look for.</p>
      {!b && <p>No list yet. {app.online ? 'It will load once, then be saved on this device.' : 'Go online once to load it.'}</p>}
      {b && (
        <>
          <p className="muted">For {b.region} · saved {new Date(b.createdAt).toLocaleString()}{!app.online && ' · you are offline, so this is the saved copy'}</p>
          <ul className="brief">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
          <Sources items={b.sources} />
          {b.searchSuggestionsHtml && <SearchSuggestions html={b.searchSuggestionsHtml} />}
        </>
      )}
      <p><button onClick={() => void refresh()} disabled={busy || !app.online || app.settings.strict}>{busy ? 'Refreshing…' : 'Refresh now'}</button></p>
      {app.settings.strict && <p className="muted">Strict private is on, so nothing is fetched from the cloud.</p>}
      {msg && <p role="status">{msg}</p>}
    </div>
  );
}
