/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  /** "true" prints an App Check debug token in the console. Honoured by `vite dev` only. */
  readonly VITE_ENABLE_DEV_SWITCH?: string;
  readonly VITE_APPCHECK_DEBUG?: string;
  /** Optional stable debug token from .env.local (never commit it). Honoured by `vite dev` only. */
  readonly VITE_APPCHECK_DEBUG_TOKEN?: string;
  /** Hosted builds: reCAPTCHA Enterprise site key. */
  readonly VITE_RECAPTCHA_ENTERPRISE_SITE_KEY?: string;
}

// Read by the App Check SDK at initializeAppCheck() time.
declare var FIREBASE_APPCHECK_DEBUG_TOKEN: boolean | string | undefined;
