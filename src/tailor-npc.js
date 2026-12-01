/**
 * The traveling tailor in the town (ADR 024): while the room says the visit is on (worker/fishing.js),
 * the tailor stands by the pond with a rack of the day's hats. E next to them opens the offers: each
 * hat for some fish from your bag; the room checks and makes the trade. Drawn in code, in the
 * trainers' own pixel size.
 */
import * as THREE from "three";
import "./tailor.css";
import { EXCLUSIVE_CAPS, TAILOR_AT, TAILOR_NAME, TAILOR_NEAR, capOfItem, tailorHere } from "./tailor.js";
import { rarityOf, speciesById } from "./fish-species.js";
import { drawCatch } from "./fishing.js";

const PX = 5 / 32; // one trainer pixel, in world units
const OUTLINE = "#1b1b24";
const $ = (tag, props = {}) => Object.assign(document.createElement(tag), props);

// The tailor, front view, 26 x 42: a tall hat with a gold band, a measuring tape round the neck, a
// long teal coat. One letter per pixel; the outline is added around it.
const TAILOR_ROWS = [
  "..........hhhhhh..........",
  "..........hhhhhh..........",
  "..........hhhhhh..........",
  "..........hhhhhh..........",
  "..........hhhhhh..........",
  "..........hhhhhh..........",
  "..........gggggg..........",
  "......bbbbbbbbbbbbbb......",
  ".....bbbbbbbbbbbbbbbb.....",
  ".........ssssssss.........",
  "........ssssssssss........",
  "........sseesseess........",
  "........ssssssssss........",
  "........sssmmmmsss........",
  ".........ssmmmmss.........",
  "..........ssssss..........",
  "......cccctwwwwtcccc......",
  ".....cccccywwwwyccccc.....",
  "....cccccctwwwwtcccccc....",
  "....ccaccc.ywwy.cccacc....",
  "....ccaccc.twwt.cccacc....",
  "....ccaccc..yy..cccacc....",
  "....ccaccc..tt..cccacc....",
  "....ccacccc....ccccacc....",
  "....ccaccccckkcccccacc....",
  "....ccaccccccccccccacc....",
  "....ccaccccckkcccccacc....",
  "....ssacccccccccccccss....",
  "....ss.cccccccccccc.ss....",
  ".......cccccccccccc.......",
  ".......cccccccccccc.......",
  ".......ccccccccccccc......",
  "......cccccc..cccccc......",
  "......ccccc....ccccc......",
  "........ll......ll........",
  "........ll......ll........",
  "........ll......ll........",
  "........ll......ll........",
  "........ll......ll........",
  "......oooo......oooo......",
  "......oooo......oooo......",
];
const TAILOR_COLORS = {
  h: "#3b2a4a", g: "#ffc95a", b: "#2c2038", s: "#f2c6a0", e: "#1b1b24", m: "#8a5a34",
  c: "#2f6b78", a: "#24525c", w: "#efe6cf", t: "#f2d14a", y: "#c9a62a", k: "#ffc95a", l: "#2b2b33", o: "#16161d",
};
const RACK_W = 34,
  RACK_H = 38;

/** Paints rows of letters onto a canvas with a dark outline round them. */
function paint(c, rows, colors, ox = 0, oy = 0) {
  const at = (x, y) => colors[rows[y]?.[x]];
  for (let y = -1; y <= rows.length; y++)
    for (let x = -1; x <= rows[0].length; x++) {
      const col = at(x, y);
      if (col) (c.fillStyle = col), c.fillRect(ox + x, oy + y, 1, 1);
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy))) (c.fillStyle = OUTLINE), c.fillRect(ox + x, oy + y, 1, 1);
    }
}
function texture(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** The rack: two wooden posts, a bar and the day's hats hanging from it (each its shape, at half size). */
function drawRack(cv, hats) {
  const c = cv.getContext("2d");
  c.clearRect(0, 0, cv.width, cv.height);
  const wood = "#8a5a34",
    light = "#b07a45";
  const rect = (x, y, w, h, col) => ((c.fillStyle = col), c.fillRect(x, y, w, h));
  rect(2, 3, 2, RACK_H - 5, OUTLINE), rect(RACK_W - 4, 3, 2, RACK_H - 5, OUTLINE);
  rect(1, 2, RACK_W - 2, 3, OUTLINE);
  rect(2, 3, RACK_W - 4, 1, light);
  rect(2, 4, 1, RACK_H - 7, wood), rect(RACK_W - 3, 4, 1, RACK_H - 7, wood);
  rect(0, RACK_H - 3, 7, 2, OUTLINE), rect(RACK_W - 7, RACK_H - 3, 7, 2, OUTLINE);
  rect(1, RACK_H - 3, 5, 1, wood), rect(RACK_W - 6, RACK_H - 3, 5, 1, wood);
  // each hat on a hook, every other pixel of its shape (16 wide becomes 8)
  hats.forEach((hat, i) => {
    const x = 5 + i * 9,
      y = 5;
    const rgb = ([r, g, b]) => `rgb(${r},${g},${b})`;
    const colors = { l: rgb(hat.tones[0]), s: rgb(hat.tones[1]), d: rgb(hat.tones[2]), a: rgb(hat.accent), k: OUTLINE };
    rect(x + 4, y, 1, 2, "#c8ccd4");
    const small = hat.shape.filter((_, r) => r % 2 === hat.shape.length % 2 || r === hat.shape.length - 1).map((row) => [...row].filter((_, c) => c % 2).join(""));
    small.forEach((row, r) => [...row].forEach((ch, col) => colors[ch] && ((c.fillStyle = colors[ch]), c.fillRect(x + col, y + 2 + r, 1, 1))));
  });
  // a little sign under the caps
  rect(9, 18, 16, 8, OUTLINE), rect(10, 19, 14, 6, "#efe6cf");
  rect(12, 21, 3, 1, "#2f6b78"), rect(16, 21, 6, 1, "#2f6b78"), rect(12, 23, 7, 1, "#c8ccd4");
}

/**
 * @param {object} o
 * @param {THREE.Object3D} o.scene the town's group
 * @param {THREE.Camera} o.camera
 * @param {(mesh: THREE.Mesh) => THREE.Vector3} o.feetDepth depth by the feet (returns the feet's vector)
 * @param {(x: number, z: number) => number} o.groundHeight
 * @param {() => number} o.now the room's clock
 * @param {(msg: object) => void} o.send to the room
 * @param {(cap: number) => Promise<HTMLCanvasElement>} o.look your trainer's front frame in that hat
 * @param {{name: string, swatch: string}[]} o.caps every cap
 * @param {boolean} o.mobile
 * @param {(text: string) => void} o.addNotice a line in the chat, only for you
 * @param {(cap: number) => void} o.wear put a hat on
 */
export function createTailor({ scene, camera, feetDepth, groundHeight, now, send, look, caps, mobile, addNotice, wear }) {
  let visit = null,
    bag = { counts: {}, caps: [] },
    told = 0, // the visit (its start) you were told about
    pendingWear = -1, // a hat just traded for: worn once the bag says it is yours
    error = "";

  const tailorCv = Object.assign(document.createElement("canvas"), { width: TAILOR_ROWS[0].length + 2, height: TAILOR_ROWS.length + 2 });
  paint(tailorCv.getContext("2d"), TAILOR_ROWS, TAILOR_COLORS, 1, 1);
  const rackCv = Object.assign(document.createElement("canvas"), { width: RACK_W, height: RACK_H });
  drawRack(rackCv, EXCLUSIVE_CAPS.slice(0, 3));
  const rackTex = texture(rackCv);
  const sprite = (cv, map) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(cv.width * PX, cv.height * PX).translate(0, (cv.height * PX) / 2, 0),
      new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.35, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }),
    );
    m.visible = false;
    scene.add(m);
    return m;
  };
  const body = sprite(tailorCv, texture(tailorCv));
  const rack = sprite(rackCv, rackTex);
  const bodyFeet = feetDepth(body),
    rackFeet = feetDepth(rack);
  const [X, Z] = TAILOR_AT;
  body.position.set(X - 1.1, 0, Z);
  rack.position.set(X + 1.3, 0, Z - 0.4);

  const prompt = $("button", { id: "tailor-prompt", type: "button", innerHTML: mobile ? "tap to talk to the tailor" : "<kbd>E</kbd> talk to the tailor" });
  document.body.append(prompt);

  // the panel: the offers
  const panel = $("div", { id: "tailor", className: "glass", hidden: true });
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", TAILOR_NAME);
  const x = $("button", { type: "button", className: "x", textContent: "×", ariaLabel: "close" });
  const until = $("small", { className: "until" });
  const head = $("header");
  head.append($("b", { textContent: TAILOR_NAME }), until, x);
  const line = $("p", { className: "say", textContent: "“hats nobody else sells. bring me these fish and one is yours.”" });
  const offersBox = $("div", { className: "offers" });
  const foot = $("p", { className: "foot" });
  panel.append(head, line, offersBox, foot);
  document.body.append(panel);
  x.addEventListener("click", () => close());
  prompt.addEventListener("click", (e) => (show(), e.currentTarget.blur()));
  addEventListener("keydown", (e) => e.key === "Escape" && !panel.hidden && close());

  const here = () => tailorHere(visit, now());
  const clock = (t) => new Date(t - (now() - Date.now())).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const owned = (item) => (bag.caps || []).includes(capOfItem(item));

  function render() {
    if (!visit) return;
    offersBox.replaceChildren(
      ...visit.offers.map((o, i) => {
        const cap = capOfItem(o.item);
        const info = caps[cap];
        const row = $("div", { className: "offer" });
        row.style.setProperty("--c", info?.swatch || "#fff");
        const pic = $("canvas", { className: "look" });
        look(cap).then((cv) => {
          pic.width = cv.width;
          pic.height = cv.height;
          pic.getContext("2d").drawImage(cv, 0, 0);
        });
        const wants = $("ul", { className: "wants" });
        let enough = true;
        for (const w of o.wants) {
          const s = speciesById(w.s),
            r = rarityOf(s.rarity);
          const have = bag.counts?.[w.s] || 0;
          if (have < w.n) enough = false;
          const li = $("li", { className: have >= w.n ? "ok" : "" });
          li.style.setProperty("--r", r.color);
          li.append(drawCatch($("canvas"), s.id, 2), $("span", { className: "name", textContent: `${w.n} × ${s.name}` }), $("span", { className: "rar", textContent: r.name }), $("span", { className: "have", textContent: `${Math.min(have, w.n)}/${w.n}` }));
          wants.append(li);
        }
        const mine = owned(o.item);
        const btn = $("button", { type: "button", className: "trade" });
        if (mine) {
          btn.textContent = "wear it";
          btn.addEventListener("click", () => (wear(cap), close()));
        } else {
          btn.textContent = "trade";
          btn.disabled = !enough;
          btn.addEventListener("click", () => {
            btn.disabled = true;
            error = "";
            send({ t: "trade", offer: i });
          });
        }
        const what = $("div", { className: "what" });
        what.append($("b", { textContent: info?.name || "?" }), $("small", { textContent: mine ? "you have it" : "only from the tailor" }));
        row.append(pic, what, wants, btn);
        return row;
      }),
    );
    foot.textContent = error || (mobile ? "" : "your fish: I · E or Esc to close");
    foot.classList.toggle("error", !!error);
  }
  function show() {
    if (!here()) return;
    send({ t: "bag" }); // what you have, fresh
    error = "";
    render();
    panel.hidden = false;
  }
  function close() {
    panel.hidden = true;
  }

  return {
    /** The room says the tailor is in the town (on join, or as they arrive). */
    visit(m) {
      if (!Number.isFinite(m.at) || !Number.isFinite(m.until) || !Array.isArray(m.offers)) return;
      visit = { at: m.at, until: m.until, offers: m.offers.filter((o) => capOfItem(o?.item) >= 0 && Array.isArray(o.wants)) };
      drawRack(rackCv, visit.offers.map((o) => caps[capOfItem(o.item)]));
      rackTex.needsUpdate = true;
      if (here() && told !== visit.at) {
        told = visit.at;
        addNotice(`the traveling tailor is by the pond until ${clock(visit.until)}: hats nobody else has, for fish`);
      }
      if (!panel.hidden) render();
    },
    /** Your bag changed: what you have for the offers (and a hat just traded for, to put on). */
    bagArrived(m) {
      bag = m;
      if (pendingWear >= 0 && (m.caps || []).includes(pendingWear)) wear(pendingWear), (pendingWear = -1);
      if (!panel.hidden) render();
    },
    /** The room's answer to a trade. */
    traded(m) {
      if (m.error) error = m.error;
      else {
        const cap = capOfItem(m.item);
        pendingWear = cap;
        error = "";
        line.textContent = `“a fine choice. the ${caps[cap]?.name} is yours: wear it well.”`;
      }
      if (!panel.hidden) render();
    },
    isOpen: () => !panel.hidden,
    show,
    close,
    near: (px, pz) => here() && Math.hypot(px - X, pz - Z) < TAILOR_NEAR,
    /**
     * Each frame: the tailor and the rack where they stand (only during the visit, in the town), the
     * prompt over them, the time left on the panel.
     * @param {boolean} inTown
     * @param {boolean} prompting E would talk to the tailor now
     */
    update(inTown, prompting) {
      const on = inTown && here();
      body.visible = rack.visible = on;
      if (!on) {
        prompt.classList.remove("on");
        if (!panel.hidden) close();
        return;
      }
      const y = groundHeight(X, Z);
      const bob = Math.floor(performance.now() / 600) % 2 ? PX : 0; // a one-pixel breath
      body.position.y = y + bob;
      rack.position.y = groundHeight(rack.position.x, rack.position.z);
      for (const m of [body, rack]) m.rotation.set(camera.rotation.x * 0.5, 0, 0);
      bodyFeet.copy(body.position).setY(y);
      rackFeet.copy(rack.position);
      const left = Math.max(0, Math.ceil((visit.until - now()) / 60_000));
      const text = `here until ${clock(visit.until)} · ${left} min left`;
      if (until.textContent !== text) until.textContent = text;
      prompt.classList.toggle("on", prompting && panel.hidden);
      if (!prompting) return;
      const v = new THREE.Vector3(body.position.x, y + 7.4, body.position.z).project(camera);
      prompt.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
      prompt.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
    },
  };
}
