// Windows builds fail when C++ object paths pass 260 characters (react-native codegen nests the
// full source path inside the build folder). CMake 4.1's bundled ninja (1.12+) is long-path aware,
// which works once Windows has LongPathsEnabled=1. Harmless on macOS and Linux.
const { withAppBuildGradle } = require("expo/config-plugins");

const CMAKE_VERSION = "4.1.2";
const MARKER = `version "${CMAKE_VERSION}"`;

module.exports = function withCmakeLongPaths(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        /\n {4}ndkVersion /,
        (match) => `\n    externalNativeBuild { cmake { ${MARKER} } }${match}`,
      );
    }
    return cfg;
  });
};
