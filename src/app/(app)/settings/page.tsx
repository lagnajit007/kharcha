import { Suspense } from "react";
import { Settings } from "lucide-react";
import { Button } from "@/components/arc/button/button";
import { Card } from "@/components/arc/card/card";
import { PageStub } from "@/components/page-stub";
import { ThemeSelector } from "@/components/theme-toggle";
import { requireOnboardedUser } from "@/lib/auth/session";
import { signOut } from "./actions";

/** Reads the session, so it streams in behind Suspense. */
async function AccountCard() {
  const { user, profile } = await requireOnboardedUser();
  return (
    <Card title="Account" description={profile.email ?? user.email ?? "Signed in with Google"}>
      <form action={signOut}>
        <Button type="submit" variant="secondary" className="w-full">
          Sign out
        </Button>
      </form>
    </Card>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageStub
        title="Settings"
        emptyTitle="More settings soon"
        description="UPI apps, categories, goals, export and privacy controls arrive in later updates."
        icon={<Settings width={24} height={24} strokeWidth={1.5} />}
      />
      <div className="flex flex-col gap-3">
        <Card title="Appearance" description="Light, dark, or follow your phone.">
          <ThemeSelector />
        </Card>
        <Suspense fallback={null}>
          <AccountCard />
        </Suspense>
      </div>
    </>
  );
}
