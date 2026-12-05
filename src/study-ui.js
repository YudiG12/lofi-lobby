// The card for a café study table (src/study.js): while you sit at a table it offers the focus timer,
// and once one runs it shows the time left, who is studying with you, and the break when it comes.
// Nothing pops up and nothing makes a sound: the card and the table's lamp change, and the tab's title.
import "./study.css";
import { STUDY_MINUTES, studyClock } from "./study.js";

/**
 * @param {{ start: (min: number, table: number) => void, stop: (table: number) => void }} actions
 *   each gets the table the card was showing, so a click after a quick move cannot reach another table
 */
export function createStudyCard({ start, stop }) {
  const card = Object.assign(document.createElement("div"), { id: "study", className: "glass", hidden: true });
  card.setAttribute("aria-live", "polite");
  document.body.append(card);
  let shown = "|";
  let shownTable = -1;
  card.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (+b.value) start(+b.value, shownTable);
    else stop(shownTable);
    if (e.detail) b.blur(); // a click or tap: the keys walk again (from the keyboard, the focus stays)
  });
  // Enter and Space press the focused button instead of opening the chat or pausing (as on the sit prompt)
  card.addEventListener("keydown", (e) => {
    if (e.code === "Space" || e.key === "Enter") e.stopPropagation();
  });

  return {
    /**
     * @param {{ table: number, phase: {phase: "focus" | "break", left: number} | null, mate: string }} s
     *   table: your café table, -1 when you are not at one
     */
    update({ table, phase, mate }) {
      const mode = table < 0 ? "" : !phase ? "idle" : phase.phase;
      const key = mode + "|" + table + "|" + mate;
      if (key !== shown) {
        shown = key;
        shownTable = table;
        // the mate's name comes from the network: textContent only (SECURITY.md)
        const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
        const button = (text, value) => Object.assign(el("button", "", text), { type: "button", value });
        const parts =
          mode === "idle" ? [el("span", "what", "study together:"), ...STUDY_MINUTES.map((m) => button(`${m} min`, String(m)))]
          : mode === "focus" ? [el("span", "what", "focus"), el("span", "clock", ""), ...(mate ? [el("span", "mate", `with ${mate}`)] : []), button("stop", "0")]
          : mode === "break" ? [el("span", "what", "break"), el("span", "clock", ""), el("span", "mate", mate ? `a good moment to talk to ${mate}` : "stretch, get a coffee"), button("stop", "0")]
          : [];
        card.replaceChildren(...parts);
        card.hidden = !mode;
        card.classList.toggle("break", mode === "break");
      }
      // only the time changes every second: the buttons stay put under the pointer
      const clock = card.querySelector(".clock");
      if (clock) {
        const t = studyClock(phase.left);
        if (clock.textContent !== t) clock.textContent = t;
      }
    },
  };
}

// for the tab's title: "📖 18:42 · " while focusing, "☕ break · " in the break
export const studyTitle = (phase) => (!phase ? "" : phase.phase === "focus" ? `📖 ${studyClock(phase.left)} · ` : "☕ break · ");
