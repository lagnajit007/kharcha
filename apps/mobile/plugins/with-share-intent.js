const { withAndroidManifest } = require("expo/config-plugins");

/** Registers Kharcha in Android's text & screenshot share sheet (PRD D1). */
module.exports = function withShareIntent(config) {
  return withAndroidManifest(config, (cfg) => {
    const mainApp = cfg.modResults.manifest.application?.[0];
    if (!mainApp) return cfg;
    const enabled = require("../src/lib/receipt-gate.json").enabled === true;
    mainApp["meta-data"] = (mainApp["meta-data"] ?? []).filter(m => m.$?.["android:name"] !== "kharcha.receiptOcr");
    mainApp["meta-data"].push({ $: { "android:name": "kharcha.receiptOcr", "android:value": String(enabled) } });
    const mainActivity = mainApp?.activity?.find((a) => a.$?.["android:name"] === ".MainActivity");
    if (!mainActivity) return cfg;
    mainActivity["intent-filter"] = mainActivity["intent-filter"] ?? [];
    if (!enabled) {
      mainActivity["intent-filter"] = mainActivity["intent-filter"].filter(f =>
        !(f.action?.some(a => a.$?.["android:name"] === "android.intent.action.SEND") &&
          f.data?.some(d => ["text/plain","image/*"].includes(d.$?.["android:mimeType"]))));
      return cfg;
    }
    for (const mime of ["text/plain", "image/*"]) {
      const has = mainActivity["intent-filter"].some(
        (f) =>
          f.action?.some((act) => act.$?.["android:name"] === "android.intent.action.SEND") &&
          f.data?.some((d) => d.$?.["android:mimeType"] === mime),
      );
      if (!has) {
        mainActivity["intent-filter"].push({
          action: [{ $: { "android:name": "android.intent.action.SEND" } }],
          category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
          data: [{ $: { "android:mimeType": mime } }],
        });
      }
    }
    return cfg;
  });
};
