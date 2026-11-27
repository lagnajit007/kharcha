import { Inbox } from "lucide-react";
import { PageStub } from "@/components/page-stub";

export default function InboxPage() {
  return (
    <PageStub
      title="Inbox"
      emptyTitle="All caught up"
      description="Payments that need items, matches or a quick check will wait here."
      icon={<Inbox width={24} height={24} strokeWidth={1.5} />}
    />
  );
}
