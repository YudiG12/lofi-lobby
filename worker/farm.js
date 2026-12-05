// The farm's beds (src/farm-rules.js decides; ADR 024). The room checks who is asking and where they
// stand, keeps the twelve beds in storage under "farm" (they outlive the visit and the deploy), and
// shows them to whoever is on the farm. Nothing ticks: a bed keeps when it was planted and watered.
//
// Protocol:
//   client -> server: { t: "farm", action: "plant", plot, crop } | { t: "farm", action: "water", plot }
//                     { t: "farm", action: "harvest", plot }   (plot: 0..11, and you stand by it)
//   server -> client: { t: "farm", plots }   (on joining the farm, and after every change; each bed is null or
//                                             { crop, at, watered, name, mine }, never its owner or address)
//                     { t: "farm-did", id, action, crop }   (that player did it, for the others to see)
//                     { t: "farm-error", msg }   (to the one asking, with the beds as they are)
import { act, publicPlot } from "../src/farm-rules.js";
import { PLOTS, REACH } from "../src/farm-layout.js";

export const FARM = "fazenda";
const KEY = "farm";
const SLACK = 1.5; // positions arrive a moment behind the walk

async function ownerOf(key) {
  if (!key) return "";
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("farm|" + key));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function installFarm(Room, { roomOf }) {
  Object.assign(Room.prototype, {
    // Every step reads the beds, changes them and writes them back: one at a time, so two players
    // planting the same bed in the same moment can't both win.
    farmStep(fn) {
      const run = (this.farmQueue || Promise.resolve()).then(fn);
      this.farmQueue = run.catch(() => {});
      return run;
    },
    async farmLoad() {
      const saved = await this.state.storage.get(KEY);
      return PLOTS.map((_, i) => saved?.[i] ?? null);
    },
    async farmShow(ws, plots, now = Date.now()) {
      const owner = await ownerOf(ws.deserializeAttachment()?.key);
      try { ws.send(JSON.stringify({ t: "farm", plots: plots.map((p) => publicPlot(p, owner, now)) })); } catch {}
    },
    farmJoin(ws) {
      return this.farmStep(async () => this.farmShow(ws, await this.farmLoad()));
    },
    farmMessage(ws, p, m) {
      return this.farmStep(async () => {
        if (roomOf(p) !== FARM || !p.key) return;
        const plots = await this.farmLoad(),
          now = Date.now();
        const spot = Number.isInteger(m.plot) ? PLOTS[m.plot] : null;
        const near = !!spot && Math.hypot(p.x - spot.x, p.z - spot.z) <= REACH + SLACK;
        const who = { owner: await ownerOf(p.key), ip: await this.tagOf(p.ip), name: p.name };
        const result = near ? act(plots, m, who, now) : { error: "walk up to the bed first" };
        if (result.error) {
          try { ws.send(JSON.stringify({ t: "farm-error", msg: result.error })); } catch {}
          return this.farmShow(ws, plots, now); // what is really there, if that browser was behind
        }
        await this.state.storage.put(KEY, result.plots);
        const crop = (result.plots[m.plot] ?? plots[m.plot]).crop;
        for (const w of this.openSockets()) {
          const q = w.deserializeAttachment();
          if (!q?.joinedAt || roomOf(q) !== FARM) continue;
          await this.farmShow(w, result.plots, now);
          if (w !== ws) try { w.send(JSON.stringify({ t: "farm-did", id: p.id, action: m.action, crop })); } catch {}
        }
      });
    },
  });
}
