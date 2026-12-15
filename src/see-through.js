// A hole around your trainer (yours only) in what stands in front (ADR 027).
import * as THREE from "three";

const RADIUS = 2.6; // world units
const MIDDLE = 2.2; // circle center over the feet: the middle of the trainer's drawing
const INNER = "0.7"; // of the circle: covers the trainer's drawing, cap to feet
const FRONT = 0.4;
const OVER_FEET = 0.3;

const uniforms = {
  uSeeCenter: { value: new THREE.Vector2() }, // drawing-buffer pixels
  uSeeRadius: { value: 1 },
  uSeeZ: { value: 0 },
  uSeeDir: { value: new THREE.Vector2(0, 1) }, // on the ground, toward the camera
  uSeeFloor: { value: 0 },
  uSeeOn: { value: 0 },
};

const VERTEX_HEAD = "varying vec3 vSeeWorld;";
const VERTEX_BODY = `
{
  vec4 seeWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    seeWorld = instanceMatrix * seeWorld;
  #endif
  vSeeWorld = (modelMatrix * seeWorld).xyz;
}`;
const FRAGMENT_HEAD = `
varying vec3 vSeeWorld;
uniform vec2 uSeeCenter, uSeeDir;
uniform float uSeeRadius, uSeeZ, uSeeFloor, uSeeOn;`;
// See-through: 100% over your whole trainer (INNER of the radius), then down evenly to 60% at the edge.
// Done by keeping some of the screen pixels (interleaved gradient noise, no blending needed).
const FRAGMENT_BODY = `
if (uSeeOn > 0.5 && dot(vSeeWorld.xz, uSeeDir) > uSeeZ && vSeeWorld.y > uSeeFloor) {
  float seeD = distance(gl_FragCoord.xy, uSeeCenter);
  float seeKeep = 0.4 * clamp((seeD / uSeeRadius - ${INNER}) / (1.0 - ${INNER}), 0.0, 1.0);
  float seeNoise = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
  if (seeD < uSeeRadius && seeNoise >= seeKeep) discard;
}`;

// Off (the graphics setting), the shaders are built without the circle at all: its `discard` alone
// would keep costing on the GPU, even with the circle hidden.
let enabled = true;
const patched = new WeakSet();
const patchedRefs = new Set(); // WeakRefs: a material thrown away (the lake's, on dispose) is not kept alive
function patch(m) {
  if (patched.has(m) || m.userData.noSeeThrough || m.transparent) return;
  if (!(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshBasicMaterial || m.isMeshToonMaterial)) return;
  patched.add(m);
  patchedRefs.add(new WeakRef(m));
  const before = Object.hasOwn(m, "onBeforeCompile") ? m.onBeforeCompile : null;
  const beforeKey = before ? before.toString() : "";
  m.onBeforeCompile = (shader, renderer) => {
    before?.(shader, renderer);
    if (!enabled) return;
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <project_vertex>", `#include <project_vertex>\n${VERTEX_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${FRAGMENT_BODY}`);
  };
  m.customProgramCacheKey = () => `see-through:${enabled ? 1 : 0}|${beforeKey}`;
  m.needsUpdate = true;
}

/** Signs, lamp posts, mailboxes: thin enough that the circle never cuts them. Call before seeThrough. */
export function keepSolid(root) {
  root.traverse((o) => o.isMesh && [o.material].flat().forEach((m) => (m.userData.noSeeThrough = true)));
}

export function seeThrough(root) {
  root.traverse((o) => {
    if (!o.isMesh || o.isSprite) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) patch(m);
  });
}

// Turn the circle on or off: every patched material is built again, once.
export function setSeeThrough(on) {
  if (enabled === !!on) return;
  enabled = !!on;
  uniforms.uSeeOn.value = 0;
  for (const ref of patchedRefs) {
    const m = ref.deref();
    if (m) m.needsUpdate = true;
    else patchedRefs.delete(ref);
  }
}

const _mid = new THREE.Vector3();
const _edge = new THREE.Vector3();
const _right = new THREE.Vector3();
const _size = new THREE.Vector2();
export function updateSeeThrough(camera, renderer, feet, on = true) {
  uniforms.uSeeOn.value = on ? 1 : 0;
  if (!on) return;
  renderer.getDrawingBufferSize(_size);
  _mid.set(feet.x, feet.y + MIDDLE, feet.z);
  _right.setFromMatrixColumn(camera.matrixWorld, 0);
  _edge.copy(_mid).addScaledVector(_right, RADIUS).project(camera);
  _mid.project(camera);
  const cx = (_mid.x * 0.5 + 0.5) * _size.x,
    cy = (_mid.y * 0.5 + 0.5) * _size.y;
  uniforms.uSeeCenter.value.set(cx, cy);
  uniforms.uSeeRadius.value = Math.max(1, Math.hypot((_edge.x * 0.5 + 0.5) * _size.x - cx, (_edge.y * 0.5 + 0.5) * _size.y - cy));
  const yaw = camera.rotation.y;
  uniforms.uSeeDir.value.set(Math.sin(yaw), Math.cos(yaw));
  uniforms.uSeeZ.value = feet.x * Math.sin(yaw) + feet.z * Math.cos(yaw) + FRONT;
  uniforms.uSeeFloor.value = feet.y + OVER_FEET;
}
