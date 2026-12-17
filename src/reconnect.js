// The browser knows when it is offline. Only the room can confirm we are back.
export function setupReconnect(count, browser = window) {
  const status = count.ownerDocument.createElement("small");
  status.id = "connection-status";
  status.setAttribute("role", "status");
  count.before(status);
  // It stands where the count was: a tap on it does what a tap on the count does (on phones, the fps).
  status.title = count.title;
  status.addEventListener("click", () => count.click());

  let retrying = false;
  function render() {
    const label = browser.navigator.onLine === false ? "offline" : retrying ? "reconnecting…" : "";
    // A failed retry must not repeat the same screen reader announcement.
    if (status.textContent !== label) status.textContent = label;
  }
  browser.addEventListener("online", render);
  browser.addEventListener("offline", render);
  render(); // the page may open already offline
  return (pending) => {
    retrying = pending;
    render();
  };
}
