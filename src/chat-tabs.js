// Private tabs are account numbers. Both public tabs share the same typing indicator.
export const isRoom = (tab) => tab === "global" || tab === "local";

export function typingEvent(tab, draft) {
  const text = draft.trim();
  return isRoom(tab) && text && !text.startsWith("/") ? { t: "typing" } : null;
}
