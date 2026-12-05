/**
 * Central feature gating for the Kharcha Beta release.
 * Keeping schema, migrations, and underlying engines intact while scoping the Beta UI
 * to the validated friend-group MVP surface (Home, Payments, Items, Settings).
 */
export const IS_BETA = true;

export const BETA_FEATURES = {
  /** Automatic bank SMS capture is unavailable in the manual-entry beta. */
  smsCapture: !IS_BETA,
  /** Gate Notification listener, OCR share, CSV export, Goals, and Monthly recap. */
  notificationCapture: !IS_BETA,
  receiptShareOcr: !IS_BETA,
  csvExport: !IS_BETA,
  goals: !IS_BETA,
  monthlyRecap: !IS_BETA,
  aiReceiptLookup: !IS_BETA,
  /** Beta Items tab surfaces Items & Categories; post-beta adds Shops & Apps. */
  itemExtraTabs: !IS_BETA,
  /** Beta Payments tab surfaces All & To tag; post-beta adds Tagged tab & extended presets. */
  paymentsExtendedTabs: !IS_BETA,
} as const;
