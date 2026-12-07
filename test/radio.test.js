import { test } from "node:test";
import assert from "node:assert/strict";

const YT_STATES = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };

async function setupRadio(caseId, initialTime = 0) {
  const store = new Map();
  let playerState = YT_STATES.PLAYING;
  let currentTime = initialTime;
  let events = null;
  const calls = { play: 0, pause: 0, mute: 0, unMute: 0, seeks: [] };

  const playerInstance = {
    getPlayerState: () => playerState,
    getCurrentTime: () => currentTime,
    getDuration: () => 10555,
    getVideoData: () => ({ video_id: "x6ujm9B-vAc" }),
    setVolume: () => {},
    mute: () => { calls.mute += 1; },
    unMute: () => { calls.unMute += 1; },
    playVideo: () => { calls.play += 1; },
    pauseVideo: () => { calls.pause += 1; },
    seekTo: (sec) => { calls.seeks.push(sec); currentTime = sec; },
    loadVideoById: () => {},
  };

  globalThis.matchMedia = () => ({ matches: false });
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  globalThis.window = {
    YT: {
      PlayerState: YT_STATES,
      Player: function (_el, opts) {
        events = opts.events;
        return playerInstance;
      },
    },
  };
  globalThis.YT = globalThis.window.YT;
  const origSetInterval = globalThis.setInterval;
  globalThis.setInterval = () => 0;

  try {
    const radio = await import(`../src/radio.js?case=${caseId}`);
    const muteChanges = [];
    await radio.startRadio({
      elPlayer: {},
      onMuteChange: (m) => muteChanges.push(m),
    });
    events.onReady({ target: playerInstance });

    return {
      radio,
      calls,
      muteChanges,
      setPlayerState: (s) => { playerState = s; },
      setCurrentTime: (t) => { currentTime = t; },
      emitState: (s) => {
        playerState = s;
        events.onStateChange({ data: s, target: playerInstance });
      },
    };
  } finally {
    globalThis.setInterval = origSetInterval;
  }
}

test("external PAUSED auto-mutes and external PLAYING auto-unmutes", async () => {
  const ctx = await setupRadio("external-pause");
  assert.equal(ctx.radio.isMuted(), false);

  ctx.emitState(YT_STATES.PAUSED);
  assert.equal(ctx.radio.isMuted(), true);
  assert.deepEqual(ctx.muteChanges, [true]);

  ctx.emitState(YT_STATES.PLAYING);
  assert.equal(ctx.radio.isMuted(), false);
  assert.deepEqual(ctx.muteChanges, [true, false]);
});

test("delayed PAUSED after pauseRadio + resumeRadio does not auto-mute and restarts playback", async () => {
  const ctx = await setupRadio("delayed-pause");
  const playsBefore = ctx.calls.play;

  // Press Space twice quickly before the player emits PAUSED
  ctx.radio.pauseRadio();
  ctx.radio.resumeRadio();
  assert.equal(ctx.radio.isMuted(), false);

  // Delayed PAUSED arrives from the earlier pauseVideo() call
  ctx.emitState(YT_STATES.PAUSED);
  assert.equal(ctx.radio.isMuted(), false);
  assert.deepEqual(ctx.muteChanges, []);
  assert.equal(ctx.calls.play, playsBefore + 1);

  // A subsequent genuine external pause still auto-mutes
  ctx.emitState(YT_STATES.PLAYING);
  ctx.emitState(YT_STATES.PAUSED);
  assert.equal(ctx.radio.isMuted(), true);
  assert.deepEqual(ctx.muteChanges, [true]);
});

test("unmuting during BUFFERING keeps resync pending and seeks once PLAYING arrives", async () => {
  const ctx = await setupRadio("unmute-buffering");

  // External pause auto-mutes
  ctx.emitState(YT_STATES.PAUSED);
  assert.equal(ctx.radio.isMuted(), true);

  // Simulate drift (>3s behind room clock) while player enters BUFFERING
  ctx.setCurrentTime(-100);
  ctx.emitState(YT_STATES.BUFFERING);

  // User unmutes via HUD while still BUFFERING
  ctx.calls.seeks.length = 0;
  ctx.radio.setMuted(false);
  assert.equal(ctx.radio.isMuted(), false);
  assert.equal(ctx.calls.seeks.length, 0);

  // When PLAYING arrives, pendingResync triggers an immediate seek
  ctx.emitState(YT_STATES.PLAYING);
  assert.equal(ctx.calls.seeks.length, 1);
});

test("pauseRadio does not throw before YT API loads and pauses once player is ready", async () => {
  delete globalThis.YT;
  globalThis.matchMedia = () => ({ matches: false });
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  const radio = await import("../src/radio.js?case=pre-yt");

  assert.doesNotThrow(() => radio.pauseRadio());

  let events = null;
  let pauseCalls = 0;
  const playerInstance = {
    getPlayerState: () => YT_STATES.UNSTARTED,
    getDuration: () => 10555,
    setVolume: () => {},
    mute: () => {},
    playVideo: () => {},
    pauseVideo: () => { pauseCalls += 1; },
  };
  globalThis.window = {
    YT: {
      PlayerState: YT_STATES,
      Player: function (_el, opts) {
        events = opts.events;
        return playerInstance;
      },
    },
  };
  globalThis.YT = globalThis.window.YT;
  const origSetInterval = globalThis.setInterval;
  globalThis.setInterval = () => 0;
  try {
    await radio.startRadio({ elPlayer: {} });
    events.onReady({ target: playerInstance });
    assert.equal(pauseCalls, 1);
  } finally {
    globalThis.setInterval = origSetInterval;
  }
});
