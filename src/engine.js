// Compliance engine: turns a system description into applicable laws, transfer flows,
// findings (gaps against data protection obligations) and a risk register.

import { JURISDICTIONS, JUR_BY_ID, COUNTRY_TO_JUR } from './data/jurisdictions.js';
import { countryName } from './data/countries.js';
import { HIGH_RISK, SOURCES, hasProcessors } from './questions.js';

const LARGE = ['100,000 - 1 million', 'More than 1 million'];
// Laws that also restrict exports of data processed by an establishment or hosted on their territory,
// whoever the data subjects are (GDPR Art. 3(1) + Chapter V; same model in the UK and Switzerland).
const EXPORT_BY_TERRITORY = ['EU', 'UK', 'CH'];

// Declared sensitive categories that are "sensitive" under a given law (all of them by default).
export const sensitiveFor = (j, s) => (s.data?.sensitive || []).filter((c) => !j.sensitiveCategories || j.sensitiveCategories.includes(c));

const SEV_WEIGHT = { High: 3, Medium: 2, Low: 1 };
const uniq = (a) => [...new Set(a.filter(Boolean))];

// ─────────────────────────── Scope ───────────────────────────

export function applicableJurisdictions(s) {
  const reasons = {}; // jid -> Set
  const uncovered = {}; // country -> Set(reason)
  const add = (codes, why) => {
    for (const c of codes || []) {
      const jid = COUNTRY_TO_JUR[c];
      if (jid) (reasons[jid] ||= new Set()).add(why);
      else (uncovered[c] ||= new Set()).add(why);
    }
  };
  add(s.geo?.subjects, 'Data subjects located there');
  add(s.geo?.establishments, 'Organisation established there');
  add(s.geo?.hosting, 'Data hosted there');
  const list = JURISDICTIONS.filter((j) => reasons[j.id]).map((j) => ({ j, reasons: [...reasons[j.id]] }));
  return {
    list,
    ids: list.map((x) => x.j.id),
    uncovered: Object.entries(uncovered).map(([c, r]) => ({ code: c, name: countryName(c), reasons: [...r] })),
  };
}

// Jurisdictions whose law protects the data subjects (used for most obligations).
function subjectJurs(s) {
  return uniq([...(s.geo?.subjects || []), ...(s.geo?.establishments || [])].map((c) => COUNTRY_TO_JUR[c])).map((id) => JUR_BY_ID[id]);
}

// ─────────────────────────── Transfers ───────────────────────────

export function transferFlows(s) {
  const dests = {}; // country -> Set(via)
  const addDest = (c, via) => c && (dests[c] ||= new Set()).add(via);
  (s.geo?.hosting || []).forEach((c) => addDest(c, 'hosting'));
  (s.geo?.access || []).forEach((c) => addDest(c, 'remote access'));
  (s.geo?.recipients || []).forEach((r) => r.country && addDest(r.country, `recipient: ${r.name || 'unnamed'}`));

  const territorial = [...(s.geo?.establishments || []), ...(s.geo?.hosting || [])].map((c) => COUNTRY_TO_JUR[c]).filter((id) => EXPORT_BY_TERRITORY.includes(id));
  const origins = uniq([...(s.geo?.subjects || []).map((c) => COUNTRY_TO_JUR[c]), ...territorial]);
  // PIPL volume thresholds (2024 Provisions on Cross-Border Data Flows, Art. 7): CAC security assessment.
  const vol = s.data?.volume;
  const cnSensitive = (s.data?.sensitive || []).length > 0;
  const cacRequired = vol === 'More than 1 million' || (cnSensitive && ['10,000 - 100,000', ...LARGE].includes(vol));
  const flows = [];
  for (const jid of origins) {
    const j = JUR_BY_ID[jid];
    for (const [dest, via] of Object.entries(dests)) {
      if (j.countries.includes(dest)) continue;
      flows.push({ key: `${jid}>${dest}`, from: j, to: dest, toName: countryName(dest), via: [...via], cacRequired: jid === 'CN' && cacRequired });
    }
  }
  return flows;
}

export function flowOptions(flow) {
  const t = flow.from.transfer;
  if (!t) return { anyOf: [], allOf: [] };
  const anyOf = [...(t.anyOf || [])];
  if (t.conditional?.[flow.to]) anyOf.unshift({ id: 'dpf', label: t.conditional[flow.to].replace('Adequate only if', 'Recipient'), ref: 'Adequacy decision' });
  return { anyOf, allOf: t.allOf || [] };
}

export function evaluateFlow(flow, answer = {}) {
  const t = flow.from.transfer;
  const chosen = answer.mechanisms || [];
  if (!t) return { status: 'free', label: 'No restriction', note: flow.from.transferNote || '' };
  if ((t.adequate || []).includes(flow.to)) return { status: 'adequate', label: 'Adequate destination', note: t.adequacyNote || '' };
  const { anyOf, allOf } = flowOptions(flow);
  const okAny = anyOf.length === 0 || chosen.some((id) => anyOf.find((m) => m.id === id));
  const requiredAll = allOf.filter((m) => !m.ifAny || m.ifAny.some((x) => chosen.includes(x)));
  const missingAll = requiredAll.filter((m) => !chosen.includes(m.id));
  const strong = chosen.filter((id) => anyOf.find((m) => m.id === id && !m.weak));
  const onlyWeak = okAny && anyOf.length > 0 && strong.length === 0;
  if (flow.cacRequired && okAny && !chosen.some((id) => ['cac', 'exempt'].includes(id))) {
    missingAll.push({ id: 'cac', label: 'CAC security assessment (volume threshold reached: over 1 million individuals, or over 10,000 for sensitive data, since 1 January)', ref: 'Provisions on Cross-Border Data Flows (2024), Art. 7' });
  }
  if (!okAny || missingAll.length) return { status: 'gap', label: 'Safeguard missing', missingAny: !okAny, missingAll };
  if (onlyWeak) return { status: 'weak', label: 'Relies on a derogation', note: 'Derogations are meant for occasional, non-repetitive transfers. For systematic transfers through an IT system, put in place a standard safeguard (e.g. SCCs).' };
  return { status: 'ok', label: 'Covered' };
}

// ─────────────────────────── High-risk / DPIA ───────────────────────────

export function highRiskCriteria(s) {
  const selected = s.data?.highRisk || [];
  return HIGH_RISK.filter((h) => (h.auto ? h.auto(s) : selected.includes(h.label)) || (h.id === 'adm' && s.data?.adm === 'Yes'));
}

function dpiaRequiredFor(j, s, criteria, flows) {
  const n = criteria.length;
  if (j.id === 'CN') {
    const out = flows.some((f) => f.from.id === 'CN');
    const shares = (s.geo?.recipients || []).length > 0 || hasProcessors(s);
    return (s.data?.sensitive || []).length > 0 || s.data?.adm === 'Yes' || out || shares;
  }
  if (['PH', 'ZA', 'VN'].includes(j.id)) return true;
  if (j.dpia.level === 'mandatory') return n >= 1;
  if (j.dpia.level === 'risk') return n >= 2;
  return false;
}

// ─────────────────────────── Findings ───────────────────────────

export function evaluate(s) {
  const scope = applicableJurisdictions(s);
  const jurs = scope.list.map((x) => x.j);
  const subj = subjectJurs(s).filter(Boolean);
  const law = subj.length ? subj : jurs;
  const flows = s.data?.personal === 'Yes' ? transferFlows(s) : [];
  const criteria = highRiskCriteria(s);
  const findings = [];
  const checks = [];
  const P = s.privacy || {};
  const personal = s.data?.personal === 'Yes';
  const sensitive = (s.data?.sensitive || []).length > 0;

  const refsFor = (key, list = law) => list.filter((j) => j.refs?.[key] && j.refs[key] !== '—').map((j) => ({ id: j.id, ref: `${j.lawShort} ${j.refs[key]}` }));

  // check(): records a control; pushes a finding if it fails.
  const check = (id, ok, sev, finding) => {
    checks.push({ id, ok, w: SEV_WEIGHT[sev] || 1 });
    if (!ok) findings.push({ id, severity: sev, ...finding });
  };
  const answer = (v, { high = 'High', partial = 'Medium' } = {}) => (v === 'Yes' ? null : v === 'Partially' || v === 'In progress' ? partial : v === 'No' ? high : 'Unknown');
  const control = (id, v, area, title, rec, refKey, opts, refJurs = law) => {
    const sev = answer(v, opts);
    if (sev === 'Unknown') {
      findings.push({ id, severity: 'Low', area, title: `${title} — not answered`, detail: 'This question has not been answered; the point cannot be assessed.', recommendation: rec, refs: refsFor(refKey, refJurs), unanswered: true });
      checks.push({ id, ok: false, w: 1 });
      return;
    }
    check(id, !sev, sev || 'Low', { area, title, detail: v === 'Partially' || v === 'In progress' ? 'Partially implemented.' : 'Not implemented.', recommendation: rec, refs: refsFor(refKey, refJurs) });
  };

  if (personal) {
    // Lawfulness
    const bases = s.data?.legalBases || [];
    const lbJurs = law.filter((j) => j.legitimateInterest !== null);
    if (lbJurs.length) check('lawful-basis', bases.length > 0, 'High', {
      area: 'Lawfulness', title: 'No legal basis identified for the processing',
      detail: 'Every processing must rely on a legal basis (or, depending on the law, consent or a statutory exception).',
      recommendation: 'Document the legal basis for each purpose in the record of processing and the privacy notice.', refs: refsFor('lawful', lbJurs),
    });
    if (bases.includes('Legitimate interests')) {
      const noLI = law.filter((j) => j.legitimateInterest === false);
      check('li-unavailable', noLI.length === 0, 'High', {
        area: 'Lawfulness', title: 'Legitimate interests is not a valid basis in some jurisdictions',
        detail: `Not available (or only as narrow statutory exceptions) under: ${noLI.map((j) => `${j.short} (${j.lawShort})`).join(', ')}.`,
        recommendation: 'For data subjects in these jurisdictions, rely on consent, contract performance or another statutory basis; document it per jurisdiction.',
        refs: refsFor('lawful', noLI),
      });
    }
    control('minimisation', P.minimised, 'Principles', 'Data minimisation not demonstrated', 'Review each data field against the purposes; remove unnecessary fields and document a data dictionary.', 'minimisation', { high: 'Medium', partial: 'Low' });
    const indirect = (s.data?.source || []).includes(SOURCES[1]);
    control('notice', P.notice, 'Transparency', 'Data subjects are not (fully) informed', `Publish a privacy notice at the point of collection covering the information required by each applicable law (purposes, legal basis, recipients, transfers, retention, rights, contact).${indirect ? ' Data obtained from other sources must also be disclosed to the people concerned, within a reasonable period (at the latest one month under GDPR Art. 14), unless an exemption applies.' : ''}`, 'notice');
    const deadlines = law.filter((j) => j.dsr?.deadline).map((j) => `${j.short}: ${j.dsr.deadline}`).join(' · ');
    control('rights', P.rights, 'Data subject rights', 'Data subject requests cannot be handled reliably', `Define a request-handling procedure and technical means (search, export, deletion). Applicable deadlines — ${deadlines}.`, 'rights');
    control('rights-tech', P.rightsTech, 'Data subject rights', 'The system cannot reliably find, export, correct or delete one person\'s data', 'Add search by person, export in a common format, correction and deletion (or anonymisation) features covering all tables, files and backups within their cycle.', 'rights', { high: 'Medium', partial: 'Low' });
    control('pbd', P.pbd, 'Principles', 'Privacy by design not embedded in the project', 'Add privacy requirements (minimisation, default settings, access restrictions, retention) to the specifications and acceptance tests.', 'pbd', { high: 'Medium', partial: 'Low' });

    // Consent / special processing
    if (bases.includes('Consent')) {
      control('consent-valid', P.consentObtained, 'Consent', 'Consent is not collected through a clear affirmative action', 'Use unticked opt-in boxes, granular per purpose, separate from terms and conditions.', 'lawful');
      control('consent-proof', P.consentProof, 'Consent', 'Consent cannot be proven', 'Store a consent log: who, when, what was shown (notice version), how, and withdrawals.', 'lawful', { high: 'Medium', partial: 'Low' });
      control('consent-withdraw', P.consentWithdraw, 'Consent', 'Consent cannot be withdrawn easily', 'Provide a withdrawal mechanism as easy as giving consent (account settings, unsubscribe link).', 'lawful');
    }
    const sensJurs = law.filter((j) => sensitiveFor(j, s).length);
    if (sensJurs.length) {
      const cats = uniq(sensJurs.flatMap((j) => sensitiveFor(j, s)));
      control('sensitive', P.sensitiveBasis, 'Sensitive data', `Sensitive data processed without a documented specific condition (${cats.join(', ')})`, `Document the specific condition for each sensitive category (explicit / separate consent, employment law, health purposes, etc.) and apply reinforced security (encryption, restricted access). Sensitive under: ${sensJurs.map((j) => `${j.short} (${sensitiveFor(j, s).length === (s.data.sensitive || []).length ? 'all declared categories' : sensitiveFor(j, s).join(', ')})`).join('; ')}.`, 'sensitive', undefined, sensJurs);
    }
    if (s.data?.minors === 'Yes') {
      const ages = law.filter((j) => j.minors?.age).map((j) => `${j.short}: under ${j.minors.age}`).join(' · ');
      control('minors', P.parentalConsent, 'Children', 'No age-verification / parental-consent mechanism for children', `Implement age assurance and verifiable parental consent where required — ${ages || 'check local ages of consent'}.`, 'lawful');
    }
    if (s.data?.marketing === 'Yes') control('marketing', P.marketingOptOut, 'Direct marketing', 'Marketing preferences cannot be managed', 'Collect opt-in where required (e-mail/SMS to consumers in most jurisdictions) and provide an unsubscribe link in each message.', 'marketing');
    if (s.data?.sellShare === 'Yes' && law.some((j) => j.id === 'US')) control('sell-share', P.sellOptOut, 'Direct marketing', 'No "Do Not Sell or Share" opt-out for California consumers', 'Add a "Do Not Sell or Share My Personal Information" link and honour Global Privacy Control signals.', 'marketing', { high: 'High' });
    if (s.data?.adm === 'Yes') control('adm', P.admSafeguards, 'Automated decisions', 'Automated decisions without adequate safeguards', 'Inform individuals about the logic involved, allow human intervention, and let them contest decisions; assess bias and accuracy of models.', 'adm');
    if (s.data?.cookies === 'Yes') {
      const cookieJurs = law.filter((j) => ['EU', 'UK', 'CH', 'BR', 'TR', 'KR', 'CN'].includes(j.id));
      if (cookieJurs.length) control('cookies', P.cookieConsent, 'Cookies & trackers', 'Non-essential cookies placed without prior consent', 'Deploy a consent banner blocking non-essential trackers until consent, with "Reject all" as visible as "Accept all".', 'cookies');
    }

    // Retention
    control('retention-defined', P.retentionDefined, 'Retention', 'Retention periods are not defined', 'Define a retention schedule per data category and purpose, based on legal requirements and business need.', 'retention');
    control('retention-impl', P.retentionImplemented, 'Retention', 'Data is not deleted or anonymised at the end of the retention period', 'Implement automated purge / anonymisation jobs and evidence their execution.', 'retention');

    // Processors
    if (hasProcessors(s) && P.processorContracts !== 'Not applicable') control('processors', P.processorContracts, 'Processors', 'Data protection clauses missing with processors / service providers', 'Sign data processing agreements covering instructions, confidentiality, security, sub-processors, transfers, assistance, deletion and audit.', 'processor');

    // Governance
    const ropaJurs = refsFor('ropa');
    if (ropaJurs.length) control('ropa', P.ropa, 'Accountability', 'Processing not recorded in the record of processing activities', 'Add this processing to the RoPA (purposes, categories, recipients, transfers, retention, security measures).', 'ropa', { high: 'Medium' });
    const regYes = law.filter((j) => j.registration?.level === 'yes');
    const regCond = law.filter((j) => j.registration?.level === 'conditional');
    if (regYes.length || regCond.length) {
      const ok = P.registration === 'Yes' || P.registration === 'Not applicable';
      check('registration', ok, regYes.length ? 'Medium' : 'Low', {
        area: 'Accountability', title: regYes.length ? 'Regulator registration / filing to complete' : 'Check whether a regulator registration is required',
        detail: [...regYes, ...regCond].map((j) => `${j.short}: ${j.registration.note}`).join('\n'),
        recommendation: 'Complete the required filings and keep evidence.', refs: [...regYes, ...regCond].map((j) => ({ id: j.id, ref: j.lawShort })),
      });
    }
    const big = s.data?.volume === 'More than 1 million';
    const large = LARGE.includes(s.data?.volume);
    const monitoring = criteria.some((c) => c.id === 'monitoring');
    // GDPR Art. 37(1)(b)-(c): core activities = large-scale systematic monitoring or large-scale special categories.
    const gdprDpo = (j) => ['EU', 'UK'].includes(j.id) && large && (monitoring || sensitiveFor(j, s).length > 0);
    const dpoMand = law.filter((j) => j.dpo?.level === 'mandatory' || (j.id === 'CN' && big) || gdprDpo(j));
    // China: the threshold is explicit (1 million individuals), so below it there is nothing to check.
    const dpoCond = law.filter((j) => j.dpo?.level === 'conditional' && !dpoMand.includes(j) && j.id !== 'CN');
    if (dpoMand.length || dpoCond.length) {
      const v = P.dpoAppointed;
      const ok = v === 'Yes';
      check('dpo', ok, dpoMand.length ? (v === 'Partially' ? 'Medium' : 'High') : 'Low', {
        area: 'Accountability', title: dpoMand.length ? 'DPO / privacy officer required but not (fully) designated' : 'Check whether a DPO must be designated',
        detail: [...dpoMand.map((j) => `${j.short} (mandatory${gdprDpo(j) ? ': large-scale processing of special-category data or systematic monitoring' : ''}): ${j.dpo.note}`), ...dpoCond.map((j) => `${j.short} (conditional): ${j.dpo.note}`)].join('\n'),
        recommendation: 'Designate a DPO / privacy officer (or local contact) for each jurisdiction where required and publish the contact details.',
        refs: [...dpoMand, ...dpoCond].map((j) => ({ id: j.id, ref: `${j.lawShort} ${j.dpo.ref}` })),
      });
    }
    const dpiaJurs = law.filter((j) => dpiaRequiredFor(j, s, criteria, flows));
    if (dpiaJurs.length) {
      const v = P.dpia;
      check('dpia', v === 'Yes', v === 'In progress' ? 'Medium' : 'High', {
        area: 'Accountability', title: 'Impact assessment (DPIA / PIA) required',
        detail: `High-risk criteria met: ${criteria.map((c) => c.label).join('; ') || 'none'}.\nRequired under: ${dpiaJurs.map((j) => `${j.short} (${j.dpia.ref})`).join(', ')}.`,
        recommendation: 'Carry out and document a DPIA before go-live (description, necessity and proportionality, risks, measures); this assessment can serve as its basis.',
        refs: dpiaJurs.map((j) => ({ id: j.id, ref: `${j.lawShort} ${j.dpia.ref}` })),
      });
    }
    const breachMandatory = law.some((j) => !/^voluntary/i.test(j.breachShort?.authority || ''));
    control('breach', P.breachProcedure, 'Security incidents', 'No breach response procedure able to meet notification deadlines', 'Set up a breach procedure (detection, qualification, register, notification templates) aligned with the shortest applicable deadline (see the deadlines per law in the Results step, or use the breach assistant).', 'security', breachMandatory ? undefined : { high: 'Medium', partial: 'Low' });
    // Security of processing (GDPR Art. 32 and equivalents): the essentials regulators check after a breach.
    const strict = sensitive || LARGE.includes(s.data?.volume);
    control('security-risk', P.securityRisk, 'Security of processing', 'Security risks not assessed, measures not documented', 'Assess the risks to the data (disclosure, alteration, loss) and document the measures chosen; regulators ask for this evidence after a breach.', 'security', { high: 'Medium', partial: 'Low' });
    control('sec-access', P.secAccess, 'Security of processing', 'Access to personal data is not limited to those who need it', 'Grant access by role on a need-to-know basis, use individual accounts and review access rights at least yearly.', 'security', strict ? undefined : { high: 'Medium', partial: 'Low' });
    control('sec-encryption', P.secEncryption, 'Security of processing', 'Personal data is not encrypted in transit and at rest', 'Encrypt network flows (TLS) and stored data, including backups. Encrypted data that is breached may not need to be notified to individuals (GDPR Art. 34(3)(a)).', 'security', strict ? undefined : { high: 'Medium', partial: 'Low' });
    control('sec-logging', P.secLogging, 'Security of processing', 'Access to personal data is not logged', 'Log who accessed, exported or changed personal data, keep the logs protected for a defined period, and review them; without logs, a breach cannot be detected or scoped.', 'security', { high: 'Medium', partial: 'Low' });

    // Representatives
    const est = s.geo?.establishments || [];
    const repNeeded = [
      { id: 'EU', ok: est.some((c) => JUR_BY_ID.EU.countries.includes(c)), ref: 'GDPR Art. 27' },
      { id: 'UK', ok: est.includes('GB'), ref: 'UK GDPR Art. 27' },
      { id: 'CH', ok: est.includes('CH'), ref: 'nFADP Art. 14' },
      { id: 'CN', ok: est.includes('CN'), ref: 'PIPL Art. 53' },
    ].filter((r) => subj.some((j) => j.id === r.id) && !r.ok && est.length > 0);
    if (repNeeded.length) {
      check('representative', false, 'Medium', {
        area: 'Accountability', title: 'Local representative may be required',
        detail: `Data subjects are located in ${repNeeded.map((r) => JUR_BY_ID[r.id].short).join(', ')} but the organisation is not established there.`,
        recommendation: 'Appoint a local representative / designated contact where the law requires it (thresholds may apply).',
        refs: repNeeded.map((r) => ({ id: r.id, ref: r.ref })),
      });
    }

    // Transfers — evaluated per flow, reported per origin jurisdiction.
    const byOrigin = {};
    for (const flow of flows) {
      const ev = evaluateFlow(flow, s.transfers?.[flow.key]);
      const g = (byOrigin[flow.from.id] ||= { j: flow.from, gaps: [], weak: [] });
      if (ev.status === 'gap') {
        const parts = [];
        if (ev.missingAny) parts.push('no transfer mechanism');
        if (ev.missingAll?.length) parts.push(`missing: ${ev.missingAll.map((m) => `${m.label} (${m.ref})`).join('; ')}`);
        g.gaps.push(`• ${flow.toName} (via ${flow.via.join(', ')}) — ${parts.join('; ')}`);
        checks.push({ id: `transfer-${flow.key}`, ok: false, w: 3 });
      } else if (ev.status === 'weak') {
        g.weak.push(`• ${flow.toName} (via ${flow.via.join(', ')})`);
        checks.push({ id: `transfer-${flow.key}`, ok: false, w: 2 });
      } else {
        checks.push({ id: `transfer-${flow.key}`, ok: true, w: 3 });
      }
    }
    for (const { j, gaps, weak } of Object.values(byOrigin)) {
      const ref = [{ id: j.id, ref: `${j.lawShort} ${j.refs?.transfers || ''}`.trim() }];
      if (gaps.length) {
        const opts = (j.transfer?.anyOf || []).map((m) => m.label).join('; ');
        findings.push({
          id: `transfer-${j.id}`, severity: 'High', area: 'Cross-border transfers',
          title: `Transfers from ${j.short} not covered by the required safeguards (${gaps.length} destination${gaps.length > 1 ? 's' : ''})`,
          detail: `${gaps.join('\n')}${opts ? `\nAccepted mechanisms: ${opts}.` : ''}${j.transfer?.note ? `\n${j.transfer.note}` : ''}`,
          recommendation: 'Put in place one of the accepted mechanisms for each destination and complete the mandatory formalities (see the Transfers step).',
          refs: ref,
        });
      }
      if (weak.length) {
        findings.push({
          id: `transfer-weak-${j.id}`, severity: 'Medium', area: 'Cross-border transfers',
          title: `Transfers from ${j.short} rely only on derogations (${weak.length} destination${weak.length > 1 ? 's' : ''})`,
          detail: `${weak.join('\n')}\nDerogations are meant for occasional, non-repetitive transfers. For systematic transfers through an IT system, put in place a standard safeguard.`,
          recommendation: 'Sign standard contractual clauses (or equivalent) for recurring transfers.', refs: ref,
        });
      }
    }
  }

  // Coverage
  const infos = [];
  if (s.project?.role === 'Processor (on behalf of a client)') infos.push({ id: 'processor-role', title: 'You act as a processor', detail: 'Legal basis, information of individuals, impact assessment and transfers are primarily the client\'s (controller\'s) obligations; this assessment shows whether the processing as a whole complies.', recommendation: 'Share the results with the controller. Your own obligations: follow documented instructions, sign the processing agreement, secure the data, alert the controller of any breach without undue delay, assist with rights requests.' });
  if (scope.uncovered.length) {
    infos.push({ id: 'uncovered', title: 'Jurisdictions not covered by this tool', detail: scope.uncovered.map((u) => `${u.name} (${u.reasons.join(', ').toLowerCase()})`).join(', '), recommendation: 'Have these countries reviewed by a local privacy expert: local data protection, localisation or sector rules may apply.' });
  }
  for (const j of jurs) if (j.note) infos.push({ id: `note-${j.id}`, title: `${j.short}: regulatory update`, detail: j.note });

  const order = { High: 0, Medium: 1, Low: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);

  const total = checks.reduce((a, c) => a + c.w, 0);
  const passed = checks.reduce((a, c) => a + (c.ok ? c.w : c.half ? c.w / 2 : 0), 0);
  const counts = { High: 0, Medium: 0, Low: 0 };
  findings.forEach((f) => counts[f.severity]++);
  const unanswered = findings.filter((f) => f.unanswered).length;
  const conclusion = counts.High > 0 ? 'Non-compliant' : unanswered ? 'Incomplete: unanswered questions' : counts.Medium + counts.Low > 0 ? 'Compliant with marginal gaps' : 'Compliant';

  return { scope, jurs, flows, criteria, findings, infos, counts, conclusion, score: total ? Math.round((passed / total) * 100) : 0 };
}

// ─────────────────────────── Risk scale (impact × likelihood) ───────────────────────────

export const IMPACT = ['', 'Minor', 'Significant', 'Critical', 'Major'];
export const LIKELIHOOD = ['', 'Small', 'Limited', 'Medium', 'High'];
export function riskLevel(i, l) {
  const v = (Number(i) || 0) * (Number(l) || 0);
  if (v >= 12) return 'Critical';
  if (v >= 6) return 'High';
  if (v >= 3) return 'Medium';
  return v ? 'Low' : '—';
}
export function defaultRisk(f) {
  return f.severity === 'High' ? { impact: 3, likelihood: 3 } : f.severity === 'Medium' ? { impact: 2, likelihood: 2 } : { impact: 1, likelihood: 2 };
}
