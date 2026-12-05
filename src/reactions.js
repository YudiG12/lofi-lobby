// Chat message reactions: quick 5-emoji picker and synced counters below each chat line.
import "./reactions.css";

export const REACTIONS = [
  { key: "heart", emoji: "❤️", label: "heart" },
  { key: "laugh", emoji: "😂", label: "laugh" },
  { key: "eyes", emoji: "👀", label: "eyes" },
  { key: "coffee", emoji: "☕", label: "coffee" },
  { key: "music", emoji: "🎵", label: "music" },
];

const BY_KEY = new Map(REACTIONS.map((r) => [r.key, r]));
const REACT_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5s1.2 1.8 3.5 1.8 3.5-1.8 3.5-1.8"/><path d="M9 10h.01M15 10h.01"/></svg>';

export function createReactions({ msgsEl, send }) {
  const entries = new Map(); // mid -> { el, trigger, picker, bar, counts, mine }
  let openMid = null;

  function closePicker() {
    if (!openMid) return;
    const entry = entries.get(openMid);
    if (entry) {
      entry.picker.hidden = true;
      entry.el.classList.remove("rx-open");
      entry.trigger.setAttribute("aria-expanded", "false");
    }
    openMid = null;
  }

  function prune() {
    for (const [mid, entry] of entries) {
      if (!entry.el.isConnected) {
        if (openMid === mid) openMid = null;
        entries.delete(mid);
      }
    }
  }

  function keepBottom(wasAtBottom, list = msgsEl) {
    if (wasAtBottom) list.scrollTop = list.scrollHeight;
  }

  function isAtBottom(list = msgsEl) {
    return list.scrollHeight - list.scrollTop - list.clientHeight < 48;
  }

  function toggle(mid, key) {
    const entry = entries.get(mid);
    if (!entry || !BY_KEY.has(key)) return;
    closePicker();
    if (send(mid, key)) return;
    // offline fallback: toggle locally so single-player testing still works
    const nextCounts = { ...entry.counts };
    const nextMine = new Set(entry.mine);
    if (nextMine.has(key)) {
      nextMine.delete(key);
      if ((nextCounts[key] || 0) > 1) nextCounts[key] -= 1;
      else delete nextCounts[key];
    } else {
      nextMine.add(key);
      nextCounts[key] = (nextCounts[key] || 0) + 1;
    }
    render(entry, nextCounts, [...nextMine]);
  }

  function render(entry, counts, mine) {
    const list = entry.el.parentElement || msgsEl; // the global or the local chat
    const atBottom = isAtBottom(list);
    if (counts !== undefined) {
      entry.counts = {};
      if (counts && typeof counts === "object") {
        for (const r of REACTIONS) {
          const n = counts[r.key] | 0;
          if (n > 0) entry.counts[r.key] = n;
        }
      }
    }
    if (mine !== undefined) {
      entry.mine = new Set(Array.isArray(mine) ? mine.filter((k) => BY_KEY.has(k)) : []);
    }

    // sync active state on picker buttons
    for (const btn of entry.picker.children) {
      const k = btn.dataset.emoji;
      const isMine = entry.mine.has(k);
      btn.classList.toggle("mine", isMine);
      btn.setAttribute("aria-pressed", String(isMine));
    }

    // rebuild reaction pills below the message using textContent only
    entry.bar.replaceChildren();
    for (const r of REACTIONS) {
      const n = entry.counts[r.key] | 0;
      if (!(n > 0)) continue;
      const isMine = entry.mine.has(r.key);
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = isMine ? "rx-pill mine" : "rx-pill";
      pill.dataset.emoji = r.key;
      pill.setAttribute("aria-pressed", String(isMine));
      pill.setAttribute("aria-label", `${isMine ? "remove" : "add"} ${r.label} reaction (${n})`);
      const icon = Object.assign(document.createElement("i"), { textContent: r.emoji });
      icon.setAttribute("aria-hidden", "true");
      const num = Object.assign(document.createElement("b"), { textContent: String(n) });
      pill.append(icon, num);
      pill.addEventListener("click", (e) => {
        e.stopPropagation();
        e.currentTarget.blur();
        toggle(entry.mid, r.key);
      });
      entry.bar.append(pill);
    }
    keepBottom(atBottom, list);
  }

  function attach(el, mid, reactions, mine) {
    if (!mid) return;
    prune();
    el.dataset.mid = mid;

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "rx-trigger";
    trigger.title = "react";
    trigger.setAttribute("aria-label", "add reaction");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML = REACT_ICON;

    const picker = document.createElement("div");
    picker.className = "rx-picker";
    picker.setAttribute("role", "group");
    picker.setAttribute("aria-label", "reactions");
    picker.hidden = true;

    for (const r of REACTIONS) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.emoji = r.key;
      b.textContent = r.emoji;
      b.title = r.label;
      b.setAttribute("aria-label", `react with ${r.label}`);
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        e.currentTarget.blur();
        toggle(mid, r.key);
      });
      picker.append(b);
    }

    const bar = document.createElement("div");
    bar.className = "rx-bar";

    const entry = { mid, el, trigger, picker, bar, counts: {}, mine: new Set() };
    entries.set(mid, entry);

    trigger.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = openMid !== mid;
      const atBottom = isAtBottom();
      closePicker();
      if (willOpen) {
        openMid = mid;
        picker.hidden = false;
        el.classList.add("rx-open");
        trigger.setAttribute("aria-expanded", "true");
        keepBottom(atBottom);
      }
      e.currentTarget.blur();
    });

    el.append(trigger, bar, picker);
    render(entry, reactions || {}, mine || []);
  }

  function update(mid, reactions, mine) {
    const entry = entries.get(mid);
    if (!entry) return;
    render(entry, reactions, mine);
  }

  // Re-sync which reactions belong to this player after logging in or out
  function setMineMap(mineByMid) {
    const map = mineByMid && typeof mineByMid === "object" ? mineByMid : {};
    for (const [mid, entry] of entries) {
      render(entry, undefined, Array.isArray(map[mid]) ? map[mid] : []);
    }
  }

  function clear() {
    closePicker();
    entries.clear();
  }

  addEventListener("pointerdown", (e) => {
    if (!openMid) return;
    const entry = entries.get(openMid);
    if (!entry || (!entry.picker.contains(e.target) && !entry.trigger.contains(e.target) && !entry.bar.contains(e.target))) {
      closePicker();
    }
  });

  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && openMid) closePicker();
  });

  return { attach, update, setMineMap, clear };
}
