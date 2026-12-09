// Wish lanterns (src/lantern-rules.js; ADR 031). The room checks that the player is by the water of a scene
// that has some, takes a wish by its number on the list (never text), and keeps the ones in the air under
// "lanterns" only while they fly, so whoever arrives sees them too. Nobody fills the sky: one lantern in the
// air per player (by the browser's player key) and a couple per IP, read from what is kept, so a room that
// slept or restarted still knows.
//
// Protocol:
//   client -> server: { t: "lantern", wish }   (release one where you stand; the room finds the way to the water)
//   server -> client: { t: "lantern", lantern }   (released in your scene: { id, wish, name, x, z, dx, dz, at })
//                     { t: "lanterns", list }   (on joining a scene with water: the ones in the air)
//                     { t: "lantern-no", msg }   (to the one asking, when it isn't let go)
import { LANTERN_SCENES, MAX_LANTERNS, PER_IP, flying, isWish, waterWay } from "../src/lantern-rules.js";

const KEY = "lanterns";

// whose lantern it is, kept beside it and never sent: a hash of the browser's player key, and the IP's tag
async function ownerOf(key) {
  if (!key) return "";
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("lantern|" + key));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// a lantern as a browser sees it
const shown = ({ owner, tag, ...l }) => l;

export function installLanterns(Room, { roomOf }) {
  Object.assign(Room.prototype, {
    // one step at a time: two lanterns let go in the same moment can't both take the last place in the air
    lanternStep(fn) {
      const run = (this.lanternQueue || Promise.resolve()).then(fn);
      this.lanternQueue = run.catch(() => {});
      return run;
    },
    async lanternsLoad(now) {
      const saved = (await this.state.storage.get(KEY)) || {};
      return Object.fromEntries(LANTERN_SCENES.map((s) => [s, flying(saved[s], now)]));
    },
    // whoever arrives gets the ones in the air; the ones that faded are dropped from storage then too, so
    // nothing about them is kept after they are gone even if nobody releases another
    lanternsJoin(ws, room) {
      if (!LANTERN_SCENES.includes(room)) return;
      return this.lanternStep(async () => {
        const saved = (await this.state.storage.get(KEY)) || {};
        const all = await this.lanternsLoad(Date.now());
        const kept = LANTERN_SCENES.reduce((n, s) => n + (Array.isArray(saved[s]) ? saved[s].length : 0), 0);
        const flyingNow = Object.values(all).flat().length;
        if (kept !== flyingNow) flyingNow ? await this.state.storage.put(KEY, all) : await this.state.storage.delete(KEY);
        try { ws.send(JSON.stringify({ t: "lanterns", list: all[room].map(shown) })); } catch {}
      });
    },
    lanternMessage(ws, sent, m, say) {
      return this.lanternStep(async () => {
        const no = (msg) => { try { ws.send(JSON.stringify({ t: "lantern-no", msg })); } catch {} };
        // the player as the room has them now, when this request's turn comes: they may have left, been
        // kicked, sat down or been sent to the spawn while it waited, and nothing is let go from a stale spot
        const p = ws.deserializeAttachment();
        if (ws.readyState !== 1 || !p || p.left || p.id !== sent.id) return;
        const room = roomOf(p);
        if (!isWish(m.wish)) return no("pick a wish from the list");
        if (!p.key) return no("reload the page to release a lantern");
        // where the room has the player, not where the browser says: by the water, not seated somewhere else
        const way = (p.seat ?? -1) < 0 ? waterWay(room, p.x, p.z) : null;
        if (!way) return no("walk up to the water first");
        const now = Date.now();
        const all = await this.lanternsLoad(now);
        const inAir = Object.values(all).flat();
        const owner = await ownerOf(p.key),
          tag = await this.tagOf(p.ip);
        if (inAir.some((l) => l.owner === owner)) return no("your lantern is still in the air: wait for it to fade");
        if (inAir.filter((l) => l.tag === tag).length >= PER_IP) return no("enough lanterns from your connection for now");
        if (all[room].length >= MAX_LANTERNS) return no("the sky over the water is full: wait for one to fade");
        const lantern = { id: crypto.randomUUID().slice(0, 8), wish: m.wish, name: p.name, x: +p.x.toFixed(2), z: +p.z.toFixed(2), dx: +way.dx.toFixed(3), dz: +way.dz.toFixed(3), at: now };
        all[room].push({ ...lantern, owner, tag });
        await this.state.storage.put(KEY, all);
        say({ t: "lantern", lantern }); // to the scene, the one who let it go too
        return lantern;
      });
    },
  });
}
