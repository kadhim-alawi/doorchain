import { useEffect, useState } from 'react';
import { clearTraces, listTraces, type TraceRow } from '../data/local';
import { exportTracesJson } from '../inference/trace';

export function ReceiptsScreen() {
  const [rows, setRows] = useState<TraceRow[]>([]);
  const load = () => void listTraces().then(setRows);
  useEffect(load, []);

  const download = async () => {
    const url = URL.createObjectURL(new Blob([await exportTracesJson()], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: 'doorchain-receipts.json' });
    a.click();
    URL.revokeObjectURL(url);
  };

  const onDevice = rows.filter((r) => r.source === 'on_device').length;
  const cloud = rows.filter((r) => r.source === 'in_cloud').length;

  return (
    <div>
      <h2>Receipts</h2>
      <p className="muted">Every request this app made, in plain words: what was asked, where it was answered, and what was sent. Nothing here leaves your device.</p>
      <p><strong>{onDevice}</strong> answered on this device · <strong>{cloud}</strong> answered in the cloud · counted here, not by any analytics service.</p>
      {rows.length === 0 ? <p>No requests yet. Check a message and its receipt will appear here.</p> : (
        <div className="tablewrap">
          <table>
            <thead><tr><th>When</th><th>What</th><th>Asked</th><th>Answered</th><th>Time</th><th>Consent</th><th>Sent</th><th>Result</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.at).toLocaleTimeString()}</td>
                  <td>{r.feature}</td>
                  <td>{r.modeAsked}</td>
                  <td>{r.source}</td>
                  <td>{r.latencyMs ? `${(r.latencyMs / 1000).toFixed(1)} s` : '-'}</td>
                  <td>{r.consent}</td>
                  <td>{r.sent}</td>
                  <td>{r.outcome}{r.fallbackReason ? ` (${r.fallbackReason})` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="row">
        <button onClick={load}>Refresh</button>
        <button onClick={() => void download()} disabled={!rows.length}>Export as JSON</button>
        <button onClick={() => void clearTraces().then(load)} disabled={!rows.length}>Clear receipts</button>
      </div>
    </div>
  );
}
