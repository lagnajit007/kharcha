const TAB_BAR_HEIGHT = 68;
const TAB_TOAST_GAP = 12;

export function toastBottomOffset(inTabs: boolean, bottomInset: number) {
  if (!inTabs) return Math.max(bottomInset, 12) + 12;
  return Math.max(bottomInset, 6) + TAB_BAR_HEIGHT + TAB_TOAST_GAP;
}
