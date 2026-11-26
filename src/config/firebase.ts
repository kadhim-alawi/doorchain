import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  CustomProvider,
  getToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';

export type AppCheckMode = 'debug' | 'recaptcha-enterprise';
interface Started { app: FirebaseApp; appCheck: AppCheck; mode: AppCheckMode }

let started: Started | undefined;
let failure: Error | undefined;

/**
 * The only way to get the FirebaseApp. App Check is initialised here, so no AI Logic call can
 * happen before it: the router gets its app from this function.
 */
export function firebase(): Started {
  if (failure) throw failure;
  if (started) return started;
  try {
    return (started = start());
  } catch (e) {
    failure = e instanceof Error ? e : new Error(String(e));
    throw failure;
  }
}

function start(): Started {
  const env = import.meta.env;
  const missing = (['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_APP_ID'] as const).filter((k) => !env[k]);
  if (missing.length) throw new Error(`Missing ${missing.join(', ')}. Copy .env.example to .env.local and fill it in (docs/SPIKES.md).`);

  const debug = env.DEV && env.VITE_APPCHECK_DEBUG === 'true';
  const siteKey = env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
  let provider: CustomProvider | ReCaptchaEnterpriseProvider;
  if (debug) {
    // Must be set before initializeAppCheck(). `true` prints a token to register in the console;
    // a string reuses a token kept in .env.local. Dev server only: production builds drop this branch.
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = env.VITE_APPCHECK_DEBUG_TOKEN || true;
    // In debug mode the SDK exchanges the debug token and never calls the provider.
    provider = new CustomProvider({ getToken: () => Promise.reject(new Error('unused: debug mode exchanges the debug token')) });
  } else if (siteKey) {
    provider = new ReCaptchaEnterpriseProvider(siteKey);
  } else {
    throw new Error('App Check: set VITE_APPCHECK_DEBUG=true (dev server only) or VITE_RECAPTCHA_ENTERPRISE_SITE_KEY.');
  }

  const app = initializeApp({ apiKey: env.VITE_FIREBASE_API_KEY, projectId: env.VITE_FIREBASE_PROJECT_ID, appId: env.VITE_FIREBASE_APP_ID });
  const appCheck = initializeAppCheck(app, { provider, isTokenAutoRefreshEnabled: true });
  return { app, appCheck, mode: debug ? 'debug' : 'recaptcha-enterprise' };
}

export interface TokenProbe { ok: boolean; expiresInSec?: number; error?: string }

/** Asks App Check for its current token and reports only whether it exists and when it expires. Never returns the token. */
export async function appCheckTokenProbe(): Promise<TokenProbe> {
  try {
    const { token } = await getToken(firebase().appCheck, false);
    return { ok: token.length > 0, expiresInSec: secondsLeft(token) };
  } catch (e) {
    return { ok: false, error: (e instanceof Error ? e.message : String(e)).slice(0, 200) };
  }
}

function secondsLeft(jwt: string): number | undefined {
  try {
    const payload = (jwt.split('.')[1] ?? '').replace(/-/g, '+').replace(/_/g, '/');
    const exp = (JSON.parse(atob(payload)) as { exp?: unknown }).exp;
    return typeof exp === 'number' ? Math.round(exp - Date.now() / 1000) : undefined;
  } catch {
    return undefined;
  }
}
