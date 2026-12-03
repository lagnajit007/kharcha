const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("expo/config-plugins");

const MARKER = "-keepclassmembers class * extends androidx.room.RoomDatabase";
const RULE_BLOCK = [
  "# Preserve RoomDatabase constructors (e.g. WorkManager WorkDatabase_Impl) under R8 full mode.",
  "-keepclassmembers class * extends androidx.room.RoomDatabase {",
  "    public <init>();",
  "}",
].join("\n");

/** Preserves RoomDatabase constructors stripped by R8 full mode (WorkManager startup). */
module.exports = function withRoomProguard(config) {
  return withDangerousMod(config, [
    "android",
    async (cfg) => {
      const proguardPath = path.join(cfg.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
      const current = fs.readFileSync(proguardPath, "utf8");
      if (!current.includes(MARKER)) {
        const separator = current.endsWith("\n") ? "\n" : "\n\n";
        fs.writeFileSync(proguardPath, `${current}${separator}${RULE_BLOCK}\n`, "utf8");
      }
      return cfg;
    },
  ]);
};
