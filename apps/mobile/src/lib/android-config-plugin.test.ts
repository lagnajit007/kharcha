import fs from "fs";
import os from "os";
import path from "path";

// eslint-disable-next-line @typescript-eslint/no-require-imports -- the config plugin is CommonJS.
const withKharchaQaAndroid = require("../../plugins/with-kharcha-qa-android") as (
  config: Record<string, unknown>,
) => {
  mods: {
    android: {
      appBuildGradle: (config: { modResults: { contents: string } }) => Promise<{ modResults: { contents: string } }>;
      gradleProperties: (config: { modResults: Record<string, string>[] }) => Promise<{ modResults: Record<string, string>[] }>;
      dangerous: (config: { modRequest: { platformProjectRoot: string } }) => Promise<unknown>;
    };
  };
};

const GRADLE_TEMPLATE = `android {
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
        }
        release {
            signingConfig signingConfigs.debug
        }
    }
}
`;

async function transformAppGradle(contents: string) {
  const config = withKharchaQaAndroid({ mods: { android: {} } });
  return (await config.mods.android.appBuildGradle({ modResults: { contents } })).modResults.contents;
}

describe("Kharcha Android config plugin", () => {
  it("isolates debug installs and requires dedicated release signing", async () => {
    const result = await transformAppGradle(GRADLE_TEMPLATE);
    const debugStart = result.indexOf("debug {", result.indexOf("buildTypes"));
    const releaseStart = result.indexOf("release {", result.indexOf("buildTypes"));
    const debugBlock = result.slice(debugStart, releaseStart);
    const releaseBlock = result.slice(releaseStart, result.indexOf("\n    }", releaseStart));

    expect(debugBlock).toContain("applicationIdSuffix '.qa'");
    expect(releaseBlock).not.toContain("applicationIdSuffix");
    expect(releaseBlock).toContain("signingConfig signingConfigs.release");
    expect(result).toContain("KHARCHA_RELEASE_SIGNING_GUARD");
    expect(result).toContain("debug key is forbidden");
  });

  it("does not duplicate native settings when applied to an already configured project", async () => {
    const once = await transformAppGradle(GRADLE_TEMPLATE);
    const twice = await transformAppGradle(once);

    expect(twice.match(/applicationIdSuffix/g)).toHaveLength(1);
    expect(twice.match(/def releaseKeystorePath/g)).toHaveLength(1);
    expect(twice.match(/tasks\.configureEach/g)).toHaveLength(1);
  });

  it("limits generated native binaries to the configured Android ABIs", async () => {
    const config = withKharchaQaAndroid({ mods: { android: {} } });
    const result = await config.mods.android.gradleProperties({
      modResults: [{ type: "property", key: "org.gradle.parallel", value: "true" }],
    });

    expect(result.modResults).toContainEqual({
      type: "property",
      key: "reactNativeArchitectures",
      value: "armeabi-v7a,arm64-v8a",
    });
  });

  it("fails safely on a conflicting QA suffix or ABI override", async () => {
    await expect(transformAppGradle(GRADLE_TEMPLATE.replace("debug {\n        }", "debug {\n            applicationIdSuffix '.other'\n        }")))
      .rejects.toThrow("Conflicting Android applicationIdSuffix");

    const config = withKharchaQaAndroid({ mods: { android: {} } });
    await expect(config.mods.android.gradleProperties({
      modResults: [{ type: "property", key: "reactNativeArchitectures", value: "x86_64" }],
    })).rejects.toThrow("Conflicting reactNativeArchitectures");
  });

  it("embeds JS bundle in debug only when kharcha.bundleInDebug=true is passed", async () => {
    const withReact = `react {\n    autolinkLibrariesWithApp()\n}\n${GRADLE_TEMPLATE}`;
    const once = await transformAppGradle(withReact);
    const twice = await transformAppGradle(once);

    expect(once).toContain("findProperty('kharcha.bundleInDebug')");
    expect(once).toContain("debuggableVariants = []");
    expect(twice.match(/kharcha\.bundleInDebug/g)).toHaveLength(1);
  });

  it("writes a distinct Kharcha QA launcher name, play SMS strip manifest, and release cleartext hardening", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kharcha-qa-plugin-"));
    try {
      const config = withKharchaQaAndroid({ mods: { android: {} } });
      await config.mods.android.dangerous({ modRequest: { platformProjectRoot: tmpRoot } });

      const debugStringsPath = path.join(tmpRoot, "app", "src", "debug", "res", "values", "strings.xml");
      const playManifestPath = path.join(tmpRoot, "app", "src", "play", "AndroidManifest.xml");
      const releaseManifestPath = path.join(tmpRoot, "app", "src", "release", "AndroidManifest.xml");
      expect(fs.readFileSync(debugStringsPath, "utf8")).toContain("<string name=\"app_name\">Kharcha QA</string>");
      const play = fs.readFileSync(playManifestPath, "utf8");
      expect(play).toContain("android.permission.READ_SMS");
      expect(play).toContain("android.permission.RECEIVE_SMS");
      expect(play).toContain("expo.modules.kharchasms.UpiNotificationListener");
      expect(fs.readFileSync(playManifestPath, "utf8")).toContain('tools:node="remove"');
      expect(fs.readFileSync(releaseManifestPath, "utf8")).toContain('android:usesCleartextTraffic="false"');
      expect(fs.existsSync(path.join(tmpRoot, "app", "src", "main", "res", "values", "strings.xml"))).toBe(false);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("configures sideload and play product flavors with manifest placeholders", async () => {
    const result = await transformAppGradle(GRADLE_TEMPLATE);
    expect(result).toContain('flavorDimensions "distribution"');
    expect(result).toContain('kharchaDistribution: "sideload"');
    expect(result).toContain('kharchaDistribution: "play"');
  });
});
