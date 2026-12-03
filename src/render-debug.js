// Dev-only render cost panel for the Debug Hub (src/debug.js): what each frame draws, split between
// the screen and the shadow maps (the sun's is drawn again every frame, with everything that casts
// a shadow in it), and the heaviest things in the scene. So whoever adds something to the town sees
// what it costs on a weak computer before it ships. Never in production builds.

const RENDER_DEBUG_CSS = `
  #dbg-heavy { margin: 6px 0 0; padding: 6px 0 0; border-top: 1px solid rgba(255,255,255,.12); list-style: none; }
  #dbg-heavy li { display: flex; gap: 6px; }
  #dbg-heavy li b { font-weight: 400; color: #ffc95a; min-width: 52px; text-align: right; }
  #dbg-heavy li span { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #dbg-heavy li i { color: #9a9db0; font-style: normal; }
  .dbg-row { display: flex; align-items: center; gap: 6px; margin-top: 8px; color: #9a9db0; }
  .dbg-row button { margin-left: auto; font: inherit; font-size: 9px; color: #F2F2F5; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.18); border-radius: 4px; padding: 2px 6px; cursor: pointer; }
  .dbg-row button:hover { border-color: #ffc95a; color: #ffc95a; }
`;

const fmt = (n) => Math.round(n).toLocaleString("en-US");
// triangles a mesh draws, times its copies (an InstancedMesh, or a plain mesh on instanced geometry)
export const trianglesOf = (o) => {
  const g = o.geometry;
  const n = g?.index ? g.index.count : g?.attributes.position?.count || 0;
  const copies = o.isInstancedMesh ? o.count : g?.isInstancedBufferGeometry && Number.isFinite(g.instanceCount) ? g.instanceCount : 1;
  return (n / 3) * copies;
};

/** Creates the dev-only render cost module for the modular Debug Hub (src/debug.js). */
export function createRenderDebugModule({ renderer, scene }) {
  let els = null;
  let lastUiMs = 0;
  // the shadow maps' share of the frame: what three.js counts while it draws them
  const shadow = { tris: 0, calls: 0 };
  const shadowMap = renderer.shadowMap;
  const drawShadows = shadowMap.render.bind(shadowMap);
  shadowMap.render = (...args) => {
    const { triangles, calls } = renderer.info.render;
    drawShadows(...args);
    shadow.tris += renderer.info.render.triangles - triangles;
    shadow.calls += renderer.info.render.calls - calls;
  };

  // the visible meshes by the group they belong to (its nearest named parent under the scene)
  function heaviest() {
    const groups = new Map();
    scene.traverse((o) => {
      if (!o.isMesh) return; // points (the snow) are not triangles: three.js counts them apart
      for (let p = o; p; p = p.parent) if (!p.visible) return;
      let name = "";
      for (let p = o; p && p !== scene && !name; p = p.parent) if (p.name && p.name !== "Lobby") name = p.name;
      name ||= o.geometry?.type || "?";
      const g = groups.get(name) || { tris: 0, meshes: 0, cast: false };
      g.tris += trianglesOf(o);
      g.meshes++;
      g.cast ||= o.castShadow;
      groups.set(name, g);
    });
    return [...groups].sort((a, b) => b[1].tris - a[1].tris).slice(0, 8);
  }

  function drawHeaviest() {
    if (!els) return;
    els.heavy.replaceChildren(
      ...heaviest().map(([name, g]) => {
        const li = document.createElement("li");
        li.append(
          Object.assign(document.createElement("b"), { textContent: fmt(g.tris) }),
          Object.assign(document.createElement("span"), { textContent: name, title: `${g.meshes} mesh${g.meshes > 1 ? "es" : ""}` }),
          Object.assign(document.createElement("i"), { textContent: g.cast ? "shadow" : "" }),
        );
        return li;
      }),
    );
  }

  return {
    id: "render",
    title: "render cost",
    desc: "triangles on screen & in shadows",
    mount(container) {
      document.head.appendChild(Object.assign(document.createElement("style"), { textContent: RENDER_DEBUG_CSS }));
      container.innerHTML = `
        <dl>
          <dt>screen</dt><dd id="dbg-r-main">—</dd>
          <dt>shadows</dt><dd id="dbg-r-shadow">—</dd>
          <dt>sun map</dt><dd id="dbg-r-sun">—</dd>
          <dt>memory</dt><dd id="dbg-r-mem">—</dd>
        </dl>
        <div class="dbg-row"><span>heaviest in the scene (triangles)</span><button type="button" id="dbg-r-refresh">refresh</button></div>
        <ul id="dbg-heavy"></ul>`;
      els = {
        main: container.querySelector("#dbg-r-main"),
        shadow: container.querySelector("#dbg-r-shadow"),
        sun: container.querySelector("#dbg-r-sun"),
        mem: container.querySelector("#dbg-r-mem"),
        heavy: container.querySelector("#dbg-heavy"),
      };
      container.querySelector("#dbg-r-refresh").addEventListener("click", (e) => {
        drawHeaviest();
        e.currentTarget.blur();
      });
    },
    onOpen: drawHeaviest,
    update({ visible }) {
      // called after each frame: read it, then start counting the next one
      const { triangles, calls } = renderer.info.render;
      const now = performance.now();
      if (visible && els && now - lastUiMs > 250) {
        lastUiMs = now;
        els.main.textContent = `${fmt(triangles - shadow.tris)} tris · ${calls - shadow.calls} calls`;
        els.shadow.textContent = shadow.calls ? `${fmt(shadow.tris)} tris · ${shadow.calls} calls` : "not drawn this frame";
        let sun = null;
        scene.traverse((o) => o.isDirectionalLight && o.castShadow && (sun = o));
        els.sun.textContent = sun ? `${sun.shadow.mapSize.x} px · ${sun.shadow.autoUpdate ? "every frame" : "on demand"}` : "off";
        const { geometries, textures } = renderer.info.memory;
        els.mem.textContent = `${geometries} geometries · ${textures} textures`;
      }
      shadow.tris = shadow.calls = 0;
    },
  };
}
