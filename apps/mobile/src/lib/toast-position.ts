const TAB_FAB_BOTTOM_OFFSET = 80;
const TAB_FAB_HEIGHT = 52;
const TAB_TOAST_GAP = 12;

export function toastBottomOffset(inTabs: boolean, bottomInset: number) {
  if (!inTabs) return Math.max(bottomInset, 12) + 12;
  return Math.max(bottomInset, 6) + TAB_FAB_BOTTOM_OFFSET + TAB_FAB_HEIGHT + TAB_TOAST_GAP;
}
