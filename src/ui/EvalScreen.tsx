import { useRef, useState } from 'react';
import { EVAL_MESSAGES, FRESH_MESSAGES } from '../eval/messages';
import { summarize, type EvalConfig, type EvalRow } from '../eval/metrics';
import { checkMessage } from '../inference/router/route';
import { useApp } from './appState';

const CONFIGS: Array<{ id: EvalConfig; label: string; note: string }> = [
  { id: 'local', label: 'On device, no brief', note: 'Nothing leaves this device.' },
  { id: 'local_brief', label: 'On device, with this week’s brief', note: 'Nothing leaves this device. Needs a saved brief.' },
  { id: 'cloud', label: 'Cloud', note: 'Sends the 30 invented messages to Google. Slow on the free tier.' },
  { id: 'local_fresh', label: 'On device, 10 fresh messages', note: 'Messages written after the prompt was frozen. Nothing leaves this device.' },
];

/** Developer page (#/eval): runs the published eval set through the real router and reports raw rows plus three numbers. */
export function EvalScreen() {
  const app = useApp();
  const [rows, setRows] = useState<EvalRow[]>([]);
  const [running, setRunning] = useState<EvalConfig | undefined>();
  const [progress, setProgress] = useState('');
  const stop = useRef(false);

  const run = async (config: EvalConfig) => {
    if (running) return;
    if (config === 'local_brief' && !app.brief) { setProgress('There is no saved brief yet. Open This week first.'); return; }
    if (config === 'cloud' && !confirm('This sends the 30 invented eval messages to Google’s Gemini. Continue?')) return;
    stop.current = false;
    setRunning(config);
    setRows((r) => r.filter((x) => x.config !== config));
    const readiness = await app.refreshReadiness();
    let timeoutsInARow = 0;
    const set = config === 'local_fresh' ? FRESH_MESSAGES : EVAL_MESSAGES;
    for (const [i, m] of set.entries()) {
      if (stop.current) break;
      if (timeoutsInARow >= 3) { setProgress('Stopped: three checks in a row timed out. Reload the page and try again.'); stop.current = true; break; }
      setProgress(`${config}: ${i + 1} of ${set.length}`);
      const base = app.ctx(readiness);
      const ctx = {
        ...base,
        // Evaluate the model itself: no deep-read routing, and consent only for the cloud run.
        config: { ...base.config, enable_deep_read: false },
        consents: { ...base.consents, cloud_check: config === 'cloud' },
        strict: config !== 'cloud',
        brief: config === 'local_brief' ? app.brief?.compactText : undefined,
      };
      const t0 = performance.now();
      const o = await checkMessage({ text: m.text }, ctx, { forceCloud: config === 'cloud' });
      const row: EvalRow = o.ok
        ? { id: m.id, label: m.label, config, result: o.value.verdict.verdict, confidence: o.value.verdict.confidence, source: o.source, ms: o.latencyMs, basic: o.value.basic, errorKind: undefined }
        : { id: m.id, label: m.label, config, result: 'error', ms: Math.round(performance.now() - t0), basic: false, errorKind: o.kind, errorMessage: o.message };
      timeoutsInARow = row.errorKind === 'timeout' ? timeoutsInARow + 1 : 0;
      setRows((r) => [...r, row]);
    }
    setRunning(undefined);
    setProgress((p) => (p.startsWith('Stopped:') ? p : stop.current ? 'Stopped.' : 'Done.'));
  };

  const json = JSON.stringify({
    app: 'doorchain-eval', at: new Date().toISOString(), note: 'Thirty messages is a small sample.',
    promptVersion: app.config.triage_prompt_version, cloudModel: app.config.cloud_model_name,
    summaries: CONFIGS.map((c) => summarize(rows, c.id)).filter((s) => s.total > 0), rows,
  }, null, 2);

  return (
    <div>
      <h2>Evaluation (developer)</h2>
      <p className="muted">30 invented messages, 15 scams and 15 legitimate. Thirty is a small sample. Numbers quoted anywhere must come from here.</p>
      {CONFIGS.map((c) => (
        <div key={c.id} className="row">
          <button onClick={() => void run(c.id)} disabled={Boolean(running)}>Run: {c.label}</button>
          <span className="muted">{c.note}</span>
        </div>
      ))}
      {running && <p><button onClick={() => { stop.current = true; }}>Stop</button></p>}
      <p role="status">{progress}</p>
      <div className="tablewrap">
        <table>
          <thead><tr><th>Config</th><th>Scams: likely / any flag</th><th>Legit: likely scam</th><th>Legit: suspicious</th><th>Legit: no red flags</th><th>Cannot tell</th><th>Unusable</th><th>Errors</th><th>Median</th></tr></thead>
          <tbody>
            {CONFIGS.map((c) => summarize(rows, c.id)).filter((s) => s.total > 0).map((s) => (
              <tr key={s.config}>
                <td>{s.config}</td><td>{s.scamsLikely} / {s.scamsCaught} of {s.scams}</td><td>{s.legitLikely} of {s.legit}</td>
                <td>{s.legitSuspicious} of {s.legit}</td><td>{s.legitNoRedFlags} of {s.legit}</td>
                <td>{s.cannotTell}</td><td>{s.unusableAnswers}</td><td>{s.errors}</td><td>{(s.medianMs / 1000).toFixed(1)} s</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.some((r) => r.result === 'error') && (
        <p className="muted">
          Errors by kind: {Object.entries(rows.filter((r) => r.result === 'error').reduce<Record<string, number>>((a, r) => ({ ...a, [r.errorKind ?? '?']: (a[r.errorKind ?? '?'] ?? 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(', ')}
        </p>
      )}
      <p><button onClick={() => void navigator.clipboard.writeText(json)} disabled={!rows.length}>Copy raw results (JSON)</button></p>
    </div>
  );
}
