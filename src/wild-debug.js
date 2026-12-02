// Dev-only wild Pokémon module, mounted inside the Debug Hub (src/debug.js): pick a Pokémon, what it
// does and the tree, and it stays there on a loop instead of waiting for the room's clock.
import { SPECIES, SPOTS, WATER_SPOTS, phasesOf } from "./wild-schedule.js";

export function createWildDebugModule({ getWild, roomNow }) {
  let els = null;

  const options = (list) => list.map(([value, label]) => `<option value="${value}">${label}</option>`).join("");
  const spotsFor = (species) =>
    species === "magikarp"
      ? WATER_SPOTS.map((s, i) => [i, `pond tile ${i}`])
      : SPOTS.map((s, i) => [i, `${i} · ${s.scene} (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`]);
  const phasesFor = (species) => [["all", "whole scene"], ...phasesOf(species).map(([n]) => [n, n])];

  function refill() {
    const species = els.species.value;
    els.spot.innerHTML = options(spotsFor(species));
    els.phase.innerHTML = options(phasesFor(species));
  }
  function apply() {
    const on = els.hold.checked;
    getWild().pin(on ? { species: els.species.value, spot: Number(els.spot.value), phase: els.phase.value } : null, roomNow());
  }

  return {
    id: "wild",
    title: "wild pokémon",
    desc: "hold one behind a tree, on a loop",
    mount(container) {
      container.innerHTML = `
        <dl>
          <dt>pokémon</dt><dd><select id="dbg-wild-species">${options(SPECIES.map((s) => [s.id, s.id]))}</select></dd>
          <dt>does</dt><dd><select id="dbg-wild-phase"></select></dd>
          <dt>where</dt><dd><select id="dbg-wild-spot"></select></dd>
        </dl>
        <div class="dbg-controls">
          <label><input type="checkbox" id="dbg-wild-hold"> hold it there</label>
        </div>`;
      els = {
        species: container.querySelector("#dbg-wild-species"),
        phase: container.querySelector("#dbg-wild-phase"),
        spot: container.querySelector("#dbg-wild-spot"),
        hold: container.querySelector("#dbg-wild-hold"),
      };
      refill();
      els.species.addEventListener("change", () => (refill(), apply()));
      for (const el of [els.phase, els.spot, els.hold]) el.addEventListener("change", apply);
    },
  };
}
