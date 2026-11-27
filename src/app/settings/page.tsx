import { Settings } from "lucide-react";
import { Card } from "@/components/arc/card/card";
import { PageStub } from "@/components/page-stub";
import { ThemeSelector } from "@/components/theme-toggle";

export default function SettingsPage() {
  return (
    <>
      <PageStub
        title="Settings"
        emptyTitle="More settings soon"
        description="UPI apps, categories, goals, export and privacy controls arrive in later updates."
        icon={<Settings width={24} height={24} strokeWidth={1.5} />}
      />
      <Card title="Appearance" description="Light, dark, or follow your phone.">
        <ThemeSelector />
      </Card>
    </>
  );
}
