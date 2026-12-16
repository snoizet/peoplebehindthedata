// Reference test assessments for the compliance engine (GDPR, PIPL, PDPO).
// Run in the browser console of the dev site:  const t = await import('/tools/test_cases.js'); await t.run()
// Each case lists what a privacy lawyer expects; run() reports any mismatch.
const allIn = { minimised: 'Yes', ropa: 'No', notice: 'Yes', rights: 'Yes', pbd: 'Yes', retentionDefined: 'Yes', retentionImplemented: 'Yes', processorContracts: 'Yes', registration: 'Yes', breachProcedure: 'Yes', securityRisk: 'Yes', secAccess: 'Yes', secEncryption: 'Yes', secLogging: 'Yes', rightsTech: 'Yes', sensitiveBasis: 'Yes', marketingOptOut: 'Yes', dpoAppointed: 'No', dpia: 'No' };
const base = (o) => ({ meta: { id: 't' }, project: { name: o.name, organisation: 'Test Co', processors: o.processors || '' }, data: { personal: 'Yes', legalBases: ['Performance of a contract'], sensitive: [], minors: 'No', volume: '10,000 - 100,000', marketing: 'No', sellShare: 'No', adm: 'No', cookies: 'No', highRisk: [], ...o.data }, geo: { recipients: [], access: [], ...o.geo }, privacy: { ...allIn, ...o.privacy }, transfers: o.transfers || {}, risks: {} });

export const CASES = [
  {
    name: 'GDPR — French HR system with health data, support from India, US vendor',
    s: base({ name: 'G1', data: { legalBases: ['Legitimate interests', 'Legal obligation'], sensitive: ['Health or medical data'], volume: '100,000 - 1 million', subjects: ['Employees / contractors'] }, geo: { subjects: ['FR', 'DE'], establishments: ['FR'], hosting: ['FR'], access: ['IN'], recipients: [{ name: 'US payroll vendor', country: 'US', role: 'Processor' }] } }),
    expect: { has: ['transfer-EU', 'dpia', 'dpo'], not: ['li-unavailable', 'representative'], sev: { dpo: 'High', 'transfer-EU': 'High' }, flows: ['EU>IN', 'EU>US'] },
  },
  {
    name: 'GDPR — EU-established company serving only non-EU customers, support from India',
    s: base({ name: 'G2', geo: { subjects: ['JP', 'BR'], establishments: ['DE'], hosting: ['DE'], access: ['IN'] } }),
    expect: { has: ['transfer-EU'], flows: ['EU>IN'], notFlows: ['EU>JP'] },
  },
  {
    name: 'GDPR — payment card data only (not an Art. 9 category)',
    s: base({ name: 'G3', data: { sensitive: ['Financial account / payment card data'] }, privacy: { sensitiveBasis: 'No' }, geo: { subjects: ['FR'], establishments: ['FR'], hosting: ['FR'] } }),
    expect: { not: ['sensitive', 'transfer-EU'] },
  },
  {
    name: 'PIPL — 2 million Chinese consumers, standard contract only, support from Singapore',
    s: base({ name: 'C1', processors: 'Cloud provider', data: { legalBases: ['Consent', 'Legitimate interests'], volume: 'More than 1 million', sensitive: ['Financial account / payment card data'] }, privacy: { consentObtained: 'Yes', consentProof: 'Yes', consentWithdraw: 'Yes' }, geo: { subjects: ['CN'], establishments: ['CN'], hosting: ['CN'], access: ['SG'], recipients: [{ name: 'HK group entity', country: 'HK', role: 'Group entity' }] }, transfers: { 'CN>SG': { mechanisms: ['cnscc', 'sepconsent', 'pipia'] }, 'CN>HK': { mechanisms: ['cnscc', 'sepconsent', 'pipia'] } } }),
    expect: { has: ['li-unavailable', 'dpia', 'dpo', 'transfer-CN', 'ropa'], sev: { dpo: 'High', 'transfer-CN': 'High' }, refs: { ropa: 'PIPL Art. 56' } },
  },
  {
    name: 'PIPL — small volume, contract necessity exemption',
    s: base({ name: 'C2', data: { volume: '1,000 - 10,000' }, geo: { subjects: ['CN'], establishments: ['CN'], hosting: ['CN'], access: ['FR'] }, transfers: { 'CN>FR': { mechanisms: ['exempt', 'sepconsent', 'pipia'] } } }),
    expect: { not: ['transfer-CN', 'dpo'] },
  },
  {
    name: 'PDPO — Hong Kong retailer, HKID numbers, backups in Singapore, marketing without consent',
    s: base({ name: 'H1', data: { legalBases: [], sensitive: ['Government ID numbers (passport, national ID, SSN)'], marketing: 'Yes' }, privacy: { marketingOptOut: 'No', breachProcedure: 'No', sensitiveBasis: 'No' }, geo: { subjects: ['HK'], establishments: ['HK'], hosting: ['HK', 'SG'] } }),
    expect: { has: ['marketing', 'breach'], not: ['lawful-basis', 'sensitive', 'dpia', 'dpo', 'transfer-HK'], sev: { breach: 'Medium', marketing: 'High' } },
  },
];

export async function run() {
  const { evaluate } = await import('/src/engine.js');
  const out = [];
  for (const c of CASES) {
    const R = evaluate(c.s);
    const ids = R.findings.map((f) => f.id);
    const errs = [];
    for (const id of c.expect.has || []) if (!ids.includes(id)) errs.push(`missing ${id}`);
    for (const id of c.expect.not || []) if (ids.includes(id)) errs.push(`unexpected ${id}`);
    for (const [id, sev] of Object.entries(c.expect.sev || {})) { const f = R.findings.find((x) => x.id === id); if (f && f.severity !== sev) errs.push(`${id} is ${f.severity}, expected ${sev}`); }
    for (const [id, ref] of Object.entries(c.expect.refs || {})) { const f = R.findings.find((x) => x.id === id); if (f && !f.refs.some((r) => r.ref === ref)) errs.push(`${id} refs ${f.refs.map((r) => r.ref).join('|')}, expected ${ref}`); }
    const keys = R.flows.map((f) => f.key);
    if (c.expect.flows) for (const k of c.expect.flows) if (!keys.includes(k)) errs.push(`missing flow ${k}`);
    if (c.expect.flows && !c.expect.flows.length && keys.length) errs.push(`unexpected flows ${keys}`);
    for (const k of c.expect.notFlows || []) if (keys.includes(k)) errs.push(`unexpected flow ${k}`);
    out.push({ case: c.name, ok: !errs.length, errs, findings: R.findings.map((f) => `${f.severity} ${f.id}: ${f.title}`) });
  }
  return out;
}
