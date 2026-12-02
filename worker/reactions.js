// Chat message reaction helpers with no storage or crypto in them, so the tests can import them.
// Stored messages keep internal reactor ids under `rx` ({ emoji: [actor, ...] }); only counts
// (`reactions`) and which emojis belong to the asking player (`mine`) ever leave the server.

export const REACTION_EMOJIS = ["heart", "laugh", "eyes", "coffee", "music"];
// Keeps worst-case 30-message history (30 * 5 * 30 reactor ids) safely under the 128 KiB DO storage limit.
export const MAX_REACTORS = 30;

const MSG_ID = /^[a-f0-9]{8}$/;

export const isReactionEmoji = (emoji) => typeof emoji === "string" && REACTION_EMOJIS.includes(emoji);
export const isMessageId = (mid) => typeof mid === "string" && MSG_ID.test(mid);

// An account keeps its reactions across reconnects; a guest is tracked by socket id.
export const reactionActor = (p) => (p?.acct != null ? "a:" + p.acct : p?.id ? "p:" + p.id : "");

export function reactionCounts(rx) {
  if (!rx || typeof rx !== "object") return undefined;
  let out;
  for (const emoji of REACTION_EMOJIS) {
    const list = rx[emoji];
    if (Array.isArray(list) && list.length > 0) {
      out ||= {};
      out[emoji] = list.length;
    }
  }
  return out;
}

export function reactionMine(rx, actor) {
  if (!actor || !rx || typeof rx !== "object") return undefined;
  let out;
  for (const emoji of REACTION_EMOJIS) {
    const list = rx[emoji];
    if (Array.isArray(list) && list.includes(actor)) {
      out ||= [];
      out.push(emoji);
    }
  }
  return out;
}

// A history message as a browser sees it: never internal reactor ids, only public counts and `mine`.
export function publicMessage(msg, actor) {
  if (!msg || typeof msg !== "object") return msg;
  const { rx, ...rest } = msg;
  const reactions = reactionCounts(rx);
  const mine = reactionMine(rx, actor);
  return { ...rest, ...(reactions && { reactions }), ...(mine && { mine }) };
}

// Toggle one player's reaction on a stored message without mutating the original object.
export function toggleReaction(msg, emoji, actor, maxReactors = MAX_REACTORS) {
  if (!msg || typeof msg !== "object" || !isReactionEmoji(emoji) || !actor) {
    return { changed: false, msg, reactions: reactionCounts(msg?.rx), mine: reactionMine(msg?.rx, actor) };
  }
  const prevRx = msg.rx && typeof msg.rx === "object" ? msg.rx : {};
  const list = Array.isArray(prevRx[emoji]) ? prevRx[emoji] : [];
  const has = list.includes(actor);
  if (!has && list.length >= maxReactors) {
    return { changed: false, msg, reactions: reactionCounts(prevRx), mine: reactionMine(prevRx, actor) };
  }
  const nextList = has ? list.filter((a) => a !== actor) : [...list, actor];
  const nextRx = {};
  for (const key of REACTION_EMOJIS) {
    const arr = key === emoji ? nextList : prevRx[key];
    if (Array.isArray(arr) && arr.length > 0) nextRx[key] = arr;
  }
  const hasAny = Object.keys(nextRx).length > 0;
  const { rx: _old, ...base } = msg;
  const nextMsg = hasAny ? { ...base, rx: nextRx } : base;
  return {
    changed: true,
    msg: nextMsg,
    reactions: reactionCounts(hasAny ? nextRx : undefined),
    mine: reactionMine(hasAny ? nextRx : undefined, actor),
  };
}
