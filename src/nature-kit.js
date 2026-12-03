// Pieces drawn from the town's own atlas, shared by the Lago (src/lake.js) and the town's edge
// (src/town-edge.js): a tile's UV rectangle, geometries squeezed onto a tile, and the few things
// the model doesn't have (round trees, rocks, wooden posts and rails), in its palette and pixel size.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ATLAS } from "./lake-layout.js";

// the UV rectangle of an atlas tile (16 px every 18 px from (3, 3), image flipped like three does)
export function tileRect([col, row], wide = 1) {
  const x0 = 3 + col * 18,
    y0 = 3 + row * 18,
    w = 16 * wide + 2 * (wide - 1);
  const e = 0.02; // a hair inside, so a neighbouring tile never bleeds in
  return { u0: (x0 + e) / 256, u1: (x0 + w - e) / 256, v0: 1 - (y0 + 16 - e) / 256, v1: 1 - (y0 + e) / 256 };
}
// squeeze a geometry's own 0..1 UVs into one tile
// (top: how much of the tile, from its top edge — the pine-needle tiles fray into holes at the bottom)
export function onTile(geo, tile, wide, top = 1) {
  const r = tileRect(tile, wide);
  r.v0 = r.v1 - (r.v1 - r.v0) * top;
  const uv = geo.attributes.uv;
  // (polyhedra fix their seam with u past 1: clamp, so nothing reaches into the next tile)
  const k = (t) => Math.min(1, Math.max(0, t));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, r.u0 + k(uv.getX(i)) * (r.u1 - r.u0), r.v0 + k(uv.getY(i)) * (r.v1 - r.v0));
  return geo;
}

// a rock: the town's stone tile on a squashed twelve-sided stone (36 triangles), its foot at y 0
export const rockGeometry = () => onTile(new THREE.DodecahedronGeometry(0.9, 0).scale(1, 0.65, 1).translate(0, 0.2, 0), ATLAS.stone);

// a round tree: a bark trunk and a crown of four leafy lumps (~100 triangles), its foot at the origin
export function roundTreeGeometries() {
  const crown = mergeGeometries([
    onTile(new THREE.IcosahedronGeometry(2.2, 0).translate(0, 4.6, 0), [7, 13], 1, 0.5),
    onTile(new THREE.IcosahedronGeometry(1.7, 0).translate(1.3, 3.8, 0.4), [8, 13], 1, 0.5),
    onTile(new THREE.IcosahedronGeometry(1.6, 0).translate(-1.2, 3.9, -0.3), [8, 13], 1, 0.5),
    onTile(new THREE.IcosahedronGeometry(1.4, 0).translate(0.2, 5.9, -0.2), [7, 13], 1, 0.5),
  ]);
  const trunk = onTile(new THREE.CylinderGeometry(0.35, 0.5, 3.4, 6).translate(0, 1.7, 0), ATLAS.bark);
  return { crown, trunk };
}

// a bush: two of the round tree's leafy lumps, low on the ground (40 triangles)
export const bushGeometry = () =>
  mergeGeometries([
    onTile(new THREE.IcosahedronGeometry(1, 0).scale(1.2, 0.8, 1).translate(0, 0.6, 0), [7, 13], 1, 0.5),
    onTile(new THREE.IcosahedronGeometry(0.75, 0).translate(0.8, 0.5, 0.3), [8, 13], 1, 0.5),
  ]);

// One tile of the atlas on its own (its UV rectangle: { u0, u1, v0, v1 }), repeating, so it can cover
// any shape on the town's grid of tiles: the land around the town, the creeks' banks (plain green
// while the atlas isn't here: paintTile draws it again once it is)
export function tileTexture(atlas, rect) {
  const t = new THREE.CanvasTexture(document.createElement("canvas"));
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.NearestFilter; // the town's pixels
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  paintTile(t, atlas, rect);
  return t;
}
export function paintTile(t, atlas, { u0, u1, v0, v1 }) {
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

// a box of wooden planks (the pier's tile) without its bottom face (nothing here is ever seen from
// below): 10 triangles
export function plankBox(w, h, d, tile = ATLAS.planks) {
  const g = onTile(new THREE.BoxGeometry(w, h, d), tile);
  // the box's faces, 2 triangles each: +x, -x, +y, -y, +z, -z; drop -y
  const index = [...g.index.array];
  index.splice(18, 6);
  g.setIndex(index);
  g.clearGroups();
  return g;
}
