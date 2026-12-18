import Constants from "expo-constants";
import { router, type Href } from "expo-router";
import { ScrollView, View } from "react-native";
import { KharchaMark } from "@/components/kharcha/brand-mark";
import { Button, Section, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import { aboutDetails } from "@/lib/about-content";

export default function AboutScreen() {
  const version = Constants.expoConfig?.version ?? "Unknown";
  const build = Constants.nativeBuildVersion ?? String(Constants.expoConfig?.android?.versionCode ?? "Unknown");
  const details = aboutDetails(version, build);
  const lower = version.toLowerCase();
  const stageBadge = lower.includes("rc1") ? "RC1" : lower.includes("rc") ? "RC" : lower.includes("beta") ? "BETA" : null;

  return (
    <Screen title={SCREEN_COPY.about.title} subtitle={SCREEN_COPY.about.subtitle} showSettings={false}>
      <ScrollView contentContainerClassName="gap-5 px-5 pb-8">
        <View className="items-center gap-2 py-3">
          <KharchaMark size={64} />
          <View className="flex-row items-center gap-2">
            <Text variant="title">Kharcha</Text>
            {stageBadge ? (
              <View className="rounded-full bg-lime-soft px-2.5 py-0.5">
                <Text maxFontSizeMultiplier={1.2} className="font-sans-semibold text-caption text-neem">
                  {stageBadge}
                </Text>
              </View>
            ) : null}
          </View>
          <Text variant="caption">{details.version}</Text>
        </View>
        <Section title="Why Kharcha">
          <Text>{details.why}</Text>
        </Section>
        <Section title="Your data">
          <Text>{details.data}</Text>
          <Text>{details.backupContents}</Text>
          <Text>{details.passwordLimit}</Text>
          <Text>{details.uninstallLimit}</Text>
        </Section>
        <Section title="This release">
          <Text>{details.betaScope}</Text>
          <Text>{details.network}</Text>
        </Section>
        <Button onPress={() => router.push("/feedback" as Href)}>Send feedback</Button>
        <Button variant="secondary" onPress={() => router.push("/backup")}>
          Backup and restore
        </Button>
      </ScrollView>
    </Screen>
  );
}
