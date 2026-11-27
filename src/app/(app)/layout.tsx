import { AppHeader } from "@/components/app-header";
import FloatingNav from "@/components/ui/floating-nav";

/** Signed-in app shell. Landing and sign-in pages (M1) live outside this group, so they get no nav. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col">
      <AppHeader />
      <main className="flex flex-1 flex-col px-4 pb-[112px]">{children}</main>
      {/* M5 wires the real inbox count. */}
      <FloatingNav inboxCount={0} />
    </div>
  );
}
