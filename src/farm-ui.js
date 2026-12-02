// The farm on the screen: the prompt over the bed you stand by (plant, water, harvest, or how long
// is left), the seed picker, and what the room answers. Offline (no server) the beds are only yours,
// by the same rules.
import "./farm.css";
import { CROPS, CROP_IDS, act, msLeft, publicPlot, stageOf, timeText } from "./farm-rules.js";
import { PLOTS, plotAt } from "./farm-layout.js";

const DONE = { plant: "planted", water: "watered", harvest: "harvested" };
export const farmSay = (action, crop) => (CROPS[crop] && DONE[action] ? `${DONE[action]} ${action === "water" ? "the " : "a "}${crop} ${action === "water" ? "💧" : CROPS[crop].emoji}` : "");

// what the prompt says and does for a bed: { text, action } (no action: nothing to do but read)
export function bedPrompt(plot, now) {
  const stage = stageOf(plot, now);
  if (stage === "empty") return { text: "plant", action: "plant" };
  const { emoji } = CROPS[plot.crop];
  const whose = plot.mine ? "your" : `${plot.name}'s`;
  if (stage === "dry") return { text: `water ${whose} ${plot.crop} 💧`, action: "water" };
  if (stage !== "ripe") return { text: `${emoji} ${whose} ${plot.crop}: ${timeText(msLeft(plot, now))}`, action: null };
  return plot.mine ? { text: `harvest your ${plot.crop} ${emoji}`, action: "harvest" } : { text: `${emoji} ${whose} ${plot.crop} is ripe`, action: null };
}

// send(msg): to the room, false while there is none; now(): the room's clock; plots(): the beds shown;
// show(list): draw them; say(text): over your head; offline: no server at all
export function createFarmUi({ mobile, send, now, plots, show, say, offline }) {
  const prompt = Object.assign(document.createElement("button"), { id: "farm-prompt", type: "button" });
  const picker = Object.assign(document.createElement("div"), { id: "seed-picker", className: "glass", hidden: true });
  picker.setAttribute("role", "dialog");
  picker.setAttribute("aria-label", "choose a seed");
  picker.innerHTML =
    "<b>what will you plant?</b><div>" +
    CROP_IDS.map((id, i) => `<button type="button" data-crop="${id}"><span>${CROPS[id].emoji}</span>${id}<small>${timeText(CROPS[id].growMs)}${mobile ? "" : ` · ${i + 1}`}</small></button>`).join("") +
    `</div><small>water it after planting${mobile ? "" : " · Esc closes"}</small><button type="button" data-close aria-label="close">✕</button>`;
  document.body.append(prompt, picker);

  let picking = -1; // the bed the picker is open for
  const close = () => {
    picking = -1;
    picker.hidden = true;
  };
  let local = PLOTS.map(() => null);
  let latest = null; // the last beds the room sent, for a farm built after them
  function ask(msg) {
    if (!offline) return void (send({ t: "farm", ...msg }) || say("not connected"));
    const crop = msg.crop ?? local[msg.plot]?.crop;
    const result = act(local, msg, { owner: "me", ip: "me", name: "you" }, now());
    if (result.error) return say(result.error);
    local = result.plots;
    show(local.map((p) => publicPlot(p, "me", now())));
    say(farmSay(msg.action, crop));
  }
  // what you asked for and haven't heard about: said over your head once the beds show it
  let waiting = null;
  const request = (msg) => {
    const crop = msg.crop ?? plots()[msg.plot]?.crop;
    if (!offline) waiting = { ...msg, crop };
    ask(msg);
  };
  const plant = (crop) => {
    const plot = picking;
    close();
    if (plot >= 0) request({ action: "plant", plot, crop });
  };
  picker.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-crop]");
    if (b) plant(b.dataset.crop);
    else if (e.target.closest("button[data-close]")) close();
  });
  addEventListener("keydown", (e) => {
    if (picking < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    const crop = CROP_IDS[Number(e.key) - 1];
    if (e.key !== "Escape" && !crop) return;
    // the number keys are the emotes' too: while choosing, they choose
    e.preventDefault();
    e.stopImmediatePropagation();
    if (crop) plant(crop);
    else close();
  }, true);

  return {
    prompt,
    /** E (or a tap on the prompt) at the bed by (x, z) */
    use(x, z) {
      const i = plotAt(x, z);
      if (i < 0) return;
      const { action } = bedPrompt(plots()[i], now());
      if (action === "plant") {
        picking = picking === i ? -1 : i;
        picker.hidden = picking < 0;
      } else if (action) request({ action, plot: i });
    },
    close,
    latest: () => latest,
    /** each frame: closes the picker when you walk away; returns what to show over the bed, or null */
    update(x, z, here) {
      const i = here ? plotAt(x, z) : -1;
      if (picking >= 0 && picking !== i) close();
      if (i < 0 || picking >= 0) return null;
      return { plot: i, ...bedPrompt(plots()[i], now()) };
    },
    // the room's answers
    received(list) {
      latest = list;
      show(list);
      if (!waiting) return;
      const { action, plot, crop } = waiting;
      const bed = list?.[plot];
      if (action === "plant" ? bed?.mine && bed.crop === crop : action === "water" ? bed?.watered : !bed) say(farmSay(action, crop)), (waiting = null);
    },
    refused(msg) {
      waiting = null;
      say(msg);
    },
  };
}
