// The song queue: anyone logged in with GitHub can paste a YouTube link to add a song to the end of
// the queue; it plays for everyone at the same second, the same way the radio already does (ADR 002),
// handing control back to the radio once the queue is empty (ADR 024). The room (worker/song-queue.js)
// is the only one who decides what plays, validates the link, and enforces the limits; this module only
// draws the panel, sends the two requests (add, remove) and feeds the synced video to src/radio.js.
import "./song-queue.css";
import { setQueueTrack } from "./radio.js";
import { parseYoutubeId } from "./song-queue-url.js";
import { displayTitle, errorText, limitStatus } from "./song-queue-state.js";

const $ = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};
// a music note, same stroke style as the mute/friends icons drawn inline in index.html
const ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';

/**
 * @param {object} game what the panel needs from the game:
 *   send(msg) -> boolean, myAccount() -> number (-1 when a guest), login() (GitHub device flow),
 *   isAdmin() -> boolean (shows a remove button on everyone's request, like the radio admin controls),
 *   adminPassword() -> string (sent along an admin removal, same as the radio's admin commands)
 */
export function setupSongQueue(game) {
  const btn = document.querySelector("#song-queue-btn");
  if (btn) btn.innerHTML = ICON;
  const badge = $("small", { className: "song-queue-badge", hidden: true });
  btn?.append(badge);

  const panel = $("div", { className: "glass", hidden: true, id: "song-queue", tabIndex: -1 });
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "song queue");
  const close = $("button", { type: "button", className: "song-queue-close", textContent: "✕", ariaLabel: "close" });
  const nowPlaying = $("div", { className: "song-queue-now" });
  const list = $("ul", { className: "song-queue-list" });
  const input = $("input", { type: "text", placeholder: "paste a YouTube link", autocomplete: "off" });
  const submit = $("button", { type: "submit", textContent: "Request a song" });
  const error = $("div", { className: "song-queue-error" });
  const hint = $("div", { className: "song-queue-hint" });
  const loginBtn = $("button", { type: "button", className: "song-queue-login", textContent: "log in with GitHub to request a song" });
  const row = $("div", { className: "song-queue-row" }, input, submit);
  const form = $("form", {}, row, hint, error);
  panel.append(close, $("b", { className: "title", textContent: "Song queue" }), nowPlaying, list, form, loginBtn);
  document.body.append(panel);

  let snapshot = { current: null, waiting: [], limits: { perAccount: 2, maxSeconds: 480 } };
  let pendingAdd = false;
  let applied = null; // the queue track last handed to radio.js: { id, at, seconds, mine } | null
  const lastDuration = new Map(); // queue item id -> last seconds reported, so onReady/PLAYING don't repeat it

  function open() {
    panel.hidden = false;
    draw();
    panel.focus();
  }
  function hide() {
    panel.hidden = true;
    btn?.focus();
  }
  btn?.addEventListener("click", () => (panel.hidden ? open() : hide()));
  close.addEventListener("click", hide);
  panel.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hide();
  });

  function removeButton(id, mine) {
    if (!mine && !game.isAdmin()) return null;
    const b = $("button", { type: "button", className: "song-queue-remove", textContent: "remove" });
    b.addEventListener("click", () => {
      const msg = { t: "song-queue", action: "remove", id };
      if (!mine && game.isAdmin()) msg.password = game.adminPassword();
      game.send(msg);
    });
    return b;
  }

  function draw() {
    const loggedIn = game.myAccount() >= 0;
    const { current, waiting, limits } = snapshot;
    nowPlaying.replaceChildren(
      $("small", { textContent: current ? `now playing · requested by ${current.mine ? "you" : current.name}` : "playing the radio" }),
      $("div", { className: "song-queue-title", textContent: current ? displayTitle(current) : "" }),
    );
    list.replaceChildren();
    if (!waiting.length) list.append($("li", { className: "song-queue-empty", textContent: "nobody waiting" }));
    for (const item of waiting) {
      const li = $("li", {});
      li.append($("span", { className: "song-queue-title", textContent: displayTitle(item) }));
      li.append($("small", { textContent: item.mine ? "you" : item.name }));
      const remove = removeButton(item.id, item.mine);
      if (remove) li.append(remove);
      list.append(li);
    }
    // only what's WAITING counts against the limit: a song already playing isn't "pending" anymore
    const mine = waiting.filter((w) => w.mine).length;
    const { atLimit, hint: hintText } = limitStatus(limits, mine);
    form.hidden = !loggedIn;
    loginBtn.hidden = loggedIn;
    submit.disabled = pendingAdd || atLimit;
    hint.textContent = loggedIn ? hintText : "";
    const count = (current ? 1 : 0) + waiting.length;
    badge.hidden = count === 0;
    badge.textContent = String(count);
  }

  loginBtn.addEventListener("click", () => game.login());
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const url = input.value.trim();
    if (!url || pendingAdd) return;
    if (!parseYoutubeId(url)) {
      error.textContent = errorText("invalid-link");
      return;
    }
    error.textContent = "";
    pendingAdd = true;
    draw();
    if (!game.send({ t: "song-queue", action: "add", url })) {
      pendingAdd = false;
      error.textContent = "you're offline: try again in a moment";
      draw();
      return;
    }
    // the room can drop a message past the rate limit without a word (same as rps.js's RETRY_MS): if
    // neither a confirming snapshot nor an error shows up, let the button be pressed again instead of
    // staying stuck forever
    setTimeout(() => {
      if (!pendingAdd) return;
      pendingAdd = false;
      draw();
    }, 4000);
  });

  // the queue's current item drives the radio while it lasts (ADR 024); only the requester's own
  // browser reports the real duration, the natural end, or a playback error back to the room. Only
  // hand a (possibly new) track to radio.js when it actually changed: every snapshot calling
  // setQueueTrack again would reload/seek everyone's player on every unrelated queue event.
  function syncRadio() {
    const current = snapshot.current;
    const next = current ? { id: current.id, at: current.at, seconds: current.seconds, mine: current.mine } : null;
    const same = (a, b) => a === b || (a && b && a.id === b.id && a.at === b.at && a.seconds === b.seconds && a.mine === b.mine);
    if (same(applied, next)) return;
    applied = next;
    if (!current) return setQueueTrack(null);
    setQueueTrack(
      { id: current.id, videoId: current.videoId, at: current.at, seconds: current.seconds },
      current.mine
        ? {
            onDuration: (id, seconds) => {
              if (lastDuration.get(id) === seconds) return;
              lastDuration.set(id, seconds);
              game.send({ t: "song-queue", action: "duration", id, seconds });
            },
            onEnded: (id) => game.send({ t: "song-queue", action: "ended", id }),
            onError: (id) => game.send({ t: "song-queue", action: "error", id }),
          }
        : null,
    );
  }

  /** @returns {boolean} whether this message was for the song queue (main.js's websocket router) */
  function onMessage(m) {
    if (m.t !== "song-queue") return false;
    if (m.kind === "error") {
      // only an "add" error belongs in the request form; anything else (e.g. a refused admin removal)
      // would otherwise land on top of an unrelated add that's still waiting for its own answer
      if (!m.action || m.action === "add") {
        pendingAdd = false;
        error.textContent = errorText(m.code, m.msg);
        draw();
      }
      return true;
    }
    const mineBefore = (snapshot.current?.mine ? 1 : 0) + snapshot.waiting.filter((w) => w.mine).length;
    snapshot = { current: m.current || null, waiting: m.waiting || [], limits: m.limits || snapshot.limits };
    const mineAfter = (snapshot.current?.mine ? 1 : 0) + snapshot.waiting.filter((w) => w.mine).length;
    // my own count went up: this snapshot is the room confirming MY add, not someone else's, and not my
    // own request ending in the same snapshot it was accepted in (mineAfter would stay equal, not drop
    // pendingAdd early — it self-recovers on the next snapshot instead). An unrelated snapshot (someone
    // else's add/remove) leaves pendingAdd untouched, so a stray reply can't wipe out what I'm waiting
    // to hear back about.
    if (pendingAdd && mineAfter > mineBefore) {
      input.value = "";
      pendingAdd = false;
    }
    draw(); // the badge count needs drawing even while the panel is closed
    syncRadio();
    return true;
  }

  return { onMessage, open };
}
