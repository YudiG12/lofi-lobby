// Room radio: the SYSTEM controls the track and position; pausing is local only.
// Everyone hears the same part: the position is computed from the clock, starting
// at a fixed date, looping through the playlist. With multiplayer, the room's
// Durable Object becomes the source of that "start".
import { isYoutubeVideoId } from "./song-queue-url.js";

// Each video with its length in whole seconds. The second everyone hears comes from the clock,
// looping through the playlist since START, so every listener must use the same lengths: YouTube
// reports a video's length a little differently from one load to the next (10556 or 10555.341 s
// for the first one), and over the thousands of loops since START that put listeners up to half
// an hour apart. Add a video with its length.
export const PLAYLIST = [
  { id: "x6ujm9B-vAc", seconds: 10555 }, // 2:55:55
];

const START = Date.UTC(2026, 0, 1); // radio's time zero
// a video added without its length: learned when it loads (whole seconds), 1h until then
const learned = {};
const broken = new Set(); // unavailable or not embeddable: counts as 1 second, so it's skipped
function lengthOf(idx) {
  const { id, seconds } = PLAYLIST[idx];
  return broken.has(id) ? 1 : seconds || learned[id] || 3600;
}
function learnLength(idx, d) {
  const { id, seconds } = PLAYLIST[idx] || {};
  d = Math.floor(d);
  if (!id || seconds || !(d > 1) || learned[id] === d) return false;
  learned[id] = d;
  return true;
}

let player = null;
let playingIdx = -1;
let playingVideoId = null;
let paused = false;

// The song queue (src/song-queue.js, ADR 024) can take over the radio with a request someone made:
// { id, videoId, at, seconds }, position computed the same way as the rest of the radio (now − at).
// `callbacks` only comes from the requester's own browser (the one the room lets report back), so
// only that client tells the room the real duration, that the video ended, or that it errored.
let queueTrack = null;
let queueCallbacks = null;
/** @param {{id:string,videoId:string,at:number,seconds:number}|null} track
 *  @param {{onDuration?:(id:string,seconds:number)=>void, onEnded?:(id:string)=>void, onError?:(id:string)=>void}|null} callbacks */
export function setQueueTrack(track, callbacks = null) {
  // the room already validates this (worker/song-queue.js), but the radio never hands anything but a
  // real YouTube video id to the IFrame player, whatever the source
  if (track && !isYoutubeVideoId(track.videoId)) track = null;
  queueTrack = track;
  queueCallbacks = track ? callbacks : null;
  playingVideoId = null; // force reloading at the new (or newly-restored) point
  sync();
}
// mute is per person and remembered; the radio keeps playing (and in sync) underneath
let muted = false;
try { muted = localStorage.getItem("muted") === "1"; } catch {}
// volume (0-100) is per person and remembered too
let volume = 70;
try {
  const v = parseInt(localStorage.getItem("volume"), 10);
  if (v >= 0 && v <= 100) volume = v;
} catch {}

function loadApi() {
  return new Promise((ok) => {
    if (window.YT?.Player) return ok();
    window.onYouTubeIframeAPIReady = ok;
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
}

// Admin command: "video idx started at time t". While it exists it drives
// the clock; after that video ends, the playlist continues from it.
let command = null;
try { command = JSON.parse(localStorage.getItem("radio-command") || "null"); } catch {}

function nowByCommand() {
  let idx = command.idx;
  let t = (Date.now() - command.at) / 1000;
  // walk the playlist while time is past the video's duration
  for (let n = 0; n < 500; n++) {
    const d = lengthOf(idx);
    if (t < d) return { idx, sec: Math.max(0, t) };
    t -= d;
    idx = (idx + 1) % PLAYLIST.length;
  }
  return { idx: 0, sec: 0 };
}

// With a server: the command goes to the room's Durable Object, which checks the
// admin password and sends it to everyone (including back here).
let sendToServer = null;
export function connectRadioToServer(fn) {
  sendToServer = fn;
}
// called when the server sends the room's current command
export function receiveCommand(c) {
  command = c && Number.isFinite(c.idx) ? { idx: c.idx % PLAYLIST.length, at: c.at } : null;
  playingVideoId = null;
  sync();
}

function applyCommand(idx) {
  idx = (idx + PLAYLIST.length) % PLAYLIST.length;
  if (sendToServer) return sendToServer(idx); // wait for the server to confirm
  command = { idx, at: Date.now() };
  try { localStorage.setItem("radio-command", JSON.stringify(command)); } catch {}
  playingVideoId = null; // force reloading the video at the new point
  sync();
}

// Admin controls (local when offline; go to the room server in multiplayer)
export const admin = {
  restart: () => applyCommand(Math.max(0, playingIdx)),
  next: () => applyCommand(playingIdx + 1),
  previous: () => applyCommand(playingIdx - 1),
};

// Which video and which second, right now. A song someone requested (queueTrack) always wins;
// otherwise it's the admin's command, or the playlist looping since START.
function nowOnRadio() {
  if (queueTrack) {
    const sec = Math.min(queueTrack.seconds, Math.max(0, (Date.now() - queueTrack.at) / 1000));
    return { videoId: queueTrack.videoId, sec };
  }
  if (command) {
    const { idx, sec } = nowByCommand();
    return { videoId: PLAYLIST[idx].id, sec, idx };
  }
  const total = PLAYLIST.reduce((s, _, i) => s + lengthOf(i), 0);
  let t = ((Date.now() - START) / 1000) % total;
  for (let i = 0; i < PLAYLIST.length; i++) {
    const d = lengthOf(i);
    if (t < d) return { videoId: PLAYLIST[i].id, sec: t, idx: i };
    t -= d;
  }
  return { videoId: PLAYLIST[0].id, sec: 0, idx: 0 };
}

function sync() {
  if (paused || !player?.getPlayerState) return;
  const { videoId, sec, idx = -1 } = nowOnRadio();
  if (videoId !== playingVideoId) {
    const sameVideo = videoId === player.getVideoData?.()?.video_id;
    playingVideoId = videoId;
    playingIdx = idx;
    // restart with the same video already loaded: same id, just seek back
    if (sameVideo) player.seekTo(sec, true);
    else player.loadVideoById({ videoId, startSeconds: sec });
    return;
  }
  // correct drift (ads, slow connection, a pause) of more than 3s. Also while stopped, so coming
  // back from a pause starts at the room's second instead of playing the old one first
  const state = player.getPlayerState();
  if (state === YT.PlayerState.BUFFERING) return;
  const current = player.getCurrentTime?.() || 0;
  if (Math.abs(current - sec) > 3) player.seekTo(sec, true);
  if (state !== YT.PlayerState.PLAYING) player.playVideo();
}

const TOUCH = matchMedia("(pointer: coarse)").matches;

// The player is out of sight (index.html keeps it off the screen): it is only the room's sound
export async function startRadio({ elPlayer }) {
  await loadApi();
  const { videoId, sec, idx = -1 } = nowOnRadio();
  playingVideoId = videoId;
  playingIdx = idx;
  // a queue request reports its own duration/end/error (ADR 024); the playlist learns its own
  // duration the same way it always has, keyed by idx
  const reportQueueDuration = (d) => {
    if (queueTrack && playingVideoId === queueTrack.videoId && d > 1) queueCallbacks?.onDuration?.(queueTrack.id, Math.floor(d));
  };
  player = new YT.Player(elPlayer, {
    width: 200,
    height: 113,
    videoId,
    playerVars: { autoplay: 1, controls: 0, disablekb: 1, modestbranding: 1, rel: 0, playsinline: 1, start: Math.floor(sec) },
    events: {
      onReady: (e) => {
        e.target.setVolume(volume);
        // phones only autoplay muted (the tap on "enter" is used up while the API loads):
        // start muted and turn the sound on at the next touch
        if (TOUCH) {
          e.target.mute();
          const unmute = () => {
            if (muted) return;
            e.target.unMute();
            e.target.setVolume(volume);
            if (!paused) e.target.playVideo();
          };
          addEventListener("pointerdown", unmute, { once: true, capture: true });
        }
        if (muted) e.target.mute();
        reportQueueDuration(e.target.getDuration());
        // a video added without its length started at a guess: once it tells its length, go to the right second
        if (learnLength(playingIdx, e.target.getDuration())) {
          playingVideoId = null;
          sync();
        }
        if (paused) e.target.pauseVideo();
        else e.target.playVideo();
      },
      onStateChange: (e) => {
        const p = e.target;
        if (paused && e.data === YT.PlayerState.PLAYING) {
          p.pauseVideo();
          return;
        }
        if (e.data === YT.PlayerState.PLAYING) {
          reportQueueDuration(p.getDuration());
          if (learnLength(playingIdx, p.getDuration())) sync(); // a video added without its length: recompute the point
        }
        if (e.data === YT.PlayerState.ENDED) {
          if (queueTrack && playingVideoId === queueTrack.videoId) queueCallbacks?.onEnded?.(queueTrack.id);
          sync();
        }
      },
      onError: () => {
        if (queueTrack && playingVideoId === queueTrack.videoId) queueCallbacks?.onError?.(queueTrack.id);
        else {
          // video unavailable / not embeddable: skip to the next
          const v = PLAYLIST[playingIdx];
          if (v) broken.add(v.id);
        }
        sync();
      },
    },
  });
  setInterval(sync, 5000);
}

export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem("muted", m ? "1" : "0"); } catch {}
  if (!player?.mute) return;
  if (m) player.mute();
  else {
    player.unMute();
    player.setVolume(volume);
  }
}

export const getVolume = () => volume;
export function setVolume(v) {
  volume = Math.max(0, Math.min(100, Math.round(v)));
  try { localStorage.setItem("volume", String(volume)); } catch {}
  player?.setVolume?.(volume);
}

export function pauseRadio() {
  paused = true;
  player?.pauseVideo?.();
}

export function resumeRadio() {
  paused = false;
  sync();
}
