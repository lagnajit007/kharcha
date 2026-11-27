/** Insights tabs. Plain module (not "use client") so the server page can read the list too. */
export const TABS = ["items", "categories", "shops", "apps"] as const;
export type Tab = (typeof TABS)[number];
