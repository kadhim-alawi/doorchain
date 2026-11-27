/** True when the browser extension opened the app in its small window (#/check?text=...&compact=1).
 *  Read once at load, before the text is removed from the address bar. */
export const COMPACT = /[?&]compact=1\b/.test(location.hash);
