import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CONFIG_DEFAULTS, type Config } from '../config/defaults';
import { firebase } from '../config/firebase';
import { loadRemoteConfig } from '../config/remote';
import {
  getConsent, getSettings, latestBrief, listQueue, saveSettings, setConsent, SETTING_DEFAULTS, updateQueue,
  type BriefRow, type Settings,
} from '../data/local';
import { deviceAvailability, type Availability } from '../diagnostics/chromeAvailability';
import { CONSENTS, type Consent } from '../inference/consent';
import { COMPACT } from './compact';
import { refreshBrief, verifyClaims, warmDevice, type Outcome, type RouteContext } from '../inference/router/route';

export interface AppState {
  settings: Settings;
  updateSettings(patch: Partial<Settings>): void;
  consents: Record<Consent, boolean>;
  setConsentFlag(c: Consent, on: boolean): void;
  readiness: Availability | 'checking';
  refreshReadiness(): Promise<Availability>;
  online: boolean;
  config: Config;
  brief?: BriefRow;
  refreshWeek(force?: boolean): Promise<Outcome<BriefRow>>;
  setupError?: string;
  ctx(readiness?: Availability): RouteContext;
  /** Bumped whenever the queue changes, so lists re-read it. */
  queueVersion: number;
  bumpQueue(): void;
  drainQueue(): Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}

const NO_CONSENTS: Record<Consent, boolean> = { cloud_check: false, deep_read: false, claims: false };

const BRIEF_PAUSE_MS = 30 * 60_000;
const briefFailedAt = (): number => {
  try { return Number(localStorage.getItem('doorchain-brief-failed-at')) || 0; } catch { return 0; }
};
const rememberBriefFailure = () => {
  try { localStorage.setItem('doorchain-brief-failed-at', String(Date.now())); } catch { /* storage blocked: retries are just not paused */ }
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(SETTING_DEFAULTS);
  const [consents, setConsents] = useState(NO_CONSENTS);
  const [readiness, setReadiness] = useState<Availability | 'checking'>('checking');
  const [online, setOnline] = useState(navigator.onLine);
  const [config, setConfig] = useState<Config>(CONFIG_DEFAULTS);
  const [brief, setBrief] = useState<BriefRow | undefined>();
  const [queueVersion, setQueueVersion] = useState(0);
  const [setupError, setSetupError] = useState<string | undefined>();

  // Latest values for callbacks that run later (event handlers, timers).
  const live = useRef({ settings, consents, readiness, online, config, brief });
  live.current = { settings, consents, readiness, online, config, brief };

  const ctx = useCallback((readinessNow?: Availability): RouteContext => {
    const l = live.current;
    return {
      config: l.config, consents: l.consents, strict: l.settings.strict, online: navigator.onLine,
      readiness: readinessNow ?? (l.readiness === 'checking' ? 'unavailable' : l.readiness), brief: l.brief?.compactText,
    };
  }, []);

  const refreshReadiness = useCallback(async () => {
    const a = await deviceAvailability();
    setReadiness(a);
    return a;
  }, []);

  const refreshWeek = useCallback(async (force = false) => {
    const l = live.current;
    // After a failed try, the automatic refresh waits 30 minutes; the Refresh button (force) always tries.
    if (!force && Date.now() - briefFailedAt() < BRIEF_PAUSE_MS) {
      return l.brief
        ? ({ ok: true, value: l.brief, source: 'unreported', mode: 'none', latencyMs: 0, promptVersion: l.brief.promptVersion, fallbackReason: 'kept the saved copy: tried recently' } as const)
        : ({ ok: false, kind: 'cloud_quota', message: 'Tried a moment ago. It will try again later.' } as const);
    }
    const r = await refreshBrief(l.settings.region, ctx(), l.brief, force);
    if (r.ok) setBrief(r.value);
    if (!r.ok || r.fallbackReason?.startsWith('kept the saved copy:')) rememberBriefFailure();
    return r;
  }, [ctx]);

  const bumpQueue = useCallback(() => setQueueVersion((v) => v + 1), []);
  const draining = useRef(false);
  const drainQueue = useCallback(async () => {
    if (!navigator.onLine || draining.current) return;
    draining.current = true;
    try {
      const rows = (await listQueue()).filter((r) => r.status === 'queued').reverse();
      for (const row of rows) {
        if (row.id === undefined) continue;
        await updateQueue(row.id, { status: 'running' });
        // The person approved this pack when they queued it, so the claims consent is already covered.
        const res = await verifyClaims(row.claims, { ...ctx(), consents: { ...live.current.consents, claims: true } });
        if (res.ok) await updateQueue(row.id, { status: 'done', resultText: res.value.text, sources: res.value.sources });
        else if (res.kind === 'cloud_offline') { await updateQueue(row.id, { status: 'queued' }); break; }
        else await updateQueue(row.id, { status: 'failed', error: res.message });
      }
    } finally {
      draining.current = false;
      setQueueVersion((v) => v + 1);
    }
  }, [ctx]);

  // First load.
  useEffect(() => {
    void (async () => {
      setSettings(await getSettings());
      // In the extension's card the browser keeps its own separate storage the person cannot reach from Settings,
      // so a saved "yes" there could never be taken back. The card asks again every time instead.
      if (!COMPACT) setConsents(Object.fromEntries(await Promise.all(CONSENTS.map(async (c) => [c, await getConsent(c)] as const))) as Record<Consent, boolean>);
      setBrief(await latestBrief());
      try { firebase(); } catch (e) { setSetupError(e instanceof Error ? e.message : String(e)); }
      setConfig(await loadRemoteConfig());
      await refreshReadiness();
      void drainQueue();
    })();
  }, [refreshReadiness, drainQueue]);

  // Keep the cached brief fresh once the person has a connection (one call per time-to-live).
  useEffect(() => {
    if (online && !setupError && !settings.strict && readiness !== 'checking') void refreshWeek();
  }, [online, setupError, settings.strict, readiness === 'checking', settings.region]);

  useEffect(() => {
    const up = () => { setOnline(true); void drainQueue(); void refreshReadiness(); };
    const down = () => setOnline(false);
    addEventListener('online', up);
    addEventListener('offline', down);
    return () => { removeEventListener('online', up); removeEventListener('offline', down); };
  }, [drainQueue, refreshReadiness]);

  // Warm the on-device model on the first click or keystroke, once per page load.
  const warmed = useRef(false);
  useEffect(() => {
    if (readiness !== 'available') return;
    const warm = () => {
      if (warmed.current) return;
      warmed.current = true;
      void warmDevice(ctx());
    };
    addEventListener('pointerdown', warm);
    addEventListener('keydown', warm);
    return () => { removeEventListener('pointerdown', warm); removeEventListener('keydown', warm); };
  }, [readiness, ctx]);

  // While the model downloads, look again every few seconds.
  useEffect(() => {
    if (readiness !== 'downloading') return;
    const t = setInterval(() => void refreshReadiness(), 5000);
    return () => clearInterval(t);
  }, [readiness, refreshReadiness]);

  useEffect(() => { document.documentElement.style.fontSize = `${18 * settings.textScale}px`; }, [settings.textScale]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((s) => { const next = { ...s, ...patch }; void saveSettings(next); return next; });
  }, []);
  const setConsentFlag = useCallback((c: Consent, on: boolean) => {
    setConsents((m) => ({ ...m, [c]: on }));
    live.current.consents = { ...live.current.consents, [c]: on };
    if (!COMPACT) void setConsent(c, on);
  }, []);

  const value = useMemo<AppState>(() => ({
    settings, updateSettings, consents, setConsentFlag, readiness, refreshReadiness, online, config, brief, refreshWeek,
    setupError, ctx, queueVersion, bumpQueue, drainQueue,
  }), [settings, updateSettings, consents, setConsentFlag, readiness, refreshReadiness, online, config, brief, refreshWeek, setupError, ctx, queueVersion, bumpQueue, drainQueue]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
