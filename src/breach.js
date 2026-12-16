// Personal data breach triage: risk assessment, then, for each applicable law, whether the regulator and
// the individuals must be notified, by when, and how. Pure functions (no DOM), testable under Node.
// Rules summarise the provisions cited in src/data/jurisdictions.js (breachShort / breach), verified on VERIFIED_ON.
import { COUNTRY_TO_JUR, JUR_BY_ID } from './data/jurisdictions.js';

export const KINDS = ['Data disclosed, copied or accessed', 'Data altered or corrupted', 'Data lost, deleted or unavailable (e.g. ransomware)'];
export const CAUSES = ['Cyberattack (intrusion, ransomware, automated or AI-driven attack)', 'Phishing or stolen credentials', 'Human error (misdirected e-mail, misconfiguration, wrong recipient)', 'Lost or stolen device or documents', 'Malicious insider', 'Failure at a processor / supplier', 'Unknown'];
export const EXFIL = ['Yes, confirmed', 'Possible, cannot be excluded', 'No, verified from logs'];
export const CATS = [
  'Identity and contact details',
  'Government ID numbers (passport, national ID, social security)',
  'Financial or payment card data',
  'Login credentials (passwords, tokens, keys)',
  'Health, genetic or biometric data',
  'Other sensitive data (religion, sexual life, union, political, criminal records)',
  "Children's data",
  'Precise location data',
  'Content of communications (e-mails, messages, documents)',
];
export const VOLUMES = ['Fewer than 100', '100 - 499', '500 - 999', '1,000 - 9,999', '10,000 - 99,999', '100,000 - 1 million', 'More than 1 million'];
const VOL_MIN = [1, 100, 500, 1000, 10000, 100000, 1000000];
export const MITIGATIONS = [
  'Data was encrypted with a strong algorithm and the key was not compromised',
  'Data restored from backup, nothing permanently lost',
  'Data retrieved or deleted by the recipient before any use (confirmed in writing)',
  'Data was already publicly available',
];
export const ROLES = ['Controller (we decide why the data is processed)', 'Processor (we process it for a client)'];
export const RISKS = ['Unlikely to result in a risk', 'Risk to individuals', 'High risk to individuals'];

const has = (arr, i, list) => (arr || []).includes(list[i]);

// ─────────────────────────── Risk ───────────────────────────
export function assessRisk(b) {
  const kinds = b.kinds?.length ? b.kinds : [KINDS[0]];
  const conf = kinds.includes(KINDS[0]);
  const cats = b.cats || [];
  const n = VOL_MIN[VOLUMES.indexOf(b.volume)] || 0;
  const encrypted = has(b.mitig, 0, MITIGATIONS);
  const restored = has(b.mitig, 1, MITIGATIONS);
  const retrieved = has(b.mitig, 2, MITIGATIONS);
  const isPublic = has(b.mitig, 3, MITIGATIONS);
  const malicious = [0, 1, 4].some((i) => b.cause === CAUSES[i]);
  const exfil = b.exfil === EXFIL[2] ? 'no' : b.exfil === EXFIL[0] ? 'yes' : 'maybe';
  const sensitiveCats = cats.filter((c) => CATS.indexOf(c) >= 1 && CATS.indexOf(c) !== 7);
  const special = cats.some((c) => [4, 5].includes(CATS.indexOf(c)));

  // Confidentiality protected when data is unintelligible, retrieved, public, or provably not exfiltrated.
  const confSafe = !conf || encrypted || retrieved || (isPublic && !sensitiveCats.length) || exfil === 'no';
  const availSafe = !kinds.includes(KINDS[2]) || restored;
  const integSafe = !kinds.includes(KINDS[1]) || restored;

  const reasons = [];
  let level;
  if (confSafe && availSafe && integSafe) {
    level = 0;
    if (conf && encrypted) reasons.push('the data is unintelligible to whoever accessed it (strong encryption, key safe)');
    if (conf && retrieved) reasons.push('the data was retrieved or deleted before any use');
    if (conf && exfil === 'no') reasons.push('logs show that no data left your systems');
    if (conf && isPublic) reasons.push('the data was already public');
    if (!availSafe || restored) reasons.push('the data was restored from backup');
  } else {
    level = 1;
    if (sensitiveCats.length) reasons.push(`sensitive categories are involved (${sensitiveCats.map((c) => c.split(' (')[0].toLowerCase()).join(', ')})`);
    if (malicious && conf && exfil !== 'no') reasons.push('the breach is malicious and data may be in the hands of attackers');
    if (n >= 100000 && conf) reasons.push('a very large number of people is affected');
    if (!availSafe) reasons.push('data is lost or unavailable and has not been restored');
    if (sensitiveCats.length || (malicious && conf && exfil !== 'no' && n >= 1000) || (n >= 100000 && conf)) level = 2;
    if (!reasons.length) reasons.push('personal data has been exposed and the risk cannot be ruled out');
  }
  // Factors weighed, for and against notification (EDPB Guidelines 9/2022 and 01/2021 on breach examples).
  const pro = [];
  const con = [];
  const label = (c) => c.split(' (')[0].toLowerCase();
  if (sensitiveCats.length) pro.push(`Data that can cause serious harm if misused: ${sensitiveCats.map(label).join(', ')}.`);
  else if (cats.length) con.push(`Only ${cats.map(label).join(', ')}: limited potential for harm on its own.`);
  if (malicious) pro.push('Malicious act: the data is in the hands of people intending to use it.');
  else if (b.cause && b.cause !== CAUSES[6]) con.push('No malicious intent: accidental incident.');
  if (conf && exfil === 'yes') pro.push('Data confirmed to have left your systems.');
  if (conf && exfil === 'maybe' && !retrieved && !encrypted) pro.push('Exfiltration cannot be excluded: without logs proving otherwise, regulators assume data was copied.');
  if (conf && exfil === 'no') con.push('Logs show that no data left your systems.');
  if (n >= 10000) pro.push(`Large number of people affected (${b.volume}).`);
  else if (n && n < 100) con.push(`Few people affected (${b.volume.toLowerCase()}).`);
  if (kinds.includes(KINDS[2]) && !restored) pro.push('Data lost or unavailable, not restored: people may be deprived of a service or of their records.');
  if (kinds.includes(KINDS[1]) && !restored) pro.push('Data altered and not restored: decisions may rely on wrong data.');
  if (encrypted) con.push('Data unintelligible to whoever accessed it (strong encryption, key not compromised): GDPR Art. 34(3)(a).');
  if (retrieved) con.push('Data retrieved or deleted before any use, confirmed in writing.');
  if (isPublic) con.push('Data was already publicly available.');
  if (restored) con.push('Data restored from backup, nothing permanently lost.');
  return { level, computed: level, reasons, pro, con, conf, n, malicious, exfil, encrypted, special, cats, sensitiveCats, kinds };
}

// The position to record in the breach register, given the risk level retained.
export const POSITION = [
  'Not notifying is defensible under laws with a risk threshold (GDPR, UK GDPR, Thailand, Singapore, Australia, Canada…): the breach is unlikely to result in a risk for the people concerned. Record the facts, the factors above and this conclusion in your breach register; the regulator can ask for it. Laws that require notification of every breach (India, China) still apply.',
  'Notify the regulators whose threshold is met, within their deadlines. Informing the people concerned is not required where the law reserves it for high risk: record why you consider the risk is not high.',
  'Notify the regulators and inform the people concerned, so they can protect themselves (change passwords, watch for phishing or fraud). Delaying would be hard to defend.',
];

// ─────────────────────────── Deadlines ───────────────────────────
export function addBusinessDays(d, days) {
  const r = new Date(d);
  let left = days;
  while (left > 0) { r.setDate(r.getDate() + 1); if (r.getDay() !== 0 && r.getDay() !== 6) left--; }
  return r;
}
export function due(aware, dl) {
  if (!aware || !dl) return null;
  const t = new Date(aware);
  if (Number.isNaN(t.getTime())) return null;
  if (dl.hours != null) return new Date(t.getTime() + dl.hours * 3600e3);
  if (dl.days != null) return new Date(t.getTime() + dl.days * 86400e3);
  if (dl.bdays != null) return addBusinessDays(t, dl.bdays);
  return null;
}

// ─────────────────────────── Rules per law ───────────────────────────
// reg / ind: { must: true | false | 'voluntary' | 'check', when: text, dl?: {hours|days|bdays}, why: text }
const H72 = { hours: 72 };
const R = (x) => x;

const RULES = {
  EU: (r) => ({
    reg: r.level >= 1 ? { must: true, when: 'Without undue delay and within 72 hours of becoming aware', dl: H72, why: 'the breach is likely to result in a risk' } : { must: false, why: 'unlikely to result in a risk (Art. 33(1)); document it in your breach register' },
    ind: r.level >= 2 ? { must: true, when: 'Without undue delay', why: 'high risk to individuals (Art. 34(1))' } : { must: false, why: 'no high risk' },
    how: 'Online form of the lead supervisory authority if you have a main establishment in the EU (one-stop shop, Art. 56); otherwise the authority of each Member State where affected people live. Information may be provided in phases (Art. 33(4)).',
  }),
  UK: (r) => ({
    reg: r.level >= 1 ? { must: true, when: 'Within 72 hours of becoming aware', dl: H72, why: 'the breach is likely to result in a risk' } : { must: false, why: 'unlikely to result in a risk; record it internally' },
    ind: r.level >= 2 ? { must: true, when: 'Without undue delay', why: 'high risk to individuals' } : { must: false, why: 'no high risk' },
    how: 'ICO online personal data breach report form, or by telephone to the ICO helpline.',
  }),
  CN: (r) => ({
    reg: { must: true, when: 'Immediately. Within 4 hours for incidents graded "relatively serious" or above, 1 hour for critical information infrastructure operators', dl: { hours: 4 }, why: 'PIPL Art. 57 covers breaches that have occurred or may occur; the deadline shown is the 4-hour rule, check the incident grade' },
    ind: r.level >= 1 ? { must: true, when: 'Immediately', why: 'unless the measures taken effectively avoid harm (Art. 57)' } : { must: false, why: 'the measures taken effectively avoid harm; the authority may still require it' },
    how: 'Cyberspace administration (CAC) at the relevant level and the sector regulator, using the reporting channels of the National Cybersecurity Incident Reporting Measures.',
  }),
  HK: () => ({
    reg: { must: 'voluntary', when: 'As soon as practicable (recommended)', why: 'no legal obligation yet; the PCPD strongly recommends notification. A reform introducing mandatory notification was announced on 30 Nov 2026' },
    ind: { must: 'voluntary', when: 'As soon as practicable (recommended)', why: 'recommended where there is a real risk of harm' },
    how: 'PCPD data breach notification form (online, e-mail or in person).',
  }),
  IN: () => ({
    reg: { must: true, when: 'Intimation without delay, then a detailed report within 72 hours', dl: H72, why: 'every personal data breach must be reported to the Data Protection Board' },
    ind: { must: true, when: 'Without delay', why: 'every affected Data Principal must be informed' },
    how: 'Data Protection Board of India, through its digital reporting channel (DPDP Rules 2025, Rule 7).',
  }),
  JP: (r) => {
    const wrongful = r.malicious;
    const reportable = !r.encrypted && (r.special || r.cats.includes(CATS[2]) || wrongful || r.n > 1000);
    return {
      reg: reportable ? { must: true, when: `Preliminary report promptly (PPC guidance: about 3-5 days; deadline shown: 3 days), final report within ${wrongful ? 60 : 30} days`, dl: { days: 3 }, why: [r.special && 'special-care data', r.cats.includes(CATS[2]) && 'risk of financial damage', wrongful && 'committed for a wrongful purpose', r.n > 1000 && 'more than 1,000 people'].filter(Boolean).join(', ') } : { must: false, why: 'none of the reportable cases applies (special-care data, financial damage, wrongful purpose, more than 1,000 people)' },
      ind: reportable ? { must: true, when: 'Promptly', why: 'the breach is reportable' } : { must: false, why: 'the breach is not reportable' },
      how: 'Personal Information Protection Commission (PPC) online report form, or the sector ministry when the PPC has delegated its powers.',
    };
  },
  PH: (r) => {
    const cats = r.special || [1, 2, 3].some((i) => r.cats.includes(CATS[i]));
    const ok = cats && r.exfil !== 'no' && r.level >= 2;
    return {
      reg: ok ? { must: true, when: 'Within 72 hours of knowledge', dl: H72, why: 'sensitive or identity-fraud data, likely acquired, real risk of serious harm' } : { must: false, why: 'the three conditions (sensitive or identity-fraud data, likely acquired, real risk of serious harm) are not all met' },
      ind: ok ? { must: true, when: 'Within 72 hours', why: 'same conditions as for the NPC' } : { must: false, why: 'conditions not met' },
      how: 'National Privacy Commission (NPC) Data Breach Notification Management System.',
    };
  },
  TW: (r) => ({
    reg: { must: 'check', when: 'Per the rules of your sector regulator', why: 'notification to the authority depends on sector regulations' },
    ind: r.conf && r.level >= 1 ? { must: true, when: 'Promptly after investigation', why: 'personal data was stolen, leaked or altered (Art. 12)' } : { must: false, why: 'no data stolen, leaked or altered' },
    how: 'Your sector competent authority; individuals by any appropriate means.',
  }),
  SG: (r) => {
    const harm = r.level >= 2;
    const scale = r.n >= 500;
    return {
      reg: harm || scale ? { must: true, when: 'Within 3 calendar days after assessing the breach as notifiable (assessment within 30 days)', dl: { days: 3 }, why: [harm && 'likely significant harm', scale && '500 or more individuals'].filter(Boolean).join(', ') } : { must: false, why: 'no significant harm and fewer than 500 individuals' },
      ind: harm ? { must: true, when: 'On or after notifying the PDPC', why: 'likely significant harm' } : { must: false, why: 'no significant harm' },
      how: 'PDPC online data breach notification form. The deadline shown assumes the assessment was completed when you became aware.',
    };
  },
  ZA: (r) => ({
    reg: r.conf && r.level >= 1 ? { must: true, when: 'As soon as reasonably possible', why: 'reasonable grounds to believe data was accessed or acquired by an unauthorised person (s. 22)' } : { must: false, why: 'no unauthorised access or acquisition' },
    ind: r.conf && r.level >= 1 ? { must: true, when: 'As soon as reasonably possible', why: 'same condition (s. 22)' } : { must: false, why: 'no unauthorised access or acquisition' },
    how: 'Information Regulator e-portal (security compromise notification form).',
  }),
  LK: () => ({
    reg: { must: 'check', when: 'As set by the Data Protection Authority', why: 'the Authority determines the cases and timelines' },
    ind: { must: 'check', when: 'Where required by the Authority', why: 'per the Authority\'s rules' },
    how: 'Data Protection Authority of Sri Lanka.',
  }),
  TH: (r) => ({
    reg: r.level >= 1 ? { must: true, when: 'Within 72 hours of becoming aware', dl: H72, why: 'the breach is likely to result in a risk' } : { must: false, why: 'unlikely to result in a risk' },
    ind: r.level >= 2 ? { must: true, when: 'Without delay', why: 'high risk' } : { must: false, why: 'no high risk' },
    how: 'PDPC Thailand online breach notification channel.',
  }),
  AE: (r) => ({
    reg: r.level >= 1 ? { must: true, when: 'As set by the Executive Regulations (no fixed deadline yet); notify promptly', why: 'the breach may prejudice the privacy of individuals' } : { must: false, why: 'unlikely to prejudice privacy' },
    ind: r.level >= 1 ? { must: true, when: 'Promptly', why: 'the breach may prejudice the privacy of individuals' } : { must: false, why: 'unlikely to prejudice privacy' },
    how: 'UAE Data Office. Free zones (DIFC, ADGM) have their own regulators and rules.',
  }),
  US: (r) => {
    const covered = r.conf && !r.encrypted && r.exfil !== 'no' && [1, 2, 3, 4].some((i) => r.cats.includes(CATS[i]));
    return {
      reg: covered && r.n >= 500 ? { must: true, when: 'Sample notice to the Attorney General, no later than 15 days after notifying consumers', dl: { days: 45 }, why: 'more than 500 California residents' } : { must: false, why: covered ? 'fewer than 500 California residents' : 'no covered data element acquired unencrypted' },
      ind: covered ? { must: true, when: 'Most expedient time possible, within 30 calendar days of discovery', dl: { days: 30 }, why: 'unencrypted covered data (ID numbers, financial account, credentials, health or biometric data) reasonably believed acquired' } : { must: false, why: 'no covered data element acquired unencrypted' },
      how: 'California Attorney General online form. Every US state has its own breach law: check the states where affected people live.',
    };
  },
  BR: (r) => {
    const relevant = r.level >= 1 && (r.special || [2, 3, 6, 8].some((i) => r.cats.includes(CATS[i])) || r.n >= 100000);
    return {
      reg: relevant ? { must: true, when: 'Within 3 business days of becoming aware', dl: { bdays: 3 }, why: 'relevant risk or damage (sensitive, children\'s, financial, authentication or confidential data, or large scale)' } : { must: false, why: 'no relevant risk or damage; keep a record for 5 years' },
      ind: relevant ? { must: true, when: 'Within 3 business days', dl: { bdays: 3 }, why: 'same criteria (Res. 15/2024)' } : { must: false, why: 'no relevant risk or damage' },
      how: 'ANPD incident communication form (gov.br).',
    };
  },
  CA: (r) => ({
    reg: r.level >= 2 ? { must: true, when: 'As soon as feasible', why: 'real risk of significant harm' } : { must: false, why: 'no real risk of significant harm; keep a record of the breach for 24 months' },
    ind: r.level >= 2 ? { must: true, when: 'As soon as feasible', why: 'real risk of significant harm' } : { must: false, why: 'no real risk of significant harm' },
    how: 'Office of the Privacy Commissioner breach report form. In Québec, also the Commission d\'accès à l\'information (risk of serious injury).',
  }),
  AU: (r) => ({
    reg: r.level >= 2 ? { must: true, when: 'As soon as practicable; the assessment must be completed within 30 days', dl: { days: 30 }, why: 'eligible data breach: likely serious harm' } : { must: false, why: 'no likely serious harm' },
    ind: r.level >= 2 ? { must: true, when: 'As soon as practicable', why: 'eligible data breach' } : { must: false, why: 'not an eligible data breach' },
    how: 'OAIC Notifiable Data Breach form.',
  }),
  KR: (r) => {
    const reportable = r.conf && r.level >= 1 && (r.n >= 1000 || r.special || r.cats.includes(CATS[1]) || r.malicious);
    return {
      reg: reportable ? { must: true, when: 'Within 72 hours', dl: H72, why: [r.n >= 1000 && '1,000 or more data subjects', (r.special || r.cats.includes(CATS[1])) && 'sensitive or unique identifying data', r.malicious && 'external hacking'].filter(Boolean).join(', ') } : { must: false, why: 'fewer than 1,000 data subjects, no sensitive or unique identifiers, no hacking' },
      ind: r.conf && r.level >= 1 ? { must: true, when: 'Within 72 hours', dl: H72, why: 'personal information was leaked (Art. 34(1))' } : { must: false, why: 'no leak' },
      how: 'PIPC or KISA (Korea Internet & Security Agency) online report.',
    };
  },
  CH: (r) => ({
    reg: r.level >= 2 ? { must: true, when: 'As soon as possible', why: 'likely high risk' } : { must: false, why: 'no likely high risk' },
    ind: r.level >= 2 ? { must: true, when: 'If necessary for their protection or if the FDPIC requires it', why: 'high risk' } : { must: false, why: 'no high risk' },
    how: 'FDPIC online data breach reporting portal.',
  }),
  SA: (r) => ({
    reg: r.level >= 1 ? { must: true, when: 'Within 72 hours of becoming aware', dl: H72, why: 'the incident may cause harm' } : { must: false, why: 'unlikely to cause harm' },
    ind: r.level >= 2 ? { must: true, when: 'Without undue delay', why: 'may cause serious harm' } : { must: false, why: 'no serious harm' },
    how: 'SDAIA national data governance platform.',
  }),
  ID: (r) => ({
    reg: r.level >= 1 ? { must: true, when: 'Within 3 x 24 hours, in writing', dl: H72, why: 'failure to protect personal data' } : { must: false, why: 'no failure of protection with risk' },
    ind: r.level >= 1 ? { must: true, when: 'Within 3 x 24 hours, in writing', dl: H72, why: 'same' } : { must: false, why: 'no risk' },
    how: 'Written notice to the authority (Ministry of Communication and Digital until the PDP agency is operational) and to data subjects.',
  }),
  VN: (r) => ({
    reg: r.level >= 1 ? { must: true, when: 'Within 72 hours', dl: H72, why: 'violation of personal data protection' } : { must: false, why: 'no risk' },
    ind: r.level >= 2 ? { must: true, when: 'Promptly', why: 'cases specified by Decree 356/2025' } : { must: false, why: 'no high risk' },
    how: 'Department of Cybersecurity and High-Tech Crime Prevention (A05), Ministry of Public Security, using the prescribed form.',
  }),
  MY: (r) => {
    const notifiable = r.level >= 2 || (r.level >= 1 && r.n >= 1000);
    return {
      reg: notifiable ? { must: true, when: 'As soon as practicable, within 72 hours', dl: H72, why: [r.level >= 2 && 'significant harm', r.n >= 1000 && '1,000 or more data subjects'].filter(Boolean).join(', ') } : { must: false, why: 'no significant harm and fewer than 1,000 data subjects' },
      ind: r.level >= 2 ? { must: true, when: 'Without unnecessary delay, within 7 days of notifying the Commissioner', dl: { days: 10 }, why: 'significant harm' } : { must: false, why: 'no significant harm' },
      how: 'Personal Data Protection Commissioner online notification form.',
    };
  },
  TR: (r) => ({
    reg: r.conf && r.level >= 1 ? { must: true, when: 'Within 72 hours', dl: H72, why: 'data obtained by others unlawfully (Art. 12(5))' } : { must: false, why: 'no unlawful acquisition' },
    ind: r.conf && r.level >= 1 ? { must: true, when: 'Within a reasonable time after identifying them', why: 'same' } : { must: false, why: 'no unlawful acquisition' },
    how: 'KVKK Board data breach notification form (online).',
  }),
  NG: (r) => ({
    reg: r.level >= 1 ? { must: true, when: 'Within 72 hours', dl: H72, why: 'likely risk to rights and freedoms' } : { must: false, why: 'unlikely to result in a risk' },
    ind: r.level >= 2 ? { must: true, when: 'Immediately', why: 'high risk' } : { must: false, why: 'no high risk' },
    how: 'Nigeria Data Protection Commission (NDPC) breach notification portal.',
  }),
  MX: (r) => ({
    reg: { must: false, why: 'no general obligation to notify the authority' },
    ind: r.level >= 2 ? { must: true, when: 'Without delay', why: 'significant effect on property or moral rights' } : { must: false, why: 'no significant effect' },
    how: 'Inform individuals directly.',
  }),
};

// Laws applicable to a breach: where affected people live and where the organisation is established.
export function applicable(b) {
  const ids = new Set();
  for (const c of [...(b.people || []), ...(b.est || [])]) { const id = COUNTRY_TO_JUR[c]; if (id) ids.add(id); }
  const uncovered = [...new Set(b.people || [])].filter((c) => !COUNTRY_TO_JUR[c]);
  return { jurs: [...ids].map((id) => JUR_BY_ID[id]), uncovered };
}

export function triage(b) {
  const risk = assessRisk(b);
  const ov = RISKS.indexOf(b.riskOverride);
  if (ov >= 0) risk.level = ov;
  const processor = b.role === ROLES[1];
  const { jurs, uncovered } = applicable(b);
  const rows = jurs.map((j) => {
    const r = RULES[j.id](risk);
    const fix = (x) => (x.dl ? { ...x, due: due(b.aware, x.dl) } : x);
    return { j, reg: fix(r.reg), ind: fix(r.ind), how: r.how };
  });
  const dues = rows.flatMap((x) => [x.reg, x.ind]).filter((x) => x.must === true && x.due).map((x) => x.due);
  const first = dues.length ? new Date(Math.min(...dues.map((d) => d.getTime()))) : null;
  return { risk, processor, rows, uncovered, first, regCount: rows.filter((x) => x.reg.must === true).length, indCount: rows.filter((x) => x.ind.must === true).length };
}

void R;
