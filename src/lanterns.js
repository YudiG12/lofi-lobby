// Wish lanterns over the water, drawn: a paper body and a soft glow each, flown by the room's clock
// (src/lantern-rules.js), plus the wish of the closest one and the picker to release your own.
// Each one also has a soft shadow on the water under it, a thin dark smoke from its top, and a flame that
// flickers a little; the glow is strong at night and faint by day (day and night are each player's own).
// Cheap: four draw calls for every lantern in the air (one instanced mesh, three sets of points), none
// while the sky is empty; no light, so no shadow pass; nothing to update while none flies.
import * as THREE from "three";
import "./lanterns.css";
import { MAX_LANTERNS, WISHES, flying, lanternAt } from "./lantern-rules.js";

const READ_NEAR = 11; // how close (on the ground) to a lantern you read its wish
const PAPER = new THREE.Color("#ffb45c");
const DIM = new THREE.Color("#3a2410");
const GLOW = new THREE.Color("#ffcf7a");
const SMOKE = new THREE.Color("#2b2621");
const SHADOW = new THREE.Color("#0b1016");
const PUFFS = 4; // smoke puffs per lantern, one after the other

// a round soft dot for the glow, drawn once
function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.25, "rgba(255,255,255,.55)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// paper sides a little lighter at the top, a dark rim at the bottom where the flame is
function lanternGeometry() {
  const body = new THREE.CylinderGeometry(0.55, 0.42, 1.1, 6, 1, true); // about a fifth of a trainer
  body.translate(0, 0.55, 0);
  return body;
}

export function createLanterns({ scene, camera, mobile }) {
  const group = new THREE.Group();
  group.name = "Lanterns";
  const bodies = new THREE.InstancedMesh(lanternGeometry(), new THREE.MeshBasicMaterial({ color: "#ffffff", side: THREE.DoubleSide, fog: true }), MAX_LANTERNS);
  bodies.count = 0;
  bodies.frustumCulled = false; // they move every frame; their box would be stale
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bodies.setColorAt(0, PAPER); // the colour buffer from the start: made on the first lantern, it would compile a new shader mid-play
  // a set of soft dots: position and colour with its own opacity (RGBA) per dot
  const dot = glowTexture();
  const dots = (count, size, blending, order = 0) => {
    const pos = new Float32Array(count * 3),
      col = new Float32Array(count * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setDrawRange(0, 0);
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending, fog: true }));
    points.frustumCulled = false;
    points.renderOrder = order; // after the water (transparent too), or it would cover them
    group.add(points);
    let n = 0;
    return {
      put(x, y, z, color, alpha) {
        pos.set([x, y, z], n * 3);
        col.set([color.r, color.g, color.b, alpha], n * 4);
        n++;
      },
      done() {
        geo.setDrawRange(0, n);
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
        n = 0;
      },
      clear: () => geo.setDrawRange(0, 0),
    };
  };
  group.add(bodies);
  group.visible = false; // drawn only while a lantern flies
  const shadows = dots(MAX_LANTERNS, 4.5, THREE.NormalBlending, 1); // under it, on the water
  const smoke = dots(MAX_LANTERNS * PUFFS, 3.2, THREE.NormalBlending, 2);
  const glows = dots(MAX_LANTERNS, 6, THREE.AdditiveBlending, 3);
  scene.add(group);

  const label = Object.assign(document.createElement("div"), { id: "lantern-label" });
  document.body.append(label);

  let list = [];
  const m4 = new THREE.Matrix4(),
    c = new THREE.Color(),
    v = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    one = new THREE.Vector3(1, 1, 1);
  let labelFor = "";

  return {
    /** the lanterns in the air as the room sent them (on joining a scene) */
    set(lanterns, now) {
      list = flying(lanterns, now).slice(-MAX_LANTERNS);
    },
    /** one more, just let go */
    add(lantern, now) {
      list = flying([...list.filter((l) => l.id !== lantern.id), lantern], now).slice(-MAX_LANTERNS);
    },
    /** another scene: its own sky */
    clear() {
      list = [];
      bodies.count = 0;
      group.visible = false;
      for (const d of [shadows, smoke, glows]) d.clear();
      label.classList.remove("on");
    },
    /**
     * Each frame: fly them, and show the wish of the closest one to (x, z).
     * night: 0 by day to 1 at night (this player's sky); waterY: the water's height in this scene;
     * animate: flicker and smoke (off with the ambient animations in the graphics settings)
     */
    update(now, x, z, showLabel, { night = 1, waterY = 0, animate = true } = {}) {
      if (!list.length) {
        group.visible = false;
        return void label.classList.remove("on");
      }
      let n = 0,
        near = null,
        nearD = READ_NEAR;
      for (const l of list) {
        const at = lanternAt(l, now);
        if (!at) continue;
        const s = 0.6 + 0.4 * at.alpha; // fades smaller as well as darker
        m4.compose(v.set(at.x, at.y, at.z), q, one.set(s, s, s));
        bodies.setMatrixAt(n, m4);
        // the flame inside: a slow, small flicker, its own for each lantern
        const flicker = animate ? 0.88 + 0.12 * Math.sin(now / 130 + l.at) * Math.sin(now / 47 + l.at * 0.7) : 1;
        bodies.setColorAt(n, c.copy(DIM).lerp(PAPER, at.alpha * flicker));
        glows.put(at.x, at.y + 0.55 * s, at.z, c.copy(GLOW), at.alpha * flicker * (0.25 + 0.65 * night));
        // a soft shadow on the water right under it, fainter the higher it flies
        shadows.put(at.x, waterY + 0.1, at.z, SHADOW, at.alpha * (0.32 - 0.12 * night) * Math.max(0.4, 1 - (at.y - waterY) / 12));
        // thin dark smoke: puffs leave the top one after the other, rise, spread and fade
        if (animate)
          for (let k = 0; k < PUFFS; k++) {
            const p = (((now - l.at) / 2600 + k / PUFFS) % 1 + 1) % 1;
            smoke.put(at.x + Math.sin(p * 3 + k) * 0.35 * p + p * 0.7, at.y + 1.1 * s + p * 3, at.z, SMOKE, at.alpha * 0.85 * (1 - p) * Math.min(1, p * 5));
          }
        const d = Math.hypot(at.x - x, at.z - z);
        if (d < nearD && at.alpha > 0.3) (near = { l, at }), (nearD = d);
        n++;
      }
      if (n < list.length) list = flying(list, now); // drop the ones gone
      bodies.count = n;
      group.visible = n > 0;
      bodies.instanceMatrix.needsUpdate = true;
      if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
      for (const d of [shadows, smoke, glows]) d.done();
      // the closest wish, over its lantern
      if (!near || !showLabel) return void label.classList.remove("on");
      const key = near.l.id;
      if (key !== labelFor) {
        labelFor = key;
        label.replaceChildren(
          Object.assign(document.createElement("b"), { textContent: `“${WISHES[near.l.wish] ?? ""}”` }),
          Object.assign(document.createElement("small"), { textContent: near.l.name || "" }), // textContent: the name is a player's
        );
      }
      v.set(near.at.x, near.at.y + 2, near.at.z).project(camera);
      if (v.z > 1) return void label.classList.remove("on");
      label.classList.add("on");
      label.style.opacity = String(Math.min(1, near.at.alpha * 1.4));
      label.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
      label.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
      label.classList.toggle("small", !!mobile);
    },
    count: () => list.length,
  };
}

/**
 * The list of wishes to pick from. send(wish) lets the lantern go; 1 to 8 pick while it is open (they are the
 * emotes' keys too: while picking, they pick), Esc or ✕ closes it.
 */
export function createWishPicker({ mobile, send, busy = () => false }) {
  const box = Object.assign(document.createElement("div"), { id: "wish-picker", className: "glass", hidden: true });
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "pick a wish for your lantern");
  const list = Object.assign(document.createElement("div"), { className: "wishes" });
  WISHES.forEach((text, i) => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: text });
    b.dataset.wish = String(i);
    if (!mobile) b.prepend(Object.assign(document.createElement("kbd"), { textContent: String(i + 1) }));
    list.append(b);
  });
  const close = Object.assign(document.createElement("button"), { type: "button", className: "close", textContent: "✕" });
  close.setAttribute("aria-label", "close");
  box.append(Object.assign(document.createElement("b"), { textContent: "release a lantern" }), list, Object.assign(document.createElement("small"), { textContent: mobile ? "it drifts over the water for a few minutes" : "it drifts over the water for a few minutes · Esc closes" }), close);
  document.body.append(box);

  const hide = () => (box.hidden = true);
  const pick = (i) => {
    hide();
    send(i);
  };
  box.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b === close) hide();
    else pick(Number(b.dataset.wish));
    b.blur();
  });
  addEventListener("keydown", (e) => {
    if (box.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    // someone typing (the chat, a note, the name) or a game waiting for a hand keeps its keys
    const el = document.activeElement;
    if (el?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el?.tagName) || busy()) return;
    const i = Number(e.key) - 1;
    if (e.key !== "Escape" && !(i >= 0 && i < WISHES.length)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === "Escape") hide();
    else pick(i);
  }, true);
  // Enter or Space on a focused wish lets it go: the game's own Enter (open the chat) mustn't take it first
  box.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.closest("button")) e.stopPropagation();
  });
  // a text field taking the keyboard closes the list, so it never eats what is being typed; moving focus
  // with Tab through the other buttons leaves it open
  addEventListener("focusin", (e) => {
    const el = e.target;
    if (!box.hidden && !box.contains(el) && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) hide();
  });
  // Tab while the list is open and nothing else has focus (opened with U or a click), or from the button that
  // opened it, goes into the list: the chat's box comes before it on the page, and focus there would close it.
  // Shift+Tab from the first wish goes back to that button
  let opener = null;
  const wishes = () => [...list.querySelectorAll("button")];
  addEventListener("keydown", (e) => {
    if (box.hidden || e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
    const at = document.activeElement;
    if (!e.shiftKey && (at === document.body || at === null || (opener && at === opener))) {
      e.preventDefault();
      wishes()[0].focus();
    } else if (e.shiftKey && opener && document.activeElement === wishes()[0]) {
      e.preventDefault();
      opener.focus();
    } else if (e.shiftKey && !opener && at === wishes()[0]) {
      e.preventDefault(); // opened with U: nowhere to go back to, stay in the list
      wishes().at(-1).focus();
    }
  });
  return {
    /** opens or closes the list; `from` is the button that opened it, if a button did */
    toggle: (from = null) => {
      box.hidden = !box.hidden;
      opener = box.hidden ? null : from;
    },
    close: hide,
    isOpen: () => !box.hidden,
  };
}
