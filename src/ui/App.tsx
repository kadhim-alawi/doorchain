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
