export function aboutDetails(version: string, build: string) {
  return {
    version: `Version ${version} · Build ${build}`,
    why: "Shows what your UPI payments actually bought.",
    data: "Your payment data is stored on this phone in an encrypted database.",
    backupContents: "Backups include payments, items, shops and settings. They do not include SMS or capture review history, shop logos, or app-lock settings.",
    passwordLimit: "If you forget the backup password, Kharcha cannot recover it.",
    uninstallLimit: "Uninstalling Kharcha deletes data stored on this phone. Save an encrypted backup before uninstalling.",
    betaScope: "This beta is for manual expense tracking. SMS capture and CSV export are off.",
    network: "Update checks contact public GitHub only when you tap Check for updates.",
  };
}
