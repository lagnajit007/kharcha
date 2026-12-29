import Constants from "expo-constants";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { Linking, Pressable, ScrollView, Share, View } from "react-native";
import { KharchaMark } from "@/components/kharcha/brand-mark";
import { ChevronRight, Info } from "@/components/ui/icons";
import { Button, Card, Divider, ListGroup, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import {
  aboutDetails,
  KHARCHA_REPO_URL,
  RELEASE_SIGNING_CERT_SHA256,
  shortCertFingerprint,
} from "@/lib/about-content";
import { checkForKharchaUpdate, isVersionNewer, type KharchaUpdate } from "@/lib/updates";

export default function AboutScreen() {
  const version = Constants.expoConfig?.version ?? "Unknown";
  const build = Constants.nativeBuildVersion ?? String(Constants.expoConfig?.android?.versionCode ?? "Unknown");
  const details = aboutDetails(version, build);
  const lower = version.toLowerCase();
  const rcMatch = lower.match(/rc(\d+)/);
  const stageBadge = rcMatch ? `RC${rcMatch[1]}` : lower.includes("rc") ? "RC" : lower.includes("beta") ? "BETA" : null;

  const [checking, setChecking] = useState(false);
  const [updateResult, setUpdateResult] = useState<KharchaUpdate | null>(null);
  const [updateStatus, setUpdateStatus] = useState<string>();

  async function handleCheckUpdates() {
    setChecking(true);
    setUpdateStatus(undefined);
    try {
      const latest = await checkForKharchaUpdate();
      if (isVersionNewer(latest.version, version)) {
        setUpdateResult(latest);
      } else {
        setUpdateResult(null);
        setUpdateStatus("You are on the latest release.");
      }
    } catch (e) {
      setUpdateResult(null);
      setUpdateStatus(e instanceof Error ? e.message : "Update check is unavailable right now.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <Screen title={SCREEN_COPY.about.title} subtitle={SCREEN_COPY.about.subtitle} showSettings={false}>
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10">
        <Card className="flex-row items-center gap-3.5">
          <KharchaMark size={56} />
          <View className="min-w-0 flex-1 gap-0.5">
            <View className="flex-row flex-wrap items-center gap-2">
              <Text variant="heading">Kharcha</Text>
              {stageBadge ? (
                <View className="rounded-full bg-lime-soft px-2.5 py-0.5">
                  <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-caption text-neem">
                    {stageBadge}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text variant="caption">Local-first itemised expense tracker</Text>
            <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
              {details.version}
            </Text>
          </View>
        </Card>

        {updateResult ? (
          <Card className="gap-3 border-lime bg-lime-soft">
            <View className="gap-0.5">
              <Text variant="body-strong" className="text-neem">
                New version available · v{updateResult.version}
              </Text>
              <Text variant="caption" className="text-neem">
                Verify the signed APK checksum on GitHub before installing.
              </Text>
            </View>
            <Button size="md" onPress={() => Linking.openURL(updateResult.releaseUrl).catch(() => {})}>
              View release on GitHub
            </Button>
          </Card>
        ) : null}

        <ListGroup>
          <View className="flex-row items-center justify-between gap-3 px-4 py-3.5">
            <View className="min-w-0 flex-1 gap-0.5">
              <Text variant="body-strong">Signing cert SHA-256</Text>
              <Text variant="caption" selectable style={{ fontVariant: ["tabular-nums"] }}>
                {shortCertFingerprint(RELEASE_SIGNING_CERT_SHA256)} · Signed release
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Share signing certificate fingerprint"
              hitSlop={6}
              onPress={() => Share.share({ message: RELEASE_SIGNING_CERT_SHA256 }).catch(() => {})}
              className="min-h-10 items-center justify-center rounded-full border border-border bg-surface-muted px-3.5 py-1.5 active:opacity-80"
            >
              <Text variant="caption" className="font-sans-semibold text-neem">
                Share
              </Text>
            </Pressable>
          </View>
          <Divider className="mx-4" />
          <Pressable
            accessibilityRole="button"
            onPress={handleCheckUpdates}
            className="min-h-14 flex-row items-center justify-between gap-3 px-4 py-3 active:bg-surface-muted"
          >
            <View className="min-w-0 flex-1 gap-0.5">
              <Text variant="body-strong">{checking ? "Checking GitHub releases…" : "Check for updates"}</Text>
              <Text variant="caption">
                {updateStatus ?? "Only contacts github.com when you tap here"}
              </Text>
            </View>
            <ChevronRight size={18} className="text-text-muted" />
          </Pressable>
          <Divider className="mx-4" />
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(KHARCHA_REPO_URL).catch(() => {})}
            className="min-h-14 flex-row items-center justify-between gap-3 px-4 py-3 active:bg-surface-muted"
          >
            <View className="min-w-0 flex-1 gap-0.5">
              <Text variant="body-strong">Open-source repository</Text>
              <Text variant="caption">github.com/lagnajit007/kharcha</Text>
            </View>
            <ChevronRight size={18} className="text-text-muted" />
          </Pressable>
        </ListGroup>

        <View className="flex-row items-start gap-2.5 rounded-card bg-surface-muted p-4">
          <Info size={18} className="mt-0.5 text-neem" />
          <Text variant="caption" className="flex-1">
            Before installing a sideloaded APK update, compare its SHA-256 checksum and signing certificate above with the
            GitHub release notes.
          </Text>
        </View>

        <View className="gap-5 px-1 pt-2">
          <View className="gap-1.5">
            <Text variant="label" className="uppercase tracking-wider text-text-muted">
              Why Kharcha
            </Text>
            <Text className="text-text">{details.why}</Text>
          </View>
          <View className="gap-1.5">
            <Text variant="label" className="uppercase tracking-wider text-text-muted">
              Your data
            </Text>
            <Text className="text-text">{details.data}</Text>
            <Text variant="caption">{details.backupContents}</Text>
            <Text variant="caption">{details.passwordLimit}</Text>
            <Text variant="caption">{details.uninstallLimit}</Text>
          </View>
          <View className="gap-1.5">
            <Text variant="label" className="uppercase tracking-wider text-text-muted">
              This release
            </Text>
            <Text variant="caption">{details.betaScope}</Text>
            <Text variant="caption">{details.network}</Text>
          </View>
        </View>
        <Button onPress={() => router.push("/feedback" as Href)}>Send feedback</Button>
        <Button variant="secondary" onPress={() => router.push("/backup")}>
          Backup and restore
        </Button>
      </ScrollView>
    </Screen>
  );
}
