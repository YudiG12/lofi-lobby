// The mounts a trainer can ride (V, or the mount button in the top card). Pure data, so the tests and the
// drawing (src/mount.js) read the same list. Index 0 is "on foot"; the room keeps only the index
// (worker/mounts.js knows how many there are).
//
// All of them are original pixel-art animals of Brazil's fauna, drawn in code in the trainers' style:
// three tones lit from above, a darker outline, the same pixel size as the trainer sheets.

export const MOUNTS = [
  null, // on foot
  {
    id: "guara",
    name: "Lobo-guará",
    speed: 1.7, // times the walking speed (Shift still runs on top of it)
    legs: 9, // long legs: it stands tall
    body: { rx: 11, ry: 5 },
    head: "wolf",
    tail: "bushy",
    pal: {
      light: "#f39a55",
      base: "#d9692b",
      dark: "#a8471c",
      belly: "#f1c08a",
      leg: "#2a1f1c",
      legDark: "#14100f",
      accent: "#2a1f1c", // the mane along the neck
      ear: "#f6d2a8",
      tip: "#f4efe6", // the tail's tip and the throat
      nose: "#14100f",
      outline: "#3a1a0c",
      saddle: "#c8323c",
      saddleLight: "#e5575b",
      saddleTrim: "#f2c94c",
    },
  },
  {
    id: "onca",
    name: "Onça-pintada",
    speed: 1.6,
    legs: 7,
    body: { rx: 11, ry: 5 },
    head: "cat",
    tail: "long",
    spots: true,
    pal: {
      light: "#f6cf6a",
      base: "#e0a73a",
      dark: "#b37a22",
      belly: "#f7ecd2",
      leg: "#e0a73a",
      legDark: "#b37a22",
      accent: "#2b1d14", // the rosettes
      ear: "#2b1d14",
      tip: "#2b1d14",
      nose: "#c56b6b",
      outline: "#3d2410",
      saddle: "#2f6fc4",
      saddleLight: "#5a93dc",
      saddleTrim: "#f4f4f4",
    },
  },
  {
    id: "capivara",
    name: "Capivara",
    speed: 1.35,
    legs: 5, // short legs: you sit low
    body: { rx: 12, ry: 6 },
    head: "capy",
    tail: null,
    pal: {
      light: "#c08a55",
      base: "#9c6a3c",
      dark: "#74492a",
      belly: null,
      leg: "#74492a",
      legDark: "#55331d",
      accent: "#55331d",
      ear: "#55331d",
      tip: "#5a3a26", // the snout
      nose: "#1b1b24",
      outline: "#2e1c10",
      saddle: "#3f8f4a",
      saddleLight: "#62b26c",
      saddleTrim: "#f2c94c",
    },
  },
];

export const MOUNT_COUNT = MOUNTS.length; // with "on foot"

// what the room sent, as a mount index (anything else is on foot)
export const mountOf = (v) => (Number.isInteger(v) && v > 0 && v < MOUNT_COUNT ? v : 0);

// the next one for V: on foot -> each mount -> on foot
export const nextMount = (k) => (mountOf(k) + 1) % MOUNT_COUNT;
