// The Cafeteria, built in code in the town's low-poly look (no new art): its front on the small house
// on the left of the town (dressCafeFront), and its inside, a scene of its own (createCafe). Every
// table has its laptops ready and hidden; one opens in front of each seat someone takes, so the room
// needs no message of its own for them (the seats already go through the server).
// Where everything goes: src/cafe-layout.js.
import * as THREE from "three";
import {
  ROOM, WALL_H, FRONT_H, DOOR, TABLE, TABLES, SEATS, SEAT_COUNT, COUNTER, SHELF, PLANTS, TILL_X, TREE, CHALKBOARD,
  seatInfo, createBlocker,
} from "./cafe-layout.js";
import { createBarista } from "./barista.js";
import { createWaiter, STAND_Y, TILT } from "./waiter.js";
import { waiterAt, catAt, WAITER_Z } from "./cafe-life.js";
import { createCat } from "./cat.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const PAL = {
  floorA: "#8a5a36", floorB: "#7a4e2f", floorLine: "#5e3a22",
  wall: "#e9d8b8", wainscot: "#5b3a24", trim: "#3f2818",
  wood: "#6b4428", woodLight: "#a0703f", woodDark: "#3f2818",
  steel: "#b9c0c8", steelDark: "#5f6670",
  cream: "#f4ead2", red: "#b8433a", green: "#3f7a4a", leaf: "#4f9a52", leafDark: "#2f6a3a",
  pot: "#b86a3f", rug: "#7a2f34", rugEdge: "#d9a35b",
  laptop: "#2a2e38", laptopTop: "#3a4052", screen: "#0f1626",
  warm: "#ffcf7a",
};

// a small canvas drawn in code, shown pixel-sharp like the rest of the game
function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  return tex;
}
const pixelText = (g, text, x, y, size, color, align = "center") => {
  g.font = `bold ${size}px monospace`;
  g.textAlign = align;
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(text, x, y);
};

// what both the front and the inside use: materials kept for dispose()
function maker(own) {
  const keep = (x) => (own.push(x), x);
  const mats = new Map();
  const mat = (color, extra = {}) => {
    const key = color + JSON.stringify(extra);
    if (!mats.has(key)) mats.set(key, keep(new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra })));
    return mats.get(key);
  };
  // a box with its middle at (x, y, z), its bottom at y if `floor`
  const box = (parent, w, h, d, material, x, y, z, { shadow = true, floor = true } = {}) => {
    const m = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), typeof material === "string" ? mat(material) : material);
    m.position.set(x, floor ? y + h / 2 : y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  return { keep, mat, box };
}

// ---- the laptop: base and lid, its screen to the sitter (local +z), code scrolling on it ----
function codeTexture() {
  const tex = canvasTexture(32, 64, (g, w, h) => {
    g.fillStyle = PAL.screen;
    g.fillRect(0, 0, w, h);
    const colors = ["#7fd1ff", "#c792ea", "#c3e88d", "#ffcb6b", "#89ddff", "#f07178"];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 2; y < h; y += 3) {
      let x = 2 + Math.floor(rnd() * 3) * 3; // indentation
      while (x < w - 4 && rnd() < 0.85) {
        const len = 2 + Math.floor(rnd() * 7);
        g.fillStyle = colors[Math.floor(rnd() * colors.length)];
        g.fillRect(x, y, Math.min(len, w - 2 - x), 1);
        x += len + 1;
      }
    }
  });
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 0.5);
  return tex;
}
function buildLaptop(kit, screenMat, logoMat) {
  const g = new THREE.Group();
  kit.box(g, 1.2, 0.07, 0.8, PAL.laptop, 0, 0, 0);
  kit.box(g, 1.04, 0.02, 0.42, PAL.laptopTop, 0, 0.07, -0.08, { shadow: false }); // keyboard
  const lid = new THREE.Group();
  lid.position.set(0, 0.07, -0.4); // hinged at the back edge
  lid.rotation.x = -0.28; // leaning back a little
  kit.box(lid, 1.2, 0.8, 0.05, PAL.laptop, 0, 0, 0);
  const screen = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(1.08, 0.68)), screenMat);
  screen.position.set(0, 0.4, 0.03);
  lid.add(screen);
  const logo = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(0.18, 0.18)), logoMat); // the back of the lid
  logo.position.set(0, 0.42, -0.03);
  logo.rotation.y = Math.PI;
  lid.add(logo);
  g.add(lid);
  return g;
}

// ---- a pot plant ----
function buildPlant(kit, s = 1) {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(kit.keep(new THREE.CylinderGeometry(0.55 * s, 0.42 * s, 0.9 * s, 8)), kit.mat(PAL.pot));
  pot.position.y = 0.45 * s;
  const leaves = new THREE.Mesh(kit.keep(new THREE.DodecahedronGeometry(0.85 * s, 0)), kit.mat(PAL.leaf));
  leaves.position.y = 1.55 * s;
  leaves.scale.set(1, 1.15, 1);
  const top = new THREE.Mesh(kit.keep(new THREE.DodecahedronGeometry(0.55 * s, 0)), kit.mat(PAL.leafDark));
  top.position.set(0.25 * s, 2.25 * s, -0.1 * s);
  for (const m of [pot, leaves, top]) (m.castShadow = m.receiveShadow = true), g.add(m);
  return g;
}

/**
 * The door of the café: a wooden frame with glass, hinged on its left edge (local x = 0), facing +z.
 * open(a): 0 closed .. 1 swung all the way in.
 */
function buildDoor(kit, w, h, glassMat) {
  const pivot = new THREE.Group();
  const panel = new THREE.Group();
  panel.position.x = w / 2;
  const frame = PAL.green;
  kit.box(panel, w, 0.3, 0.14, frame, 0, 0, 0); // bottom rail
  kit.box(panel, w, 0.3, 0.14, frame, 0, h - 0.3, 0); // top rail
  kit.box(panel, 0.3, h, 0.14, frame, -w / 2 + 0.15, 0, 0);
  kit.box(panel, 0.3, h, 0.14, frame, w / 2 - 0.15, 0, 0);
  kit.box(panel, w, 0.24, 0.14, frame, 0, h * 0.42, 0); // the middle rail, with the sign over it
  const glass = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(w - 0.6, h - 0.6)), glassMat);
  glass.position.set(0, h / 2, 0);
  panel.add(glass);
  kit.box(panel, 0.1, 0.5, 0.2, PAL.steel, w / 2 - 0.45, h * 0.47, 0.06, { shadow: false }); // handle
  pivot.add(panel);
  return { pivot, open: (a) => (pivot.rotation.y = -a * 1.45) };
}

/**
 * The town side: the small house on the left becomes the café. A striped awning and string lights
 * over its door, a glass door that swings open, the name over it, a lit window, a chalkboard menu
 * and two plants at the door. Placed by main.js once the town is loaded (y: the ground there).
 * @param {THREE.Object3D} parent
 * @param {number} y the ground's height at the door
 */
export function dressCafeFront(parent, y) {
  const own = [];
  const kit = maker(own);
  const root = new THREE.Group();
  root.name = "CafeFront";
  // the house's front wall and its door, measured on the town model (Mesh_HouseSmall1)
  const F = { doorX: -13.9, doorW: 2.6, doorH: 3.9, wallZ: 10.32, midX: -11.6, winX: -9.6, winW: 2.5, winY: 3.25, winH: 2.4 };
  root.position.set(0, y, 0);

  // the door, over the model's own; warm light behind it shows when it opens
  const inside = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(F.doorW - 0.1, F.doorH - 0.1)), kit.keep(new THREE.MeshBasicMaterial({ color: "#ffd99a" })));
  inside.position.set(F.doorX, F.doorH / 2, F.wallZ + 0.02);
  root.add(inside);
  const glassMat = kit.keep(new THREE.MeshLambertMaterial({ color: "#ffe3a8", emissive: "#ffb347", emissiveIntensity: 0.5, transparent: true, opacity: 0.85 }));
  const door = buildDoor(kit, F.doorW, F.doorH, glassMat);
  door.pivot.position.set(F.doorX - F.doorW / 2, 0, F.wallZ + 0.1);
  root.add(door.pivot);
  // "OPEN" hanging on the glass
  const openTex = kit.keep(canvasTexture(32, 12, (g, w, h) => {
    g.fillStyle = "#1b1b24";
    g.fillRect(0, 0, w, h);
    pixelText(g, "OPEN", w / 2, h / 2 + 1, 9, "#ffcf7a");
  }));
  const openSign = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(1.2, 0.45)), kit.keep(new THREE.MeshBasicMaterial({ map: openTex })));
  openSign.position.set(F.doorW / 2, F.doorH * 0.62, 0.09);
  door.pivot.children[0].add(openSign);

  // the awning: red and cream stripes over the door, sloping down toward the street
  const stripes = kit.keep(canvasTexture(16, 4, (g, w, h) => {
    for (let x = 0; x < w; x += 2) {
      g.fillStyle = (x / 2) % 2 ? PAL.cream : PAL.red;
      g.fillRect(x, 0, 2, h);
    }
  }));
  const awnMat = kit.keep(new THREE.MeshLambertMaterial({ map: stripes, side: THREE.DoubleSide }));
  const AW = 5.4, AD = 1.9, AY = F.doorH + 0.55;
  const awning = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(AW, AD)), awnMat);
  awning.position.set(F.doorX, AY, F.wallZ + AD / 2 - 0.05);
  awning.rotation.x = -Math.PI / 2 + 0.42;
  awning.castShadow = true;
  root.add(awning);
  const valance = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(AW, 0.45)), awnMat);
  const lip = F.wallZ + Math.cos(0.42) * AD - 0.05;
  const lipY = AY - Math.sin(0.42) * AD / 2 - 0.15;
  valance.position.set(F.doorX, lipY - 0.2, lip);
  root.add(valance);
  // string lights along the awning's edge
  const bulbColors = ["#ffd36b", "#ff8a6b", "#9be08b", "#7fc8ff"];
  const bulbs = [];
  for (let i = 0; i < 9; i++) {
    const m = kit.keep(new THREE.MeshBasicMaterial({ color: bulbColors[i % 4] }));
    const b = new THREE.Mesh(kit.keep(new THREE.SphereGeometry(0.09, 6, 4)), m);
    const u = i / 8;
    b.position.set(F.doorX - AW / 2 + 0.2 + u * (AW - 0.4), lipY - 0.5 - Math.sin(u * Math.PI * 2) ** 2 * 0.12, lip + 0.05);
    root.add(b);
    bulbs.push(m);
  }

  // the name, on a board over the awning
  const nameTex = kit.keep(canvasTexture(96, 24, (g, w, h) => {
    g.fillStyle = PAL.woodDark;
    g.fillRect(0, 0, w, h);
    g.fillStyle = PAL.wood;
    g.fillRect(2, 2, w - 4, h - 4);
    // a coffee cup with steam
    g.fillStyle = PAL.cream;
    g.fillRect(8, 10, 8, 7);
    g.fillRect(16, 12, 2, 3);
    g.fillStyle = "#6b4a2f";
    g.fillRect(9, 10, 6, 2);
    g.fillStyle = "#e8e8ee";
    g.fillRect(10, 5, 1, 3);
    g.fillRect(13, 4, 1, 3);
    pixelText(g, "CAFETERIA", 56, h / 2 + 1, 11, "#ffe3a8");
  }));
  const nameBoard = new THREE.Mesh(kit.keep(new THREE.BoxGeometry(5.6, 1.4, 0.16)), [
    kit.mat(PAL.woodDark), kit.mat(PAL.woodDark), kit.mat(PAL.woodDark), kit.mat(PAL.woodDark),
    kit.keep(new THREE.MeshLambertMaterial({ map: nameTex, emissive: "#ffffff", emissiveMap: nameTex, emissiveIntensity: 0.25 })),
    kit.mat(PAL.woodDark),
  ]);
  nameBoard.position.set(F.midX, AY + 1.55, F.wallZ + 0.12);
  nameBoard.castShadow = true;
  root.add(nameBoard);

  // the window glows warm (strongest at night): there is a café behind it now
  const winMat = kit.keep(new THREE.MeshBasicMaterial({ color: "#ffcf7a", transparent: true, opacity: 0.6 }));
  const win = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(F.winW, F.winH)), winMat);
  win.position.set(F.winX, F.winY + F.winH / 2, F.wallZ + 0.03);
  root.add(win);
  // a little coffee cup drawn on the glass
  const cupTex = kit.keep(canvasTexture(16, 16, (g) => {
    g.fillStyle = "#5b3a24";
    g.fillRect(3, 7, 8, 6);
    g.fillRect(11, 8, 2, 3);
    g.fillRect(4, 3, 1, 3);
    g.fillRect(7, 2, 1, 3);
  }));
  const cup = new THREE.Mesh(kit.keep(new THREE.PlaneGeometry(0.9, 0.9)), kit.keep(new THREE.MeshBasicMaterial({ map: cupTex, transparent: true })));
  cup.position.set(F.winX, F.winY + F.winH / 2, F.wallZ + 0.05);
  root.add(cup);

  // the chalkboard menu by the door, and a plant on each side of it
  const menuTex = kit.keep(canvasTexture(24, 32, (g, w, h) => {
    g.fillStyle = "#26302a";
    g.fillRect(0, 0, w, h);
    pixelText(g, "MENU", w / 2, 5, 6, "#f4ead2");
    g.fillStyle = "#c9d2d8";
    for (let r = 0; r < 5; r++) g.fillRect(4, 11 + r * 4, 10 + (r % 3) * 2, 1);
    g.fillStyle = "#ffcf7a";
    g.fillRect(4, 29, 16, 1);
  }));
  const menu = new THREE.Group();
  const face = new THREE.Mesh(kit.keep(new THREE.BoxGeometry(1.1, 1.6, 0.1)), [
    kit.mat(PAL.wood), kit.mat(PAL.wood), kit.mat(PAL.wood), kit.mat(PAL.wood),
    kit.keep(new THREE.MeshLambertMaterial({ map: menuTex })), kit.mat(PAL.wood),
  ]);
  face.position.set(0, 0.85, 0.2);
  face.rotation.x = -0.22;
  const back = kit.box(menu, 1.1, 1.6, 0.1, PAL.wood, 0, 0.05, -0.2, { floor: false });
  back.position.y = 0.85;
  back.rotation.x = 0.22;
  face.castShadow = true;
  menu.add(face);
  menu.position.set(F.doorX - 2.6, 0, F.wallZ + 1.5);
  menu.rotation.y = 0.35;
  root.add(menu);
  const plants = [F.doorX - F.doorW / 2 - 0.75, F.doorX + F.doorW / 2 + 0.75].map((x) => {
    const p = buildPlant(kit, 0.7);
    p.position.set(x, 0, F.wallZ + 0.6);
    root.add(p);
    return p;
  });

  parent.add(root);
  root.updateMatrixWorld(true);
  return {
    root,
    door,
    // you can't walk through the menu or the plants
    solids: [menu, ...plants].map((o) => new THREE.Box3().setFromObject(o)),
    // night: 0 by day, 1 at night
    update(t, night) {
      winMat.opacity = 0.25 + 0.5 * night;
      glassMat.emissiveIntensity = 0.15 + 0.6 * night;
      bulbs.forEach((m, i) => m.color.setStyle(night > 0.3 ? bulbColors[i % 4] : "#8a8a8a").multiplyScalar(night > 0.3 ? 0.85 + 0.15 * Math.sin(t * 2 + i) : 1));
    },
    dispose() {
      root.removeFromParent();
      own.forEach((x) => x.dispose?.());
    },
  };
}

/**
 * The inside of the café, a scene of its own, built the first time someone goes in.
 * @param {{ onChristmas?: (dress: (on: boolean) => void) => void }} [kit] main.js's whenChristmas
 * @returns the same shape as the lake (src/lake.js) where main.js needs it: group, walk, box,
 * blocked, seats, seatBoxes, update, dispose; plus door (the way out, it swings like the town's), and
 * the waiter, the barista, the cat and the chalkboard (main.js: their lines and E actions)
 */
export function createCafe({ onChristmas } = {}) {
  const own = [];
  const kit = maker(own);
  const { box, mat, keep } = kit;
  const group = new THREE.Group();
  group.name = "Cafeteria";
  const W = ROOM.maxX - ROOM.minX,
    D = ROOM.maxZ - ROOM.minZ;

  // ---- floor: wooden planks; dark ground all around, so the room stands in the night ----
  const planks = keep(canvasTexture(32, 32, (g, w, h) => {
    for (let r = 0; r < 4; r++) {
      g.fillStyle = r % 2 ? PAL.floorA : PAL.floorB;
      g.fillRect(0, r * 8, w, 8);
      g.fillStyle = PAL.floorLine;
      g.fillRect(0, r * 8 + 7, w, 1);
      g.fillRect(((r * 13) % 28) + 2, r * 8, 1, 7); // the planks' ends, staggered
    }
  }));
  planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
  planks.repeat.set(W / 4, D / 4);
  const floor = new THREE.Mesh(keep(new THREE.PlaneGeometry(W + 1.2, D + 1.2)), keep(new THREE.MeshLambertMaterial({ map: planks })));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  const outside = new THREE.Mesh(keep(new THREE.PlaneGeometry(160, 160)), mat("#10131c"));
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.05;
  group.add(outside);
  // a rug down the aisle, from the door to the counter
  const rugTex = keep(canvasTexture(16, 32, (g, w, h) => {
    g.fillStyle = PAL.rugEdge;
    g.fillRect(0, 0, w, h);
    g.fillStyle = PAL.rug;
    g.fillRect(1, 1, w - 2, h - 2);
    g.fillStyle = "#9a3d40";
    for (let y = 4; y < h - 3; y += 6) g.fillRect(5, y, 6, 2);
  }));
  const rug = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.6, 13)), keep(new THREE.MeshLambertMaterial({ map: rugTex })));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.02, 1.8);
  rug.receiveShadow = true;
  group.add(rug);

  // ---- walls: tall at the back and the sides, low at the front so the camera sees in ----
  const T = 0.6;
  box(group, W + 2 * T, WALL_H, T, PAL.wall, 0, 0, ROOM.minZ - T / 2);
  box(group, W, 2.2, 0.12, PAL.wainscot, 0, 0, ROOM.minZ + 0.06);
  box(group, W, 0.16, 0.2, PAL.trim, 0, 2.2, ROOM.minZ + 0.1);
  for (const s of [-1, 1]) {
    const x = s > 0 ? ROOM.maxX + T / 2 : ROOM.minX - T / 2;
    box(group, T, WALL_H, D + 2 * T, PAL.wall, x, 0, 0);
    box(group, 0.12, 2.2, D, PAL.wainscot, x - s * (T / 2 + 0.06), 0, 0);
    box(group, 0.2, 0.16, D, PAL.trim, x - s * (T / 2 + 0.1), 2.2, 0);
    // the low front wall, each side of the door
    const len = W / 2 - DOOR.w / 2;
    box(group, len + T, FRONT_H, T, PAL.wainscot, s * (DOOR.w / 2 + (len + T) / 2), 0, ROOM.maxZ + T / 2);
    box(group, len + T, 0.14, T + 0.1, PAL.trim, s * (DOOR.w / 2 + (len + T) / 2), FRONT_H, ROOM.maxZ + T / 2);
    box(group, 0.4, 4.6, T + 0.1, PAL.trim, s * (DOOR.w / 2 + 0.2), 0, ROOM.maxZ + T / 2); // door posts
  }
  // the way out: a glass door like the town's, swinging in
  const glassMat = keep(new THREE.MeshLambertMaterial({ color: "#a9c8e8", transparent: true, opacity: 0.35 }));
  const door = buildDoor(kit, DOOR.w, 4.2, glassMat);
  door.pivot.position.set(DOOR.x + DOOR.w / 2, 0, DOOR.z + T / 2);
  door.pivot.rotation.y = Math.PI; // hinged on the right, seen from inside
  const doorOpen = door.open;
  door.open = (a) => (doorOpen(a), (door.pivot.rotation.y = Math.PI + a * 1.45));
  group.add(door.pivot);
  // the mat inside the door
  box(group, 3, 0.04, 1.4, "#4a3a2a", 0, 0, ROOM.maxZ - 0.9, { shadow: false });

  // ---- back wall: the menu, a shelf of cups, a window and a neon sign ----
  const menuTex = keep(canvasTexture(96, 48, (g, w, h) => {
    g.fillStyle = "#1f2a24";
    g.fillRect(0, 0, w, h);
    pixelText(g, "MENU", w / 2, 6, 8, "#f4ead2");
    const items = [["ESPRESSO", "5"], ["CAPPUCCINO", "8"], ["LATTE", "9"], ["CHA", "6"], ["PAO DE QUEIJO", "7"]];
    items.forEach(([name, price], i) => {
      pixelText(g, name, 6, 16 + i * 6.4, 6, "#c9d2d8", "left");
      pixelText(g, price, w - 6, 16 + i * 6.4, 6, "#ffcf7a", "right");
    });
  }));
  const menu = new THREE.Mesh(keep(new THREE.BoxGeometry(6.6, 3.3, 0.15)), [
    mat(PAL.woodDark), mat(PAL.woodDark), mat(PAL.woodDark), mat(PAL.woodDark),
    keep(new THREE.MeshLambertMaterial({ map: menuTex, emissive: "#ffffff", emissiveMap: menuTex, emissiveIntensity: 0.2 })),
    mat(PAL.woodDark),
  ]);
  menu.position.set(COUNTER.x, 5.5, ROOM.minZ + 0.1);
  group.add(menu);
  // shelf of cups left of the menu
  box(group, 3.4, 0.16, 0.6, PAL.woodLight, -11.3, 4.4, ROOM.minZ + 0.3);
  box(group, 3.4, 0.16, 0.6, PAL.woodLight, -11.3, 5.8, ROOM.minZ + 0.3);
  [PAL.cream, PAL.red, PAL.cream, PAL.green, PAL.cream].forEach((c, i) => {
    box(group, 0.36, 0.42, 0.36, c, -12.7 + i * 0.7, 4.56, ROOM.minZ + 0.32, { shadow: false });
    if (i % 2 === 0) box(group, 0.4, 0.55, 0.4, i ? "#c9a46b" : "#d9c39a", -12.6 + i * 0.7, 5.96, ROOM.minZ + 0.32, { shadow: false }); // jars of beans
  });
  // a window onto the night (or the day)
  const winMat = keep(new THREE.MeshBasicMaterial({ color: "#1b2a52" }));
  box(group, 3.6, 3.6, 0.2, PAL.trim, 3.2, 3.4, ROOM.minZ + 0.1);
  const win = new THREE.Mesh(keep(new THREE.PlaneGeometry(3, 3)), winMat);
  win.position.set(3.2, 5.2, ROOM.minZ + 0.22);
  group.add(win);
  box(group, 0.12, 3, 0.05, PAL.trim, 3.2, 3.7, ROOM.minZ + 0.24, { shadow: false });
  box(group, 3, 0.12, 0.05, PAL.trim, 3.2, 5.14, ROOM.minZ + 0.24, { shadow: false });
  // the neon: a code sign, for the people who come here to code
  const neonTex = keep(canvasTexture(64, 24, (g, w, h) => {
    pixelText(g, "</>", w / 2, 9, 14, "#7fe0ff");
    pixelText(g, "code & cafe", w / 2, 19, 7, "#ff7ac8");
  }));
  const neonMat = keep(new THREE.MeshBasicMaterial({ map: neonTex, transparent: true }));
  const neon = new THREE.Mesh(keep(new THREE.PlaneGeometry(4.4, 1.65)), neonMat);
  neon.position.set(8, 5.6, ROOM.minZ + 0.08);
  group.add(neon);

  // ---- the counter, with an espresso machine, a pastry case and a till ----
  const C = COUNTER;
  box(group, C.w, C.h - 0.2, C.d, PAL.wood, C.x, 0, C.z);
  for (let i = 0; i < 7; i++) box(group, 0.12, C.h - 0.6, 0.05, PAL.woodDark, C.x - C.w / 2 + 1 + i * 2, 0.2, C.z + C.d / 2 + 0.02, { shadow: false }); // panels
  box(group, C.w + 0.3, 0.2, C.d + 0.3, PAL.woodLight, C.x, C.h - 0.2, C.z);
  const top = C.h;
  // espresso machine
  box(group, 2.2, 1.5, 1.2, PAL.steel, -10, top, C.z - 0.2);
  box(group, 2.2, 0.2, 1.2, PAL.red, -10, top + 1.5, C.z - 0.2);
  for (const dx of [-0.5, 0.5]) {
    box(group, 0.3, 0.3, 0.3, PAL.steelDark, -10 + dx, top + 0.6, C.z + 0.5);
    box(group, 0.3, 0.3, 0.3, PAL.cream, -10 + dx, top, C.z + 0.55, { shadow: false }); // a cup under each spout
  }
  const lightMat = keep(new THREE.MeshBasicMaterial({ color: "#ff5a3a" }));
  const light = new THREE.Mesh(keep(new THREE.BoxGeometry(0.14, 0.14, 0.05)), lightMat);
  light.position.set(-9.1, top + 1.2, C.z + 0.42);
  group.add(light);
  // pastry case: glass over little cakes and cheese breads
  const caseGlass = keep(new THREE.MeshLambertMaterial({ color: "#cfe6ff", transparent: true, opacity: 0.3 }));
  box(group, 2.8, 1.1, 1.3, caseGlass, -5, top, C.z, { shadow: false });
  ["#e8c060", "#d98a5b", "#f4ead2", "#e8c060", "#b8433a", "#d98a5b"].forEach((c, i) =>
    box(group, 0.4, 0.3, 0.4, c, -6 + (i % 3) * 1, top + 0.05 + Math.floor(i / 3) * 0.5, C.z - 0.2 + Math.floor(i / 3) * 0.3, { shadow: false }));
  // till and a jar of tips
  box(group, 1, 0.7, 0.8, PAL.laptop, TILL_X, top, C.z);
  box(group, 0.9, 0.4, 0.1, "#7fc8ff", TILL_X, top + 0.6, C.z - 0.1, { shadow: false });
  box(group, 0.4, 0.5, 0.4, "#cfe6ff", 1, top, C.z + 0.3, { shadow: false });
  // the barista behind it, by the machine, and the spot on the counter where they set the coffees down
  const barista = createBarista({ machineX: -8, handX: -2.6, z: C.z - C.d / 2 - 0.45, top, cupZ: C.z + 0.6, steamX: -10 });
  group.add(barista.group);
  // the waiter at the till (you order from him: main.js), and his cloth on the counter while he wipes it
  const waiter = createWaiter();
  waiter.mesh.position.set(TILL_X, STAND_Y, WAITER_Z);
  group.add(waiter.mesh);
  const cloth = box(group, 0.75, 0.04, 0.45, "#dfe6ea", 0, top, C.z - C.d / 2 + 0.35, { shadow: false });
  cloth.visible = false;
  // the café's cat: naps on the rug, sits under the window and under the chalkboard (src/cafe-life.js)
  const cat = createCat("orange");
  cat.mesh.castShadow = false;
  group.add(cat.mesh);

  // ---- the "hoje estou..." chalkboard on the back wall, under the neon: a line of chalk per line
  // written on it today (main.js opens it, src/today-board.js) ----
  const B = CHALKBOARD;
  const boardTex = keep(canvasTexture(40, 36, (g, w, h) => {
    g.fillStyle = "#26302a";
    g.fillRect(0, 0, w, h);
    pixelText(g, "hoje estou...", w / 2, 4, 6, "#f4ead2");
  }));
  box(group, B.w + 0.3, B.h + 0.3, 0.12, PAL.woodDark, B.x, B.y - 0.15, B.z + 0.06);
  const boardFace = new THREE.Mesh(keep(new THREE.PlaneGeometry(B.w, B.h)), keep(new THREE.MeshLambertMaterial({ map: boardTex })));
  boardFace.position.set(B.x, B.y + B.h / 2, B.z + 0.13);
  group.add(boardFace);
  const chalk = Array.from({ length: 7 }, (_, i) => {
    const len = 0.8 + ((i * 7) % 5) * 0.16;
    const m = box(group, len, 0.07, 0.02, "#e8eadf", B.x - B.w / 2 + 0.2 + len / 2, B.y + B.h - 0.5 - i * 0.18, B.z + 0.15, { shadow: false });
    m.visible = false;
    return m;
  });
  box(group, B.w, 0.08, 0.16, PAL.woodLight, B.x, B.y - 0.08, B.z + 0.14, { shadow: false }); // the ledge for the chalk

  // ---- Christmas, by the game's switch: a tree under the window, a string of lights along the back
  // wall, a wreath between the menu and the window, stockings on the counter ----
  const xmas = new THREE.Group();
  xmas.name = "CafeChristmas";
  xmas.visible = false;
  group.add(xmas);
  const bulbSets = [new THREE.Group(), new THREE.Group()]; // blink in turn
  xmas.add(...bulbSets);
  const bulbColors = ["#ff4d4d", "#5dff7a", "#ffd84a", "#6ab8ff"];
  const bulbGeo = keep(new THREE.SphereGeometry(0.1, 6, 4));
  const bulbMats = bulbColors.map((c) => keep(new THREE.MeshBasicMaterial({ color: c })));
  const bulb = (i, x, y, z) => {
    const m = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
    m.position.set(x, y, z);
    bulbSets[i % 2].add(m);
  };
  const tree = new THREE.Group();
  tree.position.set(TREE.x, 0, TREE.z);
  box(tree, 0.4, 0.7, 0.4, PAL.woodDark, 0, 0, 0);
  [[TREE.r, 1.6, 0.6], [1, 1.4, 1.7], [0.7, 1.2, 2.7]].forEach(([r, h, y], i) => {
    const cone = new THREE.Mesh(keep(new THREE.ConeGeometry(r, h, 8)), mat(i % 2 ? "#2f7d3a" : "#1f5a2b"));
    cone.position.y = y + h / 2;
    cone.castShadow = true;
    tree.add(cone);
    // lights round the bottom of each layer, on the side the room sees
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * (0.15 + (k / 4) * 0.7); // +z is the room's side
      bulb(i * 5 + k, TREE.x + Math.cos(a) * r * 0.85, y + 0.25, TREE.z + Math.sin(a) * r * 0.85);
    }
  });
  const star = new THREE.Mesh(keep(new THREE.OctahedronGeometry(0.28, 0)), keep(new THREE.MeshBasicMaterial({ color: "#ffd84a" })));
  star.position.y = 4.1;
  tree.add(star);
  xmas.add(tree);
  // the string of lights along the top of the back wall
  box(xmas, ROOM.maxX - ROOM.minX - 0.4, 0.22, 0.18, "#1f5a2b", 0, WALL_H - 0.7, ROOM.minZ + 0.12, { shadow: false });
  for (let i = 0, x = ROOM.minX + 0.8; x < ROOM.maxX - 0.6; i++, x += 1.1) bulb(i, x, WALL_H - 0.82, ROOM.minZ + 0.26);
  // a wreath with a red bow, on the wall above the till
  const wreath = new THREE.Mesh(keep(new THREE.TorusGeometry(0.55, 0.2, 6, 12)), mat("#2f7d3a"));
  wreath.position.set(-0.15, 5.4, ROOM.minZ + 0.2);
  xmas.add(wreath);
  box(xmas, 0.5, 0.28, 0.1, PAL.red, -0.15, 4.72, ROOM.minZ + 0.36, { shadow: false, floor: false });
  // three stockings hanging from the counter's front, by the espresso machine
  const front = C.z + C.d / 2 + 0.06;
  [-11.2, -10.1, -9].forEach((x, i) => {
    box(xmas, 0.4, 0.18, 0.08, PAL.cream, x, C.h - 0.55, front, { shadow: false }); // the cuff
    box(xmas, 0.32, 0.7, 0.06, i === 1 ? PAL.green : PAL.red, x, C.h - 1.25, front, { shadow: false });
    box(xmas, 0.5, 0.22, 0.06, i === 1 ? PAL.green : PAL.red, x + 0.1, C.h - 1.47, front, { shadow: false }); // the foot
  });
  onChristmas?.((on) => (xmas.visible = on));

  // ---- bookshelf, plants, pictures on the side walls ----
  const S = SHELF;
  box(group, S.w, 6, S.d, PAL.woodDark, S.x, 0, S.z);
  const bookColors = ["#b8433a", "#3f7a4a", "#3767a8", "#e8c060", "#7a2430", "#c9d2d8", "#5a4bd1"];
  for (let row = 0; row < 4; row++) {
    box(group, S.w - 0.3, 0.12, S.d - 0.2, PAL.woodLight, S.x, 0.4 + row * 1.4, S.z + 0.05, { shadow: false });
    let x = S.x - S.w / 2 + 0.35;
    for (let i = 0; x < S.x + S.w / 2 - 0.5; i++) {
      const bw = 0.22 + ((row * 7 + i * 3) % 4) * 0.06;
      box(group, bw, 0.8 + ((row + i) % 3) * 0.12, 0.9, bookColors[(row * 3 + i) % bookColors.length], x + bw / 2, 0.52 + row * 1.4, S.z + 0.2, { shadow: false });
      x += bw + 0.04;
    }
  }
  for (const p of PLANTS) {
    const plant = buildPlant(kit);
    plant.position.set(p.x, 0, p.z);
    group.add(plant);
  }
  const pictures = [["#3767a8", "#e8c060"], ["#3f7a4a", "#f4ead2"]];
  pictures.forEach(([sky, sun], i) => {
    const tex = keep(canvasTexture(16, 12, (g, w, h) => {
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      g.fillStyle = sun;
      g.fillRect(10, 2, 3, 3);
      g.fillStyle = "#2f4a3a";
      g.fillRect(0, 8, w, 4);
      g.fillRect(3, 6, 4, 2);
    }));
    const pic = new THREE.Mesh(keep(new THREE.BoxGeometry(0.1, 2, 2.6)), [
      keep(new THREE.MeshLambertMaterial({ map: tex })), mat(PAL.trim), mat(PAL.trim), mat(PAL.trim), mat(PAL.trim), mat(PAL.trim),
    ]);
    pic.position.set(ROOM.minX + 0.08, 5, -2 + i * 6);
    group.add(pic);
    const pic2 = pic.clone();
    pic2.position.x = ROOM.maxX - 0.08;
    pic2.rotation.y = Math.PI;
    group.add(pic2);
  });

  // ---- tables, chairs and the laptops on them ----
  const seatBoxes = []; // they hide whoever stands behind them (main.js, updateOcclusion)
  const tableTop = mat(PAL.woodDark);
  for (const t of TABLES) {
    box(group, TABLE.w, 0.2, TABLE.d, tableTop, t.x, TABLE.h - 0.2, t.z);
    for (const s of [-1, 1]) {
      box(group, 0.3, TABLE.h - 0.2, 0.3, PAL.trim, t.x + s * 1.7, 0, t.z);
      box(group, 0.9, 0.12, 1.2, PAL.trim, t.x + s * 1.7, 0, t.z, { shadow: false }); // its foot
    }
    // a little candle and a sugar pot in the middle
    box(group, 0.24, 0.4, 0.24, PAL.cream, t.x, TABLE.h, t.z, { shadow: false });
    box(group, 0.3, 0.26, 0.3, PAL.red, t.x + 0.5, TABLE.h, t.z + 0.1, { shadow: false });
    seatBoxes.push(new THREE.Box3(V(t.x - TABLE.w / 2, 0, t.z - TABLE.d / 2), V(t.x + TABLE.w / 2, TABLE.h, t.z + TABLE.d / 2)));
  }
  const screenTex = keep(codeTexture());
  const screenMat = keep(new THREE.MeshBasicMaterial({ map: screenTex }));
  const logoMat = keep(new THREE.MeshBasicMaterial({ color: "#bfe3ff" }));
  const laptops = [];
  const chairBacks = []; // by seat id
  for (let id = 0; id < SEAT_COUNT; id++) {
    const s = seatInfo(id);
    const fz = s.face === "down" ? 1 : -1;
    // the chair: its seat at the town bench's height, the back away from the table
    const chair = new THREE.Group();
    chair.position.set(s.x, 0, s.z);
    box(chair, 1.3, 0.16, 1.2, PAL.woodLight, 0, 1.34, 0);
    for (const [lx, lz] of [[-0.5, -0.45], [0.5, -0.45], [-0.5, 0.45], [0.5, 0.45]]) box(chair, 0.14, 1.34, 0.14, PAL.wood, lx, 0, lz, { shadow: false });
    chairBacks.push(box(chair, 1.3, 1.4, 0.14, PAL.wood, 0, 1.5, -fz * 0.6));
    group.add(chair);
    // the laptop, closed away until someone sits here
    const lap = buildLaptop(kit, screenMat, logoMat);
    lap.position.set(s.laptop.x, TABLE.h, s.laptop.z);
    lap.rotation.y = s.laptop.rot;
    lap.visible = false;
    lap.userData.open = 0;
    group.add(lap);
    laptops.push(lap);
  }

  // ---- light: warm lamps hanging over the tables and the counter ----
  const shadeMat = mat("#2c3a30");
  const bulbMat = keep(new THREE.MeshBasicMaterial({ color: "#ffe1a0" }));
  const lamp = (x, z) => {
    box(group, 0.06, WALL_H - 6.2, 0.06, PAL.trim, x, 6.2, z, { shadow: false });
    const shade = new THREE.Mesh(keep(new THREE.ConeGeometry(0.75, 0.7, 8, 1, true)), shadeMat);
    shade.position.set(x, 6.1, z);
    group.add(shade);
    const bulb = new THREE.Mesh(keep(new THREE.SphereGeometry(0.22, 8, 6)), bulbMat);
    bulb.position.set(x, 5.8, z);
    group.add(bulb);
  };
  TABLES.forEach((t) => lamp(t.x, t.z));
  lamp(-10, COUNTER.z + 0.6);
  lamp(-5.2, COUNTER.z + 0.6); // over the pastry case, clear of the barista's face at the machine and the hand-over spot
  // The trainers are flat cards turned to the camera, so a lamp behind one leaves it dark: the
  // lights that matter hang toward the front, and a warm fill lights the whole room evenly.
  const lights = [V(-6.5, 6.5, 8), V(6.5, 6.5, 8), V(-5, 6.5, 0)].map((p) => {
    const l = new THREE.PointLight("#ffc77a", 70, 30, 1.4);
    l.position.copy(p);
    group.add(l);
    return l;
  });
  const fill = new THREE.HemisphereLight("#ffe2b0", "#6a4428", 1);
  group.add(fill);

  const blocked = createBlocker({ tree: () => xmas.visible }); // no invisible tree to bump into
  const box3 = new THREE.Box3(V(ROOM.minX, 0, ROOM.minZ), V(ROOM.maxX, WALL_H, ROOM.maxZ));

  return {
    group,
    walk: [floor], // what the trainers stand on
    box: box3,
    blocked,
    door,
    seats: SEATS.map((b) => ({ ...b, y: 0 })), // { x, y, z, face }: two seats each, as main.js's benches
    seatBoxes,
    waiter: waiter.mesh, // main.js: "E: pedir um café" over him, and what he says
    barista: barista.mesh, // main.js: what she says
    cat: cat.mesh, // main.js: its depth and "E: fazer carinho"
    chalkboard: { x: B.x, z: B.z }, // main.js: E near it opens the "hoje estou..." board
    /** @param {number} n lines on today's board: that many lines of chalk (up to 7) */
    setChalk(n) {
      chalk.forEach((m, i) => (m.visible = i < n));
    },
    /**
     * night: 0 by day, 1 at night; taken(id): someone sits on that seat; tilt: the trainers' lean;
     * now: the room's clock in ms (the waiter and the cat: everyone sees the same)
     * @returns {{ brewing: boolean }} the espresso machine is steaming (src/cafe-sound.js hisses)
     */
    update(t, night, taken, tilt = 0, now = Date.now()) {
      const { steam } = barista.update(t, tilt);
      const w = waiterAt(now);
      waiter.mesh.position.set(w.x, STAND_Y, w.z);
      waiter.mesh.rotation.x = tilt * TILT;
      waiter.set(w.pose, w.dir, now);
      cloth.visible = w.pose === "wipe";
      cloth.position.x = w.x;
      const c = catAt(now);
      cat.mesh.position.set(c.x, 0, c.z);
      cat.mesh.rotation.set(tilt, 0, 0);
      cat.setPose(c.pose);
      cat.setDir(c.dir);
      cat.update(now);
      if (xmas.visible) {
        const blink = Math.floor(t * 1.5) % 2 === 0;
        bulbSets[0].visible = blink;
        bulbSets[1].visible = !blink;
      }
      winMat.color.setStyle("#1b2a52").lerp(new THREE.Color("#9fd0ff"), 1 - night);
      neonMat.opacity = 0.85 + 0.15 * Math.sin(t * 7) * Math.sin(t * 2.3);
      lightMat.color.setStyle(Math.sin(t * 3) > 0 ? "#ff5a3a" : "#7a2a1a");
      screenTex.offset.y = -((t * 0.04) % 1); // the code scrolls by
      lights.forEach((l) => (l.intensity = 50 + 40 * night));
      fill.intensity = 0.9 + 0.6 * night; // the night outside is darker than the day: the room makes up for it
      // each laptop opens when its seat is taken, and closes and goes away when it is free
      laptops.forEach((lap, id) => {
        const want = taken(id) ? 1 : 0;
        // the sitter covers the chair's back; but a trainer is drawn at the depth of the feet, and with the
        // table so close in front the top of the back came through the face, as a bar over the eyes
        chairBacks[id].visible = !want;
        const o = (lap.userData.open += (want - lap.userData.open) * 0.18);
        lap.visible = o > 0.02;
        lap.children[2].rotation.x = -0.28 + (1 - o) * 1.85; // the lid: shut flat on the keys when closed
        lap.scale.setScalar(1.3 * (0.6 + 0.4 * Math.min(1, o * 2))); // a bit bigger than life, to read at this distance
      });
      return { brewing: steam };
    },
    dispose() {
      barista.dispose();
      waiter.dispose();
      cat.dispose();
      group.removeFromParent();
      own.forEach((x) => x.dispose?.());
    },
  };
}
