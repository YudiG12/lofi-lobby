import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  BUDDIES,
  BUDDY_IDS,
  BUDDY_FOLLOW_DIST,
  BUDDY_SIT_OFFSET,
  BUDDY_TELEPORT_DIST,
  BUDDY_HOP_MS,
  normalizeBuddy,
  buddyMeta,
  buddyRestSpot,
  createBuddyState,
  stepBuddyFollow,
} from "../src/buddies.js";
import { createBuddySprite } from "../src/buddy-sprite.js";

const ASSETS_DIR = resolve("public/assets/buddies");

function pngSize(filePath) {
  const buf = readFileSync(filePath);
  assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `${filePath} must be a PNG`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("starter buddies metadata & assets", () => {
  it("exposes the four Kanto starter buddies with unique ids", () => {
    assert.deepEqual(BUDDY_IDS, ["bulbasaur", "charmander", "squirtle", "pikachu"]);
    assert.equal(BUDDIES.length, 4);
    for (const b of BUDDIES) {
      assert.ok(b.label.length > 0);
      assert.ok(/^\d{4}$/.test(b.dex));
      assert.deepEqual(Object.keys(b.anims).sort(), ["hop", "idle", "rest", "sleep", "walk"]);
    }
  });

  it("normalizes untrusted buddy values safely", () => {
    for (const id of BUDDY_IDS) {
      assert.equal(normalizeBuddy(id), id);
      assert.equal(buddyMeta(id)?.id, id);
    }
    for (const bad of ["", "mewtwo", "PIKACHU", null, undefined, 42, {}, "__proto__", "constructor"]) {
      assert.equal(normalizeBuddy(bad), "");
      assert.equal(buddyMeta(bad), null);
    }
  });

  it("matches every sprite sheet on disk to its exact frame dimensions and includes attribution", () => {
    const attrPath = resolve(ASSETS_DIR, "ATTRIBUTION.txt");
    assert.ok(existsSync(attrPath), "ATTRIBUTION.txt must exist");
    assert.ok(readFileSync(attrPath, "utf8").includes("SpriteCollab"));

    for (const b of BUDDIES) {
      for (const [pose, anim] of Object.entries(b.anims)) {
        const filePath = resolve(ASSETS_DIR, b.id, anim.file);
        assert.ok(existsSync(filePath), `missing ${b.id}/${anim.file}`);
        const { width, height } = pngSize(filePath);
        assert.equal(width, anim.columns * anim.frameWidth, `${b.id} ${pose} width mismatch`);
        assert.equal(height, anim.rows * anim.frameHeight, `${b.id} ${pose} height mismatch`);
        assert.equal(anim.durations.length, anim.columns, `${b.id} ${pose} durations count`);
      }
    }
  });
});

describe("starter buddy follow physics", () => {
  it("follows behind a moving trainer and stops at follow distance", () => {
    const owner = { x: 0, z: 0, dir: "right", moving: true, running: false, sitting: false };
    const state = createBuddyState(owner.x, owner.z, owner.dir);

    // Owner walks 8 units to the right
    for (let i = 0; i < 40; i++) {
      owner.x += 0.2;
      const res = stepBuddyFollow(state, owner, 0.05);
      if (i > 10) assert.equal(res.pose, "walk");
    }

    // Owner stops; buddy catches up and settles into idle behind them
    owner.moving = false;
    let lastRes = null;
    for (let i = 0; i < 40; i++) {
      lastRes = stepBuddyFollow(state, owner, 0.05);
    }
    const dist = Math.hypot(owner.x - state.x, owner.z - state.z);
    assert.ok(dist <= BUDDY_FOLLOW_DIST + 0.35, `expected buddy near trainer, got dist=${dist}`);
    assert.equal(lastRes.pose, "idle");
  });

  it("boosts animation speed when catching up to a sprinting trainer", () => {
    const state = createBuddyState(0, 0, "down");
    const owner = { x: 0, z: 6, dir: "down", moving: true, running: true, sitting: false };
    const res = stepBuddyFollow(state, owner, 0.05);
    assert.equal(res.pose, "walk");
    assert.ok(res.speedRatio > 1, "buddy should speed up when sprinting");
  });

  it("walks beside the trainer and curls up to sleep when sitting", () => {
    const owner = { x: 4, z: 4, dir: "down", moving: false, running: false, sitting: true };
    const state = createBuddyState(4, 4, "down");

    let res = null;
    for (let i = 0; i < 40; i++) {
      res = stepBuddyFollow(state, owner, 0.05);
    }
    const expected = buddyRestSpot(owner.x, owner.z, owner.dir, true);
    assert.ok(Math.hypot(state.x - expected.x, state.z - expected.z) < 0.3);
    assert.ok(Math.abs(Math.hypot(state.x - owner.x, state.z - owner.z) - BUDDY_SIT_OFFSET) < 0.35);
    assert.equal(res.pose, "sleep");
  });

  it("hops when idle and hopUntil is active", () => {
    const owner = { x: 0, z: 0, dir: "down", moving: false, running: false, sitting: false };
    const state = createBuddyState(0, 0, "down");
    state.hopUntil = 1000;

    const hopping = stepBuddyFollow(state, owner, 0.05, { now: 500 });
    assert.equal(hopping.pose, "hop");

    const done = stepBuddyFollow(state, owner, 0.05, { now: 1200 });
    assert.equal(done.pose, "idle");
  });

  it("teleports cleanly on large jumps like scene portals", () => {
    const state = createBuddyState(0, 0, "down");
    const farOwner = { x: BUDDY_TELEPORT_DIST + 15, z: 0, dir: "up", moving: false, running: false, sitting: false };
    const res = stepBuddyFollow(state, farOwner, 0.05);
    assert.equal(res.pose, "idle");
    assert.ok(Math.hypot(farOwner.x - state.x, farOwner.z - state.z) <= BUDDY_FOLLOW_DIST + 0.1);
  });

  it("never steps into water and picks the dry side when sitting by the pond", () => {
    // Water is anywhere with x > 5
    const isWater = (x) => x > 5;
    const owner = { x: 4.5, z: 0, dir: "down", moving: false, running: false, sitting: true };
    const state = createBuddyState(4.5, 0, "down");

    for (let i = 0; i < 40; i++) {
      stepBuddyFollow(state, owner, 0.05, { isWater });
      assert.equal(isWater(state.x, state.z), false, "buddy must never enter water");
    }
    // Primary right side (+X) is water, so buddy should rest on the left (-X) side
    assert.ok(state.x < owner.x, `expected buddy on dry left side, got x=${state.x}`);
  });

  it("stops walking in place and curls up to sleep when completely blocked", () => {
    const blocked = () => true;
    const owner = { x: 8, z: 0, dir: "down", moving: false, running: false, sitting: false };
    const state = createBuddyState(0, 0, "down");

    const idleRes = stepBuddyFollow(state, owner, 0.05, { isWater: blocked });
    assert.equal(idleRes.pose, "idle");
    assert.equal(state.moving, false);

    owner.sitting = true;
    const sleepRes = stepBuddyFollow(state, owner, 0.05, { isWater: blocked });
    assert.equal(sleepRes.pose, "sleep");
    assert.equal(state.moving, false);
  });

  it("uses an exact 2-cycle hop duration at 60 fps", () => {
    assert.equal(BUDDY_HOP_MS, 800);
  });
});

describe("starter buddy sprite lifecycle", () => {
  it("handles cached sheets synchronously without TDZ and preserves shared lamp shadow material", () => {
    const prevImage = globalThis.Image;
    class FakeImage {
      set src(url) {
        this.width = 400;
        this.height = 800;
        queueMicrotask(() => this.onload?.());
      }
    }
    globalThis.Image = FakeImage;
    try {
      let sharedDisposed = false;
      const sharedNoLampShadow = {
        alphaTest: 2,
        map: null,
        dispose() { sharedDisposed = true; },
      };
      const opts = {
        litAround: (m) => m,
        useFeetDepth: () => ({ x: 0, y: 0, z: 0 }),
        glowTexture: null,
        outOfLampShadows: (mesh) => { mesh.customDistanceMaterial = sharedNoLampShadow; },
      };

      const first = createBuddySprite("pikachu", opts);
      assert.ok(first);
      first.setPose("walk");
      first.setPose("sleep");
      assert.equal(first.mesh.customDistanceMaterial, sharedNoLampShadow);
      assert.equal(sharedNoLampShadow.map, null, "must not mutate shared NO_LAMP_SHADOW");
      first.dispose();
      assert.equal(sharedDisposed, false, "must not dispose shared NO_LAMP_SHADOW");

      // Simulate cached sheets synchronously loaded before second creation
      const prevSyncImage = globalThis.Image;
      globalThis.Image = class SyncImage {
        set src(_) {
          this.width = 400;
          this.height = 800;
          this.onload?.();
        }
      };
      try {
        const second = createBuddySprite("bulbasaur", opts);
        assert.ok(second);
        second.setPose("hop");
        second.update(0.05, 1);
        second.dispose();
        assert.equal(sharedDisposed, false);
      } finally {
        globalThis.Image = prevSyncImage;
      }
    } finally {
      globalThis.Image = prevImage;
    }
  });
});
