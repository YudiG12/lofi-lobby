// Playable trainer definitions shared between the 3D client, message wall and Worker room.
// Existing "male" (Lucas) and "female" (Dawn) keep their legacy ids for D1 accounts,
// saved localStorage preferences, Analytics stats and existing wall notes.

export const TRAINERS = [
  { id: "male", label: "Lucas", sheet: "/assets/personagens/male-character.png", defaultCap: 0, female: false },
  { id: "female", label: "Dawn", sheet: "/assets/personagens/female-character.png", defaultCap: 4, female: true },
  { id: "ethan", label: "Ethan", sheet: "/assets/personagens/ethan.png", defaultCap: -1, female: false },
  { id: "lyra", label: "Lyra", sheet: "/assets/personagens/lyra.png", defaultCap: 4, female: true },
  { id: "hilbert", label: "Hilbert", sheet: "/assets/personagens/hilbert.png", defaultCap: 0, female: false },
  { id: "brendan", label: "Brendan", sheet: "/assets/personagens/brendan.png", defaultCap: 4, female: false },
  { id: "may", label: "May", sheet: "/assets/personagens/may.png", defaultCap: 0, female: true },
  { id: "custom", label: "Custom", sheet: "/assets/personagens/custom.png", defaultCap: -1, female: false },
];

export const TRAINER_IDS = TRAINERS.map((t) => t.id);

const BY_ID = new Map(TRAINERS.map((t) => [t.id, t]));

/** Normalize any incoming trainer/gender value to a known trainer id (defaults to "male"). */
export const normalizeTrainer = (g) => (BY_ID.has(g) ? g : "male");

/** Look up trainer metadata by id (falling back to the default trainer). */
export const trainerMeta = (g) => BY_ID.get(normalizeTrainer(g));

/** Whether the trainer uses feminine styling (e.g., wall badge symbol). */
export const isFemaleTrainer = (g) => !!trainerMeta(g).female;
