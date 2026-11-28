/** True when the browser extension opened the app in its small window (#/check?text=...&compact=1).
 *  Read once at load, before the text is removed from the address bar. */
export const COMPACT = /[?&]compact=1\b/.test(location.hash);

/** True when the address asks for the check to start by itself: the small card always does, and so does its
 *  "Open full result" link (#/check?text=...&run=1), so the full page opens on a result and not an empty screen. */
export const AUTORUN = COMPACT || /[?&]run=1\b/.test(location.hash);
