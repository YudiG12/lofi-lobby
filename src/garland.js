// Where the bulbs of a string of lights go when it is hung from post to post: along each row of posts
// (posts at the same z), from one post to the next, a bulb every `step` or so, sagging in a curve
// that is lowest halfway (by `sag`) and back up at the next post. No three.js: tested on its own.
// posts: [{ x, z }]; y: the height it hangs from. Returns [{ x, y, z }], a bulb on every post too.
export function garland(posts, { y, sag = 0.25, step = 0.7 }) {
  const rows = new Map();
  for (const p of posts) {
    const key = p.z.toFixed(2);
    if (!rows.has(key)) rows.set(key, []);
    rows.get(key).push(p);
  }
  const bulbs = [];
  for (const row of rows.values()) {
    row.sort((a, b) => a.x - b.x);
    row.forEach((a, i) => {
      const b = row[i + 1];
      if (!b) return bulbs.push({ x: a.x, y, z: a.z });
      const n = Math.max(1, Math.round(Math.abs(b.x - a.x) / step));
      for (let k = 0; k < n; k++) {
        const t = k / n;
        bulbs.push({ x: a.x + (b.x - a.x) * t, y: y - sag * 4 * t * (1 - t), z: a.z + (b.z - a.z) * t });
      }
    });
  }
  return bulbs;
}
