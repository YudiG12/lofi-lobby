/**
 * The fish bag (I, or its button): what the room keeps for you (worker/fishing.js). Every species and
 * how many of it you have (??? until you catch one), the tailor's hats you own (a click wears one) and
 * each fish you have, with its key.
 */
import "./tailor.css";
import { SPECIES, rarityOf, sizeText, speciesById } from "./fish-species.js";
import { drawCatch } from "./fishing.js";
import { FREE_CAPS } from "./tailor.js";

const $ = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const when = (at) => new Date(at).toLocaleDateString([], { day: "2-digit", month: "short" });

/**
 * @param {object} o
 * @param {HTMLButtonElement} o.button the HUD button
 * @param {(msg: object) => void} o.send to the room
 * @param {{name: string, swatch: string}[]} o.caps every cap (the tailor's after the first FREE_CAPS)
 * @param {() => number} o.myCap the cap you wear
 * @param {(cap: number) => void} o.wear put a hat on
 * @param {() => boolean} o.loggedIn this browser has an account
 */
export function createBag({ button, send, caps, myCap, wear, loggedIn }) {
  let bag = null;
  const el = $("div", { id: "bag", className: "glass", hidden: true });
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "fish bag");
  const close = $("button", { type: "button", className: "x", textContent: "×", ariaLabel: "close" });
  const count = $("small", { className: "count" });
  const head = $("header");
  head.append($("b", { textContent: "fish bag" }), count, close);
  const dex = $("div", { className: "dex" });
  const capsBox = $("div", { className: "caps" });
  const list = $("div", { className: "list" });
  const note = $("p", { className: "note" });
  el.append(head, $("h4", { textContent: "species" }), dex, $("h4", { textContent: "tailor's hats" }), capsBox, $("h4", { textContent: "your fish" }), list, note);
  document.body.append(el);

  function render() {
    if (!bag) {
      count.textContent = "…";
      return;
    }
    const counts = bag.counts || {},
      found = new Set(bag.dex || []);
    const total = Object.values(counts).reduce((a, n) => a + n, 0);
    count.textContent = `${total} fish · ${found.size}/${SPECIES.length} species`;
    dex.replaceChildren(
      ...SPECIES.map((s) => {
        const r = rarityOf(s.rarity),
          seen = found.has(s.id);
        const card = $("div", { className: "sp" + (seen ? "" : " unknown") });
        card.style.setProperty("--r", r.color);
        card.append(
          drawCatch($("canvas"), s.id, 2, !seen),
          $("span", { className: "name", textContent: seen ? s.name : "???" }),
          $("span", { className: "rar", textContent: r.name }),
          $("span", { className: "n", textContent: seen ? `×${counts[s.id] || 0}` : [r.from ? `${r.from}+ min` : "", s.hint].filter(Boolean).join(" · ") || "any time" }),
        );
        return card;
      }),
    );
    const mine = (bag.caps || []).filter((c) => c >= FREE_CAPS && caps[c]);
    capsBox.replaceChildren(
      ...(mine.length
        ? mine.map((c) => {
            const b = $("button", { type: "button", className: "cap" + (myCap() === c ? " on" : ""), title: `wear the ${caps[c].name}` });
            b.style.setProperty("--c", caps[c].swatch);
            b.append($("i"), $("span", { textContent: caps[c].name }));
            b.addEventListener("click", () => (wear(c), render()));
            return b;
          })
        : [$("p", { className: "empty", textContent: "none yet. the traveling tailor comes by the pond once a day and trades hats nobody else has for fish." })]),
    );
    const fish = bag.fish || [];
    list.replaceChildren(
      ...(fish.length
        ? fish.map((f) => {
            const s = speciesById(f.s),
              r = rarityOf(s.rarity);
            const row = $("div", { className: "row" });
            row.style.setProperty("--r", r.color);
            row.append(
              drawCatch($("canvas"), s.id, 1),
              $("span", { className: "name", textContent: s.name }),
              $("span", { className: "size", textContent: sizeText({ species: s.id, size: f.z }) }),
              $("code", { textContent: f.k, title: "this fish's own key" }),
              $("small", { textContent: `${f.m} min · ${when(f.at)}` }),
            );
            return row;
          })
        : [$("p", { className: "empty", textContent: "no fish yet. cast at the pond's edge (E) and pull when it bites: the longer the focus, the rarer the fish." })]),
    );
    note.textContent = bag.error
      ? "the room couldn't read your bag right now."
      : loggedIn()
        ? ""
        : "your fish are kept for this browser. log in (/github in the chat) to keep them on an account.";
    note.hidden = !note.textContent;
  }

  const show = () => {
    send({ t: "bag" }); // fresh from the room
    render();
    el.hidden = false;
    button.classList.add("on");
  };
  const hide = () => {
    el.hidden = true;
    button.classList.remove("on");
  };
  const toggle = () => (el.hidden ? show() : hide());
  close.addEventListener("click", hide);
  button.addEventListener("click", (e) => {
    toggle();
    e.currentTarget.blur();
  });
  addEventListener("keydown", (e) => {
    const typing = ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    if (typing || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === "i") toggle();
    else if (e.key === "Escape" && !el.hidden) hide();
  });

  return {
    /** @param {object} m the room's { t: "bag" } */
    update(m) {
      bag = m;
      if (!el.hidden) render();
    },
    isOpen: () => !el.hidden,
    show,
    close: hide,
  };
}
