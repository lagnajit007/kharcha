import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { AppBottomSheetModal } from "@/components/ui/bottom-sheet";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { Text } from "@/components/ui/primitives";
import { useDb, useQuery } from "@/db/provider";
import { earliestPaymentAt, paymentMonthOffsets } from "@/db/repo";
import { monthAtOffset, monthOffsetForTimestamp, monthOffsetForYearMonth } from "@/lib/days";
import { useNow } from "@/hooks/use-now";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type MonthPeriodContextValue = {
  monthOffset: number;
  earliestOffset: number;
  setMonthOffset: (offset: number) => void;
  openMonthPicker: () => void;
};

const MonthPeriodContext = createContext<MonthPeriodContextValue | null>(null);

export function useMonthPeriod() {
  const value = useContext(MonthPeriodContext);
  if (!value) throw new Error("useMonthPeriod outside MonthPeriodProvider");
  return value;
}

export function MonthPeriodProvider({ children }: { children: ReactNode }) {
  const { db } = useDb();
  const now = useNow();
  const earliestAt = useQuery(earliestPaymentAt);
  const earliestOffset = earliestAt === null ? 0 : Math.min(0, monthOffsetForTimestamp(now, earliestAt));
  const [storedOffset, setOffset] = useState(0);
  const monthOffset = Math.max(earliestOffset, Math.min(0, storedOffset));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => monthAtOffset(now, 0).year);
  const [monthsWithData, setMonthsWithData] = useState<number[]>([0]);
  const setMonthOffset = useCallback(
    (offset: number) => setOffset(Math.trunc(offset)),
    [],
  );
  const openMonthPicker = useCallback(() => {
    setMonthsWithData(paymentMonthOffsets(db, now));
    setPickerYear(monthAtOffset(now, monthOffset).year);
    setPickerOpen(true);
  }, [db, monthOffset, now]);
  const value = { monthOffset, earliestOffset, setMonthOffset, openMonthPicker };

  return (
    <MonthPeriodContext.Provider value={value}>
      {children}
      <MonthPickerSheet
        now={now}
        offset={monthOffset}
        earliestOffset={earliestOffset}
        year={pickerYear}
        monthsWithData={monthsWithData}
        open={pickerOpen}
        setOffset={setMonthOffset}
        setYear={setPickerYear}
        onDismiss={() => setPickerOpen(false)}
      />
    </MonthPeriodContext.Provider>
  );
}

function MonthPickerSheet({
  now,
  offset,
  earliestOffset,
  year,
  monthsWithData,
  open,
  setOffset,
  setYear,
  onDismiss,
}: {
  now: number;
  offset: number;
  earliestOffset: number;
  year: number;
  monthsWithData: number[];
  open: boolean;
  setOffset: (offset: number) => void;
  setYear: (year: number) => void;
  onDismiss: () => void;
}) {
  const sheetRef = useRef<BottomSheetModal>(null);
  const current = monthAtOffset(now, 0);
  const earliest = monthAtOffset(now, earliestOffset);
  const selected = monthAtOffset(now, offset);

  useEffect(() => {
    if (open) sheetRef.current?.present();
    else sheetRef.current?.dismiss();
  }, [open]);

  return (
    <AppBottomSheetModal
      ref={sheetRef}
      snapPoints={["70%"]}
      enableDynamicSizing={false}
      onDismiss={onDismiss}
    >
      <BottomSheetScrollView contentContainerClassName="gap-5 px-5 pb-8">
        <View className="flex-row items-center justify-between">
          <Text variant="title">Choose month</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="This month"
            onPress={() => {
              setOffset(0);
              onDismiss();
            }}
            className="min-h-11 justify-center px-2"
          >
            <Text variant="label" className="text-neem">This month</Text>
          </Pressable>
        </View>

        <View className="flex-row items-center justify-between">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous year"
            accessibilityState={{ disabled: year <= earliest.year }}
            disabled={year <= earliest.year}
            onPress={() => setYear(year - 1)}
            className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-muted"
          >
            <ChevronLeft size={18} className={year <= earliest.year ? "text-text-faint" : "text-text"} />
          </Pressable>
          <Text variant="heading">{year}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next year"
            accessibilityState={{ disabled: year >= current.year }}
            disabled={year >= current.year}
            onPress={() => setYear(year + 1)}
            className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-muted"
          >
            <ChevronRight size={18} className={year >= current.year ? "text-text-faint" : "text-text"} />
          </Pressable>
        </View>

        <View className="flex-row flex-wrap gap-y-2">
          {MONTHS.map((label, index) => {
            const month = index + 1;
            const targetOffset = monthOffsetForYearMonth(now, year, month);
            const disabled = targetOffset > 0 || targetOffset < earliestOffset;
            const isSelected = selected.year === year && selected.month === month;
            const hasData = monthsWithData.includes(targetOffset);
            return (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: isSelected, disabled }}
                disabled={disabled}
                onPress={() => {
                  setOffset(targetOffset);
                  onDismiss();
                }}
                className={`w-1/3 items-center px-1 ${disabled ? "opacity-35" : ""}`}
              >
                <View className={`min-h-12 w-full items-center justify-center rounded-full ${isSelected ? "bg-lime" : "bg-surface-muted"}`}>
                  <Text variant="label" className={isSelected ? "text-on-lime" : hasData ? "text-text" : "text-text-faint"}>{label.slice(0, 3)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
}
