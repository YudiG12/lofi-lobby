// The farm's scene, built from the town's own pieces like the Lago: its atlas tiles for the ground, the
// fence, the shed, the well, the scarecrow and the hay, its pine, bench and lamp post. Only the crops
// are new, boxes in flat colours.
// Cheap to draw: the ground is one mesh, everything that stands still is another, and the beds and each
// kind of crop are instanced (one draw call each, none while no bed shows it).
// Where everything goes: src/farm-layout.js.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ATLAS } from "./lake-layout.js";
import { onTile } from "./lake.js";
import { stageOf } from "./farm-rules.js";
import { BED, BOUNDS, COLS, PLOTS, ROWS, T, createBlocker, farmLayout, isDirt } from "./farm-layout.js";

const EXTRA = 9; // grass past the edges, so the camera never looks into the void
const SOIL_TOP = 0.22;
const SOIL_DRY = new THREE.Color("#a8774a");
const SOIL_WET = new THREE.Color("#5e3f2a");
const CHECK_MS = 500; // how often the beds look at the clock

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---- the crops: one geometry per look, a whole bed of plants, coloured by vertex ----
function paint(geo, color) {
  const c = new THREE.Color(color),
    n = geo.attributes.position.count,
    data = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) data.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(data, 3));
  return geo;
}
const block = (color, w, h, d, x, y, z, ry = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), color);
// `plant(x, z, i)` for each spot of a 3 x 3 bed, as one geometry
function bedOf(plant) {
  const parts = [];
  [-1, 0, 1].forEach((row) => [-1, 0, 1].forEach((col) => parts.push(...plant(col * 1.05, row * 1.05, parts.length))));
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return g;
}
const LEAF = "#4f9a45",
  LEAF_LIGHT = "#79bf54";
const CROP_LOOKS = {
  seeds: () => bedOf((x, z) => [block("#e6cf94", 0.18, 0.1, 0.18, x, 0.05, z, x + z)]),
  sprout: () => bedOf((x, z) => [block(LEAF_LIGHT, 0.34, 0.08, 0.14, x, 0.22, z, 0.6), block(LEAF_LIGHT, 0.14, 0.08, 0.34, x, 0.22, z, 0.6), block(LEAF, 0.08, 0.22, 0.08, x, 0.11, z)]),
  "carrot-growing": () => bedOf((x, z) => [-0.5, 0, 0.5].map((a) => block(a ? LEAF : LEAF_LIGHT, 0.12, 0.5, 0.12, x + a * 0.34, 0.24, z, a))),
  "carrot-ripe": () => bedOf((x, z) => [block("#f08a2c", 0.38, 0.3, 0.38, x, 0.12, z, 0.7), ...[-0.5, 0, 0.5].map((a) => block(a ? LEAF : LEAF_LIGHT, 0.13, 0.62, 0.13, x + a * 0.36, 0.55, z, a))]),
  "strawberry-growing": () => bedOf((x, z, i) => [block(LEAF, 0.62, 0.3, 0.62, x, 0.15, z, i), block("#fff7e8", 0.16, 0.1, 0.16, x + 0.14, 0.36, z + 0.18)]),
  "strawberry-ripe": () =>
    bedOf((x, z, i) => [
      block(LEAF, 0.72, 0.4, 0.72, x, 0.2, z, i),
      block(LEAF_LIGHT, 0.42, 0.18, 0.42, x, 0.46, z, i + 0.7),
      ...[[-0.3, 0.38], [0.26, 0.36], [0.4, -0.18]].map(([a, b]) => block("#e23b4e", 0.22, 0.26, 0.22, x + a, 0.3, z + b, 0.8)),
    ]),
  "sunflower-growing": () => bedOf((x, z) => [block(LEAF, 0.12, 0.9, 0.12, x, 0.45, z), block(LEAF_LIGHT, 0.5, 0.08, 0.2, x, 0.5, z, 0.5), block("#b6cf45", 0.26, 0.24, 0.26, x, 1, z)]),
  "sunflower-ripe": () =>
    bedOf((x, z) => [
      block(LEAF, 0.13, 1.6, 0.13, x, 0.8, z),
      block(LEAF_LIGHT, 0.56, 0.08, 0.24, x, 0.75, z, 0.5),
      block("#ffd23f", 0.72, 0.32, 0.1, x, 1.7, z + 0.06),
      block("#ffd23f", 0.32, 0.72, 0.1, x, 1.7, z + 0.06),
      block("#6b4020", 0.32, 0.32, 0.12, x, 1.7, z + 0.1),
    ]),
};
// which look a bed has (null: nothing grows there)
const lookOf = (plot, stage) => (stage === "empty" ? null : stage === "dry" ? "seeds" : stage === "sprout" ? "sprout" : `${plot.crop}-${stage}`);

// kit: what the town lends — { atlas, pine?, bench(face), lamp(x, z) }
export function createFarm(kit) {
  const layout = farmLayout();
  const group = new THREE.Group();
  group.name = "Fazenda";
  const own = []; // geometries and materials made here, freed by dispose()
  const keep = (x) => (own.push(x), x);
  const atlasMat = keep(new THREE.MeshLambertMaterial({ map: kit.atlas, alphaTest: 0.5, side: THREE.DoubleSide }));
  const solidMat = keep(atlasMat.clone());
  solidMat.userData.noSeeThrough = true; // no see-through hole in the small things
  const merged = (parts, name, shadow = true, material = atlasMat) => {
    const mesh = new THREE.Mesh(keep(mergeGeometries(parts)), material);
    parts.forEach((p) => p.dispose());
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const m4 = new THREE.Matrix4(),
    q4 = new THREE.Quaternion(),
    UP = V(0, 1, 0),
    v3 = V(0, 0, 0),
    s3 = V(1, 1, 1);
  const place = (mesh, i, x, y, z, rot = 0, s = 1) => mesh.setMatrixAt(i, m4.compose(v3.set(x, y, z), q4.setFromAxisAngle(UP, rot), s3.setScalar(s)));

  // ---- ground ----
  const tiles = [];
  const dirtAt = (c, r) => c >= 0 && r >= 0 && r < ROWS && isDirt(Math.min(c, COLS - 1), r); // the path goes on east
  for (let r = -EXTRA; r < ROWS + EXTRA; r++)
    for (let c = -EXTRA; c < COLS + EXTRA; c++) {
      const tile = dirtAt(c, r) ? ATLAS.dirt : dirtAt(c, r + 1) ? ATLAS.edgeS : dirtAt(c, r - 1) ? ATLAS.edgeN : dirtAt(c + 1, r) ? ATLAS.edgeE : dirtAt(c - 1, r) ? ATLAS.edgeW : ATLAS.grass;
      tiles.push(onTile(new THREE.PlaneGeometry(T, T).rotateX(-Math.PI / 2), tile).translate(BOUNDS.minX + (c + 0.5) * T, 0, BOUNDS.minZ + (r + 0.5) * T));
    }
  const ground = merged(tiles, "Ground", false);

  // ---- everything that stands still: one mesh ----
  const still = [],
    solid = [];
  let into = solid;
  const box = (tile, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => into.push(onTile(new THREE.BoxGeometry(w, h, d), tile).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z));
  // the fence: a post every two units or so, two rails between them
  for (const [[ax, az], [bx, bz]] of layout.runs) {
    const len = Math.hypot(bx - ax, bz - az),
      n = Math.max(1, Math.round(len / 2.2)),
      turn = ax === bx ? Math.PI / 2 : 0;
    for (let i = 0; i <= n; i++) box(ATLAS.bark, 0.32, 1.3, 0.32, ax + ((bx - ax) * i) / n, 0.65, az + ((bz - az) * i) / n);
    for (const y of [0.5, 1]) box(ATLAS.planks, len, 0.18, 0.12, (ax + bx) / 2, y, (az + bz) / 2, 0, turn);
  }
  // the shed: plank walls, a red roof in two slopes, a door
  const { shed, well, scarecrow } = layout;
  into = still;
  box(ATLAS.planks, shed.w, 3.6, shed.d, shed.x, 1.8, shed.z);
  for (const side of [-1, 1]) box(ATLAS.roofRed, shed.w + 0.8, 0.3, shed.d * 0.7, shed.x, 4.45, shed.z + side * shed.d * 0.28, side * 0.55);
  box(ATLAS.plankLight, shed.w, 1.3, 0.3, shed.x, 4, shed.z);
  box(ATLAS.bark, 1.8, 2.5, 0.12, shed.x - 1.8, 1.25, shed.z + shed.d / 2 + 0.05);
  box(ATLAS.stoneDark, 1.5, 1.2, 0.12, shed.x + 1.8, 2, shed.z + shed.d / 2 + 0.05);
  into = solid;
  // the well: a stone ring, two posts and a little roof
  for (const [dx, dz, w, d] of [[0, 1.1, 2.8, 0.6], [0, -1.1, 2.8, 0.6], [1.1, 0, 0.6, 1.6], [-1.1, 0, 0.6, 1.6]]) box(ATLAS.stone, w, 1.2, d, well.x + dx, 0.6, well.z + dz);
  box(ATLAS.stoneDark, 1.6, 0.1, 1.6, well.x, 0.5, well.z);
  for (const side of [-1, 1]) box(ATLAS.bark, 0.25, 2.8, 0.25, well.x + side * 1.2, 1.4, well.z);
  box(ATLAS.bark, 2.4, 0.18, 0.18, well.x, 2.5, well.z);
  for (const side of [-1, 1]) box(ATLAS.roofRed, 3.4, 0.2, 1.4, well.x, 3.15, well.z + side * 0.55, side * 0.5);
  // the scarecrow
  box(ATLAS.bark, 0.25, 2.6, 0.25, scarecrow.x, 1.3, scarecrow.z);
  box(ATLAS.red, 1, 1, 0.5, scarecrow.x, 1.9, scarecrow.z);
  box(ATLAS.red, 2.4, 0.28, 0.3, scarecrow.x, 2.2, scarecrow.z);
  box(ATLAS.plankLight, 0.7, 0.7, 0.55, scarecrow.x, 2.8, scarecrow.z);
  box(ATLAS.planks, 1.3, 0.15, 1, scarecrow.x, 3.2, scarecrow.z);
  box(ATLAS.planks, 0.7, 0.4, 0.6, scarecrow.x, 3.45, scarecrow.z);
  // hay bales
  for (const h of layout.hay) {
    box(ATLAS.plankLight, h.w, 1.2, h.d, h.x, 0.6, h.z);
    for (const dx of [-0.55, 0.55]) box(ATLAS.bark, 0.14, 1.24, h.d + 0.04, h.x + dx, 0.6, h.z);
  }
  merged(still, "Farm");
  merged(solid, "FarmSmall", true, solidMat);
  // flowers in the grass, two crossed planes each
  const petals = [];
  for (const f of layout.flowers) {
    const tile = [ATLAS.flowerWhite, ATLAS.flowerBlue, [8, 11]][f.tint];
    for (const turn of [0, Math.PI / 2]) petals.push(onTile(new THREE.PlaneGeometry(0.9, 0.9).translate(0, 0.45, 0), tile).rotateY(turn).translate(f.x, 0, f.z));
  }
  merged(petals, "Flowers", false);

  // ---- the town's: pines, benches, a lamp post ----
  const pine = kit.pine || { geometry: keep(new THREE.ConeGeometry(2, 6, 8).translate(0, 3, 0)), material: keep(new THREE.MeshLambertMaterial({ color: "#3d7a3a", flatShading: true })) };
  const pines = new THREE.InstancedMesh(pine.geometry, pine.material, layout.pines.length);
  layout.pines.forEach((p, i) => place(pines, i, p.x, 0, p.z, p.rot, p.s));
  pines.castShadow = pines.receiveShadow = true;
  pines.computeBoundingSphere();
  group.add(pines);
  const seatBoxes = layout.benches.map((b) => {
    const bench = kit.bench(b.face);
    bench.position.set(b.x, 0, b.z);
    group.add(bench);
    bench.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(bench);
  });
  group.add(kit.lamp(layout.lamp.x, layout.lamp.z));

  // ---- the beds ----
  // a bed of earth with three furrows
  const soilParts = [new THREE.BoxGeometry(BED, 0.16, BED).translate(0, 0.08, 0), ...[-1, 0, 1].map((r) => new THREE.BoxGeometry(BED - 0.3, 0.08, 0.55).translate(0, 0.18, r * 1.05))];
  const soil = new THREE.InstancedMesh(keep(mergeGeometries(soilParts)), keep(new THREE.MeshLambertMaterial()), PLOTS.length);
  soilParts.forEach((p) => p.dispose());
  PLOTS.forEach((p, i) => {
    place(soil, i, p.x, 0, p.z);
    soil.setColorAt(i, SOIL_DRY);
  });
  soil.receiveShadow = true;
  soil.computeBoundingSphere();
  group.add(soil);

  const cropMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const crops = Object.fromEntries(
    Object.entries(CROP_LOOKS).map(([id, make]) => {
      const mesh = new THREE.InstancedMesh(keep(make()), cropMat, PLOTS.length);
      mesh.name = id;
      mesh.visible = false;
      mesh.receiveShadow = true;
      group.add(mesh);
      return [id, mesh];
    }),
  );
  // a little flag at the corner of your bed
  const flag = new THREE.Group();
  const pole = new THREE.Mesh(keep(new THREE.BoxGeometry(0.1, 1.5, 0.1).translate(0, 0.75, 0)), keep(new THREE.MeshLambertMaterial({ color: "#6b4a2c" })));
  const cloth = new THREE.Mesh(keep(new THREE.BoxGeometry(0.75, 0.45, 0.06).translate(0.42, 1.25, 0)), keep(new THREE.MeshLambertMaterial({ color: "#ffc95a", emissive: "#6a4a10" })));
  flag.add(pole, cloth);
  flag.visible = false;
  group.add(flag);

  let plots = PLOTS.map(() => null);
  let drawn = "",
    checkedAt = -Infinity;
  // places each bed's plants again, only when some bed's look changed
  function draw(now) {
    const looks = plots.map((p) => lookOf(p, stageOf(p, now)));
    const mine = plots.findIndex((p, i) => looks[i] && p.mine);
    const state = JSON.stringify([looks, plots.map((p) => !!p?.watered), mine]);
    if (state === drawn) return;
    drawn = state;
    for (const [id, mesh] of Object.entries(crops)) {
      let n = 0;
      looks.forEach((look, i) => look === id && place(mesh, n++, PLOTS[i].x, SOIL_TOP, PLOTS[i].z));
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (n) mesh.computeBoundingSphere();
    }
    PLOTS.forEach((_, i) => soil.setColorAt(i, looks[i] && plots[i].watered ? SOIL_WET : SOIL_DRY));
    soil.instanceColor.needsUpdate = true;
    flag.visible = mine >= 0;
    if (mine >= 0) flag.position.set(PLOTS[mine].x - BED / 2 + 0.1, 0, PLOTS[mine].z - BED / 2 + 0.1);
  }
  draw(0);

  return {
    group,
    walk: [ground], // what the rain lands on
    flat: true, // the trainers stand at height 0 everywhere
    water: null,
    board: null,
    box: new THREE.Box3(V(BOUNDS.minX, 0, BOUNDS.minZ), V(BOUNDS.maxX, 6, BOUNDS.maxZ)),
    blocked: createBlocker(layout),
    fireflies: new THREE.Box3(V(-20, 0, -12), V(16, 0, 12)),
    seats: layout.seats.map((b) => ({ ...b, y: 0 })), // { x, y, z, face }: two seats each, as main.js's benches
    seatBoxes,
    plots: () => plots,
    // the beds as the room sent them; `now` is the room's clock
    setPlots(list, now) {
      plots = PLOTS.map((_, i) => list?.[i] ?? null);
      checkedAt = now;
      draw(now);
    },
    update(now) {
      if (now - checkedAt < CHECK_MS) return;
      checkedAt = now;
      draw(now);
    },
    dispose() {
      group.removeFromParent();
      group.traverse((o) => o.isInstancedMesh && o.dispose());
      own.forEach((x) => x.dispose?.());
    },
  };
}
