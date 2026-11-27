import { Plus } from "lucide-react";
import { PageStub } from "@/components/page-stub";

export default function AddPage() {
  return (
    <PageStub
      title="Add a payment"
      emptyTitle="Quick add is coming"
      description="Log an amount, the shop and what you bought in a few taps."
      icon={<Plus width={24} height={24} strokeWidth={1.5} />}
    />
  );
}
