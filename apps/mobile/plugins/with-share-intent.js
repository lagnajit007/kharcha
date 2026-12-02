const { withAndroidManifest } = require("expo/config-plugins");

/** Registers Kharcha in Android's text share sheet (PRD D1). */
module.exports = function withShareIntent(config) {
  return withAndroidManifest(config, (cfg) => {
    const mainApp = cfg.modResults.manifest.application?.[0];
    const mainActivity = mainApp?.activity?.find((a) => a.$?.["android:name"] === ".MainActivity");
    if (!mainActivity) return cfg;
    mainActivity["intent-filter"] = mainActivity["intent-filter"] ?? [];
    const hasSend = mainActivity["intent-filter"].some((f) =>
      f.action?.some((act) => act.$?.["android:name"] === "android.intent.action.SEND"),
    );
    if (!hasSend) {
      mainActivity["intent-filter"].push({
        action: [{ $: { "android:name": "android.intent.action.SEND" } }],
        category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }],
        data: [{ $: { "android:mimeType": "text/plain" } }],
      });
    }
    return cfg;
  });
};
