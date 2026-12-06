import { createContext, useContext } from "react";

const QuickAddScrollContext = createContext<(offsetY: number) => void>(() => {});

export const QuickAddScrollProvider = QuickAddScrollContext.Provider;

export function useQuickAddScrollReporter() {
  return useContext(QuickAddScrollContext);
}
