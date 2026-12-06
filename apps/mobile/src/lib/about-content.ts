import { BETA_FEATURES } from "./features";

export function aboutDetails(version: string, build: string) {
  return {
    version: `Version ${version} \u00b7 Build ${build}`,
    why: "Shows what your UPI payments actually bought.",
    data: "Your payment data is stored on this phone in an encrypted database.",
    backupContents:
      "Backups include payments, items, shops and settings. They do not include SMS or capture review history, shop logos, or app-lock settings.",
    passwordLimit: "If you forget the backup password, Kharcha cannot recover it.",
    uninstallLimit: "Uninstalling Kharcha deletes data stored on this phone. Save an encrypted backup before uninstalling.",
    betaScope: BETA_FEATURES.smsCapture
      ? "Optional bank SMS capture and CSV export are enabled on this device. Only messages from supported banks are recognised. Some banks don't send an SMS for every payment."
      : "This build is set up for manual expense tracking. Bank SMS capture and CSV export are off.",
    network:
      "Update checks contact public GitHub only when you tap Check for updates, and Send feedback opens GitHub Issues or your share sheet if you choose to send a note.",
  };
}
