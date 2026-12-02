// The café's "hoje estou..." chalkboard, as a panel: one line per person (what they are working on
// today), yours to write, change or take off; gone at midnight (worker/today.js keeps it). A name with
// an account opens its profile, which is where you add a friend. Text from the network goes in with
// textContent only.
import "./today-board.css";

const MAX = 80; // worker/today.js, TODAY_MAX
// the board's day: Brasília's (UTC-3), as worker/today.js keys it
const dayOf = (t) => new Date(t - 3 * 3600_000).toISOString().slice(0, 10);

/**
 * @param {object} o
 * @param {(msg: object) => boolean} o.send to the room
 * @param {(n: number, seen: object) => void} o.openProfile src/social.js
 * @param {(el: HTMLElement, color: string) => void} o.paintName the player's name colour
 * @param {() => boolean} o.isAdmin (the room checks the admin's session itself)
 * @param {(count: number) => void} [o.onLines] how many lines the board has now
 * @param {() => number} [o.now] the room's clock (ms): lines from another day are not shown
 */
export function createTodayBoard({ send, openProfile, paintName, isAdmin, onLines, now = Date.now }) {
  const root = Object.assign(document.createElement("div"), { id: "today", className: "glass", hidden: true });
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "hoje estou...");
  root.innerHTML = `
    <header><b>hoje estou...</b><button class="close" type="button" aria-label="fechar">✕</button></header>
    <ol class="lines"></ol>
    <p class="empty">ninguém escreveu ainda hoje. seja o primeiro.</p>
    <form><input id="today-input" maxlength="${MAX}" autocomplete="off" placeholder="no que você tá trabalhando hoje?" /><button type="submit">escrever</button></form>
    <small>apaga à meia-noite · Esc fecha</small>`;
  document.body.append(root);
  const list = root.querySelector(".lines");
  const empty = root.querySelector(".empty");
  const form = root.querySelector("form");
  const input = root.querySelector("input");
  let lines = [];
  // only today's: someone who stays in the café past midnight sees the board wiped too
  const today = () => lines.filter((l) => Number.isFinite(l.at) && dayOf(l.at) === dayOf(now()));
  let shownDay = dayOf(now());
  setInterval(() => {
    if (dayOf(now()) === shownDay) return;
    shownDay = dayOf(now());
    draw();
    onLines?.(today().length);
  }, 30_000);

  const button = (label, title, onClick) => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: label, title });
    b.addEventListener("click", onClick);
    return b;
  };
  function draw() {
    list.replaceChildren(
      ...today().map((l) => {
        const li = document.createElement("li");
        li.classList.toggle("mine", !!l.mine);
        const hasAccount = Number.isSafeInteger(l.n) && l.n >= 0;
        const who = Object.assign(document.createElement(hasAccount ? "button" : "span"), { className: "who", textContent: String(l.name ?? "") });
        if (hasAccount) {
          who.type = "button";
          who.title = "ver perfil";
          who.addEventListener("click", () => openProfile(l.n, { name: l.name, color: l.color }));
        }
        paintName(who, l.color);
        li.append(who, Object.assign(document.createElement("span"), { className: "text", textContent: String(l.text ?? "") }));
        if (l.mine) li.append(button("apagar", "tirar a sua linha do quadro", () => send({ t: "today", text: "" })));
        else if (isAdmin()) li.append(button("✕", "apagar (admin)", () => send({ t: "today", action: "remove", id: l.id })));
        return li;
      }),
    );
    const shown = today();
    empty.hidden = shown.length > 0;
    if (document.activeElement !== input) input.value = shown.find((l) => l.mine)?.text || "";
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    send({ t: "today", text: input.value.trim().slice(0, MAX) });
    input.blur();
  });
  input.addEventListener("keydown", (e) => {
    e.stopPropagation(); // typing here doesn't walk, chat or toggle the game's keys
    if (e.key === "Escape") close();
  });
  root.querySelector(".close").addEventListener("click", () => close());
  addEventListener("keydown", (e) => !root.hidden && e.key === "Escape" && close());

  function show() {
    root.hidden = false;
    draw();
    input.focus();
  }
  function close() {
    root.hidden = true;
    input.blur();
  }
  return {
    /** @returns {boolean} it was the board's */
    onMessage(m) {
      if (m.t !== "today") return false;
      lines = Array.isArray(m.lines) ? m.lines.filter((l) => l && typeof l === "object") : [];
      draw();
      onLines?.(today().length);
      return true;
    },
    show,
    close,
    isOpen: () => !root.hidden,
    // you left the café: what you saw there goes
    reset() {
      lines = [];
      close();
      draw();
      onLines?.(0);
    },
  };
}
