// Life in the café, by the room's clock, so every player sees the same thing at the same moment with no
// message from the server (like the capybara): the waiter at the till, the café's cat, and what the
// waiter and the barista say now and then. Pure (the tests import it): src/cafe.js draws the waiter and
// the cat, src/main.js shows the lines and the E actions. The barista's own routine is src/barista.js.
import { COUNTER, TILL_X, ORDER_SPOT } from "./cafe-layout.js";

export { ORDER_SPOT };
export const ORDER_NEAR = 1.6;
export const CAT_PET_NEAR = 2.5;
// behind the counter, a step in front of the barista (src/barista.js), so the two never share a depth
export const WAITER_Z = COUNTER.z - COUNTER.d / 2 - 0.3;
const mod = (a, n) => ((a % n) + n) % n;

const facing = (dx, dz) => (Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? "right" : "left") : dz > 0 ? "down" : "up");
function at({ segs, total }, t) {
  const phase = mod(t, total);
  const seg = segs.find((s) => phase < s.start + s.ms) || segs[segs.length - 1];
  const k = Math.min(1, (phase - seg.start) / seg.ms);
  const x = seg.from.x + (seg.to.x - seg.from.x) * k,
    z = seg.from.z + (seg.to.z - seg.from.z) * k;
  return { x, z, pose: seg.pose, k, dir: seg.pose === "walk" ? facing(seg.to.x - seg.from.x, seg.to.z - seg.from.z) : seg.to.dir || "down" };
}
// A routine on one cycle: each step is "go to x, z, then do `pose` there until `until` ms into the cycle";
// the walk there starts when the step before ends (the first step's, when the last one's does).
function routine(steps, cycle, speed) {
  const segs = [];
  steps.forEach((s, i) => {
    const prev = steps[(i + steps.length - 1) % steps.length];
    const start = i ? prev.until : 0;
    const walk = (Math.hypot(s.x - prev.x, s.z - prev.z) / speed) * 1000;
    if (walk >= s.until - start) throw new Error(`no time to get to step ${i}`);
    if (walk > 0) segs.push({ start, ms: walk, pose: "walk", from: prev, to: s });
    segs.push({ start: start + walk, ms: s.until - start - walk, pose: s.pose, from: s, to: s });
  });
  if (steps.at(-1).until !== cycle) throw new Error("the last step ends the cycle");
  return { segs, total: cycle };
}
// A loop of steps, each `ms` long, with a walk between them; `pass` steps are only a corner to walk round.
function timeline(steps, speed) {
  const segs = [];
  let t = 0;
  steps.forEach((s, i) => {
    const prev = steps[(i + steps.length - 1) % steps.length];
    const walk = (Math.hypot(s.x - prev.x, s.z - prev.z) / speed) * 1000;
    if (walk > 0) segs.push({ start: t, ms: walk, pose: "walk", from: prev, to: s }), (t += walk);
    if (s.ms > 0) segs.push({ start: t, ms: s.ms, pose: s.pose, from: s, to: s }), (t += s.ms);
  });
  return { segs, total: t };
}

// The waiter keeps the till: he watches the room, wipes the counter beside it, and now and then turns
// to the espresso machine, where the barista works. He stays at his end: hers is from the machine to
// the hand-over spot (src/barista.js).
const W = (pose, x, until, dir) => ({ pose, x, z: WAITER_Z, until, ...(dir && { dir }) });
const WAITER = routine(
  [
    W("stand", TILL_X + 0.2, 12_000),
    W("wipe", 1, 20_000),
    W("stand", TILL_X + 0.2, 30_000),
    W("stand", TILL_X, 34_000, "left"),
    W("wipe", 0.7, 40_000),
  ],
  40_000,
  1.8,
);
/** @param {number} t the room's clock (ms) @returns {{x: number, z: number, pose: "stand" | "walk" | "wipe", dir: string, k: number}} */
export function waiterAt(t) {
  const w = at(WAITER, t);
  if (w.pose === "wipe") w.x += 0.4 * Math.sin(w.k * Math.PI * 6); // the cloth goes back and forth
  return w;
}

// The café's cat: naps on the rug in the middle of the room, goes to sit under the window (by the tree
// at Christmas) and under the chalkboard, and comes back; round the counter and the plant, not through.
const CAT = timeline(
  [
    { pose: "sit", x: 0, z: 1.5, ms: 80_000 },
    { pose: "pass", x: 0, z: -5.6, ms: 0 },
    { pose: "pass", x: 2.6, z: -6.2, ms: 0 },
    { pose: "sit", x: 2.6, z: -9.4, ms: 30_000 },
    { pose: "pass", x: 2.6, z: -6.2, ms: 0 },
    { pose: "pass", x: 8.5, z: -6.2, ms: 0 },
    { pose: "sit", x: 8.5, z: -7.2, ms: 45_000 },
    { pose: "pass", x: 8.5, z: -6.2, ms: 0 },
    { pose: "pass", x: 2.6, z: -6.2, ms: 0 },
    { pose: "pass", x: 0, z: -5.6, ms: 0 },
  ],
  1,
);
/** @param {number} t the room's clock (ms) @returns {{x: number, z: number, pose: "sit" | "walk", dir: string}} */
export const catAt = (t) => at(CAT, t);

// What the two at the counter say now and then (the same line for everyone, for a few seconds every
// minute or so), taking turns; and every third time one says something to the other, who answers.
export const SPEAKERS = ["barista", "waiter"];
export const CAFE_PHRASES = [
  "mais um café pra quem tá focando?",
  "o lofi de hoje tá bom, hein",
  "capricha nesse commit aí",
  "cuidado, tá quentinho",
  "pausa também é produtividade",
  "o especial de hoje: paciência com cobertura de foco",
  "quem pediu o café com bug? brincadeira",
  "bebe água também, viu",
  "essa música me lembra uma madrugada de deploy",
  "o gato manda dizer que o tapete é dele",
  "espresso duplo pra quem tá na reta final",
  "já fez uma pausa nos últimos 25 minutos?",
  "aqui o wifi é bom e o café é melhor",
  "cheirinho de café e de código novo",
  "sem pressa: o café espera você",
  "tem bolo na vitrine, só não conta pro gato",
  "chuva lá fora, café aqui dentro",
  "bom ver gente nova por aqui",
  "anota a ideia antes que ela fuja",
  "um café e um passo de cada vez",
  "respira. o bug não vai a lugar nenhum",
  "hoje eu tô no modo lofi também",
  "quem chegou primeiro hoje? eu, claro",
  "o segredo é moer na hora",
  "volta sempre, a mesa é sua",
];
export const CAFE_TALKS = [
  ["mais um espresso saindo!", "deixa que eu levo"],
  ["acabou o leite de aveia?", "tem mais na prateleira"],
  ["essa música é a minha favorita", "você fala isso de todas"],
  ["o gato dormiu no tapete de novo", "deixa ele, quem manda aqui é ele"],
  ["quem desenhou nesse latte?", "fui eu! é um coração... ou um gato"],
  ["pausa depois desse pedido?", "depois desse e do próximo"],
  ["viu o pessoal das mesas?", "vi, tão focados que nem piscam"],
];
const LINE_MS = 50_000;
const SHOW_MS = 6_000;
const REPLY_MS = 3_000; // the answer comes while the first line is still up
/**
 * @param {number} t the room's clock (ms)
 * @returns {{key: string, who: "barista" | "waiter", text: string} | null} the newest line being said now,
 *   if any; `key` changes with every line (main.js shows each once)
 */
export function cafeLine(t) {
  const id = Math.floor(t / LINE_MS);
  const into = t - id * LINE_MS;
  const who = SPEAKERS[mod(id, 2)]; // they take turns
  if (mod(id, 3) === 2) {
    const [say, answer] = CAFE_TALKS[mod(Math.floor(id / 3), CAFE_TALKS.length)];
    if (into < REPLY_MS) return { key: `${id}a`, who, text: say };
    if (into < REPLY_MS + SHOW_MS) return { key: `${id}b`, who: SPEAKERS[mod(id + 1, 2)], text: answer };
    return null;
  }
  if (into >= SHOW_MS) return null;
  return { key: String(id), who, text: CAFE_PHRASES[mod(id * 7, CAFE_PHRASES.length)] }; // 7 is coprime with 25: all of them come round
}

// for you only: the waiter's answer when you order, and the cat's when you pet it
export const ORDER_REPLIES = ["saindo um quentinho!", "um café caprichado pra você", "aqui está, com carinho", "cuidado que tá quente!"];
export const PET_PHRASES = ["*ronrona*", "mrrr...", "*se espreguiça e volta a cochilar*", "*pisca devagar pra você*", "miau (tradução: mais carinho)", "*rola de barriga pra cima*"];
