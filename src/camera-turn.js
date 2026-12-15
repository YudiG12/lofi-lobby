// PROTOTYPE: the camera turned in quarter turns around you (, and .). Directions in the room stay
// world directions; only what is drawn and what the keys mean turn with the camera.
const RING = ["down", "right", "up", "left"]; // each one is the one before, turned a quarter
const mod = (n) => ((n % 4) + 4) % 4;

let turns = 0;

export const turnCamera = (step) => void (turns += step);
export const cameraYaw = () => (turns * Math.PI) / 2;
const quarter = () => mod(turns);

const turned = (dir, q) => (RING.includes(dir) ? RING[mod(RING.indexOf(dir) + q)] : dir);
const rotated = (x, z, q) => [[x, z], [z, -x], [-x, -z], [-z, x]][q];

/** What the keys or the stick say (screen) -> the world. */
export const toWorld = (x, z) => rotated(x, z, quarter());
export const toWorldDir = (dir) => turned(dir, quarter());
/** A world direction -> the way it looks on screen. */
export const toView = (x, z) => rotated(x, z, mod(-quarter()));
export const viewDir = (dir) => turned(dir, -quarter());

/** A flat sprite faces the camera, tilted only halfway (camera.rotation.order must be "YXZ"). */
export const faceCamera = (mesh, camera, roll = 0) => mesh.rotation.set(camera.rotation.x * 0.5, camera.rotation.y, roll, "YXZ");
