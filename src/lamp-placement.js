// Pure lamp-post placement helpers (zero Three.js / DOM dependencies).
// Keeps road and pond lamp pairs clear of houses, roof eaves, mailboxes, and other posts.

/**
 * Search for a mirrored pair `(centerX - off, z)` and `(centerX + off, z)` along `z`.
 * Slides outward from `z0` up to `maxSlide` and pulls `off` inward from `offMax` to `offMin`.
 * @returns {{ left: [number, number], right: [number, number] } | null}
 */
export function findPairPlacement({
  z0,
  centerX = 0,
  offMax,
  offMin,
  isOpen,
  hasSecond = true,
  maxSlide = 16,
  zStep = 0.5,
  offStep = 0.25,
}) {
  for (let d = 0; d <= maxSlide; d += zStep) {
    const zs = d === 0 ? [z0] : [z0 + d, z0 - d];
    for (const z of zs) {
      for (let off = offMax; off >= offMin; off -= offStep) {
        const lx = centerX - off;
        const rx = centerX + off;
        if (isOpen(lx, z) && (!hasSecond || isOpen(rx, z))) {
          return { left: [lx, z], right: [rx, z] };
        }
      }
    }
  }
  return null;
}

/**
 * Place one post along a roadside edge (`sideSign`: -1 left, +1 right) when strict symmetry
 * cannot clear asymmetric buildings or props on the opposite side.
 * @returns {[number, number] | null}
 */
export function findSingleRoadPlacement({
  sideSign,
  z0,
  centerX = 0,
  offMax,
  offMin,
  isOpen,
  placed = [],
  minGap = 4,
  maxSlide = 16,
  zStep = 0.5,
  offStep = 0.25,
}) {
  for (let d = 0; d <= maxSlide; d += zStep) {
    const zs = d === 0 ? [z0] : [z0 + d, z0 - d];
    for (const z of zs) {
      for (let off = offMax; off >= offMin; off -= offStep) {
        const x = centerX + sideSign * off;
        if (
          isOpen(x, z) &&
          placed.every(([ox, oz]) => Math.hypot(ox - x, oz - z) > minGap)
        ) {
          return [x, z];
        }
      }
    }
  }
  return null;
}

/**
 * Fallback spiral search to move a post to the nearest open spot clear of existing posts.
 * @returns {[number, number] | null}
 */
export function findSpiralPlacement({
  x0,
  z0,
  isOpen,
  placed = [],
  minGap = 4,
  maxRadius = 20,
  radiusStep = 0.75,
  angles = 16,
}) {
  for (let r = 0; r <= maxRadius; r += radiusStep) {
    const count = r === 0 ? 1 : angles;
    for (let a = 0; a < count; a++) {
      const ang = (a / angles) * Math.PI * 2;
      const x = x0 + Math.cos(ang) * r;
      const z = z0 + Math.sin(ang) * r;
      if (
        isOpen(x, z) &&
        placed.every(([ox, oz]) => Math.hypot(ox - x, oz - z) > minGap)
      ) {
        return [x, z];
      }
    }
  }
  return null;
}
