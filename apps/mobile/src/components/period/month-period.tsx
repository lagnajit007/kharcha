import { PressableSpring, Reveal, SpringControls } from "@/components/ui/PressableSpring";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, View } from "react-native";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { AppBottomSheetModal } from "@/components/ui/bottom-sheet";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { Text, TextButton } from "@/components/ui/primitives";
import { useDb, useQuery } from "@/db/provider";
import { earliestPaymentAt, paymentMonthOffsets } from "@/db/repo";
import { monthAtOffset, monthOffsetForTimestamp, monthOffsetForYearMonth } from "@/lib/days";
import { useNow } from "@/hooks/use-now";

function useReducedMotionFlag(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled?.()
      .then((val) => {
        if (active) setReduced(Boolean(val));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (val) => {
      if (active) setReduced(Boolean(val));
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);
  return reduced;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const MONTH_SHEET_SNAP_POINTS = ["70%"];

type MonthPeriodContextValue = {
  monthOffset: number;
  earliestOffset: number;
  isSwitchingMonth: boolean;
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
  const reduced = useReducedMotionFlag();
  const earliestAt = useQuery(earliestPaymentAt);
  const earliestOffset = earliestAt === null ? 0 : Math.min(0, monthOffsetForTimestamp(now, earliestAt));
  const [storedOffset, setOffset] = useState(0);
  const [isSwitchingMonth, setIsSwitchingMonth] = useState(false);
  const switchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const monthOffset = Math.max(earliestOffset, Math.min(0, storedOffset));
  const sheetRef = useRef<BottomSheetModal>(null);
  const [pickerYear, setPickerYear] = useState(() => monthAtOffset(now, 0).year);
  const [monthsWithData, setMonthsWithData] = useState<number[]>([0]);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    };
  }, []);

  const setMonthOffset = useCallback(
    (offset: number) => {
      const next = Math.trunc(offset);
      setOffset(next);
      if (!reduced) {
        if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
        setIsSwitchingMonth(true);
        switchTimerRef.current = setTimeout(() => setIsSwitchingMonth(false), 160);
      }
    },
    [reduced],
  );
  const openMonthPicker = useCallback(() => {
    setMonthsWithData(paymentMonthOffsets(db, now));
    setPickerYear(monthAtOffset(now, monthOffset).year);
    sheetRef.current?.present();
  }, [db, monthOffset, now]);
  const closeMonthPicker = useCallback(() => {
    sheetRef.current?.dismiss();
  }, []);
  const value = { monthOffset, earliestOffset, isSwitchingMonth, setMonthOffset, openMonthPicker };

  return (
    <MonthPeriodContext.Provider value={value}>
      {children}
      <MonthPickerSheet
        sheetRef={sheetRef}
        now={now}
        offset={monthOffset}
        earliestOffset={earliestOffset}
        year={pickerYear}
        monthsWithData={monthsWithData}
        setOffset={setMonthOffset}
        setYear={setPickerYear}
        onClose={closeMonthPicker}
      />
    </MonthPeriodContext.Provider>
  );
}

function MonthPickerSheet({
  sheetRef,
  now,
  offset,
  earliestOffset,
  year,
  monthsWithData,
  setOffset,
  setYear,
  onClose,
}: {
  sheetRef: React.RefObject<BottomSheetModal | null>;
  now: number;
  offset: number;
  earliestOffset: number;
  year: number;
  monthsWithData: number[];
  setOffset: (offset: number) => void;
  setYear: (year: number) => void;
  onClose: () => void;
}) {
  const current = monthAtOffset(now, 0);
  const earliest = monthAtOffset(now, earliestOffset);
  const selected = monthAtOffset(now, offset);

  return (
    <AppBottomSheetModal
      ref={sheetRef}
      animateOnMount={false}
      snapPoints={MONTH_SHEET_SNAP_POINTS}
      enableDynamicSizing={false}
    >
      <BottomSheetScrollView contentContainerClassName="px-5 pb-8">
        <SpringControls.Provider value>
          <Reveal>
            <View className="gap-5">
              <View className="flex-row items-center justify-between">
                <Text variant="heading">Choose month</Text>
                <TextButton
                  accessibilityLabel="This month"
                  onPress={() => {
                    setOffset(0);
                    onClose();
                  }}
                >
                  This month
                </TextButton>
              </View>

              <View className="flex-row items-center justify-between">
                <PressableSpring
                  accessibilityRole="button"
                  accessibilityLabel="Previous year"
                  accessibilityState={{ disabled: year <= earliest.year }}
                  disabled={year <= earliest.year}
                  onPress={() => setYear(year - 1)}
                  className="h-[48px] w-[48px] items-center justify-center rounded-full active:bg-surface-muted"
                >
                  <ChevronLeft size={18} className={year <= earliest.year ? "text-text-faint" : "text-text"} />
                </PressableSpring>
                <Text variant="heading">{year}</Text>
                <PressableSpring
                  accessibilityRole="button"
                  accessibilityLabel="Next year"
                  accessibilityState={{ disabled: year >= current.year }}
                  disabled={year >= current.year}
                  onPress={() => setYear(year + 1)}
                  className="h-[48px] w-[48px] items-center justify-center rounded-full active:bg-surface-muted"
                >
                  <ChevronRight size={18} className={year >= current.year ? "text-text-faint" : "text-text"} />
                </PressableSpring>
              </View>

              <View className="flex-row flex-wrap gap-y-2">
                {MONTHS.map((label, index) => {
                  const month = index + 1;
                  const targetOffset = monthOffsetForYearMonth(now, year, month);
                  const disabled = targetOffset > 0 || targetOffset < earliestOffset;
                  const isSelected = selected.year === year && selected.month === month;
                  const hasData = monthsWithData.includes(targetOffset);
                  return (
                    <PressableSpring
                      key={label}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: isSelected, disabled }}
                      disabled={disabled}
                      onPress={() => {
                        setOffset(targetOffset);
                        onClose();
                      }}
                      className={`w-1/3 items-center px-1 ${disabled ? "opacity-35" : ""}`}
                    >
                      <View
                        className={`min-h-[48px] w-full items-center justify-center rounded-full ${isSelected ? "bg-lime" : "bg-surface-muted"}`}
                      >
                        <Text
                          variant="label"
                          className={isSelected ? "text-on-lime" : hasData ? "text-text" : "text-text-faint"}
                        >
                          {label.slice(0, 3)}
                        </Text>
                      </View>
                    </PressableSpring>
                  );
                })}
              </View>
            </View>
          </Reveal>
        </SpringControls.Provider>
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
}
