// Sitting beside Santa (src/santa-layout.js): for that minute the interface steps aside, the camera
// comes closer, and a Christmas frame says where and when you were, with how long is left. The save
// button keeps a picture: the scene as drawn, with the same frame and words painted over it.
import "./santa.css";
import { SANTA_MS, photoName, santaSecondsLeft, santaYear } from "./santa-layout.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// render(): draws the scene once more and returns the canvas (WebGL keeps a frame only until it is shown)
export function createSantaPhoto({ render }) {
  const el = Object.assign(document.createElement("div"), { id: "santa-frame" });
  el.setAttribute("aria-live", "polite");
  el.innerHTML = `<div class="cane"></div><div class="garland top"></div><div class="garland bottom"></div>
    <div class="title"></div><div class="time"><span></span><i></i></div>
    <div class="who"></div><span class="leave">E to stand up</span>
    <button class="save" type="button">save photo</button>`;
  el.hidden = true;
  document.body.append(el);
  const title = el.querySelector(".title"), who = el.querySelector(".who"), left = el.querySelector(".time span"),
    bar = el.querySelector(".time i"), save = el.querySelector(".save");
  let since = 0,
    on = false,
    words = { title: "", sub: "", who: "" };

  function show(name, now) {
    since = now;
    on = true;
    const year = santaYear(now), d = new Date(now);
    words = {
      title: `Christmas ${year}`,
      sub: "at the Lofi Lobby, with Santa",
      who: `${photoName(name)} · ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`,
    };
    title.innerHTML = "";
    title.append(words.title, Object.assign(document.createElement("small"), { textContent: words.sub }));
    who.textContent = words.who;
    el.hidden = false;
    document.body.classList.add("santa-photo");
    requestAnimationFrame(() => el.classList.add("on"));
  }
  function hide() {
    if (!on) return;
    on = false;
    el.classList.remove("on");
    document.body.classList.remove("santa-photo");
    setTimeout(() => !on && (el.hidden = true), 600);
  }
  function update(now) {
    if (!on) return;
    const s = santaSecondsLeft(since, now);
    left.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} with Santa`;
    bar.style.transform = `scaleX(${Math.max(0, 1 - (now - since) / SANTA_MS)})`;
  }

  // the picture: the scene, a candy-cane border, the title and who and when, as on the screen.
  // Made here, in the browser: nothing is sent anywhere, and the file has no metadata (no place, no
  // device), only these pixels. One at a time (a held key or a quick double click makes one picture).
  let saving = false;
  save.addEventListener("click", () => {
    save.blur();
    if (saving) return;
    saving = true;
    try {
      shoot();
    } catch {
      // the canvas can't be read (a picture from another site drawn in the scene would block it): say so
      saving = false;
      save.textContent = "can't save here: take a screenshot";
    }
  });
  function shoot() {
    const scene = render();
    const W = scene.width, H = scene.height, k = Math.max(1, W / 1400);
    const cv = Object.assign(document.createElement("canvas"), { width: W, height: H });
    const c = cv.getContext("2d");
    c.drawImage(scene, 0, 0);
    const b = Math.round(12 * k);
    c.save();
    c.beginPath();
    c.rect(0, 0, W, H);
    c.rect(b, b, W - 2 * b, H - 2 * b);
    c.clip("evenodd");
    for (let x = -H, n = 0; x < W + H; x += 14 * k, n++) {
      c.fillStyle = n % 2 ? "#f4efe4" : "#c8312d";
      c.beginPath();
      c.moveTo(x, 0), c.lineTo(x + 14 * k, 0), c.lineTo(x + 14 * k + H, H), c.lineTo(x + H, H);
      c.fill();
    }
    c.restore();
    c.textAlign = "center";
    // the font at its size, smaller when the text (and pad) would run past the frame: a narrow screen
    const font = (text, px, pad) => {
      c.font = `${Math.round(px * k)}px Silkscreen, monospace`;
      const room = W - 2 * b - pad, w = c.measureText(text).width;
      if (w > room) c.font = `${Math.max(8, Math.floor((px * k * room) / w))}px Silkscreen, monospace`;
    };
    font(words.title, 34, 6 * k);
    c.lineWidth = 6 * k;
    c.strokeStyle = "#8e1f1c";
    c.strokeText(words.title, W / 2, 80 * k);
    c.fillStyle = "#fff";
    c.fillText(words.title, W / 2, 80 * k);
    font(words.sub, 16, 0);
    c.fillStyle = "#ffd66b";
    c.fillText(words.sub, W / 2, 106 * k);
    font(words.who, 16, 32 * k);
    const tw = c.measureText(words.who).width + 32 * k;
    c.fillStyle = "rgba(20, 10, 10, 0.72)";
    c.fillRect(W / 2 - tw / 2, H - 86 * k, tw, 38 * k);
    c.fillStyle = "#f4efe4";
    c.fillText(words.who, W / 2, H - 61 * k);
    // a Blob, not a data: URL (a big screen's PNG as a string is tens of MB), freed once handed over;
    // the file's name is fixed, never built from what a player typed
    cv.toBlob((blob) => {
      saving = false;
      if (!blob) return void (save.textContent = "can't save here: take a screenshot");
      const url = URL.createObjectURL(blob);
      Object.assign(document.createElement("a"), { download: `lofi-lobby-christmas-${santaYear(since)}.png`, href: url }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }, "image/png");
  }

  return { show, hide, update, isOn: () => on };
}

