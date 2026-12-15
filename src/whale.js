// The lake whale, drawn. The room owns the short event and sends the same one to everyone in the scene;
// the path and the timeline come from src/whale-motion.js. Everything here that flies, floats or ripples is
// moved by the graphics card from a couple of numbers a frame: nothing is uploaded again while it plays,
// and nothing is drawn (or worked out) while there is no whale.
import { faceCamera, toView } from "./camera-turn.js";
import * as THREE from "three";
import { HOLE_R, SIZE, iceAt, icePieces, jumpAt, planJump, poseAt, whalePhase } from "./whale-motion.js";

const POSES = 4; // side by side in the sheet
const RIPPLE = 15; // the water's rings: the side of the square they are drawn on
const ICE = new THREE.Color().setRGB(0.42, 0.53, 0.65); // the frozen pond's color, in the water's shader
const THICK = 0.4; // of the ice
const UP = 0.03; // how far over the water the flat pieces lie, so they don't fight it for the pixel

// forceSinglePass, on everything see-through here: three.js otherwise draws what is see-through and two-sided
// twice, looking its shader up again both times, on every frame.

// ---- Ice ----

/** The plates of one hole, cut out of the same pieces as its cracks and its rim: one mesh, one draw. */
function plateGeometry(pieces) {
  const pos = [],
    nor = [],
    col = [],
    home = [],
    rand = [];
  const put = (p, n, c, h, r) => (pos.push(...p), nor.push(...n), col.push(c, c, c), home.push(...h), rand.push(...r));
  pieces.plates.forEach((plate, k) => {
    let pts = plate.map(([x, z]) => [x * HOLE_R, z * HOLE_R]);
    const area = pts.reduce((s, [x, z], i) => s + x * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * z, 0);
    if (area > 0) pts = pts.reverse(); // so the top faces up
    const h = [0, 1].map((i) => pts.reduce((s, p) => s + p[i], 0) / pts.length);
    const r = [0.31, 0.57, 0.83].map((f) => (Math.sin((k + 1) * f * 97.13) * 43758.5453) % 1).map((v) => Math.abs(v));
    const at = (i, y) => [pts[i % pts.length][0] - h[0], y, pts[i % pts.length][1] - h[1]];
    const shade = 1.02 + r[0] * 0.28; // each a little lighter or darker
    for (let i = 0; i < pts.length; i++) for (const p of [[0, 0, 0], at(i, 0), at(i + 1, 0)]) put(p, [0, 1, 0], shade, h, r);
    for (let i = 0; i < pts.length; i++) {
      const a = at(i, 0),
        b = at(i + 1, 0);
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      const n = [-(b[2] - a[2]) / len, 0, (b[0] - a[0]) / len].map((v) => -v); // outward
      for (const p of [a, at(i, -THICK), b, b, at(i, -THICK), at(i + 1, -THICK)]) put(p, n, 0.8, h, r);
    }
  });
  const g = new THREE.BufferGeometry();
  for (const [name, list, n] of [["position", pos, 3], ["normal", nor, 3], ["color", col, 3], ["aHome", home, 2], ["aRand", rand, 3]])
    g.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  return g;
}

/** Flat strips along the cracks. aReach: how far out (hole radii); aRim: the hole's own edge, seen once it opens. */
function crackGeometry(pieces) {
  const pos = [],
    reach = [],
    rim = [];
  const strip = ([a, b], width, isRim) => {
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * width,
      nz = (dx / len) * width;
    const ra = Math.hypot(...a),
      rb = Math.hypot(...b);
    const corners = [[a, -1, ra], [a, 1, ra], [b, 1, rb], [b, -1, rb]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const [p, s, r] = corners[i];
      pos.push((p[0] + nx * s) * HOLE_R, 0, (p[1] + nz * s) * HOLE_R);
      reach.push(r);
      rim.push(isRim ? 1 : 0);
    }
  };
  pieces.edges.forEach((e) => strip(e, 0.016, false));
  pieces.rays.forEach((e) => strip(e, 0.013, false));
  pieces.rim.forEach((p, i) => strip([p, pieces.rim[(i + 1) % pieces.rim.length]], 0.04, true));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute("aReach", new THREE.Float32BufferAttribute(reach, 1));
  g.setAttribute("aRim", new THREE.Float32BufferAttribute(rim, 1));
  return g;
}

/** The open water in the hole. */
function holeGeometry(pieces) {
  const pos = [];
  pieces.rim.forEach((p, i) => {
    const q = pieces.rim[(i + 1) % pieces.rim.length];
    pos.push(0, 0, 0, q[0] * HOLE_R, 0, q[1] * HOLE_R, p[0] * HOLE_R, 0, p[1] * HOLE_R);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

// The plates: lifted a little by each knock, thrown up when the ice breaks, falling back flat on the water
// to bob in the hole, and drawn together again as it freezes over.
const PLATE_GLSL = `attribute vec2 aHome; attribute vec3 aRand;
uniform float uSince, uBump, uHeal;
varying float vLoose; // 1 loose; on whole ice, only as much as a knock lifts it there
vec3 plateMove; mat3 plateTurn; float plateScale;
void movePlate() {
  float d = clamp(length(aHome) / ${HOLE_R.toFixed(1)}, 0.0, 1.0);
  vec2 away = normalize(aHome + vec2(0.001, 0.0));
  float t = max(uSince, 0.0), broken = step(0.0, uSince) * (1.0 - uHeal);
  float up = mix(13.0, 7.0, d) * (0.75 + 0.5 * aRand.x);
  float flight = up / 11.0, f = min(t / flight, 1.0), air = f * flight, rest = max(t - flight, 0.0);
  float y = up * air - 11.0 * air * air;
  y -= 0.3 * exp(-3.0 * rest) * sin(min(rest * 7.0, 3.1416)) * step(0.001, rest); // a dip as it lands
  y += sin(rest * 2.1 + aRand.y * 6.28) * 0.05 * min(rest, 1.0);
  vec2 drift = away * sin(f * 3.1416) * (0.6 + aRand.z) + vec2(sin(rest * 0.6 + aRand.y * 9.0), cos(rest * 0.5 + aRand.x * 9.0)) * 0.16 * min(rest, 1.0);
  float angle = f < 1.0 ? f * 6.2832 * (aRand.z < 0.5 ? 1.0 : 2.0) : sin(rest * 1.7 + aRand.x * 6.28) * 0.1 * min(rest, 1.0);
  angle *= broken; y *= broken; drift *= broken;
  plateScale = mix(1.0, 0.62 + 0.2 * aRand.y, smoothstep(0.0, 0.5, f) * broken);
  y += uBump * (1.0 - d) * 0.7;
  vLoose = uSince >= 0.0 ? 1.0 : smoothstep(0.0, 0.6, uBump * (1.0 - d));
  plateMove = vec3(aHome.x + drift.x, y, aHome.y + drift.y);
  vec3 ax = vec3(away.y, 0.0, -away.x); // tumbles outward
  float c = cos(angle), s = sin(angle), k = 1.0 - c;
  plateTurn = mat3(c + ax.x * ax.x * k, ax.z * s, ax.x * ax.z * k, -ax.z * s, c, ax.x * s, ax.x * ax.z * k, -ax.x * s, c + ax.z * ax.z * k);
}`;

function createHole(pieces, shared, holeMaterial) {
  const u = { uSince: { value: -1 }, uBump: { value: 0 }, uHeal: { value: 0 }, uReach: { value: 0 } };
  const plateMat = new THREE.MeshLambertMaterial({ color: ICE, emissive: "#3f6d94", emissiveIntensity: 0.35, vertexColors: true, transparent: true, side: THREE.DoubleSide, forceSinglePass: true });
  plateMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSince: u.uSince, uBump: u.uBump, uHeal: u.uHeal });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + PLATE_GLSL)
      .replace("#include <beginnormal_vertex>", "movePlate();\nvec3 objectNormal = plateTurn * normal;")
      .replace("#include <begin_vertex>", "vec3 transformed = plateTurn * (position * plateScale) + plateMove;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vLoose;")
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vLoose < 0.02) discard;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.a *= vLoose;");
  };
  const crackMat = new THREE.MeshLambertMaterial({ color: "#eaf6ff", emissive: "#9fc4e0", emissiveIntensity: 0.12, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  crackMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uSince: u.uSince, uReach: u.uReach });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aReach, aRim; varying float vReach, vRim;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvReach = aReach; vRim = aRim;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uSince, uReach; varying float vReach, vRim;")
      // the cracks inside go with the ice they were on; the rim shows once it is open
      .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif (vRim > 0.5 ? uSince < 0.0 : (vReach > uReach || (uSince >= 0.0 && vReach < 0.82))) discard;");
  };
  const water = new THREE.Mesh(shared.hole, holeMaterial);
  const cracks = new THREE.Mesh(shared.cracks, crackMat);
  const plates = new THREE.Mesh(shared.plates, plateMat);
  water.position.y = UP;
  cracks.position.y = UP * 2;
  plates.position.y = UP * 2;
  water.renderOrder = 3;
  cracks.renderOrder = 4;
  plates.renderOrder = 5;
  plates.frustumCulled = false; // they fly out of the box they were built in
  const group = new THREE.Group();
  group.add(water, cracks, plates);
  group.visible = false;
  return {
    group,
    update(ice, at, y) {
      group.visible = !!ice && (ice.reach > 0 || ice.since >= 0);
      if (!group.visible) return;
      group.position.set(at.x, y, at.z);
      u.uSince.value = ice.since;
      u.uBump.value = ice.bump;
      u.uHeal.value = ice.heal;
      u.uReach.value = ice.reach;
      const broken = ice.since >= 0;
      const fade = 1 - THREE.MathUtils.smoothstep(ice.heal, 0.8, 1);
      water.visible = broken;
      water.material.opacity = 0.96 * (1 - THREE.MathUtils.smoothstep(ice.heal, 0.55, 0.95));
      cracks.material.opacity = fade;
      plates.visible = broken || ice.bump > 0.01;
      plates.material.opacity = fade;
      plates.material.emissiveIntensity = broken ? 0.22 * (1 - ice.heal) : 0; // catches the light as it flies; like the rest of the ice when whole
    },
    dispose: () => [plateMat, crackMat, holeMaterial].forEach((m) => m.dispose()),
  };
}

// ---- Water ----

// Drops and chips: thrown from `origin`, pulled down, gone when they reach the water.
function createSpray(count, color) {
  const g = new THREE.BufferGeometry();
  const vel = new Float32Array(count * 3),
    rand = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = i * 2.399963, // the golden angle: evenly spread
      r = (i % 11) / 11;
    const out = 0.8 + r * 3.4;
    vel.set([Math.cos(a) * out, 12.5 - out * 1.7 + ((i * 7) % 5) * 0.7, Math.sin(a) * out], i * 3);
    rand[i] = ((i * 37) % 17) / 17;
  }
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute("aVel", new THREE.BufferAttribute(vel, 3));
  g.setAttribute("aRand", new THREE.BufferAttribute(rand, 1));
  const uniforms = { uT: { value: 0 }, uPower: { value: 1 }, uScale: { value: 300 }, uColor: { value: new THREE.Color(color) } };
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `attribute vec3 aVel; attribute float aRand; uniform float uT, uPower, uScale; varying float vA;
      void main() {
        float t = max(uT - aRand * 0.12, 0.0);
        vec3 p = aVel * uPower * t;
        p.y -= 9.5 * t * t;
        vA = p.y < -0.05 || t <= 0.0 ? 0.0 : 1.0 - smoothstep(0.9, 1.5, t);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = vA <= 0.0 ? 0.0 : max(2.0, (0.14 + 0.16 * aRand) * uScale / -mv.z);
      }`,
    fragmentShader: `uniform vec3 uColor; varying float vA;
      void main() { if (vA <= 0.01) discard; gl_FragColor = vec4(uColor, vA); }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 11;
  points.visible = false;
  return { points, uniforms, dispose: () => (g.dispose(), points.material.dispose()) };
}

// Rings of foam spreading from where it left or fell, all in one square; pulses of them while it comes up.
function createRipples() {
  const uniforms = { uT: { value: -1 }, uRise: { value: 0 }, uMax: { value: 1 }, uBig: { value: 1 } };
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(RIPPLE, RIPPLE).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform float uT, uRise, uMax, uBig; varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float ring(float d, float r, float w) { return smoothstep(w, 0.0, abs(d - r)); }
        void main() {
          vec2 cell = floor((vUv * 2.0 - 1.0) * 48.0); // the trainers' own pixel size
          vec2 p = (cell + 0.5) / 48.0;
          float d = length(p);
          if (d > min(uMax, 0.98)) discard;
          float a = 0.0;
          if (uT < 0.0) { // coming up: small rings, closer and closer together
            for (int i = 0; i < 2; i++) {
              float k = fract(-uT * -1.1 + float(i) * 0.5);
              a += ring(d, 0.08 + k * 0.3, 0.035) * (1.0 - k) * 0.5;
            }
            a *= uRise;
          } else {
            for (int i = 0; i < 3; i++) {
              float t = uT - float(i) * 0.28, life = 1.9 + 0.3 * float(i);
              if (t < 0.0 || t > life) continue;
              float k = t / life;
              a += ring(d, 0.1 + (1.0 - (1.0 - k) * (1.0 - k)) * 0.8 * uBig, 0.06 - 0.03 * k) * (1.0 - k) * (0.95 - 0.2 * float(i));
            }
            // the boiling patch it leaves, breaking up into specks
            float foam = smoothstep(0.34 * uBig, 0.0, d) * (1.0 - smoothstep(0.2, 1.5, uT));
            a += step(1.0 - foam, hash(cell + floor(uT * 8.0))) * 0.75;
          }
          if (a < 0.03) discard;
          gl_FragColor = vec4(0.85, 0.94, 1.0, min(a, 0.9));
        }`,
    }),
  );
  mesh.renderOrder = 7;
  mesh.visible = false;
  return { mesh, uniforms, dispose: () => (mesh.geometry.dispose(), mesh.material.dispose()) };
}

// ---- The whale ----

/**
 * @param {THREE.Scene} scene
 * @param {object} o
 * @param {THREE.WebGLRenderer} o.renderer
 * @param {THREE.Camera} o.camera
 * @param {(x: number, z: number) => number | null} o.waterY
 * @param {(x: number, z: number) => boolean} o.isWater open water, the same for every player
 * @param {() => THREE.Material} o.openWater the pond's water, never frozen (a new material each time)
 */
export function createWhale(scene, { renderer, camera, waterY, isWater, openWater }) {
  const root = new THREE.Group();
  root.visible = false; // in the scene only while there is an event

  const map = new THREE.Texture();
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.generateMipmaps = false;
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.x = 1 / POSES;
  const shade = map.clone(); // the same image on the graphics card, always the second pose
  shade.offset.x = 1 / POSES;
  let ready = false;
  const image = new Image();
  image.onload = () => {
    map.image = image; // shared by both
    map.needsUpdate = shade.needsUpdate = true;
    renderer.initTexture(map);
    ready = true;
  };
  image.onerror = () => console.warn("whale: the pose sheet didn't load; the encounter won't be drawn");
  image.src = "/assets/whale-poses.png";

  const bend = { value: 0 };
  // the picture's own colors, day and night: lit by the scene it went dark at night
  const bodyMat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide });
  bodyMat.onBeforeCompile = (shader) => {
    shader.uniforms.uBend = bend;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uBend;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
float tail = max(0.0, position.x / ${SIZE.w.toFixed(1)} + 0.08), head = max(0.0, -position.x / ${SIZE.w.toFixed(1)} - 0.12);
transformed.y += uBend * (tail * tail * 3.2 - head * head * 1.6);`,
      );
  };
  const body = new THREE.Mesh(new THREE.PlaneGeometry(SIZE.w, SIZE.h, 12, 1), bodyMat);
  const shadeMat = new THREE.MeshBasicMaterial({ map: shade, color: "#04101f", transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide, forceSinglePass: true });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(SIZE.w, SIZE.h * 0.8).rotateX(-Math.PI / 2), shadeMat);
  shadow.renderOrder = 3.5; // over the open water in a hole, under the cracks and the plates

  const pieces = icePieces();
  const shared = { plates: plateGeometry(pieces), cracks: crackGeometry(pieces), hole: holeGeometry(pieces) };
  const holes = [createHole(pieces, shared, openWater()), createHole(pieces, shared, openWater())]; // out and back in
  holes[1].group.rotation.y = 2.1; // so the second isn't the first one again
  const sprays = [createSpray(120, "#dff1ff"), createSpray(160, "#dff1ff")];
  const ripples = [createRipples(), createRipples()];
  root.add(body, shadow, ...holes.map((h) => h.group), ...sprays.map((s) => s.points), ...ripples.map((r) => r.mesh));

  let event = null; // the room's message, with its scene, plan and water height

  function drawWater(i, at, y, since, frozen, phase) {
    const { mesh, uniforms } = ripples[i];
    const rising = i === 0 && since < 0;
    mesh.visible = since >= 0 ? since < 2.8 : rising && !frozen; // no rings over whole ice
    if (mesh.visible) {
      mesh.position.set(at.x, y + UP * 1.5, at.z);
      uniforms.uT.value = since;
      uniforms.uRise.value = THREE.MathUtils.smoothstep(phase.wait, 0.35, 1);
      uniforms.uMax.value = frozen ? (HOLE_R * 0.84 * 2) / RIPPLE : 1; // in the ice, only inside the hole
      uniforms.uBig.value = frozen ? 0.5 : i ? 1 : 0.8;
    }
    const spray = sprays[i];
    spray.points.visible = since >= 0 && since < 1.7;
    if (!spray.points.visible) return;
    spray.points.position.set(at.x, y, at.z);
    spray.uniforms.uT.value = since;
    spray.uniforms.uPower.value = i ? 1 : 0.85;
    spray.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }

  return {
    /** @param {object | null} value the room's event @param {string} [sceneId] the scene it is in */
    set(value, sceneId) {
      const next = whalePhase(value, value?.at) ? { ...value, scene: sceneId, plan: null, y: null, warm: false } : null;
      event = next;
      root.visible = false;
      if (!event) return void scene.remove(root);
      scene.add(root);
      // Built while it is still on its way, and not drawn until then: drawing with a shader that isn't
      // ready stops the game until it is. (Each time: the scene's lights change what has to be built.)
      const warm = () => (next.warm = true);
      renderer.compileAsync(root, camera, scene).then(warm, warm);
    },
    /** @param {number} now the room's clock @param {string} sceneId where you are @param {number} iceAmount 0 water .. 1 frozen */
    update(now, sceneId, iceAmount) {
      if (!event) return;
      const phase = whalePhase(event, now);
      if (!phase) {
        // over (or the clock was set back before it: wait)
        root.visible = false;
        if (now >= event.until) (event = null), scene.remove(root);
        return;
      }
      if (!ready || !event.warm || sceneId !== event.scene) return void (root.visible = false);
      event.y ??= waterY(event.a.x, event.a.z);
      if (event.y === null) return void (root.visible = false); // the scene isn't loaded yet
      event.plan ??= planJump(event, isWater);
      root.visible = true;
      const { plan, y } = event;
      const { a, b, dx, dz, leap } = plan;
      const frozen = iceAmount > 0.5;
      const right = dx >= 0;

      holes[0].update(frozen ? iceAt(phase, true) : null, a, y);
      holes[1].update(frozen && leap > HOLE_R * 1.2 ? iceAt(phase, false) : null, b, y); // a short hop falls back in the same hole
      drawWater(0, a, y, phase.sinceExit, frozen, phase);
      drawWater(1, b, y, phase.sinceLand, frozen, phase);

      // under the water: it circles in, waits below, follows the jump, and swims off
      let sx, sz, dark, grow, heading;
      if (phase.sinceExit < 0) {
        const p = phase.wait,
          swim = 1 - (1 - Math.min(1, p / 0.75)) ** 2,
          back = (1 - swim) * 5.5,
          turn = (1 - swim) * 1.9;
        sx = a.x - (dx * Math.cos(turn) - dz * Math.sin(turn)) * back;
        sz = a.z - (dz * Math.cos(turn) + dx * Math.sin(turn)) * back;
        dark = 0.12 + 0.48 * p;
        grow = 0.55 + 0.4 * p;
        heading = turn * 0.6;
      } else {
        const along = phase.air === null ? 1 : jumpAt(phase.air, leap).along;
        const off = phase.air === null ? Math.max(0, phase.sinceLand) : 0;
        sx = a.x + (b.x - a.x) * along + dx * off * 0.9;
        sz = a.z + (b.z - a.z) * along + dz * off * 0.9;
        const high = phase.air === null ? 0 : Math.max(0, jumpAt(phase.air, leap).y);
        dark = phase.air === null ? 0.5 * Math.max(0, 1 - off / 2) : 0.5 - high * 0.06;
        grow = 0.95 - high * 0.07 - off * 0.12;
        heading = 0;
      }
      shadow.visible = dark > 0.01;
      shadow.position.set(sx, y + UP, sz);
      shadow.scale.set(right ? -grow : grow, 1, grow);
      shadow.rotation.y = heading * (right ? -1 : 1);
      shadeMat.opacity = frozen ? dark * 0.8 : dark;

      body.visible = phase.air !== null;
      if (!body.visible) return;
      const j = jumpAt(phase.air, leap);
      body.position.set(a.x + (b.x - a.x) * j.along, y + j.y, a.z + (b.z - a.z) * j.along);
      // drawn nose to the left: flipped when it jumps right, nose up on the way out, down on the way in
      const seenRight = toView(dx, dz)[0] > 0 || (toView(dx, dz)[0] === 0 && right); // toward the camera: as in the world
      body.scale.x = seenRight ? -1 : 1;
      const tilt = j.tilt + 0.12;
      faceCamera(body, camera, seenRight ? tilt : -tilt);
      map.offset.x = poseAt(phase.air) / POSES;
      bend.value = Math.sin(phase.air * Math.PI * 3.2) * 0.8;
    },
    dispose() {
      scene.remove(root);
      [body.geometry, shadow.geometry, ...Object.values(shared), bodyMat, shadeMat, map, shade].forEach((x) => x.dispose());
      [...holes, ...sprays, ...ripples].forEach((x) => x.dispose());
    },
  };
}
