import { ReceiptText } from "lucide-react";
import { PageStub } from "@/components/page-stub";

export default function TransactionsPage() {
  return (
    <PageStub
      title="Payments"
      emptyTitle="No payments yet"
      description="Every UPI payment you add or import will show up here, grouped by day."
      icon={<ReceiptText width={24} height={24} strokeWidth={1.5} />}
    />
  );
}
