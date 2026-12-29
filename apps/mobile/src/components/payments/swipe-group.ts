type Handle = { close: () => void };

// Each list owns a group. A late close from a previous cell must not clear the active one.
export function createSwipeGroup() {
  let current: Handle | undefined;
  function close() {
    const previous = current;
    current = undefined;
    previous?.close();
  }
  return {
    close,
    claim(handle: Handle) {
      if (current === handle) return;
      close();
      current = handle;
    },
    release(handle: Handle) {
      if (current === handle) current = undefined;
    },
  };
}

export type SwipeGroup = ReturnType<typeof createSwipeGroup>;
