// The wall's "features" tab: what is new in the game, from the Markdown files of features/ (ADR 022). They
// are part of the build: nothing is fetched, and there is nothing to write to. Here: the tab, its papers and
// what this browser has already seen. The board outside asks `unseen()`; opening the tab is "seeing it".
import "./features.css";
import { alertKey, isUnseen, readFeatures } from "./feature-notes.js";

const SEEN_KEY = "wall-features-seen";
const FILES = import.meta.glob(["../features/*.md", "!../features/README.md"], { query: "?raw", import: "default", eager: true });

/**
 * @param {object} wall what the tab needs from the wall (src/board.js):
 *   root, $ (makes an element), colors { name: hex }, hash(id), ago(at), zoom(el) (opens a paper over the
 *   cork), isOpen(), notesShown() (the notes are back on screen: they are laid out again)
 * @param {() => number} now the room's clock
 */
export function createFeatures({ root, $, colors, hash, ago, zoom, isOpen, notesShown }, now) {
  const features = readFeatures(FILES, (x) => console.warn("feature note skipped:", x.message));
  const paperColors = Object.keys(colors);
  let fresh = new Set(); // the ones marked "new" while the wall stays open
  let active = false, columns = [];
  const seen = new Set(); // alertKey of each alert seen
  try { for (const k of JSON.parse(localStorage.getItem(SEEN_KEY) || "[]")) seen.add(k); } catch {}

  // ---- the tab ----
  const tabs = $("div", "tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "what to read");
  const tab = (label, on) => {
    const b = $("button", "", label);
    b.type = "button";
    b.addEventListener("click", () => (b.blur(), setTab(on)));
    tabs.append(b);
    return b;
  };
  const notesTab = tab("notes", false), featuresTab = tab("features", true);
  root.querySelector("header b").after(tabs);
  const n = features.length;
  root.querySelector("header .count").after($("small", "count f-count", n ? `${n} ${n === 1 ? "feature" : "features"}` : ""));
  const cork = root.querySelector(".cork");
  const list = $("div", "notes features");
  const empty = $("p", "empty f-empty", "nothing new yet. come back soon.");
  empty.hidden = n > 0;
  cork.append(list, empty);

  function setTab(on) {
    active = on;
    for (const [b, x] of [[notesTab, !on], [featuresTab, on]]) {
      b.classList.toggle("on", x);
      b.setAttribute("aria-pressed", x);
    }
    root.classList.toggle("on-features", on); // features.css shows one tab's things or the other's
    cork.scrollTop = 0;
    if (!on) return notesShown();
    see();
    layout();
  }

  // ---- what is new ----
  const unseen = () => features.some((f) => isUnseen(f, seen, now()));
  // the tab is on screen: every alert so far is seen, and keeps its "new" until the wall closes
  function see() {
    const before = seen.size;
    for (const f of features) if (isUnseen(f, seen, now())) fresh.add(f.id), seen.add(alertKey(f));
    // only what is still in the build is remembered
    if (seen.size !== before) try { localStorage.setItem(SEEN_KEY, JSON.stringify(features.map(alertKey).filter((k) => seen.has(k)))); } catch {}
    markTab();
  }
  function markTab() {
    const on = unseen();
    featuresTab.classList.toggle("fresh", on);
    featuresTab.title = on ? "something new" : "";
  }

  // ---- the papers ----
  // who made it: a GitHub login opens its page, a name is just a name
  function makers(f) {
    const el = $("span", "f-by", "by ");
    f.by.forEach(({ name, url }, i) => {
      if (i) el.append(", ");
      const who = $(url ? "a" : "span", "", name);
      if (url) {
        who.href = url;
        who.target = "_blank";
        who.rel = "noopener noreferrer";
        who.addEventListener("click", (e) => e.stopPropagation()); // not "read all"
      }
      el.append(who);
    });
    return el;
  }
  function card(f) {
    const el = $("article", "paper feature");
    const h = hash(f.id);
    el.dataset.color = colors[f.color] ? f.color : paperColors[h % paperColors.length];
    el.style.setProperty("--tilt", ((h % 7) - 3) * 0.3 + "deg");
    el.append($("i", "pin"));
    if (fresh.has(f.id)) el.append($("span", "f-tag", "new"));
    const foot = $("footer"), time = $("time", "", ago(f.at));
    time.title = new Date(f.at).toLocaleString();
    foot.append(makers(f), time);
    el.append($("h3", "", f.title), $("p", "text", f.text), foot); // textContent: plain text, never HTML
    el.addEventListener("click", () => {
      if (el.classList.contains("long")) zoom(card(f));
    });
    return el;
  }
  const columnCount = () => Math.max(1, Math.min(3, Math.floor((cork.clientWidth - 20) / 280)));
  function layout() {
    if (!active || !isOpen()) return;
    columns = Array.from({ length: columnCount() }, () => $("div", "col"));
    list.replaceChildren(...columns);
    for (const f of features) {
      const el = card(f);
      columns.reduce((a, b) => (b.offsetHeight < a.offsetHeight ? b : a)).append(el);
      const text = el.querySelector(".text");
      el.classList.toggle("long", text.scrollHeight > text.clientHeight + 2);
    }
  }
  new ResizeObserver(() => columns.length !== columnCount() && layout()).observe(cork);

  setTab(false);
  return {
    unseen,
    // the wall opened (always on the notes) or closed
    opened() {
      markTab();
      setTab(false);
    },
    closed() {
      fresh = new Set();
    },
  };
}
