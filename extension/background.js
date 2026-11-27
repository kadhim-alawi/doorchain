// Doorchain extension. It reads only the text the user selects and right-clicks, and only on that tab (activeTab).
// It shows a small card over the page, near the selection, like Google Translate. The card is the Doorchain app's compact view
// in a frame, so all checking, consent and App Check happen in the app. This file never calls a model and never sends text anywhere itself.

// Where the app lives. Use the hosted site, or http://localhost:5174 while testing against the lab project.
const APP = 'https://doorchain.web.app';
// A URL has limits; the app itself only checks up to a few thousand characters locally.
const MAX_CHARS = 6000;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'doorchain-check', title: 'Check with Doorchain', contexts: ['selection'] });
});

// Runs inside the page. Must be self-contained: it cannot see anything from this file.
function showCard(src) {
  const ID = 'doorchain-card-host';
  document.getElementById(ID)?.remove();
  // Pinned to the top right, right under the toolbar, like Chrome's translate bubble. Height follows the content up to 60% of the window.
  const W = 380, BAR = 40, MAX = Math.round(innerHeight * 0.6);
  const host = document.createElement('div');
  host.id = ID;
  host.style.cssText = `all:initial;position:fixed;z-index:2147483647;right:12px;top:6px;width:${W}px;`;
  const root = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = `
    .card{background:#131218;border:1px solid #4a4960;border-radius:16px;box-shadow:0 12px 32px rgba(0,0,0,.5);overflow:hidden;font:14px system-ui,sans-serif}
    .bar{display:flex;justify-content:space-between;align-items:center;padding:4px 6px 4px 14px;background:#0e0d12;color:#a9a7ba;border-bottom:1px solid #34334a;letter-spacing:.12em;text-transform:uppercase;font-size:12px;font-weight:600}
    .bar button{all:unset;cursor:pointer;min-width:32px;min-height:32px;text-align:center;font-size:18px;line-height:32px;border-radius:6px}
    .bar button{color:#ecebf3}
    .bar button:focus-visible{outline:3px solid #8ab4ff}
    iframe{display:block;width:100%;height:160px;border:0}`;
  const card = document.createElement('div');
  card.className = 'card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Doorchain check');
  const bar = document.createElement('div');
  bar.className = 'bar';
  const title = document.createElement('span');
  title.textContent = 'Doorchain';
  const close = document.createElement('button');
  close.textContent = '×';
  close.setAttribute('aria-label', 'Close');
  bar.append(title, close);
  const frame = document.createElement('iframe');
  frame.src = src;
  frame.title = 'Doorchain result';
  frame.allow = 'language-model'; // lets the app use Chrome\'s on-device model inside this frame
  card.append(bar, frame);
  root.append(style, card);

  const remove = () => { host.remove(); document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', onKey, true); removeEventListener('message', onMsg); };
  const outside = (e) => { if (!e.composedPath().includes(host)) remove(); };
  const onKey = (e) => { if (e.key === 'Escape') remove(); };
  // The app inside the card asks to be closed when Esc is pressed there (key presses do not cross the frame boundary).
  const onMsg = (e) => {
    if (e.source !== frame.contentWindow) return;
    if (e.data === 'doorchain-close') remove();
    else if (e.data && e.data.doorchain === 'height' && Number.isFinite(e.data.px)) frame.style.height = `${Math.max(120, Math.min(e.data.px, MAX - BAR))}px`;
  };
  addEventListener('message', onMsg);
  close.addEventListener('click', remove);
  document.addEventListener('mousedown', outside, true);
  document.addEventListener('keydown', onKey, true);
  document.documentElement.append(host);
  close.focus();
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'doorchain-check' || !info.selectionText || !tab?.id) return;
  // The text goes after the # so the browser never sends it to a web server.
  const url = `${APP}/#/check?compact=1&text=${encodeURIComponent(info.selectionText.slice(0, MAX_CHARS))}`;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [info.frameId ?? 0] }, func: showCard, args: [url] });
  } catch {
    // Pages Chrome does not let extensions touch (chrome://, the Web Store): use a small window instead.
    chrome.windows.create({ url, type: 'popup', width: 420, height: 520 });
  }
});
