const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("expo/config-plugins");

const RULES = [
  {
    marker: "-keepclassmembers class * extends androidx.room.RoomDatabase",
    block: [
      "# Preserve RoomDatabase constructors (e.g. WorkManager WorkDatabase_Impl) under R8 full mode.",
      "-keepclassmembers class * extends androidx.room.RoomDatabase {",
      "    public <init>();",
      "}",
    ].join("\n"),
  },
  {
    marker: "-keepclassmembers class * implements com.google.firebase.components.ComponentRegistrar",
    block: [
      "# Preserve ML Kit / Firebase ComponentRegistrar constructors under R8 full mode.",
      "-keepclassmembers class * implements com.google.firebase.components.ComponentRegistrar {",
      "    public <init>();",
      "}",
    ].join("\n"),
  },
];

/** Preserves reflectively constructed RoomDatabase and ComponentRegistrar classes under R8 full mode. */
module.exports = function withRoomProguard(config) {
  return withDangerousMod(config, [
    "android",
    async (cfg) => {
      const proguardPath = path.join(cfg.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
      let next = fs.readFileSync(proguardPath, "utf8");
      for (const { marker, block } of RULES) {
        if (!next.includes(marker)) {
          const separator = next.endsWith("\n") ? "\n" : "\n\n";
          next = `${next}${separator}${block}\n`;
        }
      }
      fs.writeFileSync(proguardPath, next, "utf8");
      return cfg;
    },
  ]);
};
