// Stargazing Telescope: 3D brass refractor on a wooden tripod by the town pond +
// interactive circular pixel-art sky observatory, live corner minimap, and Full Universe
// panoramic view with planets, constellations, shooting-star wishes, and 26 cosmic easter eggs.
import * as THREE from "three";
import "./telescope.css";
import {
  SKY_W,
  SKY_H,
  VIEW_SIZE,
  ZOOM_LEVELS,
  ZOOM_LABELS,
  INITIAL_SKY_POS,
  SKY_PLANETS,
  CONSTELLATIONS,
  EASTER_EGGS,
  clampCam,
  entryCenter,
  skySector,
  skyToCoords,
  findTargetAt,
  edgeKey,
  createDiscoveryStore,
} from "./telescope-data.js";
import { createSkyRenderer } from "./telescope-sky.js";

export const TELESCOPE_NEAR = 5.0;

const lambert = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });

// ---- Gentle Web Audio star chime synthesizer (zero audio files, safe fallback) ----
let audioCtx = null;
function playChime(kind) {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const notes =
      kind === "constellation"
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === "secret"
          ? [440, 554.37, 659.25, 880]
          : kind === "wish"
            ? [783.99, 1046.5, 1318.5]
            : [659.25];
    notes.forEach((freq, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = kind === "secret" ? "triangle" : "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.075);
      gain.gain.setValueAtTime(0.0001, now + i * 0.075);
      gain.gain.exponentialRampToValueAtTime(0.065, now + i * 0.075 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.075 + 0.36);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.075);
      osc.stop(now + i * 0.075 + 0.4);
    });
  } catch {
    // ignore audio restrictions
  }
}

function safeStorage() {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * 3D Brass Refractor Telescope on a wooden tripod & stone overlook pad,
 * with a small stargazer's crate & warm night lantern beside it.
 * @param {THREE.Object3D} parent
 * @returns {{ root: THREE.Group, marker: THREE.Mesh, light: THREE.PointLight }}
 */
export function createTelescope(parent) {
  const g = new THREE.Group();
  g.name = "StargazingTelescope";

  const stone = lambert("#707480");
  const wood = lambert("#6e4628");
  const darkWood = lambert("#4a2d18");
  const brass = lambert("#d4a648");
  const darkBrass = lambert("#8f6b24");
  const iron = lambert("#2c303a");
  const cream = lambert("#f0e4c8");
  const lensMat = new THREE.MeshLambertMaterial({
    color: "#1e4b8f",
    emissive: "#2864b8",
    emissiveIntensity: 0.45,
    flatShading: true,
  });

  const addMesh = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = cast;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  addMesh(new THREE.CylinderGeometry(1.75, 1.9, 0.16, 10), stone, 0, 0.08, 0, 0, 0, 0, false);

  const hubY = 2.45;
  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + 0.4;
    const footR = 1.05;
    const fx = Math.cos(ang) * footR;
    const fz = Math.sin(ang) * footR;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 2.7, 6), wood);
    leg.position.set(fx * 0.5, hubY * 0.5 + 0.08, fz * 0.5);
    leg.lookAt(fx, 0.12, fz);
    leg.rotateX(Math.PI / 2);
    leg.castShadow = leg.receiveShadow = true;
    g.add(leg);
    addMesh(new THREE.CylinderGeometry(0.11, 0.12, 0.18, 6), darkBrass, fx, 0.2, fz);
  }
  addMesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 8), darkWood, 0, 1.35, 0);
  addMesh(new THREE.CylinderGeometry(0.24, 0.28, 0.3, 8), darkBrass, 0, hubY, 0);
  addMesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), iron, 0, hubY + 0.28, 0);

  const tubeGroup = new THREE.Group();
  tubeGroup.position.set(0, hubY + 0.44, 0);
  tubeGroup.rotation.set(-0.62, 0.45, 0);

  const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 2.6, 10), brass);
  mainTube.rotation.x = Math.PI / 2;
  mainTube.position.z = -0.2;
  mainTube.castShadow = mainTube.receiveShadow = true;
  tubeGroup.add(mainTube);

  for (const z of [-0.45, 0.25]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.14, 10), darkBrass);
    ring.rotation.x = Math.PI / 2;
    ring.position.z = z;
    tubeGroup.add(ring);
  }

  const dew = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.25, 0.65, 10), brass);
  dew.rotation.x = Math.PI / 2;
  dew.position.z = -1.65;
  dew.castShadow = true;
  tubeGroup.add(dew);

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10), lensMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.z = -1.92;
  tubeGroup.add(lens);

  const focuser = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.55, 8), darkBrass);
  focuser.rotation.x = Math.PI / 2;
  focuser.position.z = 1.25;
  tubeGroup.add(focuser);

  const eyepiece = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.26, 8), iron);
  eyepiece.rotation.x = Math.PI / 2;
  eyepiece.position.z = 1.56;
  tubeGroup.add(eyepiece);

  const finder = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.95, 8), darkBrass);
  finder.rotation.x = Math.PI / 2;
  finder.position.set(0.22, 0.26, -0.35);
  tubeGroup.add(finder);

  g.add(tubeGroup);

  // Stargazer's wooden crate + star chart + warm night lantern
  addMesh(new THREE.BoxGeometry(0.95, 0.85, 0.85), darkWood, 1.15, 0.58, 0.55, 0, -0.25, 0);
  addMesh(new THREE.BoxGeometry(0.62, 0.04, 0.48), cream, 1.02, 1.03, 0.58, 0, 0.18, 0, false);
  addMesh(new THREE.BoxGeometry(0.28, 0.06, 0.28), darkBrass, 1.38, 1.04, 0.42, 0, 0, 0, false);
  addMesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), new THREE.MeshBasicMaterial({ color: "#ffe08a" }), 1.38, 1.2, 0.42, 0, 0, 0, false);
  addMesh(new THREE.ConeGeometry(0.2, 0.14, 4), darkBrass, 1.38, 1.4, 0.42, 0, Math.PI / 4, 0, false);

  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.32),
    new THREE.MeshBasicMaterial({ color: "#ffe07d" }),
  );
  marker.position.set(0, 4.95, 0);
  g.add(marker);

  const light = new THREE.PointLight("#ffd68a", 0, 12, 1.5);
  light.position.set(1.38, 1.65, 0.42);
  light.castShadow = false;
  g.add(light);

  parent.add(g);
  return { root: g, marker, light };
}

/**
 * Interactive circular pixel-art telescope observatory + Full Universe Map + Corner Minimap.
 * @param {{ getDayAmount: () => number, onDiscoveredAny?: (hasAny: boolean) => void, onChange?: (state: object) => void }} opts
 */
export function setupTelescope({ getDayAmount, onDiscoveredAny, onChange }) {
  const store = createDiscoveryStore(safeStorage());
  const renderer = createSkyRenderer();
  renderer.prewarm();
  onDiscoveredAny?.(store.count() > 0);

  const modal = document.createElement("div");
  modal.id = "telescope-modal";
  modal.hidden = true;
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", "Stargazing Telescope");

  const zoomButtonsHtml = ZOOM_LABELS.map(
    (label, idx) => `<button type="button" class="tel-pill tel-btn${idx === 1 ? " active" : ""}" data-zoom="${idx}">${label}</button>`,
  ).join("");

  modal.innerHTML = `
    <div class="tel-topbar">
      <div class="tel-pill-group">
        <div class="tel-pill" id="tel-coords">SECTOR A2 · RA 00h 00m · DEC +00°</div>
        <div class="tel-pill" id="tel-sky-mode">NIGHT · CLEAR SKY</div>
        <div class="tel-pill" id="tel-progress">★ <b>0/${store.total()}</b> · ✨ <b>0</b></div>
      </div>
      <div class="tel-pill-group">
        ${zoomButtonsHtml}
        <button type="button" class="tel-pill tel-btn" id="tel-map-toggle">FULL SKY [M]</button>
        <button type="button" class="tel-pill tel-btn" id="tel-log-toggle">STAR LOG [L]</button>
        <button type="button" class="tel-pill tel-btn" id="tel-close">LEAVE [ESC]</button>
      </div>
    </div>

    <div class="tel-stage">
      <div class="tel-eyepiece" id="tel-eyepiece">
        <div class="tel-lens-ring">
          <canvas class="tel-canvas" width="${VIEW_SIZE}" height="${VIEW_SIZE}"></canvas>
          <div class="tel-vignette"></div>
          <span class="tel-cardinal n">N</span>
          <span class="tel-cardinal s">S</span>
          <span class="tel-cardinal w">W</span>
          <span class="tel-cardinal e">E</span>
        </div>
      </div>

      <div class="tel-fullmap-wrap" id="tel-fullmap-wrap" hidden>
        <canvas class="tel-fullmap-canvas" id="tel-fullmap-canvas" width="900" height="400"></canvas>
        <div class="tel-fullmap-caption">FULL UNIVERSE OVERVIEW (3600×1600) · CLICK ANY SECTOR TO DIVE IN · [M] RETURN TO EYEPIECE</div>
      </div>
    </div>

    <div class="tel-minimap-box" id="tel-minimap-box">
      <div class="tel-minimap-head">
        <span id="tel-minimap-sector">UNIVERSE MAP · A2</span>
        <button type="button" class="tel-minimap-expand" id="tel-minimap-expand">FULL [M]</button>
      </div>
      <canvas class="tel-minimap-canvas" id="tel-minimap-canvas" width="216" height="96"></canvas>
    </div>

    <aside class="tel-log" id="tel-log" hidden>
      <div class="tel-log-header">
        <span>OBSERVATORY FIELD LOG</span>
        <button type="button" class="tel-card-close" id="tel-log-close" aria-label="Close field log">✕</button>
      </div>
      <div class="tel-log-body" id="tel-log-body"></div>
    </aside>

    <div class="tel-bottom">
      <div class="tel-card" id="tel-card" hidden>
        <div class="tel-card-head">
          <div>
            <span class="tel-card-badge" id="tel-card-badge">DISCOVERY</span>
            <span class="tel-card-title" id="tel-card-title"></span>
          </div>
          <button type="button" class="tel-card-close" id="tel-card-close" aria-label="Dismiss card">✕</button>
        </div>
        <div class="tel-card-sub" id="tel-card-sub"></div>
        <div class="tel-card-lore" id="tel-card-lore"></div>
      </div>
      <div class="tel-controls-hint">
        DRAG OR WASD TO EXPLORE · [M] FULL UNIVERSE MAP · [L] STAR LOG WITH SECTOR HINTS · CLICK STARS, PLANETS, SECRETS &amp; METEORS
      </div>
    </div>
  `;
  document.body.append(modal);

  const eyepieceWrap = modal.querySelector("#tel-eyepiece");
  const fullmapWrap = modal.querySelector("#tel-fullmap-wrap");
  const fullmapCanvas = modal.querySelector("#tel-fullmap-canvas");
  const fullmapCtx = fullmapCanvas.getContext("2d");
  const minimapBox = modal.querySelector("#tel-minimap-box");
  const minimapCanvas = modal.querySelector("#tel-minimap-canvas");
  const minimapCtx = minimapCanvas.getContext("2d");
  const elMinimapSector = modal.querySelector("#tel-minimap-sector");

  const canvas = modal.querySelector(".tel-canvas");
  const ctx = canvas.getContext("2d");
  const elCoords = modal.querySelector("#tel-coords");
  const elMode = modal.querySelector("#tel-sky-mode");
  const elProgress = modal.querySelector("#tel-progress");
  const elLog = modal.querySelector("#tel-log");
  const elLogBody = modal.querySelector("#tel-log-body");
  const elLogToggle = modal.querySelector("#tel-log-toggle");
  const elMapToggle = modal.querySelector("#tel-map-toggle");
  const elCard = modal.querySelector("#tel-card");
  const elCardBadge = modal.querySelector("#tel-card-badge");
  const elCardTitle = modal.querySelector("#tel-card-title");
  const elCardSub = modal.querySelector("#tel-card-sub");
  const elCardLore = modal.querySelector("#tel-card-lore");
  const zoomBtns = [...modal.querySelectorAll("[data-zoom]")];

  let open = false;
  let fullMapOpen = false;
  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;

  let camX = INITIAL_SKY_POS.x;
  let camY = INITIAL_SKY_POS.y;
  let velX = 0;
  let velY = 0;
  let slewTarget = null;
  let zoomIdx = 1; // default 1x WIDE
  let zoom = ZOOM_LEVELS[1];

  let activePointerId = null;
  let dragging = false;
  let dragMoved = 0;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let minimapDragging = false;
  let hoverTarget = null;
  let selectedStar = null;
  const linkedEdges = new Map();
  const keys = new Set();

  function clearHover() {
    hoverTarget = null;
    canvas.classList.remove("targeting");
  }

  function setFullMap(next) {
    fullMapOpen = !!next;
    eyepieceWrap.hidden = fullMapOpen;
    minimapBox.hidden = fullMapOpen;
    fullmapWrap.hidden = !fullMapOpen;
    elMapToggle.classList.toggle("active", fullMapOpen);
    elMapToggle.textContent = fullMapOpen ? "EYEPIECE [M]" : "FULL SKY [M]";
    if (fullMapOpen) clearHover();
  }

  function updateProgressUI() {
    elProgress.innerHTML = `★ <b>${store.count()}/${store.total()}</b> · ✨ <b>${store.wishes()}</b>`;
    onDiscoveredAny?.(store.count() > 0);
  }

  function showCard({ badge, badgeClass = "", title, subtitle, lore }) {
    elCardBadge.textContent = badge;
    elCardBadge.className = `tel-card-badge ${badgeClass}`.trim();
    elCardTitle.textContent = title;
    elCardSub.textContent = subtitle || "";
    elCardLore.textContent = lore || "";
    elCard.hidden = false;
  }

  function renderFieldLog() {
    const sections = [
      { title: "Constellations", items: CONSTELLATIONS },
      { title: "Planets & Deep Sky", items: SKY_PLANETS },
      { title: "Pop Culture & Tribute", items: EASTER_EGGS.filter((e) => e.group === "pop") },
      { title: "Classic & Modern Games", items: EASTER_EGGS.filter((e) => e.group === "games") },
      { title: "Optical Illusions (Zoom Out!)", items: EASTER_EGGS.filter((e) => e.group === "illusions") },
      { title: "Humor & Out-of-Place", items: EASTER_EGGS.filter((e) => e.group === "humor") },
      { title: "Cosmic Creatures", items: EASTER_EGGS.filter((e) => e.group === "creatures") },
    ];
    elLogBody.innerHTML = "";
    for (const sec of sections) {
      const wrap = document.createElement("div");
      const foundInSec = sec.items.filter((i) => store.has(i.id)).length;
      const head = document.createElement("div");
      head.className = "tel-log-section-title";
      head.textContent = `${sec.title} (${foundInSec}/${sec.items.length})`;
      wrap.append(head);

      for (const item of sec.items) {
        const found = store.has(item.id);
        const center = entryCenter(item);
        const sector = skySector(center.x, center.y);
        const row = document.createElement("div");
        row.className = `tel-log-item${found ? " found" : ""}`;

        const top = document.createElement("div");
        top.className = "tel-log-item-row";
        const name = document.createElement("span");
        name.className = "tel-log-name";
        name.textContent = found ? item.name : "??? (Undiscovered)";
        top.append(name);

        if (found) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "tel-slew-btn";
          btn.textContent = `Slew ${sector}`;
          btn.addEventListener("click", () => {
            setFullMap(false);
            slewTarget = center;
            velX = 0;
            velY = 0;
            clearHover();
            showCard({
              badge: item.category === "easter-egg" ? "SECRET" : item.category.toUpperCase(),
              badgeClass: item.category === "easter-egg" ? "secret" : item.category === "constellation" ? "constellation" : "",
              title: item.name,
              subtitle: `${item.subtitle} · Sector ${sector}`,
              lore: item.lore,
            });
          });
          top.append(btn);
        } else {
          const secTag = document.createElement("span");
          secTag.className = "tel-sector-tag";
          secTag.textContent = `SECTOR ${sector}`;
          top.append(secTag);
        }

        const desc = document.createElement("div");
        desc.className = "tel-log-desc";
        desc.textContent = found ? item.lore : `Hint: ${item.hint}`;
        row.append(top, desc);
        wrap.append(row);
      }
      elLogBody.append(wrap);
    }
  }

  function setZoom(idx) {
    zoomIdx = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, idx));
    zoomBtns.forEach((b, i) => b.classList.toggle("active", i === zoomIdx));
    clearHover();
    if (fullMapOpen) setFullMap(false);
  }

  function canvasPixelCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      px: ((e.clientX - rect.left) / rect.width) * VIEW_SIZE,
      py: ((e.clientY - rect.top) / rect.height) * VIEW_SIZE,
    };
  }

  function handleStarClick(constellation, starIndex) {
    const star = constellation.stars[starIndex];
    const center = entryCenter(constellation);
    const sector = skySector(center.x, center.y);
    if (store.has(constellation.id)) {
      renderer.addSparkles(star.x, star.y, "#9ef0ff", 10);
      playChime("star");
      showCard({
        badge: "CONSTELLATION",
        badgeClass: "constellation",
        title: constellation.name,
        subtitle: `${constellation.subtitle} · Sector ${sector}`,
        lore: constellation.lore,
      });
      return;
    }

    let linked = linkedEdges.get(constellation.id);
    if (!linked) {
      linked = new Set();
      linkedEdges.set(constellation.id, linked);
    }

    if (selectedStar && selectedStar.id === constellation.id && selectedStar.index !== starIndex) {
      const k = edgeKey(selectedStar.index, starIndex);
      const valid = constellation.edges.some(([a, b]) => edgeKey(a, b) === k);
      if (valid && !linked.has(k)) {
        linked.add(k);
        renderer.addSparkles(star.x, star.y, constellation.secret ? "#ffe46b" : "#8ceeff", 14);
        playChime("star");

        if (linked.size >= constellation.edges.length) {
          selectedStar = null;
          const isNew = store.discover(constellation.id);
          if (isNew) onChange?.(store.exportState());
          renderer.addSparkles(center.x, center.y, constellation.secret ? "#ffe46b" : "#9ef0ff", 28);
          playChime("constellation");
          updateProgressUI();
          if (!elLog.hidden) renderFieldLog();
          showCard({
            badge: isNew ? (constellation.secret ? "SECRET CONSTELLATION!" : "NEW CONSTELLATION!") : "CONSTELLATION",
            badgeClass: constellation.secret ? "secret" : "constellation",
            title: constellation.name,
            subtitle: `${constellation.subtitle} · Sector ${sector}`,
            lore: constellation.lore,
          });
          return;
        }
        selectedStar = { id: constellation.id, index: starIndex };
        showCard({
          badge: "CONNECTING STARS",
          badgeClass: "constellation",
          title: `${constellation.name} (${linked.size}/${constellation.edges.length} lines)`,
          subtitle: "Click the next connected star along the dotted guide!",
          lore: constellation.hint,
        });
        return;
      }
    }

    selectedStar = { id: constellation.id, index: starIndex };
    renderer.addSparkles(star.x, star.y, "#ffe47a", 8);
    playChime("star");
    showCard({
      badge: "STAR SELECTED",
      badgeClass: "constellation",
      title: `Tracing constellation (${linked.size}/${constellation.edges.length} lines)`,
      subtitle: "Click an adjacent star along the faint dotted line to link it.",
      lore: "Connect all the stars in this cluster to chart the constellation!",
    });
  }

  function handleSkyClick(e) {
    const { px, py } = canvasPixelCoords(e);
    const clamped = clampCam(camX, camY, zoom);
    const sky = renderer.screenToSky(px, py, clamped.x, clamped.y, zoom);

    if (renderer.hitMeteor(sky.x, sky.y, zoom)) {
      const totalWishes = store.addWish();
      onChange?.(store.exportState());
      playChime("wish");
      updateProgressUI();
      showCard({
        badge: "SHOOTING STAR ✨",
        badgeClass: "",
        title: `Wish Made! (#${totalWishes})`,
        subtitle: "You caught a meteor streaking across the night sky.",
        lore: "May your lo-fi beats stay chill and your pull requests pass green.",
      });
      return;
    }

    const hit = findTargetAt(sky.x, sky.y, zoom, elapsed);
    if (!hit) {
      selectedStar = null;
      return;
    }

    if (hit.kind === "star") {
      handleStarClick(hit.entry, hit.starIndex);
      return;
    }

    selectedStar = null;
    const obj = hit.entry;
    const isNew = store.discover(obj.id);
    if (isNew) onChange?.(store.exportState());
    const isSecret = obj.category === "easter-egg";
    const sector = skySector(hit.x, hit.y);
    renderer.addSparkles(hit.x, hit.y, isSecret ? "#e0a8ff" : "#ffe47a", isNew ? 24 : 12);
    playChime(isSecret ? "secret" : "star");
    updateProgressUI();
    if (!elLog.hidden) renderFieldLog();

    showCard({
      badge: isNew ? (isSecret ? "NEW COSMIC SECRET!" : "NEW DISCOVERY!") : isSecret ? "COSMIC SECRET" : "PLANET / DEEP SKY",
      badgeClass: isSecret ? "secret" : "",
      title: obj.name,
      subtitle: `${obj.subtitle} · Sector ${sector}`,
      lore: obj.lore,
    });
  }

  // Eyepiece pointer drag + hover + click (single-pointer & primary mouse button guarded)
  canvas.addEventListener("pointerdown", (e) => {
    if (!open || fullMapOpen) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    dragging = true;
    dragMoved = 0;
    slewTarget = null;
    velX = 0;
    velY = 0;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    canvas.classList.add("dragging");
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!open || fullMapOpen) return;
    if (dragging) {
      if (e.pointerId !== activePointerId) return;
      const rect = canvas.getBoundingClientRect();
      const dxPx = e.clientX - lastPtrX;
      const dyPx = e.clientY - lastPtrY;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;
      dragMoved += Math.hypot(dxPx, dyPx);
      const scale = VIEW_SIZE / rect.width / zoom;
      const next = clampCam(camX - dxPx * scale, camY - dyPx * scale, zoom);
      camX = next.x;
      camY = next.y;
      velX = -dxPx * scale * 12;
      velY = -dyPx * scale * 12;
      return;
    }
    const { px, py } = canvasPixelCoords(e);
    const clamped = clampCam(camX, camY, zoom);
    const sky = renderer.screenToSky(px, py, clamped.x, clamped.y, zoom);
    hoverTarget = findTargetAt(sky.x, sky.y, zoom, elapsed);
    canvas.classList.toggle("targeting", !!hoverTarget);
  });

  const endDrag = (e) => {
    if (!dragging || e.pointerId !== activePointerId) return;
    activePointerId = null;
    dragging = false;
    canvas.classList.remove("dragging");
    if (dragMoved < 6) handleSkyClick(e);
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", (e) => {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    dragging = false;
    canvas.classList.remove("dragging");
  });

  // Corner Minimap click/drag instant jump
  function jumpFromOverview(el, e, closeFullMap) {
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const next = clampCam(nx * SKY_W, ny * SKY_H, zoom);
    camX = next.x;
    camY = next.y;
    slewTarget = null;
    velX = 0;
    velY = 0;
    clearHover();
    if (closeFullMap) setFullMap(false);
  }

  minimapCanvas.addEventListener("pointerdown", (e) => {
    if (!open || (e.pointerType === "mouse" && e.button !== 0)) return;
    minimapDragging = true;
    minimapCanvas.setPointerCapture?.(e.pointerId);
    jumpFromOverview(minimapCanvas, e, false);
  });
  minimapCanvas.addEventListener("pointermove", (e) => {
    if (!minimapDragging) return;
    jumpFromOverview(minimapCanvas, e, false);
  });
  minimapCanvas.addEventListener("pointerup", () => (minimapDragging = false));
  minimapCanvas.addEventListener("pointercancel", () => (minimapDragging = false));

  // Full Universe Map click -> dive right into that sector in the eyepiece!
  fullmapCanvas.addEventListener("pointerdown", (e) => {
    if (!open || !fullMapOpen || (e.pointerType === "mouse" && e.button !== 0)) return;
    jumpFromOverview(fullmapCanvas, e, true);
  });

  // Scroll wheel zoom inside modal
  modal.addEventListener("wheel", (e) => {
    if (!open || elLog.contains(e.target)) return;
    e.preventDefault();
    if (e.deltaY < 0) {
      if (fullMapOpen) {
        setFullMap(false);
        setZoom(0);
      } else {
        setZoom(zoomIdx + 1);
      }
    } else if (e.deltaY > 0) {
      if (!fullMapOpen && zoomIdx === 0) {
        setFullMap(true);
      } else if (!fullMapOpen) {
        setZoom(zoomIdx - 1);
      }
    }
  }, { passive: false });

  // Toolbar buttons
  zoomBtns.forEach((b) => b.addEventListener("click", () => setZoom(Number(b.dataset.zoom))));
  elMapToggle.addEventListener("click", () => setFullMap(!fullMapOpen));
  modal.querySelector("#tel-minimap-expand").addEventListener("click", () => setFullMap(true));
  elLogToggle.addEventListener("click", () => {
    elLog.hidden = !elLog.hidden;
    elLogToggle.classList.toggle("active", !elLog.hidden);
    if (!elLog.hidden) renderFieldLog();
  });
  modal.querySelector("#tel-log-close").addEventListener("click", () => {
    elLog.hidden = true;
    elLogToggle.classList.remove("active");
  });
  modal.querySelector("#tel-card-close").addEventListener("click", () => {
    elCard.hidden = true;
  });
  modal.querySelector("#tel-close").addEventListener("click", close);

  // Capture-phase keyboard isolation while telescope is open (blocks town hotkeys cleanly!)
  addEventListener(
    "keydown",
    (e) => {
      if (!open) return;
      // Let browser shortcuts (Ctrl/Cmd/Alt) pass through untouched without firing town keys
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.stopPropagation();
        return;
      }
      e.stopPropagation();
      const k = e.key.toLowerCase();
      if (k === "escape" || k === "e") {
        if (!e.repeat) {
          e.preventDefault();
          close();
        }
        return;
      }
      if (k === "m") {
        if (!e.repeat) {
          e.preventDefault();
          setFullMap(!fullMapOpen);
        }
        return;
      }
      if (k === "l") {
        if (!e.repeat) {
          e.preventDefault();
          elLog.hidden = !elLog.hidden;
          elLogToggle.classList.toggle("active", !elLog.hidden);
          if (!elLog.hidden) renderFieldLog();
        }
        return;
      }
      if (k === "+" || k === "=") {
        e.preventDefault();
        if (fullMapOpen) {
          setFullMap(false);
          setZoom(0);
        } else setZoom(zoomIdx + 1);
        return;
      }
      if (k === "-" || k === "_") {
        e.preventDefault();
        if (!fullMapOpen && zoomIdx === 0) setFullMap(true);
        else if (!fullMapOpen) setZoom(zoomIdx - 1);
        return;
      }
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        e.preventDefault();
        if (fullMapOpen) setFullMap(false);
        slewTarget = null;
        clearHover();
        keys.add(k);
      }
    },
    true,
  );
  addEventListener("keyup", (e) => {
    keys.delete(e.key.toLowerCase());
  });
  addEventListener("blur", () => {
    keys.clear();
    dragging = false;
    activePointerId = null;
    minimapDragging = false;
    canvas.classList.remove("dragging");
  });
  addEventListener("game:pause", (e) => {
    if (e.detail) close();
  });

  function frame(ts) {
    if (!open) return;
    const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
    lastTs = ts;
    elapsed += dt;

    const targetZoom = ZOOM_LEVELS[zoomIdx];
    zoom += (targetZoom - zoom) * (1 - Math.exp(-dt * 10));

    const moveSpeed = 300 / Math.sqrt(Math.max(0.5, zoom));
    let kx = 0;
    let ky = 0;
    if (keys.has("a") || keys.has("arrowleft")) kx -= 1;
    if (keys.has("d") || keys.has("arrowright")) kx += 1;
    if (keys.has("w") || keys.has("arrowup")) ky -= 1;
    if (keys.has("s") || keys.has("arrowdown")) ky += 1;
    if (kx || ky) {
      const len = Math.hypot(kx, ky);
      camX += (kx / len) * moveSpeed * dt;
      camY += (ky / len) * moveSpeed * dt;
      velX = 0;
      velY = 0;
    } else if (slewTarget) {
      const dx = slewTarget.x - camX;
      const dy = slewTarget.y - camY;
      if (Math.hypot(dx, dy) < 1.5) {
        camX = slewTarget.x;
        camY = slewTarget.y;
        slewTarget = null;
      } else {
        const ease = 1 - Math.exp(-dt * 6.5);
        camX += dx * ease;
        camY += dy * ease;
      }
    } else if (!dragging && (Math.abs(velX) > 0.5 || Math.abs(velY) > 0.5)) {
      camX += velX * dt;
      camY += velY * dt;
      const damp = Math.exp(-dt * 6.5);
      velX *= damp;
      velY *= damp;
    }

    const clamped = clampCam(camX, camY, zoom);
    camX = clamped.x;
    camY = clamped.y;

    const coords = skyToCoords(camX, camY);
    elCoords.textContent = `SECTOR ${coords.sector} · RA ${coords.ra} · DEC ${coords.dec}`;
    elMinimapSector.textContent = `UNIVERSE MAP · ${coords.sector}`;
    const dayAmount = getDayAmount ? getDayAmount() : 0;
    const isDay = dayAmount > 0.45;
    elMode.textContent = isDay ? "DAY · H-α FILTER" : "NIGHT · CLEAR SKY";
    elMode.classList.toggle("tel-mode-day", isDay);

    renderer.step(dt, camX, camY, zoom);

    const renderState = {
      camX,
      camY,
      zoom,
      t: elapsed,
      dayAmount,
      discovered: store,
      linkedEdges,
      selectedStar,
      hoverTarget,
    };

    if (fullMapOpen) {
      renderer.renderOverview(fullmapCtx, renderState, { detailed: true });
    } else {
      renderer.render(ctx, renderState);
      renderer.renderOverview(minimapCtx, renderState, { detailed: false });
    }

    rafId = requestAnimationFrame(frame);
  }

  function show() {
    if (open) return;
    open = true;
    modal.hidden = false;
    lastTs = 0;
    keys.clear();
    updateProgressUI();
    if (!elLog.hidden) renderFieldLog();
    renderer.spawnMeteor(camX, camY, zoom, 0.8);
    rafId = requestAnimationFrame(frame);
  }

  function close() {
    if (!open) return;
    open = false;
    modal.hidden = true;
    keys.clear();
    dragging = false;
    activePointerId = null;
    minimapDragging = false;
    clearHover();
    canvas.classList.remove("dragging");
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  return {
    show,
    close,
    isOpen: () => open,
    store,
    mergeState(remote) {
      if (!store.mergeState(remote)) return false;
      onDiscoveredAny?.(store.count() > 0);
      updateProgressUI();
      if (!elLog.hidden) renderFieldLog();
      return true;
    },
    setFullMap,
    slewTo(x, y) {
      const clamped = clampCam(x, y, zoom);
      slewTarget = clamped;
    },
  };
}
