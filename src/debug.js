// Dev-only centralized Debug Hub & orchestration: #debug beside #chat (like #github), collapse like #commands.
// Loaded strictly inside `if (import.meta.env.DEV)` so production builds emit zero debug UI/CSS.
import { createCatDebugModule } from "./cat-debug.js";
import { createCycleDebugModule } from "./cycle-debug.js";
import { createFireworksDebugModule } from "./fireworks-debug.js";

const HUB_CSS = `
  /* beside the chat: same horizontal gap as #github (20 + 320 + 12), top aligned with #chat */
  #debug { position: fixed; right: calc(20px + 320px + 12px); top: 20px; z-index: 5; padding: 10px 12px; width: 240px; font-size: 10px; line-height: 1.35;
           max-width: min(260px, calc(100vw - 56px)); max-height: calc(100vh - 40px); overflow-y: auto; }
  #debug.collapsed { padding: 8px 12px; width: auto; max-height: none; overflow: visible; cursor: pointer; }
  #debug.collapsed:hover { border-color: #ffc95a; }
  #debug.collapsed:hover .dbg-title,
  #debug.collapsed:hover .dbg-mark { color: #ffc95a; }
  #debug .dbg-head { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
  #debug.collapsed .dbg-head { margin-bottom: 0; }
  #debug.collapsed #debug-body { display: none; }
  #debug.collapsed .dbg-back { display: none; }
  #debug .dbg-mark { display: grid; place-items: center; width: 26px; height: 26px; flex-shrink: 0; color: #C4C6D4; pointer-events: none; }
  #debug .dbg-mark svg { display: block; }
  #debug .dbg-title { flex: 1; font-size: 11px; font-weight: 400; color: #F2F2F5; margin: 0; text-transform: uppercase; letter-spacing: 0.06em; }
  #debug .dbg-dev { font-size: 9px; color: #ffc95a; }
  #debug .dbg-icon { position: relative; display: grid; place-items: center; width: 26px; height: 26px; padding: 0; font: inherit; font-size: 12px; line-height: 1;
                     color: #C4C6D4; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.16); border-radius: 6px; cursor: pointer; flex-shrink: 0; }
  #debug .dbg-icon:hover { border-color: #ffc95a; color: #ffc95a; }
  #debug .dbg-icon[hidden] { display: none; }
  #debug .dbg-menu { display: flex; flex-direction: column; gap: 6px; }
  #debug .dbg-menu[hidden], #debug .dbg-slot[hidden] { display: none; }
  #debug .dbg-item { display: flex; flex-direction: column; gap: 2px; text-align: left; font: inherit; padding: 6px 8px;
                     color: #F2F2F5; background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.16);
                     border-radius: 6px; cursor: pointer; }
  #debug .dbg-item:hover { border-color: #ffc95a; color: #ffc95a; }
  #debug .dbg-item small { font-size: 8px; color: #9a9db0; }
  #debug dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 10px; margin: 0; }
  #debug dt { color: #9a9db0; }
  #debug dd { margin: 0; text-align: right; color: #F2F2F5; font-variant-numeric: tabular-nums; white-space: nowrap; }
  #debug dd.warn { color: #ffc95a; }
  #debug dd.bad { color: #ff8a6b; }
  #debug .dbg-controls { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin-top: 10px; padding-top: 8px;
                         border-top: 1px solid rgba(255,255,255,.12); }
  #debug .dbg-controls span { font-size: 9px; color: #9a9db0; margin-right: 2px; }
  #debug .dbg-controls button { font: inherit; font-size: 9px; color: #F2F2F5; background: rgba(255,255,255,.06);
                                border: 1px solid rgba(255,255,255,.2); border-radius: 5px; padding: 3px 7px; cursor: pointer; }
  #debug .dbg-controls button:hover, #debug .dbg-controls button.on { border-color: #ffc95a; color: #ffc95a; }
  @media (max-width: 820px) and (pointer: fine) {
    #debug { right: auto; left: 28px; top: 28px; max-height: calc(100vh - 56px); }
  }
  @media (pointer: coarse) {
    /* expanded or collapsed: same top-right anchor as the chip; panel grows downward */
    #debug { left: auto; right: 12px; top: calc(12px + env(safe-area-inset-top)); bottom: auto; width: 260px; max-width: min(260px, calc(100vw - 24px)); }
    #debug.collapsed { width: auto; max-width: calc(100vw - 140px); max-height: none; overflow: visible; }
    #debug:not(.collapsed) { max-height: min(42vh, calc(100vh - 72px - env(safe-area-inset-top))); }
    body:has(#chat.open) #debug { display: none; }
  }
`;

const BUG_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M8 2l1.88 1.88M14.12 3.88L16 2M9 7.13v-1a3 3 0 1 1 6 0v1"/>' +
  '<path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6Z"/>' +
  '<path d="M12 20v-9M6.5 13H2M22 13h-4.5M6 17l-3 2M18 17l3 2M6 9L3 7M18 9l3-2"/></svg>';

const MINIMIZE_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" aria-hidden="true"><path d="M5 12h14"/></svg>';

export function setupDebugHub(modules) {
  const helpBtn = document.querySelector("#help");
  const hintEl = document.querySelector("#hint");

  document.head.appendChild(Object.assign(document.createElement("style"), { textContent: HUB_CSS }));

  const card = Object.assign(document.createElement("div"), { id: "debug", className: "glass" });
  card.setAttribute("aria-label", "debug");
  const head = Object.assign(document.createElement("div"), { className: "dbg-head" });
  const markEl = Object.assign(document.createElement("span"), { className: "dbg-mark", innerHTML: BUG_ICON });
  markEl.setAttribute("aria-hidden", "true");
  const backBtn = Object.assign(document.createElement("button"), {
    type: "button",
    className: "dbg-icon dbg-back",
    textContent: "←",
    hidden: true,
  });
  backBtn.setAttribute("aria-label", "back to debug menu");
  const titleEl = Object.assign(document.createElement("b"), { className: "dbg-title", textContent: "debug" });
  const devTag = Object.assign(document.createElement("small"), { className: "dbg-dev", textContent: "DEV" });
  const minimizeBtn = Object.assign(document.createElement("button"), {
    id: "debug-close",
    type: "button",
    className: "dbg-icon",
    innerHTML: MINIMIZE_ICON,
    hidden: true,
  });
  minimizeBtn.setAttribute("aria-label", "minimize debug");
  head.append(markEl, backBtn, titleEl, devTag, minimizeBtn);

  const body = Object.assign(document.createElement("div"), { id: "debug-body" });
  const menuEl = Object.assign(document.createElement("div"), { className: "dbg-menu" });
  const slots = new Map();
  const byId = new Map();

  for (const mod of modules) {
    byId.set(mod.id, mod);
    const item = Object.assign(document.createElement("button"), { type: "button", className: "dbg-item" });
    item.dataset.debugMod = mod.id;
    item.append(
      Object.assign(document.createElement("span"), { textContent: mod.title }),
      Object.assign(document.createElement("small"), { textContent: mod.desc }),
    );
    item.addEventListener("click", () => {
      selectModule(mod.id);
      item.blur();
    });
    menuEl.append(item);

    const slot = Object.assign(document.createElement("div"), { className: "dbg-slot", hidden: true });
    mod.mount(slot);
    slots.set(mod.id, slot);
  }

  body.append(menuEl, ...slots.values());
  card.append(head, body);
  document.body.append(card);

  let collapsed = false;
  let activeId = null;
  try { collapsed = localStorage.getItem("debug-hidden") === "1"; } catch {}

  function selectModule(id) {
    if (activeId && activeId !== id) byId.get(activeId)?.onClose?.();
    activeId = id;
    const mod = id ? byId.get(id) : null;
    menuEl.hidden = !!mod;
    backBtn.hidden = !mod;
    markEl.hidden = !!mod;
    devTag.hidden = !!mod;
    titleEl.textContent = mod ? mod.title : "debug";
    for (const [modId, slot] of slots) slot.hidden = modId !== id;
    mod?.onOpen?.();
  }

  const setCollapsed = (next) => {
    collapsed = next;
    try { localStorage.setItem("debug-hidden", collapsed ? "1" : "0"); } catch {}
    card.classList.toggle("collapsed", collapsed);
    minimizeBtn.hidden = collapsed;
    if (collapsed) {
      backBtn.hidden = true;
      markEl.hidden = false;
      devTag.hidden = false;
      titleEl.textContent = "debug";
      card.setAttribute("role", "button");
      card.tabIndex = 0;
      card.setAttribute("aria-label", "open debug");
    } else {
      card.removeAttribute("role");
      card.removeAttribute("tabindex");
      card.setAttribute("aria-label", "debug");
      selectModule(activeId);
      if (hintEl) {
        hintEl.classList.remove("fade");
        hintEl.hidden = true;
      }
      helpBtn?.classList.remove("on");
    }
    dispatchEvent(new Event("resize"));
  };

  setCollapsed(collapsed);
  if (!collapsed && activeId === null) selectModule(null);

  card.addEventListener("click", () => {
    if (!collapsed) return;
    setCollapsed(false);
  });
  card.addEventListener("keydown", (e) => {
    if (!collapsed) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setCollapsed(false);
    }
  });
  minimizeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setCollapsed(true);
    minimizeBtn.blur();
  });
  backBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    selectModule(null);
    backBtn.blur();
  });
  helpBtn?.addEventListener("click", () => {
    if (!collapsed && hintEl && !hintEl.hidden) setCollapsed(true);
  });

  return {
    isOpen: () => !collapsed,
    needsCatTiming: () => modules.some((m) => m.needsTiming?.(!collapsed && activeId === m.id)),
    onNavRebuilt() {
      for (const m of modules) m.onNavRebuilt?.();
    },
    update(ctx) {
      for (const m of modules) m.update?.({ ...ctx, visible: !collapsed && activeId === m.id });
    },
  };
}

/** Central entry point imported only by src/main.js under import.meta.env.DEV. */
export function setupDebug(app) {
  const {
    THREE,
    renderer,
    scene,
    cats,
    baseCatCount,
    createCat,
    useFeetDepth,
    bubbles,
    getCatNav,
    measureCats,
    getPlayerCount,
    roomNow,
    getMyId,
    catRideMs,
    catRideUpdate,
    resolveRideTarget,
    getTimeMode,
    getCyclePhase,
    getCycleDurationMs,
    setCycleDuration,
    getLook,
    getRainAmount,
    getLampIntensity,
    playFireworks,
  } = app;

  const toggleDebugRide = () => {
    const now = roomNow();
    const myPlayerId = getMyId() || "me";
    const riding = cats.find((c) => c.ride?.playerId === myPlayerId && (now >= c.ride.at || now < c.fed.until));
    if (riding) return catRideUpdate({ id: riding.id, playerId: null, at: now, until: now });
    const idle = cats.filter((c) => !c.hopOff && !(c.ride && now >= c.ride.at));
    const cat = idle[Math.floor(Math.random() * idle.length)];
    if (!cat) return;
    for (const c of cats) {
      if (c.ride?.playerId === myPlayerId && now < c.ride.at) {
        c.ride = null;
        c.rideAnim = null;
      }
    }
    cat.lastRideAt = null;
    catRideUpdate({
      id: cat.id,
      playerId: myPlayerId,
      at: now,
      until: now + catRideMs,
      phrase: Math.floor(Math.random() * 1000),
    });
  };

  const getRideLabel = (cat) => {
    if (cat.ride) {
      const now = roomNow();
      const rider = resolveRideTarget(cat.ride.playerId);
      if (now < cat.ride.at) {
        const prefix = now < cat.fed.until ? "after eat" : "scheduled";
        return `${prefix} -> ${rider?.name || "?"} (${Math.max(0, Math.ceil((cat.ride.at - now) / 1000))}s)`;
      }
      return `on ${rider?.name || "?"} (${Math.max(0, Math.ceil((cat.ride.until - now) / 1000))}s)`;
    }
    return cat.hopOff ? "hopping down" : "";
  };

  const clearBubble = (mesh) => {
    const b = bubbles.get(mesh);
    if (b) {
      b.el.remove();
      bubbles.delete(mesh);
    }
  };

  const hub = setupDebugHub([
    createCatDebugModule({
      THREE,
      renderer,
      scene,
      cats,
      baseCatCount,
      createCat,
      useFeetDepth,
      clearBubble,
      getCatNav,
      getNavBuildMs: () => getCatNav().buildMs || 0,
      getPlayerCount,
      toggleDebugRide,
      getRideLabel,
      isDebugRiding: () => {
        const now = roomNow();
        const me = getMyId() || "me";
        return cats.some((c) => c.ride?.playerId === me && (now >= c.ride.at || now < c.fed.until));
      },
    }),
    createCycleDebugModule({
      getTimeMode,
      getCyclePhase,
      getCycleDurationMs,
      setCycleDuration,
      getLook,
      getRainAmount,
      getLampIntensity,
    }),
    createFireworksDebugModule({ playFireworks }),
  ]);

  // Wrap renderer.render in DEV so frame timing, cat CPU timing, and NavGrid rebuild checks
  // stay completely out of src/main.js.
  const origRender = renderer.render.bind(renderer);
  let lastRenderAt = performance.now();
  let lastNav = getCatNav();
  renderer.render = (...args) => {
    origRender(...args);
    const now = performance.now();
    const frameMs = now - lastRenderAt;
    lastRenderAt = now;
    const nav = getCatNav();
    if (nav !== lastNav) {
      lastNav = nav;
      hub.onNavRebuilt();
    }
    let catMs = 0;
    if (hub.needsCatTiming()) {
      const t0 = performance.now();
      measureCats();
      catMs = performance.now() - t0;
    }
    hub.update({ frameMs, catMs });
  };

  return hub;
}