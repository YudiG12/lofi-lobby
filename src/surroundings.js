// The land around the town (where everything goes: src/surroundings-layout.js), built to be light:
// - the land: one mesh on a grid that is fine by the town and coarse far out, ~2,800 triangles,
//   with the town's own grass tile repeated over it, so it meets the town's ground without a seam;
// - the forest: the camera never turns, so a pine far off always shows the same side. Each one is a
//   picture of the town's pine taken once, from the camera's angle, as the town loads (a few turns
//   of it, so they don't all look alike): two triangles a tree instead of the model's 109, one draw
//   call for the whole forest. The picture keeps the pine's light and shade, and the scene's light
//   and fog still fall on it (day, night, mist); which of its pixels face up is kept too, for the
//   Christmas snow.
// Only seen: none of it joins the town's meshes, so collision, ground height and the rays that look
// for the ground never meet it.
import * as THREE from "three";
import { landGrid, shadeAt, forestSpots } from "./surroundings-layout.js";

// where the camera looks from (main.js: CAM_OFFSET): the pictures of the pine are taken from there
const VIEW = new THREE.Vector3(0, -38, -42).normalize();
const TURNS = 4; // pictures of the pine, each turned a little more
const PX_PER_UNIT = 22; // the pictures' detail: finer than the atlas (6.25 texels a unit) at the closest zoom
const SUN = new THREE.Vector3(40, 80, 30).normalize(); // the light the pictures are taken in (the day's sun)
// how much a pixel of the picture faces up (0..1) is kept in its alpha, 0.5 (not at all) .. 1;
// alpha 0 is no pine (cut out)
const SNOW_UP = "clamp((diffuseColor.a - 0.5) * 2.0, 0.0, 1.0)";

// ground: { x0, x1, z0, z1, y, tile } — the town's ground rectangle, the grass's height, its tiles' size
// atlas, grassUV: { u0, u1, v0, v1 } — the town's texture and its plain grass in it
// pine: { geometry, material } — the town's pine, its foot at the origin (or null: no forest)
// renderer: to take the pictures of the pine; coverSnow(material, up): the town's Christmas snow
export function createSurroundings({ ground: g, atlas, grassUV, pine, renderer, coverSnow }) {
  const group = new THREE.Group();
  group.name = "Surroundings";
  const own = []; // made here, freed by dispose()
  const keep = (x) => (own.push(x), x);
  let forestMaterial = null;
  // the atlas may come after the town (it waits 10 s at most): then the grass and the pine's
  // pictures are made again when it does (atlasArrived, from main.js)
  let late = !atlas.image?.width;
  let retake = null;

  // ---- the land ----
  const land = landGrid(g);
  const { xs, zs, H } = land;
  const cols = xs.length;
  const pos = [], uv = [], col = [], index = [];
  zs.forEach((z, j) =>
    xs.forEach((x, i) => {
      pos.push(x, H[j * cols + i], z);
      uv.push((x - g.x0) / g.tile, (g.z0 - z) / g.tile); // one grass tile per town tile, on the town's grid
      const s = shadeAt(x, z, g);
      col.push(s, s, s);
    }),
  );
  for (let j = 0; j < zs.length - 1; j++)
    for (let i = 0; i < cols - 1; i++) {
      if (land.inTown(i, j)) continue;
      const a = j * cols + i, b = a + 1, c = a + cols + 1, d = a + cols;
      index.push(a, d, c, a, c, b); // cut from a to c, as surfaceAt reads it
    }
  let landGeometry = new THREE.BufferGeometry();
  landGeometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  landGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  landGeometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  landGeometry.setIndex(index);
  // each triangle its own normal: the hills' low-poly facets, like the rest of the town
  landGeometry = keep(landGeometry.toNonIndexed());
  landGeometry.computeVertexNormals();
  const grass = keep(grassTexture());
  paintGrass(grass, atlas, grassUV);
  const landMaterial = keep(new THREE.MeshLambertMaterial({ map: grass, vertexColors: true }));
  const landMesh = new THREE.Mesh(landGeometry, landMaterial);
  landMesh.name = "SurroundingLand";
  landMesh.receiveShadow = true; // the town's border pines still shade it
  group.add(landMesh);

  // ---- the forest: pictures of the pine ----
  if (pine) {
    const shot = photographPine(renderer, pine.geometry, atlas);
    // a copy of the town's pine, needed only for the pictures
    if (!late) pine.geometry.dispose();
    own.push(shot.target);
    retake = () => {
      const again = photographPine(renderer, pine.geometry, atlas); // the same frame, now with the atlas
      pine.geometry.dispose();
      shot.target.dispose();
      own[own.indexOf(shot.target)] = again.target;
      cardMaterial.map = again.target.texture;
    };
    const spots = forestSpots(g, land);
    const card = keep(new THREE.PlaneGeometry(1, 1));
    // the card stands across the camera's view, its foot on the pine's foot; its normals face up,
    // so the scene lights it as it lights the ground (the picture already has the pine's shading)
    const right = new THREE.Vector3().crossVectors(VIEW, shot.up);
    card.translate(0, 0.5, 0);
    const basis = new THREE.Matrix4().makeBasis(right, shot.up, VIEW.clone().negate());
    card.applyMatrix4(new THREE.Matrix4().makeScale(shot.width, shot.height, 1).premultiply(new THREE.Matrix4().makeTranslation(shot.left + shot.width / 2, shot.bottom, 0)));
    card.applyMatrix4(basis);
    const n = card.attributes.normal;
    for (let k = 0; k < n.count; k++) n.setXYZ(k, 0, 1, 0);
    // one picture of the TURNS side by side: which one, per tree, by its turn
    const cardMaterial = keep(new THREE.MeshLambertMaterial({ map: shot.target.texture, alphaTest: 0.25 }));
    cardMaterial.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float turn;")
        .replace("#include <uv_vertex>", `#include <uv_vertex>\nvMapUv.x = (vMapUv.x + turn) / ${TURNS}.0;`);
    };
    coverSnow(cardMaterial, SNOW_UP);
    const forest = new THREE.InstancedMesh(card, cardMaterial, spots.length);
    const turns = new Float32Array(spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach((p, k) => {
      forest.setMatrixAt(k, m4.makeScale(p.s, p.s, p.s).setPosition(p.x, p.y, p.z));
      turns[k] = Math.floor((p.rot / (Math.PI * 2)) * TURNS) % TURNS;
    });
    card.setAttribute("turn", new THREE.InstancedBufferAttribute(turns, 1));
    forest.name = "SurroundingForest";
    forest.castShadow = forest.receiveShadow = false; // a flat picture would cast (and catch) a wrong shadow
    forest.computeBoundingSphere();
    group.add(forest);
    forestMaterial = cardMaterial;
  }

  return {
    group,
    drawn: [landMesh], // for the town's Christmas snow and rain shine
    // the rain darkens the town (k: 1 dry .. 0.82 soaked); the land goes with it, the forest's pictures here
    wet(k) {
      forestMaterial?.color.setScalar(k);
    },
    // the atlas came after the town: the grass and the pictures, now with it
    atlasArrived() {
      if (!late) return;
      late = false;
      paintGrass(grass, atlas, grassUV);
      retake?.();
    },
    dispose() {
      group.removeFromParent();
      for (const x of own) x.dispose();
    },
  };
}

// the town's plain grass, cut out of the atlas on its own, so it can repeat over the land
function grassTexture() {
  const t = new THREE.CanvasTexture(document.createElement("canvas"));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.NearestFilter; // the town's pixels
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// draws it from the atlas (plain green while the atlas isn't here)
function paintGrass(t, atlas, { u0, u1, v0, v1 }) {
  const img = atlas.image,
    canvas = t.image;
  if (!img?.width) {
    Object.assign(canvas, { width: 1, height: 1 });
    const c = canvas.getContext("2d");
    c.fillStyle = "#5cc87a";
    c.fillRect(0, 0, 1, 1);
  } else {
    const x = Math.round(u0 * img.width),
      y = Math.round((1 - v1) * img.height),
      w = Math.max(1, Math.round((u1 - u0) * img.width)),
      h = Math.max(1, Math.round((v1 - v0) * img.height));
    Object.assign(canvas, { width: w, height: h });
    canvas.getContext("2d").drawImage(img, x, y, w, h, 0, 0, w, h);
  }
  t.dispose(); // a new size: uploaded again from scratch
  t.needsUpdate = true;
}

// TURNS pictures of the pine, side by side, seen exactly as the camera sees the forest: straight
// along VIEW. Lit by a fixed sun (the up faces as bright as the ground, the others darker), with how
// much each pixel faces up in its alpha. Returns the picture and where the card goes around the foot.
function photographPine(renderer, geometry, atlas) {
  const up = new THREE.Vector3(0, 1, 0).addScaledVector(VIEW, -VIEW.y).normalize(); // the picture's up
  const right = new THREE.Vector3().crossVectors(VIEW, up);
  // the picture's frame: every turn of the pine fits it
  const p = geometry.attributes.position;
  const v = new THREE.Vector3();
  let left = Infinity, rightX = -Infinity, bottom = Infinity, top = -Infinity;
  for (let t = 0; t < TURNS; t++) {
    const turn = new THREE.Matrix4().makeRotationY((t / TURNS) * Math.PI * 2);
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).applyMatrix4(turn);
      const a = v.dot(right), b = v.dot(up);
      left = Math.min(left, a), rightX = Math.max(rightX, a), bottom = Math.min(bottom, b), top = Math.max(top, b);
    }
  }
  const width = rightX - left,
    height = top - bottom;
  const W = Math.ceil(width * PX_PER_UNIT),
    Hpx = Math.ceil(height * PX_PER_UNIT);
  const target = new THREE.WebGLRenderTarget(W * TURNS, Hpx, {
    magFilter: THREE.NearestFilter,
    minFilter: THREE.NearestFilter,
    generateMipmaps: false,
    colorSpace: THREE.SRGBColorSpace,
  });
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas }, sun: { value: SUN } },
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vN;
      void main() { vUv = uv; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sun; varying vec2 vUv; varying vec3 vN;
      void main() {
        vec4 c = texture2D(map, vUv);
        if (c.a < 0.5) discard;
        vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
        // up faces as bright as the ground under the same sun (0.4 + 0.73 * 0.82 = 1), the sides
        // darker, as the town's own pines look
        float light = 0.4 + 0.73 * max(dot(n, sun), 0.0);
        gl_FragColor = vec4(c.rgb * light, 0.5 + 0.5 * smoothstep(0.3, 0.7, n.y));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  const studio = new THREE.Scene();
  studio.add(mesh);
  const camera = new THREE.OrthographicCamera(left, rightX, top, bottom, 0.1, 200);
  camera.up.copy(up);
  camera.position.copy(VIEW).multiplyScalar(-100);
  camera.lookAt(0, 0, 0);
  // take them, leaving the renderer as it was
  const was = { target: renderer.getRenderTarget(), autoClear: renderer.autoClear, alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()), shadows: renderer.shadowMap.enabled };
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  renderer.setRenderTarget(target);
  renderer.clear();
  for (let t = 0; t < TURNS; t++) {
    mesh.rotation.y = (t / TURNS) * Math.PI * 2;
    target.viewport.set(t * W, 0, W, Hpx);
    renderer.setRenderTarget(target);
    renderer.render(studio, camera);
  }
  renderer.setRenderTarget(was.target);
  renderer.setClearColor(was.color, was.alpha);
  renderer.autoClear = was.autoClear;
  renderer.shadowMap.enabled = was.shadows;
  material.dispose();
  return { target, up, width, height, left, bottom };
}
