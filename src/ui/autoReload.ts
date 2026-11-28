/** When a new version of the app is installed in the background, reload once so a returning visitor is not left on the old one.
 *  Never while it could cost the person something: text in the box, a result on screen, or the extension's small card. */
export function shouldReload(s: { hadController: boolean; boxHasText: boolean; resultShown: boolean; compact: boolean }): boolean {
  return s.hadController && !s.boxHasText && !s.resultShown && !s.compact;
}

export function reloadOnUpdate(compact: boolean): void {
  if (!('serviceWorker' in navigator)) return;
  // A controller at start means this page is running the old version. With none, this is the first visit and the new worker just took over.
  const hadController = !!navigator.serviceWorker.controller;
  let done = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (done) return;
    const box = document.getElementById('msg') as HTMLTextAreaElement | null;
    const go = shouldReload({ hadController, boxHasText: !!box?.value.trim(), resultShown: !!document.querySelector('.verdict'), compact });
    if (!go) return; // not now: the new version simply loads on the next visit
    done = true;
    location.reload();
  });
}
