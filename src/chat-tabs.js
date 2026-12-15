// Private tabs are account numbers. Both public tabs share the same typing indicator.
export const isRoom = (tab) => tab === "global" || tab === "local";

export function typingEvent(tab, draft) {
  const text = draft.trim();
  return isRoom(tab) && text && !text.startsWith("/") ? { t: "typing" } : null;
}

// Only refreshes within the same burst are throttled. A stop ends that burst immediately.
export function createTypingBurst() {
  let last = null;
  return {
    startOrRefresh(now) {
      if (last !== null && now - last < 2500) return false;
      last = now;
      return true;
    },
    stop() {
      const active = last !== null;
      last = null;
      return active;
    },
  };
}
