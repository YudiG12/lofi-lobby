import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLAYLIST,
  CHRISTMAS_PLAYLIST,
  RADIO_START,
  activePlaylist,
  trackLength,
  scheduleAt,
  createRadio,
} from "../src/radio.js";

const memory = (init = {}) => {
  const data = { ...init };
  return {
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => (data[k] = String(v)),
    data,
  };
};

// Lightweight mock YouTube player matching the subset of YT.Player used by src/radio.js.
function makeMockPlayerFactory() {
  const created = [];
  const createPlayer = (elPlayer, opts) => {
    let state = -1; // UNSTARTED
    let videoId = opts.videoId;
    let currentTime = opts.playerVars?.start ?? 0;
    let muted = false;
    let volume = 100;
    const calls = [];
    const player = {
      elPlayer,
      opts,
      calls,
      durations: {},
      getState: () => ({ state, videoId, currentTime, muted, volume }),
      getPlayerState: () => state,
      getVideoData: () => ({ video_id: videoId }),
      getCurrentTime: () => currentTime,
      getDuration: () => player.durations[videoId] ?? 0,
      setCurrentTime: (t) => { currentTime = t; },
      setState: (s) => { state = s; },
      setVolume: (v) => { volume = v; calls.push(["setVolume", v]); },
      mute: () => { muted = true; calls.push(["mute"]); },
      unMute: () => { muted = false; calls.push(["unMute"]); },
      playVideo: () => { state = 1; calls.push(["playVideo"]); },
      pauseVideo: () => { state = 2; calls.push(["pauseVideo"]); },
      seekTo: (sec, allow) => { currentTime = sec; calls.push(["seekTo", sec, allow]); },
      loadVideoById: ({ videoId: id, startSeconds }) => {
        videoId = id;
        currentTime = startSeconds;
        state = 1;
        calls.push(["loadVideoById", id, startSeconds]);
      },
      triggerReady: () => opts.events.onReady({ target: player }),
      triggerState: (data) => { state = data; opts.events.onStateChange({ target: player, data }); },
      triggerError: (code = 150) => opts.events.onError({ target: player, data: code }),
    };
    created.push(player);
    return player;
  };
  return { created, createPlayer };
}

test("playlists define valid whole-second YouTube tracks and keep regular PLAYLIST intact", () => {
  assert.deepEqual(PLAYLIST, [{ id: "x6ujm9B-vAc", seconds: 10555 }]);
  assert.ok(CHRISTMAS_PLAYLIST.length >= 1);
  const regularIds = new Set(PLAYLIST.map((v) => v.id));
  for (const track of CHRISTMAS_PLAYLIST) {
    assert.match(track.id, /^[A-Za-z0-9_-]{11}$/);
    assert.ok(Number.isInteger(track.seconds) && track.seconds > 0);
    assert.ok(!regularIds.has(track.id), "seasonal track should differ from regular playlist");
  }
});

test("clock sync computes exact offset and wraps cleanly across single and multi-track playlists", () => {
  const start = RADIO_START;
  // Regular 1-track playlist (10555 s)
  const r0 = scheduleAt({ playlist: PLAYLIST, now: start, start });
  assert.equal(r0.idx, 0);
  assert.equal(r0.sec, 0);
  assert.equal(r0.video.id, PLAYLIST[0].id);

  const rMid = scheduleAt({ playlist: PLAYLIST, now: start + 123_500, start });
  assert.equal(rMid.idx, 0);
  assert.equal(rMid.sec, 123.5);

  // Wrap-around past 3 full loops of PLAYLIST
  const rWrap = scheduleAt({ playlist: PLAYLIST, now: start + (PLAYLIST[0].seconds * 3 + 42) * 1000, start });
  assert.equal(rWrap.idx, 0);
  assert.equal(rWrap.sec, 42);

  // Clock before RADIO_START wraps positively instead of returning negative seconds
  const rBefore = scheduleAt({ playlist: PLAYLIST, now: start - 10_000, start });
  assert.equal(rBefore.idx, 0);
  assert.equal(rBefore.sec, PLAYLIST[0].seconds - 10);

  // Multi-track Christmas playlist boundary and wrap-around
  const d0 = CHRISTMAS_PLAYLIST[0].seconds;
  const d1 = CHRISTMAS_PLAYLIST[1].seconds;
  const total = CHRISTMAS_PLAYLIST.reduce((s, v) => s + v.seconds, 0);

  const x0 = scheduleAt({ playlist: CHRISTMAS_PLAYLIST, now: start + (d0 - 1) * 1000, start });
  assert.equal(x0.idx, 0);
  assert.equal(x0.sec, d0 - 1);
  assert.equal(x0.video.id, CHRISTMAS_PLAYLIST[0].id);

  const x1 = scheduleAt({ playlist: CHRISTMAS_PLAYLIST, now: start + d0 * 1000, start });
  assert.equal(x1.idx, 1);
  assert.equal(x1.sec, 0);
  assert.equal(x1.video.id, CHRISTMAS_PLAYLIST[1].id);

  const x1Mid = scheduleAt({ playlist: CHRISTMAS_PLAYLIST, now: start + (d0 + 500) * 1000, start });
  assert.equal(x1Mid.idx, 1);
  assert.equal(x1Mid.sec, 500);
  assert.ok(d1 > 500);

  const xWrap = scheduleAt({ playlist: CHRISTMAS_PLAYLIST, now: start + (total * 5 + 77) * 1000, start });
  assert.equal(xWrap.idx, 0);
  assert.equal(xWrap.sec, 77);
  assert.equal(xWrap.video.id, CHRISTMAS_PLAYLIST[0].id);
});

test("activePlaylist switches cleanly and falls back to regular PLAYLIST when all seasonal tracks are broken", () => {
  assert.equal(activePlaylist({ christmas: false }), PLAYLIST);
  assert.equal(activePlaylist({ christmas: true }), CHRISTMAS_PLAYLIST);

  // One broken Christmas track still uses CHRISTMAS_PLAYLIST
  const partialBroken = new Set([CHRISTMAS_PLAYLIST[0].id]);
  assert.equal(activePlaylist({ christmas: true, broken: partialBroken }), CHRISTMAS_PLAYLIST);

  // All Christmas tracks broken falls back to regular PLAYLIST
  const allBroken = new Set(CHRISTMAS_PLAYLIST.map((v) => v.id));
  assert.equal(activePlaylist({ christmas: true, broken: allBroken }), PLAYLIST);

  // Empty seasonal playlist falls back safely
  assert.equal(activePlaylist({ christmas: true, seasonal: [] }), PLAYLIST);
});

test("trackLength skips broken tracks when healthy ones remain and falls back to 1s if all are broken", () => {
  const v = { id: "abc12345678", seconds: 120 };
  const broken = new Set([v.id]);
  assert.equal(trackLength(v, { broken, allBroken: false }), 0);
  assert.equal(trackLength(v, { broken, allBroken: true }), 1);
  assert.equal(trackLength({ id: "unknown1234" }, { learned: { unknown1234: 450 } }), 450);
  assert.equal(trackLength({ id: "unknown1234" }), 3600);
});

test("radio boots directly into Christmas playlist when enabled before startRadio", async () => {
  let fakeNow = RADIO_START + 90_000;
  const modes = [];
  const { created, createPlayer } = makeMockPlayerFactory();
  const radio = createRadio({
    now: () => fakeNow,
    storage: memory(),
    loadApi: async () => {},
    createPlayer,
    setTimer: () => 0,
    onModeChange: (on) => modes.push(on),
  });

  radio.setChristmasRadio(true);
  assert.equal(radio.isChristmasRadio(), true);
  assert.deepEqual(modes, [true]);

  // Idempotent call does not fire extra notifications
  radio.setChristmasRadio(true);
  assert.deepEqual(modes, [true]);

  await radio.startRadio({ elPlayer: "yt" });
  assert.equal(created.length, 1);
  assert.equal(created[0].opts.videoId, CHRISTMAS_PLAYLIST[0].id);
  assert.equal(created[0].opts.playerVars.start, 90);
});

test("toggling Christmas on and off mid-playback switches tracks while preserving mute, volume and pause", async () => {
  let fakeNow = RADIO_START + 200_000;
  const modes = [];
  const store = memory({ muted: "1", volume: "35" });
  const { created, createPlayer } = makeMockPlayerFactory();
  const radio = createRadio({
    now: () => fakeNow,
    storage: store,
    loadApi: async () => {},
    createPlayer,
    setTimer: () => 0,
    onModeChange: (on) => modes.push(on),
  });

  assert.equal(radio.isMuted(), true);
  assert.equal(radio.getVolume(), 35);

  await radio.startRadio({ elPlayer: "yt" });
  const p = created[0];
  assert.equal(p.opts.videoId, PLAYLIST[0].id);
  p.triggerReady();
  assert.equal(p.getState().muted, true);
  assert.equal(p.getState().volume, 35);

  // Toggle Christmas ON mid-playback
  fakeNow += 5_000;
  radio.setChristmasRadio(true);
  assert.equal(radio.isChristmasRadio(), true);
  assert.deepEqual(modes, [true]);
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[0].id);
  assert.equal(p.getState().currentTime, 205);
  assert.equal(p.getState().muted, true);
  assert.equal(p.getState().volume, 35);

  // Toggle Christmas OFF mid-playback -> switches back to regular PLAYLIST
  fakeNow += 10_000;
  radio.setChristmasRadio(false);
  assert.equal(radio.isChristmasRadio(), false);
  assert.deepEqual(modes, [true, false]);
  assert.equal(p.getState().videoId, PLAYLIST[0].id);
  assert.equal(p.getState().currentTime, 215);

  // Pause, then toggle Christmas ON -> must NOT load or play until resumed
  radio.pauseRadio();
  const callsBeforeToggle = p.calls.length;
  fakeNow += 30_000;
  radio.setChristmasRadio(true);
  assert.equal(p.calls.length, callsBeforeToggle);
  assert.equal(p.getState().state, 2); // PAUSED

  // Resume -> loads Christmas track at the up-to-date synced second
  fakeNow += 5_000;
  radio.resumeRadio();
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[0].id);
  assert.equal(p.getState().currentTime, 250);
  assert.equal(p.getState().state, 1); // PLAYING
});

test("toggling Christmas while iframe is booting syncs immediately onReady", async () => {
  let fakeNow = RADIO_START + 60_000;
  const { created, createPlayer } = makeMockPlayerFactory();
  const radio = createRadio({
    now: () => fakeNow,
    storage: memory(),
    loadApi: async () => {},
    createPlayer,
    setTimer: () => 0,
  });

  await radio.startRadio({ elPlayer: "yt" });
  const p = created[0];
  assert.equal(p.opts.videoId, PLAYLIST[0].id);

  // Toggle before onReady fires
  radio.setChristmasRadio(true);
  assert.equal(p.calls.length, 0);

  // When onReady fires, radio immediately switches to Christmas track
  p.triggerReady();
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[0].id);
  assert.equal(p.getState().currentTime, 60);
});

test("admin commands work in both regular and Christmas modes and survive playlist switches", async () => {
  let fakeNow = RADIO_START + 500_000;
  const store = memory();
  const { created, createPlayer } = makeMockPlayerFactory();
  const radio = createRadio({
    now: () => fakeNow,
    storage: store,
    loadApi: async () => {},
    createPlayer,
    setTimer: () => 0,
  });

  radio.setChristmasRadio(true);
  await radio.startRadio({ elPlayer: "yt" });
  const p = created[0];
  p.triggerReady();
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[0].id);

  // Offline admin next -> jumps to Christmas track 1 at 0s
  radio.admin.next();
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[1].id);
  assert.equal(p.getState().currentTime, 0);

  // Advance past end of track 1 -> wraps to track 0
  fakeNow += (CHRISTMAS_PLAYLIST[1].seconds + 15) * 1000;
  radio.sync();
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[0].id);
  assert.equal(p.getState().currentTime, 15);

  // Admin previous from track 0 -> wraps to last track (index 1)
  radio.admin.previous();
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[1].id);
  assert.equal(p.getState().currentTime, 0);

  // Switch Christmas OFF while command has idx = 1 (out of bounds for 1-track PLAYLIST) -> wraps safely to PLAYLIST[0]
  fakeNow += 40_000;
  radio.setChristmasRadio(false);
  assert.equal(p.getState().videoId, PLAYLIST[0].id);
  assert.equal(p.getState().currentTime, 40);

  // Switch Christmas back ON -> command idx = 1 is preserved and stays synced on CHRISTMAS_PLAYLIST[1]
  fakeNow += 10_000;
  radio.setChristmasRadio(true);
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[1].id);
  assert.equal(p.getState().currentTime, 50);

  // Admin restart on track 1 -> seeks back to 0 without reloading a different video
  radio.admin.restart();
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[1].id);
  assert.equal(p.getState().currentTime, 0);

  // Very old admin command (far past 500 playlist loops) still wraps accurately
  const totalXmas = CHRISTMAS_PLAYLIST.reduce((s, v) => s + v.seconds, 0);
  const oldAt = fakeNow - (totalXmas * 1000 + 88) * 1000;
  radio.receiveCommand({ idx: 1, at: oldAt });
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[1].id);
  assert.equal(p.getState().currentTime, 88);

  // Clock skew (now slightly behind command.at) clamps sec to 0
  radio.receiveCommand({ idx: 0, at: fakeNow + 5000 });
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[0].id);
  assert.equal(p.getState().currentTime, 0);

  // Multiplayer server mode: admin controls send index to server rather than mutating local command directly
  const sent = [];
  radio.connectRadioToServer((idx) => sent.push(idx));
  radio.admin.next();
  assert.deepEqual(sent, [1]);
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[0].id); // still waiting for server echo

  radio.receiveCommand({ idx: 1, at: fakeNow });
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[1].id);

  // Clearing command returns to RADIO_START clock schedule
  radio.receiveCommand(null);
  const expected = scheduleAt({ playlist: CHRISTMAS_PLAYLIST, now: fakeNow });
  assert.equal(p.getState().videoId, expected.video.id);
  assert.equal(p.getState().currentTime, expected.sec);
});

test("broken Christmas videos skip to the next seasonal track and fall back to PLAYLIST when all fail", async () => {
  // Choose a timestamp 0.2s into track 0 to verify immediate skipping (no 1-second stuck window)
  let fakeNow = RADIO_START + 200;
  const modes = [];
  const { created, createPlayer } = makeMockPlayerFactory();
  const radio = createRadio({
    now: () => fakeNow,
    storage: memory(),
    loadApi: async () => {},
    createPlayer,
    setTimer: () => 0,
    onModeChange: (on) => modes.push(on),
  });

  radio.setChristmasRadio(true);
  await radio.startRadio({ elPlayer: "yt" });
  const p = created[0];
  p.triggerReady();
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[0].id);
  assert.deepEqual(modes, [true]);

  // First Christmas track fails to embed -> immediately skips to second Christmas track
  p.triggerError(150);
  assert.equal(radio.isChristmasRadio(), true);
  assert.equal(p.getState().videoId, CHRISTMAS_PLAYLIST[1].id);
  assert.deepEqual(modes, [true]);

  // Second (last) Christmas track also fails -> falls back automatically to regular PLAYLIST
  p.triggerError(150);
  assert.equal(radio.isChristmasRadio(), false);
  assert.deepEqual(modes, [true, false]);
  assert.equal(p.getState().videoId, PLAYLIST[0].id);
  assert.equal(p.getState().currentTime, 0.2);

  // Toggling Christmas off and back on stays safely on regular PLAYLIST while all seasonal tracks are broken
  radio.setChristmasRadio(false);
  radio.setChristmasRadio(true);
  assert.equal(radio.isChristmasRadio(), false);
  assert.equal(p.getState().videoId, PLAYLIST[0].id);

  // If even the regular fallback video fails, stop retrying instead of looping forever
  const callsBeforeRegularError = p.calls.length;
  p.triggerError(150);
  assert.equal(p.calls.length, callsBeforeRegularError);
});

test("tracks without hardcoded seconds learn duration once and recompute position", async () => {
  let fakeNow = RADIO_START + 500_000; // 500s
  const { created, createPlayer } = makeMockPlayerFactory();
  const radio = createRadio({
    regular: [{ id: "noDur123456" }],
    seasonal: [{ id: "xmasNoDur12" }],
    now: () => fakeNow,
    storage: memory(),
    loadApi: async () => {},
    createPlayer,
    setTimer: () => 0,
  });

  await radio.startRadio({ elPlayer: "yt" });
  const p = created[0];
  assert.equal(p.opts.playerVars.start, 500); // 500 % 3600 = 500
  p.durations.noDur123456 = 300.9; // real duration is 300s -> 500 % 300 = 200s
  p.triggerReady();
  assert.equal(p.getState().currentTime, 200);
});
