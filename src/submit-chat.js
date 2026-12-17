// The "not sent" hint belongs to the conversation where sending failed: it goes when the box changes conversation.
export function dismissUnsent(input) {
  const previous = input.form.previousElementSibling;
  if (previous?.classList.contains("chat-unsent")) previous.remove();
}

// An open socket is not enough for a private message: the room must have restored this browser's account
// on it (the GitHub session goes after hello). Until then send() fails, so a retry keeps its draft.
export function privateSender(send) {
  let resumed = false;
  return {
    send: (message) => resumed && send(message),
    resume(on) { resumed = on; },
  };
}

// The room echoes accepted messages. Keep an unsent draft for manual retry, never echo it locally.
export function submitChat(input, draft, tab, send) {
  const text = draft.trim().slice(0, 140);
  const message = tab === "global" || tab === "local" ? { t: "chat", scope: tab, text } : { t: "dm", n: tab, text };
  dismissUnsent(input);
  if (!text || send(message)) {
    input.value = "";
    return;
  }
  input.value = draft;
  const notice = input.ownerDocument.createElement("small");
  notice.className = "chat-unsent";
  notice.setAttribute("role", "status");
  notice.textContent = "offline · not sent · try again";
  notice.style.cssText = "padding: 4px 12px; font-size: 11px; color: #ffc95a";
  input.form.before(notice);
  setTimeout(() => notice.remove(), 4000);
}
