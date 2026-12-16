// Printable Data Privacy Risk Assessment report: overview, system description, applicable laws,
// transfers, compliance gaps (one card each) and action plan.
import { CONFIG } from './config.js';
import { countryName } from './data/countries.js';
import { VERIFIED_ON } from './data/jurisdictions.js';
import { STEPS } from './questions.js';
import { evaluateFlow, riskLevel, defaultRisk, IMPACT, LIKELIHOOD } from './engine.js';

export function renderReport(A, R, esc) {
  const p = A.project || {};
  const d = A.data || {};
  const v = (x) => (Array.isArray(x) ? (x.length ? x.join(', ') : 'None') : x || '—');
  const kv = (rows) => `<div class="kv">${rows.map(([k, val]) => `<div>${esc(k)}</div><div>${esc(v(val))}</div>`).join('')}</div>`;
  const countries = (arr) => (arr || []).map(countryName).join(', ') || '—';
  const today = new Date().toISOString().slice(0, 10);

  // Questionnaire answers, generated from the step definitions.
  const answers = (stepId) => {
    const step = STEPS.find((s) => s.id === stepId);
    const rows = [];
    for (const sec of step.sections) {
      if (sec.showIf && !sec.showIf(A)) continue;
      for (const f of sec.fields) {
        if (f.showIf && !f.showIf(A)) continue;
        if (['countries', 'recipients'].includes(f.type) || f.key.startsWith('project.')) continue;
        const val = f.key.split('.').reduce((o, k) => o?.[k], A);
        rows.push(`<tr><td style="width:55%">${esc(f.label)}</td><td>${esc(v(val))}</td></tr>`);
      }
    }
    return rows.length ? `<table><thead><tr><th>Question</th><th>Response</th></tr></thead><tbody>${rows.join('')}</tbody></table>` : '';
  };

  const pad = (n) => String(n).padStart(2, '0');
  const RANK = { Low: 1, Medium: 2, High: 3, Critical: 4 };
  const riskOf = (f) => risks.find((x) => x.f === f);
  const gapCard = (f, i) => {
    const lines = String(f.detail || '').split('\n').map((l) => l.replace(/^•\s*/, '').trim()).filter(Boolean);
    const rk = riskOf(f);
    return `<section class="gap avoid">
      <div class="gap-h"><span class="mono">G${pad(i + 1)}</span><span class="pill sev-${f.severity}">${f.severity}</span><b>${esc(f.title)}</b></div>
      <dl>
        ${lines.length ? `<dt>Finding</dt><dd>${lines.length > 1 ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : esc(lines[0])}</dd>` : ''}
        <dt>Action</dt><dd>${esc(rk ? actionText(rk) : f.recommendation)}</dd>
        ${rk ? `<dt>Risk</dt><dd>${esc(IMPACT[rk.r.impact])} impact × ${esc(LIKELIHOOD[rk.r.likelihood]).toLowerCase()} likelihood = <span class="pill risk-${rk.lvl}">${rk.lvl}</span></dd>` : ''}
        ${(f.refs || []).length ? `<dt>Law</dt><dd class="refs">${esc(f.refs.map((r) => r.ref).join(' · '))}</dd>` : ''}
      </dl>
    </section>`;
  };

  const risks = R.findings.filter((f) => !f.unanswered).map((f, i) => {
    const r = { ...defaultRisk(f), ...(A.risks?.[f.id] || {}) };
    return { i: i + 1, f, r, lvl: riskLevel(r.impact, r.likelihood) };
  });
  // Action plan: one row per distinct action (identical remediations are merged), highest risk first.
  // References to screens of the tool are dropped: they mean nothing on paper.
  const actionText = (x) => String(x.r.plan || x.f.recommendation || '').replace(/\s*\((?:see|use) [^)]*\b(?:step|assistant)\b[^)]*\)/gi, '').trim();
  const actions = [];
  for (const x of [...risks].sort((a, b) => (RANK[b.lvl] || 0) - (RANK[a.lvl] || 0) || a.i - b.i)) {
    const text = actionText(x);
    let g = actions.find((y) => y.text === text);
    if (!g) actions.push(g = { text, items: [], lvl: x.lvl });
    g.items.push(x);
  }

  return `<article class="report">
  <div class="cover">
    <div class="eyebrow">data privacy risk assessment · ${today}</div>
    <h1>${esc(p.name || 'Untitled system')}</h1>
    ${kv([['Organisation', p.organisation], ['Role', p.role || 'Controller'], ['Business owner', p.owner], ['DPO / privacy contact', p.dpo], ['Assessed by', p.assessor], ['Stage', p.status], ['Report date', today]].filter(([k, v]) => v || !['Organisation', 'Business owner', 'DPO / privacy contact', 'Assessed by'].includes(k)))}
  </div>

  <h2><span class="no">01</span>Conclusion</h2>
  <p><b style="font-size:1.1rem">${esc(R.conclusion)}.</b> Score ${R.score}/100. ${R.counts.High} high, ${R.counts.Medium} medium and ${R.counts.Low} low-severity gaps.</p>
  <p>Applicable laws: ${esc(R.jurs.map((j) => `${j.short} (${j.lawShort})`).join(', ') || 'none identified')}.</p>
  ${R.infos.map((i) => `<p class="small"><b>${esc(i.title)}:</b> ${esc(i.detail)} ${esc(i.recommendation || '')}</p>`).join('')}
  ${R.counts.High ? '<p>High-severity gaps should be remediated before go-live, or as soon as possible if the system is already live.</p>' : ''}

  <h2><span class="no">02</span>Description of the system</h2>
  <h3>Purpose of the system</h3><p class="pre">${esc(p.description || '—')}</p>
  <h3>Personal data</h3>
  ${kv([['Personal data processed', d.personal], ['Data categories', d.categories], ['Data subjects', d.subjects], ['Sensitive data', d.sensitive], ['Children\'s data', d.minors], ['Number of data subjects', d.volume], ['Sources', d.source], ['Purposes', d.purposes], ['Legal bases', d.legalBases]])}
  <h3>Locations and data flows</h3>
  ${kv([['Data subjects located in', countries(A.geo?.subjects)], ['Hosting', countries(A.geo?.hosting)], ['Remote access from', countries(A.geo?.access)], ['Establishments', countries(A.geo?.establishments)]])}
  ${(A.geo?.recipients || []).length ? `<table><thead><tr><th>Recipient</th><th>Country</th><th>Role</th></tr></thead><tbody>${A.geo.recipients.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(countryName(r.country))}</td><td>${esc(r.role)}</td></tr>`).join('')}</tbody></table>` : ''}

  <h2><span class="no">03</span>Applicable data protection laws</h2>
  <table><thead><tr><th>Jurisdiction</th><th>Law</th><th>Authority</th><th>Why it applies</th></tr></thead><tbody>
  ${R.scope.list.map(({ j, reasons }) => `<tr><td><b>${esc(j.short)}</b></td><td>${esc(j.law)}</td><td class="small">${esc(j.authority)}</td><td class="small">${esc(reasons.join('; '))}</td></tr>`).join('')}
  </tbody></table>
  ${R.scope.uncovered.length ? `<p class="small">Not covered (manual review required): ${esc(R.scope.uncovered.map((u) => u.name).join(', '))}.</p>` : ''}

  <h2><span class="no">04</span>Privacy questionnaire</h2>
  ${d.personal === 'Yes' ? answers('purposes') + answers('privacy') : '<p>The system does not process personal data.</p>'}

  <h2><span class="no">05</span>Cross-border transfers</h2>
  ${R.flows.length ? `<table><thead><tr><th>Flow</th><th>Via</th><th>Safeguards in place</th><th>Assessment</th></tr></thead><tbody>${R.flows.map((f) => {
    const ans = A.transfers?.[f.key] || {};
    const ev = evaluateFlow(f, ans);
    const all = [...(f.from.transfer?.anyOf || []), ...(f.from.transfer?.allOf || []), { id: 'dpf', label: 'Data Privacy Framework certification' }];
    const mech = (ans.mechanisms || []).map((id) => all.find((m) => m.id === id)?.label || id).join('; ');
    return `<tr class="avoid"><td><b>${esc(f.from.short)} → ${esc(f.toName)}</b><div class="small">${esc(f.from.lawShort)}</div></td><td class="small">${esc(f.via.join(', '))}</td><td class="small">${esc(mech || (ev.status === 'adequate' || ev.status === 'free' ? ev.note : 'None'))}</td><td><span class="pill st-${ev.status}">${esc(ev.label)}</span></td></tr>`;
  }).join('')}</tbody></table>` : '<p>No cross-border transfer identified.</p>'}

  <h2><span class="no">06</span>Compliance gaps</h2>
  ${R.findings.length ? `<p>${R.findings.length} gap${R.findings.length > 1 ? 's' : ''}: ${R.counts.High} high, ${R.counts.Medium} medium, ${R.counts.Low} low severity. Each gap states what was found, what to do, and the provisions concerned.</p>
  ${R.findings.map((f, i) => gapCard(f, i)).join('')}` : '<p>No gap identified.</p>'}

  <h2><span class="no">07</span>Action plan</h2>
  ${risks.length ? `<p>${actions.length} action${actions.length > 1 ? 's' : ''} closing ${risks.length} gap${risks.length > 1 ? 's' : ''}, highest risk first. Residual risk = impact × likelihood (scales below).</p>
  <table class="plan"><thead><tr><th>#</th><th>Action</th><th>Risk</th></tr></thead><tbody>
  ${actions.map((g, n) => `<tr class="avoid"><td class="mono">A${pad(n + 1)}</td><td><b>${esc(g.text)}</b><div class="small muted">Closes ${g.items.map((x) => `G${pad(x.i)}`).join(', ')}: ${esc(g.items.length > 1 && g.items.every((x) => x.f.area === g.items[0].f.area) ? `${g.items.length} ${g.items[0].f.area.toLowerCase()} gaps` : g.items.map((x) => x.f.title).join(' · '))}</div></td><td><span class="pill risk-${g.lvl}">${g.lvl}</span></td></tr>`).join('')}
  </tbody></table>` : '<p>No action required.</p>'}
  <h3>Rating scales</h3>
  <dl class="scale avoid">
    <dt>Impact</dt><dd>1 Minor: warning or isolated complaints · 2 Significant: regulator inquiry or order, notable complaints · 3 Critical: sanction, multiple claims, media coverage · 4 Major: heavy fines or processing ban, lasting reputational damage.</dd>
    <dt>Likelihood</dt><dd>1 Small: only in exceptional circumstances · 2 Limited: would require circumstances not present today · 3 Medium: plausible within one or two years · 4 High: expected soon if nothing changes.</dd>
  </dl>

  <p class="disclaimer">Prepared with ${esc(CONFIG.appName)} on ${today}. Legal content verified on ${VERIFIED_ON}. This assessment rests on the facts declared by the assessor and on summaries of the laws listed. It is not legal advice and must be reviewed by the DPO or legal counsel. Jurisdictions outside the tool's coverage are flagged for manual review.</p>
  </article>`;
}
