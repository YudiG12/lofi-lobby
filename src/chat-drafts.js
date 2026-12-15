// The visible input owns its text. Only inactive conversations have entries in this map,
// so sending or deleting a message cannot leave an old copy behind.
export function createChatDrafts(input, beforeChange) {
  const drafts = new Map();
  let current = "global";

  function save(key, value) {
    if (value) drafts.set(key, value);
    else drafts.delete(key);
  }
  function take(key) {
    const value = drafts.get(key) ?? "";
    drafts.delete(key);
    return value;
  }
  return {
    select(tab, scene) {
      const next = tab === "local" ? "local:" + scene : tab;
      if (next === current) return;
      beforeChange();
      save(current, input.value);
      current = next;
      input.value = take(next);
    },
    // A private conversation moves between the shared input and its own floating window.
    hasDrafts: () => !!input.value || drafts.size > 0,
    save,
    take,
    clear() {
      beforeChange();
      drafts.clear();
      input.value = "";
    },
  };
}
