import { ChartColumn } from "lucide-react";
import { PageStub } from "@/components/page-stub";

export default function InsightsPage() {
  return (
    <PageStub
      title="Insights"
      emptyTitle="Nothing to chart yet"
      description="Once you have a few payments, see spend by item, category, shop and UPI app."
      icon={<ChartColumn width={24} height={24} strokeWidth={1.5} />}
    />
  );
}
