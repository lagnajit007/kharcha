export function excludeToTagFromRecent<T extends { id: number }>(
  recent: T[],
  toTag: { id: number }[],
): T[] {
  if (!toTag.length) return recent;
  const hiddenIds = new Set(toTag.map((p) => p.id));
  return recent.filter((p) => !hiddenIds.has(p.id));
}

export function shouldShowSwipeHint(sessionsSeen: number, hasSwiped: boolean): boolean {
  if (hasSwiped) return false;
  return sessionsSeen <= 3;
}
