import { createContext, useContext, type ReactNode } from "react";

export const HIDE_AMOUNTS_KEY = "privacy.hideAmounts";

export type HideAmountsContextValue = {
  hidden: boolean;
  toggle: () => void;
};

const HideAmountsContext = createContext<HideAmountsContextValue>({
  hidden: false,
  toggle: () => {},
});

/** Pure UI context provider for "hide amounts" state; persistence lives in app root (`_layout.tsx`). */
export function HideAmountsProvider({
  value,
  children,
}: {
  value: HideAmountsContextValue;
  children: ReactNode;
}) {
  return <HideAmountsContext.Provider value={value}>{children}</HideAmountsContext.Provider>;
}

/** Reads and toggles app-wide amount masking across Money, MoneyCard, TransactionRow, and Recap. */
export function useHideAmounts(): HideAmountsContextValue {
  return useContext(HideAmountsContext);
}
