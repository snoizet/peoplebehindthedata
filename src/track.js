// Anonymous audience statistics, sent to the self-hosted Plausible instance through the site's own
// domain (Caddy forwards POST /api/event to Plausible). No cookie, nothing stored on the device
// except the opt-out flag, and never any assessment content or identifier.
import { CONFIG } from './config.js';

const ENDPOINT = '/api/event';
const OPT_OUT_KEY = 'dpra.notrack';

export function isOptedOut() {
  try { if (localStorage.getItem(OPT_OUT_KEY) === '1') return true; } catch { /* ignore */ }
  return navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
}

export function setOptOut(on) {
  try { if (on) localStorage.setItem(OPT_OUT_KEY, '1'); else localStorage.removeItem(OPT_OUT_KEY); } catch { /* ignore */ }
}

// `path` is a virtual path such as "/assessment/report": hash routes and assessment ids are never sent.
export function track(name, path) {
  if (!CONFIG.analytics || isOptedOut()) return;
  const body = JSON.stringify({
    name,
    url: location.origin + path,
    domain: location.hostname,
    referrer: document.referrer || null,
  });
  try {
    fetch(ENDPOINT, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
  } catch { /* ignore */ }
}

let lastPath = null;
export function pageview(path) {
  if (path === lastPath) return;
  lastPath = path;
  track('pageview', path);
}
