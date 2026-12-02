// Scenes: one place is drawn at a time, and each connection is in one of them on the server. Walking into a
// portal (an edge of the map, like the classic top-down games) takes you to the other scene, where
// you arrive just inside its matching portal. A door is a portal you open (E, or a tap on its
// prompt) instead of walking into it. No three.js here: the worker and the tests import it.

// Each portal: the box that triggers it (world units, the scene's own coordinates), the scene it
// leads to and where you appear there, facing away from the way back. A door also has `door`: where
// it stands, so the prompt goes over it and it swings open as you go through.
export const SCENES = {
  lobby: {
    name: "Lofi Lobby",
    spawn: { x: 0, z: 0 }, // the respawn button, or a saved spot that no longer fits
    portals: [
      // the dirt path that leaves the top of the town, between the pines
      { box: { minX: -3, maxX: 3, minZ: -60, maxZ: -46.5 }, to: "lago", arrive: { x: 16, z: 34, dir: "up" } },
      // the west end of the road in front of the houses, through a gap in the pines
      { box: { minX: -45, maxX: -29.5, minZ: 13.5, maxZ: 22.5 }, to: "fazenda", arrive: { x: 18, z: 0, dir: "left" } },
      // the east end of the road in front of the houses, through a gap in the pines, to the mountain Onsen
      { box: { minX: 29.5, maxX: 45, minZ: 13.5, maxZ: 22.5 }, to: "onsen", arrive: { x: -31, z: 1.5, dir: "right" } },
      // the front door of the small house on the left, which is the café now (src/cafe.js, CAFE_FRONT)
      { box: { minX: -16.4, maxX: -11.4, minZ: 10.5, maxZ: 13.6 }, door: { x: -13.9, z: 10.3 }, to: "cafe", arrive: { x: 0, z: 6.4, dir: "up" } },
    ],
  },
  fazenda: {
    name: "Fazenda",
    spawn: { x: 18, z: 0 },
    portals: [
      // the path's east end (src/farm-layout.js), back to the west of the town
      { box: { minX: 24, maxX: 45, minZ: -3.5, maxZ: 3.5 }, to: "lobby", arrive: { x: -23, z: 18, dir: "right" } },
    ],
  },
  lago: {
    name: "Lago",
    spawn: { x: 16, z: 34 },
    portals: [
      // the path's lower end (src/lake-layout.js, PORTAL_COLS), back to the top of the town
      { box: { minX: 12.8, maxX: 19.2, minZ: 37, maxZ: 60 }, to: "lobby", arrive: { x: 0, z: -42, dir: "down" } },
    ],
  },
  cafe: {
    name: "Cafeteria",
    spawn: { x: 0, z: 6.4 },
    portals: [
      // the glass door in the café's front wall (src/cafe-layout.js, DOOR), back out to the town
      { box: { minX: -2.6, maxX: 2.6, minZ: 8, maxZ: 10 }, door: { x: 0, z: 10 }, to: "lobby", arrive: { x: -13.9, z: 14.8, dir: "down" } },
    ],
  },
  cabana: {
    name: "Cabana do Lago",
    spawn: { x: 0, z: 11.2 },
    indoor: true,
    portals: [], // entered & exited via E at the wooden cabin door
  },
  onsen: {
    name: "Onsen",
    spawn: { x: -31, z: 1.5 },
    portals: [
      // the west flagstone path past the vermilion Torii gate, back to the east end of Main Street
      { box: { minX: -48, maxX: -34.5, minZ: -4.5, maxZ: 7.5 }, to: "lobby", arrive: { x: 24, z: 18, dir: "left" } },
    ],
  },
};

export const HOME = "lobby";
// the rooms the server accepts, one per scene
export const ROOM_IDS = Object.keys(SCENES);

export const isScene = (id) => Object.hasOwn(SCENES, id);

// the portal you walk into at (x, z) in that scene, or null (doors open only when asked: doorAt)
export function portalAt(scene, x, z) {
  if (!isScene(scene)) return null;
  return SCENES[scene].portals.find((p) => !p.door && inBox(p, x, z)) || null;
}

// the door you can open from (x, z) in that scene, or null
export function doorAt(scene, x, z) {
  if (!isScene(scene)) return null;
  return SCENES[scene].portals.find((p) => p.door && inBox(p, x, z)) || null;
}

const inBox = ({ box: b }, x, z) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
