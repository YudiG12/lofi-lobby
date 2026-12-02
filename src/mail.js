// The town's mail: press E at a mailbox in front of a house to open your own box (everyone sees their own,
// whichever mailbox they use). Letters go from account to account and wait in the box until they are read,
// and after (ADR 029). The room keeps them (worker/mail.js); the rules are in src/mail-rules.js.
//
// Three pages: "inbox" (envelopes, new ones sealed), "sent" and "write" (to someone online, a friend or
// anyone found by name or #number, on one of the PAPERS). Sending folds the letter into an envelope that
// is sealed and flies off; opening one breaks the seal and the letter slides out.
import * as THREE from "three";
import "./mail.css";
import { LETTER_MAX, PAPERS, cleanLetter, letterDate, paperOf, statusOf } from "./mail-rules.js";

export const MAIL_NEAR = 3.2; // how close to a mailbox for the "check your mail" prompt

const $ = (tag, cls = "", text = "") => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
};
const button = (cls, text, onClick) => {
  const b = $("button", cls, text);
  b.type = "button";
  b.addEventListener("click", onClick);
  return b;
};
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms) => new Promise((r) => setTimeout(r, REDUCED.matches ? Math.min(ms, 150) : ms));

/**
 * A little red flag on the side of a mailbox, raised while letters wait (only in your browser: it is your box).
 * @param {THREE.Object3D} parent  the scene to put it in
 * @param {THREE.Box3} box  the mailbox's bounds in world space
 */
export function mailFlag(parent, box) {
  const g = new THREE.Group();
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  // on the long side's end, out to the right of the box
  const alongX = size.x >= size.z;
  g.position.set(alongX ? c.x : box.max.x + 0.1, box.max.y - size.y * 0.45, alongX ? box.max.z + 0.1 : c.z);
  // a chunky flag that reads from the game's high camera; a little glow so it shows at night too
  const red = new THREE.MeshLambertMaterial({ color: "#ff3b2a", emissive: "#7a0f08", flatShading: true });
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.12), new THREE.MeshLambertMaterial({ color: "#2e2e34" }));
  pole.position.y = 0.65;
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.7), red);
  flag.position.set(0, 1.05, 0.38);
  const arm = new THREE.Group(); // tilts about its own x: up, or lying along the box
  arm.add(pole, flag);
  const yaw = new THREE.Group();
  yaw.add(arm);
  if (!alongX) yaw.rotation.y = Math.PI / 2;
  g.add(yaw);
  parent.add(g);
  let up = false;
  let t = 0;
  return {
    root: g,
    set(on) { up = on; },
    /** down: lying along the box; up: standing, with a little wave while it waits */
    update(dt) {
      const target = up ? 0 : -Math.PI / 2;
      t += dt;
      arm.rotation.x += (target - arm.rotation.x) * Math.min(1, dt * 6);
      flag.rotation.z = up ? Math.sin(t * 5) * 0.12 : 0;
    },
  };
}

/**
 * The mailbox screen.
 * @param {object} game
 * @param {(msg: object) => boolean} game.send
 * @param {(text: string) => void} game.say  a line in the chat
 * @param {() => number} game.myAccount  -1 for a guest
 * @param {() => void} game.login
 * @param {() => {n: number, name: string, color: string}[]} game.online  trainers here now, with an account
 * @param {() => {n: number, name: string, color: string, online: boolean}[]} game.friends
 * @param {(n: number) => void} game.openProfile
 * @param {(unread: number) => void} game.onUnread  the flags, the badge
 */
export function setupMail(game) {
  const panel = $("div");
  panel.id = "mail";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "your mailbox");
  const box = $("div", "box");
  const close = button("close", "×", () => hide());
  close.setAttribute("aria-label", "close");
  const head = $("header");
  const title = $("h2", "", "Mailbox");
  const plate = $("p", "plate");
  const tabs = $("nav");
  const tabBtn = {};
  for (const [id, label] of [["inbox", "inbox"], ["sent", "sent"], ["write", "write"]]) {
    tabBtn[id] = button("", label, () => go(id));
    tabBtn[id].dataset.page = id;
    tabs.append(tabBtn[id]);
  }
  head.append(title, plate, tabs);
  const body = $("div", "body");
  box.append(close, head, body);
  panel.append(box);
  const stage = $("div", "mail-stage"); // the animations play here, over everything
  stage.hidden = true;
  document.body.append(panel, stage);
  panel.addEventListener("click", (e) => e.target === panel && hide());

  let page = "inbox";
  let data = { inbox: [], sent: [], blocked: [], unread: 0 };
  let loaded = false;
  let reading = null; // the letter open on screen
  let draft = { to: null, paper: PAPERS[0].id, text: "", replyTo: null, quote: null };
  let found = [];
  let busy = false;

  function setUnread(n) {
    data.unread = n;
    game.onUnread(n);
    tabBtn.inbox.textContent = n ? `inbox · ${n} new` : "inbox";
  }

  function go(id) {
    page = id;
    reading = null;
    draw();
    body.scrollTop = 0;
  }

  // ---- inbox and sent: one envelope per letter ----
  function envelope(l, sent) {
    const st = statusOf(l);
    const el = button(`env paper-${paperOf(l.paper)} ${sent ? "out" : st}`, "", () => open(l, el));
    const who = $("span", "who", sent ? `to ${l.toName}` : l.fromName);
    who.style.setProperty("--c", (sent ? l.toColor : l.fromColor) || "#3d3a52");
    const num = $("span", "num", `#${sent ? l.to : l.from}`);
    const when = $("span", "when", letterDate(l.at));
    const pill = $("span", `pill ${sent ? "sent-" + st : st}`, sent ? (st === "new" ? "delivered" : "opened") : st);
    const seal = $("span", "seal");
    el.append(seal, who, num, when, pill);
    el.title = sent ? `your letter to ${l.toName}` : `a letter from ${l.fromName}`;
    return el;
  }
  function list(letters, sent) {
    const wrap = $("div", "list");
    if (!letters.length) {
      wrap.append($("p", "empty", sent ? "you haven't sent any letters yet." : "your mailbox is empty. letters wait here for you, even when you are away."));
      if (!sent) wrap.append(button("cta", "write a letter", () => go("write")));
    }
    for (const l of letters) wrap.append(envelope(l, sent));
    return wrap;
  }

  // ---- one letter, on its paper ----
  function sheet(l, { sent }) {
    const s = $("article", `sheet paper-${paperOf(l.paper)}`);
    const meta = $("div", "meta");
    const from = $("p", "", "");
    from.append($("b", "", "from "), person(l.from, l.fromName, l.fromColor));
    const to = $("p", "", "");
    to.append($("b", "", "to "), person(l.to, l.toName, l.toColor));
    meta.append(from, to, $("p", "date", letterDate(l.at)));
    if (l.openedAt) meta.append($("p", "date", `opened ${letterDate(l.openedAt)}`));
    else if (sent) meta.append($("p", "date", "not opened yet"));
    const text = $("div", "text");
    text.textContent = l.text ?? "";
    s.append(meta, text);
    if (l.replyTo) s.append($("p", "re", "↩ a reply to your letter"));
    return s;
  }
  function person(n, name, color) {
    const b = button("person", `${name} #${n}`, () => game.openProfile(n));
    b.style.setProperty("--c", color || "#3d3a52");
    return b;
  }
  function drawLetter() {
    const l = reading;
    const sent = l.from === game.myAccount();
    const wrap = $("div", "reading");
    const bar = $("div", "bar");
    bar.append(button("ghost", "← back", () => go(sent ? "sent" : "inbox")));
    if (!sent) {
      bar.append(button("primary", "reply", () => reply(l)));
      const blocked = data.blocked.includes(l.from);
      bar.append(button("ghost", blocked ? "take their letters again" : "block sender", () => {
        if (!blocked && !confirm(`take no more letters from ${l.fromName}?`)) return;
        game.send({ t: "mail-block", n: l.from, on: !blocked });
      }));
    }
    bar.append(button("ghost danger", "delete", () => {
      if (!confirm(sent ? "clear this letter from your sent letters? (they keep their copy)" : "delete this letter? it can't be brought back.")) return;
      game.send({ t: "mail-delete", id: l.id });
      go(sent ? "sent" : "inbox");
    }));
    wrap.append(bar, sheet(l, { sent }));
    return wrap;
  }
  function reply(l) {
    draft = { to: { n: l.from, name: l.fromName, color: l.fromColor }, paper: draft.paper, text: "", replyTo: l.id, quote: l.text || "" };
    go("write");
  }

  // ---- write ----
  function drawWrite() {
    const w = $("div", "write");
    const toRow = $("div", "to");
    toRow.append($("b", "", "to"));
    if (draft.to) {
      const chip = $("span", "chip on", `${draft.to.name} #${draft.to.n}`);
      chip.style.setProperty("--c", draft.to.color || "#3d3a52");
      chip.append(button("x", "×", () => ((draft.to = null), (draft.replyTo = null), (draft.quote = null), draw())));
      toRow.append(chip);
    } else {
      const pick = $("div", "pick");
      const me = game.myAccount();
      const seen = new Set([me]);
      const group = (label, people) => {
        const shown = people.filter((p) => p.n >= 0 && !seen.has(p.n) && seen.add(p.n));
        if (!shown.length) return;
        const g = $("div", "group");
        g.append($("small", "", label));
        for (const p of shown) {
          const c = button("chip", `${p.name} #${p.n}`, () => ((draft.to = p), draw()));
          c.style.setProperty("--c", p.color || "#3d3a52");
          if (p.online) c.classList.add("live");
          g.append(c);
        }
        pick.append(g);
      };
      group("online now", game.online());
      group("friends", game.friends());
      const search = $("input");
      search.type = "search";
      search.placeholder = "find a trainer by name or #number";
      search.maxLength = 20;
      search.autocomplete = "off";
      let timer = 0;
      search.addEventListener("input", () => {
        clearTimeout(timer);
        const q = search.value.trim();
        if (q.length < 1) return ((found = []), drawFound());
        timer = setTimeout(() => game.send({ t: "mail-find", q }), 250);
      });
      const results = $("div", "group found");
      function drawFound() {
        results.replaceChildren();
        for (const p of found.filter((x) => x.n !== me)) {
          const c = button("chip", `${p.name} #${p.n}`, () => ((draft.to = p), (found = []), draw()));
          c.style.setProperty("--c", p.color || "#3d3a52");
          results.append(c);
        }
      }
      drawFoundNow = drawFound;
      drawFound();
      pick.append(search, results);
      toRow.append(pick);
    }
    const papers = $("div", "papers");
    papers.append($("b", "", "paper"));
    for (const p of PAPERS) {
      const b = button(`swatch paper-${p.id}${draft.paper === p.id ? " on" : ""}`, "", () => {
        draft.paper = p.id;
        page_.className = `sheet page paper-${p.id}`;
        for (const s of papers.querySelectorAll(".swatch")) s.classList.toggle("on", s === b);
      });
      b.title = p.label;
      b.setAttribute("aria-label", `${p.label} paper`);
      papers.append(b);
    }
    const page_ = $("div", `sheet page paper-${draft.paper}`);
    const area = $("textarea");
    area.maxLength = LETTER_MAX;
    area.placeholder = draft.to ? `dear ${draft.to.name},` : "dear ...,";
    area.value = draft.text;
    const count = $("small", "count");
    const counted = () => (count.textContent = `${area.value.length}/${LETTER_MAX}`);
    area.addEventListener("input", () => ((draft.text = area.value), counted()));
    // typing here is not walking
    area.addEventListener("keydown", (e) => e.stopPropagation());
    counted();
    page_.append(area, count);
    if (draft.quote) {
      const q = $("blockquote", "quote");
      q.textContent = draft.quote;
      page_.append(q);
    }
    const send = button("primary send", "seal & send ✉", () => submit(area));
    send.disabled = !draft.to || busy;
    w.append(toRow, papers, page_, send);
    queueMicrotask(() => draft.to && !matchMedia("(pointer: coarse)").matches && area.focus());
    return w;
  }
  let drawFoundNow = () => {};

  function submit(area) {
    const text = cleanLetter(area.value);
    if (!draft.to || busy) return;
    if (!text.trim()) return game.say("write something first");
    if (!game.send({ t: "mail-send", to: draft.to.n, paper: draft.paper, text, replyTo: draft.replyTo })) return game.say("you are offline: the letter was not sent");
    busy = true;
    pending = { text, paper: draft.paper, to: draft.to };
    draw();
  }
  let pending = null;

  // ---- the animations ----
  // sending: the page folds, slides into an envelope, the flap shuts, a wax seal stamps it, it flies off
  async function playSend(paper, toName) {
    stage.hidden = false;
    stage.className = "mail-stage send";
    const env = envelopeArt(paper);
    const page = $("div", `fly-page paper-${paper}`);
    const note = $("p", "done", `letter sent to ${toName}! ✉`);
    stage.replaceChildren(env.root, page, note);
    await wait(30);
    stage.classList.add("fold");
    await wait(600);
    stage.classList.add("tuck");
    await wait(550);
    stage.classList.add("shut");
    await wait(380);
    stage.classList.add("seal");
    await wait(450);
    stage.classList.add("fly");
    await wait(900);
    stage.hidden = true;
    stage.replaceChildren();
  }
  // opening: the envelope wiggles, the seal breaks, the flap opens and the letter rises, with hearts and stars
  async function playOpen(paper, from) {
    stage.hidden = false;
    stage.className = "mail-stage open";
    const env = envelopeArt(paper, from);
    const page = $("div", `rise-page paper-${paper}`);
    const burst = $("div", "burst");
    for (let i = 0; i < 14; i++) {
      const s = $("i", "", i % 3 ? "★" : "♥");
      s.style.setProperty("--a", `${(i / 14) * 360 + Math.random() * 20}deg`);
      s.style.setProperty("--d", `${90 + Math.random() * 90}px`);
      s.style.setProperty("--h", `${[350, 45, 200, 320][i % 4]}`);
      burst.append(s);
    }
    stage.replaceChildren(env.root, page, burst);
    await wait(30);
    stage.classList.add("wiggle");
    await wait(520);
    stage.classList.add("unseal");
    await wait(380);
    stage.classList.add("rise");
    await wait(750);
    stage.classList.add("gone");
    await wait(250);
    stage.hidden = true;
    stage.replaceChildren();
  }
  function envelopeArt(paper, from = "") {
    const root = $("div", `envelope paper-${paper}`);
    const back = $("div", "back");
    const front = $("div", "front");
    if (from) front.append($("span", "addr", from));
    const flap = $("div", "flap");
    const seal = $("div", "wax", "♥");
    root.append(back, front, flap, seal);
    return { root };
  }

  async function open(l, el) {
    if (l.to === game.myAccount() && statusOf(l) === "new") {
      el?.classList.add("tearing");
      game.send({ t: "mail-open", id: l.id });
      await playOpen(paperOf(l.paper), l.fromName);
      return; // the letter is drawn when its text comes ("mail-letter")
    }
    reading = l;
    draw();
  }

  function draw() {
    for (const [id, b] of Object.entries(tabBtn)) b.classList.toggle("on", id === page && !reading);
    const me = game.myAccount();
    plate.textContent = me >= 0 ? `box of trainer #${me}` : "";
    body.replaceChildren();
    if (me < 0) {
      const p = $("div", "guest");
      p.append($("p", "", "the mail is for trainers with an account: letters are kept for you, and only you can open yours."),
        button("primary", "log in with github", () => (hide(), game.login())));
      body.append(p);
      tabs.hidden = true;
      return;
    }
    tabs.hidden = false;
    if (!loaded) return body.append($("p", "empty", "opening the box..."));
    if (reading) body.append(drawLetter());
    else if (page === "inbox") body.append(list(data.inbox, false));
    else if (page === "sent") body.append(list(data.sent, true));
    else body.append(drawWrite());
  }

  function show() {
    panel.hidden = false;
    if (game.myAccount() >= 0) game.send({ t: "mail-box" });
    if (page === "write" && !draft.to) page = "inbox";
    reading = null;
    draw();
  }
  function hide() {
    panel.hidden = true;
    reading = null;
    document.activeElement?.blur?.();
  }

  return {
    show,
    hide,
    isOpen: () => !panel.hidden,
    /** writing a letter: the game's keys wait */
    typing: () => !panel.hidden && document.activeElement?.closest?.("#mail") && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName),
    /** A message from the room. @returns {boolean} it was the mail's */
    onMessage(m) {
      if (m.t === "mail-box") {
        data = { inbox: m.inbox || [], sent: m.sent || [], blocked: m.blocked || [], unread: m.unread | 0 };
        loaded = true;
        setUnread(data.unread);
        if (reading) reading = [...data.inbox, ...data.sent].find((l) => l.id === reading.id) || null;
        if (!panel.hidden && page !== "write") draw();
        else if (!panel.hidden && reading === null && page === "write") {} // keep the draft as it is
      } else if (m.t === "mail-letter") {
        const l = m.letter;
        for (const k of ["inbox", "sent"]) data[k] = data[k].map((x) => (x.id === l.id ? l : x));
        if (!panel.hidden) ((reading = l), draw(), (body.scrollTop = 0));
      } else if (m.t === "mail-unread") setUnread(m.unread | 0);
      else if (m.t === "mail-new") {
        setUnread(m.unread | 0);
        game.say(`📬 ${m.fromName} #${m.from} sent you a letter: it is waiting at a mailbox`);
        if (!panel.hidden) game.send({ t: "mail-box" });
      } else if (m.t === "mail-sent") {
        const p = pending;
        pending = null;
        draft = { to: null, paper: draft.paper, text: "", replyTo: null, quote: null };
        game.send({ t: "mail-box" });
        page = "sent";
        playSend(p?.paper || "lined", m.toName).then(() => ((busy = false), draw()));
      } else if (m.t === "mail-find") {
        found = Array.isArray(m.found) ? m.found : [];
        drawFoundNow();
      } else if (m.t === "mail-error") {
        busy = false;
        pending = null;
        game.say(m.msg);
        if (!panel.hidden) draw();
      } else if (m.t === "account" && m.n < 0) {
        data = { inbox: [], sent: [], blocked: [], unread: 0 };
        loaded = false;
        setUnread(0);
        if (!panel.hidden) draw();
        return false; // the account is social.js's too
      } else return false;
      return true;
    },
  };
}
