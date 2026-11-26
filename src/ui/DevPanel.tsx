import { useEffect, useRef, useState } from 'react';
import { installProbe, type Fault } from '../dev/faultShim';

/** Developer-only switch (blueprint section 14, "Failure recovery"): makes calls to the AI Logic endpoint fail on purpose.
 *  Off by default. It exists only when the page is opened with ?dev=1 on the dev server, or in a build made with VITE_ENABLE_DEV_SWITCH=true. */
export const devSwitchEnabled = () =>
  (import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEV_SWITCH === 'true') && new URLSearchParams(location.search).has('dev');

export function DevPanel() {
  const probe = useRef<ReturnType<typeof installProbe> | undefined>(undefined);
  const [fault, setFault] = useState<Fault>('none');
  useEffect(() => { probe.current ??= installProbe(); }, []);
  useEffect(() => { if (probe.current) probe.current.fault = fault; }, [fault]);
  return (
    <aside className="devpanel" aria-label="Developer failure switch">
      <strong>Dev: make cloud calls fail</strong>
      <select value={fault} onChange={(e) => setFault(e.target.value as Fault)}>
        <option value="none">none</option>
        <option value="429">429 quota</option>
        <option value="503">503 outage</option>
        <option value="network">network error</option>
      </select>
    </aside>
  );
}
