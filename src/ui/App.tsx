import { useEffect, useState } from 'react';
import { CheckScreen } from './CheckScreen';
import { CircleScreen } from './CircleScreen';
import { DevPanel, devSwitchEnabled } from './DevPanel';
import { DiagnosticsScreen } from './DiagnosticsScreen';
import { EvalScreen } from './EvalScreen';
import { ReceiptsScreen } from './ReceiptsScreen';
import { SettingsScreen } from './SettingsScreen';
import { WeekScreen } from './WeekScreen';
import { AppProvider, useApp } from './appState';
import { COMPACT } from './compact';

const routeOf = () => (location.hash.replace(/^#\/?/, '') || 'check').split('?')[0] ?? 'check';

function Shell() {
  const app = useApp();
  const [route, setRoute] = useState(routeOf());
  useEffect(() => {
    const on = () => setRoute(routeOf());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  const nav = (id: string, label: string) => (
    <a href={`#/${id}`} aria-current={route === id ? 'page' : undefined}>{label}</a>
  );

  useEffect(() => {
    if (!COMPACT || window.parent === window) return;
    // Esc inside the card's frame never reaches the page, so ask the extension (the parent) to close the card.
    // An open consent sheet uses Esc for itself first.
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) window.parent.postMessage('doorchain-close', '*'); };
    addEventListener('keydown', onKey);
    // Tell the extension how tall the content is, so the card fits it (it scrolls inside the frame past its maximum).
    const main = document.querySelector('main.compact');
    // An open consent sheet floats above the page and adds nothing to its height, so count it separately.
    const tell = () => {
      if (!main) return;
      const sheet = document.querySelector('dialog[open]');
      // scrollHeight is the dialog's full content height even while the frame is still too small to show it all;
      // the bounding height would only echo the frame's current size and never ask for more room.
      const px = Math.max(main.getBoundingClientRect().height, sheet ? sheet.scrollHeight + 32 : 0);
      window.parent.postMessage({ doorchain: 'height', px: Math.ceil(px) }, '*');
    };
    const ro = new ResizeObserver(tell);
    const mo = new MutationObserver(tell);
    // 'open' is set by showModal() after the dialog is added, so watch that attribute too.
    if (main) { ro.observe(main); mo.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] }); }
    tell();
    return () => { removeEventListener('keydown', onKey); ro.disconnect(); mo.disconnect(); };
  }, []);

  if (COMPACT) {
    return (
      <main className="compact">
        <h1 className="brand"><img src="/icon.svg" alt="" width="20" height="20" /> Doorchain</h1>
        <CheckScreen />
      </main>
    );
  }

  return (
    <>
      <header className="top">
        <h1 className="brand">
          <a className="mark" href="#/check" aria-label="Doorchain home">
            <img src="/icon.svg" alt="" width="28" height="28" /> Doorchain
          </a>
        </h1>
        <nav aria-label="Main">
          {nav('check', 'Check')}
          {nav('week', 'This week')}
          {nav('receipts', 'Receipts')}
          {app.config.enable_circle && nav('circle', 'Circle')}
          {nav('settings', 'Settings')}
        </nav>
      </header>
      <main>
        {app.setupError && (
          <section className="card error" role="alert">
            <p><strong>Cloud checking is not available.</strong> On-device checks still work.</p>
            <p className="muted">{app.setupError}</p>
          </section>
        )}
        {route === 'week' ? <WeekScreen />
          : route === 'receipts' ? <ReceiptsScreen />
          : route === 'circle' ? <CircleScreen />
          : route === 'settings' ? <SettingsScreen />
          : route === 'diagnostics' ? <DiagnosticsScreen />
          : route === 'eval' ? <EvalScreen />
          : <CheckScreen />}
      </main>
      {devSwitchEnabled() && <DevPanel />}
      <footer>
        <a href="#/diagnostics">Diagnostics</a> · Doorchain is a second opinion, not a guarantee. If you are worried, contact the real organisation using a number you already trust.
      </footer>
    </>
  );
}

export function App() {
  return <AppProvider><Shell /></AppProvider>;
}
