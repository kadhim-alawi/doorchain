import { CONSENTS, CONSENT_TEXT } from '../inference/consent';
import { useApp } from './appState';

export function SettingsScreen() {
  const app = useApp();
  const s = app.settings;
  return (
    <div>
      <h2>Settings</h2>

      <section className="card">
        <h3>Privacy</h3>
        <label className="check">
          <input type="checkbox" checked={s.strict} onChange={(e) => app.updateSettings({ strict: e.target.checked })} />
          <span><strong>Strict private.</strong> Nothing is ever sent to the cloud, even with your OK. If this device cannot check a message, you get a basic check only.</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={s.keepHistory} onChange={(e) => app.updateSettings({ keepHistory: e.target.checked })} />
          <span><strong>Keep my history on this device.</strong> Saved only here, never uploaded.</span>
        </label>
      </section>

      <section className="card">
        <h3>What you have agreed to</h3>
        <p className="muted">Each OK covers one kind of cloud request. Turn one off and the app asks again next time.</p>
        {CONSENTS.map((c) => (
          <label key={c} className="check">
            <input type="checkbox" checked={app.consents[c]} onChange={(e) => app.setConsentFlag(c, e.target.checked)} />
            <span><strong>{CONSENT_TEXT[c].title}</strong></span>
          </label>
        ))}
      </section>

      <section className="card">
        <h3>Region for “This week’s scams”</h3>
        <label>Region <input value={s.region} onChange={(e) => app.updateSettings({ region: e.target.value.slice(0, 40) })} /></label>
        <p className="muted">Only this word or two is sent to make the weekly list.</p>
      </section>

      <section className="card">
        <h3>Text size</h3>
        <div className="row">
          <button onClick={() => app.updateSettings({ textScale: Math.max(0.85, +(s.textScale - 0.1).toFixed(2)) })} aria-label="Smaller text">A−</button>
          <button onClick={() => app.updateSettings({ textScale: Math.min(1.6, +(s.textScale + 0.1).toFixed(2)) })} aria-label="Larger text">A+</button>
          <span className="muted">{Math.round(s.textScale * 100)}%</span>
        </div>
      </section>

      <p className="muted">Cloud requests are processed by Google under the Gemini API terms. On the free tier, Google may keep them and people may review them.</p>
    </div>
  );
}
