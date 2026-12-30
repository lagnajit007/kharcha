/** Centralised user-facing strings (plain, factual, zero exclamation marks). */
export const SCREEN_COPY = {
  home: {
    title: "Kharcha",
    subtitle: "Where did my money go this month?",
  },
  payments: {
    title: "Payments",
    subtitle: "Find and fix any payment",
  },
  items: {
    title: "Items",
    subtitle: "See your habits",
    emptyTitle: "Track 5 tagged payments first",
    emptyBody: "Tag 5 payments to unlock item and category breakdowns.",
  },
  tagSheet: {
    title: "What was it?",
    subtitle: "What was it?",
  },
  settings: {
    title: "Settings",
    subtitle: "Control your data",
  },
  backup: {
    title: "Backup & export",
    subtitle: "Encrypted local copy for switching phones",
  },
  capture: {
    title: "Automatic capture",
    subtitle: "Optional local bank SMS parsing",
  },
  prompts: {
    title: "Prompts & auto-tag rules",
    subtitle: "Check-ins, quiet hours, and repeat rules",
  },
  shops: {
    title: "Shop names",
    subtitle: "Rename shops or merge duplicates",
  },
  manageItems: {
    title: "Categories and items",
    subtitle: "Add, rename, merge or archive",
  },
  unrecognised: {
    title: "Unrecognised messages",
    subtitle: "Financial SMS that could not be parsed automatically",
  },
  about: {
    title: "About Kharcha",
    subtitle: "Local-first storage and beta details",
  },
  feedback: {
    title: "Send feedback",
    subtitle: "Report a bug or suggest a fix",
  },
  lockSetup: {
    title: "App lock",
    subtitle: "Protect amounts with a PIN or fingerprint",
  },
} as const;

/** Canonical one-word-per-concept nouns enforced across every screen. */
export const GLOSSARY = {
  payments: "Payments",
  toTag: "To tag",
  owedToMe: "Owed to me",
  items: "Items",
  goals: "Goals",
  recap: "Recap",
  backup: "Backup",
  capture: "Capture",
} as const;

export const COMMON_COPY = {
  back: "Go back",
  skip: "Skip",
  save: "Save",
  cancel: "Cancel",
  undo: "Undo",
  more: "More",
  filters: "Filters",
  seeAll: "See all",
  addPayment: "Add payment",
  fillAutomatically: "Fill automatically",
  replayIntro: "Replay intro",
  search: "Search",
  clearSearch: "Clear search",
  noMatches: "No matching choices",
  storedLocally: "Stored only on this phone",
} as const;

export const BACKUP_COPY = {
  recoveryWarning:
    "If you lose this phrase and your phone, your backup can't be opened. We can't reset it.",
  lostPhoneNote:
    "Without a backup, history can't be recovered. A bank statement import can rebuild payments, but not items or tags.",
  folderWarning:
    "A folder on this phone does not survive a lost phone. Also send a copy elsewhere.",
  wrongSecret:
    "That phrase or password doesn't open this backup. Check for typos and try again.",
  newerVersion: "Update Kharcha to open this backup.",
  rebuildFromStatement: "No backup? Rebuild from a bank statement",
} as const;
