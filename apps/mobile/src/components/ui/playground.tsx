import { Dock } from "../navigation/dock";
import { KharchaAnimatedIcon } from "./animated-icon";
import { ReducePreview, useMotionEnabled } from "./motion";
import { useThemeColors, PreviewTheme, THEME_COLORS } from "./theme";
import { Money } from "./money";
import { SplitProgress } from "../payments/split-progress";
import { useMemo, useState } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Modal, ScrollView, View, useColorScheme } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { FlashList } from "@shopify/flash-list";
import { vars } from "nativewind";
import {
  Button,
  Chip,
  FieldMessage,
  IconButton,
  QuantityStepper,
  SearchField,
  SegmentedControl,
  Text,
} from "./primitives";
import { Pencil } from "./icons";
import { TransactionRow } from "../kharcha/transaction-row";
import { ItemTrend } from "../kharcha/item-trend";
import { ItemStats } from "../kharcha/recap-stats";
import { HideAmountsProvider } from "./hide-amounts";
import { PaymentReceipt } from "../payments/payment-receipt";
import { AmountInput } from "../payments/amount-input";
import { SwipeEdit } from "../payments/swipe-edit";
import { createSwipeGroup } from "../payments/swipe-group";
import { studioPayments } from "./studio-data";
import { parseRupees } from "@/lib/money";
import { paymentHint } from "../payments/payment-hint";

const trend = [4500, 9600, 0, 12000, 6500, 9120].map((totalPaise, i) => ({
  offset: i - 5,
  totalPaise,
  count: totalPaise ? 2 : 0,
  qty: totalPaise ? 2 : 0,
}));
const example = { thisMonth: { ...trend[5], avgPaise: 4560 }, sixMonths: trend };

function palette(scheme: "light" | "dark") {
  return vars(
    Object.fromEntries(
      Object.entries(THEME_COLORS[scheme]).filter(([, color]) => color.startsWith("#")).map(([name, color]) => [
        "--" + name.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()),
        color
          .slice(1)
          .match(/../g)!
          .map((v) => parseInt(v, 16))
          .join(" "),
      ]),
    ),
  );
}
export function Playground({ onClose }: { onClose: () => void }) {
  const system = useColorScheme();
  const [scheme, setScheme] = useState<"dark" | "light">(system === "dark" ? "dark" : "light");
  const colors = useMemo(() => palette(scheme), [scheme]);
  const [reduced, setReduced] = useState(false);
  const [masked, setMasked] = useState(false);
  const systemMotion = useMotionEnabled();
  const motion = systemMotion && !reduced;
  const [page, setPage] = useState("ledger");
  const [now] = useState(Date.now);
  const rows = useMemo(() => studioPayments(now), [now]);
  const [swipes] = useState(createSwipeGroup);
  const [mode, setMode] = useState("ready");
  const [amount, setAmount] = useState("");
  const [query, setQuery] = useState("");
  const [qty, setQty] = useState(1);
  const [selected, setSelected] = useState(false);
  const [split, setSplit] = useState("ok");
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState(rows[0]);
  function changePage(next: string) {
    swipes.close();
    setMessage("");
    setPage(next);
  }
  function reset() {
    changePage("ledger");
    setMode("ready");
    setSplit("ok");
    setAmount("");
    setQuery("");
    setQty(1);
    setSelected(false);
    setReceipt(rows[0]);
    setReduced(false);
    setMasked(false);
    setScheme(system === "dark" ? "dark" : "light");
  }
  return (
    <Modal onRequestClose={onClose} animationType={systemMotion ? "fade" : "none"}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <PreviewTheme value={scheme}>
          <ReducePreview.Provider value={!motion}>
            <View style={colors} className="flex-1">
              <SafeAreaView className="flex-1 bg-canvas">
                <View className="flex-row items-center gap-1 px-5">
                  <Text variant="heading" className="flex-1" accessibilityRole="header">
                    Kharcha UI Studio
                  </Text>
                  <Button variant="tertiary" size="md" onPress={onClose}>
                    Close
                  </Button>
                </View>
                <View className="gap-2 px-5 pb-2">
                  <SegmentedControl
                    options={[
                      { id: "ui", label: "UI" },
                      { id: "ledger", label: "Ledger" },
                      { id: "entry", label: "Entry" },
                      { id: "receipt", label: "Receipt" },
                    ]}
                    value={page}
                    onChange={changePage}
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerClassName="gap-2"
                    keyboardShouldPersistTaps="handled"
                  >
                    <Chip
                      label="Dark"
                      selected={scheme === "dark"}
                      onPress={() => setScheme(scheme === "dark" ? "light" : "dark")}
                    />
                    <Chip label="Trend" selected={page === "trend"} onPress={() => changePage("trend")} />
                    <Chip
                      label="Reduce motion"
                      selected={!motion}
                      onPress={() => {
                        swipes.close();
                        setReduced(!reduced);
                      }}
                    />
                    <Button size="md" variant="tertiary" onPress={reset}>
                      Reset
                    </Button>
                  </ScrollView>
                  <Text variant="caption">Synthetic data only · No changes are saved</Text>
                </View>
                {page === "trend" ? (
                  <HideAmountsProvider value={{ hidden: masked, toggle: () => setMasked(!masked) }}>
                    <ScrollView contentContainerClassName="gap-3 px-5 pb-12">
                      <View className="gap-2 rounded-card bg-surface p-4">
                        <View className="flex-row flex-wrap items-center justify-between">
                          <Text variant="heading">Last 6 months</Text>
                          <Chip label="Hide amounts" selected={masked} onPress={() => setMasked(!masked)} />
                        </View>
                        <ItemTrend points={trend} anchor={now} />
                      </View>
                      <ItemStats detail={example} now={now} monthOffset={0} />
                    </ScrollView>
                  </HideAmountsProvider>
                ) : page === "ui" ? (
                  <Foundations onAdd={() => changePage("entry")} />
                ) : page === "ledger" ? (
                  <FlashList
                    extraData={motion}
                    data={rows}
                    keyExtractor={(p) => String(p.id)}
                    onScrollBeginDrag={swipes.close}
                    contentContainerClassName="px-5 pb-10"
                    ListHeaderComponent={
                      <Text variant="label" className="py-3">
                        {motion ? "300 payments · Swipe left to edit" : "300 payments · Tap the pencil to edit"}
                      </Text>
                    }
                    renderItem={({ item }) => {
                      const edit = () => {
                        setReceipt(item);
                        setAmount(String(item.amountPaise / 100));
                        changePage("entry");
                      };
                      return (
                        <SwipeEdit identity={String(item.id)} group={swipes} reduced={!motion} onEdit={edit}>
                          <TransactionRow
                            payment={item}
                            showDivider
                            onPress={(p) => {
                              setReceipt(p);
                              changePage("receipt");
                            }}
                            actions={
                              <IconButton label={`Edit ${item.shopName}`} onPress={edit}>
                                <Pencil size={18} className="text-neem" />
                              </IconButton>
                            }
                          />
                        </SwipeEdit>
                      );
                    }}
                  />
                ) : (
                  <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 px-5 pb-12 pt-3">
                    {page === "receipt" ? (
                      <>
                        <PaymentReceipt payment={receipt} now={now} />
                        <View className="flex-row flex-wrap gap-2">
                          {[0, 2, 3].map((i, j) => (
                            <Chip
                              key={i}
                              label={["Debit", "Long name", "Refund"][j]}
                              selected={receipt === rows[i]}
                              onPress={() => setReceipt(rows[i])}
                            />
                          ))}
                        </View>
                        <View className="gap-2 rounded-card bg-surface p-4">
                          <Text variant="card-title">Split allocation</Text>
                          <SegmentedControl
                            options={[
                              { id: "left", label: "Short" },
                              { id: "ok", label: "Exact" },
                              { id: "over", label: "Over" },
                            ]}
                            value={split}
                            onChange={setSplit}
                          />
                          <SplitProgress
                            target={10000}
                            status={
                              split === "left"
                                ? { state: "left", diff: 2500 }
                                : split === "over"
                                  ? { state: "over", diff: 1 }
                                  : { state: "ok", diff: 0 }
                            }
                          />
                        </View>
                      </>
                    ) : (
                      <>
                        <SegmentedControl
                          options={[
                            { id: "ready", label: "Ready" },
                            { id: "busy", label: "Busy" },
                            { id: "error", label: "Error" },
                          ]}
                          value={mode}
                          onChange={(value) => {
                            setMode(value);
                            setMessage("");
                          }}
                        />
                        <AmountInput
                          value={amount}
                          onChangeText={(v) => {
                            setAmount(v);
                            setMessage("");
                          }}
                        />
                        <Text variant="card-title">{receipt.shopName}</Text>
                        <SearchField value={query} onChangeText={setQuery} placeholder="Search items" />
                        <View className="flex-row flex-wrap items-center justify-between gap-2">
                          {"groceries".includes(query.trim().toLowerCase()) ? (
                            <Chip label="Groceries" selected={selected} onPress={() => setSelected(!selected)} />
                          ) : (
                            <Text variant="caption">No matching items</Text>
                          )}
                          <QuantityStepper
                            value={qty}
                            label="Groceries"
                            max={99}
                            onChange={(delta) => setQty(qty + delta)}
                          />
                        </View>
                        {mode === "error" ? (
                          <FieldMessage error>Couldn’t save. Please try again.</FieldMessage>
                        ) : (
                          <FieldMessage>
                            {message || paymentHint(amount, parseRupees(amount), "Studio", null) || "Ready to preview"}
                          </FieldMessage>
                        )}
                        <Button
                          loading={mode === "busy"}
                          disabled={mode === "error" || !parseRupees(amount)}
                          onPress={() => setMessage("Preview complete. No payment saved.")}
                        >
                          {mode === "busy" ? "Saving…" : "Preview save"}
                        </Button>
                      </>
                    )}
                  </ScrollView>
                )}
              </SafeAreaView>
            </View>
          </ReducePreview.Provider>
        </PreviewTheme>
      </GestureHandlerRootView>
    </Modal>
  );
}

function Foundations({ onAdd }: { onAdd: () => void }) {
  const colors = useThemeColors();
  const [active, select] = useState(0);
  const [replay, setReplay] = useState(0);
  return (
    <ScrollView contentContainerClassName="gap-3 py-6">
      <Text variant="heading" className="px-5">
        Navigation and icons
      </Text>
      <Dock active={active} select={select} add={onAdd} />
      <View className="gap-3 px-5">
        <View key={replay} className="flex-row justify-between">
          {(["House", "ReceiptText", "LayoutGrid", "Plus", "Search", "SlidersHorizontal", "CircleCheck"] as const).map(
            (name) => (
              <KharchaAnimatedIcon key={name} name={name} color={colors.neem} />
            ),
          )}
        </View>
        <Button variant="secondary" onPress={() => setReplay((n) => n + 1)}>
          Replay icons
        </Button>
        <Text variant="heading">Typography and amounts</Text>
        <Money paise={14000050} size="hero" colorClass="text-text" />
        <Text variant="title">Monthly spending</Text>
        <Text variant="body-strong">Groceries</Text>
        <Text>Payment received</Text>
        <Text variant="label" className="text-credit">
          +₹1,250
        </Text>
        <Text variant="caption">Today</Text>
        <Text variant="heading">Colour and meaning</Text>
        {Object.entries(colors).map(([role, color]) => (
          <View key={role} className="flex-row items-center gap-3">
            <View className="h-8 w-8 rounded-full border border-border" style={{ backgroundColor: color }} />
            <Text>{role}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
