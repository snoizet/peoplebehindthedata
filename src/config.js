// Site-wide settings. Fill in the TODO values before going live.
export const CONFIG = {
  appName: 'The People Behind the Data',
  tagline: 'Data privacy risk assessments for IT systems, across 26 jurisdictions',
  siteUrl: 'https://peoplebehindthedata.pages.dev',
  contactEmail: 'contact@TODO-domain.example', // TODO: a mailbox you read (or set CONTACT_EMAIL when building)
  legalUpdated: '2026-12-16',
  // Publisher. For now a private individual who stays anonymous (LCEN Art. 6-III-2; identity given to the host).
  // To publish as a French association later, set type: 'association' and fill in the fields below
  // (RNA number from the préfecture receipt, registered office, phone, director of publication).
  publisher: {
    type: 'individual',
    // Shown on the home page and the About page (individual publisher).
    bio: 'a DPO, formerly a cybersecurity expert in a police cybercrime unit',
    why: 'For the people behind the data.',
    name: '', legalForm: 'non-profit association under French law (loi du 1er juillet 1901)', legalFormFr: 'association régie par la loi du 1er juillet 1901',
    rna: '', siren: '', address: '', phone: '', director: '', joDate: '',
  },
  // Hosting: Cloudflare Pages (static files served from Cloudflare's global network).
  host: {
    name: 'Cloudflare, Inc.',
    address: '101 Townsend Street, San Francisco, CA 94107, United States',
    phone: '+1 (650) 319-8930',
    url: 'https://www.cloudflare.com',
    location: 'United States, with servers worldwide',
    transfers: 'Cloudflare is certified under the EU-U.S. Data Privacy Framework and also relies on the European Commission\'s standard contractual clauses.',
  },
  // Audience statistics (self-hosted Plausible behind POST /api/event). Off until the Plausible
  // instance is reachable from the site's domain; the privacy policy adapts to this flag.
  analytics: false,
  // When true, report download / print / export are reserved to premium users (paywall modal).
  // Kept false until the premium offer is confirmed (enforcing it requires a backend).
  premiumGate: false,
  isPremiumUser: () => false,
  pricingUrl: '#pricing',
  // Public bug tracker (GitHub Issues of the public repository).
  issuesUrl: 'https://github.com/snoizet/peoplebehindthedata/issues',
  version: '0.1.0',
};
