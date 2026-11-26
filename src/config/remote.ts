import { fetchAndActivate, getAll, getRemoteConfig } from 'firebase/remote-config';
import { firebase } from './firebase';
import { CONFIG_DEFAULTS, type Config } from './defaults';

let current: Config = { ...CONFIG_DEFAULTS };

export const config = (): Config => current;

/** Merges fetched values over the bundled defaults, coercing each to its default's type. Pure, so it is testable. */
export function mergeRemote(raw: Record<string, string>): Config {
  const out: Record<string, string | number | boolean> = { ...CONFIG_DEFAULTS };
  for (const [key, def] of Object.entries(CONFIG_DEFAULTS)) {
    const v = raw[key];
    if (v === undefined || v === '') continue;
    if (typeof def === 'number') {
      const n = Number(v);
      if (Number.isFinite(n)) out[key] = n;
    } else if (typeof def === 'boolean') out[key] = v === 'true';
    else out[key] = v;
  }
  return out as Config;
}

/** Best effort: a failed or offline fetch leaves the defaults in place. */
export async function loadRemoteConfig(): Promise<Config> {
  try {
    const rc = getRemoteConfig(firebase().app);
    rc.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 0 : 3_600_000;
    rc.defaultConfig = Object.fromEntries(Object.entries(CONFIG_DEFAULTS).map(([k, v]) => [k, String(v)]));
    await fetchAndActivate(rc);
    const raw: Record<string, string> = {};
    for (const [k, v] of Object.entries(getAll(rc))) raw[k] = v.asString();
    current = mergeRemote(raw);
  } catch {
    /* offline or not configured: keep defaults */
  }
  return current;
}
