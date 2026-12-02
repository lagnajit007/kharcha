import { FlatList, Share, View } from "react-native";
import { useDb, useQuery } from "@/db/provider";
import { dismissUnrecognised, listUnrecognised } from "@/db/repo";
import { findAmount, maskMessage } from "@/capture/parse/util";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { useNow } from "@/hooks/use-now";
import { Button, Card, Empty, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { ShieldCheck } from "@/components/ui/icons";

/**
 * Unrecognised messages (PRD B9): bank SMS that look like a payment but couldn't be read. Nothing is
 * sent anywhere; "Share format" opens the share sheet with a masked copy the person chooses to send.
 */
export default function Unrecognised() {
  const { mutate } = useDb();
  const { openAdd } = usePaymentsUi();
  const now = useNow();
  const rows = useQuery((db) => listUnrecognised(db));

  return (
    <Screen title="Unrecognised" showSettings={false}>
      <FlatList
        data={rows}
        keyExtractor={(r) => String(r.id)}
        contentContainerClassName="gap-3 px-4 pb-28"
        ListHeaderComponent={
          rows.length ? (
            <Text variant="caption" className="pb-1">
              These look like payments but Kharcha couldn&apos;t read them. Add them by hand, or share the format so a
              future update can read them.
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <Empty
            icon={<ShieldCheck size={24} className="text-text-muted" />}
            title="Nothing to check"
            body="Every bank SMS so far was read, or wasn't a payment."
          />
        }
        renderItem={({ item: r }) => (
          <Card className="gap-3">
            <Text variant="caption">
              {r.sender ?? "Unknown sender"} · {dayLabel(istDayKey(r.receivedAt), now)}, {formatTime(r.receivedAt)}
            </Text>
            <Text>{r.text}</Text>
            <View className="flex-row flex-wrap gap-2">
              <Button onPress={() => openAdd({ amountPaise: findAmount(r.text) })}>Add by hand</Button>
              <Button variant="secondary" onPress={() => mutate((db) => dismissUnrecognised(db, r.id))}>
                Not a payment
              </Button>
              <Button variant="tertiary" onPress={() => Share.share({ message: maskMessage(r.text) }).catch(() => {})}>
                Share format
              </Button>
            </View>
          </Card>
        )}
      />
    </Screen>
  );
}
