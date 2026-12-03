// Room radio: the SYSTEM controls the track and position; pausing is local only.
// Everyone hears the same part: the position is computed from the clock, starting
// at a fixed date, looping through the playlist. With multiplayer, the room's
// Durable Object becomes the source of that "start".

// Each video with its length in whole seconds. The second everyone hears comes from the clock,
// looping through the playlist since RADIO_START, so every listener must use the same lengths: YouTube
// reports a video's length a little differently from one load to the next (10556 or 10555.341 s
// for the first one), and over the thousands of loops since RADIO_START that put listeners up to half
// an hour apart. Add a video with its length.
export const PLAYLIST = [
  { id: "x6ujm9B-vAc", seconds: 10555 }, // 2:55:55
];

// Seasonal Christmas lofi playlist played while Christmas is on (src/main.js).
// If every video here fails to embed, the radio falls back to PLAYLIST so the room never goes silent.
export const CHRISTMAS_PLAYLIST = [
  { id: "qwdzIECTqn8", seconds: 28904 }, // 8:01:44
  { id: "dpgO44UQuRc", seconds: 3799 }, // 1:03:19
];

export const RADIO_START = Date.UTC(2026, 0, 1); // radio's time zero

const DEFAULT_PLAYER_STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 };
const playerStates = () => globalThis.YT?.PlayerState || DEFAULT_PLAYER_STATE;

const positiveMod = (n, m) => {
  const r = n % m;
  if (r < 0) return r + m === m ? 0 : r + m;
  return r === 0 ? 0 : r;
};

// Pure scheduling helpers (safe to import and unit-test in Node without a DOM).
export function activePlaylist({ christmas = false, broken = null, regular = PLAYLIST, seasonal = CHRISTMAS_PLAYLIST } = {}) {
  if (christmas && seasonal?.length && seasonal.some((v) => !broken?.has(v.id))) return seasonal;
  return regular;
}

export function trackLength(video, { broken = null, learned = null, allBroken = false } = {}) {
  if (!video) return 3600;
  if (broken?.has(video.id)) return allBroken ? 1 : 0;
  return video.seconds || learned?.[video.id] || 3600;
}

export function scheduleAt({ playlist, now, start = RADIO_START, command = null, broken = null, learned = null } = {}) {
  if (!playlist?.length) return { idx: 0, sec: 0, video: null };
  const allBroken = playlist.every((v) => broken?.has(v.id));
  const len = (i) => trackLength(playlist[i], { broken, learned, allBroken });
  const total = playlist.reduce((s, _, i) => s + len(i), 0);

  if (command && Number.isFinite(command.idx) && Number.isFinite(command.at)) {
    let idx = positiveMod(Math.trunc(command.idx), playlist.length);
    const elapsed = (now - command.at) / 1000;
    let t = elapsed < 0 ? 0 : total > 0 ? elapsed % total : 0;
    for (let n = 0; n < playlist.length; n++) {
      const d = len(idx);
      if (t < d) return { idx, sec: t, video: playlist[idx] };
      t -= d;
      idx = (idx + 1) % playlist.length;
    }
    return { idx, sec: 0, video: playlist[idx] };
  }

  let t = total > 0 ? positiveMod((now - start) / 1000, total) : 0;
  for (let i = 0; i < playlist.length; i++) {
    const d = len(i);
    if (t < d) return { idx: i, sec: t, video: playlist[i] };
    t -= d;
  }
  return { idx: 0, sec: 0, video: playlist[0] };
}

function defaultLoadApi() {
  return new Promise((ok) => {
    if (window.YT?.Player) return ok();
    window.onYouTubeIframeAPIReady = ok;
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
}

export function createRadio({
  regular = PLAYLIST,
  seasonal = CHRISTMAS_PLAYLIST,
  start = RADIO_START,
  now = () => Date.now(),
  storage = null,
  touch = false,
  loadApi = defaultLoadApi,
  createPlayer = (elPlayer, opts) => new YT.Player(elPlayer, opts),
  setTimer = (fn, ms) => setInterval(fn, ms),
  onModeChange = null,
} = {}) {
  // a video added without its length: learned when it loads (whole seconds), 1h until then
  const learned = {};
  const broken = new Set(); // unavailable or not embeddable: skipped, or falls back to regular playlist

  let christmas = false;
  let player = null;
  let ready = false;
  let playingIdx = -1;
  let playingId = null;
  let paused = false;

  // mute is per person and remembered; the radio keeps playing (and in sync) underneath
  let muted = false;
  try { muted = storage?.getItem("muted") === "1"; } catch {}
  // volume (0-100) is per person and remembered too
  let volume = 70;
  try {
    const v = parseInt(storage?.getItem("volume"), 10);
    if (v >= 0 && v <= 100) volume = v;
  } catch {}

  // Admin command: "video idx started at time t". While it exists it drives
  // the clock; after that video ends, the playlist continues from it.
  let command = null;
  try {
    const saved = JSON.parse(storage?.getItem("radio-command") || "null");
    if (saved && Number.isFinite(saved.idx) && Number.isFinite(saved.at)) {
      command = { idx: Math.max(0, Math.floor(saved.idx)), at: saved.at };
    }
  } catch {}

  const currentPlaylist = () => activePlaylist({ christmas, broken, regular, seasonal });
  const isChristmasRadio = () => currentPlaylist() === seasonal && seasonal !== regular;

  function learnLength(videoId, d) {
    if (!videoId) return false;
    const track = currentPlaylist().find((v) => v.id === videoId);
    d = Math.floor(d);
    if (!track || track.seconds || !(d > 1) || learned[videoId] === d) return false;
    learned[videoId] = d;
    return true;
  }

  // With a server: the command goes to the room's Durable Object, which checks the
  // admin password and sends it to everyone (including back here).
  let sendToServer = null;
  function connectRadioToServer(fn) {
    sendToServer = fn;
  }

  function nowOnRadio() {
    return scheduleAt({
      playlist: currentPlaylist(),
      now: now(),
      start,
      command,
      broken,
      learned,
    });
  }

  function sync() {
    if (paused || !ready || !player?.getPlayerState) return;
    const { idx, sec, video } = nowOnRadio();
    if (!video) return;
    const states = playerStates();
    if (idx !== playingIdx || video.id !== playingId) {
      const sameVideo = video.id === player.getVideoData?.()?.video_id;
      playingIdx = idx;
      playingId = video.id;
      // restart with a 1-video playlist: same id, just seek back
      if (sameVideo) {
        player.seekTo(sec, true);
        if (player.getPlayerState() !== states.PLAYING) player.playVideo();
      } else {
        player.loadVideoById({ videoId: video.id, startSeconds: sec });
        player.setVolume?.(volume);
        if (muted) player.mute?.();
      }
      return;
    }
    // correct drift (ads, slow connection, a pause) of more than 3s. Also while stopped, so coming
    // back from a pause starts at the room's second instead of playing the old one first
    const state = player.getPlayerState();
    if (state === states.BUFFERING) return;
    const current = player.getCurrentTime?.() || 0;
    if (Math.abs(current - sec) > 3) player.seekTo(sec, true);
    if (state !== states.PLAYING) player.playVideo();
  }

  // called when the server sends the room's current command
  function receiveCommand(c) {
    command = c && Number.isFinite(c.idx) && Number.isFinite(c.at)
      ? { idx: Math.max(0, Math.floor(c.idx)), at: c.at }
      : null;
    playingIdx = -1;
    playingId = null;
    sync();
  }

  function applyCommand(idx) {
    const list = currentPlaylist();
    if (!list.length) return;
    idx = positiveMod(idx, list.length);
    if (sendToServer) return sendToServer(idx); // wait for the server to confirm
    command = { idx, at: now() };
    try { storage?.setItem("radio-command", JSON.stringify(command)); } catch {}
    playingIdx = -1; // force reloading the video at the new point
    playingId = null;
    sync();
  }

  // Admin controls (local when offline; go to the room server in multiplayer)
  const admin = {
    restart: () => applyCommand(Math.max(0, playingIdx)),
    next: () => applyCommand(Math.max(0, playingIdx) + 1),
    previous: () => applyCommand(Math.max(0, playingIdx) - 1),
  };

  function setChristmasRadio(on) {
    const next = Boolean(on);
    if (next === christmas) return;
    const wasChristmas = isChristmasRadio();
    christmas = next;
    playingIdx = -1;
    playingId = null;
    if (wasChristmas !== isChristmasRadio()) onModeChange?.(isChristmasRadio());
    sync();
  }

  // The player is out of sight (index.html keeps it off the screen): it is only the room's sound
  async function startRadio({ elPlayer }) {
    await loadApi();
    const { idx, sec, video } = nowOnRadio();
    playingIdx = idx;
    playingId = video?.id || null;
    ready = false;
    player = createPlayer(elPlayer, {
      width: 200,
      height: 113,
      videoId: video?.id,
      playerVars: { autoplay: 1, controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1, start: Math.floor(sec) },
      events: {
        onReady: (e) => {
          ready = true;
          e.target.setVolume(volume);
          // phones only autoplay muted (the tap on "enter" is used up while the API loads):
          // start muted and turn the sound on at the next touch
          if (touch) {
            e.target.mute();
            const unmute = () => {
              if (muted) return;
              e.target.unMute();
              e.target.setVolume(volume);
              if (!paused) e.target.playVideo();
            };
            if (typeof addEventListener === "function") {
              addEventListener("pointerdown", unmute, { once: true, capture: true });
            }
          }
          if (muted) e.target.mute();
          // a video added without its length started at a guess: once it tells its length, go to the right second
          if (learnLength(playingId, e.target.getDuration())) {
            playingIdx = -1;
            playingId = null;
          }
          if (paused) e.target.pauseVideo();
          else if (playingId === null) sync();
          else e.target.playVideo();
        },
        onStateChange: (e) => {
          const p = e.target;
          const states = playerStates();
          if (paused && e.data === states.PLAYING) {
            p.pauseVideo();
            return;
          }
          if (e.data === states.PLAYING) {
            const actualId = p.getVideoData?.()?.video_id;
            if (!actualId || actualId === playingId) {
              if (learnLength(playingId, p.getDuration())) sync(); // a video added without its length: recompute the point
            }
          }
          if (e.data === states.ENDED) sync();
        },
        onError: () => {
          // video unavailable / not embeddable: skip to the next, or fall back to PLAYLIST if all seasonal tracks fail
          const wasChristmas = isChristmasRadio();
          if (playingId) broken.add(playingId);
          const next = nowOnRadio();
          if (wasChristmas !== isChristmasRadio()) onModeChange?.(isChristmasRadio());
          if (!next.video || broken.has(next.video.id)) return;
          playingIdx = -1;
          playingId = null;
          sync();
        },
      },
    });
    setTimer(sync, 5000);
  }

  const isMuted = () => muted;
  function setMuted(m) {
    muted = m;
    try { storage?.setItem("muted", m ? "1" : "0"); } catch {}
    if (!player?.mute) return;
    if (m) player.mute();
    else {
      player.unMute();
      player.setVolume(volume);
    }
  }

  const getVolume = () => volume;
  function setVolume(v) {
    volume = Math.max(0, Math.min(100, Math.round(v)));
    try { storage?.setItem("volume", String(volume)); } catch {}
    player?.setVolume?.(volume);
  }

  function pauseRadio() {
    paused = true;
    player?.pauseVideo?.();
  }

  function resumeRadio() {
    paused = false;
    sync();
  }

  return {
    activePlaylist: currentPlaylist,
    nowOnRadio,
    connectRadioToServer,
    receiveCommand,
    admin,
    startRadio,
    setChristmasRadio,
    isChristmasRadio,
    isMuted,
    setMuted,
    getVolume,
    setVolume,
    pauseRadio,
    resumeRadio,
    sync,
  };
}

let browserStorage = null;
try { browserStorage = typeof localStorage !== "undefined" ? localStorage : null; } catch {}

const TOUCH = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

const defaultRadio = createRadio({
  storage: browserStorage,
  touch: TOUCH,
  onModeChange: (christmas) => {
    if (typeof dispatchEvent === "function" && typeof CustomEvent === "function") {
      dispatchEvent(new CustomEvent("radio:mode", { detail: { christmas } }));
    }
  },
});

export const connectRadioToServer = defaultRadio.connectRadioToServer;
export const receiveCommand = defaultRadio.receiveCommand;
export const admin = defaultRadio.admin;
export const startRadio = defaultRadio.startRadio;
export const setChristmasRadio = defaultRadio.setChristmasRadio;
export const isChristmasRadio = defaultRadio.isChristmasRadio;
export const isMuted = defaultRadio.isMuted;
export const setMuted = defaultRadio.setMuted;
export const getVolume = defaultRadio.getVolume;
export const setVolume = defaultRadio.setVolume;
export const pauseRadio = defaultRadio.pauseRadio;
export const resumeRadio = defaultRadio.resumeRadio;
