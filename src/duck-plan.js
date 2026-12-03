// The duck fishing off the island's pier: what it is doing at a moment comes only from the room's
// clock (main.js passes roomNow()) and the room's shared hash, so everyone sees the same bite and
// the same catch, with no message. No three.js here, so the tests read the same plan the game uses.

export const DUCK_CYCLE = 45000; // a cast, a wait, a bite and what comes of it
export const BITE_MS = 2400; // the bobber dips and the rod bends
export const HOLD_MS = 3600; // the fish held up (let go after), or the empty hook looked at
const WAIT_MIN = 16000,
  WAIT_SPREAD = 20000; // the bite comes somewhere in here, a different moment every cycle
const BOB_MS = 900; // the bobber rocks on the water
const BLINK_EVERY = 4200,
  BLINK_MS = 160;

// frames of the sprite, in order (main.js and the art in src/duck.js share them)
export const FRAMES = ["wait", "waitLow", "blink", "biteDown", "biteUp", "catch", "miss"];

/**
 * @param {number} t the room's clock (ms)
 * @param {(a: number, b: number) => number} hash the room's shared hash (catHash): a non-negative integer
 * @returns {{ phase: "wait" | "bite" | "catch" | "miss", k: number }} k: ms since the phase began
 */
export function duckPhase(t, hash) {
  const n = Math.floor(t / DUCK_CYCLE),
    k = t - n * DUCK_CYCLE;
  const biteAt = WAIT_MIN + (hash(11, n) % WAIT_SPREAD);
  if (k < biteAt) return { phase: "wait", k };
  if (k < biteAt + BITE_MS) return { phase: "bite", k: k - biteAt };
  if (k < biteAt + BITE_MS + HOLD_MS) return { phase: hash(12, n) % 3 ? "catch" : "miss", k: k - biteAt - BITE_MS }; // one in three gets away
  return { phase: "wait", k: k - biteAt - BITE_MS - HOLD_MS }; // cast again
}

/**
 * The frame to show at a moment.
 * @param {number} t the room's clock (ms)
 * @param {(a: number, b: number) => number} hash
 * @returns {number} index into FRAMES
 */
export function duckFrame(t, hash) {
  const { phase, k } = duckPhase(t, hash);
  if (phase === "bite") return FRAMES.indexOf(Math.floor(k / 300) % 2 ? "biteUp" : "biteDown");
  if (phase !== "wait") return FRAMES.indexOf(phase);
  if (t % BLINK_EVERY < BLINK_MS) return FRAMES.indexOf("blink");
  return FRAMES.indexOf(Math.floor(t / BOB_MS) % 2 ? "waitLow" : "wait");
}

// ---- What it says (in a speech bubble, like the capybara and the cats) ----
// When it pulls up a fish, or the fish gets away: the room's clock picks the line, so everyone near
// the pond reads the same one at the same moment.
export const CATCH_PHRASES = [
  "Peguei! Vai pro changelog.",
  "Oi, amiguinho. Catch and release, igual exceção bem tratada.",
  "Pequeno, mas funciona em produção.",
  "Primeiro peixe da sprint. Bora comemorar com pão.",
  "Mais um pro placar do pato. Alguém aí pegou alguma coisa? Não? Ok.",
  "Viram isso? Não? Faço de novo daqui a pouco. Pra variar.",
  "Pato 1, humanos 0. Atualizando o placar.",
  "Esse eu vou soltar. Pra vocês terem alguma chance.",
];
export const MISS_PHRASES = [
  "…Era desse tamanho. Confia.",
  "Escapou. Vou marcar como 'não reproduzível'.",
  "Funcionou na minha vara, juro.",
  "Deixei escapar de propósito. Pra não humilhar ninguém.",
  "Esse eu deixei pra vocês. Mesmo assim ninguém vai pegar.",
];
// When you come near (only you read these)
export const NEAR_PHRASES = [
  "Shh. Os peixes tão em reunião. Volta depois da daily.",
  "Mesmo lugar de ontem. E de anteontem. Consistência é tudo.",
  "Pescar é igual debugar: fica parado, olhando, torcendo.",
  "Pode sentar. Só não faz barulho, que o peixe é tímido.",
  "Tô aqui desde o primeiro commit. Nunca pesquei nada grande.",
  "Quack. Isso foi um 'oi'. Educação de pato.",
  "Veio só olhar? Típico. Eu já tô no terceiro peixe.",
  "Você anda muito e pesca pouco. Anotei.",
  "Pode tirar foto. Pato profissional em ação.",
  "Ah, um turista. Aqui é área de profissional, viu?",
];
// When you come near with your line out
export const RIVAL_PHRASES = [
  "Concorrência. Respeito, mas não gosto.",
  "Sua boia tá torta. Não falei nada. Falei.",
  "Isca boa. Pena que o pescador…",
  "Placar de hoje: pato muito, você pouco.",
  "Pode pescar aí. Os peixes bons tão do meu lado.",
  "Aposto que eu fisgo primeiro. Aposto pão.",
  "Pescando com essa técnica? Corajoso.",
];
// When you pull up a fish near it
export const YOUR_CATCH_PHRASES = [
  "Bela pescada. Tô feliz por você. Por fora.",
  "Sorte de principiante. Anotado.",
  "Esse aí eu soltei ontem. De nada.",
  "Pequeno, né? Não, tá ótimo. Pra você.",
  "Parabéns. Agora só faltam uns quinhentos pra me alcançar.",
  "Hm. Até que não foi ruim. Não conta pra ninguém que eu disse isso.",
];
export const NIGHT_PHRASES = [
  "Pescaria noturna. Igual hotfix: ninguém vê, mas acontece.",
  "Só mais um arremesso. Disse isso há três horas.",
  "Você tá acordado essa hora e ainda não pegou nada? Eu, hein.",
];
export const RAIN_PHRASES = ["Chuva é ótimo pra pescar. Péssimo pras penas.", "Molhado eu já tô. Você que tá reclamando."];
export const ICE_PHRASES = [
  "Furei o gelo. Literalmente. Socialmente nunca consegui.",
  "Pé gelado, coração quentinho. Mentira, tá tudo gelado.",
  "Pedi uma vara nova pro Papai Noel. Ganhei um gorro. Aceito.",
  "Os peixes tão lá embaixo, de férias até janeiro.",
  "Pescar no gelo é fácil. Pra mim. Pra você eu não sei.",
];
// In December the frog sleeps on its rock under the snow; the duck has opinions
export const FROG_ASLEEP_PHRASES = [
  "O sapo? Hibernando. Amador.",
  "Ele congela todo ano. Eu fico aqui pescando. Cada um com sua estratégia.",
  "Shh, o sapo tá dormindo. Brincadeira, pode gritar, ele não acorda até março.",
  "O sapo tirou férias até a primavera. Fiquei com o lago todo. Melhor Natal.",
  "Ronca, né? Imagina dividir pedra com isso.",
];

/**
 * The line it says when a fish bites and comes up (or doesn't), the same for everyone.
 * @param {number} t the room's clock (ms)
 * @param {(a: number, b: number) => number} hash
 * @returns {{ cycle: number, text: string } | null} null outside a catch or a miss
 */
export function duckShout(t, hash) {
  const { phase } = duckPhase(t, hash);
  if (phase !== "catch" && phase !== "miss") return null;
  const cycle = Math.floor(t / DUCK_CYCLE);
  const list = phase === "catch" ? CATCH_PHRASES : MISS_PHRASES;
  return { cycle, text: list[hash(13, cycle) % list.length] };
}

/**
 * The lines it could say to you as you come near, by what is going on.
 * @param {{ fishing?: boolean, night?: boolean, raining?: boolean, frozen?: boolean }} o
 * @returns {string[]}
 */
export function nearPhrases({ fishing, night, raining, frozen } = {}) {
  if (fishing) return RIVAL_PHRASES;
  return [...NEAR_PHRASES, ...(frozen ? [...ICE_PHRASES, ...FROG_ASLEEP_PHRASES] : []), ...(night ? NIGHT_PHRASES : []), ...(raining && !frozen ? RAIN_PHRASES : [])];
}
