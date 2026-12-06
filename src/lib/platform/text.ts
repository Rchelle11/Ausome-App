export const SUPPORT_CATEGORIES = ["account", "billing", "technical", "privacy", "data_export", "account_deletion", "safety", "professional", "other"] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];
export const SUPPORT_LABEL: Record<SupportCategory, { en: string; fil: string }> = {
  account: { en: "Account", fil: "Account" },
  billing: { en: "Billing and Plus", fil: "Bayad at Plus" },
  technical: { en: "Something isn't working", fil: "May hindi gumagana" },
  privacy: { en: "Privacy", fil: "Privacy" },
  data_export: { en: "Copy of my data", fil: "Kopya ng aking data" },
  account_deletion: { en: "Delete my account", fil: "Burahin ang aking account" },
  safety: { en: "Safety concern", fil: "Alalahanin sa kaligtasan" },
  professional: { en: "Professional listing", fil: "Listing ng propesyonal" },
  other: { en: "Something else", fil: "Iba pa" },
};
export const SUPPORT_STATUS: Record<string, { en: string; fil: string; tone: "sky" | "amber" | "sage" | "gray" }> = {
  open: { en: "Open", fil: "Bukas", tone: "sky" },
  in_progress: { en: "In progress", fil: "Inaasikaso", tone: "amber" },
  resolved: { en: "Resolved", fil: "Naayos na", tone: "sage" },
  closed: { en: "Closed", fil: "Sarado", tone: "gray" },
};

export const PROSPECT_STATUSES = ["prospect", "contacted", "interested", "application_started", "application_submitted", "verified", "not_interested"] as const;
export const PROSPECT_LABEL: Record<(typeof PROSPECT_STATUSES)[number], string> = {
  prospect: "Prospect", contacted: "Contacted", interested: "Interested", application_started: "Application started",
  application_submitted: "Application submitted", verified: "Verified", not_interested: "Not interested",
};
