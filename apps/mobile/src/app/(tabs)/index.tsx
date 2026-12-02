import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useQuery } from "@/db/provider";
import { monthSummary } from "@/db/repo";
import { formatINR } from "@/lib/money";
import { monthName } from "@/lib/days";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { useNow } from "@/hooks/use-now";
import { PaymentRow } from "@/components/payments/payment-row";
import { Button, Card, Empty, Section, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { Wallet } from "@/components/ui/icons";

function Bars({ rows }: { rows: { key: string | number; name: string; totalPaise: number; meta?: string }[] }) {
  const max = Math.max(...rows.map((r) => r.totalPaise), 1);
  return (
    <View className="gap-3">
      {rows.map((r) => (
        <View key={r.key} className="gap-2">
          <View className="flex-row justify-between">
            <Text>{r.name}</Text>
            <Text className="font-semibold">{formatINR(r.totalPaise)}</Text>
          </View>
          <View className="flex-row items-center gap-3">
            <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <View
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.max((r.totalPaise / max) * 100, 3)}%` }}
              />
            </View>
            {r.meta && (
              <Text variant="small" className="w-20 text-right">
                {r.meta}
              </Text>
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Home (A6): "Where did my money go this month?" */
export default function Home() {
  const { openAdd, openDetail } = usePaymentsUi();
  const now = useNow();
  const s = useQuery((db) => monthSummary(db, now), [now]);

  if (!s.recent.length) {
    return (
      <Screen title="Kharcha">
        <Empty
          icon={<Wallet size={24} className="text-secondary" />}
          title="No spending yet"
          body="Let Kharcha read your bank SMS to bring payments in, or add one by hand."
          action={
            <View className="gap-2">
              <Button onPress={() => router.push("/capture")}>Read bank SMS</Button>
              <Button variant="secondary" onPress={() => openAdd()}>
                Add a payment
              </Button>
            </View>
          }
        />
      </Screen>
    );
  }

  const diff = s.thisMonthPaise - s.lastMonthPaise;
  const percent = s.lastMonthPaise ? Math.round((diff / s.lastMonthPaise) * 100) : null;

  return (
    <Screen title="Kharcha">
      <ScrollView contentContainerClassName="gap-3 px-4 pb-28">
        <Card className="gap-1 p-5" accessibilityLabel={`Spent in ${monthName(now)}: ${formatINR(s.thisMonthPaise)}`}>
          <Text variant="small">Spent in {monthName(now)}</Text>
          <Text variant="display" testID="month-total">
            {formatINR(s.thisMonthPaise)}
          </Text>
          <View className="flex-row flex-wrap items-center gap-2">
            {percent !== null && (
              <View className={cn("rounded-full px-2 py-1", diff > 0 ? "bg-danger/10" : "bg-success/10")}>
                <Text className={cn("text-sm font-semibold", diff > 0 ? "text-danger" : "text-success")}>
                  {diff > 0 ? "+" : ""}
                  {percent}% vs {monthName(now, -1)}
                </Text>
              </View>
            )}
            <Text variant="small">
              {formatINR(s.lastMonthPaise)} in {monthName(now, -1)}
            </Text>
          </View>
        </Card>

        {s.topItems.length > 0 && (
          <Section title="Top items">
            <Bars
              rows={s.topItems.map((i) => ({
                key: i.id,
                name: i.name,
                totalPaise: i.totalPaise,
                meta: i.qty > i.count ? `${i.qty} bought` : `${i.count}×`,
              }))}
            />
          </Section>
        )}

        {s.topCategories.length > 0 && (
          <Section title="Top categories">
            <Bars rows={s.topCategories.map((c) => ({ key: c.id, name: c.name, totalPaise: c.totalPaise }))} />
          </Section>
        )}

        <Section
          title="Recent payments"
          action={
            <Button variant="ghost" onPress={() => router.navigate("/payments")}>
              See all
            </Button>
          }
        >
          {s.recent.map((p) => (
            <PaymentRow key={p.id} payment={p} onPress={openDetail} />
          ))}
        </Section>
      </ScrollView>
    </Screen>
  );
}
