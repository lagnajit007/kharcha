import { View } from "react-native";
import { useQuery } from "@/db/provider";
import { Empty, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { ChartColumn } from "@/components/ui/icons";
import { sql } from "drizzle-orm";

const TAGGED_NEEDED = 5;

/** Items (PRD §7): habits by item arrive in Phase E; until then, say what will appear and when. */
export default function Items() {
  const tagged = useQuery((db) =>
    Number(db.get<{ n: number }>(sql`select count(*) as n from payment where status = 'tagged'`)?.n ?? 0),
  );
  const left = Math.max(TAGGED_NEEDED - tagged, 0);
  return (
    <Screen title="Items">
      <Empty
        icon={<ChartColumn size={24} className="text-text-muted" />}
        title="Your habits, item by item"
        body={
          left
            ? `Tag ${left} more ${left === 1 ? "payment" : "payments"} with what you bought. Then this shows how much you spend on each item, how often, and how prices change.`
            : "You've tagged enough payments. Item trends, counts and price history arrive in a later update."
        }
      />
      <View className="px-8">
        <Text variant="caption" className="text-center">
          {tagged} tagged so far
        </Text>
      </View>
    </Screen>
  );
}
