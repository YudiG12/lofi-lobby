// The gear's menu: the buttons for the world and the screen (Christmas, day and night, rain, another
// trainer, back to the spawn, graphics, full screen, hide the interface, pause), out of the bar so the
// bar keeps only what you do all the time. They are the same buttons as before, with the same ids and
// keys: whatever the game does with them is unchanged, this only opens and closes the list.
//
// It closes on a second press of the gear, on Escape, on a press anywhere else, and after a button that
// takes you somewhere else (another trainer, graphics, full screen, hiding the interface, pause). The
// weather buttons leave it open, so you can try day, rain and snow one after another, and so does
// "back to the spawn", which asks for a second press.

export const KEEPS_OPEN = new Set(["christmas", "day-night", "rain", "respawn"]);

/**
 * @param {{ button: HTMLElement, menu: HTMLElement, target?: EventTarget }} parts the gear, its menu,
 *   and where presses and keys are heard (the window)
 * @returns {{ setOpen(open: boolean): void, isOpen(): boolean }}
 */
export function createSettingsMenu({ button, menu, target = globalThis }) {
  const setOpen = (open) => {
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  const isOpen = () => !menu.hidden;

  button.addEventListener("click", (e) => {
    setOpen(!isOpen());
    e.currentTarget?.blur?.();
  });
  menu.addEventListener("click", (e) => {
    const item = e.target?.closest?.("button");
    if (item && !KEEPS_OPEN.has(item.id)) setOpen(false);
  });
  target.addEventListener("pointerdown", (e) => {
    if (isOpen() && !menu.contains(e.target) && !button.contains(e.target)) setOpen(false);
  });
  target.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isOpen()) setOpen(false);
  });
  setOpen(false);
  return { setOpen, isOpen };
}
