import { CONFIG } from './config.js';
import { STEPS } from './questions.js';
import { COUNTRIES, countryName } from './data/countries.js';
import { JURISDICTIONS, COUNTRY_TO_JUR, JUR_BY_ID, VERIFIED_ON } from './data/jurisdictions.js';
import { evaluate, transferFlows, evaluateFlow, flowOptions, riskLevel, defaultRisk, IMPACT, LIKELIHOOD } from './engine.js';
import { renderReport } from './report.js';
import { exampleAssessment } from './example.js';
import { LEGAL_PAGES } from './legal.js';
import { track, pageview, isOptedOut, setOptOut } from './track.js';
import { lawUrl, GUIDES, guideUrl, siteFooter } from './data/pages.js';
import { ICON, heroArt, GLOBE, nightScene, EYE } from './art.js';
import { triage, KINDS, CAUSES, EXFIL, CATS, VOLUMES, MITIGATIONS, ROLES, RISKS, POSITION } from './breach.js';

// ─────────────────────────── Utilities ───────────────────────────
const $app = document.getElementById('app');
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const get = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const set = (o, path, v) => {
  const ks = path.split('.');
  let cur = o;
  ks.slice(0, -1).forEach((k) => { cur = cur[k] ??= {}; });
  cur[ks.at(-1)] = v;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const WORDMARK = '<span>The People</span> <span class="sl">Behind</span> <span>the Data</span>';
const pad2 = (n) => String(n).padStart(2, '0');

// ─────────────────────────── Storage ───────────────────────────
const KEY = 'dpra.assessments.v1';
const store = {
  all() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } },
  put(a) { try { const all = store.all(); all[a.meta.id] = a; localStorage.setItem(KEY, JSON.stringify(all)); return true; } catch { return false; } },
  remove(id) { try { const all = store.all(); delete all[id]; localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* ignore */ } },
};

function newAssessment(seed = {}) {
  const now = new Date().toISOString();
  return { meta: { id: uid(), createdAt: now, updatedAt: now, version: 1 }, project: {}, data: {}, geo: {}, privacy: {}, transfers: {}, risks: {}, ...seed };
}

// ─────────────────────────── App state ───────────────────────────
let A = null; // current assessment
let route = { view: 'home', step: 'project', tab: 'overview' };
let ui = { cq: {}, filter: 'All', modal: null, savedAt: null };
let saveTimer = null;

function save() {
  if (route.view === 'breach') { saveB(); return; }
  if (!A) return;
  A.meta.updatedAt = new Date().toISOString();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { if (store.put(A)) { ui.savedAt = new Date(); const el = document.querySelector('.saved'); if (el) el.textContent = 'saved locally'; } }, 300);
}

function go(r) {
  route = { ...route, ...r };
  const h = route.view === 'home' ? '#/' : route.view === 'breach' ? '#/breach' : route.view === 'step' ? `#/a/${A.meta.id}/${route.step}` : `#/a/${A.meta.id}/${route.view}`;
  if (location.hash !== h) history.pushState(null, '', h);
  render();
  window.scrollTo(0, 0);
}

function fromHash() {
  const lp = location.hash.match(/^#\/(legal|privacy|terms|about)$/);
  if (lp) { route = { ...route, view: 'page', page: lp[1] }; return; }
  if (location.hash === '#/breach') { route = { ...route, view: 'breach' }; return; }
  if (location.hash === '#/example') {
    A = newAssessment(exampleAssessment()); store.put(A); track('Example opened', '/');
    route = { ...route, view: 'step', step: 'results', tab: 'overview' };
    history.replaceState(null, '', `#/a/${A.meta.id}/results`); return;
  }
  const m = location.hash.match(/^#\/a\/([^/]+)\/?([^/]*)/);
  if (m) {
    const a = store.all()[m[1]];
    if (a) {
      A = a;
      const p = m[2] || 'project';
      if (p === 'report') route = { ...route, view: 'report' };
      else route = { ...route, view: 'step', step: STEPS.find((s) => s.id === p) ? p : 'project' };
      return;
    }
  }
  route = { ...route, view: 'home' };
}

// ─────────────────────────── Visibility / progress ───────────────────────────
const visible = (x) => !x.showIf || x.showIf(A);
const stepsVisible = () => STEPS.filter(visible);
function stepProgress(step) {
  if (step.dynamic === 'transfers') {
    const flows = transferFlows(A).filter((f) => f.from.transfer && !(f.from.transfer.adequate || []).includes(f.to));
    if (!flows.length) return { done: 1, total: 1 };
    return { done: flows.filter((f) => (A.transfers?.[f.key]?.mechanisms || []).length).length, total: flows.length };
  }
  if (step.dynamic) return null;
  let done = 0; let total = 0;
  for (const sec of step.sections.filter((x) => visible(x) && !x.optional)) for (const f of sec.fields.filter(visible)) {
    total++;
    const v = get(A, f.key);
    if (Array.isArray(v) ? v.length || f.type === 'chips' && v : v) done++;
  }
  return { done, total };
}

// ─────────────────────────── Render root ───────────────────────────
function virtualPath() {
  if (route.view === 'page') return `/${route.page}`;
  if (route.view === 'breach') return '/breach';
  if (route.view === 'home' || !A) return '/';
  return route.view === 'report' ? '/assessment/report' : `/assessment/${route.step}`;
}

function render() {
  renderView();
  pageview(virtualPath());
}

function renderView() {
  if (route.view === 'page') {
    const pg = LEGAL_PAGES[route.page];
    document.title = `${pg.title} — ${CONFIG.appName}`;
    $app.innerHTML = topbar() + `<main class="legal" style="margin:0 auto"><h1>${esc(pg.title)}</h1>${pg.html(esc)}</main>${footer()}`;
    return;
  }
  document.title = `${CONFIG.appName} — Free privacy risk assessment and breach notification`;
  if (route.view === 'breach') { document.title = `Data breach notification assistant — ${CONFIG.appName}`; $app.innerHTML = topbar() + breachView() + footer(); return; }
  if (route.view === 'home' || !A) { $app.innerHTML = topbar() + home(); return; }
  const steps = stepsVisible();
  const side = `<aside class="sidebar"><div class="side-label">assessment / ${steps.length} steps</div><ol class="steps">${steps.map((s, i) => {
    const p = stepProgress(s);
    const done = p && p.total && p.done === p.total;
    return `<li class="${done ? 'done' : ''}"><button class="${route.view === 'step' && route.step === s.id ? 'active' : ''}" data-action="step" data-step="${s.id}"><span class="num">${done ? '✓' : pad2(i + 1)}</span>${esc(s.title)}${p ? `<span class="prog">${p.done}/${p.total}</span>` : ''}</button></li>`;
  }).join('')}</ol>
  <div class="side-foot">Stored in this browser only. Export a copy to keep or share it.<div style="margin-top:8px"><a href="#/privacy">Privacy</a> · <a href="#/terms">Terms</a> · <a href="#/legal">Legal notice</a></div></div></aside>`;
  const body = route.view === 'report' ? reportView() : stepView(steps);
  $app.innerHTML = topbar() + `<div class="layout">${route.view === 'report' ? '' : side}<main ${route.view === 'report' ? 'style="max-width:none"' : ''}>${body}</main></div>${modal()}`;
  if (route.view === 'report') $app.querySelector('.layout').style.display = 'block';
}

function topbar() {
  const inA = A && !['home', 'page', 'breach'].includes(route.view);
  const cur = (v) => (route.view === v || (v === 'home' && route.view === 'home') ? ' aria-current="page"' : '');
  return `<header class="topbar">
    <button class="brand" data-action="home" aria-label="${esc(CONFIG.appName)} home">${WORDMARK}</button>
    ${inA ? `<div class="title">${esc(A.project?.name || 'Untitled system')}</div>` : `<nav class="mainnav" aria-label="Main">
      <button data-action="home"${cur('home')}>Assess a system</button>
      <a href="#/breach"${cur('breach')}>Breach assistant</a>
      <a href="/laws/">Laws</a>
      <a href="/guides/">Guides</a>
      <a href="#/about"${route.view === 'page' && route.page === 'about' ? ' aria-current="page"' : ''}>About</a>
    </nav>`}
    <div class="actions">
      ${inA ? `<span class="saved">${ui.savedAt ? 'saved locally' : ''}</span>
      <button class="btn sm hide-sm" data-action="export-json" title="Download your answers as a JSON file">Export</button>
      <button class="btn sm primary" data-action="report">Report${CONFIG.premiumGate ? ' <span class="badge-premium">PRO</span>' : ''}</button>` : `<button class="btn sm hide-sm" data-action="import" title="Open an assessment you exported earlier (.dpra.json file)">Open a saved assessment</button>`}
      <button class="btn sm ghost" data-action="theme" title="Switch light / dark" aria-label="Switch light or dark theme">◐</button>
    </div>
  </header>`;
}

// ─────────────────────────── Breach notification assistant ───────────────────────────
const BKEY = 'dpra.breach.v1';
let B = (() => { try { return JSON.parse(localStorage.getItem(BKEY)) || {}; } catch { return {}; } })();
const saveB = () => { try { localStorage.setItem(BKEY, JSON.stringify(B)); } catch { /* ignore */ } };
const T = () => (route.view === 'breach' ? B : A);
const fmtDue = (d) => (d ? `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : '');
function left(d) {
  if (!d) return '';
  const h = Math.round((d.getTime() - Date.now()) / 3600e3);
  return h < 0 ? `<span class="pill sev-High">overdue by ${-h} h</span>` : `<span class="pill ${h <= 24 ? 'sev-High' : 'sev-Medium'}">${h} h left</span>`;
}
const MUST = { true: ['Yes', 'sev-High'], false: ['No', 'st-ok'], voluntary: ['Recommended', 'sev-Low'], check: ['Check', 'sev-Medium'] };
const mustPill = (x) => { const [l, c] = MUST[String(x.must)]; return `<span class="pill ${c}">${l}</span>`; };

function bField(label, key, type, options, help) {
  const v = B[key];
  let input;
  if (type === 'chips') input = `<div class="chips">${options.map((o) => `<button type="button" class="chip ${(v || []).includes(o) ? 'on' : ''}" aria-pressed="${(v || []).includes(o)}" data-action="toggle" data-key="${key}" data-value="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
  else if (type === 'radio') input = `<div class="seg" role="radiogroup" aria-label="${esc(label)}">${options.map((o) => `<button type="button" role="radio" aria-checked="${o === v}" class="${o === v ? 'on' : ''}" data-action="set" data-key="${key}" data-value="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
  else if (type === 'select') input = `<select data-key="${key}" aria-label="${esc(label)}"><option value="">— Select —</option>${options.map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  else if (type === 'countries') input = countryPicker(key, v || []);
  else input = `<input type="${type}" data-key="${key}" value="${esc(v || '')}" aria-label="${esc(label)}">`;
  return `<div class="field full"><div class="label">${esc(label)}</div>${input}${help ? `<div class="help">${esc(help)}</div>` : ''}</div>`;
}

function draft(t) {
  const reg = t.rows.filter((x) => x.reg.must === true);
  const cats = (B.cats || []).map((c) => c.split(' (')[0]).join(', ') || '[categories]';
  return `PERSONAL DATA BREACH NOTIFICATION — DRAFT
To: ${reg.map((x) => x.j.authority.split(/[;(]/)[0].trim()).join(' / ') || '[supervisory authority]'}

1. Controller: [name, address]. Contact: [DPO name, e-mail, phone].
2. Date and time the breach was discovered: ${B.aware ? B.aware.replace('T', ' ') : '[date, time]'}. Date of the breach (if known): [date].
3. Nature of the breach: ${(t.risk.kinds || []).join('; ')}. Cause: ${B.cause || '[cause]'}.
4. Categories of personal data concerned: ${cats}.
5. Approximate number of people concerned: ${B.volume || '[number]'}. Countries: ${(B.people || []).map(countryName).join(', ') || '[countries]'}.
6. Likely consequences for the people concerned: [identity theft, fraud, phishing, discrimination, loss of control over their data…].
7. Measures taken or proposed: containment [isolation, password resets, revocation of tokens], investigation [forensics], mitigation for individuals [information, monitoring], prevention of recurrence.
8. Information to individuals: ${t.indCount ? 'individuals are being informed on [date] by [e-mail / letter].' : 'not required at this stage because [reason].'}
9. This notification is ${'[initial / complementary / final]'}; further information will be provided as the investigation progresses.`;
}

function breachView() {
  const t = triage(B);
  const r = t.risk;
  const ready = (B.people || []).length > 0;
  const started = (B.kinds || []).length || B.cause || B.exfil || (B.cats || []).length || B.volume || (B.mitig || []).length;
  const summary = !ready ? '<p class="muted">Select the countries where the affected people live to see the obligations.</p>'
    : t.processor ? `<div class="notice"><b>You are a processor.</b> Notify the controller (your client) without undue delay after becoming aware of the breach (GDPR Art. 33(2) and equivalents), with the information below. The controller decides on the notifications to regulators and individuals.</div>`
    : `<div class="band-in bsum">
        <div><div class="v">${t.regCount}</div><div class="l">regulator notification(s) required</div></div>
        <div><div class="v">${t.indCount}</div><div class="l">law(s) requiring you to inform individuals</div></div>
        <div><div class="v mono">${t.first ? fmtDue(t.first) : '—'}</div><div class="l">${t.first ? 'first deadline (your local time)' : 'enter the time of awareness for deadlines'}</div></div>
      </div>`;
  const rows = ready && !t.processor ? `<div class="tbl-wrap"><table class="btable"><thead><tr><th>Law</th><th>Notify the regulator?</th><th>Inform individuals?</th></tr></thead><tbody>
    ${t.rows.map((x) => `<tr class="avoid"><td><b>${esc(x.j.lawShort)}</b><div class="small muted">${esc(x.j.short)}</div><div class="small"><a href="${lawUrl(x.j.id)}">law summary</a></div></td>
      <td>${mustPill(x.reg)} ${x.reg.must === true && x.reg.due ? left(x.reg.due) : ''}<div class="small">${esc(x.reg.when || '')}</div>${x.reg.due && x.reg.must === true ? `<div class="small mono">due ${fmtDue(x.reg.due)}</div>` : ''}<div class="small muted">Why: ${esc(x.reg.why)}</div>${x.reg.must !== false ? `<div class="small"><b>To:</b> ${esc(x.j.authority)}. ${esc(x.how)}</div>` : ''}<div class="small muted mono">${esc(x.j.breachShort.ref)}</div></td>
      <td>${mustPill(x.ind)} ${x.ind.must === true && x.ind.due ? left(x.ind.due) : ''}<div class="small">${esc(x.ind.when || '')}</div><div class="small muted">Why: ${esc(x.ind.why)}</div></td></tr>`).join('')}
    </tbody></table></div>
    ${t.uncovered.length ? `<p class="small">Not covered by this tool, check locally: ${esc(t.uncovered.map(countryName).join(', '))}.</p>` : ''}` : '';
  return `<main class="breach">
    <div class="bhead"><div>
    <div class="eyebrow">→ incident response · personal data breach</div>
    <h1>Do you have to notify this data breach?</h1>
    <p class="lead">Not every incident has to be notified, and notifying by reflex has costs too. Answer a few questions: the assistant weighs the factors for and against, applies each law's actual threshold, and tells you who must be notified, by when and how, with a reasoning you can defend. <b>Nothing is sent anywhere</b>: answers stay in your browser.</p>
    </div>${nightScene()}</div>
    <div class="bgrid">
      <section class="bform">
        <div class="card"><h3>1. The incident</h3>
          ${bField('Your role for this data', 'role', 'radio', ROLES)}
          ${bField('When did you become aware of the breach?', 'aware', 'datetime-local', null, 'Deadlines run from the moment you have a reasonable degree of certainty that personal data is affected, not from the end of the investigation.')}
          ${bField('What happened to the data?', 'kinds', 'chips', KINDS)}
          ${bField('Cause', 'cause', 'radio', CAUSES)}
          ${bField('Did data leave your systems (exfiltration)?', 'exfil', 'radio', EXFIL)}
        </div>
        <div class="card"><h3>2. People and data</h3>
          ${bField('Where do the affected people live?', 'people', 'countries')}
          ${bField('Where is your organisation established?', 'est', 'countries')}
          ${bField('Categories of data affected', 'cats', 'chips', CATS)}
          ${bField('Number of people affected (best estimate)', 'volume', 'select', VOLUMES)}
          ${bField('Mitigating factors (only if true and documented)', 'mitig', 'chips', MITIGATIONS)}
        </div>
        <button class="btn sm ghost danger" data-action="b-clear">Clear answers</button>
      </section>
      <section class="bout">
        <div class="card"><h3>3. Risk to individuals</h3>
          ${started || B.riskOverride ? `
          <p><span class="pill ${['st-ok', 'sev-Medium', 'sev-High'][r.level]}">${esc(RISKS[r.level])}</span>${B.riskOverride ? ' <span class="small muted">(your assessment)</span>' : ' <span class="small muted">(suggested)</span>'}</p>
          <div class="weigh"><div><div class="wh">For notifying</div>${r.pro.length ? `<ul>${r.pro.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="small muted">No aggravating factor declared.</p>'}</div><div><div class="wh">Against notifying</div>${r.con.length ? `<ul>${r.con.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="small muted">No mitigating factor declared.</p>'}</div></div>
          <p class="small position"><b>Defensible position:</b> ${esc(POSITION[r.level])}</p>
          ` : '<p class="muted small">Answer questions 1 and 2 to see the factors for and against notification.</p>'}
          ${bField('Your assessment prevails: adjust if you know better', 'riskOverride', 'radio', RISKS, 'Consider the likely consequences for people: identity theft, fraud, discrimination, distress, loss of control over their data. Document your reasoning in the breach register.')}
        </div>
        <div class="card"><h3>4. Who to notify, and by when</h3>${summary}${rows}</div>
        ${ready ? `<div class="card"><h3>5. How: content of the notification</h3>
          <p class="small">Regulators expect the same core information (GDPR Art. 33(3) and equivalents). If you do not have everything yet, notify within the deadline and complete later.</p>
          <textarea class="draft" readonly rows="16" aria-label="Draft notification">${esc(draft(t))}</textarea>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn sm" data-action="b-copy">Copy draft</button><button class="btn sm" data-action="print">Print decision record</button></div>
        </div>` : ''}
        <div class="card"><h3>Right now, whatever the outcome</h3><ul class="small">
          <li>Contain: isolate affected systems, reset credentials, revoke tokens and API keys, block the attacker's access.</li>
          <li>Preserve evidence: logs, images of affected machines, attacker messages. Do not wipe before forensics.</li>
          <li>Record the breach in your breach register, even if you do not notify (GDPR Art. 33(5)).</li>
          <li>Cyber incident regimes may apply in parallel: NIS2 (early warning to the CSIRT within 24 hours for essential and important entities), DORA for the financial sector, sector regulators. Inform your insurer and consider filing a police complaint.</li>
          <li>If a processor or supplier caused the breach, get their written account and timeline.</li>
        </ul></div>
        <p class="small muted">General information to support your decision, based on the provisions cited and verified on ${VERIFIED_ON}. Check edge cases with your DPO or counsel. <a href="/guides/data-breach-notification/">Breach notification deadlines by country</a>.</p>
      </section>
    </div>
  </main>`;
}

// ─────────────────────────── Home ───────────────────────────
function progressOf(a) {
  const prev = A; A = a;
  try {
    const qs = stepsVisible().filter((st) => !st.dynamic).map(stepProgress).filter(Boolean);
    return Math.round((100 * qs.reduce((n, p) => n + p.done, 0)) / Math.max(1, qs.reduce((n, p) => n + p.total, 0)));
  } finally { A = prev; }
}
const isEmpty = (a) => !a.project?.name && !a.project?.organisation && !a.data?.personal;

const REGION = { EU: 'eu', UK: 'eu', CH: 'eu', TR: 'eu', US: 'am', CA: 'am', MX: 'am', BR: 'am', AE: 'me', SA: 'me', ZA: 'me', NG: 'me' };
function home() {
  const all = Object.values(store.all()).sort((a, b) => b.meta.updatedAt.localeCompare(a.meta.updatedAt));
  const list = all.filter((a) => !isEmpty(a));
  const empties = all.length - list.length;
  const shown = ui.showAll ? list : list.slice(0, 3);
  const resume = list.length || empties
    ? `<section class="resume" aria-label="Your assessments"><div class="resume-in">
        <div class="resume-h"><b>Continue where you left off</b><span>Stored only in this browser, nothing is sent to our servers. <button class="linklike" data-action="manage">Manage</button>${empties ? ` · ${empties} empty draft${empties > 1 ? 's' : ''} <button class="linklike" data-action="clear-empty">Remove</button>` : ''}${list.length > 3 ? ` · <button class="linklike" data-action="mine-all">${ui.showAll ? 'Show fewer' : `Show all ${list.length}`}</button>` : ''}</span></div>
        <div class="resume-list">${shown.map((a) => { const pct = progressOf(a); return `<button class="rcard" data-action="open" data-id="${a.meta.id}"><span class="n">${esc(a.project?.name || 'Untitled system')}</span><span class="d">${esc(a.meta.updatedAt.slice(0, 10))} · ${pct}% answered</span><span class="bar"><i style="width:${pct}%"></i></span></button>`; }).join('')}</div>
      </div></section>`
    : '';
  const manage = ui.manage && all.length ? `<section class="sec"><h2>Manage your assessments</h2>
      <p class="small muted store-note">Saved only in this browser, on your device. Nothing is sent to or stored on our servers: clearing your browser data deletes them. Use Export (inside an assessment) to keep a copy or share it.</p>
      <div class="alist">${all.map((a) => `<div class="aitem"><div><div class="n">${esc(a.project?.name || 'Untitled system')}</div><div class="d">${a.project?.organisation ? `${esc(a.project.organisation)} · ` : ''}updated ${esc(new Date(a.meta.updatedAt).toISOString().slice(0, 16).replace('T', ' '))}</div></div><div style="display:flex;gap:6px"><button class="btn sm" data-action="open" data-id="${a.meta.id}">Open</button><button class="btn sm ghost danger" data-action="delete" data-id="${a.meta.id}">Delete</button></div></div>`).join('')}</div></section>` : '';
  const door = (tag, attrs, c, icon, k, t, d) => `<${tag} class="door c-${c}" ${attrs}><span class="art">${ICON[icon]}</span><span class="k">${k}</span><b>${t}</b><span class="dd">${d}</span></${tag}>`;
  const chapter = (no, title, link) => `<div class="chapter"><h2>${title}</h2>${link || ''}</div>`;
  return `<section class="page-panels"><div class="pp-grid">
    <div class="pnl pnl-scene">${nightScene()}</div>
    <div class="pnl pnl-title">
      <div>
        <h1><span>Document.</span><span>Measure.</span><span class="r">Fix.</span></h1>
        <p class="lead">Describe a system, see its gaps against ${JURISDICTIONS.length} data protection laws, get an action plan.</p>
        <ul class="promise">
          <li><b>No account.</b> Start right away.</li>
          <li><b>Your data stays in your browser.</b> Never on our servers.</li>
          <li><b>Free report.</b> PDF and CSV.</li>
        </ul>
      </div>
      <div class="cta"><button class="btn primary" data-action="new">Start a free assessment</button><button class="btn" data-action="example">Open the example</button></div>
    </div>
    <div class="pnl pnl-breach">
      <span class="stamp">72 h</span>
      <span class="eyebrow">Incident response</span>
      <h2>Breached? Don't notify by reflex.</h2>
      <p>The assistant applies each law's real threshold, weighs the arguments for and against, and gives you a position you can defend, including when the answer is no.</p>
      <a class="btn" href="#/breach">Open the breach assistant</a>
    </div>
    <div class="pnl pnl-author">
      ${EYE}
      <div>
        <span class="eyebrow">Who is behind it</span>
        <p class="who">${CONFIG.publisher.type === 'association' ? `Published by ${esc(CONFIG.publisher.name)}, a non-profit association.` : `A personal, non-profit project, maintained in spare time by ${esc(CONFIG.publisher.bio)}.`} ${CONFIG.publisher.why ? `<b class="why">${esc(CONFIG.publisher.why)}</b>` : ''}</p>
        <p class="small muted">No advertising, nothing to sell, no affiliation with any vendor or law firm. <a href="#/about">About the project</a></p>
      </div>
    </div>
  </div></section>
  ${resume}
  <div class="home">
    ${manage}
    ${chapter('File 01', 'Pick your tool')}
    <nav class="doors" aria-label="Tools and resources">
      ${door('button', 'data-action="new"', 'green', 'assess', 'Assessment', 'Assess a system', `Gaps, score and action plan across ${JURISDICTIONS.length} laws.`)}
      ${door('a', 'href="#/breach"', 'coral', 'breach', 'Incident', 'Breach assistant', 'Notify or not, who, by when: a reasoned answer.')}
      ${door('a', 'href="/laws/"', 'indigo', 'laws', 'Library', `${JURISDICTIONS.length} law summaries`, 'GDPR, PIPL, LGPD, CCPA, PDPA… with sources.')}
      ${door('a', 'href="/guides/"', 'amber', 'guides', 'Guides', 'Practical guides', 'Risk assessment, DPIA, DPO, breach deadlines, transfers.')}
    </nav>
    ${chapter('File 02', 'What it does for you')}
    <div class="features">
      ${feature('green', 'document', 'Document', 'Document your systems', 'Data, people, purposes, countries, recipients and safeguards, in one printable record. Required by law (GDPR Art. 5(2) and 30, PIPL Art. 54-56, LGPD Art. 37), and the first thing a regulator asks for.')}
      ${feature('indigo', 'measure', 'Measure', 'Know how compliant you are', 'The applicable laws follow from where people are, where data sits and who can reach it. Each gap states the provision concerned and its severity.')}
      ${feature('amber', 'fix', 'Fix', 'Get the action plan', 'Every gap comes with the remediation to carry out, prioritised by risk. Keep the plan as evidence of your efforts.')}
    </div>
    <section class="pnl pnl-nodpo"><span class="eyebrow">No DPO?</span><div><h2>Small business without a DPO? Do the groundwork yourself.</h2><p>Most small organisations are not required to appoint a data protection officer, but they must comply all the same. ${esc(CONFIG.appName)} follows the method a DPO would, and tells you when the law does require one (for example GDPR Art. 37, or in Singapore and the Philippines, where every organisation needs one).</p></div><button class="btn" data-action="new">Start an assessment</button></section>
    <section class="pnl pnl-community"><span class="eyebrow">Join the community</span><div><h2>Spotted a bug or a mistake? Raise it.</h2><p>Laws change and nobody gets everything right. If a summary is out of date, a finding looks wrong or something breaks, say so: every report is read, checked against the sources and fixed for everyone.</p></div><div class="cta-col"><a class="btn primary" href="${esc(CONFIG.issuesUrl)}" target="_blank" rel="noopener">Report it on GitHub</a><a class="small" href="mailto:${esc(CONFIG.contactEmail)}?subject=${encodeURIComponent(`${CONFIG.appName}: bug or mistake`)}">No GitHub account? E-mail us</a></div></section>
    ${chapter('File 03', 'Law library', `<a href="/laws/">All ${JURISDICTIONS.length} summaries →</a>`)}
    <div class="juris">${JURISDICTIONS.map((j) => `<a href="${lawUrl(j.id)}" title="${esc(j.law)}"><span class="c r-${REGION[j.id] || 'ap'}">${esc(j.id)}</span><span class="nm">${esc(j.short)}</span><span class="lw">${esc(j.lawShort)}</span></a>`).join('')}</div>
    <div class="legend"><span class="r-eu">Europe</span><span class="r-ap">Asia-Pacific</span><span class="r-am">Americas</span><span class="r-me">Middle East and Africa</span></div>
    ${chapter('File 04', 'Guides', '<a href="/guides/">All guides →</a>')}
    <div class="guides">${GUIDES.map((g, i) => `<a class="c-${['green', 'indigo', 'coral', 'amber'][i % 4]}" href="${guideUrl(g.slug)}"><span class="eyebrow">Guide</span><span>${esc(g.title)}</span></a>`).join('')}</div>
    <section class="principles">
      <div><b>Independent.</b>No advertising, nothing to sell, no affiliation with any vendor or law firm.</div>
      <div><b>Private by design.</b>Answers are saved on your device only, never sent to or stored on our servers.</div>
      <div><b>Free, no account.</b>No sign-up, no e-mail address. The complete report is free.</div>
      <div><b>Proportionate, and sourced.</b>Real thresholds, not maximalist readings. Each conclusion cites its provision.</div>
    </section>
  </div>
  ${footer()}${modal()}`;
}
const footer = () => siteFooter({ esc, owner: CONFIG.publisher.type === 'association' ? `Published by <b>${esc(CONFIG.publisher.name)}</b>, a French non-profit association (loi 1901)` : 'Independent, non-commercial project', version: CONFIG.version, contactEmail: CONFIG.contactEmail, verifiedOn: VERIFIED_ON });
const feature = (c, icon, n, t, d) => `<div class="feature c-${c}"><span class="art">${ICON[icon]}</span><span class="eyebrow">${n}</span><h3>${t}</h3><p>${d}</p></div>`;

// ─────────────────────────── Steps ───────────────────────────
function stepView(steps) {
  const step = steps.find((s) => s.id === route.step) || steps[0];
  const i = steps.indexOf(step);
  let content;
  if (step.dynamic === 'transfers') content = transfersStep();
  else if (step.dynamic === 'results') content = resultsStep();
  else content = step.sections.filter(visible).map((sec) => `<section class="card${sec.optional ? ' optional' : ''}"><h3>${esc(sec.title)}</h3>${sec.note ? `<p class="sec-note">${esc(sec.note)}</p>` : ''}<div class="grid2">${sec.fields.filter(visible).map(field).join('')}</div></section>`).join('');
  const prev = steps[i - 1]; const next = steps[i + 1];
  const qs = steps.filter((st) => !st.dynamic).map(stepProgress).filter(Boolean);
  const pct = Math.round((100 * qs.reduce((n, p) => n + p.done, 0)) / Math.max(1, qs.reduce((n, p) => n + p.total, 0)));
  return `<div class="overall" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Questionnaire completion"><div style="width:${pct}%"></div><span>${pct}% answered</span></div>
  <div class="step-head"><div class="eyebrow">step ${pad2(i + 1)} / ${pad2(steps.length)}</div><h1>${esc(step.title)}</h1>${step.subtitle ? `<p>${esc(step.subtitle)}</p>` : ''}</div>${content}
  <div class="stepnav no-print">${prev ? `<button class="btn" data-action="step" data-step="${prev.id}">← ${esc(prev.title)}</button>` : '<span></span>'}${next ? `<button class="btn primary" data-action="step" data-step="${next.id}">${esc(next.title)} →</button>` : ''}</div>`;
}

function field(f) {
  const v = get(A, f.key);
  const id = `f-${f.key.replace(/\./g, '-')}`;
  const wide = ['textarea', 'chips', 'countries', 'recipients'].includes(f.type) || f.label.length > 70 ? ' full' : '';
  const lab = `<label for="${id}">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</label>`;
  const help = f.help ? `<div class="help">${esc(f.help)}</div>` : '';
  let input = '';
  switch (f.type) {
    case 'text': case 'date':
      input = `<input id="${id}" type="${f.type}" data-key="${f.key}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}">`; break;
    case 'textarea':
      input = `<textarea id="${id}" data-key="${f.key}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`; break;
    case 'select':
      input = `<select id="${id}" data-key="${f.key}" data-rerender><option value="">— Select —</option>${f.options.map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`; break;
    case 'radio':
      input = `<div class="seg" role="radiogroup" aria-label="${esc(f.label)}">${f.options.map((o) => `<button type="button" role="radio" aria-checked="${o === v}" class="${o === v ? 'on' : ''}" data-action="set" data-key="${f.key}" data-value="${esc(o)}">${esc(o)}</button>`).join('')}</div>`; break;
    case 'chips': {
      const arr = v || [];
      input = `<div class="chips">${f.options.map((o) => `<button type="button" class="chip ${arr.includes(o) ? 'on' : ''}" aria-pressed="${arr.includes(o)}" data-action="toggle" data-key="${f.key}" data-value="${esc(o)}">${esc(o)}</button>`).join('')}</div>`; break;
    }
    case 'countries': input = countryPicker(f.key, v || []); break;
    case 'recipients': input = recipients(v || []); break;
    default: input = '';
  }
  const gap = f.expect && ['No', 'Partially', 'In progress', 'Not sure'].includes(v);
  const expect = gap ? `<div class="expect"><b>What is expected:</b> ${esc(f.expect)}</div>` : '';
  return `<div class="field${wide}${f.expect ? ' full' : ''}">${f.type === 'radio' || f.type === 'chips' ? `<div class="label">${esc(f.label)}${f.required ? ' <span class="req">*</span>' : ''}</div>` : lab}${input}${help}${expect}</div>`;
}

const QUICK = [['EU (27)', 'EU27'], ['United Kingdom', 'GB'], ['United States', 'US'], ['China', 'CN'], ['Hong Kong', 'HK'], ['India', 'IN'], ['Japan', 'JP'], ['Singapore', 'SG'], ['Brazil', 'BR']];
function countryPicker(key, sel) {
  const q = (ui.cq[key] || '').toLowerCase();
  const res = q ? COUNTRIES.filter((c) => !sel.includes(c.code) && (c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q)).slice(0, 12) : [];
  return `<div class="cpick">
    ${sel.length ? `<div class="selected">${sel.map((c) => `<span class="tag ${COUNTRY_TO_JUR[c] ? '' : 'unc'}" title="${COUNTRY_TO_JUR[c] ? esc(JUR_BY_ID[COUNTRY_TO_JUR[c]].lawShort) : 'Not covered — manual review'}">${esc(countryName(c))}<button type="button" aria-label="Remove ${esc(countryName(c))}" data-action="c-del" data-key="${key}" data-code="${c}">×</button></span>`).join('')}</div>` : ''}
    <input type="search" data-cq="${key}" value="${esc(ui.cq[key] || '')}" placeholder="Type a country…" aria-label="Search countries" autocomplete="off">
    ${res.length ? `<div class="results">${res.map((c) => `<button type="button" data-action="c-add" data-key="${key}" data-code="${c.code}"><span>${esc(c.name)}</span><span class="cov">${COUNTRY_TO_JUR[c.code] ? esc(JUR_BY_ID[COUNTRY_TO_JUR[c.code]].lawShort) : 'not covered'}</span></button>`).join('')}</div>` : ''}
    <div class="quick">${QUICK.map(([l, c]) => `<button type="button" class="chip" data-action="c-add" data-key="${key}" data-code="${c}">+ ${l}</button>`).join('')}</div>
  </div>`;
}

function recipients(rows) {
  const opts = (v) => COUNTRIES.map((c) => `<option value="${c.code}" ${c.code === v ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  return `<div class="tbl-wrap"><table><thead><tr><th>Recipient</th><th>Country</th><th>Role</th><th></th></tr></thead><tbody>
    ${rows.map((r, i) => `<tr>
      <td><input type="text" data-rec="${i}" data-f="name" value="${esc(r.name)}" placeholder="e.g. Support vendor" aria-label="Recipient name"></td>
      <td><select data-rec="${i}" data-f="country" aria-label="Recipient country"><option value="">—</option>${opts(r.country)}</select></td>
      <td><select data-rec="${i}" data-f="role" aria-label="Recipient role">${['Processor', 'Sub-processor', 'Group entity', 'Independent controller', 'Joint controller'].map((o) => `<option ${o === r.role ? 'selected' : ''}>${o}</option>`).join('')}</select></td>
      <td><button type="button" class="btn sm ghost danger" data-action="rec-del" data-i="${i}" aria-label="Remove recipient">×</button></td></tr>`).join('')}
    </tbody></table></div><button type="button" class="btn sm" data-action="rec-add" style="margin-top:8px">+ Add recipient</button>`;
}

// Transfers step
function transfersStep() {
  const flows = transferFlows(A);
  if (!(A.geo?.subjects || []).length) return `<div class="notice warn">Declare countries in <b>Geography and flows</b> first. Transfers are derived from them.</div>`;
  if (!flows.length) return `<div class="card"><p>No cross-border transfer. Data is hosted, accessed and shared inside the data subjects' jurisdictions.</p></div>`;
  const unc = (A.geo.subjects || []).filter((c) => !COUNTRY_TO_JUR[c]);
  return `${unc.length ? `<div class="notice warn">Transfers from ${unc.map(countryName).join(', ')} cannot be assessed: jurisdiction not covered.</div>` : ''}
  <p class="muted">A transfer exists whenever data about people in one jurisdiction is stored in, accessed from or sent to another country. Tick only the safeguards actually in place.</p>
  ${flows.map((f) => {
    const ans = A.transfers?.[f.key] || {};
    const ev = evaluateFlow(f, ans);
    const { anyOf, allOf } = flowOptions(f);
    const chosen = ans.mechanisms || [];
    const box = (m) => `<label class="check"><input type="checkbox" data-flow="${f.key}" data-mech="${m.id}" ${chosen.includes(m.id) ? 'checked' : ''}><span>${esc(m.label)} <span class="ref">${esc(m.ref)}</span></span></label>`;
    const body = ev.status === 'free' || ev.status === 'adequate'
      ? `<p class="small muted" style="margin:8px 0 0">${esc(ev.note || '')}</p>`
      : `${anyOf.length ? `<h4 style="margin-top:12px">one of</h4>${anyOf.map(box).join('')}` : ''}
         ${allOf.length ? `<h4 style="margin-top:12px">${anyOf.length ? 'and' : 'required'}</h4>${allOf.map((m) => box({ ...m, label: m.label + (m.ifAny ? ' (when relying on contractual / corporate safeguards)' : '') })).join('')}` : ''}
         ${f.from.transfer?.note ? `<p class="small muted">${esc(f.from.transfer.note)}</p>` : ''}
         ${ev.status === 'weak' ? `<div class="notice warn small">${esc(ev.note)}</div>` : ''}
         ${(ev.missingAll || []).filter((m) => m.id === 'cac').map((m) => `<div class="notice warn small">Required: ${esc(m.label)} — ${esc(m.ref)}.</div>`).join('')}
         ${chosen.length && flows.filter((x) => x.from.id === f.from.id && x.key !== f.key).length ? `<button type="button" class="btn sm" data-action="flow-copy" data-flow-key="${f.key}" style="margin-top:8px">Apply to every transfer from ${esc(f.from.short)}</button>` : ''}`;
    return `<div class="card flow"><div class="head"><div><div class="route">${esc(f.from.short)} → ${esc(f.toName)}</div><div class="small muted">${esc(f.from.lawShort)} · via ${esc(f.via.join(', '))}</div></div><span class="pill st-${ev.status}">${esc(ev.label)}</span></div>${body}</div>`;
  }).join('')}`;
}

// Results step
function resultsStep() {
  const R = evaluate(A);
  const tab = route.tab;
  const color = R.counts.High ? 'var(--high)' : R.counts.Medium || R.findings.some((f) => f.unanswered) ? 'var(--medium)' : 'var(--ok)';
  const head = `<div class="card verdict"><div class="gauge" style="--p:${R.score};--c:${color}"><span>${R.score}%</span></div>
    <div><div class="eyebrow" style="margin-bottom:4px">conclusion · score ${R.score}/100</div><h2 style="margin:0 0 4px;color:${color}">${esc(R.conclusion)}</h2>
    <div class="small muted">${R.jurs.length} applicable law(s) · ${R.flows.length} cross-border flow(s) · ${R.findings.length} gap(s) in ${new Set(R.findings.map((f) => f.area)).size} themes</div>
    ${R.findings.length ? `<div class="sevbar" aria-hidden="true">${['High', 'Medium', 'Low'].filter((k) => R.counts[k]).map((k) => `<span class="sb-${k}" style="flex:${R.counts[k]}" title="${R.counts[k]} ${k}"></span>`).join('')}</div>` : ''}</div></div>
  <div class="kpis"><div class="kpi high"><div class="v">${R.counts.High}</div><div class="l">high-severity gaps</div></div><div class="kpi medium"><div class="v">${R.counts.Medium}</div><div class="l">medium-severity gaps</div></div><div class="kpi low"><div class="v">${R.counts.Low}</div><div class="l">low or to confirm</div></div><div class="kpi"><div class="v">${R.scope.uncovered.length}</div><div class="l">countries outside coverage</div></div></div>`;
  const tabs = [['overview', 'Gaps'], ['laws', 'Applicable laws'], ['breach', 'Breach matrix'], ['risks', 'Risk register']];
  const nav = `<div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}" data-action="tab" data-tab="${k}">${l}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'overview') body = findingsTab(R);
  if (tab === 'laws') body = lawsTab(R);
  if (tab === 'breach') body = breachTab(R);
  if (tab === 'risks') body = risksTab(R);
  return head + nav + body + `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><h3 style="margin:0">Data Privacy Risk Assessment report</h3><div class="small muted">Seven sections, from description to action plan. Print it or save it as PDF.</div></div><button class="btn primary" data-action="report">Open the report${CONFIG.premiumGate ? ' <span class="badge-premium">PRO</span>' : ''}</button></div>`;
}

function findingsTab(R) {
  const f = ui.filter;
  const list = R.findings.filter((x) => f === 'All' || x.severity === f);
  return `${R.infos.map((i) => `<div class="notice warn small"><b>${esc(i.title)}.</b> ${esc(i.detail)}${i.recommendation ? ` ${esc(i.recommendation)}` : ''}</div>`).join('')}
  <div class="filters">${['All', 'High', 'Medium', 'Low'].map((k) => `<button class="chip ${f === k ? 'on' : ''}" data-action="filter" data-value="${k}">${k}${k !== 'All' ? ` (${R.counts[k]})` : ` (${R.findings.length})`}</button>`).join('')}</div>
  ${list.length ? groupByArea(list).map(([area, items]) => `<section class="fgroup"><h3>${esc(area)} <span class="muted small">${items.length}</span></h3>${items.map((x) => `<details class="finding f-${x.severity}"><summary><span class="pill sev-${x.severity}">${x.severity}</span><span class="t">${esc(x.title)}</span><span class="area">${esc(x.area)}</span></summary>
    <div class="body"><p class="pre small">${esc(x.detail)}</p><h4>Recommendation</h4><p class="small">${esc(x.recommendation)}</p>${x.refs?.length ? `<h4>Legal references</h4><div class="refs">${x.refs.map((r) => `<span class="ref">${esc(r.ref)}</span>`).join('')}</div>` : ''}
    ${x.unanswered ? `<p class="small" style="margin-top:10px"><button class="btn sm" data-action="step" data-step="privacy">Answer it</button></p>` : ''}</div></details>`).join('')}</section>`).join('') : '<div class="card"><p>Nothing in this category.</p></div>'}`;
}
// Findings grouped by theme; themes ordered by their most severe gap, then size.
function groupByArea(list) {
  const rank = { High: 0, Medium: 1, Low: 2 };
  const g = {};
  list.forEach((x) => (g[x.area] ||= []).push(x));
  return Object.entries(g).sort((a, b) => Math.min(...a[1].map((x) => rank[x.severity])) - Math.min(...b[1].map((x) => rank[x.severity])) || b[1].length - a[1].length);
}

function lawsTab(R) {
  if (!R.jurs.length) return '<div class="card"><p>No covered jurisdiction applies yet. Declare countries in Geography and flows.</p></div>';
  const row = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '');
  return R.scope.list.map(({ j, reasons }) => `<details class="law"><summary><b>${esc(j.short)}</b><span class="muted small">${esc(j.law)}</span><span style="margin-left:auto" class="pill sev-Low">${esc(reasons.join(' · '))}</span></summary>
    <div class="body"><dl>
      ${row('Authority', j.authority)}${row('Scope', j.scope)}${row('Cross-border transfers', j.transfers)}${row('Retention', j.retention)}${row('Sensitive data', j.sensitive)}${row('Breach notification', j.breach)}${row('Penalties', j.penalties)}
      ${row('DPO', `${j.dpo.level}${j.dpo.note ? ' — ' + j.dpo.note : ''}`)}${row('Data subject requests', j.dsr?.deadline)}${row('Impact assessment', `${j.dpia.level}${j.dpia.note ? ' — ' + j.dpia.note : ''}`)}${row('Notes', j.note)}
      ${j.sources ? `<dt>Sources</dt><dd>${j.sources.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(new URL(u).hostname)}</a>`).join(' · ')}</dd>` : ''}
    </dl></div></details>`).join('');
}

function breachTab(R) {
  if (!R.jurs.length) return '<div class="card"><p>No applicable law yet.</p></div>';
  return `<p class="muted">Who must be told, and how fast, if personal data in this system is breached. Draft templates for the shortest deadlines first.</p>
  <div class="card tbl-wrap"><table><thead><tr><th>Jurisdiction</th><th>Regulator</th><th>Individuals</th><th>Reference</th></tr></thead><tbody>
  ${R.jurs.map((j) => `<tr><td><b>${esc(j.short)}</b><div class="small muted">${esc(j.lawShort)}</div></td><td>${esc(j.breachShort?.authority)}</td><td>${esc(j.breachShort?.individuals)}</td><td class="small">${esc(j.breachShort?.ref)}</td></tr>`).join('')}
  </tbody></table></div>`;
}

function risksTab(R) {
  const items = R.findings.filter((f) => !f.unanswered);
  if (!items.length) return '<div class="card"><p>No risk to record.</p></div>';
  const sel = (fid, k, arr, v) => `<select class="risk-input" data-risk="${fid}" data-f="${k}">${arr.map((l, i) => (i ? `<option value="${i}" ${Number(v) === i ? 'selected' : ''}>${i} - ${l}</option>` : '')).join('')}</select>`;
  return `<p class="muted">One risk per gap, pre-rated from its severity. Adjust the ratings and, if you want, describe your own mitigation: it replaces the default action in the report.</p>
  <div class="card tbl-wrap"><table><thead><tr><th>#</th><th>Risk</th><th>Impact</th><th>Likelihood</th><th>Level</th></tr></thead><tbody>
  ${items.map((f, i) => {
    const r = { ...defaultRisk(f), ...(A.risks?.[f.id] || {}) };
    const lvl = riskLevel(r.impact, r.likelihood);
    return `<tr><td>${i + 1}</td><td style="min-width:220px"><div>${esc(f.title)}</div><textarea class="risk-input" style="min-height:44px;margin-top:6px" data-risk="${f.id}" data-f="plan" placeholder="Mitigation">${esc(r.plan || '')}</textarea></td>
      <td>${sel(f.id, 'impact', IMPACT, r.impact)}</td><td>${sel(f.id, 'likelihood', LIKELIHOOD, r.likelihood)}</td>
      <td><span class="pill risk-${lvl}">${lvl}</span></td></tr>`;
  }).join('')}</tbody></table></div>`;
}

// ─────────────────────────── Report view ───────────────────────────
function reportView() {
  const R = evaluate(A);
  return `<div class="report-bar no-print"><button class="btn" data-action="back-results">← Results</button>
    <span class="small muted">Free download · generated in your browser, nothing is uploaded</span>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-action="export-csv">Risk register · CSV</button><button class="btn primary" data-action="print">Print or save as PDF${CONFIG.premiumGate ? ' <span class="badge-premium">PRO</span>' : ''}</button></div></div>
    ${renderReport(A, R, esc)}`;
}

// ─────────────────────────── Modal ───────────────────────────
function modal() {
  if (!ui.modal) return '';
  return `<div class="modal-bg" data-action="close-modal"><div class="modal" role="dialog" aria-modal="true" data-stop>${ui.modal}</div></div>`;
}
function premium(fn) {
  if (!CONFIG.premiumGate || CONFIG.isPremiumUser()) return fn();
  ui.modal = `<h2>Premium</h2><p>Report export is part of the premium plan. Assessment and gap analysis stay free.</p><div class="row"><button class="btn" data-action="close-modal">Not now</button><a class="btn primary" href="${esc(CONFIG.pricingUrl)}">See plans</a></div>`;
  render();
}

// ─────────────────────────── Downloads ───────────────────────────
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = () => (A.project?.name || 'assessment').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function exportCsv() {
  const R = evaluate(A);
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['#', 'Severity', 'Area', 'Risk', 'Recommendation', 'Legal references', 'Impact', 'Likelihood', 'Risk level', 'Mitigation plan']];
  R.findings.filter((f) => !f.unanswered).forEach((f, i) => {
    const r = { ...defaultRisk(f), ...(A.risks?.[f.id] || {}) };
    rows.push([i + 1, f.severity, f.area, f.title, f.recommendation, (f.refs || []).map((x) => x.ref).join('; '), IMPACT[r.impact], LIKELIHOOD[r.likelihood], riskLevel(r.impact, r.likelihood), r.plan]);
  });
  download(`${slug()}-risk-register.csv`, '﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n'), 'text/csv');
}
function importJson() {
  const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  inp.onchange = async () => {
    try {
      const data = JSON.parse(await inp.files[0].text());
      if (!data || typeof data !== 'object' || !data.project) throw new Error('Not an assessment file (.dpra.json)');
      A = newAssessment({ ...data, meta: { ...(data.meta || {}), id: uid(), updatedAt: new Date().toISOString(), createdAt: data.meta?.createdAt || new Date().toISOString() } });
      store.put(A);
      track('Assessment imported', '/');
      go({ view: 'step', step: 'project' });
    } catch (e) { alert(`Import failed: ${e.message}`); }
  };
  inp.click();
}

// ─────────────────────────── Events ───────────────────────────
$app.addEventListener('click', (e) => {
  if (e.target.closest('[data-stop]') && !e.target.closest('[data-action]')) return;
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const { action, key, value } = el.dataset;
  switch (action) {
    case 'home': A = null; go({ view: 'home' }); break;
    case 'new': A = newAssessment(); store.put(A); track('Assessment started', '/'); go({ view: 'step', step: 'project' }); break;
    case 'example': A = newAssessment(exampleAssessment()); store.put(A); track('Example opened', '/'); go({ view: 'step', step: 'results', tab: 'overview' }); break;
    case 'open': A = store.all()[el.dataset.id]; go({ view: 'step', step: 'project' }); break;
    case 'delete': if (confirm('Delete this assessment from this browser? It cannot be recovered unless you exported it.')) { store.remove(el.dataset.id); render(); } break;
    case 'import': importJson(); break;
    case 'mine-all': ui.showAll = !ui.showAll; render(); break;
    case 'manage': ui.manage = !ui.manage; render(); if (ui.manage) document.querySelector('.home .alist')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); break;
    case 'clear-empty': Object.values(store.all()).filter(isEmpty).forEach((a) => store.remove(a.meta.id)); render(); break;
    case 'export-json': track('Assessment exported', virtualPath()); download(`${slug()}.dpra.json`, JSON.stringify(A, null, 2), 'application/json'); break;
    case 'step': go({ view: 'step', step: el.dataset.step }); break;
    case 'tab': route.tab = el.dataset.tab; render(); break;
    case 'filter': ui.filter = value; render(); break;
    case 'report': premium(() => { track('Report viewed', '/assessment/report'); go({ view: 'report' }); }); break;
    case 'back-results': go({ view: 'step', step: 'results' }); break;
    case 'print': if (route.view === 'breach') { track('Breach record printed', '/breach'); window.print(); } else premium(() => window.print()); break;
    case 'export-csv': premium(() => { track('Risk register exported', '/assessment/report'); exportCsv(); }); break;
    case 'notrack': setOptOut(!isOptedOut()); render(); break;
    case 'close-modal': ui.modal = null; render(); break;
    case 'theme': {
      const root = document.documentElement;
      const dark = root.dataset.theme === 'dark';
      root.dataset.theme = dark ? 'light' : 'dark';
      try { localStorage.setItem('dpra.theme', root.dataset.theme); } catch { /* ignore */ }
      break;
    }
    case 'set': set(T(), key, get(T(), key) === value ? '' : value); save(); render(); break;
    case 'toggle': {
      const arr = [...(get(T(), key) || [])];
      const i = arr.indexOf(value);
      if (i >= 0) arr.splice(i, 1); else arr.push(value);
      set(T(), key, arr); save(); render(); break;
    }
    case 'c-add': {
      const codes = el.dataset.code === 'EU27' ? JUR_BY_ID.EU.countries.filter((c) => !['IS', 'LI', 'NO'].includes(c)) : [el.dataset.code];
      set(T(), key, [...new Set([...(get(T(), key) || []), ...codes])]);
      ui.cq[key] = ''; save(); render();
      document.querySelector(`[data-cq="${key}"]`)?.focus();
      break;
    }
    case 'c-del': set(T(), key, (get(T(), key) || []).filter((c) => c !== el.dataset.code)); save(); render(); break;
    case 'b-clear': if (confirm('Clear all answers of the breach assistant?')) { B = {}; saveB(); render(); } break;
    case 'b-copy': { const ta = document.querySelector('textarea.draft'); navigator.clipboard?.writeText(ta.value).then(() => { el.textContent = 'Copied'; }, () => { ta.select(); }); track('Breach draft copied', '/breach'); break; }
    case 'rec-add': A.geo.recipients = [...(A.geo.recipients || []), { name: '', country: '', role: 'Processor' }]; save(); render(); break;
    case 'rec-del': A.geo.recipients.splice(Number(el.dataset.i), 1); save(); render(); break;
    case 'flow-copy': {
      const src = el.dataset.flowKey;
      const origin = src.split('>')[0];
      const mechs = [...(A.transfers[src]?.mechanisms || [])];
      transferFlows(A).filter((f) => f.from.id === origin && f.key !== src).forEach((f) => {
        const ids = new Set([...flowOptions(f).anyOf, ...flowOptions(f).allOf].map((m) => m.id));
        A.transfers[f.key] = { ...(A.transfers[f.key] || {}), mechanisms: mechs.filter((m) => ids.has(m)) };
      });
      save(); render(); break;
    }
    default: break;
  }
});

$app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.key && route.view === 'breach' && !t.matches('select')) { set(B, t.dataset.key, t.value); saveB(); if (t.type === 'datetime-local') render(); return; }
  if (t.dataset.key && !t.matches('select')) { set(A, t.dataset.key, t.value); save(); if (t.dataset.key === 'project.name') { const tt = document.querySelector('.topbar .title'); if (tt) tt.textContent = t.value; } return; }
  if (t.dataset.cq) {
    ui.cq[t.dataset.cq] = t.value;
    const pos = t.selectionStart;
    render();
    const n = document.querySelector(`[data-cq="${t.dataset.cq}"]`);
    if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    return;
  }
  if (t.dataset.rec !== undefined && t.matches('input')) { A.geo.recipients[Number(t.dataset.rec)][t.dataset.f] = t.value; save(); return; }
  if (t.dataset.risk && t.matches('input[type=text], textarea')) { (A.risks[t.dataset.risk] ||= {})[t.dataset.f] = t.value; save(); }
});

$app.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.key && t.matches('select')) { set(T(), t.dataset.key, t.value); save(); render(); return; }
  if (t.dataset.rec !== undefined && t.matches('select')) { A.geo.recipients[Number(t.dataset.rec)][t.dataset.f] = t.value; save(); return; }
  if (t.dataset.flow) {
    const a = (A.transfers[t.dataset.flow] ||= { mechanisms: [] });
    a.mechanisms = t.checked ? [...new Set([...a.mechanisms, t.dataset.mech])] : a.mechanisms.filter((m) => m !== t.dataset.mech);
    save(); render(); return;
  }
  if (t.dataset.risk && (t.matches('select') || t.type === 'date')) { (A.risks[t.dataset.risk] ||= {})[t.dataset.f] = t.matches('select') && t.dataset.f !== 'status' ? Number(t.value) : t.value; save(); render(); }
});

$app.addEventListener('keydown', (e) => {
  const t = e.target;
  if (t.dataset?.cq && e.key === 'Enter') {
    e.preventDefault();
    document.querySelector('.cpick .results button')?.click();
  }
});

window.addEventListener('popstate', () => { fromHash(); render(); });
// Counts printing from the button and from the browser menu / Ctrl+P alike.
window.addEventListener('beforeprint', () => { if (route.view === 'report') track('Report printed', '/assessment/report'); });
window.addEventListener('hashchange', () => { fromHash(); render(); window.scrollTo(0, 0); });

// ─────────────────────────── Boot ───────────────────────────
try { const th = localStorage.getItem('dpra.theme'); if (th) document.documentElement.dataset.theme = th; } catch { /* ignore */ }
fromHash();
render();
