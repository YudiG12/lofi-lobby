// A pixel-art billboard from a sheet drawn in code: `frames` pictures side by side, w x h logical
// pixels each (drawn facing left; mirrored to face right). draw(put, f) paints frame f with
// put(x, y, colour). Used by the Lago's animals (src/tuiuiu.js, src/turtle.js).
import * as THREE from "three";

export function createPixelSprite({ w, h, frames, draw, width, height, name }) {
  const P = 2;
  const cv = Object.assign(document.createElement("canvas"), { width: w * P * frames, height: h * P });
  const c = cv.getContext("2d");
  for (let f = 0; f < frames; f++)
    draw((x, y, col) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return;
      c.fillStyle = col;
      c.fillRect((f * w + x) * P, y * P, P, P);
    }, f);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / frames, 1);
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); // the feet at the origin
  const material = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ map: tex, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking });
  mesh.castShadow = true;
  mesh.scale.set(width, height, 1);
  return {
    mesh,
    // facing: -1 left (as drawn), 1 right
    setFrame(f, facing) {
      tex.repeat.x = -facing / frames;
      tex.offset.x = (facing < 0 ? f : f + 1) / frames;
    },
    dispose() {
      geo.dispose(), material.dispose(), mesh.customDepthMaterial.dispose(), tex.dispose();
    },
  };
}

// Pixels from a grid (rows of colours or null), with a dark outline around the cells `edged` says.
export function paintWithOutline(grid, put, edged, outline = "#1b1b24") {
  const h = grid.length,
    w = grid[0].length;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (grid[y][x]) put(x, y, grid[y][x]);
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => edged(grid[y + b]?.[x + a]))) put(x, y, outline);
    }
}
