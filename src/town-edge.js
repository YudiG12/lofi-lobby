// The town's edge (where everything goes: src/town-edge-layout.js), drawn from the town's atlas: the
// fence's posts and rails in its planks and bark, rocks in its stone, round trees and bushes (the
// Lago's, src/nature-kit.js) and the town's own pine. Only seen: none of it joins the town's meshes
// (what stops a trainer is WALK, src/town-pond.js).
// Cheap to draw: it is cut in squares CHUNK wide, each one mesh per material (3 draw calls at most),
// so the camera, and the sun's shadow map, skip the squares they can't see, as with the town.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ATLAS } from "./lake-layout.js";
import { plankBox, rockGeometry, roundTreeGeometries, bushGeometry } from "./nature-kit.js";

const CHUNK = 50;
const POST_H = 1.35;
const RAILS = [0.55, 1.05]; // the rails' heights

// layout: edgeLayout(); y: the ground's height; atlas: the town's texture; pine: { geometry, material }
// (the town's pine, its foot at the origin) or null
export function createTownEdge({ layout, y, atlas, pine }) {
  const group = new THREE.Group();
  group.name = "TownEdge";
  const atlasMat = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.5, side: THREE.DoubleSide });
  const flatMat = new THREE.MeshLambertMaterial({ map: atlas, flatShading: true });

  // every piece, in the world, by square and material
  const chunks = new Map();
  const put = (geo, mat, x, z) => {
    const key = `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, new Map());
    const byMat = chunks.get(key);
    if (!byMat.has(mat)) byMat.set(mat, []);
    // all of them unindexed, so they merge whatever they were made as
    byMat.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
    if (geo.index) geo.dispose();
  };
  for (const p of layout.posts) put(plankBox(0.34, POST_H, 0.34, ATLAS.bark).translate(p.x, y + POST_H / 2, p.z), atlasMat, p.x, p.z);
  for (const r of layout.rails) {
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0);
    const along = Math.abs(r.x1 - r.x0) > Math.abs(r.z1 - r.z0);
    const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2;
    for (const h of RAILS) put(plankBox(along ? len : 0.2, 0.18, along ? 0.2 : len).translate(x, y + h, z), atlasMat, x, z);
  }
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    UP = new THREE.Vector3(0, 1, 0),
    v = new THREE.Vector3(),
    s3 = new THREE.Vector3();
  const each = (geo, mat, list) => {
    for (const o of list) put(geo.clone().applyMatrix4(m4.compose(v.set(o.x, y, o.z), q.setFromAxisAngle(UP, o.rot), s3.setScalar(o.s))), mat, o.x, o.z);
    geo.dispose();
  };
  each(rockGeometry(), flatMat, layout.rocks);
  each(bushGeometry(), flatMat, layout.bushes);
  const round = roundTreeGeometries();
  each(round.trunk, atlasMat, layout.roundTrees);
  each(round.crown, flatMat, layout.roundTrees);
  if (pine) each(pine.geometry, pine.material, layout.pines);

  const drawn = [];
  for (const byMat of chunks.values())
    for (const [mat, geos] of byMat) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), mat);
      geos.forEach((g) => g.dispose());
      mesh.name = "TownEdge";
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      drawn.push(mesh);
    }

  return {
    group,
    drawn, // for the town's Christmas snow and rain shine
    dispose() {
      group.removeFromParent();
      for (const m of drawn) m.geometry.dispose();
      atlasMat.dispose();
      flatMat.dispose();
    },
  };
}
