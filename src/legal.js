// Legal pages: legal notice (EN + FR, required by French LCEN), privacy policy, terms of use.
import { CONFIG } from './config.js';
import { isOptedOut } from './track.js';
import { JURISDICTIONS, VERIFIED_ON } from './data/jurisdictions.js';

const H = CONFIG.host;
const P = CONFIG.publisher;
const ASSO = P.type === 'association';
const WHO = ASSO ? P.name : 'the publisher';

export const LEGAL_PAGES = {
  about: {
    title: 'About',
    html: (esc) => `
<p class="lead">${esc(CONFIG.appName)} is a free, non-commercial tool${ASSO ? ` published by <b>${esc(P.name)}</b>, a ${esc(P.legalForm)}` : ''}. Its purpose is to help organisations, especially small ones without a data protection officer, document their IT systems, assess their compliance with data protection laws and decide what to fix first.</p>
<h2>Who is behind it</h2>
${ASSO ? `<p>${esc(P.name)} is a non-profit association registered in France (RNA ${esc(P.rna)}). It has no commercial activity, sells nothing, and has no shareholders or advertisers. The tool is developed and maintained by the association's members, on a voluntary basis.</p>`
: `<p>${esc(CONFIG.appName)} is a personal, non-profit project, built and maintained in spare time by ${esc(P.bio)}.${P.why ? ` ${esc(P.why)}` : ''} It is not affiliated with any company, law firm or software vendor, has no commercial activity, sells nothing and has no advertisers.</p>`}
<h2>Independence and funding</h2>
<ul>
<li>No advertising, no sponsored content, no affiliate links.</li>
<li>No sale or sharing of data: assessments never leave your browser, and we have no access to them.</li>
<li>No account, no e-mail address requested, no tracking cookies.</li>
<li>The tool earns no revenue. Its running costs are covered by ${ASSO ? 'the association' : 'its author'}. The site is hosted by ${esc(H.name)}.</li>
</ul>
<h2>How the legal content is produced</h2>
<ul>
<li><b>Primary sources only.</b> Each law summary is written from the official text and the regulator's guidance, which are cited on each <a href="/laws/">law page</a>.</li>
<li><b>Dated.</b> The legal content was last verified on ${esc(VERIFIED_ON)}. Each law page shows the sources used.</li>
<li><b>Proportionate.</b> Obligations are applied with their real thresholds and exemptions, not the most cautious reading. Each conclusion cites the provision it relies on, so it can be checked and defended.</li>
<li><b>Transparent limits.</b> The tool models the main obligations of ${JURISDICTIONS.length} laws. Sector rules, local case law and countries not covered are flagged for review by a specialist.</li>
</ul>
<h2>What this tool is not</h2>
<p>It is not a law firm and does not provide legal advice. Where a law requires you to appoint a data protection officer, the tool tells you so; it does not replace that appointment. For high-stakes decisions, have the conclusions reviewed by a qualified professional.</p>
<h2>Report an error</h2>
<p>Laws change and mistakes happen. If you spot an error or an outdated rule, write to <a href="mailto:${esc(CONFIG.contactEmail)}">${esc(CONFIG.contactEmail)}</a> with the law and the provision concerned. Corrections are made promptly and the verification date is updated.</p>
<p class="muted small">Version ${esc(CONFIG.version)} · <a href="#/legal">Legal notice</a> · <a href="#/privacy">Privacy policy</a> · <a href="#/terms">Terms of use</a></p>`,
  },
  legal: {
    title: 'Legal notice',
    html: (esc) => `
<p class="muted small">Last updated: ${esc(CONFIG.legalUpdated)}</p>
<h2>Publisher</h2>
${ASSO ? `<p>${esc(CONFIG.appName)} (${esc(CONFIG.siteUrl)}) is published by <b>${esc(P.name)}</b>, a ${esc(P.legalForm)}.</p>
<p>Registered office: ${esc(P.address)}<br>RNA number: ${esc(P.rna)}${P.siren ? `<br>SIREN: ${esc(P.siren)}` : ''}${P.joDate ? `<br>Declaration published in the Journal officiel on ${esc(P.joDate)}` : ''}<br>Phone: ${esc(P.phone)} · E-mail: <a href="mailto:${esc(CONFIG.contactEmail)}">${esc(CONFIG.contactEmail)}</a><br>Director of publication: ${esc(P.director)}</p>`
: `<p>${esc(CONFIG.appName)} (${esc(CONFIG.siteUrl)}) is a non-commercial website published by a private individual who has chosen to remain anonymous, as permitted by Article 6-III-2 of French Law No. 2004-575 of 21 June 2004 on confidence in the digital economy (LCEN). The publisher's identification details have been provided to the hosting provider.</p>
<p>Contact: <a href="mailto:${esc(CONFIG.contactEmail)}">${esc(CONFIG.contactEmail)}</a></p>`}
<h2>Hosting provider</h2>
<p>${esc(H.name)}<br>${esc(H.address)}<br>Phone: ${esc(H.phone)} · <a href="${esc(H.url)}" target="_blank" rel="noopener">${esc(H.url)}</a></p>
<h2>Intellectual property</h2>
<p>The software, texts and design of this website are protected by copyright. Summaries of laws are provided for information and cite their official sources. Reports you generate belong to you.</p>
<hr>
<h2 lang="fr">Mentions légales</h2>
<div lang="fr">
${ASSO ? `<p><b>Éditeur.</b> Le site ${esc(CONFIG.appName)} (${esc(CONFIG.siteUrl)}) est édité par ${esc(P.name)}, ${esc(P.legalFormFr)}, dont le siège est situé ${esc(P.address)}. Numéro RNA : ${esc(P.rna)}${P.siren ? ` · SIREN : ${esc(P.siren)}` : ''}. Téléphone : ${esc(P.phone)}. Contact : <a href="mailto:${esc(CONFIG.contactEmail)}">${esc(CONFIG.contactEmail)}</a>. Directeur de la publication : ${esc(P.director)}.</p>`
: `<p><b>Éditeur.</b> Le site ${esc(CONFIG.appName)} (${esc(CONFIG.siteUrl)}) est un site non commercial édité par un particulier ayant choisi de rester anonyme, conformément à l'article 6-III-2 de la loi n° 2004-575 du 21 juin 2004 pour la confiance dans l'économie numérique (LCEN). Ses éléments d'identification ont été communiqués à l'hébergeur. Contact : <a href="mailto:${esc(CONFIG.contactEmail)}">${esc(CONFIG.contactEmail)}</a>.</p>`}
<p><b>Hébergeur.</b> ${esc(H.name)}, ${esc(H.address)}. Téléphone : ${esc(H.phone)}.</p>
<p><b>Données personnelles.</b> Voir la <a href="#/privacy">politique de confidentialité</a> (en anglais) : le site ne dépose aucun cookie, ne transmet à aucun serveur les informations saisies dans les évaluations, ${CONFIG.analytics ? 'et mesure son audience de façon anonyme (statistiques de visite hébergées sur notre propre serveur)' : 'et ne mesure pas son audience'}.</p>
</div>`,
  },
  privacy: {
    title: 'Privacy policy',
    html: (esc) => `
<p class="muted small">Last updated: ${esc(CONFIG.legalUpdated)}</p>
<p>${esc(CONFIG.appName)} is designed to work without collecting your data. This policy explains exactly what happens to information when you use it.</p>
<h2>1. What you enter in an assessment stays in your browser</h2>
<p>Assessments are saved only in your browser's local storage on your device. They are never sent to our server or to anyone else. Anyone with access to your browser profile can see them; you can delete an assessment from the home page, or clear the site data in your browser settings. Exported files (JSON, CSV, PDF) are created on your device.</p>
<p>Your browser also stores your light/dark theme preference. This storage is strictly necessary for the service you request and therefore does not require consent (Article 82 of the French Data Protection Act; Article 5(3) of the ePrivacy Directive).</p>
<h2>2. ${CONFIG.analytics ? 'Anonymous audience statistics, no cookies' : 'No statistics, no cookies'}</h2>
<p>The site sets no cookies, uses no advertising tools, and loads no fonts, scripts or images from third-party servers.${CONFIG.analytics ? '' : ' It does not currently measure its audience: no statistics are collected about your visit or your use of the tools.'}</p>
${CONFIG.analytics ? `<p>To know whether the site is used, we count visits and the use of a few features (starting, importing or exporting an assessment, opening the example, viewing, printing or exporting a report, copying or printing a breach record). We use Plausible Analytics, an open-source tool that we host on our own server: no data is shared with Plausible's publisher or anyone else. For each page or feature, the following is sent: a generic page address (for example <code>/assessment/report</code>; never the content or identifier of an assessment), the referring website, and your browser's technical information. Your IP address is used only to derive the country and, combined with your browser type, an anonymous daily identifier that counts unique visitors; neither the IP address nor this identifier is stored, and the identifier changes every 24 hours. No information is stored on your device and you cannot be followed across sites or over time.</p>
<p>These statistics are anonymous and strictly limited to measuring the audience of this site, which is why they do not require consent (CNIL guidelines on audience measurement; legal basis: our legitimate interest in knowing how the site is used, Article 6(1)(f) GDPR). Statistics are not sent if your browser signals Global Privacy Control or Do Not Track. You can also exclude this browser: <button type="button" class="btn sm" data-action="notrack">${isOptedOut() ? 'Statistics disabled in this browser — enable' : 'Exclude this browser from statistics'}</button></p>` : ''}
<h2>3. Technical data processed by the hosting infrastructure</h2>
<p>To deliver the pages, the hosting infrastructure necessarily receives your IP address and standard request information (page requested, browser type). We do not keep access logs. Our hosting provider, ${esc(H.name)} (${esc(H.location || '')}), processes this network-level data as our processor to deliver the pages and protect the site (e.g. against denial-of-service attacks).${H.transfers ? ` ${esc(H.transfers)}` : ''} Legal basis: our legitimate interest in operating a secure website (Article 6(1)(f) GDPR).</p>
<h2>4. When you contact us</h2>
<p>If you e-mail us, we use your e-mail address and message only to reply, and delete them once the exchange is over (at the latest after 12 months). Legal basis: legitimate interest in answering you.</p>
<h2>5. Your rights</h2>
<p>You have the right to access, rectify and erase your data, to restrict or object to processing, and to data portability. Since we do not store assessment data, most requests can be handled directly in your browser. To exercise your rights, contact <a href="mailto:${esc(CONFIG.contactEmail)}">${esc(CONFIG.contactEmail)}</a>. You may also lodge a complaint with the French data protection authority (CNIL, <a href="https://www.cnil.fr" target="_blank" rel="noopener">www.cnil.fr</a>) or your local authority.</p>
<h2>6. Changes</h2>
<p>If we introduce features that process personal data (for example user accounts or a paid plan), this policy will be updated before they go live.</p>`,
  },
  terms: {
    title: 'Terms of use',
    html: (esc) => `
<p class="muted small">Last updated: ${esc(CONFIG.legalUpdated)}</p>
<h2>1. Purpose</h2>
<p>${esc(CONFIG.appName)} helps organisations document IT systems and identify potential gaps against data protection laws. It is provided free of charge, as is.</p>
<h2>2. Not legal advice</h2>
<p>Results, recommendations, summaries of laws and generated reports are general information based on the answers you provide and on a simplified model of the laws covered. They do not constitute legal advice and do not replace the analysis of a data protection officer or lawyer. Laws change frequently; check the official sources before making decisions.</p>
<h2>3. Your responsibility</h2>
<p>You are responsible for the accuracy of the information you enter, for how you use the results, and for keeping your own copies (assessments are stored only in your browser and may be lost if your browser data is cleared). Do not enter information you are not authorised to process.</p>
<h2>4. Liability</h2>
<p>To the extent permitted by law, ${esc(WHO)} shall not be liable for any direct or indirect damage resulting from the use of the website or of the results it produces, including fines, claims or loss of data. The website may be modified, interrupted or discontinued at any time.</p>
<h2>5. Intellectual property</h2>
<p>You may use the reports you generate freely, including for clients. Reproducing or redistributing the website itself or its knowledge base requires prior permission.</p>
<h2>6. Applicable law</h2>
<p>These terms are governed by French law. Mandatory consumer protection rules of your country of residence remain applicable.</p>`,
  },
};
