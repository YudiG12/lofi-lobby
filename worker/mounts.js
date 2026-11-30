// Mounts: the room keeps only which one a player rides (0 = on foot), so whoever joins later sees it.
// The list itself is src/mount-kinds.js; test/mounts.test.js checks that both agree on how many there are.
export const MOUNT_COUNT = 4; // on foot + 3 mounts

export const mountOf = (v) => (Number.isInteger(v) && v > 0 && v < MOUNT_COUNT ? v : 0);
