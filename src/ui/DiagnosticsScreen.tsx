import { SDK_VERSION } from 'firebase/app';
import { useEffect, useState } from 'react';
import { appCheckTokenProbe, firebase, type TokenProbe } from '../config/firebase';
import { useApp } from './appState';

export function DiagnosticsScreen() {
  const app = useApp();
  const [token, setToken] = useState<TokenProbe | undefined>();
  useEffect(() => {
    if (!app.setupError) void appCheckTokenProbe().then(setToken);
  }, [app.setupError]);

  const rows: Array<[string, string]> = [
    ['Firebase SDK', SDK_VERSION],
    ['Browser', navigator.userAgent],
    ['Secure context', String(window.isSecureContext)],
    ['Online', String(app.online)],
    ['On-device model', app.readiness],
    ['App Check', app.setupError ? `not started: ${app.setupError}` : firebase().mode],
    ['App Check token', token ? (token.ok ? `ok, expires in about ${Math.round((token.expiresInSec ?? 0) / 60)} min` : `failed: ${token.error ?? 'unknown'}`) : '…'],
    ['Cloud model', app.config.cloud_model_name],
    ['Prompt versions', `${app.config.triage_prompt_version}, ${app.config.claims_prompt_version}, ${app.config.verify_prompt_version}, ${app.config.brief_prompt_version}`],
    ['Strict private', String(app.settings.strict)],
  ];

  return (
    <div>
      <h2>Diagnostics</h2>
      <p className="muted">What this browser reports. Paste this when something does not work.</p>
      <table>
        <tbody>{rows.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody>
      </table>
      <p><button onClick={() => void app.refreshReadiness()}>Check the device again</button></p>
    </div>
  );
}
