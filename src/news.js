// The Lobby Gazette: a newsstand in the town, by the pond, where you read what is new in the game (each
// merged pull request, with a link to it and to its author's profile in the game, or on GitHub without
// an account) and who contributed the most. Press E at the stand to open the paper. The room serves it
// at GET /api/news and says { t: "news" } when it changes (worker/news.js, ADR 022). A gold
// marker turns over the stand while there is something you haven't read.
import * as THREE from "three";
import "./news.css";

export const NEWS_NEAR = 5.5; // how close you need to be for the "read the news" prompt (the wall's range)

// ---- the stand (built in code, like the message wall) ----
const lambert = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true });
const INK = "#22303c",
  CREAM = "#efe6cf",
  RED = "#a8322d";
// a small canvas as a texture: the sign and the front pages pinned on the stand
function drawn(w, h, draw) {
  const cv = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(cv.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}
const signTex = () =>
  drawn(128, 40, (c, w, h) => {
    c.fillStyle = RED;
    c.fillRect(0, 0, w, h);
    c.strokeStyle = CREAM;
    c.lineWidth = 2;
    c.strokeRect(4, 4, w - 8, h - 8);
    c.fillStyle = CREAM;
    c.font = "bold 24px Georgia, serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("NEWS", w / 2, h / 2 + 1);
  });
const pageTex = () =>
  drawn(128, 88, (c, w, h) => {
    // three front pages side by side: a masthead, a picture and lines of print
    c.fillStyle = INK;
    c.fillRect(0, 0, w, h);
    for (let p = 0; p < 3; p++) {
      const x = 4 + p * 42;
      c.fillStyle = CREAM;
      c.fillRect(x, 5, 36, 78);
      c.fillStyle = "#2b2622";
      c.fillRect(x + 4, 9, 28, 6);
      c.fillRect(x + 4, 17, 28, 1);
      c.fillStyle = p === 1 ? RED : "#8a8172";
      c.fillRect(x + 4, 21, 28, 18);
      c.fillStyle = "#6f675b";
      for (let l = 0; l < 9; l++) c.fillRect(x + 4, 43 + l * 4, l % 4 === 3 ? 18 : 28, 2);
    }
  });

/**
 * The newsstand: a counter with stacks of papers, a back wall with front pages, a striped awning and a sign.
 * @param {THREE.Object3D} parent
 * @returns {{ root: THREE.Group, marker: THREE.Mesh, light: THREE.PointLight }} `marker` is the "something new" sign over it
 */
export function createNewsstand(parent) {
  const g = new THREE.Group();
  const ink = lambert(INK),
    cream = lambert(CREAM),
    wood = lambert("#8a6a44"),
    darkWood = lambert("#5d4630");
  const box = (w, h, d, m, x, y, z, shadow = true) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };
  box(4, 1.5, 1.3, ink, 0, 0.75, 0.1); // the counter
  box(4.3, 0.18, 1.6, wood, 0, 1.59, 0.15); // its top
  box(4, 3.7, 0.25, ink, 0, 3.35, -0.5); // the back wall
  for (const x of [-1.95, 1.95]) box(0.25, 5.2, 0.25, darkWood, x, 2.6, 0.75); // the awning's posts
  // the front pages and the sign glow a little, like a lit shop front: the stand reads at night too
  const lit = (map, glow) => new THREE.MeshLambertMaterial({ map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: glow });
  const pages = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.4), lit(pageTex(), 0.7));
  pages.position.set(0, 3.5, -0.36);
  g.add(pages);
  // the awning: cream and ink stripes, leaning down toward the front
  const awning = new THREE.Group();
  for (let k = 0; k < 7; k++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 2.4), k % 2 ? ink : cream);
    strip.position.x = (k - 3) * 0.68;
    strip.castShadow = true;
    awning.add(strip);
  }
  awning.position.set(0, 5.35, 0.3);
  awning.rotation.x = 0.26;
  g.add(awning);
  box(2.9, 0.95, 0.2, darkWood, 0, 6.25, -0.2);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.8), lit(signTex(), 0.9));
  sign.position.set(0, 6.25, -0.09);
  g.add(sign);
  // stacks of today's paper on the counter
  // a lantern under the awning, over the counter
  box(0.08, 0.5, 0.08, darkWood, 0, 4.85, 0.6, false);
  box(0.42, 0.42, 0.42, new THREE.MeshBasicMaterial({ color: "#ffdf7a" }), 0, 4.45, 0.6, false);
  for (const [x, h] of [[-1.25, 0.34], [0, 0.22], [1.25, 0.42]]) {
    box(0.95, h, 0.7, cream, x, 1.68 + h / 2, 0.3, false);
    box(0.7, 0.02, 0.12, ink, x, 1.69 + h, 0.12, false); // the masthead on the top copy
  }
  const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.42), new THREE.MeshBasicMaterial({ color: "#ffc95a" }));
  marker.position.y = 7.7;
  marker.visible = false;
  g.add(marker);
  // the lantern's light: warm, on the counter and whoever stands in front; no shadow (the game dims it by day)
  const light = new THREE.PointLight("#ffc95a", 0, 13, 1.5);
  light.position.set(0, 4.3, 1.6);
  light.castShadow = false;
  g.add(light);
  parent.add(g);
  return { root: g, marker, light };
}

// ---- the paper ----
const $ = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};
const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
const REPO = /^[\w.-]{1,100}\/[\w.-]{1,100}$/;
let resized = true; // the site's image transformations answered so far (asked again in the next visit)
try { resized = sessionStorage.getItem("news-resize") !== "0"; } catch {}
const SECTIONS = ["new", "repairs", "faster", "behind the scenes"]; // prSection in worker/news.js
const BANNER = /^https:\/\/(github\.com|user-images\.githubusercontent\.com)\/[\w./-]{1,300}$/; // the room already checked it (worker/news.js)

// "3 hours ago", "2 days ago", or the date once it is old
export function ago(at, now = Date.now()) {
  const s = Math.max(0, (now - at) / 1000);
  if (s < 60) return "just now";
  const [n, unit] = s < 3600 ? [s / 60, "minute"] : s < 86400 ? [s / 3600, "hour"] : s < 86400 * 30 ? [s / 86400, "day"] : [0, ""];
  if (!unit) return new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const k = Math.floor(n);
  return `${k} ${unit}${k === 1 ? "" : "s"} ago`;
}

export const stampedBy = (n) => (n > 0 ? `stamped by ${n} reader${n === 1 ? "" : "s"}` : "no stamps yet");
export const CARDS = 11; // the headline and the cards with a banner; the rest are one line each

/**
 * @param {{ openProfile: (n: number) => void,
 *   showPrs: (el: HTMLElement, prs: number) => void, onUnseen?: (unseen: boolean) => void,
 *   send?: (msg: object) => boolean, myAccount?: () => number, login?: () => void }} deps
 *   showPrs draws the contributor badge (the ball of their tier and the count), as over a name
 */
export function setupNews({ openProfile, showPrs, onUnseen = () => {}, send = () => false, myAccount = () => -1, login = () => {} }) {
  const panel = $("div");
  panel.id = "news";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "the lobby gazette");
  const sheet = $("div", "sheet");
  const close = $("button", "close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "close");
  // the masthead: the paper's name between rules, and the issue line under it
  const mast = $("header");
  const issue = $("p", "issue");
  mast.append($("p", "kicker", "all the news that fits the lobby"), $("h2", "", "The Lobby Gazette"), issue);
  // the paper's two pages: the news, and the ranking of who built the game
  let page = "news";
  const pages = $("nav");
  for (const [id, label] of [["news", "front page"], ["soon", "coming soon"], ["top", "top contributors"]]) {
    const b = $("button", "", label);
    b.type = "button";
    b.dataset.page = id;
    b.addEventListener("click", () => ((page = id), draw(), (body.scrollTop = 0)));
    pages.append(b);
  }
  mast.append(pages);
  const body = $("div", "body");
  sheet.append(close, mast, body);
  panel.append(sheet);
  document.body.append(panel);
  let data = { repo: "", prs: [], top: [], open: [] };
  let mine = new Set();
  const stampViews = new Map(); // pull request -> redraws of its stamp
  let seen = 0;
  try { seen = Number(localStorage.getItem("news-seen")) || 0; } catch {}
  const newest = () => data.prs[0]?.at || 0;
  const mark = () => onUnseen(newest() > seen && panel.hidden);

  // keepOrder: the paper is open and read again in the background; the new ranking waits for the next opening
  async function load(keepOrder = false) {
    try {
      const r = await fetch("/api/news", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      const old = data.open;
      data = {
        repo: typeof d.repo === "string" && REPO.test(d.repo) ? d.repo : "",
        prs: Array.isArray(d.prs) ? d.prs.filter((p) => LOGIN.test(p?.login) && Number.isSafeInteger(p?.n)) : [],
        top: Array.isArray(d.top) ? d.top.filter((c) => LOGIN.test(c?.login) && Array.isArray(c?.list)) : [],
        open: Array.isArray(d.open)
          ? d.open.filter((p) => LOGIN.test(p?.login) && Number.isSafeInteger(p?.n) && typeof p.title === "string" && Number.isFinite(p.at))
              .map((p) => ({ ...p, stamps: Number.isSafeInteger(p.stamps) && p.stamps > 0 ? p.stamps : 0, hot: p.hot === true }))
          : [],
      };
      if (keepOrder && !panel.hidden) {
        const before = new Map(old.map((p, i) => [p.n, i]));
        const at = (p, i) => (before.has(p.n) ? before.get(p.n) : before.size + i);
        data.open = data.open.map((p, i) => [at(p, i), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
      }
      mark();
      if (!panel.hidden) draw();
    } catch {}
  }

  // a story: one merged pull request. The headline goes to the pull request; the byline and the picture
  // to its author's profile in the game (or on GitHub, without an account)
  // someone's name or picture: a button to their profile in the game, or a link to GitHub without an account
  function person(who, cls, child) {
    const account = Number.isSafeInteger(who.account) && who.account >= 0 ? who.account : -1;
    const el = account >= 0 ? $("button", cls) : $("a", cls);
    if (account >= 0) {
      el.type = "button";
      el.title = `@${who.login}'s profile in the game`;
      el.addEventListener("click", () => openProfile(account));
    } else {
      el.href = `https://github.com/${who.login}`;
      el.target = "_blank";
      el.rel = "noopener noreferrer";
      el.title = `@${who.login} on GitHub`;
    }
    el.append(child);
    return el;
  }
  const photo = (login, size) => {
    const img = $("img");
    img.src = `https://github.com/${login}.png?size=${size}`;
    img.alt = "";
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    return img;
  };
  const prLink = (n) => (data.repo ? `https://github.com/${data.repo}/pull/${n}` : "https://github.com");
  // the ranking: who had the most pull requests merged, with their badge and the list of them
  function ranking() {
    const sec = $("section", "ranking");
    sec.append($("h3", "", "top contributors"));
    if (!data.top.length) sec.append($("p", "empty", "the presses are warming up: the list comes from GitHub, give it a minute"));
    data.top.forEach((c, i) => {
      const row = $("article", i < 3 ? "rank podium" : "rank");
      const badge = $("span", "prs");
      showPrs(badge, c.prs | 0);
      const head = $("div", "who");
      head.append($("b", "place", String(i + 1)), person(c, "face", photo(c.login, 96)), person(c, "by", "@" + c.login), badge);
      const list = $("details");
      list.open = i < 3;
      const more = c.prs > c.list.length ? ` (the newest ${c.list.length})` : "";
      list.append($("summary", "", `${c.prs === 1 ? "the pull request" : `the ${c.prs} pull requests`} merged${more}`));
      const ul = $("ul");
      for (const pr of c.list) {
        if (!Number.isSafeInteger(pr?.n)) continue;
        const a = $("a", "", typeof pr.title === "string" ? pr.title : `#${pr.n}`);
        a.href = prLink(pr.n);
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        const li = $("li");
        li.append($("small", "", `#${pr.n}`), a);
        ul.append(li);
      }
      list.append(ul);
      row.append(head, list);
      sec.append(row);
    });
    return sec;
  }
  function story(pr, lead, open = false) {
    const item = $("article", lead ? "story lead" : "story");
    const who = `https://github.com/${pr.login}`;
    const author = (cls, child) => person(pr, cls, child);
    const img = photo(pr.login, lead ? 160 : 64);
    const title = $("a", "headline", pr.title);
    title.href = data.repo ? prLink(pr.n) : who;
    title.target = "_blank";
    title.rel = "noopener noreferrer";
    const byline = $("p", "byline");
    byline.append("by ", author("by", "@" + pr.login), ` · #${pr.n} · ${open ? "opened " : ""}${ago(pr.at)}`);
    const text = $("div", "text");
    const tags = kicker(pr, open);
    if (tags) text.append(tags);
    text.append(title, byline);
    if (open) text.append(stampBox(pr));
    item.append(author("face", img), text);
    // the banner: the first picture of the pull request's description, when it has one (GitHub uploads only)
    if (typeof pr.banner === "string" && BANNER.test(pr.banner)) {
      const pic = $("a", "banner");
      pic.href = title.href;
      pic.target = "_blank";
      pic.rel = "noopener noreferrer";
      const shot = $("img");
      shot.alt = "";
      shot.loading = "lazy";
      shot.decoding = "async";
      shot.referrerPolicy = "no-referrer";
      // A pull request's screenshot is often a PNG of a megabyte or more. Cloudflare's image
      // transformations (when the site has them on) hand it out at the size shown, as WebP or AVIF;
      // where they are off that address fails, and the picture is asked from GitHub as it is.
      const small = () => `/cdn-cgi/image/width=${lead ? 1600 : 800},quality=75,format=auto,fit=scale-down/${pr.banner}`;
      const direct = () => {
        resized = false;
        try { sessionStorage.setItem("news-resize", "0"); } catch {}
        shot.addEventListener("error", () => pic.remove(), { once: true });
        shot.src = pr.banner;
      };
      if (resized) {
        shot.addEventListener("error", direct, { once: true });
        shot.src = small();
      } else direct();
      pic.append(shot);
      item.classList.add("pictured");
      item.prepend(pic);
    }
    return item;
  }
  function kicker(pr, open) {
    const section = SECTIONS.includes(pr.section) ? pr.section : "";
    const hot = open && pr.hot;
    if (!section && !hot) return null;
    const row = $("p", "kicker-row");
    if (section) row.append($("span", "section", section));
    if (hot) row.append($("span", "hot", "hot news"));
    return row;
  }
  const mineOf = (pr) => Number.isSafeInteger(pr.account) && pr.account === myAccount();
  function stamp(pr) {
    if (myAccount() < 0) return login();
    send({ t: "stamp", pr: pr.n, on: !mine.has(pr.n) });
  }
  function stampBox(pr, small = false) {
    const box = $("div", small ? "stampbox small" : "stampbox");
    const own = mineOf(pr);
    const btn = $("button", "stamp");
    btn.type = "button";
    const count = $("span", "count");
    const update = () => {
      const on = mine.has(pr.n);
      btn.classList.toggle("on", on);
      btn.setAttribute("aria-pressed", String(on));
      btn.textContent = on ? "want it!" : small ? "stamp" : "stamp it";
      btn.title = myAccount() < 0 ? "connect github to stamp what you want in the game" : on ? "take your stamp back" : "stamp it: you want this in the game";
      count.textContent = small ? String(pr.stamps) : stampedBy(pr.stamps);
      count.title = stampedBy(pr.stamps);
    };
    if (own) box.append($("span", "yours", "your story"));
    else {
      btn.addEventListener("click", () => stamp(pr));
      box.append(btn);
    }
    box.append(count);
    if (!small) {
      const letter = $("a", "letter", "✉ letter to the editor");
      letter.href = prLink(pr.n);
      letter.target = "_blank";
      letter.rel = "noopener noreferrer";
      letter.title = "say what you think on the pull request, on GitHub";
      box.append(letter);
    }
    if (!stampViews.has(pr.n)) stampViews.set(pr.n, []);
    stampViews.get(pr.n).push(update);
    update();
    return box;
  }
  function line(pr, place) {
    const row = $("article", "line");
    const title = $("a", "headline", pr.title);
    title.href = prLink(pr.n);
    title.target = "_blank";
    title.rel = "noopener noreferrer";
    const text = $("div", "text");
    const tags = kicker(pr, true);
    if (tags) text.append(tags);
    const byline = $("p", "byline");
    byline.append("by ", person(pr, "by", "@" + pr.login), ` · #${pr.n} · opened ${ago(pr.at)}`);
    text.append(title, byline);
    row.append($("b", "place", String(place)), text, stampBox(pr, true));
    return row;
  }
  function comingSoon() {
    const sec = $("section", "stories soon");
    sec.append($("h3", "", "in the works"));
    sec.append($("p", "lede", "pull requests waiting to be merged. stamp the ones you want in the game: the most stamped lead the page."));
    if (!data.open.length) return sec.append($("p", "empty", "nothing in the works right now: the list comes from GitHub, give it a minute")), sec;
    sec.append(story(data.open[0], true, true));
    const columns = $("div", "columns");
    for (const pr of data.open.slice(1, CARDS)) columns.append(story(pr, false, true));
    sec.append(columns);
    const rest = data.open.slice(CARDS);
    if (rest.length) {
      const lines = $("div", "lines");
      rest.forEach((pr, i) => lines.append(line(pr, CARDS + i + 1)));
      sec.append(lines);
    }
    return sec;
  }

  function draw() {
    const top = data.prs[0];
    issue.textContent = [top ? `No. ${top.n}` : "", new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }), "Twinleaf"]
      .filter(Boolean).join("  ·  ");
    body.replaceChildren();
    stampViews.clear();
    for (const b of pages.children) b.classList.toggle("on", b.dataset.page === page);
    if (page === "top") return void body.append(ranking());
    if (page === "soon") return void body.append(comingSoon());
    // what's new: the newest pull request as the front-page story, the rest in two columns
    const sec = $("section", "stories");
    sec.append($("h3", "", "new in the game"));
    if (!data.prs.length) sec.append($("p", "empty", "the presses are warming up: the list comes from GitHub, give it a minute"));
    else {
      sec.append(story(data.prs[0], true));
      const columns = $("div", "columns");
      for (const pr of data.prs.slice(1)) columns.append(story(pr, false));
      sec.append(columns);
    }
    body.append(sec);
  }

  function show() {
    if (!panel.hidden) return;
    panel.hidden = false;
    page = "news";
    draw();
    load();
    if (myAccount() >= 0) send({ t: "stamps" });
    seen = Math.max(Date.now(), newest());
    try { localStorage.setItem("news-seen", String(seen)); } catch {}
    mark();
  }
  function hide() {
    panel.hidden = true;
    mark();
  }
  close.addEventListener("click", hide);
  panel.addEventListener("pointerdown", (e) => e.target === panel && hide()); // outside the sheet
  addEventListener("keydown", (e) => e.key === "Escape" && !panel.hidden && hide());

  load();
  return {
    show,
    close: hide,
    isOpen: () => !panel.hidden,
    changed: () => load(true), // the room says the paper changed: read it again
    accountChanged() {
      mine = new Set();
      if (panel.hidden) return;
      if (myAccount() >= 0) send({ t: "stamps" });
      if (page === "soon") draw();
    },
    onMessage(m) {
      if (m.t === "stamps" && Array.isArray(m.mine)) {
        mine = new Set(m.mine.filter(Number.isSafeInteger));
        for (const fs of stampViews.values()) fs.forEach((f) => f());
        return true;
      }
      if (m.t === "stamp" && Number.isSafeInteger(m.pr)) {
        const pr = data.open.find((p) => p.n === m.pr);
        if (typeof m.on === "boolean") m.on ? mine.add(m.pr) : mine.delete(m.pr);
        if (pr && Number.isSafeInteger(m.stamps)) pr.stamps = Math.max(0, m.stamps); // the order changes only when the paper is opened again
        stampViews.get(m.pr)?.forEach((f) => f());
        return true;
      }
      return false;
    },
  };
}
