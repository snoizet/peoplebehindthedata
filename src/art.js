// Inline SVG icons and the home-page illustration. Everything is drawn in code:
// no external images, so the strict CSP ('self' only) still holds.

const svg = (body, vb = '0 0 24 24') => `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICON = {
  assess: svg('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="m9 13 2 2 4-4"/>'),
  breach: svg('<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.1 7.5 9.5 4.3-1.4 7.5-4.9 7.5-9.5V6z"/><path d="M12 8v5"/><path d="M12 16.5v.01"/>'),
  laws: svg('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17"/><path d="M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5s1.1-6.1 3.5-8.5z"/>'),
  guides: svg('<path d="M3.5 5.5c3-1 6-1 8.5 1 2.5-2 5.5-2 8.5-1v13c-3-1-6-1-8.5 1-2.5-2-5.5-2-8.5-1z"/><path d="M12 6.5v13"/>'),
  document: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>'),
  measure: svg('<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-5"/><path d="M12 18h.01"/>'),
  fix: svg('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/>'),
  account: svg('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5"/><path d="m4 4 16 16"/>'),
  browser: svg('<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M3 9h18"/><rect x="9.5" y="12.5" width="5" height="4" rx="1"/><path d="M10.5 12.5v-1a1.5 1.5 0 0 1 3 0v1"/>'),
  free: svg('<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18v-3H3z"/><path d="M12 6v14"/><path d="M12 6c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1"/>'),
  scale: svg('<path d="M12 4v16M7 20h10"/><path d="M5 7h14"/><path d="m5 7-2.5 6a2.5 2.5 0 0 0 5 0z"/><path d="m19 7-2.5 6a2.5 2.5 0 0 0 5 0z"/>'),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
};

// Hero illustration: a stylised assessment (score, gaps, data flows). Decorative only.
export function heroArt() {
  const ring = 2 * Math.PI * 34;
  return `<div class="hero-art" aria-hidden="true">
    <div class="art-card art-score">
      <div class="art-k">compliance score</div>
      <div class="art-row">
        <svg viewBox="0 0 80 80" class="art-ring"><circle cx="40" cy="40" r="34" stroke-width="9" class="trk"/><circle cx="40" cy="40" r="34" stroke-width="9" class="val" stroke-dasharray="${(ring * 0.68).toFixed(1)} ${ring.toFixed(1)}" transform="rotate(-90 40 40)"/><text x="40" y="46" text-anchor="middle">68</text></svg>
        <div class="art-bars"><span><i class="h" style="width:30%"></i>High</span><span><i class="m" style="width:55%"></i>Medium</span><span><i class="l" style="width:80%"></i>Low</span></div>
      </div>
    </div>
    <div class="art-card art-gaps">
      <div class="art-k">gaps · action plan</div>
      <div class="art-gap"><b class="h">High</b>Transfer safeguard missing<em>SCC + TIA</em></div>
      <div class="art-gap"><b class="m">Med</b>No deletion job<em>retention</em></div>
      <div class="art-gap done"><b class="ok">Done</b>Privacy notice updated<em>Art. 13</em></div>
    </div>
    <div class="art-card art-flow">
      <div class="art-k">data flows</div>
      <svg viewBox="0 0 220 110">
        <path d="M40 70 C 80 10, 140 10, 180 40" class="arc a1"/>
        <path d="M40 70 C 90 110, 130 110, 170 88" class="arc a2"/>
        <path d="M40 70 C 70 40, 90 40, 110 30" class="arc a3"/>
        <circle cx="40" cy="70" r="7" class="nd n0"/><circle cx="180" cy="40" r="6" class="nd n1"/><circle cx="170" cy="88" r="6" class="nd n2"/><circle cx="110" cy="30" r="6" class="nd n3"/>
        <text x="40" y="95" text-anchor="middle">EU</text><text x="196" y="36">US</text><text x="182" y="100">SG</text><text x="110" y="18" text-anchor="middle">UK</text>
      </svg>
    </div>
  </div>`;
}

// Decorative globe for the law library heading.
export const GLOBE = `<svg class="globe" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><ellipse cx="60" cy="60" rx="22" ry="52"/><ellipse cx="60" cy="60" rx="42" ry="52"/><path d="M8 60h104M14 36h92M14 84h92"/><circle cx="44" cy="40" r="4" class="pt"/><circle cx="82" cy="52" r="4" class="pt"/><circle cx="70" cy="86" r="4" class="pt"/><circle cx="30" cy="70" r="4" class="pt"/><circle cx="96" cy="76" r="4" class="pt"/></svg>`;

// Editorial ink illustration: a city at night, one window lit, data leaving.
// Used on the breach assistant and the breach guide. Captions are real text (readable, translatable).
export function nightScene({ captions = true } = {}) {
  const lit = [[74, 216], [96, 246], [208, 190], [226, 236], [348, 162], [380, 200], [484, 210], [694, 182], [640, 236], [560, 284], [150, 290], [270, 250]];
  return `<figure class="scene" aria-hidden="true">
    <svg viewBox="0 0 800 430" preserveAspectRatio="xMidYMax slice">
      <defs>
        <pattern id="ns-dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.1" fill="#e9e2cc" opacity=".16"/></pattern>
        <pattern id="ns-rain" width="14" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(14)"><path d="M7 0v13" stroke="#e9e2cc" stroke-width="1" opacity=".16"/></pattern>
        <linearGradient id="ns-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d1820"/><stop offset="1" stop-color="#1b2a33"/></linearGradient>
        <radialGradient id="ns-glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff8a70" stop-opacity=".55"/><stop offset="1" stop-color="#ff8a70" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="800" height="430" fill="url(#ns-sky)"/>
      <rect width="800" height="250" fill="url(#ns-dots)"/>
      <circle cx="660" cy="86" r="38" fill="#e9e2cc" opacity=".9"/><circle cx="676" cy="78" r="36" fill="#0f1b23"/>
      <g fill="#070d11">
        <rect x="0" y="250" width="70" height="180"/><rect x="60" y="200" width="60" height="230"/><rect x="120" y="270" width="80" height="160"/>
        <rect x="195" y="170" width="54" height="260"/><rect x="250" y="230" width="90" height="200"/><rect x="335" y="140" width="66" height="290"/>
        <rect x="400" y="250" width="70" height="180"/><rect x="470" y="190" width="58" height="240"/><rect x="525" y="260" width="100" height="170"/>
        <rect x="620" y="210" width="60" height="220"/><rect x="680" y="160" width="50" height="270"/><rect x="730" y="240" width="70" height="190"/>
      </g>
      <path d="M368 140v-38M374 104h-12" stroke="#070d11" stroke-width="4"/>
      <g fill="#e9e2cc" opacity=".35">${lit.map(([x, y]) => `<rect x="${x}" y="${y}" width="7" height="9"/>`).join('')}</g>
      <circle cx="437" cy="302" r="70" fill="url(#ns-glow)"/>
      <rect x="424" y="290" width="26" height="30" fill="#ff8a70"/>
      <path d="M437 290v30M424 305h26" stroke="#070d11" stroke-width="2"/>
      <g fill="none" stroke="#ff8a70" stroke-width="2.2" stroke-dasharray="7 7" class="ns-flow">
        <path d="M450 300 C 540 250, 640 230, 800 214"/>
        <path d="M450 310 C 560 300, 660 320, 800 336"/>
      </g>
      <rect width="800" height="430" fill="url(#ns-rain)"/>
    </svg>
    ${captions ? `<figcaption><span>03:12 a.m.</span><span>The SOC calls. Data is leaving the building.</span><span class="q">Do we have to tell the regulator? By when?</span></figcaption>` : ''}
  </figure>`;
}

// Emblem: an eye, watching the watchers. Ink and one accent.
export const EYE = `<svg class="eye" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#0b2a24"/><path d="M9 33c7-11 16-16 23-16s16 5 23 16c-7 10-16 14-23 14S16 43 9 33z" fill="#f3ead3" stroke="#0b2a24" stroke-width="2"/><circle cx="32" cy="33" r="9" fill="#7fe0bd" stroke="#0b2a24" stroke-width="2.5"/><circle cx="32" cy="33" r="3.6" fill="#0b2a24"/><path d="M10 29c7-9 15-13 22-13s15 4 22 13" fill="none" stroke="#0b2a24" stroke-width="4" stroke-linecap="round"/></svg>`;
