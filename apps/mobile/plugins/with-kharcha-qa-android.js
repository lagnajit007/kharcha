const fs = require("fs");
const path = require("path");
const { withAndroidManifest, withAppBuildGradle, withDangerousMod, withGradleProperties } = require("expo/config-plugins");

const QA_SUFFIX = ".qa";
const QA_APP_NAME = "Kharcha QA";
const QA_SUFFIX_MARKER = `applicationIdSuffix '${QA_SUFFIX}'`;
const ARCHITECTURES = "armeabi-v7a,arm64-v8a";
const SIGNING_MARKER = "// KHARCHA_RELEASE_SIGNING";
const RELEASE_GUARD_MARKER = "// KHARCHA_RELEASE_SIGNING_GUARD";
const BUNDLE_DEBUG_MARKER = "// KHARCHA_BUNDLE_IN_DEBUG";
const FLAVORS_MARKER = "// KHARCHA_DISTRIBUTION_FLAVORS";

function findBlock(contents, expression) {
  const match = expression.exec(contents);
  if (!match) return null;
  const open = contents.indexOf("{", match.index);
  let depth = 0;
  let quote = null;
  let lineComment = false;
  let blockComment = false;
  let escaped = false;

  for (let i = open; i < contents.length; i += 1) {
    const char = contents[i];
    const next = contents[i + 1];
    if (lineComment) {
      if (char === "\n") lineComment = false;
      continue;
    }
    if (blockComment) {
      if (char === "*" && next === "/") {
        blockComment = false;
        i += 1;
      }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === "/" && next === "/") {
      lineComment = true;
      i += 1;
    } else if (char === "/" && next === "*") {
      blockComment = true;
      i += 1;
    } else if (char === "'" || char === '"') {
      quote = char;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}" && --depth === 0) {
      return { start: open, end: i };
    }
  }
  throw new Error("Unbalanced Android Gradle block while applying Kharcha build settings.");
}

/** Keeps local debug installs isolated from the production Android package. */
function withQaApplicationId(config) {
  return withAppBuildGradle(config, (cfg) => {
    const contents = cfg.modResults.contents;

    if (contents.includes(QA_SUFFIX_MARKER)) {
      return cfg;
    }

    const existingSuffix = /applicationIdSuffix\s+["']([^"']+)["']/g;
    for (const match of contents.matchAll(existingSuffix)) {
      if (match[1] !== QA_SUFFIX) {
        throw new Error(`Conflicting Android applicationIdSuffix '${match[1]}'; refusing to override it.`);
      }
    }

    const buildTypes = findBlock(contents, /\bbuildTypes\s*\{/);
    if (!buildTypes) {
      throw new Error("Could not find the Android build types for the QA package suffix.");
    }
    const prefix = contents.slice(0, buildTypes.start);
    const block = contents.slice(buildTypes.start, buildTypes.end + 1);
    const debugBlock = /(\bdebug\s*\{\s*\n)/;
    if (!debugBlock.test(block)) {
      throw new Error("Could not find the Android debug build type for the QA package suffix.");
    }

    const nextBlock = block.replace(
      debugBlock,
      `$1              // Keep local QA builds separate from the release app installed by users.\n              ${QA_SUFFIX_MARKER}\n`,
    );
    cfg.modResults.contents = `${prefix}${nextBlock}${contents.slice(buildTypes.end + 1)}`;
    return cfg;
  });
}

const EXPO_DEFAULT_ARCHITECTURES = "armeabi-v7a,arm64-v8a,x86,x86_64";

/** Limits generated Android builds to phone/tablet ABIs used by Kharcha testers. */
function withQaArchitectures(config) {
  return withGradleProperties(config, (cfg) => {
    const matches = cfg.modResults.filter(
      (item) => item.type === "property" && item.key === "reactNativeArchitectures",
    );

    if (
      matches.length > 1 ||
      matches.some((item) => item.value !== ARCHITECTURES && item.value !== EXPO_DEFAULT_ARCHITECTURES)
    ) {
      throw new Error("Conflicting reactNativeArchitectures value; refusing to override it.");
    }

    if (matches.length === 1 && matches[0].value === EXPO_DEFAULT_ARCHITECTURES) {
      matches[0].value = ARCHITECTURES;
    }

    if (matches.length === 0) {
      cfg.modResults.push({
        type: "property",
        key: "reactNativeArchitectures",
        value: ARCHITECTURES,
      });
    }

    const ensureReleaseProp = (key, value) => {
      const existing = cfg.modResults.find((item) => item.type === "property" && item.key === key);
      if (existing) existing.value = value;
      else cfg.modResults.push({ type: "property", key, value });
    };
    ensureReleaseProp("android.enableMinifyInReleaseBuilds", "true");
    ensureReleaseProp("android.enableShrinkResourcesInReleaseBuilds", "true");

    return cfg;
  });
}

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;
    const hasSigningEnvironment = [
      "KHARCHA_ANDROID_KEYSTORE_FILE",
      "KHARCHA_ANDROID_KEYSTORE_PASSWORD",
      "KHARCHA_ANDROID_KEY_ALIAS",
      "KHARCHA_ANDROID_KEY_PASSWORD",
    ].every((name) => contents.includes(`System.getenv('${name}')`));
    if (!contents.includes(SIGNING_MARKER) && !hasSigningEnvironment) {
      const variables = `${SIGNING_MARKER}\n` +
        "def releaseKeystorePath = System.getenv('KHARCHA_ANDROID_KEYSTORE_FILE')\n" +
        "def releaseKeystorePassword = System.getenv('KHARCHA_ANDROID_KEYSTORE_PASSWORD')\n" +
        "def releaseKeyAlias = System.getenv('KHARCHA_ANDROID_KEY_ALIAS')\n" +
        "def releaseKeyPassword = System.getenv('KHARCHA_ANDROID_KEY_PASSWORD')\n\n";
      const androidBlock = /\bandroid\s*\{/;
      if (!androidBlock.test(contents)) throw new Error("Could not find the Android Gradle configuration block.");
      contents = contents.replace(androidBlock, `${variables}$&`);
    }

    let signingConfigs = findBlock(contents, /\bsigningConfigs\s*\{/);
    if (!signingConfigs) {
      const buildTypes = /\bbuildTypes\s*\{/;
      if (!buildTypes.test(contents)) throw new Error("Could not find Android build types for release signing.");
      contents = contents.replace(buildTypes, "signingConfigs {\n    debug { storeFile file('debug.keystore'); storePassword 'android'; keyAlias 'androiddebugkey'; keyPassword 'android' }\n}\n$&");
      signingConfigs = findBlock(contents, /\bsigningConfigs\s*\{/);
    }
    if (!/\brelease\s*\{/.test(contents.slice(signingConfigs.start, signingConfigs.end))) {
      contents = `${contents.slice(0, signingConfigs.end)}\n        release {\n            if (releaseKeystorePath) storeFile file(releaseKeystorePath)\n            storePassword releaseKeystorePassword ?: ""\n            keyAlias releaseKeyAlias ?: ""\n            keyPassword releaseKeyPassword ?: ""\n        }\n    ${contents.slice(signingConfigs.end)}`;
    }

    const buildTypes = findBlock(contents, /\bbuildTypes\s*\{/);
    const releaseType = buildTypes && findBlock(contents.slice(buildTypes.start, buildTypes.end + 1), /\brelease\s*\{/);
    if (!releaseType) throw new Error("Could not find the Android release build type.");
    const releaseStart = buildTypes.start + releaseType.start;
    const releaseEnd = buildTypes.start + releaseType.end;
    let releaseBody = contents.slice(releaseStart, releaseEnd + 1);
    if (/signingConfig\s+signingConfigs\.[A-Za-z]+/.test(releaseBody)) {
      releaseBody = releaseBody.replace(/signingConfig\s+signingConfigs\.[A-Za-z]+/, "signingConfig signingConfigs.release");
    } else {
      releaseBody = releaseBody.replace(/\{/, "{\n            signingConfig signingConfigs.release");
    }
    contents = `${contents.slice(0, releaseStart)}${releaseBody}${contents.slice(releaseEnd + 1)}`;

    const hasReleaseGuard = /tasks\.configureEach\s*\{[\s\S]*?package\|bundle[\s\S]*?releaseKeystorePath/.test(contents);
    if (!contents.includes(RELEASE_GUARD_MARKER) && !hasReleaseGuard) {
      const mainAndroid = findBlock(contents, /\bandroid\s*\{/);
      if (!mainAndroid) throw new Error("Could not find the Android Gradle configuration block.");
      const guard = `\n\n${RELEASE_GUARD_MARKER}\ntasks.configureEach { task ->\n    if (task.name ==~ /(?i)(package|bundle).*release/) {\n        task.doFirst {\n            def missing = []\n            if (!releaseKeystorePath) missing << 'KHARCHA_ANDROID_KEYSTORE_FILE'\n            if (!releaseKeystorePassword) missing << 'KHARCHA_ANDROID_KEYSTORE_PASSWORD'\n            if (!releaseKeyAlias) missing << 'KHARCHA_ANDROID_KEY_ALIAS'\n            if (!releaseKeyPassword) missing << 'KHARCHA_ANDROID_KEY_PASSWORD'\n            if (releaseKeystorePath && !file(releaseKeystorePath).isFile()) missing << 'keystore file'\n            if (releaseKeystorePath && file(releaseKeystorePath).canonicalFile == file('debug.keystore').canonicalFile) missing << 'production keystore (debug key is forbidden)'\n            if (releaseKeyAlias?.equalsIgnoreCase('androiddebugkey')) missing << 'production key alias (debug key is forbidden)'\n            if (!missing.isEmpty()) throw new GradleException("Release signing is not configured: \${missing.join(', ')}")\n        }\n    }\n}\n`;
      contents = `${contents.slice(0, mainAndroid.end + 1)}${guard}${contents.slice(mainAndroid.end + 1)}`;
    }
    cfg.modResults.contents = contents;
    return cfg;
  });
}

/** Gives debug QA installs a distinct launcher name and configures Play flavor manifest removal. */
function withQaAppName(config) {
  return withDangerousMod(config, [
    "android",
    async (cfg) => {
      const debugStrings = path.join(
        cfg.modRequest.platformProjectRoot,
        "app",
        "src",
        "debug",
        "res",
        "values",
        "strings.xml",
      );
      fs.mkdirSync(path.dirname(debugStrings), { recursive: true });
      fs.writeFileSync(
        debugStrings,
        `<resources>\n  <string name="app_name">${QA_APP_NAME}</string>\n</resources>\n`,
        "utf8",
      );

      const playManifest = path.join(
        cfg.modRequest.platformProjectRoot,
        "app",
        "src",
        "play",
        "AndroidManifest.xml",
      );
      fs.mkdirSync(path.dirname(playManifest), { recursive: true });
      fs.writeFileSync(
        playManifest,
        `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">\n` +
          `  <uses-permission android:name="android.permission.READ_SMS" tools:node="remove"/>\n` +
          `  <uses-permission android:name="android.permission.RECEIVE_SMS" tools:node="remove"/>\n` +
          `  <application>\n` +
          `    <receiver android:name="expo.modules.kharchasms.SmsReceiver" tools:node="remove"/>\n` +
          `    <service android:name="expo.modules.kharchasms.UpiNotificationListener" tools:node="remove"/>\n` +
          `  </application>\n` +
          `</manifest>\n`,
        "utf8",
      );

      const releaseManifest = path.join(
        cfg.modRequest.platformProjectRoot,
        "app",
        "src",
        "release",
        "AndroidManifest.xml",
      );
      fs.mkdirSync(path.dirname(releaseManifest), { recursive: true });
      fs.writeFileSync(
        releaseManifest,
        `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">\n` +
          `  <application android:usesCleartextTraffic="false" tools:replace="android:usesCleartextTraffic"/>\n` +
          `</manifest>\n`,
        "utf8",
      );
      return cfg;
    },
  ]);
}

function withDistributionFlavors(config) {
  const withGradleFlavors = withAppBuildGradle(config, (cfg) => {
    const contents = cfg.modResults.contents;
    if (contents.includes(FLAVORS_MARKER) || contents.includes('flavorDimensions "distribution"')) {
      return cfg;
    }
    const buildTypesMatch = /\bbuildTypes\s*\{/.exec(contents);
    if (!buildTypesMatch) {
      throw new Error("Could not find Android buildTypes block for distribution flavors.");
    }
    const insertAt = buildTypesMatch.index;
    const flavorBlock =
      `${FLAVORS_MARKER}\n` +
      `    flavorDimensions "distribution"\n` +
      `    productFlavors {\n` +
      `        sideload {\n` +
      `            dimension "distribution"\n` +
      `            manifestPlaceholders = [kharchaDistribution: "sideload"]\n` +
      `        }\n` +
      `        play {\n` +
      `            dimension "distribution"\n` +
      `            manifestPlaceholders = [kharchaDistribution: "play"]\n` +
      `        }\n` +
      `    }\n\n    `;
    cfg.modResults.contents = `${contents.slice(0, insertAt)}${flavorBlock}${contents.slice(insertAt)}`;
    return cfg;
  });

  return withAndroidManifest(withGradleFlavors, (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (!manifest.$["xmlns:tools"]) manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
    const app = manifest.application?.[0];
    if (!app) return cfg;
    app["meta-data"] = app["meta-data"] ?? [];
    const distMeta = app["meta-data"].find((m) => m.$?.["android:name"] === "kharcha.distribution");
    if (distMeta) distMeta.$["android:value"] = "${kharchaDistribution}";
    else app["meta-data"].push({ $: { "android:name": "kharcha.distribution", "android:value": "${kharchaDistribution}" } });

    // Remove unused post-beta notification listener service from active beta manifests.
    app.service = app.service ?? [];
    const hasRemoval = app.service.some((s) => s.$?.["android:name"] === "expo.modules.kharchasms.UpiNotificationListener");
    if (!hasRemoval) {
      app.service.push({
        $: { "android:name": "expo.modules.kharchasms.UpiNotificationListener", "tools:node": "remove" },
      });
    }
    return cfg;
  });
}

function withBundleInDebugProperty(config) {
  return withAppBuildGradle(config, (cfg) => {
    const contents = cfg.modResults.contents;
    if (contents.includes(BUNDLE_DEBUG_MARKER) || contents.includes("findProperty('kharcha.bundleInDebug')")) {
      return cfg;
    }
    const reactBlock = findBlock(contents, /\breact\s*\{/);
    if (!reactBlock) return cfg;
    const snippet = `\n    ${BUNDLE_DEBUG_MARKER}\n    if ((findProperty('kharcha.bundleInDebug') ?: 'false').toBoolean()) {\n        debuggableVariants = []\n        extraPackagerArgs = ["--max-workers", "1"]\n    }\n`;
    cfg.modResults.contents = `${contents.slice(0, reactBlock.end)}${snippet}${contents.slice(reactBlock.end)}`;
    return cfg;
  });
}

module.exports = function withKharchaQaAndroid(config) {
  return withQaAppName(
    withDistributionFlavors(
      withBundleInDebugProperty(withReleaseSigning(withQaArchitectures(withQaApplicationId(config)))),
    ),
  );
};
