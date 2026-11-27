import { Wallet } from "lucide-react";
import { PageStub } from "@/components/page-stub";

export default function HomePage() {
  return (
    <PageStub
      title="Home"
      emptyTitle="No spending yet"
      description="Add your first UPI payment to see where your money goes this month."
      icon={<Wallet width={24} height={24} strokeWidth={1.5} />}
    />
  );
}
