// Generates the static, search-engine-friendly content pages from the jurisdiction knowledge base:
//   /laws/            index of the 26 laws          /laws/<slug>/     one page per law
//   /guides/          index of the guides           /guides/<slug>/   DPIA, DPO, breach notification, transfers
// Pages are plain HTML (no JavaScript), styled by assets/styles.css, with __SITE_URL__ placeholders
// that tools/build.py replaces. Usage: node tools/build_pages.mjs <output-root>   (default: repo root)
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CONFIG } from '../src/config.js';
import { JURISDICTIONS, VERIFIED_ON } from '../src/data/jurisdictions.js';
import { countryName } from '../src/data/countries.js';
import { HIGH_RISK } from '../src/questions.js';
import { LAW_SLUGS, lawUrl, GUIDES, guideUrl, siteFooter } from '../src/data/pages.js';
import { ICON, GLOBE, nightScene } from '../src/art.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(process.argv[2] || ROOT);
const APP = CONFIG.appName;
const YEAR = VERIFIED_ON.slice(0, 4);

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n = 158) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);
const lawLink = (j) => `<a href="${lawUrl(j.id)}">${esc(j.lawShort)}</a>`;

const DPO_LABEL = { mandatory: 'Mandatory', conditional: 'Required in some cases', none: 'Not required by law' };
const DPIA_LABEL = { mandatory: 'Mandatory for listed processing', risk: 'Mandatory when the processing is high risk', recommended: 'Recommended', none: 'Not required in general' };
const LI_LABEL = (v) => (v === true ? 'Available as a legal basis' : v === false ? 'Not available (consent or statutory bases only)' : 'No legal-basis model in this law');

// ─────────────────────────── Layout ───────────────────────────

const PROMISES = `<ul class="promise">
  <li><b>No account needed.</b> Start right away.</li>
  <li><b>Your data stays in your browser.</b> Never stored on our servers.</li>
  <li><b>The full report is free to download.</b> PDF and CSV.</li>
</ul>`;

const cta = (title, text) => `<section class="cta-box">
  <h2 class="cta-h">${esc(title)}</h2>
  <p>${esc(text)}</p>
  ${PROMISES}
  <a class="btn primary" href="/">Start a free assessment</a> <a class="btn" href="/#/example">Open the example</a>
</section>`;

// Adds ids to <h2> headings and returns a table of contents (sticky aside on wide screens).
function withToc(body) {
  const items = [];
  const out = body.replace(/<h2>(.*?)<\/h2>/g, (m, inner) => {
    const text = inner.replace(/<[^>]+>/g, '');
    const id = text.toLowerCase().replace(/&[a-z#0-9]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    items.push({ id, text });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { body: out, toc: items.length >= 4 ? `<aside class="toc" aria-label="On this page"><div class="toc-h">On this page</div><ol>${items.map((x) => `<li><a href="#${x.id}">${x.text}</a></li>`).join('')}</ol></aside>` : '' };
}

// Colour theme and icon of a page's masthead, from its path.
const REGION_COLOR = { EU: 'indigo', UK: 'indigo', CH: 'indigo', TR: 'indigo', US: 'green', CA: 'green', MX: 'green', BR: 'green', AE: 'amber', SA: 'amber', ZA: 'amber', NG: 'amber' };
const GUIDE_STYLE = { 'privacy-risk-assessment': ['coral', 'measure'], dpia: ['green', 'document'], 'dpo-requirements': ['indigo', 'account'], 'data-breach-notification': ['coral', 'breach'], 'cross-border-data-transfers': ['amber', 'laws'] };
function theme(path) {
  if (path === '/laws/') return { c: 'indigo', art: GLOBE, kind: 'Law library' };
  if (path === '/guides/') return { c: 'amber', art: ICON.guides, kind: 'Guides' };
  const law = JURISDICTIONS.find((j) => lawUrl(j.id) === path);
  if (law) return { c: REGION_COLOR[law.id] || 'coral', art: `<span class="code">${esc(law.id)}</span>`, kind: 'Law summary' };
  const g = GUIDES.find((x) => guideUrl(x.slug) === path);
  if (g?.slug === 'data-breach-notification') return { c: 'coral', art: nightScene({ captions: false }), kind: 'Guide', wide: true };
  const [c, icon] = GUIDE_STYLE[g?.slug] || ['green', 'guides'];
  return { c, art: ICON[icon], kind: 'Guide' };
}

function page({ path, title, description, crumbs, body: bodyIn }) {
  // The first <h1> and its standfirst move into a coloured masthead.
  const m = bodyIn.match(/\s*<h1>([\s\S]*?)<\/h1>\s*(<p class="standfirst">[\s\S]*?<\/p>)?/);
  const rawBody = m ? bodyIn.replace(m[0], '\n') : bodyIn;
  const th = theme(path);
  const { body, toc } = withToc(rawBody);
  const crumbHtml = crumbs.map(([label, href]) => (href ? `<a href="${href}">${esc(label)}</a>` : esc(label))).join(' / ');
  // Structured data (schema.org): breadcrumb trail, and an Article for guides and law summaries.
  const ld = [{ '@type': 'BreadcrumbList', itemListElement: crumbs.map(([label, href], i) => ({ '@type': 'ListItem', position: i + 1, name: label, item: `__SITE_URL__${href || path}` })) }];
  if (th.kind !== 'Guides' && th.kind !== 'Law library') {
    ld.push({ '@type': 'Article', headline: m ? m[1].replace(/<[^>]+>/g, '') : title, description: clip(description), url: `__SITE_URL__${path}`, dateModified: VERIFIED_ON, inLanguage: 'en', isAccessibleForFree: true, publisher: { '@type': 'Organization', name: APP, url: '__SITE_URL__/' }, image: '__SITE_URL__/assets/og-image.png' });
  }
  const ldJson = JSON.stringify({ '@context': 'https://schema.org', '@graph': ld }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(clip(description))}">
  <meta name="theme-color" content="#141414">
  <link rel="canonical" href="__SITE_URL__${path}">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(clip(description))}">
  <meta property="og:url" content="__SITE_URL__${path}">
  <meta property="og:image" content="__SITE_URL__/assets/og-image.png">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="The People Behind the Data: Document. Measure. Fix. Free privacy risk assessment.">
  <meta property="og:site_name" content="The People Behind the Data">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${ldJson}</script>
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="/assets/fonts.css">
  <link rel="stylesheet" href="/assets/styles.css">
</head>
<body>
  <a class="skip" href="#content">Skip to content</a>
  <header class="doc-top">
    <a class="brand" href="/" aria-label="${esc(APP)} home"><span>The People</span> <span class="sl">Behind</span> <span>the Data</span></a>
    <nav aria-label="Main"><a href="/">Assess a system</a><a href="/#/breach">Breach assistant</a><a href="/laws/"${path.startsWith('/laws/') ? ' aria-current="page"' : ''}>Laws</a><a href="/guides/"${path.startsWith('/guides/') ? ' aria-current="page"' : ''}>Guides</a><a href="/#/about">About</a></nav>
    <a class="btn sm primary" href="/">Start a free assessment</a>
  </header>
  <section class="masthead c-${th.c}"><div class="mh-in${th.wide ? ' wide' : ''}">
    <div class="mh-text">
      <div class="crumbs">${crumbHtml}</div>
      <div class="mh-kind">${th.kind}</div>
      ${m ? `<h1>${m[1]}</h1>${m[2] || ''}` : ''}
    </div>
    <div class="mh-art" aria-hidden="true">${th.art}</div>
  </div></section>
  <div class="doc-wrap${toc ? ' has-toc' : ''}">
  <main class="doc" id="content">
${body}
  </main>
  ${toc}
  </div>
  ${siteFooter({ esc, owner: CONFIG.publisher.type === 'association' ? `Published by <b>${esc(CONFIG.publisher.name)}</b>, a French non-profit association (loi 1901)` : 'Independent, non-commercial project', version: CONFIG.version, contactEmail: CONFIG.contactEmail, verifiedOn: VERIFIED_ON })}
</body>
</html>
`;
}

const REGIONS = [
  ['Europe', ['EU', 'UK', 'CH', 'TR']],
  ['Asia-Pacific', ['CN', 'HK', 'TW', 'JP', 'KR', 'IN', 'SG', 'MY', 'TH', 'ID', 'VN', 'PH', 'LK', 'AU']],
  ['Americas', ['US', 'CA', 'MX', 'BR']],
  ['Middle East and Africa', ['AE', 'SA', 'ZA', 'NG']],
];
const pages = [];
const add = (path, html) => pages.push({ path, html });
const facts = (rows) => `<dl class="facts">${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
const table = (head, rows) => `<div class="tbl-wrap"><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const otherLaws = (except) => `<h2>Other data protection laws</h2><ul class="related">${JURISDICTIONS.filter((x) => x.id !== except).map((x) => `<li><a href="${lawUrl(x.id)}">${esc(x.lawShort)}</a> <span class="muted small">${esc(x.short)}</span></li>`).join('')}</ul>`;
const guideLinks = `<h2>Guides</h2><ul class="related">${GUIDES.map((g) => `<li><a href="${guideUrl(g.slug)}">${esc(g.short)}</a></li>`).join('')}</ul>`;

// ─────────────────────────── Law pages ───────────────────────────

function transferSection(j) {
  const where = j.id === 'EU' ? 'the EU / EEA' : j.short;
  let html = `<h2>Can personal data be transferred outside ${esc(where)}?</h2>`;
  if (j.transfers) html += `<p>${esc(j.transfers)}</p>`;
  const t = j.transfer;
  if (!t) return html + (j.transferNote ? `<p>${esc(j.transferNote)}</p>` : '');
  const adequate = (t.adequate || []).filter((c) => !j.countries.includes(c));
  if (adequate.length) html += `<h3>Destinations considered adequate</h3><p>${esc(adequate.map(countryName).join(', '))}.${t.adequacyNote ? ` ${esc(t.adequacyNote)}` : ''}</p>`;
  for (const [c, note] of Object.entries(t.conditional || {})) html += `<p><b>${esc(countryName(c))}:</b> ${esc(note)}</p>`;
  if ((t.anyOf || []).length) html += `<h3>Accepted transfer mechanisms</h3><ul>${t.anyOf.map((m) => `<li>${esc(m.label)} <span class="meta">${esc(m.ref)}</span>${m.weak ? ' <span class="pill sev-Medium">occasional transfers only</span>' : ''}</li>`).join('')}</ul>`;
  if ((t.allOf || []).length) html += `<h3>Also required</h3><ul>${t.allOf.map((m) => `<li>${esc(m.label)} <span class="meta">${esc(m.ref)}</span></li>`).join('')}</ul>`;
  if (t.note) html += `<p>${esc(t.note)}</p>`;
  return html;
}

for (const j of JURISDICTIONS) {
  const path = lawUrl(j.id);
  const name = j.id === 'EU' ? 'the GDPR' : `the ${j.lawShort}`;
  const nameCap = name[0].toUpperCase() + name.slice(1);
  const where = j.id === 'EU' ? 'the EU' : j.short;
  const title = `${j.lawShort} (${j.short}): key obligations for IT systems, ${YEAR} | ${APP}`;
  const description = `${j.lawShort} in plain terms for DPOs and IT teams: who must comply, cross-border transfers, breach notification (${j.breachShort?.authority || 'see rules'}), DPO and impact assessment rules, penalties.`;
  const body = `
    <h1>${esc(j.lawShort)} (${esc(j.short)}): what it requires from your IT systems</h1>
    <p class="standfirst">${esc(j.law)}. A practical summary for DPOs and IT teams, with the legal references to check. Verified on ${VERIFIED_ON}.</p>
    ${facts([
      ['Law', esc(j.law)],
      ['Regulator', esc(j.authority)],
      [j.countries.length > 1 ? 'Countries' : '', j.countries.length > 1 ? esc(j.countries.map(countryName).join(', ')) : ''],
      ['Cross-border transfers', j.transfer ? 'Restricted: an adequacy finding or a safeguard is required' : 'No general restriction'],
      ['Breach: regulator', esc(j.breachShort?.authority)],
      ['Breach: individuals', esc(j.breachShort?.individuals)],
      ['Data subject requests', esc(j.dsr?.deadline)],
      ['DPO', `${DPO_LABEL[j.dpo?.level] || '—'}${j.dpo?.ref ? ` <span class="meta">${esc(j.dpo.ref)}</span>` : ''}`],
      ['Impact assessment', `${DPIA_LABEL[j.dpia?.level] || '—'}${j.dpia?.ref ? ` <span class="meta">${esc(j.dpia.ref)}</span>` : ''}`],
      ['Registration', esc(j.registration?.level === 'yes' ? j.registration.note : j.registration?.level === 'conditional' ? `In some cases. ${j.registration.note}` : 'No general registration')],
      ['Legitimate interests', LI_LABEL(j.legitimateInterest)],
    ])}
    ${cta(`Check your system against ${j.lawShort}`, `Describe your system once: ${APP} tells you whether ${name} applies, lists every gap with the article concerned, and drafts the risk assessment.`)}
    ${j.note ? `<h2>Recent changes</h2><p>${esc(j.note)}</p>` : ''}
    <h2>Who must comply with ${esc(name)}?</h2><p>${esc(j.scope)}</p>
    ${j.representative ? `<p>${esc(j.representative)}</p>` : ''}
    ${transferSection(j)}
    <h2>What counts as sensitive data?</h2><p>${esc(j.sensitive)}</p>
    <h2>How long can personal data be kept?</h2><p>${esc(j.retention)}</p>
    <h2>What is the data breach notification deadline under ${esc(name)}?</h2><p>${esc(j.breach)}</p>
    <p class="meta">Reference: ${esc(j.breachShort?.ref)}</p>
    <h2>Is a DPO required under ${esc(name)}?</h2><p><b>${DPO_LABEL[j.dpo?.level] || '—'}.</b> ${esc(j.dpo?.note)}</p>
    <h2>When is an impact assessment required?</h2><p><b>${DPIA_LABEL[j.dpia?.level] || '—'}.</b> ${esc(j.dpia?.note)}</p>
    ${j.minors?.note ? `<h2>Children's data</h2><p>${esc(j.minors.note)}</p>` : ''}
    <h2>What are the penalties?</h2><p>${esc(j.penalties)}</p>
    ${cta(`Is your system compliant with ${j.lawShort}?`, `${nameCap} is one of ${JURISDICTIONS.length} laws checked at once. Applicable laws follow from where people are, where data is hosted and who can access it from ${where} and abroad.`)}
    <h2>Sources</h2><ul>${(j.sources || []).map((u) => `<li><a href="${esc(u)}" rel="noopener">${esc(u)}</a></li>`).join('')}</ul>
    <p class="meta">Summary written from the official sources above, verified on ${VERIFIED_ON}. General information, not legal advice. Spotted an error or a change in the law? <a href="mailto:${esc(CONFIG.contactEmail)}?subject=${encodeURIComponent(`Correction: ${j.lawShort}`)}">Report it</a>.</p>
    ${guideLinks}
    ${otherLaws(j.id)}`;
  add(path, page({ path, title, description, crumbs: [['Home', '/'], ['Laws', '/laws/'], [j.lawShort]], body }));
}

// Laws index
add('/laws/', page({
  path: '/laws/',
  title: `Data protection laws by country: ${JURISDICTIONS.length} laws compared (${YEAR}) | ${APP}`,
  description: `GDPR, PIPL, LGPD, CCPA, PDPA and ${JURISDICTIONS.length - 5} other data protection laws: regulator, breach notification deadline, DPO and transfer rules, in one table.`,
  crumbs: [['Home', '/'], ['Laws']],
  body: `
    <h1>Data protection laws by country</h1>
    <p class="standfirst">${JURISDICTIONS.length} laws covering ${JURISDICTIONS.reduce((n, j) => n + j.countries.length, 0)} countries, summarised for DPOs and IT teams. Verified on ${VERIFIED_ON}.</p>
    <div class="regions">${REGIONS.map(([name, ids]) => `<section class="c-${{ Europe: 'indigo', 'Asia-Pacific': 'coral', Americas: 'green' }[name] || 'amber'}"><h2>${esc(name)}</h2><ul>${ids.map((id) => JURISDICTIONS.find((x) => x.id === id)).filter(Boolean).map((j) => `<li><a href="${lawUrl(j.id)}"><b>${esc(j.lawShort)}</b><span>${esc(j.short)}</span></a></li>`).join('')}</ul></section>`).join('')}</div>
    <h2>Compared at a glance</h2>
    ${table(['Law', 'Jurisdiction', 'Breach: regulator', 'DPO', 'Transfers'], JURISDICTIONS.map((j) => [lawLink(j), esc(j.short), esc(j.breachShort?.authority), esc(DPO_LABEL[j.dpo?.level] || '—'), j.transfer ? 'Restricted' : 'No general restriction']))}
    ${cta('Find out which of these laws apply to your system', 'Enter where your users are, where data is hosted and who can access it. The applicable laws and their gaps are listed in minutes.')}
    ${guideLinks}`,
}));

// ─────────────────────────── Guides ───────────────────────────

const G = Object.fromEntries(GUIDES.map((g) => [g.slug, g]));
const guide = (slug, description, body) => add(guideUrl(slug), page({ path: guideUrl(slug), title: `${G[slug].title} (${YEAR}) | ${APP}`, description, crumbs: [['Home', '/'], ['Guides', '/guides/'], [G[slug].short]], body }));

guide('privacy-risk-assessment', 'How to carry out a data privacy risk assessment for an IT system in six steps: describe the processing, find the applicable laws, list the gaps, rate each risk by impact and likelihood, plan the fixes. With a worked example and a free tool.', `
  <h1>${esc(G['privacy-risk-assessment'].title)}</h1>
  <p class="standfirst">A data privacy risk assessment answers three questions about an IT system: which data protection rules apply to it, where it falls short, and what to fix first. Here is a method you can follow for any application, from a small web form to a group-wide platform.</p>
  ${cta('Do your risk assessment for free', 'Describe your system once. The tool finds the applicable laws among 26, lists every gap with its legal reference, rates the risks and produces a printable report with the action plan.')}
  <h2>What is a data privacy risk assessment?</h2>
  <p>It is a documented review of how an IT system processes personal data, compared with the obligations of the laws that apply to it. Its output is a list of compliance gaps, each with a risk level and a remediation action. It serves as evidence of accountability: the GDPR (Art. 5(2) and 24), the PIPL (Art. 9 and 51) and most modern laws require organisations to be able to show that they assessed and managed their risks.</p>
  <h3>Risk assessment or DPIA?</h3>
  <p>A <a href="${guideUrl('dpia')}">DPIA</a> is a specific, mandatory exercise for high-risk processing, with a content fixed by law (GDPR Art. 35). A privacy risk assessment is broader and can be done for every system, high-risk or not. In practice the same method covers both: if the assessment shows that the processing meets the high-risk criteria, the report becomes the basis of the DPIA.</p>
  <h2>When should you do one?</h2>
  <ul>
    <li>Before a new system or a major change goes live (new data, new country, new provider, new purpose).</li>
    <li>When the processing is likely to be high risk: sensitive data, children, large scale, profiling, monitoring, new technologies.</li>
    <li>When data starts flowing to another country, or a new law starts applying to you.</li>
    <li>Periodically for existing systems, for example every one to two years, and after a data breach.</li>
  </ul>
  <h2>Step 1: describe the system</h2>
  <p>You cannot assess what you have not described. Write down, in plain language:</p>
  <ul>
    <li>what the system does and for whom, and its stage (project, live, being changed);</li>
    <li>the categories of personal data and of people concerned, and roughly how many;</li>
    <li>the purposes and, for each, the legal basis;</li>
    <li>where the data is collected, hosted, backed up and accessed from, including support teams and providers abroad;</li>
    <li>who receives the data: processors, other group entities, partners, authorities.</li>
  </ul>
  <p>Most gaps are found here, in the answers people hesitate on: "where exactly is the backup?", "who at the vendor can see the data?".</p>
  <h2>Step 2: identify the applicable laws</h2>
  <p>Data protection laws attach to where the people are, where the organisation is established and, for several laws, where the data is processed. A system run from Hong Kong with users in the EU and a support team in India may fall under the PDPO, the GDPR and India's DPDP Act at once. List every law that applies, with the reason. The <a href="/laws/">law library</a> gives the scope of ${JURISDICTIONS.length} laws.</p>
  <h2>Step 3: check the system against each obligation</h2>
  <p>Go through the obligations that matter for an IT system and record, for each, whether the system meets it:</p>
  ${table(['Theme', 'What to check'], [
    ['Lawfulness', 'A valid legal basis for each purpose; a specific condition for sensitive data; consent that can be proven and withdrawn where consent is the basis'],
    ['Transparency', 'People are informed before collection, in a notice that matches what the system really does'],
    ['Minimisation and retention', 'Only the data needed is collected; retention periods are defined and actually applied (deletion or anonymisation)'],
    ['Rights', 'Access, correction, deletion and objection requests can be handled within the legal deadlines'],
    ['Security', 'Access limited to those who need it, encryption, logging, tested backups, security of processors'],
    ['Processors', 'A contract with each provider, with the clauses required by law'],
    ['Cross-border transfers', 'Each flow abroad covered by an adequacy decision or a valid mechanism (contractual clauses, certification, assessment)'],
    ['Breach readiness', 'A procedure able to meet the shortest notification deadline that applies'],
    ['Governance', 'Record of processing updated; DPO, representative or registration where required; impact assessment where required'],
  ])}
  <p>Each "no" or "partly" is a gap. Write it as a fact ("backups are kept 5 years, retention policy says 1 year"), not as an opinion.</p>
  <h2>Step 4: rate each risk</h2>
  <p>Rate every gap on two scales, then multiply them. A four-level scale is enough and avoids false precision:</p>
  ${table(['Level', 'Impact', 'Likelihood'], [
    ['1', 'Minor: warning or isolated complaints', 'Small: only in exceptional circumstances'],
    ['2', 'Significant: regulator inquiry or order, notable complaints', 'Limited: would require circumstances not present today'],
    ['3', 'Critical: sanction, multiple claims, media coverage', 'Medium: plausible within one or two years'],
    ['4', 'Major: heavy fines or processing ban, lasting damage', 'High: expected soon if nothing changes'],
  ])}
  <p>Impact × likelihood gives a score from 1 to 16: 1–2 low, 3–4 medium, 6–9 high, 12–16 critical. Always think of the impact on the <b>people</b> whose data it is (fraud, discrimination, distress, loss of control), not only on the organisation: regulators do.</p>
  <h2>Step 5: plan the fixes</h2>
  <p>Turn each gap into a concrete action, highest risk first. Group actions that close several gaps (one data processing agreement may cover three transfers). Decide who does what and by when, and what risk you accept if an action is postponed. High risks should be closed before go-live; if a high risk remains after the measures, some laws require you to consult the regulator before starting (GDPR Art. 36).</p>
  <h2>Step 6: sign off and keep it alive</h2>
  <p>Have the conclusion validated by the business owner and the DPO or privacy lead, keep the report with your record of processing, and review it when the system changes. An assessment that is never updated stops being evidence and starts being a liability.</p>
  <h2>A short worked example</h2>
  <p>An online tutoring platform based in the EU matches tutors with pupils aged 10 to 17, stores lesson recordings, and uses a video provider in the United States and a support team in another country.</p>
  ${table(['Gap found', 'Impact', 'Likelihood', 'Risk', 'Action'], [
    ["Children's data processed without age checks or parental consent", '3', '3', '9 High', 'Add age assurance and verifiable parental consent below the national age'],
    ['Lesson recordings kept indefinitely', '3', '3', '9 High', 'Set a retention period and automate deletion'],
    ['Transfer to the video provider without a valid mechanism', '3', '3', '9 High', 'Sign standard contractual clauses and document a transfer assessment'],
    ['No procedure for access and deletion requests', '2', '2', '4 Medium', 'Define the process and test it on each data store'],
  ])}
  <p>Because the platform processes children's data on a large scale, the assessment also shows that a DPIA is mandatory.</p>
  <h2>Frequently asked questions</h2>
  <h3>Is a privacy risk assessment mandatory?</h3>
  <p>The exercise as such is not always named in the law, but the obligations behind it are: accountability, security appropriate to the risk, impact assessments for high-risk processing. Without an assessment, you cannot show that you met them.</p>
  <h3>Who should do it?</h3>
  <p>The business owner and the IT team describe the system, the security team assesses the measures, and the DPO or privacy lead checks the legal analysis and the conclusion. Small organisations without a DPO can do it themselves with a structured method.</p>
  <h3>How long does it take?</h3>
  <p>For a typical application, describing the system is the longest part. The analysis is quick once the facts are known, which is why a guided questionnaire helps.</p>
  ${cta('Start your privacy risk assessment', 'Free, no account. Your answers stay in your browser and the report is generated on your device.')}
  ${guideLinks}`);

guide('dpia', 'What a DPIA is, when the GDPR and 25 other laws require one, what it must contain, and a free generator that drafts it from a description of your system.', `
  <h1>${esc(G.dpia.title)}</h1>
  <p class="standfirst">A data protection impact assessment (DPIA) documents how a processing operation could harm people and what you do about it. Here is when it is mandatory, what it must contain, and how to produce one without starting from a blank page.</p>
  ${cta('Generate your DPIA for free', 'Describe your system once. The tool detects the high-risk criteria, the applicable laws and the gaps, and produces a printable assessment you can complete and sign.')}
  <h2>What is a DPIA?</h2>
  <p>Under Article 35 of the GDPR, the controller must assess the impact of a processing operation on the protection of personal data <b>before</b> starting it, whenever the processing is likely to result in a high risk to the rights and freedoms of individuals. The controller must seek the advice of its DPO (Art. 35(2)). If a high residual risk remains after the planned measures, the supervisory authority must be consulted before processing (Art. 36).</p>
  <p>Other laws use different names for similar exercises: privacy impact assessment (PIA), personal information protection impact assessment (PIPIA) in China, or data protection impact assessment under Brazil's LGPD.</p>
  <h2>When is a DPIA required under the GDPR?</h2>
  <p>Article 35(3) makes it mandatory in three cases:</p>
  <ol>
    <li>systematic and extensive evaluation of personal aspects based on automated processing, including profiling, producing legal or similarly significant effects;</li>
    <li>large-scale processing of special categories of data or of criminal convictions data;</li>
    <li>systematic monitoring of a publicly accessible area on a large scale.</li>
  </ol>
  <p>Beyond these cases, the European Data Protection Board's guidelines (WP248) list nine criteria. As a rule of thumb, a processing operation meeting <b>two or more</b> of them requires a DPIA:</p>
  <ul>${HIGH_RISK.map((h) => `<li>${esc(h.label)}</li>`).join('')}</ul>
  <p>Each supervisory authority also publishes a list of processing operations that always require a DPIA (for example the CNIL's list in France).</p>
  <h2>What must a DPIA contain?</h2>
  <p>Article 35(7) sets the minimum content:</p>
  <ol>
    <li>a systematic description of the processing operations and their purposes;</li>
    <li>an assessment of the necessity and proportionality of the processing in relation to the purposes;</li>
    <li>an assessment of the risks to the rights and freedoms of data subjects;</li>
    <li>the measures envisaged to address the risks, including safeguards and security measures.</li>
  </ol>
  <h2>A DPIA template built from your answers</h2>
  <p>The report generated by ${esc(APP)} follows this structure, so it can serve as the basis of your DPIA:</p>
  ${table(['Report section', 'Covers'], [
    ['Description of the system', 'Art. 35(7)(a): purposes, data, people concerned, locations and recipients'],
    ['Applicable laws and privacy questionnaire', 'Art. 35(7)(b): legal bases, minimisation, retention, information and rights'],
    ['Cross-border transfers', 'Art. 35(7)(d): safeguards for each cross-border flow'],
    ['Compliance gaps and risk register', 'Art. 35(7)(c)-(d): each gap rated by impact and likelihood, with the mitigation to carry out'],
  ])}
  <h2>When is an impact assessment required in other countries?</h2>
  ${table(['Law', 'Jurisdiction', 'Requirement', 'Details'], JURISDICTIONS.map((j) => [lawLink(j), esc(j.short), esc(DPIA_LABEL[j.dpia?.level] || '—'), `${esc(j.dpia?.note)}${j.dpia?.ref ? ` <span class="meta">${esc(j.dpia.ref)}</span>` : ''}`]))}
  <h2>Frequently asked questions</h2>
  <h3>Is a DPIA the same as a PIA?</h3>
  <p>In practice, yes: "privacy impact assessment" is the older and more general term. The GDPR uses "data protection impact assessment" and defines its minimum content.</p>
  <h3>Who carries out the DPIA?</h3>
  <p>The controller is responsible. The business owner and IT team usually describe the system, the security team assesses the measures, and the DPO gives advice and checks the conclusion.</p>
  <h3>Does a DPIA have to be updated?</h3>
  <p>Yes. Review it when the processing changes (new data, new country, new provider) and periodically. Exporting your answers lets you update the assessment later instead of starting again.</p>
  ${cta('Draft your DPIA now', 'Nothing is uploaded: the questionnaire and the report are generated in your browser.')}
  ${guideLinks}`);

guide('dpo-requirements', 'Whether you must appoint a data protection officer under the GDPR, PIPL, LGPD, PDPA and 22 other laws, with the triggers and references for each.', `
  <h1>${esc(G['dpo-requirements'].title)}</h1>
  <p class="standfirst">Some laws require every organisation to appoint a data protection officer, others only above a threshold, and some not at all. The table below gives the rule in each of the ${JURISDICTIONS.length} jurisdictions covered.</p>
  <h2>When is a DPO mandatory under the GDPR?</h2>
  <p>Article 37(1) of the GDPR requires a DPO when:</p>
  <ol>
    <li>the processing is carried out by a public authority or body (except courts acting in their judicial capacity);</li>
    <li>the core activities consist of processing operations which, by their nature, scope or purposes, require regular and systematic monitoring of individuals on a large scale;</li>
    <li>the core activities consist of large-scale processing of special categories of data or of criminal convictions data.</li>
  </ol>
  <p>Member State law can add cases. The DPO's contact details must be published and communicated to the supervisory authority (Art. 37(7)).</p>
  <h2>DPO requirements by country</h2>
  ${table(['Law', 'Jurisdiction', 'Requirement', 'Details'], JURISDICTIONS.map((j) => [lawLink(j), esc(j.short), esc(DPO_LABEL[j.dpo?.level] || '—'), `${esc(j.dpo?.note)}${j.dpo?.ref ? ` <span class="meta">${esc(j.dpo.ref)}</span>` : ''}`]))}
  <h2>Representatives for organisations based abroad</h2>
  <p>Separately from the DPO, several laws require organisations without a local establishment to appoint a representative: the GDPR (Art. 27), the UK GDPR (Art. 27), Switzerland's nFADP (Art. 14) and China's PIPL (Art. 53), among others.</p>
  ${cta('Find out whether your system needs a DPO', 'The assessment checks the DPO and representative rules of every applicable law, based on volumes, data categories and countries.')}
  ${guideLinks}`);

const breachCta = (title) => `<section class="cta-box">
  <h2 class="cta-h">${esc(title)}</h2>
  <p>Describe the incident: the assistant weighs the factors for and against notification, applies each law's real threshold, and tells you whether the regulator and the people affected must be notified, by when, who to contact, with a position you can defend. It also drafts the notification.</p>
  <ul class="promise"><li><b>No account needed.</b> Start right away.</li><li><b>Nothing leaves your browser.</b> Details of your incident are never sent to our servers.</li><li><b>Free.</b> Including the draft notification and the printable decision record.</li></ul>
  <a class="btn primary" href="/#/breach">Open the breach assistant</a>
</section>`;

guide('data-breach-notification', 'Data breach or cyberattack: do you have to notify the regulator and the people affected? Thresholds and deadlines under the GDPR (72 hours), PIPL, LGPD, PDPA, CCPA and 21 other laws, plus a free assistant.', `
  <h1>${esc(G['data-breach-notification'].title)}</h1>
  <p class="standfirst">After a cyberattack, a ransomware infection or a misdirected e-mail, the clock starts. Deadlines range from a few hours to "without undue delay", thresholds differ from one law to another, and some laws leave notification voluntary. Here is how to decide, and who to notify in each of the ${JURISDICTIONS.length} jurisdictions covered.</p>
  ${breachCta('Breached? Get your answer now')}
  <h2>Do you have to notify? Four questions</h2>
  <ol>
    <li><b>Is it a personal data breach?</b> Any security incident leading to the accidental or unlawful destruction, loss, alteration, unauthorised disclosure of or access to personal data (GDPR Art. 4(12)). A ransomware attack that only makes data unavailable is a breach too.</li>
    <li><b>When did you become aware?</b> Deadlines run from the moment you are reasonably certain that personal data is affected, not from the end of the investigation. You can notify in phases.</li>
    <li><b>What is the risk for the people concerned?</b> Consider the type of data (identity documents, financial data, credentials, health data), the number of people, whether data was exfiltrated, and whether it was unintelligible (strong encryption, key not compromised). No risk: record it internally. Risk: notify the regulator. High risk: also inform the people affected.</li>
    <li><b>Which laws apply?</b> Those of the countries where the affected people live and where you are established. Each has its own threshold, deadline and regulator: see the table below.</li>
  </ol>
  <h2>Notify by reflex? Not necessarily</h2>
  <p>Most laws do not require you to notify every incident. The GDPR, for instance, exempts breaches "unlikely to result in a risk" (Art. 33(1)), and informing individuals is only required for a high risk (Art. 34(1)), unless the data was unintelligible to the attacker (Art. 34(3)(a)). Over-notifying has costs: regulator follow-up, worried customers, and notifications that dilute the ones that matter. What protects you is not the notification itself, but a documented, reasoned decision: the facts, the factors weighed, and the conclusion, recorded in your breach register (Art. 33(5)).</p>
  <p>Some laws do require every breach to be reported, whatever the risk: India's DPDP Act and China's PIPL. Thresholds also differ: Singapore notifies from 500 people, Japan and Korea from 1,000, Brazil only for a "relevant risk".</p>
  <h2>Cyberattacks: points to watch</h2>
  <ul>
    <li>When attackers had access, exfiltration can rarely be excluded without logs. Without evidence, regulators generally expect you to assume data was copied.</li>
    <li>Restoring from backup addresses availability, not confidentiality: if data may have been copied, the breach is still notifiable.</li>
    <li>Cybersecurity incident regimes apply in parallel to data protection: NIS2 in the EU (early warning to the CSIRT within 24 hours for essential and important entities), DORA in the financial sector, the 4-hour rule in China.</li>
    <li>Processors must alert the controller without undue delay; the controller decides on notification.</li>
  </ul>
  <h2>The GDPR rule: 72 hours</h2>
  <p>Under Article 33 of the GDPR, the controller must notify the competent supervisory authority without undue delay and, where feasible, within 72 hours of becoming aware of a personal data breach, unless the breach is unlikely to result in a risk to individuals. Under Article 34, individuals must be informed without undue delay when the breach is likely to result in a high risk. Every breach must be documented, including those not notified (Art. 33(5)).</p>
  <h2>Notification deadlines by country</h2>
  ${table(['Law', 'Jurisdiction', 'Regulator', 'Individuals', 'Reference'], JURISDICTIONS.map((j) => [lawLink(j), esc(j.short), esc(j.breachShort?.authority), esc(j.breachShort?.individuals), `<span class="meta">${esc(j.breachShort?.ref)}</span>`]))}
  <h2>How to be ready before a breach happens</h2>
  <ul>
    <li>Keep a breach register and a decision tree to qualify incidents quickly (risk or no risk, high risk or not).</li>
    <li>List, for each system, the regulators concerned and the shortest applicable deadline.</li>
    <li>Prepare notification templates for regulators and individuals, in the relevant languages.</li>
    <li>Agree in advance who decides to notify, and make sure processors must alert you immediately (contract clause).</li>
  </ul>
  ${cta('Get the breach matrix for your system', 'The assessment lists every regulator to notify and the deadline that applies, based on where your users are and where your data is hosted.')}
  ${guideLinks}`);

guide('cross-border-data-transfers', 'Rules for transferring personal data abroad under the GDPR, PIPL, LGPD and 23 other laws: adequacy, standard contractual clauses, transfer impact assessments.', `
  <h1>${esc(G['cross-border-data-transfers'].title)}</h1>
  <p class="standfirst">Hosting data abroad, giving remote access to a support team in another country or using a foreign cloud provider are all transfers under most data protection laws. Here is how each law regulates them.</p>
  <h2>Adequacy, safeguards and derogations</h2>
  <p>Most laws follow the same three-step logic, set out in Chapter V of the GDPR:</p>
  <ol>
    <li><b>Adequacy:</b> transfers are free to countries recognised as offering an adequate level of protection.</li>
    <li><b>Appropriate safeguards:</b> otherwise, a transfer mechanism is needed, typically standard contractual clauses (SCCs) or binding corporate rules.</li>
    <li><b>Derogations:</b> explicit consent or necessity for a contract can cover occasional transfers, not the systematic flows of an IT system.</li>
  </ol>
  <h2>What is a transfer impact assessment?</h2>
  <p>Since the Court of Justice's Schrems II judgment (C-311/18, 2020), an exporter relying on SCCs or binding corporate rules must check that the law and practice of the destination country do not prevent the recipient from complying with them. The EDPB's Recommendations 01/2020 describe six steps: know your transfers, identify the transfer tool, assess the destination country's law and practice, adopt supplementary measures if needed, take any procedural steps, and re-evaluate at appropriate intervals. The UK has an equivalent "transfer risk assessment".</p>
  <h2>China: security assessment, standard contract or certification</h2>
  <p>Under the PIPL, personal information can leave mainland China only through a CAC security assessment, the China Standard Contract filed with the provincial CAC, or a certification, unless an exemption of the 2024 Provisions on Cross-Border Data Flows applies. The mechanism depends on volumes: a security assessment is required above 1 million individuals (10,000 for sensitive data) since 1 January of the year. Separate consent and a personal information protection impact assessment are also required. <a href="${lawUrl('CN')}">Read the PIPL summary</a>.</p>
  <h2>Transfer rules by country</h2>
  ${table(['Law', 'Jurisdiction', 'Rule', 'Main mechanisms'], JURISDICTIONS.map((j) => [lawLink(j), esc(j.short), j.transfer ? 'Restricted' : 'No general restriction', esc(j.transfer ? (j.transfer.anyOf || []).filter((m) => !m.weak).map((m) => m.label).join('; ') || 'See the law page' : j.transferNote || '')]))}
  ${cta('Map the transfers of your system', 'The assessment derives every cross-border flow from hosting, remote access and recipients, and tells you which safeguard each one needs.')}
  ${guideLinks}`);

add('/guides/', page({
  path: '/guides/',
  title: `Data protection guides for DPOs and IT teams | ${APP}`,
  description: 'Practical guides: DPIA requirements and template, DPO requirements by country, breach notification deadlines, cross-border transfer rules.',
  crumbs: [['Home', '/'], ['Guides']],
  body: `
    <h1>Guides</h1>
    <p class="standfirst">Practical answers to the questions DPOs and IT teams ask most, across ${JURISDICTIONS.length} data protection laws.</p>
    <div class="gcards">${GUIDES.map((g) => { const [c, icon] = GUIDE_STYLE[g.slug] || ['green', 'guides']; return `<a class="gcard c-${c}" href="${guideUrl(g.slug)}"><span class="ic">${ICON[icon]}</span><b>${esc(g.title)}</b></a>`; }).join('')}</div>
    ${cta('Assess your system for free', `${APP} turns a description of your system into a list of gaps and a complete risk assessment.`)}
    <h2>Laws</h2><ul class="related">${JURISDICTIONS.map((x) => `<li><a href="${lawUrl(x.id)}">${esc(x.lawShort)}</a> <span class="muted small">${esc(x.short)}</span></li>`).join('')}</ul>`,
}));

// ─────────────────────────── Write ───────────────────────────
for (const dir of ['laws', 'guides']) rmSync(join(OUT, dir), { recursive: true, force: true });
for (const { path, html } of pages) {
  const dir = join(OUT, ...path.split('/').filter(Boolean));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), html, 'utf-8');
}
writeFileSync(join(OUT, 'pages.txt'), pages.map((p) => p.path).join('\n') + '\n', 'utf-8');
console.log(`Generated ${pages.length} pages into ${OUT}`);
void LAW_SLUGS;
